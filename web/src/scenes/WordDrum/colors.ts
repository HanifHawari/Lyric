import { ACCENT, alpha, GLOW_A, INK, mix, PRIMARY, withMotif } from "../palette";
import type { ScenePalette } from "../types";

// Main: the song's primary color, darkened toward the top and bottom like a curved reel.
export const DRUM_MAIN_BACKGROUND = `linear-gradient(to bottom, ${alpha(INK, 72)} 0%, transparent 34%, transparent 66%, ${alpha(INK, 72)} 100%), ${withMotif(PRIMARY)}`;
export const DRUM_MAIN: ScenePalette = { bg: withMotif(PRIMARY), fg: ACCENT, muted: ACCENT };

// Sub: a dark room with a spotlight on the block.
export const DRUM_SUB_BACKGROUND = `radial-gradient(ellipse 60% 55% at 50% 52%, ${alpha(GLOW_A, 32)}, transparent 72%), ${mix(PRIMARY, INK, 22)}`;
export const DRUM_SUB: ScenePalette = { bg: mix(PRIMARY, INK, 22), fg: ACCENT, muted: ACCENT };
