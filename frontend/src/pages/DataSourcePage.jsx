import { useOutletContext } from "react-router-dom";
import { DataSourcePanel } from "../components/DataSourcePanel.jsx";
import { DashboardBanners } from "../components/DashboardBanners.jsx";
import { DashboardToolbar } from "../components/DashboardToolbar.jsx";
import { PageHeader } from "../components/PageHeader.jsx";

export function DataSourcePage() {
  const {
    display,
    err,
    info,
    backupBusy,
    simulateBusy,
    localPcConsent,
    monitoring,
    setLocalConsent,
    onToggleMonitoring,
    onSimulate,
    onManualBackup,
    onStopSimulated,
    onStopServer,
  } = useOutletContext();

  return (
    <>
      <PageHeader
        title="Data source"
        lead="Local PC consent and how process metrics are collected (psutil on this machine only)."
      />
      <DashboardBanners display={display} err={err} info={info} />
      {display && (
        <DataSourcePanel display={display} localPcConsent={localPcConsent} onConsentChange={setLocalConsent} />
      )}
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
    </>
  );
}
