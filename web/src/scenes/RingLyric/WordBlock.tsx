// The line as a justified block of condensed capitals (layout.ts), and the lit word: chrome
// letters over an extruded copy that light up one by one in a shuffled order, a soft glow behind
// and an underline bar that draws itself (reference video 2).

import type { TimedLine } from "../../lib/timing";
import { extrude } from "../depth";
import { INK, mix, PAPER } from "../palette";
import { revealOrder } from "./camera";
import { CHROME, DIM, DIM_SUNG, EXTRUDE, RING } from "./colors";
import type { BlockRow } from "./layout";

interface LitWordProps {
  text: string;
  revealMs: number; // spread of the letter reveal (0: all at once)
  seed: number;
  settled: boolean; // no entrance (the block leaving the screen)
}

/** A word in polished chrome. Mount it keyed by the word so the reveal and the bar replay. */
export function LitWord({ text, revealMs, seed, settled }: LitWordProps) {
  const letters = [...text];
  const order = revealOrder(letters.length, seed);
  const step = letters.length > 1 ? revealMs / (letters.length - 1) : 0;
  const play = settled ? "" : " lv-enter";
  return (
    <span className="lv-ring-lit">
      <span className="lv-ring-glow" style={{ background: `radial-gradient(ellipse 50% 50% at 50% 55%, ${RING}, transparent 72%)` }} />
      {letters.map((c, k) => (
        <span key={k} className={`lv-ring-letter${settled ? "" : " is-new"}${play}`} style={settled ? undefined : { animationDelay: `${Math.round((order[k] ?? 0) * step)}ms` }}>
          <span className="lv-ring-extrude" style={{ color: EXTRUDE, textShadow: extrude(mix(RING, INK, 22), 0.07, 5) }}>
            {c}
          </span>
          <span className="lv-ring-chrome" style={{ backgroundImage: CHROME }}>
            {c}
          </span>
        </span>
      ))}
      <span className={`lv-ring-bar${play}`} style={{ background: `linear-gradient(90deg, transparent, ${mix(RING, PAPER, 45)} 12%, ${RING} 70%, transparent)` }} />
      <span className={`lv-ring-bar-glow${play}`} style={{ background: `radial-gradient(ellipse 50% 50% at 50% 50%, ${RING}, transparent 70%)` }} />
    </span>
  );
}

interface WordBlockProps {
  line: TimedLine;
  texts: readonly string[]; // the words in capitals
  rows: readonly BlockRow[];
  active: number; // the lit word; words before it are sung
  revealMs: number;
  settled: boolean;
}

export function WordBlock({ line, texts, rows, active, revealMs, settled }: WordBlockProps) {
  return (
    <>
      {rows.map((row, r) => (
        <div key={r} className="lv-ring-row" style={{ fontSize: `${row.size.toFixed(2)}vh` }}>
          {row.words.map((i) => {
            const w = line.words[i];
            if (w === undefined) return null;
            const on = i === active;
            return (
              <span key={w.start} className="lv-ring-word">
                <span className="lv-ring-ink" style={{ color: i <= active ? DIM_SUNG : DIM }}>
                  {texts[i]}
                </span>
                {on && (
                  <span key={`on-${w.start}`} className="lv-ring-lift">
                    <LitWord text={texts[i] ?? w.text} revealMs={revealMs} seed={w.start} settled={settled} />
                  </span>
                )}
              </span>
            );
          })}
        </div>
      ))}
    </>
  );
}
