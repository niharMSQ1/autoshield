import { LogTable } from "../LogTable.jsx";

/**
 * @param {{ display: object | null }} props
 */
export function ThreatsLogSection({ display }) {
  return (
    <section className="card section-card" aria-labelledby="threats-heading">
      <div className="section-header">
        <div>
          <h2 id="threats-heading" className="section-title">
            Detected threats
          </h2>
        </div>
      </div>
      <LogTable
        rows={display?.logs?.threats || []}
        cols={["timestamp", "pid", "name", "cpu", "detection_type"]}
        tableId="threats-table"
      />
    </section>
  );
}
