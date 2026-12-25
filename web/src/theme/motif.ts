// Background motifs (PRD 7.7): a faint pattern over the solid scene backgrounds, one per song.
// The lyrics' pace picks the mood: calm songs get soft shapes, fast ones sharp, busy ones.
// Every motif is drawn in `currentColor` at low opacity, so it always matches the text color of
// the surface it sits on. Static CSS gradients sized in vmin: nothing animates, nothing reflows.

import { hashString } from "../lib/prng";
import type { LyricLine } from "../lib/protocol";

export type Energy = "calm" | "steady" | "lively";

const tone = (percent: number) => `color-mix(in srgb, currentColor ${percent}%, transparent)`;

const zigzag = (p: number) =>
  [
    `linear-gradient(135deg, ${tone(p)} 25%, transparent 25%) -2vmin 0 / 4vmin 4vmin`,
    `linear-gradient(225deg, ${tone(p)} 25%, transparent 25%) -2vmin 0 / 4vmin 4vmin`,
    `linear-gradient(315deg, ${tone(p)} 25%, transparent 25%) 0 0 / 4vmin 4vmin`,
    `linear-gradient(45deg, ${tone(p)} 25%, transparent 25%) 0 0 / 4vmin 4vmin`,
  ].join(", ");

/** Each value is a list of CSS background layers (no color layer: the scene adds its own). */
export const MOTIFS = {
  halo: {
    energy: "calm",
    css: `radial-gradient(ellipse 55% 65% at 18% 22%, ${tone(16)}, transparent 70%), radial-gradient(ellipse 45% 55% at 86% 82%, ${tone(11)}, transparent 70%)`,
  },
  rings: {
    energy: "calm",
    css: `repeating-radial-gradient(circle at 14% 86%, ${tone(13)} 0 0.22vmin, transparent 0.22vmin 4.4vmin)`,
  },
  aurora: {
    energy: "calm",
    css: `linear-gradient(115deg, transparent 18%, ${tone(12)} 36%, transparent 54%), linear-gradient(115deg, transparent 52%, ${tone(8)} 68%, transparent 84%)`,
  },
  bubbles: {
    energy: "calm",
    css: `radial-gradient(circle, ${tone(11)} 0.8vmin, transparent 0.85vmin) 0 0 / 9vmin 9vmin, radial-gradient(circle, ${tone(8)} 0.45vmin, transparent 0.5vmin) 4.5vmin 4.5vmin / 9vmin 9vmin`,
  },
  dots: {
    energy: "steady",
    css: `radial-gradient(circle, ${tone(17)} 0.26vmin, transparent 0.32vmin) 0 0 / 3vmin 3vmin`,
  },
  grid: {
    energy: "steady",
    css: `linear-gradient(${tone(12)} 0.14vmin, transparent 0.14vmin) 0 0 / 6vmin 6vmin, linear-gradient(90deg, ${tone(12)} 0.14vmin, transparent 0.14vmin) 0 0 / 6vmin 6vmin`,
  },
  waves: {
    energy: "steady",
    css: `radial-gradient(circle at 50% 0, transparent 2.1vmin, ${tone(14)} 2.2vmin 2.55vmin, transparent 2.65vmin) 0 0 / 6vmin 3vmin`,
  },
  crosshatch: {
    energy: "steady",
    css: `repeating-linear-gradient(45deg, ${tone(9)} 0 0.16vmin, transparent 0.16vmin 3.2vmin), repeating-linear-gradient(-45deg, ${tone(9)} 0 0.16vmin, transparent 0.16vmin 3.2vmin)`,
  },
  scanlines: {
    energy: "steady",
    css: `repeating-linear-gradient(0deg, ${tone(10)} 0 0.2vmin, transparent 0.2vmin 1.3vmin)`,
  },
  stripes: {
    energy: "lively",
    css: `repeating-linear-gradient(-45deg, ${tone(9)} 0 2vmin, transparent 2vmin 5.5vmin)`,
  },
  zigzag: { energy: "lively", css: zigzag(9) },
  sunburst: {
    energy: "lively",
    css: `repeating-conic-gradient(from 0deg at 50% 50%, ${tone(9)} 0deg 6deg, transparent 6deg 18deg)`,
  },
  confetti: {
    energy: "lively",
    css: [
      `radial-gradient(circle, ${tone(18)} 0.5vmin, transparent 0.56vmin) 0 0 / 11vmin 13vmin`,
      `radial-gradient(circle, ${tone(13)} 0.34vmin, transparent 0.4vmin) 5vmin 7vmin / 13vmin 11vmin`,
      `radial-gradient(0.9vmin 0.32vmin, ${tone(15)} 96%, transparent 100%) 8vmin 2vmin / 17vmin 15vmin`,
    ].join(", "),
  },
  checker: {
    energy: "lively",
    css: `conic-gradient(${tone(7)} 25%, transparent 0 50%, ${tone(7)} 0 75%, transparent 0) 0 0 / 10vmin 10vmin`,
  },
} as const satisfies Record<string, { energy: Energy; css: string }>;

export type MotifName = keyof typeof MOTIFS | "none";
export const MOTIF_NAMES = Object.keys(MOTIFS) as (keyof typeof MOTIFS)[];

export function isMotifName(value: string): value is MotifName {
  return value === "none" || value in MOTIFS;
}

export function motifCss(name: MotifName): string {
  return name === "none" ? "none" : MOTIFS[name].css;
}

const WORD_TAG = /<\d+:\d+(?:\.\d+)?>/g;

/**
 * How fast the words come: median words per second over the synced lines (a line lasts until
 * the next one starts). A rough stand-in for tempo: ballads ~1.5, pop ~2.5, rap 3+.
 */
export function lyricPace(lines: readonly LyricLine[]): number | null {
  const rates: number[] = [];
  for (let i = 0; i + 1 < lines.length; i++) {
    const text = lines[i]!.text.replace(WORD_TAG, " ").trim();
    if (text === "") continue;
    const duration = lines[i + 1]!.t - lines[i]!.t;
    if (duration < 800 || duration > 12000) continue; // breaths and long instrumental gaps skew it
    rates.push(text.split(/\s+/).length / (duration / 1000));
  }
  if (rates.length < 4) return null;
  rates.sort((a, b) => a - b);
  const mid = rates.length >> 1;
  return rates.length % 2 === 1 ? rates[mid]! : (rates[mid - 1]! + rates[mid]!) / 2;
}

export function energyFor(pace: number | null): Energy | null {
  if (pace === null) return null;
  return pace < 2 ? "calm" : pace < 3 ? "steady" : "lively";
}

/** One motif per song: from its energy group (or any, without synced lyrics), by track id. */
export function pickMotif(trackId: string, energy: Energy | null): MotifName {
  const options = MOTIF_NAMES.filter((name) => energy === null || MOTIFS[name].energy === energy);
  return options[hashString(`${trackId}:motif`) % options.length] ?? "none";
}
