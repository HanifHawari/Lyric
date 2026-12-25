import type { SceneDef } from "../types";
import { Main } from "./Main";
import { Sub } from "./Sub";
import { MAIN_VARIANTS, SUB_VARIANTS } from "./variant";

const main = MAIN_VARIANTS[0]!; // non-empty constant array
const sub = SUB_VARIANTS[0]!;

export const wordPattern: SceneDef = {
  id: "word-pattern",
  name: "WordPattern",
  Main,
  Sub,
  palette: {
    main: { bg: main.bg, fg: main.fg, muted: main.fg },
    sub: { bg: sub.bg, fg: sub.fg, muted: sub.fg },
  },
};
