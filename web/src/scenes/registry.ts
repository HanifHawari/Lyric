import { coverStage } from "./CoverStage";
import { bookParagraph } from "./BookParagraph";
import { glowDark } from "./GlowDark";
import { karaokeWhite } from "./KaraokeWhite";
import { lyricCard } from "./LyricCard";
import { relay } from "./Relay";
import { ringLyric } from "./RingLyric";
import { codeLyric } from "./CodeLyric";
import { flyType } from "./FlyType";
import { posterStack } from "./PosterStack";
import { warpTunnel } from "./WarpTunnel";
import { wordDrum } from "./WordDrum";
import type { SceneDef } from "./types";
import { wordPattern } from "./WordPattern";

/** Scene order matters: scenePicker stores indices into this list. New scenes go at the end. */
export const SCENES: readonly SceneDef[] = [
  bookParagraph,
  glowDark,
  karaokeWhite,
  wordPattern,
  relay, // 3D, across both screens
  wordDrum, // 3D reel / tipping block
  warpTunnel, // 3D word tunnel / word stack
  lyricCard, // dark lyric card (user's screenshot) + living album cover
  coverStage, // living album cover in 3D + record, in place of a concert video
  ringLyric, // reference video 2: a camera following the sung word through a block of capitals (long: 2 blocks)
  flyType, // reference video 1: a camera flying from word to word through 3D space (long: 2 blocks)
  posterStack, // reference video 3: a poster column of extruded capitals, the camera flying down it (long)
  codeLyric, // reference video 4: lyrics typed as Python in a 3D editor, the camera riding the caret (long)
];

export function sceneIndexById(id: string | null): number {
  if (id === null) return -1;
  return SCENES.findIndex((scene) => scene.id === id);
}
