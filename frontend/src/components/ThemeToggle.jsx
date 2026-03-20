import { useId } from "react";
import { useTheme } from "../context/ThemeContext.jsx";

const OPTIONS = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/**
 * Theme preference control — three-way toggle with full keyboard support.
 */
export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  const legendId = useId();

  return (
    <fieldset className="theme-toggle" aria-labelledby={legendId}>
      <legend id={legendId} className="visually-hidden">
        Color theme
      </legend>
      <div className="theme-toggle__inner" role="group" aria-label="Choose color theme">
        {OPTIONS.map((opt) => {
          const selected = preference === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              className={`theme-toggle__btn ${selected ? "theme-toggle__btn--active" : ""}`}
              aria-pressed={selected}
              onClick={() => setPreference(opt.value)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
