// Scene 4 main: near-white paper, the active line huge and heavy in ink over 2-3 rows. Sung words
// are solid, the active word sits on a bright marker box, upcoming words are faint and blurred.

import { DotsScreen } from "../../components/DotsScreen";
import { INK, PAPER, withMotif } from "../palette";
import { enterMs, fitParagraph } from "../shared";
import type { SceneProps } from "../types";
import "./styles.css";

export function Main({ lines, lineIndex, wordIndex, word }: SceneProps) {
  const line = lines[lineIndex];
  if (word === null || line === undefined) {
    return <DotsScreen palette={{ bg: withMotif(PAPER), fg: INK, muted: INK }} />;
  }
  const size = fitParagraph(line.text, 17, 88, 64, 1.05);

  return (
    <div className="lv-display absolute inset-0 flex items-center justify-center overflow-hidden" style={{ background: withMotif(PAPER), color: INK }}>
      <p className="text-center" style={{ width: "88vw", fontSize: size, lineHeight: 1.05 }}>
        {line.words.map((w) => {
          const upcoming = w.index > wordIndex;
          return (
            <span key={w.index}>
              <span
                className="lv-word-box lv-karaoke-word"
                style={{ opacity: upcoming ? 0.08 : 1, filter: upcoming ? "blur(2px)" : "none" }}
              >
                {w.index === wordIndex && (
                  <span className="lv-marker lv-marker-in lv-enter" style={{ animationDuration: `${enterMs(word, 140)}ms` }} />
                )}
                <span className="lv-word-text">{w.text}</span>
              </span>{" "}
            </span>
          );
        })}
      </p>
    </div>
  );
}
