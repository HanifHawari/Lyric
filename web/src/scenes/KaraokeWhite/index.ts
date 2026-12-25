import { alpha, BRIGHT, INK, PAPER, withMotif } from "../palette";
import type { SceneDef } from "../types";
import { Main } from "./Main";
import { Sub } from "./Sub";

export const karaokeWhite: SceneDef = {
  id: "karaoke-white",
  name: "KaraokeWhite",
  Main,
  Sub,
  palette: {
    main: { bg: withMotif(PAPER), fg: INK, muted: alpha(INK, 55) },
    sub: { bg: withMotif(BRIGHT), fg: INK, muted: alpha(INK, 60) },
  },
};
