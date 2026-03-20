/**
 * Forensic-style incident narratives for dashboard tooltips and the process report page.
 * Narratives are scenario-driven from detection labels and local sensor context (not external threat intel).
 */

/**
 * @param {Record<string, unknown> | null | undefined} runtime — dashboard.runtime (cpu_rule_threshold)
 */
export function getCpuRuleThreshold(runtime) {
  const t = runtime?.cpu_rule_threshold;
  if (typeof t === "number" && !Number.isNaN(t)) return t;
  return 70;
}

/** @param {Record<string, unknown>} p */
function hostContext(p) {
  const name = p.name || "Unknown process";
  const pid = p.pid ?? "—";
  return { name, pid: String(pid) };
}

/**
 * Incident archetype for narrative (derived from detection_type only).
 * @param {string} dt
 */
function incidentArchetype(dt) {
  const d = (dt || "").toLowerCase();
  if (d.includes("login fail")) return { kind: "credential_abuse", label: "Credential / authentication abuse (simulated)" };
  if (d.includes("cpu flood")) return { kind: "resource_flood", label: "CPU resource exhaustion (simulated workload)" };
  if (d.includes("memory pressure")) return { kind: "memory_pressure", label: "Memory pressure / exhaustion (simulated)" };
  if (d.includes("disk churn") || d.includes("disk burn")) return { kind: "disk_abuse", label: "Disk-intensive activity (simulated)" };
  if (d.includes("data exfiltration only")) return { kind: "exfil_only", label: "Data exfiltration-focused scenario" };
  if (d.includes("brute force") || (d.includes("data exfiltration") && !d.includes("only")))
    return { kind: "mixed_attack", label: "Brute-force style activity paired with data movement (scenario)" };
  if (d.includes("memory exhaustion")) return { kind: "memory_attack", label: "Memory exhaustion attack (scenario)" };
  if (d.includes("ransomware")) return { kind: "ransomware_sim", label: "Ransomware-style encryption / disk abuse (simulation scenario)" };
  if (d.includes("privilege escalation")) return { kind: "privesc", label: "Privilege escalation attempt (scenario)" };
  if (d.includes("botnet")) return { kind: "botnet", label: "Botnet / C2-style behavior (scenario)" };
  if (dt === "Rule") return { kind: "rule_cpu", label: "High CPU usage vs policy threshold" };
  return { kind: "behavioral", label: "Behavioral anomaly (Isolation Forest outlier)" };
}

/**
 * @returns {{ title: string, sections: Array<{ heading: string, items: string[] }> }}
 */
export function buildForensicReport(p, runtime) {
  const threshold = getCpuRuleThreshold(runtime);
  const cpu = Number(p.cpu);
  const mem = Number(p.memory);
  const score = p.anomaly_score != null ? Number(p.anomaly_score) : null;
  const rule = !!p.rule_anomaly;
  const ai = !!p.ai_anomaly;
  const isAnomaly = !!p.is_anomaly;
  const dt = p.detection_type || "Unknown";
  const { name, pid } = hostContext(p);
  const tier = p.suspicion_level ?? "—";
  const archetype = incidentArchetype(dt);

  if (p.mock_row) {
    return {
      title: `Forensic report: ${dt}`,
      sections: [
        {
          heading: "1. Executive Summary",
          items: [
            "High-level view: this row represents a mock failed-login / authentication telemetry scenario injected for training and UI demonstration — it does not correspond to a live OS process on this PID.",
            "What happened: repeated or suspicious authentication attempts are modeled as an incident class (“Login fails”) for analyst review workflows.",
            "Impact (simulated): potential unauthorized access attempts against authentication services; no production systems are asserted compromised by this mock row alone.",
            "Key findings: detection label is synthetic; data is not sourced from your identity provider logs — only the dashboard mock payload.",
            "Conclusion (plain language): treat this as a drill / demo indicator. For real incidents, correlate with auth logs, MFA, and IdP alerts outside AutoShield.",
          ],
        },
        {
          heading: "2. Scope and Objectives",
          items: [
            "Scope: AutoShield dashboard process table and injected demo row only; no wider network capture in this build.",
            "Objective: demonstrate how a login-abuse class would surface next to live process metrics.",
            "Limitations: no email gateway, firewall, or cloud IdP telemetry is included unless you export SIEM separately.",
          ],
        },
        {
          heading: "3. Incident Overview",
          items: [
            `Date/time of detection: observation time is the latest dashboard refresh (browser local time).`,
            "Reported by: AutoShield monitoring (local sensor) — operator is the console user.",
            `Type of incident: ${archetype.label}.`,
            "Initial IOCs (conceptual): failed auth patterns, impossible travel, or spray attempts — not populated from live logs in this mock row.",
          ],
        },
        {
          heading: "6. Analysis and Findings",
          items: [
            "Technical analysis: this PID is reserved for mock data; process metadata is static in mock_data / dashboard injection.",
            "Timeline: N/A for real attacker activity — row appears while “Login fails” simulation is enabled, cleared when simulated attacks are stopped.",
            "Entry point (scenario): typically phishing, credential stuffing, or exposed RDP — scenario text only unless correlated elsewhere.",
            "Attacker actions (scenario): authentication probing; no malware binary is asserted on disk from this row alone.",
            "Affected systems/data: not specified — use organizational asset inventory and auth logs for real cases.",
            "End-to-end data flow: host process list (psutil) → AutoShield detection → label “Login fails” → this report.",
          ],
        },
      ],
    };
  }

  if (!isAnomaly) {
    return {
      title: `Forensic report: ${dt}`,
      sections: [
        {
          heading: "1. Executive Summary",
          items: [
            "Overview: no active incident is indicated for this process in the current observation window.",
            "What happened: process metrics stayed within the configured policy and behavioral baseline.",
            "Impact: no compromise indicated by this sensor snapshot alone.",
            "Key findings: CPU within threshold; Isolation Forest did not score this row as an outlier.",
            "Conclusion: routine/benign from AutoShield’s perspective — continue periodic monitoring.",
          ],
        },
        {
          heading: "2. Scope and Objectives",
          items: [
            `Scope: single process (“${name}”, PID ${pid}) on the monitored host.`,
            "Objective: confirm whether observed load matches policy and baseline.",
            "Limitations: host-only view; no packet capture or cloud audit logs unless integrated via SIEM export.",
          ],
        },
        {
          heading: "3. Incident Overview",
          items: [
            "Detection context: stable observation — not classified as an anomaly.",
            `Type: operational / benign (label: ${dt}).`,
            "IOCs: none asserted from AutoShield for this row.",
          ],
        },
        {
          heading: "6. Analysis and Findings",
          items: [
            `Measured CPU ${cpu.toFixed(2)}% vs rule threshold ${threshold}%; memory ${mem.toFixed(2)}%.`,
            "Isolation Forest: inlier in the CPU/memory feature space for this snapshot.",
            "End-to-end data flow: OS process API → AutoShield → no alert classification → this report.",
          ],
        },
      ],
    };
  }

  const scoreLine =
    score != null && !Number.isNaN(score)
      ? `Severity score (behavioral): ${score.toFixed(4)} — higher values indicate a stronger outlier signal in this model.`
      : "Severity score: not available for this snapshot.";

  const execSummary = [
    `Overview: this host reported an anomaly for ${name} (PID ${pid}) consistent with ${archetype.label} as classified by AutoShield.`,
    `What happened: the incident type is represented as “${dt}” — mapping is scenario-driven from local detection outputs (rule + behavioral model), not from external threat feeds.`,
    `Impact (initial): suspicion tier ${tier}. Potential impact includes degraded performance, data exposure, or lateral movement if correlated with other evidence — this tool alone does not prove data loss.`,
    `Key findings: rule engine ${rule ? "triggered (CPU above threshold)" : "not triggered"}; behavioral model ${ai ? "flagged outlier" : "did not flag outlier"}. ${scoreLine}`,
    "Conclusion (plain language): treat as a prioritized lead — validate with process lineage, binaries on disk, network connections, and organizational logging.",
  ];

  const scopeItems = [
    `Systems investigated: local host running AutoShield; process ${name} (PID ${pid}).`,
    "Objective: characterize the observation and document an analyst-facing narrative from sensor to label.",
    "Limitations: no cloud-wide hunt unless SIEM/webhook export is configured; timestamps reflect dashboard refresh cycles.",
  ];

  const overviewItems = [
    `Approximate detection window: latest dashboard poll (see main dashboard for refresh interval).`,
    "Reported by: AutoShield local sensor (psutil-based) — operator visibility via this console.",
    `Incident category (mapped): ${archetype.label}.`,
    `IOC-style indicators from this sensor: CPU ${cpu.toFixed(2)}%, memory ${mem.toFixed(2)}%, suspicion ${tier}, label ${dt}.`,
  ];

  const analysisItems = [
    "Detailed technical analysis:",
    `  • Rule path: CPU ${cpu.toFixed(2)}% vs threshold ${threshold}% → ${rule ? "threshold exceeded" : "not exceeded"}.`,
    `  • Behavioral path: Isolation Forest → ${ai ? "outlier (anomaly)" : "not flagged as outlier"} (${scoreLine})`,
    "Timeline (sensor-relative): first seen in current anomaly log when this classification appeared; use centralized logging for wall-clock correlation.",
    "Entry point (typical scenarios for this class): phishing, malicious attachment, exposed remote access, or local execution of untrusted code — verify with host forensics.",
    "Attacker-style actions (generic mapping for this label): may include credential abuse, resource exhaustion, staging, or exfiltration — scenario text unless corroborated.",
    `Affected asset: process ${name} on this workstation/server; expand to parent/child processes in Task Manager or EDR.`,
    "End-to-end flow: OS enumerates processes → AutoShield extracts CPU/memory → rule + Isolation Forest → detection label → dashboard and this forensic report.",
  ];

  return {
    title: `Forensic report: ${dt}`,
    sections: [
      { heading: "1. Executive Summary", items: execSummary },
      { heading: "2. Scope and Objectives", items: scopeItems },
      { heading: "3. Incident Overview", items: overviewItems },
      { heading: "6. Analysis and Findings", items: analysisItems },
    ],
  };
}

/**
 * @returns {{ title: string, sections: Array<{ heading: string, items: string[] }>, lines: string[] }}
 */
export function buildAnomalyExplanation(p, runtime) {
  const report = buildForensicReport(p, runtime);
  const lines = report.sections.flatMap((s) => [s.heading, ...s.items.map((it) => `  ${it}`)]);
  return { ...report, lines };
}

/**
 * Short lines for compact tooltip (executive + one scope line).
 */
export function buildTooltipSummary(p, runtime) {
  const r = buildForensicReport(p, runtime);
  const ex = r.sections[0]?.items ?? [];
  const sc = r.sections[1]?.items?.[0];
  const out = [r.title, ...ex.slice(0, 3)];
  if (sc) out.push(sc);
  return out.filter((line) => line && String(line).trim().length > 0).slice(0, 10);
}
