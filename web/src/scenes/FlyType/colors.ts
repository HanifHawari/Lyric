import { alpha, between, GLOW_A, GLOW_B, INK, mix, PAPER } from "../palette";
import type { ScenePalette } from "../types";

// The glow of the words: one of the song's glows per section (two lines), set on the root as
// --lv-fly and switched instantly under the section's white flash (no fade: a fading color
// would repaint every glowing word on each frame).
export const FLY = "var(--lv-fly)";
const CHOICES = [GLOW_A, GLOW_B, between(GLOW_A, GLOW_B)];
export const flyColor = (section: number): string => CHOICES[((section % 3) + 3) % 3] ?? GLOW_A;

export const FLY_PALETTE: ScenePalette = { bg: mix(GLOW_B, INK, 10), fg: PAPER, muted: alpha(PAPER, 60) };
export const WORD_GLOW = `0 0 0.05em ${PAPER}, 0 0 0.22em ${FLY}, 0 0 0.55em ${alpha(FLY, 65)}`;
export const FLASH = mix(PAPER, FLY, 85);
