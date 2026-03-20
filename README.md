# AutoShield

**Local hybrid process monitor** — rules + ML (Isolation Forest), optional **quarantine**, **backups**, **LLM remediation** (OpenAI-compatible / vLLM), **SIEM** export, and a **React** dashboard.

**Stack:** **FastAPI** (`backend/`) · **React + Vite** (`frontend/`)

---

## Table of contents

1. [Problem statement](#problem-statement)  
2. [Solution](#solution)  
3. [What’s implemented (completed)](#whats-implemented-completed)  
4. [Architecture](#architecture)  
5. [HTTP API — all endpoints](#http-api--all-endpoints)  
6. [GET /api/dashboard response](#get-apidashboard-response)  
7. [Salient points](#salient-points)  
8. [Configuration (environment variables)](#configuration-environment-variables)  
9. [Quick start](#quick-start)  
10. [Project layout](#project-layout)  
11. [Silent mode (default)](#silent-mode-default)  
12. [Safety & disclaimer](#safety--disclaimer)  
13. [Troubleshooting](#troubleshooting)  

---

## Problem statement

Operators need a **lightweight, local** way to:

- See **CPU / memory** behavior of running processes on **this machine only**.  
- Detect **unusual** processes using both **simple rules** (e.g. high CPU) and **ML** (Isolation Forest), without a full enterprise EDR stack.  
- **Respond** in a controlled way: logs, optional **quarantine** of executables, optional **termination** (policy-gated), **backups**, and **actionable guidance** (built-in + optional LLM).  
- **Export** events to **SIEM** (file / webhook) and keep **file copies** in `autoshield_snapshots/` for forensics.  
- **Test** detection safely via a **simulated CPU-heavy** process.

**Constraints:** Must stay responsive on a developer PC (silent-by-default), avoid shipping secrets in code, and work behind a **local OpenAI-compatible** server (e.g. vLLM).

---

## Solution

**AutoShield** runs a **FastAPI** service that:

1. On each monitor cycle (if **monitoring** is enabled), collects process metrics via **psutil**.  
2. Scores each process with **rule** (CPU threshold) + **Isolation Forest** (outlier).  
3. Assigns **suspicion tier** (e.g. high / medium), logs **new** anomalies, optionally **snapshots**, **quarantines** the executable, **backs up** configured paths, and calls an **LLM** for structured remediation when configured.  
4. Optionally **terminates** processes only if **`AUTOSHIELD_AUTO_KILL=1`** and suspicion policy allows (high tier always eligible when auto-kill is on).  
5. Exposes a **single dashboard JSON** endpoint for the **React** UI and a small set of **control** endpoints (monitoring, simulate attack, backup, shutdown).

**Frontend:** polls **`GET /api/dashboard`**. The UI uses **React Router** — **Overview** (`/`) is a chart dashboard (pies + bars); other sidebar items are separate routes (e.g. **`/process-table`**, **`/cpu-graph`**, **`/actions`**). Click a row in **Actions** for **`/action/:pid`** detail (**`GET /api/action-detail/...`**). Optional **UI sounds** (toggle in the top bar, stored in `localStorage`).

---

## What’s implemented (completed)

| Area | Status |
|------|--------|
| FastAPI app + CORS + lifespan background monitor | Done |
| Thread-safe state (`backend/state.py`) + JSON-safe snapshots | Done |
| Process scan (psutil): PID, name, CPU%, memory% | Done |
| Rule detection (CPU &gt; threshold) + Isolation Forest + suspicion tiers | Done |
| numpy/json-safe encoding for dashboard | Done |
| Mock dashboard rows when live list empty (`AUTOSHIELD_MOCK_WHEN_EMPTY`) | Done |
| Offline UI fallback when API unreachable (`mockDashboard.js`) | Done |
| Quarantine (copy `.exe` to folder) before optional kill | Done |
| Emergency backup on new threat (min suspicion level configurable) | Done |
| Scheduled periodic backup (`scheduled_backup_*`) | Done |
| Manual full backup (`POST /api/backup`) + fresh snapshot before copy | Done |
| Periodic file-copy snapshots + snapshot on **new** anomaly | Done |
| SIEM: JSON Lines file + optional webhook | Done |
| LLM: `AI_CHAT_*` (preferred) or `OPENAI_*`, system+user messages, remediation-focused | Done |
| Built-in offline remediation text when no LLM / LLM fails | Done |
| `.env` load from project root / backend / cwd; strip quotes; URL typo fix (`:8000v1` → `:8000/v1`) | Done |
| React dashboard: metrics, table, logs, consent, Simulate / Backup / Stop sim / Shutdown | Done |
| README + `.env.example` | Done |

---

## Architecture

```
┌─────────────┐     proxy /api      ┌──────────────────┐
│  Vite :5173 │ ──────────────────► │  FastAPI :8000   │
│  (React)    │                     │  backend.main    │
└─────────────┘                     └────────┬─────────┘
                                           │
                    asyncio task ──────────┴──────────► run_cycle() [thread]
                                                           │
                                                           ▼
                                              psutil + sklearn + filesystem
```

- **Monitor loop:** `REFRESH_SECONDS` sleep → if `monitoring` → `run_cycle()` in a thread pool.  
- **State:** in-memory + logs; `public_snapshot()` sanitizes numpy types for JSON.

---

## HTTP API — all endpoints

Base URL (local): **`http://127.0.0.1:8000`** (or your host/port).

| # | Method | Path | Purpose | Request body | Typical response |
|---|--------|------|---------|----------------|------------------|
| 1 | **GET** | `/health` | Liveness probe | — | `{"status":"ok","service":"autoshield"}` |
| 2 | **GET** | `/api/dashboard` | Full UI payload: metrics, processes, logs, SIEM flags, snapshot info, **runtime** config | — | JSON (see [below](#get-apidashboard-response)) |
| 3 | **POST** | `/api/monitoring` | Turn monitoring on/off | `{"enabled": true}` or `false` | `{"monitoring": true}` |
| 4 | **POST** | `/api/simulate-attack` | Spawn synthetic load (JSON body `{"types":["cpu_flood","memory_pressure","disk_churn"]}`) | — | `{"status":"spawned","spawned":[...],"count":N}` or skipped |
| 5 | **POST** | `/api/stop-simulated-attacks` | Kill processes spawned by (4) | — | `{"status":"ok","terminated_pids":[...],"count":N}` |
| 6 | **POST** | `/api/backup` | Manual full backup (snapshot refresh + copy paths + quarantine + `state_export.json`) | — | `{"status":"ok","path":"...","included":[...],"errors":[...]}` or error/skip |
| 7 | **POST** | `/api/shutdown` | Stop uvicorn after returning JSON (delayed `os._exit`) | — | `{"status":"stopping","message":"..."}` |
| 8 | **GET** | `/api/backup-catalog` | List backup runs indexed in **SQLite** (metadata only) | `?limit=100` | `{"runs":[...]}` |
| 9 | **GET** | `/api/backup-catalog/{id}` | One backup run by row `id` | — | Row with `manifest`, `errors`, paths |
| 10 | **GET** | `/api/action-detail/{pid}` | Click-through from **Actions** log: process tree, filepath + command line, quarantine/kill summary | Query (optional): `name`, `detection_type`, `action`, `timestamp` — passed from the clicked row | JSON (`demo` path segment uses illustrative data when no live PID) |

**Notes**

- **CORS:** defaults include `http://localhost:5173`; extend with **`AUTOSHIELD_CORS_ORIGINS`**.  
- **No auth** on these endpoints by default — **bind to localhost** or put behind a reverse proxy with auth for any non-lab use.

---

## GET /api/dashboard response

Top-level keys (conceptual):

| Key | Description |
|-----|-------------|
| `data_source` | `local_pc`, `hostname`, description (data is from this machine). |
| `using_mock_data` | `true` if demo rows used because live process list was empty. |
| `metrics` | `total_processes`, `anomalies_detected`, `actions_taken`, `simulated_attack_processes`. |
| `monitoring` | Whether background scanning is enabled. |
| `processes` | Array of process rows (PID, name, CPU, memory, scores, detection, suspicion, …). |
| `logs` | `threats`, `actions`, `recovery`, `explanations` (recent slices). |
| `siem` | `file_configured`, `webhook_configured`. |
| `snapshot` | `directory`, `interval_minutes`, `file_paths`, `last` (path, timestamp, `copied_files`, `errors`). |
| `backup_catalog` | `runs` — recent rows from the **SQLite** catalog (`AUTOSHIELD_DB_PATH`, default `autoshield_data/autoshield.db`). |
| `runtime` | See table below. |

### `runtime` object (salient fields)

| Field | Meaning |
|-------|---------|
| `silent_mode` | Low-impact profile active. |
| `auto_kill` | `AUTOSHIELD_AUTO_KILL` — termination allowed when true. |
| `kill_suspicion` | `high` / `medium` / `all` — which tiers are killed (high always killed when auto-kill on). |
| `quarantine_enabled`, `quarantine_dir` | Executable copy isolation. |
| `backup_on_threat`, `backup_threat_min_level`, `backup_root` | Threat-triggered backups. |
| `scheduled_backup`, `scheduled_backup_interval_minutes` | Time-based `scheduled_backup_*` folders. |
| `manual_backup_allowed` | `POST /api/backup` allowed. |
| `refresh_seconds`, `poll_interval_ms` | Backend cadence; UI should poll ~`poll_interval_ms`. |
| `llm_enabled` | Legacy flag; prefer **`llm`** object. |
| `llm` | `configured`, `source`, `model`, `base_url`, `will_call`, `hint`, `project_env_path`, `project_env_exists`. |
| `simulate_attack_allowed` | Simulate attack not disabled by env. |

---

## Salient points

1. **Local-only data** — All process metrics come from **psutil** on the host; nothing is “phoned home” unless you configure **SIEM** webhook/file.  
2. **Not antivirus** — Heuristic + ML; **false positives** are expected. Review before acting.  
3. **Kill switch** — Process termination is **off** unless **`AUTOSHIELD_AUTO_KILL=1`**. Critical processes are skipped (`is_critical_process` + name list).  
4. **High suspicion** — When auto-kill is on, **high**-tier anomalies are always candidates for termination (policy); medium tier follows **`AUTOSHIELD_KILL_SUSPICION`**.  
5. **Quarantine** — Copies the process **executable** to a folder; may fail if the file is locked.  
6. **Backups** — Threat / scheduled / manual backups can **fill disk** if intervals are aggressive; tune **`AUTOSHIELD_PERIODIC_SCHEDULED_BACKUP_MINUTES`** and snapshot interval. **`autoshield_snapshots/`** holds **copies** of files listed in **`AUTOSHIELD_SNAPSHOT_FILE_PATHS`** (no `snapshot_*.json` summary file).  
7. **LLM** — Uses OpenAI-compatible **`POST {base}/v1/chat/completions`**. Prefer **`AI_CHAT_*`** for vLLM. Without keys, **built-in** Windows triage text is still logged.  
8. **`.env`** — Loaded from **project root** first; values can be quoted; common URL typo **`:8000v1`** is normalized to **`:8000/v1`**.  
9. **Simulate attack** — Spawns a **CPU loop**; use **Stop simulated attacks** to clean up without stopping the API.

---

## Configuration (environment variables)

All booleans accept: `1`, `true`, `yes`, `on` (case-insensitive). Variables are read in **`backend/core.py`** (and CORS in **`backend/main.py`**).

### Mode & tuning

| Variable | Default (silent / non-silent) | Description |
|----------|-------------------------------|-------------|
| `AUTOSHIELD_SILENT` | `1` / — | Low-impact vs heavier defaults. |
| `AUTOSHIELD_REFRESH_SECONDS` | `10` / `2` | Monitor loop sleep. |
| `AUTOSHIELD_MAX_PROCESSES` | `48` / `400` | Max processes analyzed per cycle. |
| `AUTOSHIELD_SNAPSHOT_INTERVAL_MINUTES` | `1` | Periodic snapshot runs (file copies into `AUTOSHIELD_SNAPSHOT_DIR`). |
| `AUTOSHIELD_SNAPSHOT_DIR` | `autoshield_snapshots` | Snapshot directory (real **file copies** land here). |
| `AUTOSHIELD_SNAPSHOT_FILE_PATHS` | `.env.example,README.md` | Comma-separated paths (project-root relative or absolute) copied into **`AUTOSHIELD_SNAPSHOT_DIR`** each snapshot run. |
| `AUTOSHIELD_DB_PATH` | `autoshield_data/autoshield.db` | SQLite file for **backup run** metadata (not file contents). |

### Safety, response, backup, LLM, SIEM

See the detailed tables in the repository history or use:

- **`AUTOSHIELD_AUTO_KILL`**, **`AUTOSHIELD_KILL_SUSPICION`**  
- **`AUTOSHIELD_QUARANTINE_*`**, **`AUTOSHIELD_BACKUP_*`**, **`AUTOSHIELD_SCHEDULED_*`**, **`AUTOSHIELD_MANUAL_*`**  
- **`AUTOSHIELD_MOCK_WHEN_EMPTY`**, **`AUTOSHIELD_ALLOW_SIMULATE`**  
- **`AI_CHAT_URL`**, **`AI_CHAT_API_KEY`**, **`AI_CHAT_MODEL`**, **`AI_CHAT_WHEN_SILENT`**, **`AI_CHAT_TIMEOUT`**, **`AI_CHAT_MAX_TOKENS`**  
- **`OPENAI_API_KEY`**, **`OPENAI_BASE_URL`**, **`OPENAI_MODEL`** (fallback if no `AI_CHAT_API_KEY`)  
- **`AUTOSHIELD_SIEM_FILE`**, **`AUTOSHIELD_SIEM_WEBHOOK_URL`**, **`AUTOSHIELD_SIEM_HEADERS`**  
- **`AUTOSHIELD_CORS_ORIGINS`**, **`AUTOSHIELD_LLM_WHEN_SILENT`**, **`AUTOSHIELD_SIEM_WEBHOOK_WHEN_SILENT`**

Copy **`.env.example`** → **`.env`** in the **project root**; **restart** the API after changes.

### Appendix — full environment variable reference

#### Silent vs aggressive

| Variable | Role |
|----------|------|
| `AUTOSHIELD_SILENT` | `1` (default) = low-impact defaults; `0` = faster/heavier defaults. |

#### Core tuning

| Variable | Silent default | Non-silent default | Description |
|----------|------------------|---------------------|-------------|
| `AUTOSHIELD_REFRESH_SECONDS` | `10` | `2` | Seconds between monitor cycles. |
| `AUTOSHIELD_MAX_PROCESSES` | `48` | `400` | Max processes sent to ML each cycle. |
| `AUTOSHIELD_SNAPSHOT_INTERVAL_MINUTES` | `1` | `1` | Minutes between snapshot runs (file copies). |
| `AUTOSHIELD_SNAPSHOT_DIR` | `autoshield_snapshots` | same | Directory where **`AUTOSHIELD_SNAPSHOT_FILE_PATHS`** files are copied. |

#### Safety & optional features

| Variable | Default | Description |
|----------|---------|-------------|
| `AUTOSHIELD_AUTO_KILL` | off | Set `1` to **allow** terminating non-critical suspicious processes. |
| `AUTOSHIELD_LLM_WHEN_SILENT` | off | Set `1` to allow OpenAI-compatible LLM calls while silent mode is on (for **`OPENAI_*`** path). |
| `AUTOSHIELD_SIEM_WEBHOOK_WHEN_SILENT` | off | Set `1` to POST SIEM webhooks in silent mode. |
| `AUTOSHIELD_ALLOW_SIMULATE` | on (`1`) | Set `0` to disable “Simulate attack”. |
| `AUTOSHIELD_MOCK_WHEN_EMPTY` | on (`1`) | Demo rows in dashboard when live process list is empty. |
| `AUTOSHIELD_KILL_SUSPICION` | `medium` | With auto-kill on: **high** always terminated; this controls **medium** tier (`high` / `medium` / `all`). |
| `AUTOSHIELD_QUARANTINE_ENABLED` | on (`1`) | Copy suspicious executables to quarantine dir. |
| `AUTOSHIELD_QUARANTINE_DIR` | `autoshield_quarantine` | Quarantine folder. |
| `AUTOSHIELD_BACKUP_ON_THREAT` | on (`1`) | Emergency backup folder on new threat (subject to min level). |
| `AUTOSHIELD_BACKUP_THREAT_MIN_LEVEL` | `high` | `high` / `medium` / `all` — minimum suspicion to trigger threat backup. |
| `AUTOSHIELD_SCHEDULED_BACKUP` | on (`1`) | Enable `scheduled_backup_*` copies. |
| `AUTOSHIELD_PERIODIC_SCHEDULED_BACKUP_MINUTES` | `1` | Interval; set `0` to disable scheduled file backups. |
| `AUTOSHIELD_BACKUP_ROOT` | `autoshield_emergency_backups` | Root for threat/scheduled/manual backups. |
| `AUTOSHIELD_BACKUP_PATHS` | *(empty)* | Comma-separated paths to copy into backups. |
| `AUTOSHIELD_MANUAL_BACKUP_ALLOWED` | on (`1`) | Allow `POST /api/backup` and UI button. |
| `AUTOSHIELD_MANUAL_INCLUDE_QUARANTINE` | on (`1`) | Include quarantine dir in manual backup. |

#### LLM (vLLM / OpenAI-compatible)

| Variable | Description |
|----------|-------------|
| `AI_CHAT_URL` | Base URL including `/v1` (e.g. `http://host:8000/v1`). Typo `:8000v1` is auto-corrected. |
| `AI_CHAT_API_KEY` | Bearer token (also accepts `AI_API_KEY`). |
| `AI_CHAT_MODEL` | Model id on the server. |
| `AI_CHAT_WHEN_SILENT` | Default `1`: call LLM even when `AUTOSHIELD_SILENT=1`. |
| `AI_CHAT_TIMEOUT` | HTTP timeout seconds (default `120`). |
| `AI_CHAT_MAX_TOKENS` | Max completion tokens. |
| `OPENAI_API_KEY` | Used if `AI_CHAT_API_KEY` is not set. |
| `OPENAI_BASE_URL` | Default `https://api.openai.com/v1`. |
| `OPENAI_MODEL` | Default `gpt-4o-mini`. |

#### SIEM

| Variable | Description |
|----------|-------------|
| `AUTOSHIELD_SIEM_FILE` | Append JSON Lines (one event per line). |
| `AUTOSHIELD_SIEM_WEBHOOK_URL` | POST each event as JSON. |
| `AUTOSHIELD_SIEM_HEADERS` | Optional JSON string of extra HTTP headers. |

#### API server

| Variable | Description |
|----------|-------------|
| `AUTOSHIELD_CORS_ORIGINS` | Comma-separated extra allowed origins for the React app. |

---

## Quick start

**1. Backend** (from repo root — folder containing `backend/` and `frontend/`):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000 --log-level warning
```

**2. Frontend:**

```bash
cd frontend
npm install
npm run dev
```

Open **http://127.0.0.1:5173** — Vite proxies **`/api`** and **`/health`** to port **8000** (`frontend/vite.config.js`).

**UI:** **Dark / light / system** theme (top bar). Preference is stored in **`localStorage`** (`autoshield_theme_pref_v1`). A **skip link** appears when tabbing from the address bar for keyboard users.

**Layout:** **Sidebar** (Overview, jump links), **top bar** (status + hostname + theme), **footer**. **Detection** cells show a **hover tooltip** (rule vs ML explanation) and **open a full-screen report** in a **new tab** (`/process/<pid>`). Static hosting must **fallback to `index.html`** for client-side routes (or use `vite preview`).

**Browser storage:** Theme and consent use **`localStorage`** (`autoshield_theme_pref_v1`, `autoshield_local_pc_consent_v1`). Miscellaneous UI prefs use **`autoshield_ui_prefs_v1`** (see `frontend/src/lib/prefs.js`). **Backup metadata** is **not** in `localStorage` — it is in **SQLite** on the API host (`AUTOSHIELD_DB_PATH`).

**3. Optional:** set **`.env`** for LLM / SIEM / paths; confirm **`GET /health`** and **`GET /api/dashboard`**.

### Production frontend build

```bash
cd frontend
npm run build
```

Output: **`frontend/dist/`**. Serve as static files. If the API is on another origin, set **`VITE_API_URL`** before `npm run build`, or put the UI and API behind the same reverse proxy.

---

## Project layout

```
backend/
  main.py           # FastAPI routes, CORS, lifespan
  core.py           # Detection, quarantine, backup, LLM, SIEM, snapshots
  backup_catalog.py # SQLite index of backup runs (metadata)
  state.py          # Thread-safe state + JSON helpers
  mock_data.py      # Demo rows when live list empty
  requirements.txt
frontend/
  vite.config.js    # Dev proxy → :8000
  src/
    App.jsx         # Routes + dashboard shell
    components/     # Layout, metrics, tables, backup catalog, theme
    context/        # ThemeProvider (dark / light / system)
    hooks/          # useDashboard (API state + actions)
    lib/            # prefs.js (localStorage UI helpers)
    styles/         # themes.css (CSS variables per theme)
    api.js
    mockDashboard.js
.env.example
README.md
```

---

## Silent mode (default)

**`AUTOSHIELD_SILENT=1`** reduces load: monitoring often starts **off** in UI, fewer processes per cycle, slower refresh, smaller ML model profile. **LLM** and **webhook** have extra gates unless **`AUTOSHIELD_LLM_WHEN_SILENT`** / **`AI_CHAT_WHEN_SILENT`** / **`AUTOSHIELD_SIEM_WEBHOOK_WHEN_SILENT`** are set. Set **`AUTOSHIELD_SILENT=0`** for more aggressive scanning.

---

## Safety & disclaimer

- **Lab / educational** use unless you harden operations and access control.  
- **Auto-kill** and **quarantine** can disrupt the system if misconfigured.  
- Isolation Forest is trained on **synthetic** “normal” data — tune for your environment.  
- Review **`CRITICAL_PROCESS_NAMES`** and **`is_critical_process`** in `backend/core.py`.

---

## Troubleshooting

| Symptom | What to try |
|---------|-------------|
| `ModuleNotFoundError: backend` | Run uvicorn from **repo root**: `python -m uvicorn backend.main:app ...` |
| UI empty / fetch errors | Start API on **:8000**; use Vite dev server or set **`VITE_API_URL`**. |
| LLM always offline / built-in only | Ensure **`.env`** in **project root** has **`AI_CHAT_API_KEY`**; fix **`AI_CHAT_URL`** (must end with **`/v1`**); **`pip install python-dotenv`**; **restart** API. |
| Metrics show `—` | Waiting for first successful **`/api/dashboard`** response. |
| High disk usage | Increase snapshot / scheduled backup intervals; disable optional copies. |

---

## License / usage

Use at your own risk. Suitable for learning and controlled experiments unless you add proper security, monitoring, and change management for production-like use.
