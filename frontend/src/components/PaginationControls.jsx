/**
 * @param {{
 *   page: number,
 *   totalPages: number,
 *   onPageChange: (p: number) => void,
 *   id?: string,
 * }} props
 */
export function PaginationControls({ page, totalPages, onPageChange, id }) {
  if (totalPages <= 1) return null;
  const pid = id || "pagination";
  return (
    <div className="table-pagination" role="navigation" aria-label="Table pagination">
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        aria-controls={pid}
      >
        Previous
      </button>
      <span className="table-pagination__status mono">
        Page {page} / {totalPages}
      </span>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        aria-controls={pid}
      >
        Next
      </button>
    </div>
  );
}
