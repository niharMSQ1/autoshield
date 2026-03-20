import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PaginationControls } from "./PaginationControls.jsx";

/**
 * @param {{
 *   rows: object[],
 *   cols: string[],
 *   pageSize?: number,
 *   scrollMaxHeight?: string,
 *   tableId?: string,
 *   rowLinkTo?: (row: object) => string | null | undefined,
 * }} props
 */
export function LogTable({ rows, cols, pageSize = 8, scrollMaxHeight = "min(380px, 45vh)", tableId, rowLinkTo }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize) || 1);

  useEffect(() => {
    setPage(1);
  }, [rows.length]);

  useEffect(() => {
    setPage((p) => Math.min(Math.max(1, p), totalPages));
  }, [totalPages]);

  const safePage = Math.min(Math.max(1, page), totalPages);
  const pageRows = useMemo(
    () => rows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [rows, safePage, pageSize]
  );

  const tid = tableId || `log-table-${cols.join("-")}`;

  if (!rows.length) {
    return (
      <div className="empty-state">
        <strong>No entries yet</strong>
        Events will appear here as the monitor runs.
      </div>
    );
  }

  return (
    <div className="paginated-table">
      <div className="table-scroll" id={tid} style={{ maxHeight: scrollMaxHeight, overflowY: "auto" }}>
        <div className="table-wrap log-table">
          <table className="data-table">
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row, i) => {
                const href = typeof rowLinkTo === "function" ? rowLinkTo(row) : null;
                const clickable = Boolean(href);
                return (
                  <tr
                    key={`${safePage}-${i}-${row?.pid ?? i}`}
                    className={clickable ? "log-table-row--clickable" : undefined}
                    tabIndex={clickable ? 0 : undefined}
                    role={clickable ? "link" : undefined}
                    aria-label={clickable ? "Open action details" : undefined}
                    onClick={() => {
                      if (href) navigate(href);
                    }}
                    onKeyDown={(e) => {
                      if (!href) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(href);
                      }
                    }}
                  >
                    {cols.map((c) => (
                      <td key={c} className={c === "explanation" || c === "message" ? "cell-pre" : undefined}>
                        {row[c] != null ? String(row[c]) : "—"}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <PaginationControls page={safePage} totalPages={totalPages} onPageChange={setPage} id={tid} />
    </div>
  );
}
