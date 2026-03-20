import { STORAGE_SOUND_ENABLED_KEY } from "../constants/storageKeys.js";

export function isSoundEnabled() {
  try {
    return typeof window !== "undefined" && window.localStorage?.getItem(STORAGE_SOUND_ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

function prefersReducedMotion() {
  try {
    return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  } catch {
    return false;
  }
}

function playTone({ frequency = 440, duration = 0.06, type = "sine", volume = 0.08 }) {
  if (!isSoundEnabled() || prefersReducedMotion()) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.value = volume;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    /* ignore */
  }
}

/** Soft click when navigating between sidebar routes */
export function playNavSound() {
  playTone({ frequency: 520, duration: 0.05, volume: 0.06 });
}

/** When anomaly count increases (optional) */
export function playAlertSound() {
  playTone({ frequency: 220, duration: 0.12, type: "triangle", volume: 0.1 });
  setTimeout(() => playTone({ frequency: 180, duration: 0.1, type: "triangle", volume: 0.08 }), 80);
}

/** Backup / success action */
export function playSuccessSound() {
  playTone({ frequency: 660, duration: 0.08, volume: 0.07 });
  setTimeout(() => playTone({ frequency: 880, duration: 0.1, volume: 0.06 }), 70);
}
