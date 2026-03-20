/**
 * @param {{
 *   loading: boolean,
 *   metrics: { total_processes?: number, anomalies_detected?: number, actions_taken?: number, simulated_attack_processes?: number },
 * }} props
 */
export function MetricsGrid({ loading, metrics }) {
  return (
    <div className="metrics-grid" role="region" aria-label="Summary metrics">
      <div className={`card metric-card card--interactive ${loading ? "metric-card--loading" : ""}`}>
        <div className="metric-card__label">Total processes</div>
        <div className="metric-card__value">{loading ? "…" : metrics.total_processes ?? 0}</div>
      </div>
      <div
        className={`card metric-card card--interactive ${loading ? "metric-card--loading" : "metric-card--danger"}`}
      >
        <div className="metric-card__label">Anomalies</div>
        <div className="metric-card__value">{loading ? "…" : metrics.anomalies_detected ?? 0}</div>
      </div>
      <div
        className={`card metric-card card--interactive ${loading ? "metric-card--loading" : "metric-card--accent"}`}
      >
        <div className="metric-card__label">Actions</div>
        <div className="metric-card__value">{loading ? "…" : metrics.actions_taken ?? 0}</div>
      </div>
      <div className={`card metric-card card--interactive ${loading ? "metric-card--loading" : ""}`}>
        <div className="metric-card__label">Sim. attack PIDs</div>
        <div className="metric-card__value">{loading ? "…" : metrics.simulated_attack_processes ?? 0}</div>
        <div className="metric-card__hint">From simulate-attack runs</div>
      </div>
    </div>
  );
}
