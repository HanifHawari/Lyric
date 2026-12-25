// Messages between helper/helper.py and the web app (PRD 6.4). Incoming ones are validated at
// runtime because they cross a process boundary.

export type PlaybackStatus = "playing" | "paused" | "idle";
export type LyricsStatus = "synced" | "plain" | "instrumental" | "notfound" | "loading";

export interface TrackInfo {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
}

export interface StateMessage {
  type: "state";
  status: PlaybackStatus;
  track: TrackInfo | null;
  positionMs: number;
  sampledAt: number; // epoch ms at which positionMs was measured
}

export interface LyricLine {
  t: number; // ms
  text: string; // "" marks a pause; may contain enhanced <mm:ss.xx> word tags
}

export interface LyricsMessage {
  type: "lyrics";
  trackId: string;
  status: LyricsStatus;
  lines: LyricLine[];
  plain?: string; // only when status === "plain"
}

/** The song's album cover, for its colors (theme/sync.ts). url null: no cover, use fallback colors. */
export interface ArtMessage {
  type: "art";
  trackId: string;
  url: string | null; // path on the helper's http server, e.g. "/art/<trackId>?v=<hash>"
}

export interface SceneNudgeInfo {
  trackId: string;
  count: number;
}

/** Shared screen settings, so both screens follow offset / `N` pressed on either one. */
export interface ControlMessage {
  type: "control";
  offsetMs: number | null; // null: the helper has no offset yet
  nudge: SceneNudgeInfo | null;
}

export type HelperMessage = StateMessage | LyricsMessage | ControlMessage | ArtMessage;

/** Web -> helper. */
export type ClientMessage =
  | { type: "hello"; screen: "main" | "sub"; offsetMs: number; window?: "split" }
  | { type: "offset"; offsetMs: number }
  | { type: "nudge"; trackId: string; count: number };

const PLAYBACK_STATUSES: readonly string[] = ["playing", "paused", "idle"];
const LYRICS_STATUSES: readonly string[] = ["synced", "plain", "instrumental", "notfound", "loading"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isString = (value: unknown): value is string => typeof value === "string";

function isTrack(value: unknown): value is TrackInfo {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.title) &&
    isString(value.artist) &&
    isString(value.album) &&
    isNumber(value.durationMs)
  );
}

function isLine(value: unknown): value is LyricLine {
  return isRecord(value) && isNumber(value.t) && isString(value.text);
}

function isStateMessage(value: Record<string, unknown>): value is Record<string, unknown> & StateMessage {
  return (
    value.type === "state" &&
    isString(value.status) &&
    PLAYBACK_STATUSES.includes(value.status) &&
    (value.track === null || isTrack(value.track)) &&
    isNumber(value.positionMs) &&
    isNumber(value.sampledAt)
  );
}

function isLyricsMessage(value: Record<string, unknown>): value is Record<string, unknown> & LyricsMessage {
  return (
    value.type === "lyrics" &&
    isString(value.trackId) &&
    isString(value.status) &&
    LYRICS_STATUSES.includes(value.status) &&
    Array.isArray(value.lines) &&
    value.lines.every(isLine) &&
    (value.plain === undefined || isString(value.plain))
  );
}

function isArtMessage(value: Record<string, unknown>): value is Record<string, unknown> & ArtMessage {
  return (
    value.type === "art" &&
    isString(value.trackId) &&
    (value.url === null || (isString(value.url) && value.url.startsWith("/")))
  );
}

function isNudgeInfo(value: unknown): value is SceneNudgeInfo {
  return isRecord(value) && isString(value.trackId) && isNumber(value.count);
}

function isControlMessage(value: Record<string, unknown>): value is Record<string, unknown> & ControlMessage {
  return (
    value.type === "control" &&
    (value.offsetMs === null || isNumber(value.offsetMs)) &&
    (value.nudge === null || isNudgeInfo(value.nudge))
  );
}

/** Parse one WebSocket text frame; returns null for anything malformed or unknown. */
export function parseHelperMessage(raw: string): HelperMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data)) return null;
  if (isStateMessage(data)) return data;
  if (isLyricsMessage(data)) return data;
  if (isControlMessage(data)) return data;
  if (isArtMessage(data)) return data;
  return null;
}
