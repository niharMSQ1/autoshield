"""AutoShield core: monitoring, hybrid detection, response, SIEM, snapshots."""

from __future__ import annotations

# Load .env before reading any os.environ — uvicorn cwd is often not the repo root.
try:
    from pathlib import Path as _Path

    from dotenv import load_dotenv as _load_dotenv

    _backend_dir = _Path(__file__).resolve().parent
    _project_root = _backend_dir.parent
    for _env_path in (_project_root / ".env", _backend_dir / ".env", _Path.cwd() / ".env"):
        if _env_path.is_file():
            _load_dotenv(_env_path, override=True)
except ImportError:
    pass

import glob
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import psutil
from sklearn.ensemble import IsolationForest

from backend.backup_catalog import init_db as init_backup_catalog_db
from backend.backup_catalog import record_backup_run, record_from_emit_event
from backend.state import get_state, lock, public_snapshot


def _env_bool(name: str, default: bool) -> bool:
    v = os.getenv(name)
    if v is None:
        return default
    return v.strip().lower() in ("1", "true", "yes", "on")


# Silent mode (default ON): low CPU/RAM/network — set AUTOSHIELD_SILENT=0 for legacy behavior.
SILENT_MODE = _env_bool("AUTOSHIELD_SILENT", True)

if SILENT_MODE:
    _def_refresh, _def_maxp, _def_snap = "10", "48", "1"
else:
    _def_refresh, _def_maxp, _def_snap = "2", "400", "1"

REFRESH_SECONDS = float(os.getenv("AUTOSHIELD_REFRESH_SECONDS", _def_refresh))
MAX_LOG_ITEMS = 200
MAX_PROCESSES_FOR_ANALYSIS = int(os.getenv("AUTOSHIELD_MAX_PROCESSES", _def_maxp))
SNAPSHOT_INTERVAL_MINUTES = max(1, int(os.getenv("AUTOSHIELD_SNAPSHOT_INTERVAL_MINUTES", _def_snap)))
SNAPSHOT_DIR = os.getenv("AUTOSHIELD_SNAPSHOT_DIR", "autoshield_snapshots").strip()
# Comma-separated paths (relative to project root or absolute). Copied into SNAPSHOT_DIR as real files — no JSON snapshot.
SNAPSHOT_FILE_PATHS_ENV = os.getenv("AUTOSHIELD_SNAPSHOT_FILE_PATHS", ".env.example,README.md").strip()

# Process termination is OFF unless explicitly enabled (prevents killing workloads by default).
AUTO_KILL_ENABLED = _env_bool("AUTOSHIELD_AUTO_KILL", False)

# When auto-kill is on: which suspicion tiers to terminate (high / medium / all).
# high = simulated attack labels, rule+behavioral, very high CPU, or strong IF outlier; medium = other anomalies.
KILL_SUSPICION = os.getenv("AUTOSHIELD_KILL_SUSPICION", "medium").strip().lower()

# Copy suspicious executables into a quarantine folder (before optional kill).
QUARANTINE_ENABLED = _env_bool("AUTOSHIELD_QUARANTINE_ENABLED", True)
QUARANTINE_DIR = os.getenv("AUTOSHIELD_QUARANTINE_DIR", "autoshield_quarantine").strip()

# On first sighting of a new threat, copy user paths (or snapshot dir) to emergency backup.
BACKUP_ON_THREAT = _env_bool("AUTOSHIELD_BACKUP_ON_THREAT", True)
# Only run threat backup when suspicion is at least this level: high | medium | all
BACKUP_THREAT_MIN_LEVEL = os.getenv("AUTOSHIELD_BACKUP_THREAT_MIN_LEVEL", "high").strip().lower()
BACKUP_ROOT = os.getenv("AUTOSHIELD_BACKUP_ROOT", "autoshield_emergency_backups").strip()
# Comma-separated paths (files or folders). If empty, only snapshots are copied.
BACKUP_PATHS_ENV = os.getenv("AUTOSHIELD_BACKUP_PATHS", "").strip()

# Time-based backup (same bundle as threat backup): folder scheduled_backup_<ts> under BACKUP_ROOT.
SCHEDULED_BACKUP_ENABLED = _env_bool("AUTOSHIELD_SCHEDULED_BACKUP", True)
PERIODIC_SCHEDULED_BACKUP_MINUTES = max(
    0, int(os.getenv("AUTOSHIELD_PERIODIC_SCHEDULED_BACKUP_MINUTES", "1"))
)

# Manual “Backup now” button: include quarantine copies (can be large).
MANUAL_INCLUDE_QUARANTINE = _env_bool("AUTOSHIELD_MANUAL_INCLUDE_QUARANTINE", True)
MANUAL_BACKUP_ALLOWED = _env_bool("AUTOSHIELD_MANUAL_BACKUP_ALLOWED", True)

# In silent mode, skip outbound LLM calls unless AUTOSHIELD_LLM_WHEN_SILENT=1
LLM_WHEN_SILENT = _env_bool("AUTOSHIELD_LLM_WHEN_SILENT", False)

# In silent mode, skip SIEM webhook POST unless AUTOSHIELD_SIEM_WEBHOOK_WHEN_SILENT=1
SIEM_WEBHOOK_WHEN_SILENT = _env_bool("AUTOSHIELD_SIEM_WEBHOOK_WHEN_SILENT", False)

# Simulate attack is allowed unless explicitly disabled (AUTOSHIELD_ALLOW_SIMULATE=0)
SIMULATE_ALLOWED = _env_bool("AUTOSHIELD_ALLOW_SIMULATE", True)

CPU_RULE_THRESHOLD = 70.0
# Stricter thresholds for "high" suspicion (kill / isolate priority).
CPU_HIGH_SUSPICION = 90.0
# IsolationForest raw scores are lower (often negative) for outliers; we expose a positive "severity" in API rows.
# High suspicion if ML severity is at least this (equivalent to raw score <= about -0.28).
ANOMALY_SEVERITY_HIGH = 0.28

# Dashboard + POST /api/simulate-attack: selectable synthetic load types.
# Labels are used as `detection_type` for spawned children; login_fails uses mock_data (no subprocess).
SIMULATE_ATTACK_TYPES: List[Dict[str, str]] = [
    {
        "id": "cpu_flood",
        "label": "CPU flood",
        "description": "Tight Python loop to stress one logical CPU.",
    },
    {
        "id": "memory_pressure",
        "label": "Memory pressure",
        "description": "Holds and churns a bounded RAM buffer.",
    },
    {
        "id": "disk_churn",
        "label": "Disk churn",
        "description": "Repeatedly writes small temp files in a bounded folder.",
    },
    {
        "id": "login_fails",
        "label": "Login fails",
        "description": "Mock repeated failed logins (injected process row from mock data).",
    },
]

# detection_type values for simulated attacks / mock login failures (always high suspicion).
SIMULATED_DETECTION_LABELS = frozenset(t["label"] for t in SIMULATE_ATTACK_TYPES)

CRITICAL_PROCESS_NAMES = {
    "system",
    "system idle process",
    "registry",
    "smss.exe",
    "csrss.exe",
    "wininit.exe",
    "winlogon.exe",
    "services.exe",
    "lsass.exe",
    "svchost.exe",
    "fontdrvhost.exe",
    "dwm.exe",
    "memcompression",
    "secure system",
    "cursor.exe",
    "code.exe",
    "chrome.exe",
    "msedge.exe",
    "firefox.exe",
    "electron.exe",
}


def _utc_iso_timestamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def send_siem_event(event_type: str, data: Dict[str, Any]) -> None:
    envelope = {
        "source": "autoshield",
        "event_type": event_type,
        "@timestamp": _utc_iso_timestamp(),
        "host": socket.gethostname(),
        "data": data,
    }
    line = json.dumps(envelope, ensure_ascii=False) + "\n"

    siem_file = os.getenv("AUTOSHIELD_SIEM_FILE", "").strip()
    if siem_file:
        try:
            parent = os.path.dirname(os.path.abspath(siem_file))
            if parent:
                os.makedirs(parent, exist_ok=True)
            with open(siem_file, "a", encoding="utf-8") as f:
                f.write(line)
        except OSError:
            pass
        except Exception:
            pass

    webhook = os.getenv("AUTOSHIELD_SIEM_WEBHOOK_URL", "").strip()
    if not webhook:
        return
    if SILENT_MODE and not SIEM_WEBHOOK_WHEN_SILENT:
        return

    headers = {"Content-Type": "application/json; charset=utf-8"}
    extra = os.getenv("AUTOSHIELD_SIEM_HEADERS", "").strip()
    if extra:
        try:
            headers.update(json.loads(extra))
        except (json.JSONDecodeError, TypeError, ValueError):
            pass
    try:
        req = urllib.request.Request(
            webhook,
            data=json.dumps(envelope, ensure_ascii=False).encode("utf-8"),
            method="POST",
            headers=headers,
        )
        urllib.request.urlopen(req, timeout=10)
    except Exception:
        pass


def _project_root_dir() -> str:
    """Repository / app root (parent of `backend/`)."""
    return os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


def _cleanup_legacy_json_snapshots() -> None:
    """Remove old snapshot_*.json files from before file-copy snapshots."""
    try:
        pattern = os.path.join(SNAPSHOT_DIR, "snapshot_*.json")
        for candidate in glob.glob(pattern):
            try:
                os.remove(candidate)
            except OSError:
                pass
    except Exception:
        pass


def _unique_filename(basename: str, used: set) -> str:
    """Avoid overwriting when two sources share the same basename."""
    if basename not in used:
        used.add(basename)
        return basename
    stem, ext = os.path.splitext(basename)
    n = 1
    while True:
        candidate = f"{stem}_{n}{ext}"
        if candidate not in used:
            used.add(candidate)
            return candidate
        n += 1


def take_state_snapshot(analyzed: List[Dict]) -> Optional[str]:
    """
    Copy configured files into SNAPSHOT_DIR (real files, not a JSON summary).
    Paths in AUTOSHIELD_SNAPSHOT_FILE_PATHS are relative to project root unless absolute.
    """
    try:
        os.makedirs(SNAPSHOT_DIR, exist_ok=True)
    except OSError:
        return None

    root = _project_root_dir()
    raw_list = [p.strip() for p in SNAPSHOT_FILE_PATHS_ENV.split(",") if p.strip()]
    if not raw_list:
        raw_list = [".env.example", "README.md"]

    snap_abs = os.path.abspath(SNAPSHOT_DIR)
    copied: List[str] = []
    errors: List[str] = []

    try:
        used_names: set = set()
        for rel in raw_list:
            src = rel if os.path.isabs(rel) else os.path.join(root, rel)
            src = os.path.abspath(os.path.expanduser(src))
            if not os.path.isfile(src):
                errors.append(f"missing:{rel}")
                continue
            base = os.path.basename(src) or "file"
            fname = _unique_filename(base, used_names)
            dst = os.path.join(snap_abs, fname)
            try:
                shutil.copy2(src, dst)
                copied.append(fname)
            except OSError as ex:
                errors.append(f"{rel}:{ex}")

        _cleanup_legacy_json_snapshots()

        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with lock:
            s = get_state()
            counts = {
                "process_rows_analyzed": len(analyzed),
                "anomalies_logged": len(s.get("anomaly_logs") or []),
                "actions_taken": len(s.get("action_logs") or []),
                "recovery_events": len(s.get("recovery_logs") or []),
            }
            s["last_snapshot_info"] = {
                "path": snap_abs,
                "timestamp": ts,
                "copied_files": copied,
                "errors": errors,
            }
        send_siem_event(
            "state_snapshot",
            {
                "snapshot_path": snap_abs,
                "copied_files": copied,
                "errors": errors,
                "counts": counts,
            },
        )
        return snap_abs
    except Exception:
        return None


def compute_suspicion_level(row: Dict) -> str:
    """Label anomaly severity: high = simulated attack types, mock high-tier labels, extreme CPU, or strong IF outlier."""
    if not row.get("is_anomaly"):
        return "none"
    dt = row.get("detection_type", "")
    cpu = float(row.get("cpu") or 0.0)
    score = float(row.get("anomaly_score") or 0.0)
    # Mock scenario names (see mock_data.MOCK_DETECTION_*): medium tier first.
    from backend.mock_data import MOCK_DETECTION_HIGH, MOCK_DETECTION_MEDIUM

    if dt in MOCK_DETECTION_MEDIUM:
        return "medium"
    if (
        dt in SIMULATED_DETECTION_LABELS
        or dt in MOCK_DETECTION_HIGH
        or dt in ("Rule + behavioral", "Rule + ML", "Rule + AI")
        or cpu >= CPU_HIGH_SUSPICION
        or score >= ANOMALY_SEVERITY_HIGH
    ):
        return "high"
    return "medium"


def should_kill_process(row: Dict) -> bool:
    """When AUTO_KILL is enabled, decide if this row is severe enough to terminate."""
    if not row.get("is_anomaly"):
        return False
    level = row.get("suspicion_level") or compute_suspicion_level(row)
    # High-risk anomalies are always terminated when auto-kill is on.
    if level == "high":
        return True
    if KILL_SUSPICION == "all":
        return True
    if KILL_SUSPICION == "high":
        return False
    if KILL_SUSPICION == "medium":
        return level == "medium"
    return False


def should_emergency_backup_for_threat(item: Dict) -> bool:
    """Whether to run file backup when a new threat is logged."""
    if not BACKUP_ON_THREAT:
        return False
    level = item.get("suspicion_level") or compute_suspicion_level(item)
    if BACKUP_THREAT_MIN_LEVEL == "all":
        return True
    if BACKUP_THREAT_MIN_LEVEL == "medium":
        return level in ("high", "medium")
    return level == "high"


def quarantine_executable(pid: int, process_name: str) -> Optional[str]:
    """Copy the process main executable into QUARANTINE_DIR (best-effort)."""
    if not QUARANTINE_ENABLED:
        return None
    with lock:
        s = get_state()
        qp = s.setdefault("quarantined_pids", set())
        if pid in qp:
            return None
    try:
        exe = psutil.Process(pid).exe()
    except Exception:
        return None
    if not exe or not os.path.isfile(exe):
        return None
    try:
        qdir = os.path.abspath(QUARANTINE_DIR)
        os.makedirs(qdir, exist_ok=True)
        base = os.path.basename(exe)
        dest = os.path.join(qdir, f"{int(time.time())}_pid{pid}_{base}")
        shutil.copy2(exe, dest)
        with lock:
            get_state()["quarantined_pids"].add(pid)
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        append_log(
            "recovery_logs",
            {
                "timestamp": timestamp,
                "pid": pid,
                "name": process_name,
                "message": f"Executable isolated (quarantine): {dest}",
            },
        )
        send_siem_event(
            "process_quarantined",
            {
                "pid": pid,
                "process_name": process_name,
                "quarantine_path": dest,
                "timestamp_local": timestamp,
            },
        )
        return dest
    except Exception as ex:
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        append_log(
            "recovery_logs",
            {
                "timestamp": timestamp,
                "pid": pid,
                "name": process_name,
                "message": f"Quarantine failed (file may be locked): {ex}",
            },
        )
        return None


def emit_backup_bundle(dest_root: str, meta: Dict[str, Any], siem_event: str) -> Optional[str]:
    """Copy BACKUP_PATHS or snapshot dir into dest_root; write manifest; log; SIEM."""
    paths = [p.strip() for p in BACKUP_PATHS_ENV.split(",") if p.strip()]
    if paths:
        for p in paths:
            if not os.path.exists(p):
                continue
            try:
                if os.path.isdir(p):
                    base = os.path.basename(p.rstrip(os.sep)) or "folder"
                    shutil.copytree(p, os.path.join(dest_root, base), dirs_exist_ok=True)
                else:
                    shutil.copy2(p, dest_root)
            except Exception:
                pass
    else:
        snap = os.path.abspath(SNAPSHOT_DIR)
        if os.path.isdir(snap):
            try:
                shutil.copytree(snap, os.path.join(dest_root, "snapshots"), dirs_exist_ok=True)
            except Exception:
                pass
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    meta = {**meta, "timestamp_local": ts}
    try:
        with open(os.path.join(dest_root, "manifest.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=2, ensure_ascii=False)
    except OSError:
        pass
    append_log(
        "recovery_logs",
        {
            "timestamp": ts,
            "pid": meta.get("pid", 0),
            "name": meta.get("process_name") or meta.get("name") or "backup",
            "message": meta.get("log_message", f"Backup bundle: {dest_root}"),
        },
    )
    send_siem_event(siem_event, {"backup_path": os.path.abspath(dest_root), **meta})
    try:
        record_from_emit_event(siem_event, dest_root, meta)
    except Exception:
        pass
    return dest_root


def emergency_backup_for_threat(anomaly: Dict) -> Optional[str]:
    """Mirror configured paths (or snapshot dir) when a new threat is seen."""
    if not BACKUP_ON_THREAT:
        return None
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    dest_root = os.path.join(os.path.abspath(BACKUP_ROOT), f"threat_backup_{ts}")
    try:
        os.makedirs(dest_root, exist_ok=True)
    except OSError:
        return None
    meta = {
        "reason": "threat_detected",
        "pid": anomaly.get("pid"),
        "process_name": anomaly.get("name"),
        "detection_type": anomaly.get("detection_type"),
        "suspicion_level": anomaly.get("suspicion_level"),
        "log_message": f"Threat backup (threat_detected): {dest_root}",
    }
    return emit_backup_bundle(dest_root, meta, "emergency_backup")


def scheduled_backup_run() -> Optional[str]:
    """Periodic file backup under scheduled_backup_<timestamp>."""
    if not SCHEDULED_BACKUP_ENABLED:
        return None
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    dest_root = os.path.join(os.path.abspath(BACKUP_ROOT), f"scheduled_backup_{ts}")
    try:
        os.makedirs(dest_root, exist_ok=True)
    except OSError:
        return None
    meta = {
        "reason": "scheduled_periodic",
        "process_name": "scheduled",
        "log_message": f"Scheduled periodic backup: {dest_root}",
    }
    return emit_backup_bundle(dest_root, meta, "scheduled_backup")


def manual_full_backup() -> Dict[str, Any]:
    """
    User-triggered backup: copies configured paths plus AutoShield data
    (snapshots, optional quarantine, SIEM file, JSON state export).
    """
    initialize_state()
    if not MANUAL_BACKUP_ALLOWED:
        return {
            "status": "skipped",
            "message": "Manual backup disabled (set AUTOSHIELD_MANUAL_BACKUP_ALLOWED=1).",
        }

    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    abs_root = os.path.abspath(BACKUP_ROOT)
    try:
        os.makedirs(abs_root, exist_ok=True)
    except OSError as e:
        return {"status": "error", "message": f"Cannot create backup root: {e}"}

    dest_root = os.path.join(abs_root, f"manual_backup_{ts}")
    try:
        os.makedirs(dest_root, exist_ok=True)
    except OSError as e:
        return {"status": "error", "message": f"Cannot create backup folder: {e}"}

    included: List[str] = []
    errors: List[str] = []

    def _copy_one(src: str, slot_name: str) -> None:
        src = os.path.abspath(os.path.expanduser(src.strip()))
        if not os.path.exists(src):
            errors.append(f"missing: {src}")
            return
        dst = os.path.join(dest_root, slot_name)
        try:
            if os.path.isdir(src):
                if os.path.exists(dst):
                    shutil.rmtree(dst)
                shutil.copytree(src, dst)
            else:
                shutil.copy2(src, dst)
            included.append(slot_name)
        except Exception as ex:
            errors.append(f"{src}: {ex}")

    # 1) User / configured paths (same as threat backup)
    for raw in [p.strip() for p in BACKUP_PATHS_ENV.split(",") if p.strip()]:
        base = os.path.basename(raw.rstrip(os.sep)) or "user_path"
        safe_name = f"user_{base}"
        n = safe_name
        i = 0
        while os.path.exists(os.path.join(dest_root, n)):
            i += 1
            n = f"{safe_name}_{i}"
        _copy_one(raw, n)

    # 2) JSON snapshots — ensure SNAPSHOT_DIR exists and has at least one file first.
    # Periodic snapshots only run every N minutes; manual backup should always bundle current data.
    try:
        with lock:
            analyzed = list(get_state().get("last_processes") or [])
        if not analyzed:
            raw = monitor_processes()
            if len(raw) > MAX_PROCESSES_FOR_ANALYSIS:
                raw = raw[:MAX_PROCESSES_FOR_ANALYSIS]
            with lock:
                model = get_state()["model"]
            analyzed = detect_anomalies(raw, model)
        snap_path = take_state_snapshot(analyzed)
        if not snap_path:
            errors.append("take_state_snapshot returned no path (check disk permissions)")
    except Exception as ex:
        errors.append(f"snapshot_refresh: {ex}")

    snap_abs = os.path.abspath(SNAPSHOT_DIR)
    if os.path.isdir(snap_abs):
        _copy_one(snap_abs, "snapshots")
    else:
        errors.append(f"snapshot directory missing after refresh: {snap_abs}")

    # 3) Quarantine folder (isolated executables)
    if MANUAL_INCLUDE_QUARANTINE:
        q_abs = os.path.abspath(QUARANTINE_DIR)
        if os.path.isdir(q_abs):
            _copy_one(q_abs, "quarantine")

    # 4) SIEM file (if configured)
    siem_file = os.getenv("AUTOSHIELD_SIEM_FILE", "").strip()
    if siem_file and os.path.isfile(siem_file):
        try:
            siem_dest = os.path.join(dest_root, "siem")
            os.makedirs(siem_dest, exist_ok=True)
            shutil.copy2(siem_file, os.path.join(siem_dest, os.path.basename(siem_file)))
            included.append("siem/" + os.path.basename(siem_file))
        except Exception as ex:
            errors.append(f"siem file: {ex}")

    # 5) Full state export (logs, last processes snapshot, etc.)
    try:
        with lock:
            state_payload = public_snapshot()
        # public_snapshot is already JSON-friendly via _to_json_value
        state_path = os.path.join(dest_root, "state_export.json")
        with open(state_path, "w", encoding="utf-8") as f:
            json.dump(state_payload, f, indent=2, ensure_ascii=False)
        included.append("state_export.json")
    except Exception as ex:
        errors.append(f"state_export: {ex}")

    meta = {
        "reason": "manual_backup",
        "timestamp_local": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "hostname": socket.gethostname(),
        "included": included,
        "errors": errors,
        "destination": os.path.abspath(dest_root),
    }
    try:
        with open(os.path.join(dest_root, "manifest.json"), "w", encoding="utf-8") as f:
            json.dump(meta, f, indent=2, ensure_ascii=False)
    except OSError:
        pass

    ts_log = meta["timestamp_local"]
    append_log(
        "recovery_logs",
        {
            "timestamp": ts_log,
            "pid": 0,
            "name": "manual_backup",
            "message": f"Manual full backup: {dest_root}",
        },
    )
    send_siem_event("manual_backup", {"backup_path": os.path.abspath(dest_root), **meta})

    try:
        record_backup_run("manual", dest_root, meta=meta, errors=errors)
    except Exception:
        pass

    return {
        "status": "ok",
        "path": os.path.abspath(dest_root),
        "included": included,
        "errors": errors,
        "message": f"Backup written to {dest_root}",
    }


def maybe_periodic_snapshot(analyzed: List[Dict]) -> None:
    with lock:
        s = get_state()
        now = time.time()
        interval_sec = SNAPSHOT_INTERVAL_MINUTES * 60
        last = s.get("last_snapshot_ts")
        if last is None:
            s["last_snapshot_ts"] = now
            return
        if now - float(last) < interval_sec:
            return
        s["last_snapshot_ts"] = now
    take_state_snapshot(analyzed)


def maybe_periodic_scheduled_backup() -> None:
    """Run scheduled_backup_* folder copy every PERIODIC_SCHEDULED_BACKUP_MINUTES."""
    if not SCHEDULED_BACKUP_ENABLED or PERIODIC_SCHEDULED_BACKUP_MINUTES <= 0:
        return
    with lock:
        s = get_state()
        now = time.time()
        interval_sec = PERIODIC_SCHEDULED_BACKUP_MINUTES * 60
        last = s.get("last_scheduled_backup_ts")
        if last is None:
            s["last_scheduled_backup_ts"] = now
            return
        if now - float(last) < interval_sec:
            return
        s["last_scheduled_backup_ts"] = now
    scheduled_backup_run()


def build_isolation_forest() -> IsolationForest:
    rng = np.random.default_rng(seed=42)
    if SILENT_MODE:
        n_samples = 400
        n_estimators = 48
        contamination = 0.06
    else:
        n_samples = 2000
        n_estimators = 200
        contamination = 0.05
    cpu_normal = np.clip(rng.normal(loc=20, scale=10, size=n_samples), 0, 75)
    mem_normal = np.clip(rng.normal(loc=30, scale=12, size=n_samples), 0, 85)
    training_data = np.column_stack((cpu_normal, mem_normal))

    model = IsolationForest(
        n_estimators=n_estimators,
        contamination=contamination,
        random_state=42,
        n_jobs=1,
    )
    model.fit(training_data)
    return model


def initialize_state() -> None:
    with lock:
        s = get_state()
        if s.get("initialized"):
            return

        s["initialized"] = True
        # Silent mode starts paused so the machine stays idle until you enable monitoring in the UI.
        s["monitoring"] = not SILENT_MODE
        s["anomaly_logs"] = []
        s["action_logs"] = []
        s["recovery_logs"] = []
        s["explanation_logs"] = []
        s["explanation_cache"] = {}
        s["seen_anomalies"] = set()
        s["acted_pids"] = set()
        s["quarantined_pids"] = set()
        s["attack_sessions"] = []
        s["simulated_login_fails_active"] = False
        s["last_processes"] = []
        s["last_snapshot_ts"] = time.time()
        s["last_scheduled_backup_ts"] = time.time()
        s["last_snapshot_info"] = {}
        s["model"] = build_isolation_forest()

    try:
        init_backup_catalog_db()
    except Exception:
        pass


def append_log(log_key: str, item: Dict) -> None:
    with lock:
        s = get_state()
        s[log_key].append(item)
        if len(s[log_key]) > MAX_LOG_ITEMS:
            s[log_key] = s[log_key][-MAX_LOG_ITEMS:]


def monitor_processes() -> List[Dict]:
    processes: List[Dict] = []

    for proc in psutil.process_iter(attrs=["pid", "name", "memory_percent"]):
        try:
            pid = proc.info["pid"]
            name = proc.info["name"] or "Unknown"
            cpu = float(proc.cpu_percent(interval=None))
            memory = float(proc.info.get("memory_percent") or 0.0)
            try:
                ppid = int(proc.ppid())
            except Exception:
                ppid = 0

            if np.isnan(cpu) or cpu < 0:
                cpu = 0.0
            if np.isnan(memory) or memory < 0:
                memory = 0.0

            processes.append(
                {
                    "pid": pid,
                    "ppid": ppid,
                    "name": name,
                    "cpu": round(min(cpu, 100.0), 2),
                    "memory": round(min(memory, 100.0), 2),
                }
            )
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue
        except Exception:
            continue

    processes.sort(key=lambda p: p["cpu"], reverse=True)
    return processes


def detect_anomalies(processes: List[Dict], model: IsolationForest) -> List[Dict]:
    if not processes:
        return []
    features = np.array([[p["cpu"], p["memory"]] for p in processes], dtype=float)
    ai_predictions = model.predict(features)
    ai_scores = model.decision_function(features)

    analyzed = []
    for idx, proc in enumerate(processes):
        # sklearn/numpy comparisons return numpy.bool_ — FastAPI JSON cannot encode that.
        rule_anomaly = bool(proc["cpu"] > CPU_RULE_THRESHOLD)
        ai_anomaly = bool(ai_predictions[idx] == -1)
        is_anomaly = rule_anomaly or ai_anomaly

        if rule_anomaly and ai_anomaly:
            detection_type = "Rule + behavioral"
        elif rule_anomaly:
            detection_type = "Rule"
        elif ai_anomaly:
            detection_type = "Behavioral"
        else:
            detection_type = "Normal"

        raw_score = float(np.asarray(ai_scores[idx]).item())
        # IsolationForest: lower raw = more abnormal. UI shows non-negative severity (higher = more anomalous).
        severity_score = max(0.0, -raw_score) if raw_score < 0 else 0.0

        row = {
            **proc,
            "anomaly_score": severity_score,
            "anomaly_score_raw": raw_score,
            "rule_anomaly": rule_anomaly,
            "ai_anomaly": ai_anomaly,
            "is_anomaly": is_anomaly,
            "detection_type": detection_type,
            "status": "⚠️ Anomaly" if is_anomaly else "Normal",
        }
        row["suspicion_level"] = compute_suspicion_level(row)
        # Replace generic ML labels with fixed mock attack scenario names (not OS-derived).
        if row["detection_type"] in ("Behavioral", "Rule + behavioral"):
            from backend.mock_data import mock_detection_label_for_pid

            row["detection_type"] = mock_detection_label_for_pid(row["suspicion_level"], row["pid"])
        analyzed.append(row)

    analyzed.sort(key=lambda p: p["cpu"], reverse=True)
    return analyzed


def _label_for_attack_type_id(type_id: str) -> str:
    for t in SIMULATE_ATTACK_TYPES:
        if t["id"] == type_id:
            return t["label"]
    return type_id


def apply_simulated_attack_detection_types(analyzed: List[Dict]) -> List[Dict]:
    """
    Override detection_type for PIDs we spawned via simulate-attack so the UI shows
    CPU flood / Memory pressure / Disk churn instead of generic behavioral labels.
    """
    with lock:
        sessions = list(get_state().get("attack_sessions") or [])
    pid_to_type = {s["pid"]: s["type"] for s in sessions if s.get("pid")}
    for row in analyzed:
        pid = row.get("pid")
        if pid in pid_to_type:
            label = _label_for_attack_type_id(pid_to_type[pid])
            row["detection_type"] = label
            row["simulated_attack"] = True
            row["is_anomaly"] = True
            row["status"] = "⚠️ Anomaly"
            row["suspicion_level"] = compute_suspicion_level(row)
    return analyzed


def _normalize_chat_base(url: str) -> str:
    """Fix common typo :8000v1 -> :8000/v1 (missing slash before v1)."""
    url = url.strip().rstrip("/")
    return re.sub(r":(\d+)v1\b", r":\1/v1", url)


def _strip_env_val(raw: Optional[str]) -> str:
    if not raw:
        return ""
    return raw.strip().strip('"').strip("'").strip()


def _get_env_first(*names: str) -> str:
    for n in names:
        v = _strip_env_val(os.getenv(n))
        if v:
            return v
    return ""


def _resolve_llm_credentials() -> Optional[Dict[str, str]]:
    """
    Prefer local OpenAI-compatible (vLLM) AI_CHAT_* vars over OPENAI_*.
    Never log api_key. Strips quotes around values (common in .env).
    """
    key = _get_env_first("AI_CHAT_API_KEY", "AI_API_KEY")
    if key:
        base = _get_env_first("AI_CHAT_URL")
        if not base:
            base = "http://127.0.0.1:8000/v1"
        base = _normalize_chat_base(base)
        model = _get_env_first("AI_CHAT_MODEL") or "gpt-4o-mini"
        return {"base_url": base, "api_key": key, "model": model, "source": "ai_chat"}
    key = _get_env_first("OPENAI_API_KEY")
    if not key:
        return None
    return {
        "base_url": _get_env_first("OPENAI_BASE_URL") or "https://api.openai.com/v1",
        "api_key": key,
        "model": _get_env_first("OPENAI_MODEL") or "gpt-4o-mini",
        "source": "openai",
    }


def _llm_should_run() -> bool:
    cfg = _resolve_llm_credentials()
    if not cfg:
        return False
    if cfg["source"] == "ai_chat":
        if _env_bool("AI_CHAT_WHEN_SILENT", True):
            return True
        return (not SILENT_MODE) or LLM_WHEN_SILENT
    if SILENT_MODE and not LLM_WHEN_SILENT:
        return False
    return True


def llm_runtime_info() -> Dict[str, Any]:
    """Safe subset for GET /api/dashboard (no secrets)."""
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    env_path = root / ".env"
    cfg = _resolve_llm_credentials()
    if not cfg:
        return {
            "configured": False,
            "source": None,
            "model": None,
            "base_url": None,
            "will_call": False,
            "project_env_path": str(env_path),
            "project_env_exists": env_path.is_file(),
            "hint": (
                f"Create {env_path} with AI_CHAT_API_KEY and AI_CHAT_URL (copy from .env.example)."
                if not env_path.is_file()
                else "Set AI_CHAT_API_KEY (or OPENAI_API_KEY) in .env and restart the API."
            ),
        }
    base = cfg["base_url"]
    will = _llm_should_run()
    return {
        "configured": True,
        "source": cfg["source"],
        "model": cfg["model"],
        "base_url": base,
        "will_call": will,
        "project_env_path": str(env_path),
        "project_env_exists": env_path.is_file(),
        "hint": (
            "LLM disabled by silent rules. Set AUTOSHIELD_LLM_WHEN_SILENT=1 or AI_CHAT_WHEN_SILENT=1."
            if not will
            else ""
        ),
    }


def offline_remediation_guidance(
    process_name: str,
    cpu: float,
    memory: float,
    detection_type: str,
    suspicion_level: str,
) -> str:
    """
    Actionable Windows triage when no LLM is available. Not a verdict — standard SOC-style steps.
    """
    tier = (suspicion_level or "medium").lower()
    dt = detection_type or "Unknown"
    lines = [
        "### What this signal means",
        f"- AutoShield flagged **{process_name}** as anomalous ({dt}; suspicion **{tier}**).",
        f"- Observed load: **CPU {cpu:.1f}%**, **memory {memory:.1f}%** (rule threshold and/or behavioral outlier).",
        "- This is **not** a malware conviction; many legitimate apps spike CPU briefly.",
        "",
        "### Remediation — do these in order",
        "1. **Identify the binary**: Task Manager → Details → right‑click the PID → *Open file location*. Note folder (e.g. Program Files vs. Temp).",
        "2. **Parent process**: In Task Manager or Process Explorer, check which process started this one (unexpected parents are higher risk).",
        "3. **Signature / reputation**: Right‑click the `.exe` → Properties → Digital Signatures (if missing or wrong publisher, treat as higher risk).",
        "4. **Stability test**: If safe, end the task once and see if it restarts unexpectedly or triggers again without your action.",
        "5. **Updates**: If it is a known vendor app (browser, AV, IDE), install pending Windows/app updates before assuming compromise.",
        "6. **Network** (if suspicious): isolate host from network briefly and capture firewall logs; do not expose RDP without MFA.",
        "7. **When to escalate**: persistently high CPU from an unknown unsigned binary under `%TEMP%` or `%AppData%` → escalate to security / reimage per policy.",
        "",
        "### Termination (only if justified)",
        "- Prefer **quarantine / uninstall** over blind kill for system services (`svchost`, SearchIndexer, AV agents) — killing them can break Windows.",
        f"- If tier is **high** and policy allows, AutoShield may terminate **after** quarantine; otherwise monitor and collect evidence first.",
        "",
        "### Optional: AI analysis",
        "- Add **AI_CHAT_API_KEY** + **AI_CHAT_URL** in the project `.env` and restart the API for model-written remediation text.",
    ]
    return "\n".join(lines)


def is_critical_process(pid: int, process_name: str) -> bool:
    lower_name = (process_name or "").lower()
    current_pid = os.getpid()
    parent_pid = os.getppid()

    if pid in {0, 4, current_pid, parent_pid}:
        return True
    if lower_name in CRITICAL_PROCESS_NAMES:
        return True
    if "streamlit" in lower_name:
        return True
    if "uvicorn" in lower_name:
        return True
    return False


def generate_explanation(
    process_name: str,
    cpu: float,
    detection_type: str,
    memory: float = 0.0,
    suspicion_level: str = "",
) -> Tuple[str, str, str]:
    """
    Returns (explanation_markdown, llm_source, llm_model) for logging.
    llm_source: ai_chat | openai | offline | offline_silent | offline_http
    """
    cache_key = (
        f"{process_name}|{round(cpu, 1)}|{round(memory, 1)}|{detection_type}|{suspicion_level}"
    )
    with lock:
        cache = get_state()["explanation_cache"]
        cached = cache.get(cache_key)
    if isinstance(cached, dict):
        return cached["text"], cached["src"], cached["model"]
    if isinstance(cached, str):
        return cached, "legacy", "unknown"

    from pathlib import Path

    root_env = Path(__file__).resolve().parent.parent / ".env"
    offline = offline_remediation_guidance(
        process_name, cpu, memory, detection_type, suspicion_level
    )
    env_note = (
        f"\n\n---\n*To enable AI-written analysis, add `AI_CHAT_API_KEY` (and `AI_CHAT_URL`) "
        f"to `{root_env}` and restart uvicorn.*"
    )

    def _save(text: str, src: str, model: str) -> Tuple[str, str, str]:
        with lock:
            get_state()["explanation_cache"][cache_key] = {
                "text": text,
                "src": src,
                "model": model,
            }
        return text, src, model

    cfg = _resolve_llm_credentials()
    if not cfg:
        return _save(offline + env_note, "offline", "built-in")

    if not _llm_should_run():
        silent_extra = (
            "\n\n---\n*LLM calls are disabled by silent-mode rules. "
            "Set `AUTOSHIELD_LLM_WHEN_SILENT=1` or `AI_CHAT_WHEN_SILENT=1` and restart.*"
        )
        return _save(offline + silent_extra, "offline_silent", "built-in")

    base_url = cfg["base_url"]
    api_key = cfg["api_key"]
    model = cfg["model"]
    timeout = (
        float(os.getenv("AI_CHAT_TIMEOUT", "120"))
        if cfg["source"] == "ai_chat"
        else float(os.getenv("OPENAI_TIMEOUT", "45"))
    )

    system = (
        "You are a senior Windows security analyst. The user runs a local process monitor that "
        "flags anomalies using CPU/memory rules and ML — false positives are possible.\n"
        "Your job is to give PRACTICAL REMEDIATION the operator can follow today.\n"
        "Always structure your answer with these exact headings (markdown):\n"
        "## Summary\n"
        "## Likely benign explanations\n"
        "## Likely suspicious indicators\n"
        "## Verification (safe steps)\n"
        "## Remediation (numbered steps; include uninstall/update/service restart where relevant)\n"
        "## When termination might be appropriate vs. when to only monitor\n"
        "Be specific to the process name and detection type. Do not claim malware without evidence. "
        "If the process is a common Windows component (e.g. svchost, SearchIndexer), warn against "
        "killing it carelessly."
    )
    user_msg = (
        f"Process: {process_name}\n"
        f"CPU %: {cpu}\n"
        f"Memory %: {memory}\n"
        f"Detection: {detection_type}\n"
        f"Suspicion tier: {suspicion_level or 'unknown'}\n"
    )

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user_msg},
        ],
        "temperature": 0.2,
        "max_tokens": min(1536, int(os.getenv("AI_CHAT_MAX_TOKENS", "1024"))),
    }

    request = urllib.request.Request(
        url=f"{base_url}/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
    )

    http_tail = (
        "\n\n---\n*LLM request failed (network/server). Fallback guidance is above. "
        "Confirm vLLM is reachable at AI_CHAT_URL and the model is loaded.*"
    )

    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            data = json.loads(response.read().decode("utf-8"))
            text = (
                data.get("choices", [{}])[0]
                .get("message", {})
                .get("content", "")
                .strip()
            )
            if not text:
                return _save(offline + http_tail, "offline_http", "built-in")
            return _save(text, cfg["source"], model)
    except urllib.error.HTTPError:
        return _save(offline + http_tail, "offline_http", "built-in")
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        return _save(offline + http_tail, "offline_http", "built-in")
    except Exception:
        return _save(offline + http_tail, "offline_http", "built-in")


def _proc_node(p: psutil.Process) -> Dict[str, Any]:
    """Single process snapshot for trees (JSON-safe)."""
    pid = p.pid
    name = "?"
    exe_path = ""
    cmdline = ""
    try:
        name = p.name() or "?"
    except Exception:
        pass
    try:
        exe_path = p.exe() or ""
    except Exception:
        pass
    try:
        cl = p.cmdline()
        if isinstance(cl, (list, tuple)):
            cmdline = " ".join(str(x) for x in cl)
        else:
            cmdline = str(cl)
    except Exception:
        pass
    return {
        "pid": pid,
        "name": name,
        "exe_path": exe_path,
        "command_line": cmdline,
    }


def _ancestor_chain(pid: int) -> List[Dict[str, Any]]:
    """Root → … → target (best-effort)."""
    chain: List[Dict[str, Any]] = []
    seen = set()
    try:
        cur: Optional[psutil.Process] = psutil.Process(pid)
    except Exception:
        return []
    while cur is not None and cur.pid not in seen:
        seen.add(cur.pid)
        try:
            chain.append(_proc_node(cur))
        except Exception:
            break
        if cur.pid in (0, 4):
            break
        try:
            par = cur.parent()
        except Exception:
            break
        if par is None or par.pid == cur.pid:
            break
        cur = par
    chain.reverse()
    return chain


def _child_nodes(pid: int) -> List[Dict[str, Any]]:
    try:
        p = psutil.Process(pid)
        kids = p.children(recursive=False)
    except Exception:
        return []
    out: List[Dict[str, Any]] = []
    for c in kids[:40]:
        try:
            out.append(_proc_node(c))
        except Exception:
            continue
    return out


def _find_latest_log_for_pid(log_key: str, pid: int) -> Optional[Dict[str, Any]]:
    with lock:
        logs = list(get_state().get(log_key) or [])
    for e in reversed(logs):
        try:
            if int(e.get("pid", -1)) == pid:
                return dict(e)
        except Exception:
            continue
    return None


def _action_response_summary(pid: int, process_name: str) -> Dict[str, Any]:
    """Explain what AutoShield did or skipped (quarantine / kill / critical)."""
    with lock:
        s = get_state()
        quarantined = pid in (s.get("quarantined_pids") or set())
        terminated = pid in (s.get("acted_pids") or set())

    critical = is_critical_process(pid, process_name)

    parts: List[str] = []
    if critical:
        parts.append(
            "Response actions are skipped for this PID class (critical / protected process policy)."
        )
    if quarantined:
        parts.append("Executable was copied to the quarantine folder (best-effort).")
    if terminated:
        parts.append("Process was terminated by AutoShield after detection (per kill policy).")
    if not quarantined and not terminated and not critical:
        if not QUARANTINE_ENABLED:
            parts.append("Quarantine is disabled (`AUTOSHIELD_QUARANTINE_ENABLED=0`).")
        if not AUTO_KILL_ENABLED:
            parts.append("Auto-kill is off (`AUTOSHIELD_AUTO_KILL=0`) — no automatic termination was applied.")
        if QUARANTINE_ENABLED and AUTO_KILL_ENABLED and not parts:
            parts.append(
                "No quarantine or termination is recorded for this PID in the current API session "
                "(process may have exited first, or thresholds/policy did not trigger a response)."
            )

    summary = " ".join(parts) if parts else "No automated response recorded for this PID in the current session."

    return {
        "summary": summary,
        "quarantined": quarantined,
        "terminated": terminated,
        "critical_skip": critical,
        "auto_kill_enabled": AUTO_KILL_ENABLED,
        "quarantine_enabled": QUARANTINE_ENABLED,
    }


def build_action_detail(
    pid_raw: str,
    name: str = "",
    detection_type: str = "",
    action: str = "",
) -> Dict[str, Any]:
    """
    JSON payload for GET /api/action-detail/{pid}.
    `pid_raw` may be `demo` or a positive integer string.
    """
    raw = (pid_raw or "").strip()
    lowered = raw.lower()
    if lowered in ("demo", "sample", "mock"):
        return _action_detail_demo_payload(name, detection_type, action)

    try:
        pid = int(raw)
    except ValueError:
        return _action_detail_demo_payload(name, detection_type, action)

    if pid <= 0:
        return _action_detail_demo_payload(name, detection_type, action)

    name_hint = (name or "").strip()
    det_hint = (detection_type or "").strip()
    action_hint = (action or "").strip()

    alive = True
    proc_name = name_hint or "unknown"
    exe_path = ""
    cmdline_str = ""

    try:
        proc = psutil.Process(pid)
        proc_name = proc.name() or proc_name
        exe_path = proc.exe() or ""
        cl = proc.cmdline()
        if isinstance(cl, (list, tuple)):
            cmdline_str = " ".join(str(x) for x in cl)
        else:
            cmdline_str = str(cl)
    except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
        alive = False
    except Exception:
        alive = False

    if not alive:
        alog = _find_latest_log_for_pid("action_logs", pid)
        if alog:
            proc_name = str(alog.get("name") or proc_name)
            det_hint = str(alog.get("detection_type") or det_hint)
            action_hint = str(alog.get("action") or action_hint)

    ancestors = _ancestor_chain(pid) if alive else []
    children = _child_nodes(pid) if alive else []

    action_info = _action_response_summary(pid, proc_name)

    return {
        "demo": False,
        "pid": pid,
        "process_alive": alive,
        "name": proc_name,
        "detection_type": det_hint,
        "action_log": action_hint,
        "execution": {
            "command_line": cmdline_str or ("(process not running — unavailable)" if not alive else ""),
            "filepath": exe_path or ("(process not running — unavailable)" if not alive else ""),
        },
        "process_tree": {
            "ancestors": ancestors,
            "children": children,
            "text": _format_process_tree_text(ancestors, children, pid),
        },
        "action_blocked": action_info,
    }


def _format_process_tree_text(
    ancestors: List[Dict[str, Any]], children: List[Dict[str, Any]], target_pid: int
) -> str:
    lines: List[str] = []
    for i, n in enumerate(ancestors):
        indent = "  " * i
        mark = " ← target" if n.get("pid") == target_pid else ""
        lines.append(f"{indent}├ {n.get('name')} (pid {n.get('pid')}){mark}")
    if not ancestors:
        lines.append("(No live parent chain — process may have exited or access was denied.)")
    if children:
        lines.append("  Children:")
        for c in children:
            lines.append(f"    • {c.get('name')} (pid {c.get('pid')})")
    return "\n".join(lines)


def _action_detail_demo_payload(name: str, detection_type: str, action: str) -> Dict[str, Any]:
    proc_name = (name or "Demo process").strip() or "Demo process"
    det = (detection_type or "Demo detection").strip() or "Demo detection"
    act = (action or "Demo action row").strip() or "Demo action row"
    exe_path = r"C:\Demo\example_response.exe"
    cmdline_str = f'"{exe_path}" --demo-worker'
    fake_pid = 99001
    ancestors = [
        {
            "pid": 4,
            "name": "System",
            "exe_path": "",
            "command_line": "",
        },
        {
            "pid": 512,
            "name": "services.exe",
            "exe_path": r"C:\Windows\System32\services.exe",
            "command_line": r"C:\Windows\System32\services.exe",
        },
        {
            "pid": fake_pid,
            "name": proc_name,
            "exe_path": exe_path,
            "command_line": cmdline_str,
        },
    ]
    children = [
        {"pid": 99010, "name": "conhost.exe", "exe_path": r"C:\Windows\System32\conhost.exe", "command_line": "conhost.exe"},
    ]
    return {
        "demo": True,
        "pid": fake_pid,
        "process_alive": False,
        "name": proc_name,
        "detection_type": det,
        "action_log": act,
        "execution": {
            "command_line": cmdline_str,
            "filepath": exe_path,
        },
        "process_tree": {
            "ancestors": ancestors,
            "children": children,
            "text": _format_process_tree_text(ancestors, children, fake_pid),
        },
        "action_blocked": {
            "summary": "This is a **demo** row — no live process or automated response on this machine.",
            "quarantined": False,
            "terminated": False,
            "critical_skip": False,
            "auto_kill_enabled": AUTO_KILL_ENABLED,
            "quarantine_enabled": QUARANTINE_ENABLED,
        },
    }


def respond_to_threat(anomaly: Dict) -> None:
    if not anomaly["is_anomaly"]:
        return
    if anomaly.get("mock_row"):
        return
    pid = anomaly["pid"]
    name = anomaly["name"]
    detection_type = anomaly["detection_type"]

    if is_critical_process(pid, name):
        return

    # Isolate executable (best-effort) before any termination.
    quarantine_executable(pid, name)

    if not AUTO_KILL_ENABLED or not should_kill_process(anomaly):
        return

    with lock:
        s = get_state()
        if pid in s["acted_pids"]:
            return

    try:
        proc = psutil.Process(pid)
        proc.terminate()
        try:
            proc.wait(timeout=1.5)
        except psutil.TimeoutExpired:
            proc.kill()

        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with lock:
            s = get_state()
            s["acted_pids"].add(pid)
            append_log(
                "action_logs",
                {
                    "timestamp": timestamp,
                    "pid": pid,
                    "name": name,
                    "detection_type": detection_type,
                    "action": "Terminated process",
                },
            )
            append_log(
                "recovery_logs",
                {
                    "timestamp": timestamp,
                    "pid": pid,
                    "name": name,
                    "message": "System restored to safe state",
                },
            )
        send_siem_event(
            "process_terminated",
            {
                "pid": pid,
                "process_name": name,
                "detection_type": detection_type,
                "action": "Terminated process",
                "recovery_message": "System restored to safe state",
                "timestamp_local": timestamp,
            },
        )
    except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
        return
    except Exception:
        return


_SIMULATE_IDS = frozenset(t["id"] for t in SIMULATE_ATTACK_TYPES)


def _spawn_simulate_child(kind: str) -> Optional[int]:
    """Start one synthetic child process for `kind`. Returns PID or None."""
    if kind == "cpu_flood":
        code = "import time\nx=1\nwhile True:\n    x=(x*3)%1000003\n"
    elif kind == "memory_pressure":
        code = (
            "import time\n"
            "buf=bytearray(64*1024*1024)\n"
            "while True:\n"
            "    for i in range(0,len(buf),16384):\n"
            "        buf[i]=(buf[i]+1)%256\n"
            "    time.sleep(0.05)\n"
        )
    elif kind == "disk_churn":
        code = (
            "import os, tempfile, time\n"
            "d=tempfile.mkdtemp(prefix='autoshield_sim_')\n"
            "i=0\n"
            "while True:\n"
            "    p=os.path.join(d,'chunk_%d'%(i%40))\n"
            "    f=open(p,'wb'); f.write(os.urandom(128*1024)); f.close()\n"
            "    i+=1\n"
            "    time.sleep(0.04)\n"
        )
    else:
        return None
    try:
        process = subprocess.Popen(
            [sys.executable, "-c", code],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            stdin=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
        )
        return process.pid
    except Exception:
        return None


def simulate_attack(types: Optional[List[str]] = None) -> Dict[str, Any]:
    """
    Spawn one child process per selected attack type (testing / demos).
    `types` uses ids from SIMULATE_ATTACK_TYPES (default: cpu_flood only).
    login_fails enables a mock process row (see mock_data.MOCK_LOGIN_FAILS_PROCESS).
    """
    want = [t for t in (types or []) if t in _SIMULATE_IDS]
    if not want:
        want = ["cpu_flood"]
    spawned: List[Dict[str, Any]] = []
    for kind in want:
        if kind == "login_fails":
            with lock:
                get_state()["simulated_login_fails_active"] = True
            spawned.append({"type": kind, "pid": None})
            continue
        pid = _spawn_simulate_child(kind)
        if pid is None:
            continue
        with lock:
            get_state()["attack_sessions"].append({"pid": pid, "type": kind})
        spawned.append({"type": kind, "pid": pid})
    return {"status": "spawned", "spawned": spawned, "count": len(spawned)}


def stop_simulated_attacks() -> Dict[str, Any]:
    """Terminate child processes spawned by simulate_attack(); clears login-fails mock row."""
    with lock:
        s = get_state()
        sessions = list(s.get("attack_sessions") or [])
        s["attack_sessions"] = []
        s["simulated_login_fails_active"] = False
    killed: List[int] = []
    for sess in sessions:
        pid = sess.get("pid")
        if not pid:
            continue
        try:
            proc = psutil.Process(pid)
            proc.terminate()
            try:
                proc.wait(timeout=1.0)
            except psutil.TimeoutExpired:
                proc.kill()
            killed.append(pid)
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            pass
        except Exception:
            pass
    return {"status": "ok", "terminated_pids": killed, "count": len(killed)}


def run_cycle() -> List[Dict]:
    raw_processes = monitor_processes()
    if len(raw_processes) > MAX_PROCESSES_FOR_ANALYSIS:
        raw_processes = raw_processes[:MAX_PROCESSES_FOR_ANALYSIS]
    with lock:
        model = get_state()["model"]
    analyzed = detect_anomalies(raw_processes, model)
    analyzed = apply_simulated_attack_detection_types(analyzed)

    with lock:
        login_active = bool(get_state().get("simulated_login_fails_active"))
    if login_active:
        from backend.mock_data import MOCK_LOGIN_FAILS_PROCESS

        lf = dict(MOCK_LOGIN_FAILS_PROCESS)
        lf["suspicion_level"] = compute_suspicion_level(lf)
        analyzed.append(lf)

    analyzed.sort(key=lambda p: p["cpu"], reverse=True)

    for item in analyzed:
        if not item["is_anomaly"]:
            continue

        anomaly_key = (item["pid"], item["detection_type"])
        is_new = False
        with lock:
            s = get_state()
            if anomaly_key not in s["seen_anomalies"]:
                s["seen_anomalies"].add(anomaly_key)
                is_new = True

        if is_new:
            # Persist JSON snapshot immediately when a new anomaly is seen (in addition to periodic snapshots).
            try:
                take_state_snapshot(analyzed)
            except Exception:
                pass
            if should_emergency_backup_for_threat(item):
                emergency_backup_for_threat(item)
            explanation, llm_src, llm_mod = generate_explanation(
                process_name=item["name"],
                cpu=item["cpu"],
                detection_type=item["detection_type"],
                memory=float(item.get("memory") or 0),
                suspicion_level=str(item.get("suspicion_level") or ""),
            )
            now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            with lock:
                append_log(
                    "anomaly_logs",
                    {
                        "timestamp": now,
                        "pid": item["pid"],
                        "name": item["name"],
                        "cpu": item["cpu"],
                        "memory": item["memory"],
                        "detection_type": item["detection_type"],
                    },
                )
                append_log(
                    "explanation_logs",
                    {
                        "timestamp": now,
                        "pid": item["pid"],
                        "name": item["name"],
                        "detection_type": item["detection_type"],
                        "explanation": explanation,
                        "llm_source": llm_src,
                        "llm_model": llm_mod,
                    },
                )
            send_siem_event(
                "threat_detected",
                {
                    "pid": item["pid"],
                    "process_name": item["name"],
                    "cpu": item["cpu"],
                    "memory": item["memory"],
                    "detection_type": item["detection_type"],
                    "suspicion_level": item.get("suspicion_level"),
                    "explanation": explanation,
                    "timestamp_local": now,
                },
            )

        respond_to_threat(item)

    maybe_periodic_snapshot(analyzed)
    maybe_periodic_scheduled_backup()
    with lock:
        get_state()["last_processes"] = analyzed
    return analyzed
