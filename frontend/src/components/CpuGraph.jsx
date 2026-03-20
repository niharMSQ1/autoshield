import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PaginationControls } from "./PaginationControls.jsx";

const PAGE_SIZE = 8;
const MAX_HISTORY = 72;

function InfoHint({ title }) {
  return (
    <span className="cpu-line-chart__info" title={title} aria-label={title} role="img">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
        <path d="M12 16v-5M12 8h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function CpuTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const num = typeof row?.cpu === "number" ? row.cpu : Number(row?.cpu);
  const tSec = typeof row?.tSec === "number" ? row.tSec : Number(row?.tSec);
  return (
    <div className="cpu-line-chart__tooltip">
      <div className="cpu-line-chart__tooltip-title">CPU</div>
      <div className="cpu-line-chart__tooltip-row">Time: {Number.isFinite(tSec) ? tSec.toFixed(2) : "—"}s</div>
      <div className="cpu-line-chart__tooltip-row">Value: {Number.isFinite(num) ? num.toFixed(2) : "—"}</div>
    </div>
  );
}

/**
 * CPU Usage line chart (by page): average CPU % of processes on the current table page, sampled each dashboard poll.
 * @param {{ processes: Array<object> }} props
 */
export function CpuGraph({ processes }) {
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState([]);

  const totalPages = Math.max(1, Math.ceil(processes.length / PAGE_SIZE) || 1);
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    setPage(1);
  }, [processes.length]);

  useEffect(() => {
    setPage((p) => Math.min(Math.max(1, p), totalPages));
  }, [totalPages]);

  useEffect(() => {
    setHistory([]);
  }, [safePage]);

  useEffect(() => {
    const slice = processes.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    if (!slice.length) return;
    const cpus = slice.map((p) => Number(p.cpu) || 0);
    const avg = cpus.reduce((a, b) => a + b, 0) / cpus.length;
    setHistory((prev) => [...prev, { t: Date.now(), cpu: avg }].slice(-MAX_HISTORY));
  }, [processes, safePage]);

  const chartData = useMemo(() => {
    if (!history.length) return [];
    const t0 = history[0].t;
    return history.map((h) => ({
      tSec: (h.t - t0) / 1000,
      cpu: h.cpu,
    }));
  }, [history]);

  const avgStat = useMemo(() => {
    if (!history.length) return 0;
    return history.reduce((s, h) => s + h.cpu, 0) / history.length;
  }, [history]);

  const maxStat = useMemo(() => {
    if (!history.length) return 0;
    return Math.max(...history.map((h) => h.cpu));
  }, [history]);

  const yMax = useMemo(() => {
    const m = Math.max(maxStat, avgStat, 0.5);
    return Math.min(100, Math.max(15, Math.ceil(m * 1.15)));
  }, [maxStat, avgStat]);

  const axisColor = "var(--text-tertiary)";
  const gridColor = "var(--border-subtle)";
  const lineColor = "var(--cpu-chart-line, #2dd4bf)";

  return (
    <section className="card section-card cpu-line-chart-card" aria-labelledby="cpu-bars-heading">
      <div className="section-header section-header--row">
        <div>
          <h2 id="cpu-bars-heading" className="section-title cpu-line-chart__title">
            CPU Usage
          </h2>
          <p className="section-desc cpu-line-chart__subtitle">
            Average CPU for processes on this page — one sample per dashboard refresh. Change page to track a different
            slice.
          </p>
        </div>
      </div>

      {processes.length === 0 ? (
        <p className="empty-state" style={{ padding: "1rem" }}>
          No data to chart.
        </p>
      ) : (
        <>
          <div className="cpu-line-chart__metrics">
            <div className="cpu-line-chart__metric">
              <div className="cpu-line-chart__metric-label">
                Avg CPU Used
                <InfoHint title="Mean of all line samples in this session for the current page (each point is the average CPU % of processes visible on this page)." />
              </div>
              <div className="cpu-line-chart__metric-value">{avgStat.toFixed(1)} %</div>
            </div>
            <div className="cpu-line-chart__metric">
              <div className="cpu-line-chart__metric-label">
                Max CPU Used
                <InfoHint title="Peak average CPU % recorded for this page in the current session." />
              </div>
              <div className="cpu-line-chart__metric-value">{maxStat.toFixed(1)} %</div>
            </div>
          </div>

          <div className="cpu-line-chart__plot">
            {chartData.length === 0 ? (
              <p className="muted-hint cpu-line-chart__waiting">Collecting samples…</p>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical />
                  <XAxis
                    type="number"
                    dataKey="tSec"
                    domain={["dataMin", "dataMax"]}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={{ stroke: axisColor }}
                    axisLine={{ stroke: gridColor }}
                    label={{ value: "Time (s)", position: "insideBottom", offset: -4, fill: axisColor, fontSize: 11 }}
                  />
                  <YAxis
                    domain={[0, yMax]}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={{ stroke: axisColor }}
                    axisLine={{ stroke: gridColor }}
                    label={{ value: "%", angle: -90, position: "insideLeft", fill: axisColor, fontSize: 11 }}
                  />
                  <Tooltip content={<CpuTooltip />} cursor={{ stroke: "var(--border-strong)", strokeDasharray: "4 4" }} />
                  <Legend
                    verticalAlign="bottom"
                    align="center"
                    wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                    formatter={() => <span style={{ color: "var(--text-secondary)" }}>CPU</span>}
                  />
                  <Line
                    type="monotone"
                    dataKey="cpu"
                    name="CPU"
                    stroke={lineColor}
                    strokeWidth={2}
                    dot={chartData.length <= 1}
                    activeDot={{ r: 6, strokeWidth: 2, stroke: lineColor, fill: "var(--bg-elevated)" }}
                    isAnimationActive={chartData.length < 40}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="paginated-table cpu-line-chart__pager">
            <PaginationControls page={safePage} totalPages={totalPages} onPageChange={setPage} id="cpu-bars-scroll" />
          </div>
        </>
      )}
    </section>
  );
}
