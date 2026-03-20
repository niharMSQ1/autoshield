import { useOutletContext } from "react-router-dom";
import { DashboardBanners } from "../components/DashboardBanners.jsx";
import { DashboardToolbar } from "../components/DashboardToolbar.jsx";
import { BackupCatalogSection } from "../components/BackupCatalogSection.jsx";
import { PageHeader } from "../components/PageHeader.jsx";

export function BackupCatalogPage() {
  const {
    display,
    err,
    info,
    backupBusy,
    simulateBusy,
    localPcConsent,
    monitoring,
    onToggleMonitoring,
    onSimulate,
    onManualBackup,
    onStopSimulated,
    onStopServer,
  } = useOutletContext();

  return (
    <>
      <PageHeader title="Backup catalog" lead="SQLite-indexed backup runs (manual, scheduled, threat-triggered)." />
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
      <BackupCatalogSection display={display} />
    </>
  );
}
