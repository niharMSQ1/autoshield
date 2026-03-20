import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { STORAGE_THEME_PREF } from "../constants/storageKeys.js";

/** @typedef {'light' | 'dark' | 'system'} ThemePreference */

const ThemeContext = createContext(null);

function getSystemResolved() {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function readStoredPreference() {
  try {
    const v = window.localStorage?.getItem(STORAGE_THEME_PREF);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {
    /* ignore */
  }
  return "system";
}

/**
 * @param {{ children: import('react').ReactNode }} props
 */
export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(() =>
    typeof window !== "undefined" ? readStoredPreference() : "system"
  );
  /** Bumps when OS color scheme changes while preference is "system" */
  const [systemTick, setSystemTick] = useState(0);

  const resolvedTheme = useMemo(() => {
    if (preference === "system") return getSystemResolved();
    return preference;
  }, [preference, systemTick]);

  const setPreference = useCallback((next) => {
    if (next !== "light" && next !== "dark" && next !== "system") return;
    setPreferenceState(next);
    try {
      window.localStorage?.setItem(STORAGE_THEME_PREF, next);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", resolvedTheme);
    document.documentElement.style.colorScheme = resolvedTheme === "dark" ? "dark" : "light";
  }, [resolvedTheme]);

  useEffect(() => {
    if (preference !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const handler = () => setSystemTick((t) => t + 1);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [preference]);

  const value = useMemo(
    () => ({
      preference,
      resolvedTheme,
      setPreference,
    }),
    [preference, resolvedTheme, setPreference]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
