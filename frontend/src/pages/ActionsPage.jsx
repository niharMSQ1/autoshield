import { useOutletContext } from "react-router-dom";
import { DashboardBanners } from "../components/DashboardBanners.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { ActionsLogSection } from "../components/logs/ActionsLogSection.jsx";

export function ActionsPage() {
  const { display, err, info, refresh } = useOutletContext();

  return (
    <>
      <PageHeader title="Actions" lead="Quarantine, termination, and response log. Click a row for details." />
      <DashboardBanners display={display} err={err} info={info} />
      <ActionsLogSection display={display} onRefresh={refresh} />
    </>
  );
}
