// Scene 9 main: a word tunnel. The line is written in lanes on the four walls of a tunnel that
// rushes toward the viewer (side walls: along the tunnel; floor and ceiling: across it, like road
// markings). The sung word zooms out of the dark core to the front; the previous one flies past
// the camera.

import { DotsScreen } from "../../components/DotsScreen";
import { alpha, GLOW_A, GLOW_B, INK, PAPER } from "../palette";
import { enterMs, fitFont, wordKey } from "../shared";
import type { SceneProps } from "../types";
import { TUNNEL_MAIN } from "./colors";
import "./styles.css";

const SIDE_LANES = 5;
const LANE_VH = 9; // lane font size (styles.css)
const RUSH_VH_PER_S = 38; // wall speed toward the viewer: floor rows move 34vh per 900 ms
const CROSS_ROWS = 9; // rows on the floor / ceiling (one extra for the seamless loop)

export function Main({ lines, lineIndex, word, prevWords }: SceneProps) {
  const line = lineIndex >= 0 ? lines[lineIndex] : undefined;
  if (line === undefined || word === null) return <DotsScreen palette={TUNNEL_MAIN} />;
  const unit = `${line.text.toUpperCase()}  ·  `;
  const lane = unit.repeat(Math.max(2, Math.ceil(160 / unit.length)));
  // Same speed as the floor: one half of a lane (estimated width) per laneSeconds.
  const laneSeconds = ((lane.length * 0.68 * LANE_VH) / RUSH_VH_PER_S).toFixed(1);
  const previous = prevWords[0];
  const size = fitFont(word.text, "22vh", 70);

  return (
    <div className="lv-display absolute inset-0 overflow-hidden" style={{ background: INK, color: PAPER }}>
      <div className="lv-tunnel" aria-hidden="true">
        {(["left", "right"] as const).map((side) => (
          <div key={side} className={`lv-tunnel-wall is-${side}`} style={{ color: alpha(GLOW_A, 62) }}>
            {Array.from({ length: SIDE_LANES }, (_, i) => (
              <div key={i} className="lv-tunnel-lane">
                <span className="lv-tunnel-lane-track" style={{ animationDuration: `${laneSeconds}s`, animationDelay: `${-i * 700}ms` }}>
                  {lane}
                  {lane}
                </span>
              </div>
            ))}
          </div>
        ))}
        {(["floor", "ceiling"] as const).map((side) => (
          <div key={side} className={`lv-tunnel-wall is-${side}`} style={{ color: alpha(GLOW_B, 70) }}>
            <div className="lv-tunnel-rows">
              {Array.from({ length: CROSS_ROWS }, (_, i) => (
                <div key={i} className="lv-tunnel-row">
                  {line.text.toUpperCase()}
                </div>
              ))}
            </div>
          </div>
        ))}
        {/* The dark core at the far end, and a soft vignette. */}
        <div className="lv-tunnel-core" style={{ background: `radial-gradient(circle at 50% 50%, ${INK} 0%, ${INK} 7%, transparent 26%)` }} />
      </div>
      <div className="lv-warp-stage">
        {previous !== undefined && (
          <span key={`out-${wordKey(previous)}`} className="lv-warp-word lv-warp-out lv-enter" style={{ fontSize: fitFont(previous.text, "22vh", 70) }}>
            {previous.text}
          </span>
        )}
        <span
          key={wordKey(word)}
          className="lv-warp-word lv-warp-in lv-enter"
          style={{ fontSize: size, animationDuration: `${enterMs(word, 220)}ms`, textShadow: `0 0 0.18em ${alpha(GLOW_A, 80)}, 0 0 0.6em ${alpha(GLOW_A, 45)}` }}
        >
          {word.text}
        </span>
      </div>
    </div>
  );
}
