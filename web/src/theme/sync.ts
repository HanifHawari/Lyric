// Per-song colors and motif (PRD 7.7), kept outside React.
//
// Colors: the helper sends an `art` message with the song's album cover; its colors become the
// theme (theme.ts). No cover (or ?theme=seed): colors from the track id. Until the cover of a new
// song arrives the previous colors stay, then they morph (theme.css transitions).
// Motif: from the pace of the synced lyrics (motif.ts).
//
// Everything is written as CSS custom properties on <html>; scenes only reference var(--lv-*)
// (scenes/palette.ts), so a theme change re-renders nothing. Both screens get the same messages
// and run the same code on the same cover, so they end up identical.

import { useSyncExternalStore } from "react";
import { config } from "../config";
import type { ArtMessage, LyricsMessage } from "../lib/protocol";
import { postSplitGlow } from "../lib/splitBridge";
import { getPlayback, selectLyrics, subscribePlayback } from "../store/playback";
import { readCover } from "./extract";
import { type Energy, energyFor, isMotifName, lyricPace, type MotifName, motifCss, pickMotif } from "./motif";
import { REFERENCE_THEME, type SongTheme, THEME_ROLES, type ThemeRole, themeFromCover, themeFromSeed } from "./theme";
import "./theme.css";

export interface ThemeState {
  trackId: string | null;
  theme: SongTheme;
  motif: MotifName;
  pace: number | null; // words per second, null without synced lyrics
  energy: Energy | null;
}

const CSS_VARS: Record<ThemeRole, string> = {
  primary: "--lv-primary",
  accent: "--lv-accent",
  bright: "--lv-bright",
  deep: "--lv-deep",
  ink: "--lv-ink",
  paper: "--lv-paper",
  glowA: "--lv-glow-a",
  glowB: "--lv-glow-b",
};
const COVER_WAIT_MS = 6000; // the helper retries a stale cover for ~8 s, then says url: null
const REMEMBERED = 64;

const forcedMotif: MotifName | null = config.motif !== null && isMotifName(config.motif) ? config.motif : null;

let state: ThemeState = { trackId: null, theme: REFERENCE_THEME, motif: forcedMotif ?? "none", pace: null, energy: null };
const listeners = new Set<() => void>();
const themes = new Map<string, SongTheme>(); // per track, from its cover or its id
let seenTrack: string | null = null;
let seenArt: ArtMessage | null = null;
let seenLyrics: LyricsMessage | null = null;
let waitTimer: number | undefined;

function writeCss(next: ThemeState): void {
  const style = document.documentElement.style;
  for (const role of THEME_ROLES) style.setProperty(CSS_VARS[role], next.theme[role]);
  style.setProperty("--lv-motif", motifCss(next.motif));
  if (config.inSplit && config.screen === "main") postSplitGlow(next.theme.glowA, next.theme.glowB); // split backdrop
}

function setState(patch: Partial<ThemeState>): void {
  const next = { ...state, ...patch };
  if ((Object.keys(next) as (keyof ThemeState)[]).every((key) => next[key] === state[key])) return;
  state = next;
  writeCss(state);
  for (const listener of listeners) listener();
}

function remember(trackId: string, theme: SongTheme): void {
  themes.delete(trackId);
  themes.set(trackId, theme);
  if (themes.size > REMEMBERED) themes.delete(themes.keys().next().value as string); // oldest first
}

function showIfCurrent(trackId: string, theme: SongTheme): void {
  if (trackId !== seenTrack) return;
  window.clearTimeout(waitTimer);
  setState({ theme });
}

/** Colors from the track id, unless this song already has its cover colors. */
function useSeed(trackId: string): void {
  if (themes.get(trackId)?.source === "cover") return;
  const theme = themeFromSeed(trackId);
  remember(trackId, theme);
  showIfCurrent(trackId, theme);
}

async function useCover(art: ArtMessage & { url: string }): Promise<void> {
  try {
    const response = await fetch(new URL(art.url, config.helperUrl));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const theme = themeFromCover(await readCover(await response.blob()));
    remember(art.trackId, theme);
    showIfCurrent(art.trackId, theme);
  } catch (error) {
    console.warn("album cover unusable, using fallback colors", error);
    useSeed(art.trackId);
  }
}

function onTrack(trackId: string | null): void {
  window.clearTimeout(waitTimer);
  if (trackId === null) return; // idle screen is black anyway: keep the last colors
  if (config.theme === "reference") {
    setState({ trackId, theme: REFERENCE_THEME });
    return;
  }
  const known = themes.get(trackId);
  setState({ trackId, ...(known !== undefined ? { theme: known } : {}) });
  if (known?.source === "cover") return;
  if (config.theme === "seed") useSeed(trackId);
  else waitTimer = window.setTimeout(() => useSeed(trackId), COVER_WAIT_MS); // cover may never come
}

function onArt(art: ArtMessage): void {
  if (config.theme !== "auto") return;
  if (art.url === null) useSeed(art.trackId);
  else void useCover({ ...art, url: art.url });
}

function onLyrics(trackId: string, lyrics: LyricsMessage | null): void {
  if (forcedMotif !== null) return;
  if (lyrics === null || lyrics.status === "loading") {
    setState({ motif: "none", pace: null, energy: null }); // appears once the lyrics are known
    return;
  }
  const pace = lyrics.status === "synced" ? lyricPace(lyrics.lines) : null;
  const energy = energyFor(pace);
  setState({ motif: pickMotif(trackId, energy), pace, energy });
}

function onPlayback(): void {
  const view = getPlayback();
  const trackId = view.track?.id ?? null;
  const trackChanged = trackId !== seenTrack;
  if (trackChanged) {
    seenTrack = trackId;
    onTrack(trackId);
  }
  if (trackId === null) return;
  const art = view.art !== null && view.art.trackId === trackId ? view.art : null;
  if (art !== seenArt) {
    seenArt = art;
    if (art !== null) onArt(art);
  }
  const lyrics = selectLyrics(view);
  if (lyrics !== seenLyrics || trackChanged) {
    seenLyrics = lyrics;
    onLyrics(trackId, lyrics);
  }
}

/** Start following the playing song. Returns a stop function (hot reload). */
export function startThemeSync(): () => void {
  writeCss(state);
  onPlayback();
  const unsubscribe = subscribePlayback(onPlayback);
  return () => {
    unsubscribe();
    window.clearTimeout(waitTimer);
  };
}

export function getThemeState(): ThemeState {
  return state;
}

function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For the debug overlay. */
export function useThemeState(): ThemeState {
  return useSyncExternalStore(subscribeTheme, getThemeState);
}
