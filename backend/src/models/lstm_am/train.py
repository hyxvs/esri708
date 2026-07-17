import argparse
import json
import math
import random
from collections import defaultdict
from datetime import datetime
from typing import Dict, List, Optional, Tuple

import numpy as np
import torch
import torch.nn as nn

from common import (
    ALARM_MODEL_PATH,
    DISPATCH_MODEL_PATH,
    ELDERLY_MODEL_PATH,
    ensure_artifact_dir,
    fetch_alarm_hourly_counts,
    fetch_dispatch_rows,
    fetch_elderly_daily_rows,
    get_connection,
    map_alarm_level_to_severity,
    write_status_file,
)
from model import LSTMAttentionModel


def set_seed(seed: int = 42) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def log_progress(value: int) -> None:
    print(f"PROGRESS:{int(max(0, min(100, value)))}", flush=True)


def safe_minutes(delta_seconds: Optional[float], minimum: float = 5.0) -> float:
    if delta_seconds is None:
        return minimum
    return max(minimum, float(delta_seconds) / 60.0)


def fit_scaler(features: np.ndarray) -> Dict[str, np.ndarray]:
    mean = np.mean(features, axis=(0, 1))
    std = np.std(features, axis=(0, 1))
    std = np.where(std < 1e-6, 1.0, std)
    return {"mean": mean.astype(np.float32), "std": std.astype(np.float32)}


def apply_scaler(features: np.ndarray, scaler: Dict[str, np.ndarray]) -> np.ndarray:
    return (features - scaler["mean"]) / scaler["std"]


def split_train_val(X: np.ndarray, y: np.ndarray, ratio: float = 0.8):
    total = len(X)
    if total <= 1:
        return X, y, X, y
    split = max(1, min(total - 1, int(total * ratio)))
    return X[:split], y[:split], X[split:], y[split:]


def train_sequence_model(
    X: np.ndarray,
    y: np.ndarray,
    task: str,
    epochs: int,
    lr: float = 1e-3,
    batch_size: int = 32,
    hidden_dim: int = 64,
    num_layers: int = 2,
    dropout: float = 0.2,
    progress_start: int = 0,
    progress_end: int = 100,
) -> Tuple[LSTMAttentionModel, Dict[str, dict]]:
    device = torch.device("cpu")
    X_train, y_train, X_val, y_val = split_train_val(X, y)

    feature_scaler = fit_scaler(X_train)
    X_train_scaled = apply_scaler(X_train, feature_scaler)
    X_val_scaled = apply_scaler(X_val, feature_scaler)

    target_scaler = None
    if task == "regression":
        y_mean = float(np.mean(y_train))
        y_std = float(np.std(y_train))
        if y_std < 1e-6:
            y_std = 1.0
        target_scaler = {"mean": y_mean, "std": y_std}
        y_train_fit = (y_train - y_mean) / y_std
        y_val_fit = (y_val - y_mean) / y_std
        criterion = nn.MSELoss()
    else:
        y_train_fit = y_train
        y_val_fit = y_val
        criterion = nn.BCEWithLogitsLoss()

    model = LSTMAttentionModel(
        input_dim=X.shape[-1],
        hidden_dim=hidden_dim,
        num_layers=num_layers,
        dropout=dropout,
        output_dim=1,
    ).to(device)

    optimizer = torch.optim.Adam(model.parameters(), lr=lr)
    train_size = len(X_train_scaled)

    X_train_tensor = torch.tensor(X_train_scaled, dtype=torch.float32, device=device)
    y_train_tensor = torch.tensor(y_train_fit, dtype=torch.float32, device=device)
    X_val_tensor = torch.tensor(X_val_scaled, dtype=torch.float32, device=device)
    y_val_tensor = torch.tensor(y_val_fit, dtype=torch.float32, device=device)

    history = {"train_loss": [], "val_loss": []}
    for epoch in range(epochs):
        model.train()
        permutation = torch.randperm(train_size)
        epoch_loss = 0.0

        for start in range(0, train_size, batch_size):
            indices = permutation[start:start + batch_size]
            batch_x = X_train_tensor[indices]
            batch_y = y_train_tensor[indices]

            optimizer.zero_grad()
            output, _ = model(batch_x)
            loss = criterion(output, batch_y)
            loss.backward()
            optimizer.step()
            epoch_loss += float(loss.item()) * len(indices)

        avg_train_loss = epoch_loss / max(1, train_size)

        model.eval()
        with torch.no_grad():
            val_output, _ = model(X_val_tensor)
            val_loss = float(criterion(val_output, y_val_tensor).item())

        history["train_loss"].append(avg_train_loss)
        history["val_loss"].append(val_loss)

        epoch_ratio = (epoch + 1) / max(1, epochs)
        progress_value = int(progress_start + (progress_end - progress_start) * epoch_ratio)
        log_progress(progress_value)

    model.eval()
    with torch.no_grad():
        val_output, _ = model(X_val_tensor)
        if task == "regression":
            val_pred = val_output.cpu().numpy() * target_scaler["std"] + target_scaler["mean"]
            mae = float(np.mean(np.abs(val_pred - y_val)))
            rmse = float(np.sqrt(np.mean((val_pred - y_val) ** 2)))
            metrics = {"mae": round(mae, 4), "rmse": round(rmse, 4)}
        else:
            prob = torch.sigmoid(val_output).cpu().numpy()
            pred = (prob >= 0.5).astype(np.float32)
            accuracy = float(np.mean(pred == y_val))
            positive_rate = float(np.mean(prob))
            metrics = {"accuracy": round(accuracy, 4), "positiveRate": round(positive_rate, 4)}

    scalers = {
        "feature": {
            "mean": feature_scaler["mean"].tolist(),
            "std": feature_scaler["std"].tolist(),
        },
        "target": target_scaler,
    }
    return model, {"history": history, "metrics": metrics, "scalers": scalers}


def prepare_alarm_dataset(hourly_rows: List[Tuple[datetime, float]], seq_len: int) -> Tuple[np.ndarray, np.ndarray]:
    counts = np.array([float(item[1]) for item in hourly_rows], dtype=np.float32)
    if len(counts) <= seq_len + 2:
        return np.zeros((0, seq_len, 1), dtype=np.float32), np.zeros((0,), dtype=np.float32)

    X, y = [], []
    for idx in range(seq_len, len(counts)):
        X.append(counts[idx - seq_len:idx].reshape(-1, 1))
        y.append(counts[idx])
    return np.array(X, dtype=np.float32), np.array(y, dtype=np.float32)


def dispatch_feature_from_row(row: dict, now: Optional[datetime] = None) -> Tuple[List[float], Optional[float]]:
    dispatch_time = row.get("dispatch_time")
    estimated_time = row.get("estimated_arrival_time")
    actual_time = row.get("actual_arrival_time")
    if not dispatch_time:
        return [0.0, 0.0, 0.5, 0.0, 1.0], None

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

    label = None
    if actual_time and estimated_time:
        label = 1.0 if actual_time > estimated_time else 0.0

    feature = [
        float(planned_minutes / 60.0),
        float(progress_ratio),
        float(severity),
        float(hour_sin),
        float(hour_cos),
    ]
    return feature, label


def prepare_dispatch_dataset(rows: List[dict], seq_len: int) -> Tuple[np.ndarray, np.ndarray]:
    grouped = defaultdict(list)
    for row in rows:
        staff_id = row.get("staff_id")
        if staff_id is None:
            continue
        feature, label = dispatch_feature_from_row(row)
        if label is None:
            continue
        grouped[int(staff_id)].append((row.get("dispatch_time"), feature, float(label)))

    X, y = [], []
    for _, entries in grouped.items():
        entries.sort(key=lambda item: item[0] or datetime.min)
        features = [item[1] for item in entries]
        labels = [item[2] for item in entries]
        if len(features) <= seq_len:
            continue

        for idx in range(seq_len, len(features)):
            X.append(features[idx - seq_len:idx])
            y.append(labels[idx])

    if not X:
        return np.zeros((0, seq_len, 5), dtype=np.float32), np.zeros((0,), dtype=np.float32)
    return np.array(X, dtype=np.float32), np.array(y, dtype=np.float32)


def elderly_feature_from_row(row: dict) -> List[float]:
    return [
        float(row.get("alarm_count") or 0.0),
        float(row.get("emergency_count") or 0.0),
        float(row.get("route_count") or 0.0),
        float(row.get("avg_route_duration") or 0.0),
        float(row.get("inactive_fence_count") or 0.0),
    ]


def elderly_label_from_row(row: dict) -> float:
    alarm_count = float(row.get("alarm_count") or 0.0)
    emergency_count = float(row.get("emergency_count") or 0.0)
    route_duration = float(row.get("avg_route_duration") or 0.0)
    inactive_fence = float(row.get("inactive_fence_count") or 0.0)
    abnormal = (
        alarm_count >= 1.0
        or emergency_count >= 1.0
        or route_duration >= 45.0
        or inactive_fence >= 1.0
    )
    return 1.0 if abnormal else 0.0


def prepare_elderly_dataset(rows: List[dict], seq_len: int) -> Tuple[np.ndarray, np.ndarray]:
    grouped = defaultdict(list)
    for row in rows:
        elderly_id = row.get("elderly_id")
        if elderly_id is None:
            continue
        grouped[int(elderly_id)].append(row)

    X, y = [], []
    for _, entries in grouped.items():
        entries.sort(key=lambda item: item.get("day_bucket") or datetime.min.date())
        features = [elderly_feature_from_row(item) for item in entries]
        labels = [elderly_label_from_row(item) for item in entries]
        if len(features) <= seq_len:
            continue

        for idx in range(seq_len, len(features)):
            X.append(features[idx - seq_len:idx])
            y.append(labels[idx])

    if not X:
        return np.zeros((0, seq_len, 5), dtype=np.float32), np.zeros((0,), dtype=np.float32)
    return np.array(X, dtype=np.float32), np.array(y, dtype=np.float32)


def save_checkpoint(path, model: LSTMAttentionModel, payload: dict) -> None:
    checkpoint = {
        "state_dict": model.state_dict(),
        "config": model.export_config(),
        **payload,
    }
    torch.save(checkpoint, str(path))


def main():
    parser = argparse.ArgumentParser(description="Train real LSTM-AM models for prediction center")
    parser.add_argument("--epochs", type=int, default=40)
    parser.add_argument("--alarm-seq-len", type=int, default=24)
    parser.add_argument("--dispatch-seq-len", type=int, default=8)
    parser.add_argument("--elderly-seq-len", type=int, default=7)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    set_seed(args.seed)
    ensure_artifact_dir()
    log_progress(3)

    conn = get_connection()
    summary = {
        "modelName": "LSTM-AM",
        "trainedAt": datetime.utcnow().isoformat() + "Z",
        "ready": False,
        "trainingConfig": {
            "epochs": int(args.epochs),
            "alarmSeqLen": int(args.alarm_seq_len),
            "dispatchSeqLen": int(args.dispatch_seq_len),
            "elderlySeqLen": int(args.elderly_seq_len),
            "seed": int(args.seed),
        },
        "models": {
            "alarmVolume": {"ready": False},
            "dispatchOvertime": {"ready": False},
            "elderlyRisk24h": {"ready": False},
        },
    }

    try:
        # Alarm model
        alarm_rows = fetch_alarm_hourly_counts(conn, lookback_days=120)
        X_alarm, y_alarm = prepare_alarm_dataset(alarm_rows, args.alarm_seq_len)
        if len(X_alarm) >= 32:
            alarm_model, alarm_result = train_sequence_model(
                X_alarm,
                y_alarm,
                task="regression",
                epochs=args.epochs,
                progress_start=5,
                progress_end=40,
            )
            save_checkpoint(
                ALARM_MODEL_PATH,
                alarm_model,
                {
                    "task": "alarm_volume",
                    "seq_len": int(args.alarm_seq_len),
                    "metrics": alarm_result["metrics"],
                    "history": alarm_result["history"],
                    "scalers": alarm_result["scalers"],
                },
            )
            summary["models"]["alarmVolume"] = {
                "ready": True,
                "samples": int(len(X_alarm)),
                "seqLen": int(args.alarm_seq_len),
                "metrics": alarm_result["metrics"],
                "artifactPath": str(ALARM_MODEL_PATH),
            }
        else:
            summary["models"]["alarmVolume"] = {
                "ready": False,
                "samples": int(len(X_alarm)),
                "reason": "insufficient_samples",
            }
            log_progress(40)

        # Dispatch model
        dispatch_rows = fetch_dispatch_rows(conn, lookback_days=180)
        X_dispatch, y_dispatch = prepare_dispatch_dataset(dispatch_rows, args.dispatch_seq_len)
        if len(X_dispatch) >= 24:
            dispatch_model, dispatch_result = train_sequence_model(
                X_dispatch,
                y_dispatch,
                task="classification",
                epochs=args.epochs,
                progress_start=41,
                progress_end=70,
            )
            save_checkpoint(
                DISPATCH_MODEL_PATH,
                dispatch_model,
                {
                    "task": "dispatch_overtime",
                    "seq_len": int(args.dispatch_seq_len),
                    "metrics": dispatch_result["metrics"],
                    "history": dispatch_result["history"],
                    "scalers": dispatch_result["scalers"],
                },
            )
            summary["models"]["dispatchOvertime"] = {
                "ready": True,
                "samples": int(len(X_dispatch)),
                "seqLen": int(args.dispatch_seq_len),
                "metrics": dispatch_result["metrics"],
                "artifactPath": str(DISPATCH_MODEL_PATH),
            }
        else:
            summary["models"]["dispatchOvertime"] = {
                "ready": False,
                "samples": int(len(X_dispatch)),
                "reason": "insufficient_samples",
            }
            log_progress(70)

        # Elderly risk model
        elderly_rows = fetch_elderly_daily_rows(conn, lookback_days=90)
        X_elderly, y_elderly = prepare_elderly_dataset(elderly_rows, args.elderly_seq_len)
        if len(X_elderly) >= 24:
            elderly_model, elderly_result = train_sequence_model(
                X_elderly,
                y_elderly,
                task="classification",
                epochs=args.epochs,
                progress_start=71,
                progress_end=95,
            )
            save_checkpoint(
                ELDERLY_MODEL_PATH,
                elderly_model,
                {
                    "task": "elderly_risk",
                    "seq_len": int(args.elderly_seq_len),
                    "metrics": elderly_result["metrics"],
                    "history": elderly_result["history"],
                    "scalers": elderly_result["scalers"],
                },
            )
            summary["models"]["elderlyRisk24h"] = {
                "ready": True,
                "samples": int(len(X_elderly)),
                "seqLen": int(args.elderly_seq_len),
                "metrics": elderly_result["metrics"],
                "artifactPath": str(ELDERLY_MODEL_PATH),
            }
        else:
            summary["models"]["elderlyRisk24h"] = {
                "ready": False,
                "samples": int(len(X_elderly)),
                "reason": "insufficient_samples",
            }
            log_progress(95)

        ready_count = sum(
            1 for item in summary["models"].values() if item.get("ready")
        )
        summary["ready"] = ready_count >= 1
        summary["readyCount"] = ready_count
        summary["requiredForFull"] = 3
        summary["completedAt"] = datetime.utcnow().isoformat() + "Z"

        write_status_file(summary)
        log_progress(100)
        print("RESULT_JSON:" + json.dumps({"ok": True, "status": summary}, ensure_ascii=False))
    except Exception as exc:
        error_payload = {
            **summary,
            "ready": False,
            "error": str(exc),
            "completedAt": datetime.utcnow().isoformat() + "Z",
        }
        write_status_file(error_payload)
        print("RESULT_JSON:" + json.dumps({"ok": False, "error": str(exc), "status": error_payload}, ensure_ascii=False))
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()

