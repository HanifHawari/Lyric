// Scene 2 sub: soft wash of the song's second color, the whole block as a small centered paragraph. The active
// line is black and heavy with the active word highlighted; lines still to come are faded.

import { DotsScreen } from "../../components/DotsScreen";
import { DEEP_TEXT, INK, SOFT_BACKGROUND } from "../palette";
import { enterMs, fitParagraph } from "../shared";
import type { SceneProps } from "../types";
import "./styles.css";

const BACKGROUND = SOFT_BACKGROUND;

export function Sub({ lines, lineIndex, wordIndex, word, blockStart, blockEnd }: SceneProps) {
  if (word === null) return <DotsScreen palette={{ bg: BACKGROUND, fg: DEEP_TEXT, muted: DEEP_TEXT }} />;
  const block = lines.slice(blockStart, blockEnd + 1);
  const size = fitParagraph(block.map((l) => l.text).join(" "), 5.5, 76, 66, 1.35);

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden" style={{ background: BACKGROUND }}>
      <div className="lv-book-lyric text-center" style={{ width: "76vw", fontSize: size, lineHeight: 1.35 }}>
        {block.map((l, i) => {
          const index = blockStart + i;
          if (index !== lineIndex) {
            const sung = index < lineIndex;
            return (
              <p key={l.index} style={{ color: DEEP_TEXT, opacity: sung ? 0.75 : 0.3, fontWeight: sung ? 700 : 600 }}>
                {l.text}
              </p>
            );
          }
          return (
            <p key={l.index} style={{ color: INK, fontWeight: 900, margin: "0.25em 0" }}>
              {l.words.map((w) => (
                <span key={w.index}>
                  <span className="lv-word-box">
                    {w.index === wordIndex && (
                      <span className="lv-marker lv-marker-in lv-enter" style={{ animationDuration: `${enterMs(word, 160)}ms` }} />
                    )}
                    <span className="lv-word-text" style={{ opacity: w.index <= wordIndex ? 1 : 0.55 }}>
                      {w.text}
                    </span>
                  </span>{" "}
                </span>
              ))}
            </p>
          );
        })}
      </div>
    </div>
  );
}
