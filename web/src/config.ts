export type ScreenKind = "main" | "sub";
export type ThemeMode = "auto" | "seed" | "reference";

export interface AppConfig {
  screen: ScreenKind;
  split: boolean; // ?screen=split: one window showing main and sub side by side (laptop on its own)
  inSplit: boolean; // ?in=split: this page is one half of that window
  debug: boolean;
  wsUrl: string;
  helperUrl: string; // the helper's http side (album covers), same host:port as wsUrl
  scene: string | null; // ?scene=<scene id>: show only that scene (preview / testing)
  theme: ThemeMode; // ?theme=seed (ignore covers) | reference (the video's blue / yellow)
  motif: string | null; // ?motif=<name>|none: force one background motif (theme/motif.ts)
}

/**
 * Built app (web/dist) is served by the helper itself, so its WebSocket is on the same host:port.
 * The Vite dev server (and file://) talks to the helper on its default port.
 */
function defaultWsUrl(): string {
  const served = !import.meta.env.DEV && window.location.protocol === "http:" && window.location.host !== "";
  return served ? `ws://${window.location.host}` : "ws://localhost:8765";
}

const nonEmpty = (value: string | null) => (value !== null && value.trim() !== "" ? value.trim() : null);

/** Read `?screen=main|sub|split`, `?in=split`, `?debug=1`, `?ws=ws://host:port` (PRD 7.1), `?scene=`, `?theme=`, `?motif=`. */
export function readConfig(search: string = window.location.search): AppConfig {
  const params = new URLSearchParams(search);
  const debug = params.get("debug");
  const ws = params.get("ws");
  const theme = params.get("theme");
  const wsUrl = ws !== null && /^wss?:\/\/.+/i.test(ws) ? ws : defaultWsUrl();
  return {
    screen: params.get("screen") === "sub" ? "sub" : "main",
    split: params.get("screen") === "split",
    inSplit: params.get("in") === "split",
    debug: debug === "1" || debug === "true",
    wsUrl,
    helperUrl: wsUrl.replace(/^ws(s?):/i, "http$1:"),
    scene: nonEmpty(params.get("scene")),
    theme: theme === "seed" || theme === "reference" ? theme : "auto",
    motif: nonEmpty(params.get("motif")),
  };
}

export const config: AppConfig = readConfig();
