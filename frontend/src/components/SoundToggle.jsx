import { useCallback, useEffect, useState } from "react";
import { STORAGE_SOUND_ENABLED_KEY } from "../constants/storageKeys.js";

export function SoundToggle() {
  const [on, setOn] = useState(() => {
    try {
      return typeof window !== "undefined" && window.localStorage?.getItem(STORAGE_SOUND_ENABLED_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (on) window.localStorage?.setItem(STORAGE_SOUND_ENABLED_KEY, "1");
      else window.localStorage?.removeItem(STORAGE_SOUND_ENABLED_KEY);
    } catch {
      /* ignore */
    }
  }, [on]);

  const toggle = useCallback(() => setOn((o) => !o), []);

  return (
    <button
      type="button"
      className={`sound-toggle ${on ? "sound-toggle--on" : ""}`}
      onClick={toggle}
      title={on ? "Disable UI sounds" : "Enable UI sounds (navigation & alerts)"}
      aria-pressed={on}
      aria-label={on ? "Disable UI sounds" : "Enable UI sounds"}
    >
      <span aria-hidden>{on ? "🔊" : "🔇"}</span>
    </button>
  );
}
