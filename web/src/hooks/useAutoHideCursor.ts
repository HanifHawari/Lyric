import { useEffect } from "react";

const HIDDEN_CLASS = "lv-cursor-hidden";
const WAKE_EVENTS = ["mousemove", "mousedown", "wheel", "touchstart"] as const;

/**
 * Hide the mouse cursor after `idleMs` without pointer activity; any movement brings it back.
 * Toggles a class on <html> directly, so moving the mouse never re-renders React.
 */
export function useAutoHideCursor(idleMs = 2000): void {
  useEffect(() => {
    const root = document.documentElement;
    let timer: number | undefined;
    const hide = () => root.classList.add(HIDDEN_CLASS);
    const wake = () => {
      root.classList.remove(HIDDEN_CLASS);
      window.clearTimeout(timer);
      timer = window.setTimeout(hide, idleMs);
    };

    wake(); // start the countdown right away: a mouse resting on the screen also hides
    for (const name of WAKE_EVENTS) window.addEventListener(name, wake, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const name of WAKE_EVENTS) window.removeEventListener(name, wake);
      root.classList.remove(HIDDEN_CLASS);
    };
  }, [idleMs]);
}
