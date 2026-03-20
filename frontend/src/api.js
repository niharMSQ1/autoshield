const base = import.meta.env.VITE_API_URL || "";

const FETCH_MS = 15000;

export async function fetchDashboard() {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), FETCH_MS);
  try {
    const r = await fetch(`${base}/api/dashboard`, { signal: ctrl.signal });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  } catch (e) {
    if (e?.name === "AbortError") {
      throw new Error(`Dashboard request timed out after ${FETCH_MS}ms — is the backend running on :8000?`);
    }
    throw e;
  } finally {
    clearTimeout(t);
  }
}

export async function setMonitoring(enabled) {
  const r = await fetch(`${base}/api/monitoring`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/**
 * @param {string[]} types - ids from `runtime.simulate_attack_types` (e.g. cpu_flood, memory_pressure, disk_churn)
 */
export async function simulateAttack(types = ["cpu_flood"]) {
  const r = await fetch(`${base}/api/simulate-attack`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ types }),
  });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function shutdownServer() {
  const r = await fetch(`${base}/api/shutdown`, { method: "POST" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function stopSimulatedAttacks() {
  const r = await fetch(`${base}/api/stop-simulated-attacks`, { method: "POST" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/**
 * @param {string} pid - path segment (numeric pid or `demo`)
 * @param {string} queryString - from useSearchParams().toString()
 */
export async function fetchActionDetail(pid, queryString = "") {
  const q = queryString && !queryString.startsWith("?") ? `?${queryString}` : queryString || "";
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), FETCH_MS);
  try {
    const enc = encodeURIComponent(pid);
    const r = await fetch(`${base}/api/action-detail/${enc}${q}`, { signal: ctrl.signal });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  } catch (e) {
    if (e?.name === "AbortError") {
      throw new Error(`Action detail request timed out after ${FETCH_MS}ms — is the backend running?`);
    }
    throw e;
  } finally {
    clearTimeout(t);
  }
}

export async function runManualBackup() {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 120000);
  try {
    const r = await fetch(`${base}/api/backup`, { method: "POST", signal: ctrl.signal });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  } finally {
    clearTimeout(t);
  }
}
