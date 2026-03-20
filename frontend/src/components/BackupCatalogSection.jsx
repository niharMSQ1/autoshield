import { useEffect, useMemo, useState } from "react";
import { PaginationControls } from "./PaginationControls.jsx";

const PAGE_SIZE = 8;

/**
 * @param {{ display: object | null }} props
 */
export function BackupCatalogSection({ display }) {
  const runs = display?.backup_catalog?.runs ?? [];
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(runs.length / PAGE_SIZE) || 1);

  useEffect(() => {
    setPage(1);
  }, [runs.length]);

  useEffect(() => {
    setPage((p) => Math.min(Math.max(1, p), totalPages));
  }, [totalPages]);

  const safePage = Math.min(Math.max(1, page), totalPages);
  const pageRows = useMemo(
    () => runs.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [runs, safePage]
  );

  return (
    <section className="card section-card" aria-labelledby="backup-catalog-heading">
      <div className="section-header">
        <div>
          <h2 id="backup-catalog-heading" className="section-title">
            Backup catalog
          </h2>
        </div>
      </div>
      {runs.length === 0 ? (
        <div className="empty-state">
          <strong>No rows yet</strong>
          Run a backup or wait for scheduled / threat backups — entries appear here automatically.
        </div>
      ) : (
        <div className="paginated-table">
          <div className="table-scroll" id="backup-catalog-scroll" style={{ maxHeight: "min(360px, 42vh)", overflowY: "auto" }}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">When (UTC)</th>
                    <th scope="col">Kind</th>
                    <th scope="col">Status</th>
                    <th scope="col">Path</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{r.id}</td>
                      <td className="mono">{r.created_at_utc}</td>
                      <td>{r.kind}</td>
                      <td>{r.status}</td>
                      <td className="cell-pre mono" style={{ maxWidth: "22rem" }}>
                        {r.dest_path}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <PaginationControls page={safePage} totalPages={totalPages} onPageChange={setPage} id="backup-catalog-scroll" />
        </div>
      )}
    </section>
  );
}
