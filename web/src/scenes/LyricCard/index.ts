import type { SceneDef } from "../types";
import { CARD_PALETTE } from "./look";
import { Main } from "./Main";
import { Sub } from "./Sub";

export const lyricCard: SceneDef = {
  id: "lyric-card",
  name: "LyricCard",
  Main,
  Sub,
  palette: { main: CARD_PALETTE, sub: CARD_PALETTE },
};
