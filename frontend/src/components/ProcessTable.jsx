import { useEffect, useMemo, useState } from "react";
import { DetectionCell } from "./DetectionCell.jsx";
import { PaginationControls } from "./PaginationControls.jsx";

const PAGE_SIZE = 10;

/**
 * @param {{ processes: Array<object>, runtime?: object }} props
 */
export function ProcessTable({ processes, runtime }) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(processes.length / PAGE_SIZE) || 1);

  useEffect(() => {
    setPage(1);
  }, [processes.length]);

  useEffect(() => {
    setPage((p) => Math.min(Math.max(1, p), totalPages));
  }, [totalPages]);

  const safePage = Math.min(Math.max(1, page), totalPages);
  const pageRows = useMemo(
    () => processes.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [processes, safePage]
  );

  return (
    <section className="card section-card" aria-labelledby="process-table-heading">
      <div className="section-header">
        <div>
          <h2 id="process-table-heading" className="section-title">
            Process table
          </h2>
          <p className="section-desc">Live process list with anomaly scores and suspicion tiers.</p>
        </div>
      </div>
      <div className="paginated-table">
        <div className="table-scroll" id="process-table-scroll" style={{ maxHeight: "min(420px, 50vh)", overflowY: "auto" }}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">PID</th>
                  <th scope="col">Name</th>
                  <th scope="col">CPU %</th>
                  <th scope="col">Mem %</th>
                  <th scope="col">Score (severity)</th>
                  <th scope="col">Status</th>
                  <th scope="col">Detection</th>
                  <th scope="col">Suspicion</th>
                </tr>
              </thead>
              <tbody>
                {processes.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <div className="empty-state">
                        <strong>No processes yet</strong>
                        Turn on monitoring or wait for the first poll cycle.
                      </div>
                    </td>
                  </tr>
                ) : (
                  pageRows.map((p) => (
                    <tr key={`${p.pid}-${p.name}`} className={p.is_anomaly ? "row-anomaly" : "row-normal"}>
                      <td className="mono">{p.pid}</td>
                      <td>{p.name}</td>
                      <td>{Number(p.cpu).toFixed(2)}</td>
                      <td>{Number(p.memory).toFixed(2)}</td>
                      <td className="mono">{p.anomaly_score != null ? p.anomaly_score.toFixed(4) : "—"}</td>
                      <td>
                        <span className={`badge ${p.is_anomaly ? "badge--anomaly" : "badge--normal"}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="data-table__detection">
                        <DetectionCell process={p} runtime={runtime} />
                      </td>
                      <td className="mono">{p.suspicion_level ?? "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        {processes.length > 0 ? (
          <PaginationControls page={safePage} totalPages={totalPages} onPageChange={setPage} id="process-table-scroll" />
        ) : null}
      </div>
    </section>
  );
}
