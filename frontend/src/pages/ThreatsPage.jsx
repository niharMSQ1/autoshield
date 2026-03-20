import { useOutletContext } from "react-router-dom";
import { DashboardBanners } from "../components/DashboardBanners.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { ThreatsLogSection } from "../components/logs/ThreatsLogSection.jsx";

export function ThreatsPage() {
  const { display, err, info } = useOutletContext();

  return (
    <>
      <PageHeader title="Detected threats" lead="Recent anomaly log entries from the monitor." />
      <DashboardBanners display={display} err={err} info={info} />
      <ThreatsLogSection display={display} />
    </>
  );
}
