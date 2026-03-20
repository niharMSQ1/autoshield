import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { playAlertSound, playNavSound } from "../lib/sounds.js";

/**
 * Plays navigation sound on route change (not first mount) and alert when anomaly count increases.
 */
export function SoundBridge({ metrics }) {
  const location = useLocation();
  const firstPath = useRef(true);
  const prevAnomalies = useRef(null);

  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    playNavSound();
  }, [location.pathname]);

  useEffect(() => {
    const n = metrics?.anomalies_detected;
    if (typeof n !== "number") return;
    if (prevAnomalies.current === null) {
      prevAnomalies.current = n;
      return;
    }
    if (n > prevAnomalies.current) {
      playAlertSound();
    }
    prevAnomalies.current = n;
  }, [metrics?.anomalies_detected]);

  return null;
}
