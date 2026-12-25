// ?screen=split: the laptop on its own. One window shows both screens side by side, the monitor
// (main) on the left and the laptop (sub) on the right, with a thin glowing bezel between them,
// so the cross-screen scenes (Relay: words flying from one screen to the other) still work.
//
// Each half is the full app in a frame (`?screen=main&in=split`, `?screen=sub&in=split`) with its
// own viewport, clock and helper link: exactly what two real windows would run, so every scene
// sizes itself to its half and both halves stay in step the usual way. The frames come from the
// other loopback name (lib/splitBridge.ts) so each renders in its own process at full frame
// rate. This page only lays them out, forwards keys and tints its backdrop with the song's colors.
//
// Keys: S = split / main only (remembered), F = fullscreen, everything else goes to the halves
// ([ ] 0 N to main, which shares them through the helper; D to both).

import { useCallback, useEffect, useRef, useState } from "react";
import type { ScreenKind } from "../config";
import { useAutoHideCursor } from "../hooks/useAutoHideCursor";
import { toggleFullscreen } from "../lib/fullscreen";
import { isSplitGlow, isSplitPeer, type SplitKeyMessage, splitFrameOrigin } from "../lib/splitBridge";
import { Toast } from "./Toast";
import "./split.css";

type Layout = "split" | "main";

const LAYOUT_KEY = "lv-split-layout";

function savedLayout(): Layout {
  try {
    return window.localStorage.getItem(LAYOUT_KEY) === "main" ? "main" : "split";
  } catch {
    return "split";
  }
}

const FRAME_ORIGIN = splitFrameOrigin();

/** The app for one half: this page's own parameters (ws, scene, theme...) plus its screen. */
function frameUrl(screen: ScreenKind): string {
  const params = new URLSearchParams(window.location.search);
  params.set("screen", screen);
  params.set("in", "split");
  return `${FRAME_ORIGIN}${window.location.pathname}?${params.toString()}`;
}

/** Replay a key press inside a half (lib/splitBridge.ts turns it into a keydown there). */
function forwardKey(frame: HTMLIFrameElement | null, event: KeyboardEvent): void {
  const message: SplitKeyMessage = { type: "lv-split-key", key: event.key, code: event.code, repeat: event.repeat };
  frame?.contentWindow?.postMessage(message, FRAME_ORIGIN);
}

export function SplitView() {
  const [layout, setLayout] = useState<Layout>(savedLayout);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const hideToast = useCallback(() => setToast(null), []);
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLIFrameElement>(null);
  const subRef = useRef<HTMLIFrameElement>(null);
  const [urls] = useState(() => ({ main: frameUrl("main"), sub: frameUrl("sub") }));
  useAutoHideCursor(2000);

  // The main half reports the song's glow colors (once per song): tint the backdrop with them.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const root = rootRef.current;
      if (root === null || event.source !== mainRef.current?.contentWindow || !isSplitPeer(event.origin)) return;
      if (!isSplitGlow(event.data)) return;
      root.style.setProperty("--lv-glow-a", event.data.glowA);
      root.style.setProperty("--lv-glow-b", event.data.glowB);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return; // leave browser shortcuts alone
      switch (event.key) {
        case "s":
        case "S": {
          if (event.repeat) return;
          setLayout((now) => {
            const next: Layout = now === "split" ? "main" : "split";
            try {
              window.localStorage.setItem(LAYOUT_KEY, next);
            } catch {
              /* private mode: just not remembered */
            }
            return next;
          });
          break;
        }
        case "f":
        case "F":
          if (event.repeat) return;
          void toggleFullscreen().then((ok) => {
            if (!ok) setToast({ id: Date.now(), text: "fullscreen blocked by the browser (try F11)" });
          });
          break;
        case "d":
        case "D":
          forwardKey(mainRef.current, event);
          forwardKey(subRef.current, event);
          break;
        default:
          forwardKey(mainRef.current, event); // [ ] 0 N: main shares them with sub via the helper
          return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Say which layout is on after S (not at start).
  const shownLayout = useRef(layout);
  useEffect(() => {
    if (shownLayout.current === layout) return;
    shownLayout.current = layout;
    setToast({ id: Date.now(), text: layout === "split" ? "split: monitor | laptop" : "monitor only (S: split)" });
  }, [layout]);

  return (
    <div ref={rootRef} className={`lv-split is-${layout} select-none`}>
      <div className="lv-split-row">
        <div className="lv-split-panel is-main">
          <iframe ref={mainRef} src={urls.main} title="lyrics: monitor (main)" tabIndex={-1} />
        </div>
        <div className="lv-split-bezel" aria-hidden="true" />
        <div className="lv-split-panel is-sub">
          <iframe ref={subRef} src={urls.sub} title="lyrics: laptop (sub)" tabIndex={-1} />
        </div>
      </div>
      {toast !== null && <Toast key={toast.id} text={toast.text} onDone={hideToast} />}
    </div>
  );
}
