import type { SceneDef } from "../types";
import { RING_PALETTE } from "./colors";
import { Main } from "./Main";
import { Sub } from "./Sub";

export const ringLyric: SceneDef = {
  id: "ring-lyric",
  name: "RingLyric",
  Main,
  Sub,
  palette: { main: RING_PALETTE, sub: RING_PALETTE },
  long: true, // user's favorite: stays for two blocks
};
