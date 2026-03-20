import { STORAGE_UI_PREFS_KEY } from "../constants/storageKeys.js";

const defaults = {
  /** Remember last open state of mobile nav (optional UX polish) */
  mobileNavOpen: false,
};

/**
 * UI preferences stored in **localStorage** (browser-only; not synced to server).
 * Theme / consent use their own keys — this is for miscellaneous UI state.
 */
export function loadUiPrefs() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_UI_PREFS_KEY);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch {
    return { ...defaults };
  }
}

export function saveUiPrefs(partial) {
  try {
    const next = { ...loadUiPrefs(), ...partial };
    window.localStorage?.setItem(STORAGE_UI_PREFS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return loadUiPrefs();
  }
}
