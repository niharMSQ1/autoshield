import { useOutletContext } from "react-router-dom";
import { DashboardBanners } from "../components/DashboardBanners.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { AiExplanationsLogSection } from "../components/logs/AiExplanationsLogSection.jsx";

export function AiExplanationsPage() {
  const { display, err, info } = useOutletContext();

  return (
    <>
      <PageHeader title="AI explanations" lead="Remediation text from the configured LLM or built-in offline guidance." />
      <DashboardBanners display={display} err={err} info={info} />
      <AiExplanationsLogSection display={display} />
    </>
  );
}
