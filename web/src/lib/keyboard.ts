import { useEffect, useRef } from "react";
import { clock } from "./clock";

export interface KeyboardHandlers {
  toggleDebug: () => void;
  offsetChanged: (offsetMs: number) => void;
  nextScene: () => void;
  toggleFullscreen: () => void;
}

/** PRD 7.6 keys: `F` fullscreen, `[` `]` `0` offset, `D` debug, `N` next scene. */
export function useKeyboardControls(handlers: KeyboardHandlers): void {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers; // latest callbacks without re-binding the listener
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return; // leave browser shortcuts alone
      const h = handlersRef.current;
      switch (event.key) {
        case "[":
          clock.nudgeOffset(-1);
          h.offsetChanged(clock.offsetMs);
          break;
        case "]":
          clock.nudgeOffset(1);
          h.offsetChanged(clock.offsetMs);
          break;
        case "0":
          clock.setOffset(0);
          h.offsetChanged(clock.offsetMs);
          break;
        case "d":
        case "D":
          if (event.repeat) return;
          h.toggleDebug();
          break;
        case "f":
        case "F":
          if (event.repeat) return;
          h.toggleFullscreen();
          break;
        case "n":
        case "N":
          if (event.repeat) return;
          h.nextScene();
          break;
        default:
          return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
