// Scene 3 main: near black with corner glows in the song's two vivid colors and a slow warp field. Small glowing
// white word in the middle, previous words stacked above it, the old word falls with a trail.

import { useMemo } from "react";
import { DotsScreen } from "../../components/DotsScreen";
import { mulberry32 } from "../../lib/prng";
import { GLOW_BACKGROUND } from "../palette";
import { enterMs, fitFont, Trail, trailMs, wordKey } from "../shared";
import type { SceneProps } from "../types";
import "./styles.css";

const STREAKS = 36;

/** Streak geometry from the block seed: identical in both tabs, stable for the whole block. */
function WarpField({ seed }: { seed: number }) {
  const streaks = useMemo(() => {
    const rng = mulberry32(seed);
    return Array.from({ length: STREAKS }, (_, i) => {
      const duration = 2600 + rng() * 2600;
      return {
        angle: (360 / STREAKS) * i + rng() * 8,
        length: 6 + rng() * 14, // vmin
        duration,
        delay: -rng() * duration, // start mid-flight
      };
    });
  }, [seed]);

  return (
    <div className="absolute inset-0" aria-hidden="true">
      {streaks.map((s, i) => (
        <div key={i} className="lv-warp-ray" style={{ transform: `rotate(${s.angle.toFixed(1)}deg)` }}>
          <div
            className="lv-warp-streak"
            style={{ width: `${s.length.toFixed(1)}vmin`, animationDuration: `${s.duration.toFixed(0)}ms`, animationDelay: `${s.delay.toFixed(0)}ms` }}
          />
        </div>
      ))}
    </div>
  );
}

export function Main({ word, prevWords, lineIndex, wordIndex, blockSeed }: SceneProps) {
  const size = word === null ? "0" : fitFont(word.text, "6vh", 60);
  const previous = prevWords[0];
  const stack = prevWords.slice(0, 3).reverse(); // oldest on top

  return (
    <div className="lv-display absolute inset-0 overflow-hidden" style={{ background: GLOW_BACKGROUND }}>
      <WarpField seed={blockSeed} />
      {word === null ? (
        <DotsScreen palette={{ bg: "transparent", fg: "#fff", muted: "#fff" }} />
      ) : (
        <>
          <div className="absolute left-0 right-0 flex flex-col items-center" style={{ bottom: "calc(50% + 4.2vh)", gap: "0.6vh" }}>
            {stack.map((w, i) => (
              <span
                key={wordKey(w)}
                className="lv-glow-text whitespace-nowrap"
                style={{ fontSize: "clamp(10px, 2.2vh, 34px)", opacity: 0.2 + (0.45 * (i + 1)) / stack.length }}
              >
                {w.text}
              </span>
            ))}
          </div>

          {previous !== undefined && (
            <Trail
              key={wordKey(previous)}
              text={previous.text}
              color="#ffffff"
              fontSize={size}
              style={{ left: "50%", top: "50%" }}
              durationMs={trailMs(word)}
            />
          )}

          <div className="absolute inset-0 flex items-center justify-center">
            <span
              key={`${wordIndex}-${lineIndex}`}
              className="lv-glow-text lv-pop-in lv-enter whitespace-nowrap"
              style={{ fontSize: size, animationDuration: `${enterMs(word)}ms` }}
            >
              {word.text}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
