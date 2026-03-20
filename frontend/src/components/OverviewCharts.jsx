import { useMemo } from "react";
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const ANOM = "#f87171";
const NORM = "#4ade80";
const HIGH = "#dc2626";
const MED = "#f59e0b";
const LOW = "#64748b";

/**
 * @param {{ processes: object[], metrics?: object }} props
 */
export function OverviewCharts({ processes, metrics }) {
  const statusPie = useMemo(() => {
    let anomaly = 0;
    let normal = 0;
    for (const p of processes) {
      if (p.is_anomaly) anomaly += 1;
      else normal += 1;
    }
    const rows = [
      { name: "Anomaly", value: anomaly },
      { name: "Normal", value: normal },
    ];
    return rows.some((r) => r.value > 0) ? rows : [];
  }, [processes]);

  const suspicionPie = useMemo(() => {
    let high = 0;
    let medium = 0;
    let other = 0;
    for (const p of processes) {
      const sl = String(p.suspicion_level || "none").toLowerCase();
      if (sl === "high") high += 1;
      else if (sl === "medium") medium += 1;
      else other += 1;
    }
    return [
      { name: "High", value: high },
      { name: "Medium", value: medium },
      { name: "Low / none", value: other },
    ].filter((d) => d.value > 0);
  }, [processes]);

  const topCpu = useMemo(() => {
    return [...processes]
      .sort((a, b) => Number(b.cpu) - Number(a.cpu))
      .slice(0, 6)
      .map((p) => ({
        name: (p.name || "?").length > 14 ? `${(p.name || "").slice(0, 12)}…` : p.name || "?",
        cpu: Math.round((Number(p.cpu) || 0) * 100) / 100,
        fullName: p.name,
      }));
  }, [processes]);

  const metricsMini = useMemo(() => {
    return [
      { name: "Processes", value: metrics?.total_processes ?? 0 },
      { name: "Anomalies", value: metrics?.anomalies_detected ?? 0 },
      { name: "Actions", value: metrics?.actions_taken ?? 0 },
      { name: "Sim. attacks", value: metrics?.simulated_attack_processes ?? 0 },
    ];
  }, [metrics]);

  const empty = !processes.length;

  return (
    <div className="overview-charts" role="region" aria-label="Dashboard charts">
      <div className="overview-charts__grid">
        <div className="card overview-charts__card">
          <h3 className="overview-charts__card-title">Process status</h3>
          <p className="overview-charts__card-desc">Normal vs flagged anomaly (current snapshot)</p>
          {empty ? (
            <p className="muted-hint">No process data.</p>
          ) : statusPie.length === 0 ? (
            <p className="muted-hint">No rows to chart.</p>
          ) : (
            <div className="overview-charts__plot">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={statusPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={72} label>
                    {statusPie.map((entry) => (
                      <Cell key={entry.name} fill={entry.name === "Anomaly" ? ANOM : NORM} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border-default)",
                      borderRadius: 8,
                    }}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card overview-charts__card">
          <h3 className="overview-charts__card-title">Suspicion tiers</h3>
          <p className="overview-charts__card-desc">Distribution by suspicion level</p>
          {empty ? (
            <p className="muted-hint">No process data.</p>
          ) : suspicionPie.length === 0 ? (
            <p className="muted-hint">No rows to chart.</p>
          ) : (
            <div className="overview-charts__plot">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={suspicionPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={72} label>
                    {suspicionPie.map((entry, i) => (
                      <Cell key={entry.name} fill={[HIGH, MED, LOW][i] ?? LOW} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border-default)",
                      borderRadius: 8,
                    }}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card overview-charts__card overview-charts__card--wide">
          <h3 className="overview-charts__card-title">Top CPU (snapshot)</h3>
          <p className="overview-charts__card-desc">Highest CPU% processes in the current poll</p>
          {empty ? (
            <p className="muted-hint">No process data.</p>
          ) : (
            <div className="overview-charts__plot overview-charts__plot--bar">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={topCpu} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                  <XAxis dataKey="name" tick={{ fill: "var(--text-tertiary)", fontSize: 11 }} />
                  <YAxis
                    tick={{ fill: "var(--text-tertiary)", fontSize: 11 }}
                    label={{ value: "% CPU", angle: -90, position: "insideLeft", fill: "var(--text-tertiary)", fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(v, _n, item) => [v, "CPU %"]}
                    labelFormatter={(_, p) => p?.[0]?.payload?.fullName || ""}
                    contentStyle={{
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border-default)",
                      borderRadius: 8,
                    }}
                  />
                  <Bar dataKey="cpu" fill="var(--cpu-chart-line, #2dd4bf)" radius={[4, 4, 0, 0]} name="CPU %" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card overview-charts__card">
          <h3 className="overview-charts__card-title">Metrics mix</h3>
          <p className="overview-charts__card-desc">Dashboard counters (same as top cards)</p>
          <div className="overview-charts__plot">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={metricsMini} layout="vertical" margin={{ left: 28, right: 8 }}>
                <XAxis type="number" tick={{ fill: "var(--text-tertiary)", fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={88} tick={{ fill: "var(--text-tertiary)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-default)",
                    borderRadius: 8,
                  }}
                />
                <Bar dataKey="value" fill="var(--accent-muted)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
