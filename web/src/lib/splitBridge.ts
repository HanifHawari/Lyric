// Messages between the single-monitor split window (components/SplitView.tsx) and its two
// halves (?in=split). The halves are loaded from another loopback origin than the split page
// (localhost <-> 127.0.0.1) so Chrome renders each in its own process: in one process the two
// apps' animations cost the compositor about 4x (measured 36 fps against 180). Cross-origin
// frames can only talk by postMessage:
// - split page -> half: a key pressed in the split window, replayed there as a keydown;
// - main half -> split page: the song's glow colors, for the split window's backdrop.

export interface SplitKeyMessage {
  type: "lv-split-key";
  key: string;
  code: string;
  repeat: boolean;
}

export interface SplitGlowMessage {
  type: "lv-split-glow";
  glowA: string;
  glowB: string;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** A page of this app on this machine and port: the only peer the split messages are taken from. */
export function isSplitPeer(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.port === window.location.port && LOOPBACK.has(url.hostname);
  } catch {
    return false;
  }
}

/** The other loopback name for the halves (dev server: same origin, it may serve one name only). */
export function splitFrameOrigin(): string {
  const { protocol, hostname, port } = window.location;
  const swapped = hostname === "localhost" ? "127.0.0.1" : hostname === "127.0.0.1" ? "localhost" : hostname;
  const host = import.meta.env.DEV ? hostname : swapped;
  return `${protocol}//${host}${port !== "" ? `:${port}` : ""}`;
}

export function isSplitGlow(data: unknown): data is SplitGlowMessage {
  return (
    isRecord(data) &&
    data.type === "lv-split-glow" &&
    typeof data.glowA === "string" &&
    typeof data.glowB === "string" &&
    CSS.supports("color", data.glowA) &&
    CSS.supports("color", data.glowB)
  );
}

function isSplitKey(data: unknown): data is SplitKeyMessage {
  return (
    isRecord(data) &&
    data.type === "lv-split-key" &&
    typeof data.key === "string" &&
    data.key.length <= 16 &&
    typeof data.code === "string" &&
    typeof data.repeat === "boolean"
  );
}

/** In a half: replay the split window's keys here (lib/keyboard.ts listens on window). */
export function startSplitHalf(): () => void {
  const onMessage = (event: MessageEvent) => {
    if (event.source !== window.parent || !isSplitPeer(event.origin) || !isSplitKey(event.data)) return;
    const { key, code, repeat } = event.data;
    window.dispatchEvent(new KeyboardEvent("keydown", { key, code, repeat }));
  };
  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}

/** In the main half: tell the split window the song's glow colors (not private: cover colors). */
export function postSplitGlow(glowA: string, glowB: string): void {
  if (window.parent === window) return;
  const message: SplitGlowMessage = { type: "lv-split-glow", glowA, glowB };
  window.parent.postMessage(message, "*"); // the split page's origin is the other loopback name
}
