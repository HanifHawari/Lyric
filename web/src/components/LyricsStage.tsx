import { useMemo } from "react";
import type { ScreenKind } from "../config";
import { useActiveWord } from "../hooks/useActiveWord";
import type { LyricsMessage, TrackInfo } from "../lib/protocol";
import { buildTimedLines } from "../lib/timing";
import { planScenes, titleScene } from "../scenes/plan";
import { selectLyrics, usePlayback } from "../store/playback";
import { useSceneNudge } from "../store/ui";
import { BreakScreen } from "./BreakScreen";
import { IdleScreen } from "./IdleScreen";
import { SceneStage } from "./SceneStage";
import { TitleCard } from "./TitleCard";

interface ScreenProps {
  screen: ScreenKind;
}

/** Picks what to show: idle, break screen (loading / intro / breaks), title (not found), or the lyrics scenes (PRD 7.5). */
export function LyricsStage({ screen }: ScreenProps) {
  const track = usePlayback((v) => v.track);
  const status = usePlayback((v) => v.status);
  const lyrics = usePlayback(selectLyrics);

  if (track === null) return <IdleScreen />;
  const paused = status === "paused";
  return (
    // Paused: freeze every CSS animation where it is and dim 20 %.
    <div className={`absolute inset-0 transition-opacity duration-300 ${paused ? "lv-paused" : ""}`}>
      <TrackContent screen={screen} track={track} lyrics={lyrics} paused={paused} />
    </div>
  );
}

interface TrackProps extends ScreenProps {
  track: TrackInfo;
  paused: boolean;
}

function TrackContent({ screen, track, lyrics, paused }: TrackProps & { lyrics: LyricsMessage | null }) {
  const nudge = useSceneNudge(track.id);
  const palette = titleScene(track.id, nudge).palette[screen]; // title follows the first scene's colors

  if (lyrics === null || lyrics.status === "loading") return <BreakScreen screen={screen} track={track} kind="loading" />;
  if (lyrics.status === "instrumental") {
    return <BreakScreen screen={screen} track={track} kind="instrumental" fromMs={0} untilMs={track.durationMs} />;
  }
  if (lyrics.status === "synced") {
    return <SyncedLyrics key={track.id} screen={screen} track={track} lyrics={lyrics} paused={paused} nudge={nudge} />;
  }
  return <TitleCard track={track} mode="ambient" palette={palette} />; // plain or notfound: no word sync
}

function SyncedLyrics({ screen, track, lyrics, paused, nudge }: TrackProps & { lyrics: LyricsMessage; nudge: number }) {
  const lines = useMemo(() => buildTimedLines(lyrics.lines, track.durationMs), [lyrics, track.durationMs]);
  const plan = useMemo(() => planScenes(lines, track.id), [lines, track.id]);
  const cursor = useActiveWord(lines, track.durationMs);

  if (lines.length === 0) {
    const palette = titleScene(track.id, nudge).palette[screen];
    return <TitleCard track={track} mode="ambient" palette={palette} />;
  }
  // No lyric sung (intro, a long instrumental break, the outro): cover + title instead of dots.
  if (cursor.phase === "intro") {
    return <BreakScreen key="intro" screen={screen} track={track} kind="intro" fromMs={0} untilMs={lines[0]?.start ?? null} />;
  }
  if (cursor.phase === "gap") {
    const last = lines[cursor.lineIndex];
    const next = lines[cursor.lineIndex + 1];
    if (last === undefined) return null; // cannot happen: a gap always follows a sung line
    return (
      <BreakScreen
        key={`gap-${cursor.lineIndex}`}
        screen={screen}
        track={track}
        kind={next === undefined ? "outro" : "interlude"}
        fromMs={last.end}
        untilMs={next?.start ?? Math.max(track.durationMs, last.end)}
      />
    );
  }
  return <SceneStage screen={screen} lines={lines} plan={plan} cursor={cursor} nudge={nudge} paused={paused} />;
}
