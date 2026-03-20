import { useCallback, useEffect, useState } from "react";
import {
  fetchDashboard,
  setMonitoring,
  simulateAttack,
  shutdownServer,
  stopSimulatedAttacks,
  runManualBackup,
} from "../api.js";
import { OFFLINE_DASHBOARD } from "../mockDashboard.js";
import { LOCAL_PC_CONSENT_KEY } from "../constants/storageKeys.js";

export function useDashboard() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [backupBusy, setBackupBusy] = useState(false);
  const [simulateBusy, setSimulateBusy] = useState(false);
  const [localPcConsent, setLocalPcConsent] = useState(() => {
    try {
      return typeof window !== "undefined" && window.localStorage?.getItem(LOCAL_PC_CONSENT_KEY) === "1";
    } catch {
      return false;
    }
  });

  const setLocalConsent = useCallback((checked) => {
    try {
      if (checked) {
        window.localStorage?.setItem(LOCAL_PC_CONSENT_KEY, "1");
        setLocalPcConsent(true);
      } else {
        window.localStorage?.removeItem(LOCAL_PC_CONSENT_KEY);
        setLocalPcConsent(false);
      }
    } catch {
      setLocalPcConsent(!!checked);
    }
  }, []);

  const display = data ?? (err ? OFFLINE_DASHBOARD : null);
  const pollMs = display?.runtime?.poll_interval_ms ?? 5000;

  const refresh = useCallback(async () => {
    try {
      const d = await fetchDashboard();
      setData(d);
      setErr(null);
      setInfo(null);
    } catch (e) {
      setErr(String(e.message || e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, pollMs);
    return () => clearInterval(id);
  }, [refresh, pollMs]);

  const onToggleMonitoring = useCallback(
    async (checked) => {
      try {
        await setMonitoring(checked);
        await refresh();
      } catch (e) {
        setErr(String(e.message || e));
      }
    },
    [refresh]
  );

  const onSimulate = useCallback(async (types) => {
    if (!types?.length) {
      setInfo("Select at least one simulate attack type.");
      return;
    }
    setSimulateBusy(true);
    try {
      const j = await simulateAttack(types);
      // Loader stays until dashboard refresh completes (includes `data_source` + metrics).
      await refresh();
      if (j.status === "skipped") {
        setInfo(j.message || "Simulate attack not allowed.");
      } else if (j.status === "spawned") {
        const n = j.count ?? j.spawned?.length ?? 0;
        setInfo(
          n
            ? `Started ${n} simulated attack process(es): ${(j.spawned || []).map((s) => `${s.type}${s.pid != null ? ` (PID ${s.pid})` : ""}`).join(", ")}`
            : "Simulate attack requested but nothing was started."
        );
      }
    } catch (e) {
      setErr(String(e.message || e));
    } finally {
      setSimulateBusy(false);
    }
  }, [refresh]);

  const onManualBackup = useCallback(async () => {
    if (
      !window.confirm(
        "Run a full backup now? This copies configured paths, snapshots, quarantine, and state JSON."
      )
    ) {
      return;
    }
    setBackupBusy(true);
    try {
      const j = await runManualBackup();
      if (j.status === "skipped") {
        setInfo(j.message || "Manual backup skipped.");
      } else if (j.status === "error") {
        setErr(j.message || "Backup failed.");
      } else {
        const warn = j.errors?.length ? ` Warnings: ${j.errors.join("; ")}` : "";
        setInfo(`${j.message || "Backup complete."}${warn}`);
      }
      await refresh();
    } catch (e) {
      setErr(String(e.message || e));
    } finally {
      setBackupBusy(false);
    }
  }, [refresh]);

  const onStopSimulated = useCallback(async () => {
    try {
      const j = await stopSimulatedAttacks();
      setInfo(
        j.count
          ? `Stopped ${j.count} simulated attack process(es): ${j.terminated_pids?.join(", ") || ""}`
          : "No simulated attack processes were running."
      );
      await refresh();
    } catch (e) {
      setErr(String(e.message || e));
    }
  }, [refresh]);

  const onStopServer = useCallback(async () => {
    if (!window.confirm("Stop the AutoShield API server (uvicorn)?")) return;
    try {
      const j = await shutdownServer();
      if (j?.message) window.alert(j.message);
    } catch {
      window.alert(
        "Request sent — if the server is still running, close the terminal window or press Ctrl+C there."
      );
    }
  }, []);

  const processes = display?.processes || [];
  const metrics = display?.metrics || {};
  const monitoring = display?.monitoring ?? true;
  const statusMode = !display ? "loading" : display.offline_mock ? "offline" : "live";

  return {
    data,
    display,
    err,
    info,
    loading,
    backupBusy,
    simulateBusy,
    localPcConsent,
    pollMs,
    processes,
    metrics,
    monitoring,
    statusMode,
    setLocalConsent,
    refresh,
    onToggleMonitoring,
    onSimulate,
    onManualBackup,
    onStopSimulated,
    onStopServer,
  };
}
