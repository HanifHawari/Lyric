import { DEEP_TEXT, INK, PAGE_TEXT, PAPER, SOFT_BACKGROUND } from "../palette";
import type { SceneDef } from "../types";
import { Main } from "./Main";
import { Sub } from "./Sub";

export const bookParagraph: SceneDef = {
  id: "book-paragraph",
  name: "BookParagraph",
  Main,
  Sub,
  palette: {
    main: { bg: PAPER, fg: INK, muted: PAGE_TEXT },
    sub: { bg: SOFT_BACKGROUND, fg: INK, muted: DEEP_TEXT },
  },
};
