"""
SQLite catalog for AutoShield backup runs (metadata only — files live on disk under BACKUP_ROOT).

Env: AUTOSHIELD_DB_PATH (default: autoshield_data/autoshield.db next to cwd or project).
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

_lock = threading.Lock()

# siem_event / source -> kind stored in DB
_KIND_FROM_EVENT = {
    "emergency_backup": "threat",
    "scheduled_backup": "scheduled",
    "manual_backup": "manual",
}


def _db_path() -> str:
    raw = os.getenv("AUTOSHIELD_DB_PATH", "").strip()
    if raw:
        return os.path.abspath(os.path.expanduser(raw))
    return os.path.abspath(os.path.join("autoshield_data", "autoshield.db"))


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _connect() -> sqlite3.Connection:
    path = _db_path()
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create tables if missing (idempotent)."""
    with _lock:
        conn = _connect()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS backup_runs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at_utc TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    dest_path TEXT NOT NULL,
                    hostname TEXT,
                    status TEXT NOT NULL DEFAULT 'ok',
                    manifest_json TEXT,
                    errors_json TEXT
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_backup_runs_created ON backup_runs(created_at_utc)"
            )
            conn.commit()
        finally:
            conn.close()


def record_backup_run(
    kind: str,
    dest_root: str,
    *,
    meta: Optional[Dict[str, Any]] = None,
    errors: Optional[List[str]] = None,
    status: str = "ok",
) -> None:
    """
    Insert one row after a backup folder is written.
    kind: manual | scheduled | threat
    """
    try:
        init_db()
    except Exception:
        return
    meta = meta or {}
    err_list = errors if errors is not None else meta.get("errors") or []
    if isinstance(err_list, str):
        err_list = [err_list]
    manifest = {k: v for k, v in meta.items() if k != "errors"}
    err_json = json.dumps(err_list, ensure_ascii=False) if err_list else None
    man_json = json.dumps(manifest, ensure_ascii=False, default=str)
    host = meta.get("hostname") or meta.get("host")
    path_abs = os.path.abspath(dest_root)
    st = "partial" if (err_list and status == "ok") else status

    with _lock:
        conn = _connect()
        try:
            conn.execute(
                """
                INSERT INTO backup_runs
                (created_at_utc, kind, dest_path, hostname, status, manifest_json, errors_json)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (_utc_now_iso(), kind, path_abs, host, st, man_json, err_json),
            )
            conn.commit()
        except Exception:
            pass
        finally:
            conn.close()


def record_from_emit_event(siem_event: str, dest_root: str, meta: Dict[str, Any]) -> None:
    kind = _KIND_FROM_EVENT.get(siem_event, "scheduled")
    record_backup_run(kind, dest_root, meta=meta)


def list_backup_runs(limit: int = 100) -> List[Dict[str, Any]]:
    init_db()
    limit = max(1, min(500, int(limit)))
    with _lock:
        conn = _connect()
        try:
            cur = conn.execute(
                """
                SELECT id, created_at_utc, kind, dest_path, hostname, status, manifest_json, errors_json
                FROM backup_runs
                ORDER BY id DESC
                LIMIT ?
                """,
                (limit,),
            )
            rows = []
            for r in cur.fetchall():
                row = dict(r)
                mj = row.pop("manifest_json", None)
                ej = row.pop("errors_json", None)
                try:
                    row["manifest"] = json.loads(mj) if mj else None
                except Exception:
                    row["manifest"] = mj
                try:
                    row["errors"] = json.loads(ej) if ej else None
                except Exception:
                    row["errors"] = ej
                rows.append(row)
            return rows
        finally:
            conn.close()


def get_backup_run(run_id: int) -> Optional[Dict[str, Any]]:
    init_db()
    with _lock:
        conn = _connect()
        try:
            cur = conn.execute(
                """
                SELECT id, created_at_utc, kind, dest_path, hostname, status, manifest_json, errors_json
                FROM backup_runs WHERE id = ?
                """,
                (run_id,),
            )
            r = cur.fetchone()
            if not r:
                return None
            row = dict(r)
            for key, jkey in (("manifest_json", "manifest"), ("errors_json", "errors")):
                raw = row.pop(key, None)
                if raw:
                    try:
                        row[jkey] = json.loads(raw)
                    except Exception:
                        row[jkey] = raw
                else:
                    row[jkey] = None
            return row
        finally:
            conn.close()
