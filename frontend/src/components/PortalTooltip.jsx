import { cloneElement, isValidElement, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Accessible tooltip anchored to a trigger (fixed position to escape table overflow).
 */
export function PortalTooltip({ children, contentLines }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const tipId = useId();
  const hideTimer = useRef(null);

  const position = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const margin = 8;
    let top = r.bottom + margin;
    let left = r.left;
    const estWidth = 320;
    if (left + estWidth > window.innerWidth - 16) {
      left = Math.max(16, window.innerWidth - estWidth - 16);
    }
    if (top + 220 > window.innerHeight) {
      top = Math.max(16, r.top - 220 - margin);
    }
    setCoords({ top, left });
  }, []);

  const show = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    position();
    setOpen(true);
  }, [position]);

  const hide = useCallback(() => {
    hideTimer.current = setTimeout(() => setOpen(false), 120);
  }, []);

  const showNow = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    position();
    setOpen(true);
  }, [position]);

  useEffect(() => {
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onScroll = () => position();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", position);
    };
  }, [open, position]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const tooltip =
    open &&
    contentLines?.length > 0 &&
    createPortal(
      <div
        id={tipId}
        role="tooltip"
        className="portal-tooltip"
        style={{ top: coords.top, left: coords.left }}
      >
        <ul className="portal-tooltip__list">
          {contentLines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </div>,
      document.body
    );

  const child =
    isValidElement(children) &&
    cloneElement(children, {
      "aria-describedby": open ? tipId : undefined,
    });

  return (
    <>
      <span
        ref={triggerRef}
        className="portal-tooltip__wrap"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocusCapture={showNow}
        onBlurCapture={hide}
      >
        {child || children}
      </span>
      {tooltip}
    </>
  );
}
