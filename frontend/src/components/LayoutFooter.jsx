export function LayoutFooter() {
  return (
    <footer className="layout-footer">
      <div className="layout-footer__grid">
        <div>
          <div className="layout-footer__brand">AutoShield</div>
          <p className="layout-footer__desc">Local hybrid process monitor — rules, ML, optional quarantine & backups.</p>
        </div>
        <div className="layout-footer__links">
          <span className="layout-footer__label">Resources</span>
          <ul>
            <li>
              <code>VITE_API_URL</code> — remote API base
            </li>
            <li>
              <code>GET /api/dashboard</code> — JSON feed
            </li>
          </ul>
        </div>
        <div className="layout-footer__meta">
          <span className="layout-footer__label">Build</span>
          <p>
            UI v2.0 · <span className="mono">React + Vite</span>
          </p>
        </div>
      </div>
      <div className="layout-footer__bar">
        <span>© {new Date().getFullYear()} AutoShield</span>
        <span className="layout-footer__sep" aria-hidden>
          ·
        </span>
        <span>For authorized security monitoring on your own systems.</span>
      </div>
    </footer>
  );
}
