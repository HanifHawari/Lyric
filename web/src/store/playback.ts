// Song + lyrics state shared by all components. A tiny external store read through
// useSyncExternalStore (no extra dependency). The 1 Hz `state` messages only move the
// clock; React re-renders only when status, track, lyrics or connection actually change.

import { useSyncExternalStore } from "react";
import { clock } from "../lib/clock";
import type { ScreenKind } from "../config";
import type {
  ArtMessage,
  ClientMessage,
  ControlMessage,
  HelperMessage,
  LyricsMessage,
  PlaybackStatus,
  StateMessage,
  TrackInfo,
} from "../lib/protocol";
import { type ConnectionStatus, connectHelper, type HelperConnection } from "../lib/ws";
import { applySceneNudge } from "./ui";

export interface PlaybackView {
  connection: ConnectionStatus;
  disconnectedSince: number | null; // epoch ms, null while connected
  status: PlaybackStatus;
  track: TrackInfo | null;
  lyrics: LyricsMessage | null; // latest lyrics message, may belong to another track: use selectLyrics
  art: ArtMessage | null; // latest album cover message, may belong to another track
}

let view: PlaybackView = {
  connection: "connecting",
  disconnectedSince: null,
  status: "idle",
  track: null,
  lyrics: null,
  art: null,
};

const listeners = new Set<() => void>();

function setView(patch: Partial<PlaybackView>): void {
  const next: PlaybackView = { ...view, ...patch };
  const changed = (Object.keys(next) as (keyof PlaybackView)[]).some((key) => next[key] !== view[key]);
  if (!changed) return;
  view = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Called after every store change (outside React: theme/sync.ts). Returns an unsubscribe. */
export const subscribePlayback = subscribe;

export function getPlayback(): PlaybackView {
  return view;
}

/**
 * Subscribe to part of the store. The selector must return a primitive or an object that
 * already lives in the store (never build a new object/array in it), or React loops.
 */
export function usePlayback<T>(selector: (v: PlaybackView) => T): T {
  return useSyncExternalStore(subscribe, () => selector(view));
}

/** Lyrics for the current track, or null while none have arrived for it. */
export function selectLyrics(v: PlaybackView): LyricsMessage | null {
  return v.lyrics !== null && v.track !== null && v.lyrics.trackId === v.track.id ? v.lyrics : null;
}

function sameTrackInfo(a: TrackInfo | null, b: TrackInfo): boolean {
  return (
    a !== null &&
    a.id === b.id &&
    a.title === b.title &&
    a.artist === b.artist &&
    a.album === b.album &&
    a.durationMs === b.durationMs
  );
}

function onState(message: StateMessage): void {
  const incoming = message.track;
  if (incoming === null || message.status === "idle") {
    clock.reset();
    setView({ status: "idle", track: null });
    return;
  }
  const sameTrack = view.track?.id === incoming.id;
  clock.update(
    { playing: message.status === "playing", positionMs: message.positionMs, sampledAt: message.sampledAt },
    sameTrack,
  );
  // Keep the existing object when nothing changed so subscribers don't re-render.
  setView({ status: message.status, track: sameTrackInfo(view.track, incoming) ? view.track : incoming });
}

let connection: HelperConnection | null = null;
let helloPending = false; // the first control after (re)connecting just syncs: no toast
const offsetListeners = new Set<(offsetMs: number) => void>();

function onControl(message: ControlMessage): void {
  const quiet = helloPending;
  helloPending = false;
  if (message.offsetMs !== null && message.offsetMs !== clock.offsetMs) {
    clock.setOffset(message.offsetMs);
    if (!quiet) for (const listener of offsetListeners) listener(clock.offsetMs);
  }
  if (message.nudge !== null) applySceneNudge(message.nudge.trackId, message.nudge.count);
}

function onMessage(message: HelperMessage): void {
  if (message.type === "state") onState(message);
  else if (message.type === "lyrics") setView({ lyrics: message });
  else if (message.type === "art") setView({ art: message });
  else onControl(message);
}

/** Tell the helper (and through it the other screen) about offset / scene changes made here. */
export function sendToHelper(message: ClientMessage): void {
  connection?.send(message);
}

/** Offset changed on the other screen (already applied to the clock). Returns an unsubscribe. */
export function onRemoteOffset(listener: (offsetMs: number) => void): () => void {
  offsetListeners.add(listener);
  return () => offsetListeners.delete(listener);
}

function onConnection(status: ConnectionStatus): void {
  const disconnectedSince =
    status === "open" ? null : (view.disconnectedSince ?? (status === "closed" ? Date.now() : null));
  setView({ connection: status, disconnectedSince });
}

/**
 * Start syncing with the helper. Returns a stop function (used for hot reload).
 * `inSplit`: this page is one half of the single-monitor split window (the helper then counts
 * that window as open, not a separate main / sub window).
 */
export function startHelperSync(url: string, screen: ScreenKind, inSplit = false): () => void {
  const link = connectHelper(url, {
    onMessage,
    onStatus: onConnection,
    onOpen: (send) => {
      helloPending = send({ type: "hello", screen, offsetMs: clock.offsetMs, ...(inSplit ? { window: "split" as const } : {}) });
    },
  });
  connection = link;
  return () => {
    link.stop();
    if (connection === link) connection = null;
  };
}
