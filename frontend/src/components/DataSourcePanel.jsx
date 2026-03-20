/**
 * @param {{
 *   display: object,
 *   localPcConsent: boolean,
 *   onConsentChange: (checked: boolean) => void,
 *   simulateLoading?: boolean,
 * }} props
 */
export function DataSourcePanel({ display, localPcConsent, onConsentChange, simulateLoading }) {
  return (
    <section
      className={`card section-card${simulateLoading ? " data-source-panel--loading" : ""}`}
      aria-labelledby="local-pc-heading"
      aria-busy={simulateLoading ? "true" : undefined}
    >
      <div className="section-header">
        <div>
          <h2 id="local-pc-heading" className="section-title">
            Data source
          </h2>
          <p className="section-desc">
            <strong>All metrics come from this computer.</strong> The API reads live processes via{" "}
            <code className="mono">psutil</code> — local only unless you configure SIEM export.
          </p>
        </div>
      </div>
      <p className="section-desc" style={{ marginTop: "-0.25rem" }}>
        JSON snapshots every <strong>{display?.snapshot?.interval_minutes ?? 1}</strong> min; scheduled backups
        every <strong>{display?.runtime?.scheduled_backup_interval_minutes ?? 1}</strong> min (when enabled).{" "}
        <strong>High</strong>-risk threats trigger a threat backup (min level:{" "}
        <strong>{display?.runtime?.backup_threat_min_level ?? "high"}</strong>). Quarantine runs on anomalies;
        with <code className="mono">AUTOSHIELD_AUTO_KILL=1</code>, <strong>high</strong> suspicion is always
        terminated.
      </p>
      {simulateLoading ? (
        <div className="data-source-loader" role="status">
          <span className="data-source-loader__spinner" aria-hidden />
          <span>Updating data source and dashboard…</span>
        </div>
      ) : null}

      <div className="consent-box">
        <p>
          By enabling monitoring and simulations, you confirm you understand this tool inspects processes on
          your machine for security analysis.
        </p>
        <div className="consent-actions">
          <label className="consent-checkbox">
            <input
              type="checkbox"
              checked={localPcConsent}
              onChange={(e) => onConsentChange(e.target.checked)}
            />
            <span>I understand this dashboard reads processes on my PC</span>
          </label>
        </div>
      </div>
    </section>
  );
}
