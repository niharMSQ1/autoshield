import { useOutletContext } from "react-router-dom";
import { DashboardBanners } from "../components/DashboardBanners.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { RecoveryLogSection } from "../components/logs/RecoveryLogSection.jsx";

export function RecoveryPage() {
  const { display, err, info } = useOutletContext();

  return (
    <>
      <PageHeader title="Recovery" lead="Quarantine copies, backups, and recovery-related messages." />
      <DashboardBanners display={display} err={err} info={info} />
      <RecoveryLogSection display={display} />
    </>
  );
}
