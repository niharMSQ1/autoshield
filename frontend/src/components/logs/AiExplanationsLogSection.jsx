import { LogTable } from "../LogTable.jsx";

/**
 * @param {{ display: object | null }} props
 */
export function AiExplanationsLogSection({ display }) {
  return (
    <section className="card section-card" aria-labelledby="ai-heading">
      <div className="section-header">
        <div>
          <h2 id="ai-heading" className="section-title">
            AI explanations
          </h2>
        </div>
      </div>
      <LogTable
        rows={display?.logs?.explanations || []}
        cols={["timestamp", "pid", "name", "detection_type", "explanation"]}
        tableId="explanations-table"
      />
    </section>
  );
}
