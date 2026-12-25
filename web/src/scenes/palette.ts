// Scene colors are song colors: each constant is a CSS custom property that theme/sync.ts sets
// for the playing song (from its album cover), so every song looks different while each scene
// keeps its layout. Reference values: theme/theme.ts REFERENCE_THEME. The only fixed colors are
// the SIGNATURE ones below, kept on purpose for the reference video's pink looks.

const role = (name: string) => `var(--lv-${name})`;

export const PRIMARY = role("primary"); // main surface (the video's electric blue)
export const ACCENT = role("accent"); // contrasting pop color (the video's neon yellow)
export const BRIGHT = role("bright"); // the lighter of the two: markers behind dark text
export const DEEP = role("deep"); // the darker of the two
export const INK = role("ink"); // near black
export const PAPER = role("paper"); // near white
export const GLOW_A = role("glow-a"); // vivid mid-light colors (the video's pink / teal)
export const GLOW_B = role("glow-b");

// Signature colors: fixed, the same for every song (user asked to keep the pink WordPattern).
export const HOT_PINK = "#ff2d7a";
export const PINK_SOFT = "#ff9ec4";
export const PINK_DEEP = "#b3124f";
export const GREEN_BLACK = "#06140e";
export const NEAR_BLACK = "#0a0a0f";
// LyricCard: the dark lyric card with the amber current line the user showed in a screenshot.
export const AMBER = "#f4a63a";
export const CARD_BLACK = "#0d0d0e";
export const CARD_SURFACE = "#151516";

/** `color` at `percent` opacity. */
export const alpha = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;

/** `percent` of `a`, the rest `b`, mixed perceptually. */
export const mix = (a: string, b: string, percent: number) => `color-mix(in oklab, ${a} ${percent}%, ${b})`;

/** Halfway between two hues around the color wheel (blue + amber -> magenta, not gray). */
export const between = (a: string, b: string) => `color-mix(in oklch, ${a}, ${b})`;

/** A solid background with the song's motif on top (motif drawn in the element's text color). */
export const withMotif = (background: string) => `var(--lv-motif), ${background}`;

// Composite backgrounds shared between a scene and its palette entry.
export const GLOW_BACKGROUND = [
  `radial-gradient(ellipse 60% 70% at 0% 0%, ${alpha(GLOW_A, 55)}, transparent 70%)`,
  `radial-gradient(ellipse 60% 70% at 100% 100%, ${alpha(GLOW_B, 45)}, transparent 70%)`,
  INK,
].join(", ");
// Darkened a little so the white text stays readable whatever the song's colors are.
export const GLOW_SUB_BACKGROUND = `linear-gradient(160deg, ${mix(GLOW_A, INK, 82)} 0%, ${mix(between(GLOW_A, GLOW_B), INK, 78)} 48%, ${mix(GLOW_B, INK, 64)} 100%)`;
// Soft wash of the second color (the video's lavender).
export const SOFT_BACKGROUND = `linear-gradient(180deg, ${mix(GLOW_B, PAPER, 18)} 0%, ${mix(GLOW_B, PAPER, 46)} 100%)`;
// Text on PAPER / SOFT_BACKGROUND.
export const PAGE_TEXT = mix(INK, PAPER, 78);
export const DEEP_TEXT = mix(DEEP, INK, 55);
// CodeLyric's editor theme (signature, fixed like VS Code's: the reference's saturated Dark+).
export const SYN_BG = "#0a0b0f";
export const SYN_KW = "#ff4fa3"; // def, if, return, print
export const SYN_FN = "#4cb4ff"; // function names
export const SYN_ID = "#2fd6c3"; // names
export const SYN_METHOD = "#ff5c7c"; // methods
export const SYN_STR = "#ffb43a"; // strings
export const SYN_PUNC = "#f2d64b"; // brackets, dots, commas
export const SYN_PLAIN = "#d4dbe8";
export const SYN_DIM = "#5b6272"; // line numbers, breadcrumbs
