import { useOutletContext } from "react-router-dom";
import { DashboardBanners } from "../components/DashboardBanners.jsx";
import { DashboardToolbar } from "../components/DashboardToolbar.jsx";
import { CpuGraph } from "../components/CpuGraph.jsx";
import { PageHeader } from "../components/PageHeader.jsx";

export function CpuGraphPage() {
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
      <PageHeader
        title="CPU graph"
        lead="Average CPU % for processes on the current page over time (one sample per dashboard refresh)."
      />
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
        <CpuGraph processes={processes} />
      </div>
    </>
  );
}
