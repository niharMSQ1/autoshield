"""Demo / mock payload when live psutil data is not available yet or list is empty."""

from __future__ import annotations

from typing import Any, Dict, List

# Mock attack scenario names (UI only — not read from the OS). Replace generic ML labels in the API.
MOCK_DETECTION_HIGH = [
    "Brute Force + Data Exfiltration",
    "Memory Exhaustion Attack",
    "Disk Burn / Ransomware Simulation",
]
MOCK_DETECTION_MEDIUM = [
    "Data Exfiltration Only",
    "Privilege Escalation Attempt",
    "Botnet Behavior",
]


def mock_detection_label_for_pid(suspicion_level: str, pid: int) -> str:
    """
    Deterministic mock `detection_type` for behavioral / rule+behavioral rows.
    High suspicion → MOCK_DETECTION_HIGH; medium → MOCK_DETECTION_MEDIUM.
    """
    sl = (suspicion_level or "medium").lower()
    pool = MOCK_DETECTION_HIGH if sl == "high" else MOCK_DETECTION_MEDIUM
    return pool[abs(int(pid)) % len(pool)]


# Injected when user runs simulate-attack "login_fails" (no real PID on the system).
MOCK_LOGIN_FAILS_PROCESS: Dict[str, Any] = {
    "pid": 999999001,
    "ppid": 0,
    "name": "login_auth_sim.exe",
    "cpu": 0.0,
    "memory": 0.05,
    "anomaly_score": 0.35,
    "anomaly_score_raw": -0.35,
    "rule_anomaly": False,
    "ai_anomaly": False,
    "is_anomaly": True,
    "detection_type": "Login fails",
    "status": "⚠️ Anomaly",
    "suspicion_level": "high",
    "simulated_attack": True,
    "mock_row": True,
}

# Same shape as detect_anomalies output rows (for the process table).
MOCK_PROCESSES: List[Dict[str, Any]] = [
    {
        "pid": 4100,
        "name": "System",
        "cpu": 0.1,
        "memory": 0.05,
        "anomaly_score": 0.0,
        "rule_anomaly": False,
        "ai_anomaly": False,
        "is_anomaly": False,
        "detection_type": "Normal",
        "status": "Normal",
        "suspicion_level": "none",
    },
    {
        "pid": 8204,
        "ppid": 4100,
        "name": "svchost.exe",
        "cpu": 3.2,
        "memory": 1.4,
        "anomaly_score": 0.0,
        "rule_anomaly": False,
        "ai_anomaly": False,
        "is_anomaly": False,
        "detection_type": "Normal",
        "status": "Normal",
        "suspicion_level": "none",
    },
    {
        "pid": 9152,
        "ppid": 8204,
        "name": "demo_worker.exe",
        "cpu": 42.0,
        "memory": 8.1,
        "anomaly_score": 0.15,
        "anomaly_score_raw": -0.15,
        "rule_anomaly": False,
        "ai_anomaly": True,
        "is_anomaly": True,
        "detection_type": "Botnet Behavior",
        "status": "⚠️ Anomaly",
        "suspicion_level": "medium",
    },
    {
        "pid": 10288,
        "ppid": 9152,
        "name": "python.exe",
        "cpu": 78.5,
        "memory": 2.3,
        "anomaly_score": 0.22,
        "anomaly_score_raw": -0.22,
        "rule_anomaly": True,
        "ai_anomaly": True,
        "is_anomaly": True,
        "detection_type": "Memory Exhaustion Attack",
        "status": "⚠️ Anomaly",
        "suspicion_level": "high",
    },
    {
        "pid": 4400,
        "ppid": 8204,
        "name": "chrome.exe",
        "cpu": 11.2,
        "memory": 4.8,
        "anomaly_score": 0.0,
        "rule_anomaly": False,
        "ai_anomaly": False,
        "is_anomaly": False,
        "detection_type": "Normal",
        "status": "Normal",
        "suspicion_level": "none",
    },
    dict(MOCK_LOGIN_FAILS_PROCESS),
]

MOCK_THREATS = [
    {
        "timestamp": "demo — not live",
        "pid": 10288,
        "name": "python.exe",
        "cpu": 78.5,
        "detection_type": "Memory Exhaustion Attack",
    },
]

MOCK_EXPLANATIONS = [
    {
        "timestamp": "demo — not live",
        "pid": 10288,
        "name": "python.exe",
        "detection_type": "Memory Exhaustion Attack",
        "explanation": "Demo row. Enable monitoring to see live detections.",
    },
]
