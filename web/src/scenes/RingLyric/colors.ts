import { alpha, between, GLOW_A, GLOW_B, INK, mix, PAPER } from "../palette";
import type { ScenePalette } from "../types";

// The scene's light color: one of the song's glows per block (the reference video changes color
// between sections). Set on the root as --lv-ring and switched instantly under a white flash
// (a fading color would repaint the chrome word on every frame).
export const RING = "var(--lv-ring)";
const CHOICES = [GLOW_A, GLOW_B, between(GLOW_A, GLOW_B)];
export const ringColor = (seed: number): string => CHOICES[seed % CHOICES.length] ?? GLOW_A;

export const RING_PALETTE: ScenePalette = { bg: mix(GLOW_A, INK, 10), fg: PAPER, muted: alpha(PAPER, 60) };

/** Words waiting or already sung: dark, see-through, tinted by the light. */
export const DIM = alpha(mix(RING, PAPER, 30), 30);
export const DIM_SUNG = alpha(mix(RING, PAPER, 42), 42);
/** The sung word: polished chrome, white on top, the light color below the horizon line. */
export const CHROME = `linear-gradient(180deg, ${PAPER} 0%, ${PAPER} 40%, ${mix(RING, PAPER, 42)} 51%, ${RING} 70%, ${mix(RING, INK, 45)} 100%)`;
export const EXTRUDE = mix(RING, INK, 38);
export const FLASH = mix(PAPER, RING, 82);
