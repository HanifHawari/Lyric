import type { FC } from "react";
import type { TimedLine, TimedWord } from "../lib/timing";
import type { Flow } from "./motion";

export interface SceneProps {
  lines: TimedLine[]; // lines of the active block (+ 1 context line before/after)
  lineIndex: number; // index of the active line within `lines` (-1 during a pause)
  wordIndex: number; // index of the active word within the active line (-1 before it starts)
  word: TimedWord | null; // active word
  prevWords: TimedWord[]; // up to 3 previous words, most recent first (trail / context)
  blockSeed: number; // deterministic per block (color / direction variants)
  runSeed: number; // seed of the run's first block: the same through both blocks of a long scene
  getNow: () => number; // song position in ms (never call it in the render body every frame)
  paused: boolean;
  // Extensions to the skill contract:
  blockStart: number; // first index of the active block within `lines` (the rest is context)
  blockEnd: number; // last index (inclusive)
  flow: Flow; // cross-screen direction for this block: +1 monitor -> laptop, -1 laptop -> monitor
  songLines: readonly TimedLine[]; // every line of the song (scrolling lyric lists)
  songOffset: number; // index of lines[0] within songLines
  stanzaOf: readonly number[]; // block index of each song line: a new block starts a new stanza
}

/** Colors a scene uses for its title card and pause dots. `bg` is any CSS background. */
export interface ScenePalette {
  bg: string;
  fg: string;
  muted: string;
}

export interface SceneDef {
  id: string; // 'glow-dark'
  name: string; // shown in the debug overlay
  Main: FC<SceneProps>;
  Sub: FC<SceneProps>;
  palette: { main: ScenePalette; sub: ScenePalette };
  long?: boolean; // shown twice as long: keeps the next block too (user's favorites)
}
