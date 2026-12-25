// Scene 9 sub: the line's words stacked into the distance, each a step higher and further back,
// against warp-speed stars. Every sung word pulls the whole stack one step toward the viewer: the
// front word flies past the camera and the next one arrives in front, sharpening as it comes.

import { DotsScreen } from "../../components/DotsScreen";
import { Starfield } from "../depth";
import { alpha, GLOW_A, GLOW_B, INK, PAPER } from "../palette";
import { fitFont } from "../shared";
import type { SceneProps } from "../types";
import { TUNNEL_SUB } from "./colors";
import "./styles.css";

// Each further word sits STEP_Y higher and STEP_Z deeper. With the vanishing point at the front
// word's height, the projected gaps shrink slower than the words do, so they never overlap
// (checked for up to three words behind the front one, the most that are drawn).
const STEP_Z_VH = 34;
const STEP_Y_VH = 20;
const BEHIND = 3;

export function Sub({ lines, lineIndex, wordIndex, word, blockSeed }: SceneProps) {
  const line = lineIndex >= 0 ? lines[lineIndex] : undefined;
  if (line === undefined || word === null) return <DotsScreen palette={TUNNEL_SUB} />;
  const active = Math.max(0, wordIndex);
  const moveMs = Math.round(Math.max(120, Math.min(320, (word.end - word.start) * 0.85)));

  return (
    <div className="lv-display absolute inset-0 overflow-hidden" style={{ background: INK, color: PAPER }}>
      <Starfield color={alpha(GLOW_B, 85)} seed={blockSeed} />
      <div className="lv-stack-stage">
        <div key={line.index} className="lv-stack-in lv-enter">
          <div
            className="lv-stack"
            style={{
              transform: `translate3d(0, ${active * STEP_Y_VH}vh, ${active * STEP_Z_VH}vh)`,
              transitionDuration: `${moveMs}ms`,
            }}
          >
            {line.words.map((w, i) => {
              const d = i - active; // < 0: already passed the camera
              return (
                <div
                  key={w.start}
                  className="lv-stack-word"
                  style={{
                    transform: `translate3d(0, ${-i * STEP_Y_VH}vh, ${-i * STEP_Z_VH}vh)`,
                    fontSize: fitFont(w.text, "15vh", 80),
                    opacity: d < 0 || d > BEHIND ? 0 : d === 0 ? 1 : [0, 0.55, 0.3, 0.13][d],
                    filter: d <= 0 ? "blur(0px)" : `blur(${Math.min(6, d * 1.6).toFixed(1)}px)`,
                    // Two steps behind the camera there is nothing left to draw.
                    visibility: d < -1 || d > BEHIND + 1 ? "hidden" : "visible",
                    textShadow: d === 0 ? `0 0 0.16em ${alpha(GLOW_A, 85)}, 0 0 0.55em ${alpha(GLOW_A, 45)}` : "none",
                  }}
                >
                  {w.text}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
