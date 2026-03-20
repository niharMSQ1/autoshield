import { useState } from "react";
import { Outlet } from "react-router-dom";
import { SkipLink } from "./SkipLink.jsx";
import { LayoutSidebar } from "./LayoutSidebar.jsx";
import { LayoutTopBar } from "./LayoutTopBar.jsx";
import { LayoutFooter } from "./LayoutFooter.jsx";
import { SoundBridge } from "./SoundBridge.jsx";

/**
 * @param {{
 *   statusMode?: 'loading' | 'live' | 'offline',
 *   hostname?: string,
 *   dashboard: object,
 * }} props
 */
export function AppLayout({ statusMode, hostname, dashboard }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <>
      <SkipLink />
      <div className="app-frame">
        {mobileNavOpen && (
          <button
            type="button"
            className="app-sidebar__backdrop"
            aria-label="Close menu"
            onClick={() => setMobileNavOpen(false)}
          />
        )}
        <LayoutSidebar
          mobileOpen={mobileNavOpen}
          onNavigate={() => setMobileNavOpen(false)}
        />
        <div className="app-frame__main">
          <LayoutTopBar
            onMenuClick={() => setMobileNavOpen((o) => !o)}
            statusMode={statusMode}
            hostname={hostname}
          />
          <main id="main-content" tabIndex={-1} className="app-frame__content dashboard-main app-main-outlet">
            <SoundBridge metrics={dashboard?.metrics} />
            <Outlet context={dashboard} />
            {dashboard?.simulateBusy ? (
              <div
                className="dashboard-tables-wrap__overlay app-simulate-overlay"
                role="status"
                aria-live="polite"
                aria-busy="true"
              >
                <div className="dashboard-tables-wrap__spinner" aria-hidden />
                <p className="dashboard-tables-wrap__loading-text">Refreshing dashboard…</p>
              </div>
            ) : null}
          </main>
          <LayoutFooter />
        </div>
      </div>
    </>
  );
}
