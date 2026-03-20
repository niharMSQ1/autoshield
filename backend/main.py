"""FastAPI application for AutoShield."""

from __future__ import annotations

# .env is loaded in backend/core.py before os.environ is read (works from any cwd).

import asyncio
import logging
import os
import socket
import time
from contextlib import asynccontextmanager

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.core import (
    AUTO_KILL_ENABLED,
    BACKUP_ON_THREAT,
    BACKUP_ROOT,
    BACKUP_THREAT_MIN_LEVEL,
    CPU_RULE_THRESHOLD,
    KILL_SUSPICION,
    LLM_WHEN_SILENT,
    MANUAL_BACKUP_ALLOWED,
    PERIODIC_SCHEDULED_BACKUP_MINUTES,
    QUARANTINE_DIR,
    QUARANTINE_ENABLED,
    REFRESH_SECONDS,
    SCHEDULED_BACKUP_ENABLED,
    SILENT_MODE,
    SIMULATE_ALLOWED,
    SIMULATE_ATTACK_TYPES,
    SNAPSHOT_DIR,
    SNAPSHOT_FILE_PATHS_ENV,
    SNAPSHOT_INTERVAL_MINUTES,
    build_action_detail,
    initialize_state,
    llm_runtime_info,
    manual_full_backup,
    run_cycle,
    simulate_attack,
    stop_simulated_attacks,
)
from backend.backup_catalog import get_backup_run, list_backup_runs
from backend.mock_data import MOCK_EXPLANATIONS, MOCK_PROCESSES, MOCK_THREATS
from backend.state import get_state, lock, public_snapshot


def _env_bool(name: str, default: bool) -> bool:
    v = os.getenv(name, "").strip().lower()
    if not v:
        return default
    return v in ("1", "true", "yes", "on")


def _quiet_loggers() -> None:
    """Reduce console noise from per-request access logs."""
    for name in ("uvicorn.access",):
        logging.getLogger(name).setLevel(logging.WARNING)

# Allow local React dev server
DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    _quiet_loggers()
    initialize_state()
    task = asyncio.create_task(_monitor_worker())
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


async def _monitor_worker() -> None:
    while True:
        with lock:
            monitoring = bool(get_state().get("monitoring", True))
        if monitoring:
            await asyncio.to_thread(run_cycle)
        await asyncio.sleep(REFRESH_SECONDS)


app = FastAPI(title="AutoShield API", version="2.0.0", lifespan=lifespan)

_extra = os.getenv("AUTOSHIELD_CORS_ORIGINS", "").strip()
origins = list(DEFAULT_ORIGINS)
if _extra:
    origins.extend(x.strip() for x in _extra.split(",") if x.strip())

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class MonitoringBody(BaseModel):
    enabled: bool


@app.get("/health")
def health():
    return {"status": "ok", "service": "autoshield"}


@app.get("/api/action-detail/{pid}")
def api_action_detail(
    pid: str,
    name: str = "",
    detection_type: str = "",
    action: str = "",
):
    """Process tree, execution facts (cmdline, path), and response summary."""
    return build_action_detail(pid, name=name, detection_type=detection_type, action=action)


@app.get("/api/dashboard")
def get_dashboard():
    snap = public_snapshot()
    processes = snap.get("last_processes") or []
    al = snap.get("anomaly_logs") or []
    ac = snap.get("action_logs") or []
    atk_sessions = snap.get("attack_sessions") or []
    login_fails_on = bool(snap.get("simulated_login_fails_active"))
    sim_attack_ct = len(atk_sessions) + (1 if login_fails_on else 0)

    using_mock = _env_bool("AUTOSHIELD_MOCK_WHEN_EMPTY", True) and len(processes) == 0
    if using_mock:
        processes = list(MOCK_PROCESSES)
        threats_src = list(reversed(al[-50:])) if al else list(MOCK_THREATS)
        expl_src = (
            list(reversed((snap.get("explanation_logs") or [])[-50:]))
            if (snap.get("explanation_logs") or [])
            else list(MOCK_EXPLANATIONS)
        )
        anomalies_ct = sum(1 for p in processes if p.get("is_anomaly"))
    else:
        threats_src = list(reversed(al[-50:]))
        expl_src = list(reversed((snap.get("explanation_logs") or [])[-50:]))
        anomalies_ct = len(al)

    try:
        backup_runs = list_backup_runs(25)
    except Exception:
        backup_runs = []

    return {
        "data_source": {
            "local_pc": True,
            "description": "All process metrics are read from this machine via psutil (local PC only).",
            "hostname": socket.gethostname(),
        },
        "using_mock_data": using_mock,
        "metrics": {
            "total_processes": len(processes),
            "anomalies_detected": anomalies_ct,
            "actions_taken": len(ac),
            "simulated_attack_processes": sim_attack_ct,
        },
        "monitoring": snap.get("monitoring", True),
        "processes": processes,
        "logs": {
            "threats": threats_src,
            "actions": list(reversed((snap.get("action_logs") or [])[-50:])),
            "recovery": list(reversed((snap.get("recovery_logs") or [])[-50:])),
            "explanations": expl_src,
        },
        "siem": {
            "file_configured": bool(os.getenv("AUTOSHIELD_SIEM_FILE", "").strip()),
            "webhook_configured": bool(os.getenv("AUTOSHIELD_SIEM_WEBHOOK_URL", "").strip()),
        },
        "snapshot": {
            "directory": os.path.abspath(SNAPSHOT_DIR),
            "interval_minutes": SNAPSHOT_INTERVAL_MINUTES,
            "file_paths": SNAPSHOT_FILE_PATHS_ENV,
            "last": snap.get("last_snapshot_info") or {},
        },
        "runtime": {
            "silent_mode": SILENT_MODE,
            "auto_kill": AUTO_KILL_ENABLED,
            "kill_suspicion": KILL_SUSPICION,
            "quarantine_enabled": QUARANTINE_ENABLED,
            "quarantine_dir": os.path.abspath(QUARANTINE_DIR),
            "backup_on_threat": BACKUP_ON_THREAT,
            "backup_threat_min_level": BACKUP_THREAT_MIN_LEVEL,
            "backup_root": os.path.abspath(BACKUP_ROOT),
            "scheduled_backup": SCHEDULED_BACKUP_ENABLED,
            "scheduled_backup_interval_minutes": PERIODIC_SCHEDULED_BACKUP_MINUTES,
            "manual_backup_allowed": MANUAL_BACKUP_ALLOWED,
            "refresh_seconds": REFRESH_SECONDS,
            "poll_interval_ms": int(max(REFRESH_SECONDS * 1000, 4000)),
            "cpu_rule_threshold": float(CPU_RULE_THRESHOLD),
            "llm_enabled": (not SILENT_MODE) or LLM_WHEN_SILENT,
            "llm": llm_runtime_info(),
            "simulate_attack_allowed": SIMULATE_ALLOWED,
            "simulate_attack_types": list(SIMULATE_ATTACK_TYPES),
        },
        "backup_catalog": {
            "runs": backup_runs,
        },
    }


@app.post("/api/monitoring")
def set_monitoring(body: MonitoringBody):
    with lock:
        get_state()["monitoring"] = body.enabled
    return {"monitoring": body.enabled}


class SimulateAttackBody(BaseModel):
    """Which synthetic attack child processes to spawn (ids from runtime.simulate_attack_types)."""

    types: list[str] = Field(default_factory=lambda: ["cpu_flood"])


@app.post("/api/simulate-attack")
def api_simulate_attack(body: SimulateAttackBody = SimulateAttackBody()):
    if not SIMULATE_ALLOWED:
        return {
            "status": "skipped",
            "message": "Simulate attack disabled (set AUTOSHIELD_ALLOW_SIMULATE=1).",
        }
    result = simulate_attack(body.types)
    # Refresh last_processes immediately. Otherwise the UI only updates on the next
    # background worker tick (REFRESH_SECONDS), so the process table looked stale after simulate.
    try:
        run_cycle()
    except Exception:
        pass
    return result


@app.post("/api/stop-simulated-attacks")
def api_stop_simulated_attacks():
    """Kill CPU loops spawned by simulate attack (does not stop the API)."""
    out = stop_simulated_attacks()
    try:
        run_cycle()
    except Exception:
        pass
    return out


@app.post("/api/backup")
def api_manual_backup():
    """Run a full manual backup (paths from AUTOSHIELD_BACKUP_PATHS + snapshots + quarantine + state JSON)."""
    return manual_full_backup()


@app.get("/api/backup-catalog")
def api_backup_catalog(limit: int = 100):
    """SQLite-backed index of backup folders (manual / scheduled / threat)."""
    return {"runs": list_backup_runs(limit)}


@app.get("/api/backup-catalog/{run_id}")
def api_backup_catalog_one(run_id: int):
    row = get_backup_run(run_id)
    if not row:
        raise HTTPException(status_code=404, detail="Backup run not found")
    return row


def _exit_process_after_response() -> None:
    """Give the HTTP client time to read the body before killing uvicorn."""
    time.sleep(0.25)
    os._exit(0)


@app.post("/api/shutdown")
def api_shutdown(background_tasks: BackgroundTasks):
    """
    Stop the API server. Uses a delayed exit so the browser receives JSON.
    If the integrated terminal is broken, use an external CMD window for uvicorn.
    """
    background_tasks.add_task(_exit_process_after_response)
    return {
        "status": "stopping",
        "message": "Server will exit. You can also stop uvicorn with Ctrl+C in its terminal.",
    }
