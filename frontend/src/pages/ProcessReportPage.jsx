import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchDashboard } from "../api.js";
import { OFFLINE_DASHBOARD } from "../mockDashboard.js";
import { buildAnomalyExplanation, getCpuRuleThreshold } from "../utils/anomalyDetail.js";

const STORAGE_PREFIX = "autoshield_process_detail_";

export function ProcessReportPage() {
  const { pid } = useParams();
  const pidNum = Number(pid);
  const [process, setProcess] = useState(null);
  const [runtime, setRuntime] = useState(null);
  const [warn, setWarn] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    function readCache() {
      try {
        const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${pid}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed?.process && Number(parsed.process.pid) === pidNum) {
          return parsed.process;
        }
      } catch {
        /* ignore */
      }
      return null;
    }

    async function load() {
      setLoading(true);
      setWarn(null);

      const cached = readCache();
      if (cached) {
        setProcess(cached);
      }

      try {
        const d = await fetchDashboard();
        if (cancelled) return;
        setRuntime(d.runtime);
        const found = (d.processes || []).find((p) => Number(p.pid) === pidNum);
        if (found) {
          setProcess(found);
        } else if (cached) {
          setWarn("This PID is not in the latest API snapshot — showing data from when you opened the report.");
        } else {
          setProcess(null);
          setWarn(null);
        }
      } catch {
        if (cancelled) return;
        setRuntime(OFFLINE_DASHBOARD.runtime);
        const found = (OFFLINE_DASHBOARD.processes || []).find((p) => Number(p.pid) === pidNum);
        if (found) {
          setProcess(found);
          setWarn("API unreachable — showing offline demo row for this PID if available.");
        } else if (cached) {
          setProcess(cached);
          setWarn("API unreachable — showing cached snapshot only.");
        } else {
          setProcess(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [pid, pidNum]);

  if (loading && !process) {
    return (
      <div className="report-page">
        <div className="report-state">Loading process report…</div>
      </div>
    );
  }

  if (!process) {
    return (
      <div className="report-page">
        <div className="report-state report-state--error">
          <h1 className="report-state__title">Process not found</h1>
          <p>
            Could not load PID <span className="mono">{pid}</span>. Open the report from the process table
            or ensure the process is in the current snapshot.
          </p>
          <Link to="/process-table" className="btn btn--primary">
            Back to process table
          </Link>
        </div>
      </div>
    );
  }

  const expl = buildAnomalyExplanation(process, runtime);
  const threshold = getCpuRuleThreshold(runtime);
  const isAnomaly = !!process.is_anomaly;

  return (
    <div className="report-page">
      <div className="report-page__intro">
        <p className="report-page__eyebrow">Forensic incident report</p>
        <h1 className="report-page__title">
          <span className="mono">{process.name}</span>
          <span className="report-page__pid">PID {process.pid}</span>
        </h1>
        {warn && (
          <div className="banner banner--info" role="status">
            {warn}
          </div>
        )}
      </div>

      <div className="report-kpi-grid">
        <div className={`report-kpi card ${isAnomaly ? "report-kpi--alert" : "report-kpi--ok"}`}>
          <div className="report-kpi__label">Status</div>
          <div className="report-kpi__value">{process.status}</div>
          <div className="report-kpi__hint">{process.detection_type}</div>
        </div>
        <div className="report-kpi card">
          <div className="report-kpi__label">CPU %</div>
          <div className="report-kpi__value">{Number(process.cpu).toFixed(2)}</div>
          <div className="report-kpi__hint">Rule threshold {threshold}%</div>
        </div>
        <div className="report-kpi card">
          <div className="report-kpi__label">Memory %</div>
          <div className="report-kpi__value">{Number(process.memory).toFixed(2)}</div>
        </div>
        <div className="report-kpi card">
          <div className="report-kpi__label">Severity</div>
          <div className="report-kpi__value mono">
            {process.anomaly_score != null ? Number(process.anomaly_score).toFixed(4) : "—"}
          </div>
          <div className="report-kpi__hint">Behavioral severity (Isolation Forest)</div>
        </div>
      </div>

      <section className="card report-section forensic-report">
        <h2 className="report-section__title">Structured forensic narrative</h2>
        <p className="report-section__lead">{expl.title}</p>
        {expl.sections.map((sec) => (
          <div key={sec.heading} className="forensic-section">
            <h3 className="forensic-section__title">{sec.heading}</h3>
            <ul className="report-bullets">
              {sec.items.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <div className="report-split">
        <section className="card report-section">
          <h2 className="report-section__title">Detection signals</h2>
          <dl className="report-dl">
            <div>
              <dt>Rule-based (CPU &gt; {threshold}%)</dt>
              <dd>{process.rule_anomaly ? "Triggered" : "Not triggered"}</dd>
            </div>
            <div>
              <dt>Behavioral outlier (Isolation Forest)</dt>
              <dd>{process.ai_anomaly ? "Triggered" : "Not triggered"}</dd>
            </div>
            <div>
              <dt>Suspicion tier</dt>
              <dd className="mono">{process.suspicion_level ?? "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="card report-section">
          <h2 className="report-section__title">Recommended actions</h2>
          <ul className="report-bullets report-bullets--compact">
            {isAnomaly ? (
              <>
                <li>Verify whether this process is expected on this host (patching jobs, builds, AV scans).</li>
                <li>Correlate with network and auth logs if SIEM export is configured.</li>
                <li>Review quarantine and backup paths in the dashboard when auto-response is enabled.</li>
              </>
            ) : (
              <>
                <li>No anomaly flags — routine monitoring only.</li>
                <li>Re-check after workload changes or if suspicion increases in later snapshots.</li>
              </>
            )}
          </ul>
        </section>
      </div>

      <div className="report-actions">
        <Link to="/process-table" className="btn btn--secondary">
          ← Return to process table
        </Link>
        <button type="button" className="btn btn--ghost" onClick={() => window.print()}>
          Print / Save PDF
        </button>
      </div>
    </div>
  );
}
