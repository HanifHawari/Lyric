// Scene 8 main: the line's words printed around a big drum (a slot-machine reel) that turns on
// its horizontal axis. Each word clacks the drum one step: the next word rolls down from the top
// into the window, the sung one rolls away underneath. A new line rolls a fresh drum in from above.

import { DotsScreen } from "../../components/DotsScreen";
import { extrude } from "../depth";
import { ACCENT, alpha, INK, mix, PRIMARY } from "../palette";
import { fitFont } from "../shared";
import type { SceneProps } from "../types";
import { DRUM_MAIN, DRUM_MAIN_BACKGROUND } from "./colors";
import "./styles.css";

/** Opacity of a face by its distance from the window (in steps). */
function faceOpacity(distance: number): number {
  const d = Math.abs(distance);
  return d === 0 ? 1 : d === 1 ? 0.5 : d === 2 ? 0.2 : d === 3 ? 0.07 : 0;
}

export function Main({ lines, lineIndex, wordIndex, word }: SceneProps) {
  const line = lineIndex >= 0 ? lines[lineIndex] : undefined;
  if (line === undefined || word === null) return <DotsScreen palette={DRUM_MAIN} />;

  const count = line.words.length;
  const step = Math.min(30, 360 / Math.max(12, count)); // degrees between faces: never wraps over itself
  const longest = line.words.reduce((a, w) => (w.text.length > a.length ? w.text : a), "");
  const font = fitFont(longest, "17vh", 80);
  // Faces are 1.3 em tall; the radius makes neighbours touch: r = h / (2 tan(step / 2)).
  const radiusEm = 1.3 / (2 * Math.tan((step * Math.PI) / 360));
  const active = Math.max(0, wordIndex);
  const turnMs = Math.round(Math.max(120, Math.min(340, (word.end - word.start) * 0.9)));

  return (
    <div className="lv-display absolute inset-0 overflow-hidden" style={{ background: DRUM_MAIN_BACKGROUND, color: ACCENT }}>
      <div className="lv-drum-stage" style={{ fontSize: font }}>
        <div key={line.index} className="lv-drum-roll-in lv-enter">
          <div
            className="lv-drum"
            style={{
              transform: `translateZ(${(-radiusEm).toFixed(3)}em) rotateX(${(-active * step).toFixed(2)}deg)`,
              transitionDuration: `${turnMs}ms`,
            }}
          >
            {line.words.map((w, i) => (
              <div
                key={w.start}
                className="lv-drum-face"
                style={{
                  transform: `rotateX(${(i * step).toFixed(2)}deg) translateZ(${radiusEm.toFixed(3)}em)`,
                  opacity: faceOpacity(i - active),
                  textShadow: i === active ? extrude(mix(PRIMARY, INK, 45), 0.09, 4) : "none",
                }}
              >
                {w.text}
              </div>
            ))}
          </div>
        </div>
        {/* Reel window: rails above and below the front face, pointers at the sides. */}
        <div className="lv-drum-window" style={{ borderColor: alpha(ACCENT, 55) }} aria-hidden="true">
          <span className="lv-drum-pointer is-left" />
          <span className="lv-drum-pointer is-right" />
        </div>
      </div>
    </div>
  );
}
