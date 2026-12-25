import type { TimedLine } from "../../lib/timing";
import { ACCENT, alpha, DEEP, GREEN_BLACK, HOT_PINK, INK, mix, NEAR_BLACK, PAPER, PINK_DEEP, PINK_SOFT, PRIMARY } from "../palette";

export interface PatternColors {
  bg: string;
  fg: string;
  glow?: string;
}

// Main and sub variants line up by index so both screens change color together. The first ones
// follow the song (scenes/palette.ts); the pink ones are the reference video's signature looks
// and stay pink for every song (a black-and-white cover had turned them gray).
export const MAIN_VARIANTS: readonly PatternColors[] = [
  { bg: PAPER, fg: mix(DEEP, INK, 80) }, // white + song's deep color
  { bg: PINK_SOFT, fg: PINK_DEEP }, // pink + deep pink
  { bg: GREEN_BLACK, fg: HOT_PINK }, // black-green + hot pink
];

export const SUB_VARIANTS: readonly PatternColors[] = [
  { bg: ACCENT, fg: PRIMARY }, // song colors (the video's blue on yellow)
  { bg: PRIMARY, fg: ACCENT }, // and swapped
  { bg: NEAR_BLACK, fg: HOT_PINK, glow: `0 0 0.12em ${alpha(HOT_PINK, 90)}, 0 0 0.45em ${alpha(HOT_PINK, 55)}` }, // pink glow on black
];

/** Colors alternate on every word (running word count within the scene's lines), deterministically. */
export function variantIndex(blockSeed: number, lines: readonly TimedLine[], lineIndex: number, wordIndex: number): number {
  let wordsBefore = 0;
  for (let i = 0; i < lineIndex; i++) wordsBefore += lines[i]?.words.length ?? 0;
  return (blockSeed + wordsBefore + Math.max(0, wordIndex)) % MAIN_VARIANTS.length;
}
