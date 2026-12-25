// Scene 6 main: the active word repeated over the whole screen ("word, word, word, ...") in
// slightly tilted rows drifting sideways, alternating direction. The center row is sharp, the
// others fade out. Background and text colors alternate per word.

import { useMemo } from "react";
import { DotsScreen } from "../../components/DotsScreen";
import { enterMs, wordKey } from "../shared";
import type { SceneProps } from "../types";
import "./styles.css";
import { MAIN_VARIANTS, variantIndex } from "./variant";

const ROWS = 11;
const CENTER = Math.floor(ROWS / 2);
const DRIFT_MS = 26000; // time to slide one half of a row
const ROW_FONT_VH = 9;
const ROW_SPAN_VH = 420; // each half must outrun the widest screen even after rotate + scale

export function Main({ lines, lineIndex, wordIndex, word, blockSeed, getNow }: SceneProps) {
  // Drift position is a function of song time, so remounting per word does not jump the rows
  // and both tabs agree. getNow is read once per word.
  const phase = useMemo(() => (word === null ? 0 : getNow()), [word, getNow]);
  const colors = MAIN_VARIANTS[variantIndex(blockSeed, lines, lineIndex, wordIndex)] ?? MAIN_VARIANTS[0]!;
  if (word === null) return <DotsScreen palette={{ bg: colors.bg, fg: colors.fg, muted: colors.fg }} />;

  const unit = `${word.text}, `;
  const repeats = Math.min(80, Math.max(2, Math.ceil(ROW_SPAN_VH / (unit.length * ROW_FONT_VH * 0.6))));
  const half = unit.repeat(repeats);

  return (
    <div className="lv-display absolute inset-0 overflow-hidden" style={{ background: colors.bg, color: colors.fg }}>
      <div key={wordKey(word)} className="lv-pattern-in lv-enter absolute inset-0" style={{ animationDuration: `${enterMs(word, 140)}ms` }}>
        <div className="lv-pattern-grid" style={{ fontSize: `${ROW_FONT_VH}vh` }}>
          {Array.from({ length: ROWS }, (_, row) => {
            const distance = Math.abs(row - CENTER);
            const delay = -((phase + row * 2300) % DRIFT_MS);
            return (
              <div key={row} className="lv-pattern-row" style={{ opacity: distance === 0 ? 1 : Math.max(0.1, 0.5 - distance * 0.08) }}>
                <span
                  className="lv-pattern-track"
                  style={{
                    animationDuration: `${DRIFT_MS}ms`,
                    animationDelay: `${delay.toFixed(0)}ms`,
                    animationDirection: row % 2 === 0 ? "normal" : "reverse",
                  }}
                >
                  {half}
                  {half}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
