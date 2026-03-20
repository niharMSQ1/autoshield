import { Link, useLocation } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle.jsx";
import { SoundToggle } from "./SoundToggle.jsx";

const ROUTE_TITLES = {
  "/data-source": "Data source",
  "/process-table": "Process table",
  "/cpu-graph": "CPU graph",
  "/backup-catalog": "Backup catalog",
  "/threats": "Threats",
  "/actions": "Actions",
  "/recovery": "Recovery",
  "/ai-explanations": "AI explanations",
};

/**
 * @param {{
 *   onMenuClick?: () => void,
 *   statusMode?: 'loading' | 'live' | 'offline',
 *   hostname?: string,
 * }} props
 */
export function LayoutTopBar({ onMenuClick, statusMode, hostname }) {
  const { pathname } = useLocation();
  const isReport = pathname.startsWith("/process/");
  const isActionDetail = pathname.startsWith("/action/");
  const isSubPage = isReport || isActionDetail;
  const routeTitle = pathname !== "/" ? ROUTE_TITLES[pathname] : null;

  return (
    <header className="app-topbar">
      <div className="app-topbar__left">
        <button
          type="button"
          className="app-topbar__menu-btn"
          aria-label="Open navigation menu"
          onClick={onMenuClick}
        >
          <span aria-hidden>☰</span>
        </button>
        {isSubPage ? (
          <div className="app-topbar__crumb">
            <Link to="/" className="app-topbar__back">
              ← Overview
            </Link>
            <span className="app-topbar__sep" aria-hidden>
              /
            </span>
            <span className="app-topbar__page">
              {isReport ? "Process report" : "Action detail"}
            </span>
          </div>
        ) : routeTitle ? (
          <div className="app-topbar__crumb app-topbar__crumb--muted" aria-label="Current section">
            <Link to="/" className="app-topbar__back">
              Overview
            </Link>
            <span className="app-topbar__sep" aria-hidden>
              /
            </span>
            <span className="app-topbar__page">{routeTitle}</span>
          </div>
        ) : (
          <p className="app-topbar__tagline">Hybrid monitoring · rules + Isolation Forest</p>
        )}
      </div>

      <div className="app-topbar__right">
        {statusMode && !isSubPage && (
          <div className={`app-topbar__pill app-topbar__pill--${statusMode}`} role="status">
            <span className="app-topbar__dot" aria-hidden />
            {statusMode === "loading" && "Connecting"}
            {statusMode === "live" && "Live"}
            {statusMode === "offline" && "Offline demo"}
          </div>
        )}
        {hostname && !isSubPage ? (
          <span className="app-topbar__host mono" title="Hostname">
            {hostname}
          </span>
        ) : null}
        <SoundToggle />
        <ThemeToggle />
      </div>
    </header>
  );
}
