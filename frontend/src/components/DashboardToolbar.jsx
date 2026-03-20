import { useEffect, useState } from "react";

/** Fallback when API has not yet returned `runtime.simulate_attack_types`. */
const DEFAULT_SIM_TYPES = [
  {
    id: "cpu_flood",
    label: "CPU flood",
    description: "Tight Python loop to stress one logical CPU.",
  },
  {
    id: "memory_pressure",
    label: "Memory pressure",
    description: "Holds and churns a bounded RAM buffer.",
  },
  {
    id: "disk_churn",
    label: "Disk churn",
    description: "Repeatedly writes small temp files in a bounded folder.",
  },
  {
    id: "login_fails",
    label: "Login fails",
    description: "Mocked failed logins (injected process row from mock data).",
  },
];

/**
 * @param {{
 *   monitoring: boolean,
 *   onToggleMonitoring: (checked: boolean) => void,
 *   onSimulate: (types: string[]) => void,
 *   onManualBackup: () => void,
 *   onStopSimulated: () => void,
 *   onStopServer: () => void,
 *   display: object | null,
 *   localPcConsent: boolean,
 *   backupBusy: boolean,
 *   simulateBusy: boolean,
 * }} props
 */
export function DashboardToolbar({
  monitoring,
  onToggleMonitoring,
  onSimulate,
  onManualBackup,
  onStopSimulated,
  onStopServer,
  display,
  localPcConsent,
  backupBusy,
  simulateBusy,
}) {
  const defs = display?.runtime?.simulate_attack_types ?? DEFAULT_SIM_TYPES;
  const idKey = defs.map((d) => d.id).join(",");
  const [selected, setSelected] = useState({});

  useEffect(() => {
    setSelected((prev) => {
      const next = {};
      defs.forEach((d) => {
        next[d.id] = prev[d.id] ?? d.id === "cpu_flood";
      });
      return next;
    });
  }, [idKey]);

  const toggle = (id) => {
    setSelected((s) => ({ ...s, [id]: !s[id] }));
  };

  const runSimulate = () => {
    const types = Object.entries(selected)
      .filter(([, on]) => on)
      .map(([id]) => id);
    if (!types.length) {
      window.alert("Select at least one simulate attack type.");
      return;
    }
    onSimulate(types);
  };

  const simDisabled =
    display?.offline_mock ||
    !localPcConsent ||
    !display?.runtime?.simulate_attack_allowed ||
    simulateBusy;

  return (
    <div className="card toolbar">
      <div className="toolbar__label">Controls</div>
      <div className="toolbar__row">
        <div className="segmented" aria-label="Monitoring">
          <label>
            <input
              type="checkbox"
              checked={monitoring}
              onChange={(e) => onToggleMonitoring(e.target.checked)}
            />
            <span>Monitoring on</span>
          </label>
        </div>
        <button
          type="button"
          className="btn btn--secondary"
          disabled={display?.offline_mock || backupBusy || display?.runtime?.manual_backup_allowed === false}
          title={
            display?.offline_mock
              ? "Start the API first"
              : display?.runtime?.manual_backup_allowed === false
                ? "Disabled by server (AUTOSHIELD_MANUAL_BACKUP_ALLOWED)"
                : "Copy paths from AUTOSHIELD_BACKUP_PATHS + snapshots + quarantine + state"
          }
          onClick={onManualBackup}
        >
          {backupBusy ? "Backing up…" : "Backup now (full)"}
        </button>
        <button type="button" className="btn btn--ghost" onClick={onStopSimulated}>
          Stop simulated attacks
        </button>
        <button type="button" className="btn btn--danger" onClick={onStopServer}>
          Stop server
        </button>
      </div>

      <div className="toolbar__simulate" aria-label="Simulate attack types">
        <div className="toolbar__simulate-title">Simulate attack types</div>
        {defs.map((d) => (
          <label key={d.id} className="toolbar__sim-check">
            <input
              type="checkbox"
              checked={!!selected[d.id]}
              onChange={() => toggle(d.id)}
              disabled={simDisabled}
            />
            <span title={d.description}>{d.label}</span>
          </label>
        ))}
        <button
          type="button"
          className="btn btn--primary"
          disabled={simDisabled}
          title={
            display?.offline_mock
              ? "Start the API first"
              : !localPcConsent
                ? "Confirm you understand local PC access above"
                : defs.map((d) => `${d.label}: ${d.description}`).join(" · ")
          }
          onClick={runSimulate}
        >
          {simulateBusy ? "Starting…" : "Simulate attack"}
        </button>
      </div>
    </div>
  );
}
