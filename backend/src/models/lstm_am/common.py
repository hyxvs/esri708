import json
import os
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Tuple

import psycopg2


MODEL_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = MODEL_DIR.parents[3]
BACKEND_ROOT = MODEL_DIR.parents[2]
ARTIFACT_DIR = MODEL_DIR / "artifacts"
STATUS_PATH = ARTIFACT_DIR / "status.json"
ALARM_MODEL_PATH = ARTIFACT_DIR / "alarm_volume_lstm_am.pt"
DISPATCH_MODEL_PATH = ARTIFACT_DIR / "dispatch_overtime_lstm_am.pt"
ELDERLY_MODEL_PATH = ARTIFACT_DIR / "elderly_risk_lstm_am.pt"


def ensure_artifact_dir() -> None:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)


def _load_env_file() -> Dict[str, str]:
    env = {}
    env_file = BACKEND_ROOT / ".env"
    if not env_file.exists():
        return env

    for line in env_file.read_text(encoding="utf-8").splitlines():
        text = line.strip()
        if not text or text.startswith("#") or "=" not in text:
            continue
        key, value = text.split("=", 1)
        env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def get_db_config() -> Dict[str, str]:
    file_env = _load_env_file()

    def pick(name: str, default: str) -> str:
        return os.environ.get(name) or file_env.get(name) or default

    return {
        "host": pick("DB_HOST", "localhost"),
        "port": int(pick("DB_PORT", "5432")),
        "dbname": pick("DB_NAME", "elderly_care"),
        "user": pick("DB_USER", "postgres"),
        "password": pick("DB_PASSWORD", "123456"),
    }


def get_connection():
    return psycopg2.connect(**get_db_config())


def map_alarm_level_to_severity(level: str) -> float:
    text = str(level or "").strip()
    if text in {"红", "高", "高风险"}:
        return 1.0
    if text in {"橙", "中", "中风险"}:
        return 0.7
    if text in {"黄", "低", "低风险"}:
        return 0.4
    return 0.5


def fetch_alarm_hourly_counts(conn, lookback_days: int = 120) -> List[Tuple[datetime, float]]:
    with conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT DATE_TRUNC('hour', trigger_time) AS hour_bucket, COUNT(*)::double precision AS cnt
            FROM alarm_records
            WHERE trigger_time >= NOW() - (%s::int * INTERVAL '1 day')
            GROUP BY hour_bucket
            ORDER BY hour_bucket
            """,
            (int(lookback_days),),
        )
        rows = cursor.fetchall()

    if not rows:
        now = datetime.utcnow().replace(minute=0, second=0, microsecond=0)
        start = now - timedelta(hours=24 * 7)
        output = []
        cursor_time = start
        while cursor_time <= now:
            output.append((cursor_time, 0.0))
            cursor_time += timedelta(hours=1)
        return output

    start = rows[0][0].replace(minute=0, second=0, microsecond=0)
    end = rows[-1][0].replace(minute=0, second=0, microsecond=0)
    count_map = {item[0].replace(minute=0, second=0, microsecond=0): float(item[1]) for item in rows}

    output = []
    cursor_time = start
    while cursor_time <= end:
        output.append((cursor_time, count_map.get(cursor_time, 0.0)))
        cursor_time += timedelta(hours=1)

    return output


def fetch_dispatch_rows(conn, lookback_days: int = 180) -> List[dict]:
    with conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                d.id,
                d.staff_id,
                d.emergency_id,
                d.status,
                d.dispatch_time,
                d.estimated_arrival_time,
                d.actual_arrival_time,
                COALESCE(e.alarm_level, '') AS alarm_level,
                COALESCE(e.name, '未命名事件') AS emergency_name,
                COALESCE(s.name, '未分配人员') AS staff_name,
                e.lng AS emergency_lng,
                e.lat AS emergency_lat,
                s.lng AS staff_lng,
                s.lat AS staff_lat
            FROM dispatch_records d
            LEFT JOIN emergencies e ON e.id = d.emergency_id
            LEFT JOIN staff s ON s.id = d.staff_id
            WHERE d.dispatch_time >= NOW() - (%s::int * INTERVAL '1 day')
            ORDER BY d.staff_id NULLS LAST, d.dispatch_time
            """,
            (int(lookback_days),),
        )
        columns = [item[0] for item in cursor.description]
        rows = [dict(zip(columns, row)) for row in cursor.fetchall()]
    return rows


def fetch_elderly_daily_rows(conn, lookback_days: int = 90) -> List[dict]:
    with conn.cursor() as cursor:
        cursor.execute(
            """
            WITH days AS (
                SELECT generate_series(
                    DATE_TRUNC('day', NOW()) - (%s::int * INTERVAL '1 day'),
                    DATE_TRUNC('day', NOW()),
                    INTERVAL '1 day'
                ) AS day_bucket
            ),
            alarm_day AS (
                SELECT elderly_id, DATE_TRUNC('day', trigger_time) AS day_bucket, COUNT(*)::int AS alarm_count
                FROM alarm_records
                WHERE trigger_time >= NOW() - (%s::int * INTERVAL '1 day')
                GROUP BY elderly_id, DATE_TRUNC('day', trigger_time)
            ),
            emergency_day AS (
                SELECT elderly_id, DATE_TRUNC('day', created_at) AS day_bucket, COUNT(*)::int AS emergency_count
                FROM emergencies
                WHERE created_at >= NOW() - (%s::int * INTERVAL '1 day')
                GROUP BY elderly_id, DATE_TRUNC('day', created_at)
            ),
            route_day AS (
                SELECT
                    elderly_id,
                    DATE_TRUNC('day', start_time) AS day_bucket,
                    COUNT(*)::int AS route_count,
                    COALESCE(AVG(duration), 0)::double precision AS avg_duration
                FROM routes
                WHERE start_time >= NOW() - (%s::int * INTERVAL '1 day')
                GROUP BY elderly_id, DATE_TRUNC('day', start_time)
            ),
            fence_day AS (
                SELECT
                    elderly_id,
                    COUNT(*) FILTER (WHERE status IN ('inactive', '离线', '异常'))::int AS inactive_fence_count
                FROM fences
                GROUP BY elderly_id
            )
            SELECT
                e.id AS elderly_id,
                e.name AS elderly_name,
                e.lng,
                e.lat,
                e.address,
                e.alarm_level,
                e.status,
                d.day_bucket::date AS day_bucket,
                COALESCE(a.alarm_count, 0) AS alarm_count,
                COALESCE(emg.emergency_count, 0) AS emergency_count,
                COALESCE(r.route_count, 0) AS route_count,
                COALESCE(r.avg_duration, 0) AS avg_route_duration,
                COALESCE(f.inactive_fence_count, 0) AS inactive_fence_count
            FROM elderly e
            CROSS JOIN days d
            LEFT JOIN alarm_day a ON a.elderly_id = e.id AND a.day_bucket = d.day_bucket
            LEFT JOIN emergency_day emg ON emg.elderly_id = e.id AND emg.day_bucket = d.day_bucket
            LEFT JOIN route_day r ON r.elderly_id = e.id AND r.day_bucket = d.day_bucket
            LEFT JOIN fence_day f ON f.elderly_id = e.id
            ORDER BY e.id, d.day_bucket
            """,
            (int(lookback_days), int(lookback_days), int(lookback_days), int(lookback_days)),
        )
        columns = [item[0] for item in cursor.description]
        rows = [dict(zip(columns, row)) for row in cursor.fetchall()]
    return rows


def write_status_file(payload: dict) -> None:
    ensure_artifact_dir()
    STATUS_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def read_status_file() -> dict:
    if not STATUS_PATH.exists():
        return {
            "ready": False,
            "modelName": "LSTM-AM",
            "trainedAt": None,
            "models": {},
        }
    try:
        return json.loads(STATUS_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {
            "ready": False,
            "modelName": "LSTM-AM",
            "trainedAt": None,
            "models": {},
        }

