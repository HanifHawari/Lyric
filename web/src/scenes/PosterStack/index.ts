import type { SceneDef } from "../types";
import { Main } from "./Main";
import { PS_PALETTE } from "./PosterView";
import { Sub } from "./Sub";

export const posterStack: SceneDef = {
  id: "poster-stack",
  name: "PosterStack",
  Main,
  Sub,
  palette: { main: PS_PALETTE, sub: PS_PALETTE },
  long: true, // a reference-video scene like RingLyric / FlyType: stays for two blocks
};
