/** Build route for Actions log row → action detail page */
export function actionRowLink(row) {
  const base = {
    name: String(row.name ?? ""),
    detection_type: String(row.detection_type ?? ""),
    action: String(row.action ?? ""),
    timestamp: String(row.timestamp ?? ""),
  };
  const qs = new URLSearchParams(base).toString();
  const raw = row?.pid;
  if (raw == null || String(raw).trim() === "" || String(raw).trim() === "—") {
    return `/action/demo?${qs}`;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    return `/action/demo?${qs}`;
  }
  return `/action/${n}?${qs}`;
}
