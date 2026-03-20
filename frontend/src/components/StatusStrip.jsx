/**
 * @param {{ statusMode: 'loading' | 'live' | 'offline', hostname?: string }} props
 */
export function StatusStrip({ statusMode, hostname }) {
  return (
    <div className="status-strip" role="status" aria-live="polite">
      <div
        className={`status-pill status-pill--${statusMode}`}
        title={statusMode === "live" ? "Connected to API" : undefined}
      >
        <span className="status-pill__dot" aria-hidden />
        {statusMode === "loading" && "Connecting…"}
        {statusMode === "live" && "Live"}
        {statusMode === "offline" && "Offline demo"}
      </div>
      {hostname ? (
        <span className="status-meta">
          Host: <code className="mono">{hostname}</code>
        </span>
      ) : null}
    </div>
  );
}
