import { LogTable } from "../LogTable.jsx";

/**
 * @param {{ display: object | null }} props
 */
export function RecoveryLogSection({ display }) {
  return (
    <section className="card section-card" aria-labelledby="recovery-heading">
      <div className="section-header">
        <div>
          <h2 id="recovery-heading" className="section-title">
            Recovery
          </h2>
        </div>
      </div>
      <LogTable rows={display?.logs?.recovery || []} cols={["timestamp", "pid", "name", "message"]} tableId="recovery-table" />
    </section>
  );
}
