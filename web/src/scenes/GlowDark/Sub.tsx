// Scene 3 sub: gradient between the song's two vivid colors; the active line is typed out word by
// word in heavy, slightly slanted white. The newest word arrives in the bright color with a short
// vertical trail.

import { DotsScreen } from "../../components/DotsScreen";
import { GLOW_SUB_BACKGROUND } from "../palette";
import { fitParagraph } from "../shared";
import type { SceneProps } from "../types";
import "./styles.css";

const GHOSTS = 3;

export function Sub({ lines, lineIndex, wordIndex, word }: SceneProps) {
  const line = lines[lineIndex];
  if (word === null || line === undefined) {
    return <DotsScreen palette={{ bg: GLOW_SUB_BACKGROUND, fg: "#fff", muted: "#fff" }} />;
  }
  const size = fitParagraph(line.text, 14, 84, 66, 1.08);

  return (
    <div className="lv-display absolute inset-0 flex items-center justify-center overflow-hidden" style={{ background: GLOW_SUB_BACKGROUND }}>
      <p className="text-center italic" style={{ width: "84vw", fontSize: size, lineHeight: 1.08, color: "#fff" }}>
        {line.words.map((w) => {
          // Upcoming words keep their space (no reflow) but stay invisible: a typewriter.
          const state = w.index < wordIndex ? "typed" : w.index === wordIndex ? "new" : "hidden";
          return (
            <span key={w.index}>
              <span className="lv-type-word" style={{ opacity: state === "hidden" ? 0 : 1 }}>
                {w.text}
                {state === "new" && (
                  <>
                    <span className="lv-type-hot lv-enter" aria-hidden="true">
                      {w.text}
                    </span>
                    {Array.from({ length: GHOSTS }, (_, i) => (
                      <span
                        key={i}
                        className="lv-type-ghost lv-enter"
                        aria-hidden="true"
                        style={{
                          opacity: 0.45 - i * 0.13,
                          filter: `blur(${2 + i * 3}px)`,
                          transform: `translateY(${(i + 1) * -18}%)`,
                        }}
                      >
                        {w.text}
                      </span>
                    ))}
                  </>
                )}
              </span>{" "}
            </span>
          );
        })}
      </p>
    </div>
  );
}
