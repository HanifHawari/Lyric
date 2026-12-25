// Scene 2 main: a page of serif prose; the active lyric line sits inside the paragraph as small
// bold sans text, highlighted word by word like a marker. The page glides up on every new line.

import { useLayoutEffect, useRef } from "react";
import { DotsScreen } from "../../components/DotsScreen";
import { PAGE_TEXT, PAPER } from "../palette";
import { enterMs } from "../shared";
import type { SceneProps } from "../types";
import { sentences, SENTENCES } from "./filler";
import "./styles.css";

const BEFORE_BASE = 18; // sentences above the lyric for the first line (enough to fill the top half)
const BEFORE_STEP = 2; // each new line sits two sentences further down -> the page scrolls up

export function Main({ lines, lineIndex, wordIndex, word, blockSeed }: SceneProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLParagraphElement>(null);
  const lyricRef = useRef<HTMLSpanElement>(null);
  const firstLayout = useRef(true);
  const line = lines[lineIndex];

  // Re-center the page on the lyric when the line changes (or the window resizes).
  useLayoutEffect(() => {
    const center = () => {
      const viewport = viewportRef.current;
      const page = pageRef.current;
      const lyric = lyricRef.current;
      if (!viewport || !page || !lyric) return;
      const target = viewport.clientHeight / 2 - (lyric.offsetTop + lyric.offsetHeight / 2);
      if (firstLayout.current) page.style.transition = "none";
      page.style.transform = `translateY(${target}px)`;
      if (firstLayout.current) {
        void page.offsetHeight; // apply the jump before re-enabling the transition
        page.style.transition = "";
        firstLayout.current = false;
      }
    };
    center();
    window.addEventListener("resize", center);
    return () => window.removeEventListener("resize", center);
  }, [lineIndex]);

  if (word === null || line === undefined) {
    return <DotsScreen palette={{ bg: PAPER, fg: PAGE_TEXT, muted: PAGE_TEXT }} />;
  }

  const offset = blockSeed % SENTENCES.length;
  const before = BEFORE_BASE + Math.max(0, lineIndex) * BEFORE_STEP;

  return (
    <div ref={viewportRef} className="absolute inset-0 overflow-hidden" style={{ background: PAPER }}>
      <p
        ref={pageRef}
        className="lv-book-page absolute left-0 right-0 top-0 mx-auto"
        style={{ width: "92vw", fontSize: "clamp(13px, 2.5vh, 40px)" }}
      >
        {sentences(offset, before)}{" "}
        <span ref={lyricRef} className="lv-book-lyric">
          {line.words.map((w) => (
            <span key={w.index}>
              <span className="lv-word-box">
                {w.index <= wordIndex && (
                  <span
                    className={w.index === wordIndex ? "lv-marker lv-marker-in lv-enter" : "lv-marker"}
                    style={w.index === wordIndex ? { animationDuration: `${enterMs(word, 160)}ms` } : undefined}
                  />
                )}
                <span className="lv-word-text">{w.text}</span>
              </span>{" "}
            </span>
          ))}
        </span>{" "}
        {sentences(offset + before, 40)}
      </p>
    </div>
  );
}
