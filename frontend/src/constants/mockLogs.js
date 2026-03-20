/** Demo rows for the Actions log when the API has not recorded any responses yet. */
export const MOCK_DEMO_ACTIONS = [
  {
    timestamp: "— (demo)",
    pid: "—",
    name: "No live actions yet",
    detection_type: "—",
    action: "Run a backup, enable auto-kill, or wait for automated responses — entries will replace this demo row.",
  },
  {
    timestamp: "— (demo)",
    pid: 99001,
    name: "example_response.exe",
    detection_type: "Memory Exhaustion Attack",
    action: "Example: Quarantine copy attempted (demo label only)",
  },
  {
    timestamp: "— (demo)",
    pid: 99002,
    name: "sample_worker.exe",
    detection_type: "CPU flood",
    action: "Example: Terminated process (when AUTOSHIELD_AUTO_KILL=1)",
  },
];
