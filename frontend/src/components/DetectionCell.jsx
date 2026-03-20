import { buildTooltipSummary } from "../utils/anomalyDetail.js";
import { PortalTooltip } from "./PortalTooltip.jsx";

const STORAGE_PREFIX = "autoshield_process_detail_";

/**
 * Interactive detection column: hover for anomaly rationale, click opens report in new tab.
 */
export function DetectionCell({ process: p, runtime }) {
  const lines = buildTooltipSummary(p, runtime);
  const label = p.detection_type || "—";

  const openReport = () => {
    try {
      sessionStorage.setItem(`${STORAGE_PREFIX}${p.pid}`, JSON.stringify({ process: p, savedAt: Date.now() }));
    } catch {
      /* ignore quota */
    }
    const url = new URL(`process/${p.pid}`, window.location.origin + import.meta.env.BASE_URL);
    window.open(url.href, "_blank", "noopener,noreferrer");
  };

  return (
    <PortalTooltip contentLines={lines}>
      <button
        type="button"
        className={`detection-cell ${p.is_anomaly ? "detection-cell--anomaly" : "detection-cell--normal"}`}
        onClick={openReport}
        aria-label={`Open forensic report for ${p.name} (PID ${p.pid}). Hover for summary.`}
      >
        <span className="detection-cell__text">{label}</span>
        <span className="detection-cell__hint" aria-hidden>
          ↗
        </span>
      </button>
    </PortalTooltip>
  );
}
