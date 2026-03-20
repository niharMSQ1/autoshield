/**
 * @param {{
 *   display: object | null,
 *   err: string | null,
 *   info: string | null,
 * }} props
 */
export function DashboardBanners({ display, err, info }) {
  return (
    <>
      {display?.runtime?.silent_mode && !display?.offline_mock && (
        <div className="banner banner--info" role="status">
          <span>
            <strong>Silent mode</strong> — monitoring starts <em>off</em>, fewer processes scanned, lighter ML,
            no auto-kill until <code className="mono">AUTOSHIELD_AUTO_KILL=1</code>. Enable monitoring when
            ready.
          </span>
        </div>
      )}

      {display?.using_mock_data && !display?.offline_mock && (
        <div className="banner banner--info" role="status">
          <span>
            <strong>Demo data</strong> — no live process list yet (monitoring off or first cycle pending). Turn
            on <strong>Monitoring</strong> for real psutil data. Set{" "}
            <code className="mono">AUTOSHIELD_MOCK_WHEN_EMPTY=0</code> to hide this filler.
          </span>
        </div>
      )}

      {display?.offline_mock && (
        <div className="banner banner--danger" role="alert">
          <span>
            <strong>Offline demo</strong> — could not reach the API ({err || "unknown error"}). Start the
            backend (<code className="mono">uvicorn</code> on <code className="mono">:8000</code>) or set{" "}
            <code className="mono">VITE_API_URL</code> for a remote host.
          </span>
        </div>
      )}

      {info && (
        <div className="banner banner--success" role="status">
          <span>{info}</span>
        </div>
      )}
      {err && !display?.offline_mock && (
        <div className="banner banner--danger" role="alert">
          <span>
            <strong>API error</strong> — {err}
          </span>
        </div>
      )}
    </>
  );
}
