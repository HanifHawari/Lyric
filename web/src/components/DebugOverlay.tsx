import { useEffect, useMemo, useRef } from "react";
import type { ScreenKind } from "../config";
import { clock } from "../lib/clock";
import { buildTimedLines, findCursor, type LyricCursor, type TimedLine } from "../lib/timing";
import { flowArrow, flowFor, transitionFor } from "../scenes/motion";
import { blockForLine, planScenes, resolveScene, type ScenePlan, titleScene } from "../scenes/plan";
import { selectLyrics, usePlayback } from "../store/playback";
import { getSceneNudge } from "../store/ui";
import { type ThemeState, useThemeState } from "../theme/sync";

function formatTime(ms: number): string {
  const sign = ms < 0 ? "-" : "";
  const abs = Math.abs(Math.round(ms));
  const minutes = Math.floor(abs / 60000);
  const seconds = Math.floor((abs % 60000) / 1000);
  const millis = abs % 1000;
  return `${sign}${minutes}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
}

const signed = (ms: number) => `${ms > 0 ? "+" : ""}${ms}`;
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function describeCursor(lines: readonly TimedLine[] | null, cursor: LyricCursor | null): [string, string] {
  if (lines === null || cursor === null) return ["—", "—"];
  const line = lines[cursor.lineIndex];
  if (cursor.phase === "intro" || line === undefined) {
    const first = lines[0];
    return [`intro  (first line at ${first ? formatTime(first.start) : "—"})`, "—"];
  }
  const lineText = `${cursor.lineIndex + 1}/${lines.length}  ${clip(line.text, 44)}`;
  if (cursor.phase === "gap") return [`${lineText}`, "— (long pause: dots)"];
  const word = line.words[cursor.wordIndex];
  if (word === undefined) return [lineText, "—"];
  const wordText = `${cursor.wordIndex + 1}/${line.words.length}  "${clip(word.text, 24)}"  ${formatTime(word.start)} → ${formatTime(word.end)}`;
  return [lineText, wordText];
}

function describeScene(trackId: string | null, plan: ScenePlan | null, cursor: LyricCursor | null): string {
  if (trackId === null) return "—";
  const nudge = getSceneNudge(trackId);
  const nudged = nudge > 0 ? `  (N +${nudge})` : "";
  const block = plan !== null && cursor !== null ? blockForLine(plan, cursor.lineIndex) : undefined;
  if (plan === null || block === undefined) return `title card in ${titleScene(trackId, nudge).name} colors${nudged}`;
  const scene = resolveScene(block.sceneIndex, nudge);
  const motion = `${transitionFor(block.seed)}, ${flowArrow(flowFor(block.seed))}`;
  return `${scene.name}  block ${block.index + 1}/${plan.blocks.length}  lines ${block.firstLine + 1}-${block.lastLine + 1}  ${motion}${nudged}`;
}

function describeTheme({ theme, motif, pace, energy }: ThemeState): string {
  const mood = pace === null ? "no synced lyrics" : `${energy ?? "?"}, ${pace.toFixed(1)} words/s`;
  return `${theme.source}  ${theme.primary} / ${theme.accent}   motif ${motif} (${mood})`;
}

/** `?debug=1` / key D. Live values are written straight to the DOM each frame (no React state per frame). */
export function DebugOverlay({ screen }: { screen: ScreenKind }) {
  const track = usePlayback((v) => v.track);
  const status = usePlayback((v) => v.status);
  const connection = usePlayback((v) => v.connection);
  const lyrics = usePlayback(selectLyrics);
  const themeState = useThemeState();
  const liveRef = useRef<HTMLPreElement>(null);
  const durationMs = track?.durationMs ?? 0;

  const timedLines = useMemo(
    () => (lyrics !== null && lyrics.status === "synced" ? buildTimedLines(lyrics.lines, durationMs) : null),
    [lyrics, durationMs],
  );
  const trackId = track?.id ?? null;
  const plan = useMemo(
    () => (timedLines !== null && trackId !== null ? planScenes(timedLines, trackId) : null),
    [timedLines, trackId],
  );

  useEffect(
    () =>
      clock.subscribe((nowMs) => {
        const el = liveRef.current;
        if (!el) return;
        const position = clock.position();
        const sampledAt = clock.sampledAt;
        const age = sampledAt === null ? "—" : `${((Date.now() - sampledAt) / 1000).toFixed(1)}s ago`;
        const cursor = timedLines === null ? null : findCursor(timedLines, nowMs, durationMs);
        const [lineText, wordText] = describeCursor(timedLines, cursor);
        el.textContent = [
          `pos     ${formatTime(position)}  (${Math.round(position)} ms)`,
          `offset  ${signed(clock.offsetMs)} ms  ->  now ${Math.round(nowMs)} ms`,
          `sample  ${age}`,
          `line    ${lineText}`,
          `word    ${wordText}`,
          `scene   ${describeScene(trackId, plan, cursor)}`,
        ].join("\n");
      }),
    [timedLines, durationMs, plan, trackId],
  );

  const lyricsLabel = lyrics === null ? "—" : `${lyrics.status} (${lyrics.lines.filter((l) => l.text).length} lines)`;

  return (
    <div
      className="pointer-events-none fixed z-50 max-w-[90vw] rounded-lg bg-black/75 font-mono text-white/90 ring-1 ring-white/15"
      style={{ left: "1.5vmin", top: "1.5vmin", padding: "1.2vmin 1.5vmin", fontSize: "clamp(11px, 1.3vmin, 15px)" }}
    >
      <pre className="whitespace-pre-wrap">
        {[
          `screen  ${screen}   ws ${connection}   status ${status}`,
          track ? `track   ${track.artist} - ${track.title}` : "track   —",
          ...(track ? [`        ${track.id}  ${formatTime(track.durationMs)}`] : []),
          `lyrics  ${lyricsLabel}`,
          `colors  ${describeTheme(themeState)}`,
        ].join("\n")}
      </pre>
      <pre ref={liveRef} className="whitespace-pre-wrap text-[#E6FF3A]" />
      <div className="mt-1 text-white/40">F fullscreen · [ ] offset ±50 ms · 0 reset · N next scene · D debug</div>
    </div>
  );
}
