import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { fetchActionDetail } from "../api.js";

export function ActionDetailPage() {
  const { pid } = useParams();
  const [searchParams] = useSearchParams();
  const qs = useMemo(() => searchParams.toString(), [searchParams]);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setErr(null);
      try {
        const j = await fetchActionDetail(pid, qs);
        if (!cancelled) setData(j);
      } catch (e) {
        if (!cancelled) setErr(e?.message || String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [pid, qs]);

  if (loading && !data) {
    return (
      <div className="report-page">
        <div className="report-state">Loading action details…</div>
      </div>
    );
  }

  if (err || !data) {
    return (
      <div className="report-page">
        <div className="report-state report-state--error">
          <h1 className="report-state__title">Could not load action detail</h1>
          <p className="mono">{err || "Unknown error"}</p>
          <Link to="/actions" className="btn btn--primary">
            Back to actions
          </Link>
        </div>
      </div>
    );
  }

  const ab = data.action_blocked || {};
  const exec = data.execution || {};
  const tree = data.process_tree || {};

  return (
    <div className="report-page action-detail-page">
      <div className="report-page__intro">
        <p className="report-page__eyebrow">Action detail</p>
        <h1 className="report-page__title">
          <span className="mono">{data.name}</span>
          <span className="report-page__pid">
            PID {data.pid != null ? data.pid : "—"}
            {data.demo ? (
              <span className="badge badge--demo" style={{ marginLeft: "0.5rem" }}>
                Demo
              </span>
            ) : null}
          </span>
        </h1>
        {data.detection_type ? (
          <p className="section-desc">
            <strong>Detection:</strong> {data.detection_type}
          </p>
        ) : null}
        {data.process_alive === false && !data.demo ? (
          <div className="banner banner--info" role="status">
            Process is not running now — execution fields may be empty; showing session / log context where
            available.
          </div>
        ) : null}
      </div>

      <section className="card report-section">
        <h2 className="report-section__title">Process tree</h2>
        <p className="report-section__lead">Parent chain (root → target) and immediate children when alive.</p>
        {Array.isArray(tree.ancestors) && tree.ancestors.length > 0 ? (
          <ol className="process-tree-list">
            {tree.ancestors.map((n) => (
              <li key={n.pid}>
                <span className="mono">{n.name}</span> <span className="muted-hint">pid {n.pid}</span>
                {n.pid === data.pid ? <span className="badge badge--demo">target</span> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted-hint">No ancestor chain available.</p>
        )}
        {Array.isArray(tree.children) && tree.children.length > 0 ? (
          <>
            <h3 className="forensic-section__title">Children</h3>
            <ul className="report-bullets">
              {tree.children.map((c) => (
                <li key={c.pid}>
                  <span className="mono">{c.name}</span> <span className="muted-hint">pid {c.pid}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {tree.text ? (
          <pre className="detail-tree-pre" role="region" aria-label="Process tree text">
            {tree.text}
          </pre>
        ) : null}
      </section>

      <section className="card report-section">
        <h2 className="report-section__title">Action blocked / applied</h2>
        <p className="report-section__lead">
          How AutoShield responded for this PID in the current API session (quarantine, kill policy, protected
          processes).
        </p>
        <dl className="report-dl">
          <div>
            <dt>Summary</dt>
            <dd>{ab.summary || "—"}</dd>
          </div>
          <div>
            <dt>Quarantined</dt>
            <dd>{ab.quarantined ? "Yes" : "No"}</dd>
          </div>
          <div>
            <dt>Terminated</dt>
            <dd>{ab.terminated ? "Yes" : "No"}</dd>
          </div>
          <div>
            <dt>Critical skip</dt>
            <dd>{ab.critical_skip ? "Yes (no auto-response)" : "No"}</dd>
          </div>
          <div>
            <dt>Auto-kill</dt>
            <dd>{ab.auto_kill_enabled ? "Enabled" : "Off"}</dd>
          </div>
          <div>
            <dt>Quarantine feature</dt>
            <dd>{ab.quarantine_enabled ? "Enabled" : "Off"}</dd>
          </div>
        </dl>
      </section>

      <section className="card report-section">
        <h2 className="report-section__title">Execution details</h2>
        <p className="report-section__lead">Live image path and command line from the process (when available).</p>
        <dl className="report-dl">
          <div>
            <dt>File path (image)</dt>
            <dd className="mono cell-pre">{exec.filepath || "—"}</dd>
          </div>
          <div>
            <dt>Command line</dt>
            <dd className="mono cell-pre">{exec.command_line || "—"}</dd>
          </div>
          <div>
            <dt>Logged action</dt>
            <dd>{data.action_log || "—"}</dd>
          </div>
        </dl>
      </section>

      <div className="report-actions">
        <Link to="/actions" className="btn btn--secondary">
          ← Return to actions
        </Link>
      </div>
    </div>
  );
}
