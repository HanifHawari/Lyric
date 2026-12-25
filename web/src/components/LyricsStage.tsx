import { useMemo } from "react";
import type { ScreenKind } from "../config";
import { useActiveWord } from "../hooks/useActiveWord";
import type { LyricsMessage, TrackInfo } from "../lib/protocol";
import { buildTimedLines } from "../lib/timing";
import { planScenes, titleScene } from "../scenes/plan";
import { selectLyrics, usePlayback } from "../store/playback";
import { useSceneNudge } from "../store/ui";
import { DotsScreen } from "./DotsScreen";
import { IdleScreen } from "./IdleScreen";
import { SceneStage } from "./SceneStage";
import { TitleCard } from "./TitleCard";

interface ScreenProps {
  screen: ScreenKind;
}

/** Picks what to show: idle, title (loading / not found), dots, or the lyrics scenes (PRD 7.5). */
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

  if (lyrics === null || lyrics.status === "loading") return <TitleCard track={track} mode="loading" palette={palette} />;
  if (lyrics.status === "instrumental") return <DotsScreen palette={palette} />;
  if (lyrics.status === "synced") {
    return <SyncedLyrics key={track.id} screen={screen} track={track} lyrics={lyrics} paused={paused} nudge={nudge} />;
  }
  return <TitleCard track={track} mode="ambient" palette={palette} />; // plain or notfound: no word sync
}

function SyncedLyrics({ screen, track, lyrics, paused, nudge }: TrackProps & { lyrics: LyricsMessage; nudge: number }) {
  const lines = useMemo(() => buildTimedLines(lyrics.lines, track.durationMs), [lyrics, track.durationMs]);
  const plan = useMemo(() => planScenes(lines, track.id), [lines, track.id]);
  const cursor = useActiveWord(lines, track.durationMs);

  if (lines.length === 0 || cursor.phase === "intro") {
    const palette = titleScene(track.id, nudge).palette[screen];
    return <TitleCard track={track} mode={lines.length === 0 ? "ambient" : "loading"} palette={palette} />;
  }
  return <SceneStage screen={screen} lines={lines} plan={plan} cursor={cursor} nudge={nudge} paused={paused} />;
}
