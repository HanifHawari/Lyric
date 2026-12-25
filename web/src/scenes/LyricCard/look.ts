// Shared look of the LyricCard scene (main card + laptop view).

import { AMBER, CARD_BLACK, mix } from "../palette";
import type { ScenePalette } from "../types";

export const CARD_TEXT = "#f1f1f2";
/** Words of the current line not sung yet: white with an amber tint. */
export const AHEAD_TEXT = mix(AMBER, CARD_TEXT, 30);

export const CARD_PALETTE: ScenePalette = { bg: CARD_BLACK, fg: CARD_TEXT, muted: AMBER };
