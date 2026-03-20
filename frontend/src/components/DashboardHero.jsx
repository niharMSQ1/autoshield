/**
 * @param {{ pollMs: number }} props
 */
export function DashboardHero({ pollMs }) {
  const sec = (pollMs / 1000).toFixed(0);

  return (
    <header className="dashboard-hero" aria-labelledby="dash-title">
      <div className="hero__eyebrow">Local security monitor</div>
      <h1 id="dash-title" className="hero__title">
        Operations overview
      </h1>
      <p className="hero__subtitle">
        Live process telemetry refreshes about every <strong>{sec}s</strong>, aligned with the backend poll
        interval.
      </p>
    </header>
  );
}
