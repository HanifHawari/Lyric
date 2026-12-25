import type { SceneDef } from "../types";
import { CODE_PALETTE } from "./CodeView";
import { Main } from "./Main";
import { Sub } from "./Sub";

export const codeLyric: SceneDef = {
  id: "code-lyric",
  name: "CodeLyric",
  Main,
  Sub,
  palette: { main: CODE_PALETTE, sub: CODE_PALETTE },
  long: true, // a reference-video scene like RingLyric / FlyType: stays for two blocks
};
