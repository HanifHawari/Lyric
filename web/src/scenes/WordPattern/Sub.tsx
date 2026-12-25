// Scene 6 sub: the active word very large in colors that match the main screen's variant
// (primary on accent, accent on primary, glowing vivid color on ink).

import { DotsScreen } from "../../components/DotsScreen";
import { enterMs, fitFont } from "../shared";
import type { SceneProps } from "../types";
import { SUB_VARIANTS, variantIndex } from "./variant";

export function Sub({ lines, lineIndex, wordIndex, word, blockSeed }: SceneProps) {
  const colors = SUB_VARIANTS[variantIndex(blockSeed, lines, lineIndex, wordIndex)] ?? SUB_VARIANTS[0]!;
  if (word === null) return <DotsScreen palette={{ bg: colors.bg, fg: colors.fg, muted: colors.fg }} />;

  return (
    <div className="lv-display absolute inset-0 flex items-center justify-center overflow-hidden" style={{ background: colors.bg, color: colors.fg }}>
      <span
        key={`${wordIndex}-${lineIndex}`}
        className="lv-pop-in lv-enter whitespace-nowrap"
        style={{ fontSize: fitFont(word.text, "34vh", 88), textShadow: colors.glow, animationDuration: `${enterMs(word)}ms` }}
      >
        {word.text}
      </span>
    </div>
  );
}
