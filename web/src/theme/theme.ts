// Per-song palette (PRD 7.7): eight color roles that every scene uses instead of fixed colors.
// Built from the song's album cover; without a cover, from its track id (still one per song).

import { hashString } from "../lib/prng";
import { contrast, cuspLightness, fitGamut, hueDistance, type Lch, maxChroma, toHex } from "./color";
import type { CoverColors, Swatch } from "./extract";

export type ThemeSource = "cover" | "seed" | "reference";

export interface SongTheme {
  source: ThemeSource;
  primary: string; // the cover's main color as a big surface (the video's electric blue)
  accent: string; // contrasting pop color: text on primary, surface behind primary text (neon yellow)
  bright: string; // light, saturated highlight: marker / surface behind ink text (the video's neon yellow)
  deep: string; // the darker of primary / accent: outlines, dark text
  ink: string; // near black, tinted with the main hue
  paper: string; // near white, tinted with the main hue
  glowA: string; // vivid mid-light colors for glows and gradients (the video's pink / teal)
  glowB: string;
}

export const THEME_ROLES = ["primary", "accent", "bright", "deep", "ink", "paper", "glowA", "glowB"] as const;
export type ThemeRole = (typeof THEME_ROLES)[number];

/** The reference video's palette (docs/SCENES.md): before the first song and with ?theme=reference. */
export const REFERENCE_THEME: SongTheme = {
  source: "reference",
  primary: "#2b2bff",
  accent: "#e6ff3a",
  bright: "#e6ff3a",
  deep: "#2b2bff",
  ink: "#0a0a0f",
  paper: "#ffffff",
  glowA: "#ff2d7a",
  glowB: "#1cc6dc", // the video's teal, nudged toward cyan: its OKLCH midpoint with the pink is violet, not olive
};

const MIN_CONTRAST = 5; // primary vs accent: they are each other's text color (4.8+ after hex rounding)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const isYellowish = (h: number) => h >= 70 && h <= 125;

/** Yellows and very light covers look right as a light surface with dark text, not darkened. */
const prefersLight = (s: Swatch) => s.l >= 0.8 || (isYellowish(s.h) && s.l >= 0.62);

/**
 * Move two colors apart in lightness until they contrast enough: by turns, so neither has to go
 * all the way to white / black and lose its hue. Each keeps its target chroma where the gamut allows.
 */
function separate(first: Lch, second: Lch, min: number): [Lch, Lch] {
  const dir = second.l >= first.l ? 1 : -1; // direction `second` moves; `first` moves the other way
  let a = first;
  let b = second;
  for (let i = 0; i < 160 && contrast(a, b) < min; i++) {
    const bRoom = dir > 0 ? b.l < 0.985 : b.l > 0.08;
    const aRoom = dir > 0 ? a.l > 0.08 : a.l < 0.985;
    if (bRoom && (i % 2 === 0 || !aRoom)) b = fitGamut({ l: b.l + dir * 0.01, c: second.c, h: second.h });
    else if (aRoom) a = fitGamut({ l: a.l - dir * 0.01, c: first.c, h: first.h });
    else break;
  }
  return [a, b];
}

/** Light highlight in whichever of these hues stays most colorful when light. */
function highlight(hues: readonly number[]): Lch {
  const L = 0.88;
  const hue = hues.reduce((best, h) => (maxChroma(L, h) > maxChroma(L, best) ? h : best));
  return fitGamut({ l: L, c: 0.25, h: hue });
}

/**
 * Glow color: the hue near its most saturated lightness, kept mid-light (white text sits on it).
 * Yellows turn amber: a mid-light yellow is olive, a mid-light amber still glows.
 */
function vivid(h: number, c: number): Lch {
  const hue = isYellowish(h) ? 70 + (h - 70) * 0.25 : h;
  return fitGamut({ l: clamp(cuspLightness(hue), 0.64, 0.72), c: Math.max(c * 1.3, 0.15), h: hue });
}

function build(main: Swatch, second: Swatch | null, source: ThemeSource): SongTheme {
  const light = prefersLight(main);
  const primaryTarget = fitGamut({
    l: light ? clamp(main.l, 0.82, 0.92) : clamp(main.l, 0.36, 0.56),
    c: Math.max(main.c * 1.2, 0.1),
    h: main.h,
  });
  // One-hue cover: a pale version of the hue on a dark primary, a near black on a light one
  // (a dark yellow would be olive).
  const accentTarget = fitGamut({
    l: light ? (second !== null ? 0.3 : 0.24) : 0.93,
    c: second !== null ? Math.max(second.c * 1.2, 0.09) : light ? 0.035 : 0.1,
    h: second?.h ?? main.h,
  });
  const [primary, accent] = separate(primaryTarget, accentTarget, MIN_CONTRAST);
  const glowA = vivid(main.h, main.c);
  const glowB = vivid(second?.h ?? (main.h + 315) % 360, second?.c ?? main.c); // or a warmer neighbour
  return {
    source,
    primary: toHex(primary),
    accent: toHex(accent),
    bright: toHex(highlight([accentTarget.h, primary.h])), // only hues the cover really has
    deep: toHex(primary.l <= accent.l ? primary : accent),
    ink: toHex({ l: 0.17, c: Math.min(0.035, main.c * 0.35), h: main.h }),
    paper: toHex({ l: 0.975, c: Math.min(0.014, main.c * 0.12), h: main.h }),
    glowA: toHex(glowA),
    glowB: toHex(glowB),
  };
}

/** Black-and-white (or nearly) cover: monochrome surfaces (with its slight cast if it has one), pink / teal glows. */
function monochrome(cover: CoverColors): SongTheme {
  const h = cover.tint?.h ?? 0;
  const c = Math.min(cover.tint?.c ?? 0, 0.03);
  const lightCover = cover.lightness >= 0.62;
  const [primary, accent] = separate(
    fitGamut({ l: lightCover ? 0.92 : 0.22, c, h }),
    fitGamut({ l: lightCover ? 0.2 : 0.95, c: c * 0.6, h }),
    MIN_CONTRAST,
  );
  return {
    source: "cover",
    primary: toHex(primary),
    accent: toHex(accent),
    bright: toHex({ l: 0.86, c: c * 1.5, h }), // light gray, with the cover's cast if it has one
    deep: toHex(primary.l <= accent.l ? primary : accent),
    ink: toHex({ l: 0.15, c: c * 0.5, h }),
    paper: toHex({ l: 0.975, c: c * 0.3, h }),
    // Gray glows looked dead (the pink WordPattern turned gray): black-and-white covers keep the
    // reference video's hot pink / teal instead.
    glowA: REFERENCE_THEME.glowA,
    glowB: REFERENCE_THEME.glowB,
  };
}

export function themeFromCover(cover: CoverColors): SongTheme {
  const main = cover.swatches[0];
  if (main === undefined || cover.colorful < 0.03 || main.c < 0.05) return monochrome(cover);
  const second =
    cover.swatches.find((s) => s !== main && hueDistance(s.h, main.h) >= 45 && s.share >= 0.015 && s.c >= 0.05) ??
    null;
  return build(main, second, "cover");
}

/** No cover: two hues picked from the track id, so each song still gets its own colors. */
export function themeFromSeed(trackId: string): SongTheme {
  const hash = hashString(`${trackId}:colors`);
  const h1 = hash % 360;
  const h2 = (h1 + 120 + ((hash >>> 9) % 120)) % 360;
  const main: Swatch = { l: isYellowish(h1) ? 0.85 : 0.5, c: 0.2, h: h1, share: 1 };
  const second: Swatch = { l: 0.85, c: 0.16, h: h2, share: 0.5 };
  return build(main, second, "seed");
}
