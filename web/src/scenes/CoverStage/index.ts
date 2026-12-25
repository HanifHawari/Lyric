import { alpha, GLOW_A, INK, mix, PAPER } from "../palette";
import type { SceneDef, ScenePalette } from "../types";
import { Main } from "./Main";
import { Sub } from "./Sub";

const COVER_STAGE_PALETTE: ScenePalette = {
  bg: `linear-gradient(160deg, ${mix(GLOW_A, INK, 30)}, ${INK} 70%)`,
  fg: PAPER,
  muted: alpha(PAPER, 60),
};

export const coverStage: SceneDef = {
  id: "cover-stage",
  name: "CoverStage",
  Main,
  Sub,
  palette: { main: COVER_STAGE_PALETTE, sub: COVER_STAGE_PALETTE },
};
