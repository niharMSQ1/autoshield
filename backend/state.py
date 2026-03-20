"""Thread-safe application state for AutoShield."""

from __future__ import annotations

import threading
from typing import Any, Dict, List

import numpy as np

lock = threading.RLock()
_data: Dict[str, Any] = {}


def get_state() -> Dict[str, Any]:
    return _data


def _to_json_value(obj: Any) -> Any:
    """Convert numpy scalars/arrays to native Python so FastAPI can JSON-encode responses."""
    if isinstance(obj, dict):
        return {k: _to_json_value(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_json_value(x) for x in obj]
    if isinstance(obj, tuple):
        return tuple(_to_json_value(x) for x in obj)
    if isinstance(obj, np.ndarray):
        return obj.tolist()
    if isinstance(obj, np.generic):
        return obj.item()
    return obj


def public_snapshot() -> Dict[str, Any]:
    """Copy of state safe for JSON (used by API)."""
    with lock:
        s = _data
        seen = s.get("seen_anomalies") or set()
        seen_serializable: List[List[Any]] = [list(x) for x in seen]
        return {
            "monitoring": bool(s.get("monitoring", False)),
            "last_processes": _to_json_value(list(s.get("last_processes") or [])),
            "anomaly_logs": _to_json_value(list(s.get("anomaly_logs") or [])),
            "action_logs": _to_json_value(list(s.get("action_logs") or [])),
            "recovery_logs": _to_json_value(list(s.get("recovery_logs") or [])),
            "explanation_logs": _to_json_value(list(s.get("explanation_logs") or [])),
            "last_snapshot_info": _to_json_value(dict(s.get("last_snapshot_info") or {})),
            "seen_anomalies": _to_json_value(seen_serializable),
            "attack_sessions": _to_json_value(list(s.get("attack_sessions") or [])),
            "simulated_login_fails_active": bool(s.get("simulated_login_fails_active", False)),
        }
