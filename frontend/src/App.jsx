import { Route, Routes } from "react-router-dom";
import "./App.css";
import { useDashboard } from "./hooks/useDashboard.js";
import { AppLayout } from "./components/AppLayout.jsx";
import { OverviewPage } from "./pages/OverviewPage.jsx";
import { DataSourcePage } from "./pages/DataSourcePage.jsx";
import { ProcessTablePage } from "./pages/ProcessTablePage.jsx";
import { CpuGraphPage } from "./pages/CpuGraphPage.jsx";
import { BackupCatalogPage } from "./pages/BackupCatalogPage.jsx";
import { ThreatsPage } from "./pages/ThreatsPage.jsx";
import { ActionsPage } from "./pages/ActionsPage.jsx";
import { RecoveryPage } from "./pages/RecoveryPage.jsx";
import { AiExplanationsPage } from "./pages/AiExplanationsPage.jsx";
import { ProcessReportPage } from "./pages/ProcessReportPage.jsx";
import { ActionDetailPage } from "./pages/ActionDetailPage.jsx";

export default function App() {
  const dashboard = useDashboard();

  return (
    <Routes>
      <Route
        element={
          <AppLayout
            statusMode={dashboard.statusMode}
            hostname={dashboard.display?.data_source?.hostname}
            dashboard={dashboard}
          />
        }
      >
        <Route index element={<OverviewPage />} />
        <Route path="data-source" element={<DataSourcePage />} />
        <Route path="process-table" element={<ProcessTablePage />} />
        <Route path="cpu-graph" element={<CpuGraphPage />} />
        <Route path="backup-catalog" element={<BackupCatalogPage />} />
        <Route path="threats" element={<ThreatsPage />} />
        <Route path="actions" element={<ActionsPage />} />
        <Route path="recovery" element={<RecoveryPage />} />
        <Route path="ai-explanations" element={<AiExplanationsPage />} />
        <Route path="process/:pid" element={<ProcessReportPage />} />
        <Route path="action/:pid" element={<ActionDetailPage />} />
      </Route>
    </Routes>
  );
}
