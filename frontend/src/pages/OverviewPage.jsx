import { useOutletContext } from "react-router-dom";
import { DashboardHero } from "../components/DashboardHero.jsx";
import { DashboardBanners } from "../components/DashboardBanners.jsx";
import { MetricsGrid } from "../components/MetricsGrid.jsx";
import { DashboardToolbar } from "../components/DashboardToolbar.jsx";
import { OverviewCharts } from "../components/OverviewCharts.jsx";

/**
 * @param {ReturnType<import('../hooks/useDashboard.js').useDashboard>} props — or from useOutletContext()
 */
export function OverviewPage() {
  const {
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
    onToggleMonitoring,
    onSimulate,
    onManualBackup,
    onStopSimulated,
    onStopServer,
  } = useOutletContext();

  return (
    <>
      <DashboardHero pollMs={pollMs} />

      <DashboardBanners display={display} err={err} info={info} />

      <MetricsGrid loading={loading || simulateBusy} metrics={metrics} />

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
        <OverviewCharts processes={processes} metrics={metrics} />
      </div>
    </>
  );
}
