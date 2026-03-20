import { useOutletContext } from "react-router-dom";
import { DashboardBanners } from "../components/DashboardBanners.jsx";
import { DashboardToolbar } from "../components/DashboardToolbar.jsx";
import { ProcessTable } from "../components/ProcessTable.jsx";
import { PageHeader } from "../components/PageHeader.jsx";

export function ProcessTablePage() {
  const {
    display,
    err,
    info,
    backupBusy,
    simulateBusy,
    localPcConsent,
    monitoring,
    processes,
    onToggleMonitoring,
    onSimulate,
    onManualBackup,
    onStopSimulated,
    onStopServer,
  } = useOutletContext();

  return (
    <>
      <PageHeader title="Process table" lead="Live snapshot: CPU, memory, detection labels, and suspicion tier." />
      <DashboardBanners display={display} err={err} info={info} />
      <DashboardToolbar
        monitoring={monitoring}
        onToggleMonitoring={onToggleMonitoring}
        onSimulate={onSimulate}
        onManualBackup={onManualBackup}
        onStopSimulated={onStopSimulated}
        onStopServer={onStopServer}
        display={display}
        localPcConsent={localPcConsent}
        backupBusy={backupBusy}
        simulateBusy={simulateBusy}
      />
      <div className="dashboard-tables-wrap">
        <ProcessTable processes={processes} runtime={display?.runtime} />
      </div>
    </>
  );
}
