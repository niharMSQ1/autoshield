import { NavLink } from "react-router-dom";

function subClass({ isActive }) {
  return `app-sidebar__link app-sidebar__link--sub${isActive ? " app-sidebar__link--active" : ""}`;
}

/**
 * @param {{ mobileOpen?: boolean, onNavigate?: () => void }} props
 */
export function LayoutSidebar({ mobileOpen, onNavigate }) {
  return (
    <aside
      className={`app-sidebar ${mobileOpen ? "app-sidebar--open" : ""}`}
      aria-label="Main navigation"
    >
      <div className="app-sidebar__brand">
        <span className="app-sidebar__logo" aria-hidden>
          ◆
        </span>
        <div>
          <div className="app-sidebar__title">AutoShield</div>
          <div className="app-sidebar__tagline">Process intelligence</div>
        </div>
      </div>

      <nav className="app-sidebar__nav">
        <NavLink
          to="/"
          end
          className={({ isActive }) => `app-sidebar__link ${isActive ? "app-sidebar__link--active" : ""}`}
          onClick={onNavigate}
        >
          <span className="app-sidebar__icon" aria-hidden>
            ▣
          </span>
          Overview
        </NavLink>

        <div className="app-sidebar__group-label" role="presentation">
          Dashboard
        </div>
        <NavLink to="/data-source" className={subClass} onClick={onNavigate}>
          <span className="app-sidebar__icon" aria-hidden>
            ◉
          </span>
          Data source
        </NavLink>
        <NavLink to="/process-table" className={subClass} onClick={onNavigate}>
          <span className="app-sidebar__icon" aria-hidden>
            ≡
          </span>
          Process table
        </NavLink>
        <NavLink to="/cpu-graph" className={subClass} onClick={onNavigate}>
          <span className="app-sidebar__icon" aria-hidden>
            ▤
          </span>
          CPU graph
        </NavLink>
        <NavLink to="/backup-catalog" className={subClass} onClick={onNavigate}>
          <span className="app-sidebar__icon" aria-hidden>
            ▤
          </span>
          Backup catalog
        </NavLink>

        <div className="app-sidebar__group-label" role="presentation">
          Logs &amp; analysis
        </div>
        <NavLink to="/threats" className={subClass} onClick={onNavigate}>
          <span className="app-sidebar__icon" aria-hidden>
            ⚠
          </span>
          Detected threats
        </NavLink>
        <NavLink to="/actions" className={subClass} onClick={onNavigate}>
          <span className="app-sidebar__icon" aria-hidden>
            ⚡
          </span>
          Actions
        </NavLink>
        <NavLink to="/recovery" className={subClass} onClick={onNavigate}>
          <span className="app-sidebar__icon" aria-hidden>
            ↻
          </span>
          Recovery
        </NavLink>
        <NavLink to="/ai-explanations" className={subClass} onClick={onNavigate}>
          <span className="app-sidebar__icon" aria-hidden>
            ✦
          </span>
          AI explanations
        </NavLink>
      </nav>

      <div className="app-sidebar__footer">
        <p className="app-sidebar__hint">Local-only telemetry. Nothing leaves this machine unless you configure SIEM.</p>
      </div>
    </aside>
  );
}
