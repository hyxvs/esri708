import argparse
import json
import math
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple

import numpy as np
import torch

from common import (
    ALARM_MODEL_PATH,
    DISPATCH_MODEL_PATH,
    ELDERLY_MODEL_PATH,
    fetch_alarm_hourly_counts,
    fetch_dispatch_rows,
    fetch_elderly_daily_rows,
    get_connection,
    map_alarm_level_to_severity,
    read_status_file,
)
from model import LSTMAttentionModel


ACTIVE_DISPATCH_STATUSES = {"待接单", "已接单", "处理中"}


def clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


def safe_minutes(delta_seconds: Optional[float], minimum: float = 5.0) -> float:
    if delta_seconds is None:
        return minimum
    return max(minimum, float(delta_seconds) / 60.0)


def load_checkpoint(path):
    if not path.exists():
        return None, None
    checkpoint = torch.load(str(path), map_location="cpu")
    config = checkpoint.get("config", {})
    model = LSTMAttentionModel(**config)
    model.load_state_dict(checkpoint["state_dict"])
    model.eval()
    return model, checkpoint


def normalize_seq(sequence: np.ndarray, scaler: dict) -> np.ndarray:
    mean = np.array(scaler["mean"], dtype=np.float32)
    std = np.array(scaler["std"], dtype=np.float32)
    std = np.where(std < 1e-6, 1.0, std)
    return (sequence - mean) / std


def dispatch_feature_from_row(row: dict, now: Optional[datetime] = None) -> List[float]:
    dispatch_time = row.get("dispatch_time")
    estimated_time = row.get("estimated_arrival_time")
    actual_time = row.get("actual_arrival_time")
    if not dispatch_time:
        return [0.0, 0.0, 0.5, 0.0, 1.0]

    planned_minutes = 30.0
    if estimated_time:
        planned_minutes = safe_minutes((estimated_time - dispatch_time).total_seconds())

    if actual_time:
        elapsed_minutes = safe_minutes((actual_time - dispatch_time).total_seconds(), minimum=0.0)
    else:
        ref_time = now or datetime.utcnow()
        elapsed_minutes = safe_minutes((ref_time - dispatch_time).total_seconds(), minimum=0.0)

    progress_ratio = elapsed_minutes / max(5.0, planned_minutes)
    severity = map_alarm_level_to_severity(row.get("alarm_level"))
    hour_value = float(dispatch_time.hour)
    hour_rad = hour_value / 24.0 * 2.0 * math.pi
    hour_sin = math.sin(hour_rad)
    hour_cos = math.cos(hour_rad)
    return [
        float(planned_minutes / 60.0),
        float(progress_ratio),
        float(severity),
        float(hour_sin),
        float(hour_cos),
    ]


def compute_confidence_from_attention(attention_weights: np.ndarray) -> float:
    if attention_weights.size == 0:
        return 0.5
    probs = attention_weights / np.maximum(np.sum(attention_weights), 1e-6)
    entropy = -np.sum(probs * np.log(np.maximum(probs, 1e-8)))
    max_entropy = math.log(float(len(probs))) if len(probs) > 1 else 1.0
    score = 1.0 - (entropy / max_entropy)
    return float(clamp(score, 0.35, 0.95))


def infer_alarm_volume(conn, model, checkpoint, forecast_hours: int = 24) -> dict:
    rows = fetch_alarm_hourly_counts(conn, lookback_days=120)
    history = rows[-168:] if len(rows) > 168 else rows

    counts = [float(item[1]) for item in rows]
    if not counts:
        counts = [0.0] * 24
    seq_len = int(checkpoint.get("seq_len", 24))

    feature_scaler = checkpoint["scalers"]["feature"]
    target_scaler = checkpoint["scalers"]["target"] or {"mean": 0.0, "std": 1.0}
    target_mean = float(target_scaler.get("mean", 0.0))
    target_std = float(target_scaler.get("std", 1.0))
    if abs(target_std) < 1e-6:
        target_std = 1.0

    dynamic_counts = list(counts)
    last_time = rows[-1][0] if rows else datetime.utcnow().replace(minute=0, second=0, microsecond=0)
    forecast = []

    for step in range(1, int(forecast_hours) + 1):
        sequence = dynamic_counts[-seq_len:]
        if len(sequence) < seq_len:
            sequence = [0.0] * (seq_len - len(sequence)) + sequence
        seq_array = np.array(sequence, dtype=np.float32).reshape(1, seq_len, 1)
        seq_norm = normalize_seq(seq_array, feature_scaler)

        with torch.no_grad():
            output, attention = model(torch.tensor(seq_norm, dtype=torch.float32))

        pred_norm = float(output.item())
        pred = max(0.0, pred_norm * target_std + target_mean)
        dynamic_counts.append(pred)
        attention_np = attention.squeeze(0).cpu().numpy()
        confidence = compute_confidence_from_attention(attention_np)

        target_time = last_time + timedelta(hours=step)
        forecast.append(
            {
                "time": target_time.isoformat(),
                "predictedCount": int(round(pred)),
                "confidence": round(confidence, 3),
            }
        )

    next_24_total = int(sum(item["predictedCount"] for item in forecast))
    peak = max(forecast, key=lambda item: item["predictedCount"], default=None)

    return {
        "generatedAt": datetime.utcnow().isoformat() + "Z",
        "model": {
            "name": "LSTM-AM",
            "task": "alarm_volume",
            "metrics": checkpoint.get("metrics", {}),
        },
        "historicalHours": [
            {"time": item[0].isoformat(), "count": int(round(item[1]))}
            for item in history
        ],
        "forecastHours": forecast,
        "summary": {
            "next24hTotal": next_24_total,
            "peakHour": peak["time"] if peak else None,
            "peakCount": peak["predictedCount"] if peak else 0,
        },
    }


def dispatch_reasons(item: dict) -> List[str]:
    reasons = []
    if item.get("isAlreadyOverdue"):
        reasons.append("当前已超过预计到达时间")
    if item.get("progressRatio", 0) >= 0.95:
        reasons.append("任务进度接近或超过计划时长")
    if item.get("staffHistoryRisk", 0) >= 0.4:
        reasons.append("该人员历史超时率偏高")
    if item.get("activeLoad", 0) >= 3:
        reasons.append("该人员并发任务较多")
    if item.get("emergencySeverity", 0) >= 0.7:
        reasons.append("事件等级较高，处理复杂度更高")
    if not reasons:
        reasons.append("时序模式显示风险可控")
    return reasons


def infer_dispatch_overtime(conn, model, checkpoint) -> dict:
    rows = fetch_dispatch_rows(conn, lookback_days=180)
    seq_len = int(checkpoint.get("seq_len", 8))
    feature_scaler = checkpoint["scalers"]["feature"]

    completed_by_staff = defaultdict(list)
    active_rows = []
    now = datetime.utcnow()

    for row in rows:
        status_text = str(row.get("status") or "")
        if status_text in ACTIVE_DISPATCH_STATUSES:
            active_rows.append(row)

        if row.get("staff_id") is None:
            continue
        if row.get("actual_arrival_time") is None or row.get("estimated_arrival_time") is None:
            continue
        feature = dispatch_feature_from_row(row, now=now)
        completed_by_staff[int(row["staff_id"])].append((row.get("dispatch_time"), feature, row))

    for staff_id in completed_by_staff:
        completed_by_staff[staff_id].sort(key=lambda item: item[0] or datetime.min)

    warning_items = []
    for row in active_rows:
        staff_id = row.get("staff_id")
        emergency_id = row.get("emergency_id")
        feature_current = dispatch_feature_from_row(row, now=now)
        history_features = []

        if staff_id is not None and int(staff_id) in completed_by_staff:
            history_features = [item[1] for item in completed_by_staff[int(staff_id)]]

        sequence = history_features[-(seq_len - 1):] + [feature_current]
        if len(sequence) < seq_len:
            padding = [[0.0, 0.0, 0.5, 0.0, 1.0] for _ in range(seq_len - len(sequence))]
            sequence = padding + sequence

        seq_array = np.array(sequence, dtype=np.float32).reshape(1, seq_len, -1)
        seq_norm = normalize_seq(seq_array, feature_scaler)
        with torch.no_grad():
            logits, _ = model(torch.tensor(seq_norm, dtype=torch.float32))
        prob = float(torch.sigmoid(logits).item())
        prob = clamp(prob, 0.01, 0.99)

        dispatch_time = row.get("dispatch_time")
        estimated_time = row.get("estimated_arrival_time")
        elapsed_minutes = 0.0
        planned_minutes = 30.0
        if dispatch_time:
            elapsed_minutes = safe_minutes((now - dispatch_time).total_seconds(), minimum=0.0)
        if estimated_time and dispatch_time:
            planned_minutes = safe_minutes((estimated_time - dispatch_time).total_seconds(), minimum=5.0)
        progress_ratio = elapsed_minutes / max(5.0, planned_minutes)
        is_overdue = bool(estimated_time and now > estimated_time)
        if is_overdue:
            prob = max(prob, 0.86)
        probability_percent = int(round(prob * 100))

        if probability_percent >= 75:
            risk_level = "高"
        elif probability_percent >= 55:
            risk_level = "中"
        else:
            risk_level = "低"

        staff_history_risk = 0.0
        if staff_id is not None and int(staff_id) in completed_by_staff:
            completed_rows = [item[2] for item in completed_by_staff[int(staff_id)]]
            overtime_flags = [
                1.0 if (item.get("actual_arrival_time") and item.get("estimated_arrival_time") and item["actual_arrival_time"] > item["estimated_arrival_time"]) else 0.0
                for item in completed_rows
            ]
            if overtime_flags:
                staff_history_risk = float(np.mean(overtime_flags))

        active_load = 0
        if staff_id is not None:
            active_load = sum(1 for item in active_rows if item.get("staff_id") == staff_id)

        warning_item = {
            "dispatchId": row.get("id"),
            "status": row.get("status"),
            "staffId": staff_id,
            "emergencyId": emergency_id,
            "emergencyName": row.get("emergency_name") or "未命名事件",
            "staffName": row.get("staff_name") or "未分配人员",
            "staffLng": float(row["staff_lng"]) if row.get("staff_lng") is not None else None,
            "staffLat": float(row["staff_lat"]) if row.get("staff_lat") is not None else None,
            "emergencyLng": float(row["emergency_lng"]) if row.get("emergency_lng") is not None else None,
            "emergencyLat": float(row["emergency_lat"]) if row.get("emergency_lat") is not None else None,
            "dispatchTime": dispatch_time.isoformat() if dispatch_time else None,
            "estimatedArrivalTime": estimated_time.isoformat() if estimated_time else None,
            "elapsedMinutes": int(round(elapsed_minutes)),
            "plannedMinutes": int(round(planned_minutes)),
            "progressRatio": round(progress_ratio, 2),
            "staffHistoryRisk": round(staff_history_risk, 3),
            "activeLoad": int(active_load),
            "emergencySeverity": round(map_alarm_level_to_severity(row.get("alarm_level")), 2),
            "overtimeProbability": round(prob, 3),
            "probabilityPercent": probability_percent,
            "riskLevel": risk_level,
            "isAlreadyOverdue": is_overdue,
        }
        warning_item["reasons"] = dispatch_reasons(warning_item)
        warning_items.append(warning_item)

    warning_items.sort(key=lambda item: item["overtimeProbability"], reverse=True)

    average_prob = float(np.mean([item["overtimeProbability"] for item in warning_items])) if warning_items else 0.0
    return {
        "generatedAt": datetime.utcnow().isoformat() + "Z",
        "model": {
            "name": "LSTM-AM",
            "task": "dispatch_overtime",
            "metrics": checkpoint.get("metrics", {}),
        },
        "threshold": 0.65,
        "activeWarnings": warning_items[:50],
        "stats": {
            "activeCount": len(warning_items),
            "highRiskCount": sum(1 for item in warning_items if item["riskLevel"] == "高"),
            "currentlyOverdueCount": sum(1 for item in warning_items if item["isAlreadyOverdue"]),
            "averageProbability": round(average_prob, 3),
        },
    }


def elderly_reasons(item: dict) -> List[str]:
    reasons = []
    if item.get("alarms24h", 0) > 0:
        reasons.append(f"近24小时告警 {item['alarms24h']} 次")
    if item.get("alarms7d", 0) >= 3:
        reasons.append(f"近7天告警频次较高 ({item['alarms7d']} 次)")
    if item.get("emergencies30d", 0) > 0:
        reasons.append(f"近30天紧急事件 {item['emergencies30d']} 次")
    if item.get("inactiveFenceCount", 0) > 0:
        reasons.append("存在失效围栏，活动约束能力下降")
    if item.get("avgRouteDuration7d", 0) >= 40:
        reasons.append(f"近7天平均出行时长偏高 ({item['avgRouteDuration7d']} 分钟)")
    if not reasons:
        reasons.append("近期行为稳定，未见显著异常")
    return reasons


def infer_elderly_risk(conn, model, checkpoint) -> dict:
    rows = fetch_elderly_daily_rows(conn, lookback_days=90)
    seq_len = int(checkpoint.get("seq_len", 7))
    feature_scaler = checkpoint["scalers"]["feature"]

    grouped = defaultdict(list)
    for row in rows:
        elderly_id = row.get("elderly_id")
        if elderly_id is None:
            continue
        grouped[int(elderly_id)].append(row)

    items = []
    for elderly_id, entries in grouped.items():
        entries.sort(key=lambda item: item.get("day_bucket"))
        feature_rows = [
            [
                float(item.get("alarm_count") or 0.0),
                float(item.get("emergency_count") or 0.0),
                float(item.get("route_count") or 0.0),
                float(item.get("avg_route_duration") or 0.0),
                float(item.get("inactive_fence_count") or 0.0),
            ]
            for item in entries
        ]
        if not feature_rows:
            continue

        sequence = feature_rows[-seq_len:]
        if len(sequence) < seq_len:
            sequence = [[0.0, 0.0, 0.0, 0.0, 0.0] for _ in range(seq_len - len(sequence))] + sequence

        seq_array = np.array(sequence, dtype=np.float32).reshape(1, seq_len, -1)
        seq_norm = normalize_seq(seq_array, feature_scaler)
        with torch.no_grad():
            logits, _ = model(torch.tensor(seq_norm, dtype=torch.float32))
        prob = clamp(float(torch.sigmoid(logits).item()), 0.01, 0.99)
        score = round(prob * 100.0, 1)

        if score >= 75:
            predicted_level = "高风险"
        elif score >= 45:
            predicted_level = "中风险"
        else:
            predicted_level = "低风险"

        latest = entries[-1]
        last7 = entries[-7:]
        last30 = entries[-30:]
        alarms_7d = int(sum(float(item.get("alarm_count") or 0.0) for item in last7))
        emergencies_30d = int(sum(float(item.get("emergency_count") or 0.0) for item in last30))

        route_values_7d = [float(item.get("avg_route_duration") or 0.0) for item in last7 if float(item.get("route_count") or 0.0) > 0]
        avg_route_7d = round(float(np.mean(route_values_7d)), 1) if route_values_7d else 0.0
        max_route_7d = round(float(np.max(route_values_7d)), 1) if route_values_7d else 0.0

        item = {
            "elderlyId": elderly_id,
            "name": latest.get("elderly_name"),
            "lng": float(latest["lng"]) if latest.get("lng") is not None else None,
            "lat": float(latest["lat"]) if latest.get("lat") is not None else None,
            "address": latest.get("address"),
            "currentRiskLevel": latest.get("alarm_level") or "未知",
            "predictedRiskLevel24h": predicted_level,
            "score": score,
            "probability24h": round(prob, 3),
            "alarms24h": int(float(latest.get("alarm_count") or 0.0)),
            "alarms7d": alarms_7d,
            "emergencies30d": emergencies_30d,
            "avgRouteDuration7d": avg_route_7d,
            "maxRouteDuration7d": max_route_7d,
            "inactiveFenceCount": int(float(latest.get("inactive_fence_count") or 0.0)),
            "status": latest.get("status"),
        }
        item["reasons"] = elderly_reasons(item)
        items.append(item)

    items.sort(key=lambda item: item["score"], reverse=True)

    distribution = {
        "high": sum(1 for item in items if item["predictedRiskLevel24h"] == "高风险"),
        "medium": sum(1 for item in items if item["predictedRiskLevel24h"] == "中风险"),
        "low": sum(1 for item in items if item["predictedRiskLevel24h"] == "低风险"),
    }
    avg_score = round(float(np.mean([item["score"] for item in items])) if items else 0.0, 2)

    return {
        "generatedAt": datetime.utcnow().isoformat() + "Z",
        "model": {
            "name": "LSTM-AM",
            "task": "elderly_risk",
            "metrics": checkpoint.get("metrics", {}),
        },
        "averageScore": avg_score,
        "distribution": distribution,
        "highRisk": [item for item in items if item["predictedRiskLevel24h"] == "高风险"][:20],
        "allScores": items[:100],
    }


def main():
    parser = argparse.ArgumentParser(description="Run LSTM-AM inference")
    parser.add_argument(
        "--task",
        type=str,
        default="all",
        choices=["all", "alarm-volume", "dispatch-overtime", "elderly-risk24h"],
    )
    parser.add_argument("--forecast-hours", type=int, default=24)
    args = parser.parse_args()

    status = read_status_file()
    response = {
        "ok": True,
        "modelSource": "lstm-am",
        "generatedAt": datetime.utcnow().isoformat() + "Z",
        "status": status,
    }

    conn = get_connection()
    try:
        if args.task in {"all", "alarm-volume"}:
            alarm_model, alarm_ckpt = load_checkpoint(ALARM_MODEL_PATH)
            if alarm_model and alarm_ckpt:
                response["alarmVolume"] = infer_alarm_volume(conn, alarm_model, alarm_ckpt, forecast_hours=args.forecast_hours)
            else:
                response["alarmVolume"] = None

        if args.task in {"all", "dispatch-overtime"}:
            dispatch_model, dispatch_ckpt = load_checkpoint(DISPATCH_MODEL_PATH)
            if dispatch_model and dispatch_ckpt:
                response["dispatchOvertime"] = infer_dispatch_overtime(conn, dispatch_model, dispatch_ckpt)
            else:
                response["dispatchOvertime"] = None

        if args.task in {"all", "elderly-risk24h"}:
            elderly_model, elderly_ckpt = load_checkpoint(ELDERLY_MODEL_PATH)
            if elderly_model and elderly_ckpt:
                response["elderlyRisk24h"] = infer_elderly_risk(conn, elderly_model, elderly_ckpt)
            else:
                response["elderlyRisk24h"] = None

        print("RESULT_JSON:" + json.dumps(response, ensure_ascii=False))
    except Exception as exc:
        error_payload = {
            "ok": False,
            "error": str(exc),
            "modelSource": "lstm-am",
            "generatedAt": datetime.utcnow().isoformat() + "Z",
            "status": status,
        }
        print("RESULT_JSON:" + json.dumps(error_payload, ensure_ascii=False))
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()

