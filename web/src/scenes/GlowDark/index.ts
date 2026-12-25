import { GLOW_BACKGROUND, GLOW_SUB_BACKGROUND } from "../palette";
import type { SceneDef } from "../types";
import { Main } from "./Main";
import { Sub } from "./Sub";

export const glowDark: SceneDef = {
  id: "glow-dark",
  name: "GlowDark",
  Main,
  Sub,
  palette: {
    main: { bg: GLOW_BACKGROUND, fg: "#ffffff", muted: "rgba(255,255,255,0.6)" }, // white text on any song
    sub: { bg: GLOW_SUB_BACKGROUND, fg: "#ffffff", muted: "rgba(255,255,255,0.75)" },
  },
};
