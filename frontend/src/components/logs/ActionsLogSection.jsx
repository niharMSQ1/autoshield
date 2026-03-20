import { LogTable } from "../LogTable.jsx";
import { MOCK_DEMO_ACTIONS } from "../../constants/mockLogs.js";
import { actionRowLink } from "../../utils/actionRowLink.js";

/**
 * @param {{ display: object | null, onRefresh?: () => void | Promise<void> }} props
 */
export function ActionsLogSection({ display, onRefresh }) {
  const rawActions = display?.logs?.actions ?? [];
  const useDemoActions = rawActions.length === 0;
  const actionRows = useDemoActions ? MOCK_DEMO_ACTIONS : rawActions;

  return (
    <section className="card section-card" aria-labelledby="actions-log-heading">
      <div className="section-header section-header--row">
        <div>
          <h2 id="actions-log-heading" className="section-title">
            Actions
          </h2>
          {useDemoActions ? (
            <p className="section-desc section-desc--inline">
              <span className="badge badge--demo">Demo</span> No live actions yet — showing sample rows. Refresh after
              responses run.
            </p>
          ) : null}
        </div>
        <div className="section-header__actions">
          {onRefresh ? (
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => onRefresh()}>
              Refresh actions
            </button>
          ) : null}
        </div>
      </div>
      <LogTable
        rows={actionRows}
        cols={["timestamp", "pid", "name", "detection_type", "action"]}
        tableId="actions-table"
        rowLinkTo={actionRowLink}
      />
    </section>
  );
}
