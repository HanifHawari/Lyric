// Scene 8 sub: a long block (a cube seen from the front) that tips forward one face per word:
// the next word comes over the top edge, the sung one rolls down and under. Faces alternate the
// song's two colors. The block keeps rolling through the whole block of lines.

import { DotsScreen } from "../../components/DotsScreen";
import { ACCENT, PRIMARY } from "../palette";
import { blockWords, fitFont } from "../shared";
import type { SceneProps } from "../types";
import { DRUM_SUB, DRUM_SUB_BACKGROUND } from "./colors";
import "./styles.css";

const FACE_VH = 34; // the block's height and depth

export function Sub(props: SceneProps) {
  const { words, at } = blockWords(props);
  const word = props.word;
  if (word === null || at < 0) return <DotsScreen palette={DRUM_SUB} />;
  const turnMs = Math.round(Math.max(140, Math.min(360, (word.end - word.start) * 0.9)));

  return (
    <div className="lv-display absolute inset-0 overflow-hidden" style={{ background: DRUM_SUB_BACKGROUND }}>
      <div className="lv-cube-stage">
        <div className="lv-cube-tilt">
        <div
          className="lv-cube"
          style={{ transform: `translateZ(${-FACE_VH / 2}vh) rotateX(${-at * 90}deg)`, transitionDuration: `${turnMs}ms` }}
        >
          {[0, 1, 2, 3].map((face) => {
            // Face `face` shows the word whose position is congruent to it (mod 4), among
            // at-1 .. at+2: the front, the one coming over the top, the back, the one below.
            const position = at - 1 + ((((face - (at - 1)) % 4) + 4) % 4);
            const text = words[position]?.text ?? "";
            const odd = position % 2 === 1;
            return (
              <div
                key={face}
                className="lv-cube-face"
                style={{
                  transform: `rotateX(${face * 90}deg) translateZ(${FACE_VH / 2}vh)`,
                  background: odd ? ACCENT : PRIMARY,
                  color: odd ? PRIMARY : ACCENT,
                }}
              >
                <span style={{ fontSize: fitFont(text, "19vh", 76) }}>{text}</span>
              </div>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
}
