import type { SceneDef } from "../types";
import { DRUM_MAIN, DRUM_SUB } from "./colors";
import { Main } from "./Main";
import { Sub } from "./Sub";

export const wordDrum: SceneDef = {
  id: "word-drum",
  name: "WordDrum",
  Main,
  Sub,
  palette: { main: DRUM_MAIN, sub: DRUM_SUB },
};
