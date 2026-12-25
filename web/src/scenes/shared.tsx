// Building blocks shared by the scenes.

import { type CSSProperties, useState } from "react";
import type { TimedWord } from "../lib/timing";
import { type FontFace, textEm } from "./metrics";
import type { SceneProps } from "./types";
import "./shared.css";

/** Stable identity of a word within a song (start times are unique per word). */
export const wordKey = (word: TimedWord): string => `${word.start}`;

/** Every word of the active block, in order, and where the active word sits in that list. */
export function blockWords({ lines, lineIndex, wordIndex, blockStart, blockEnd }: SceneProps): { words: TimedWord[]; at: number } {
  const words: TimedWord[] = [];
  let at = -1;
  for (let l = blockStart; l <= blockEnd; l++) {
    if (l === lineIndex) at = words.length + Math.max(0, wordIndex);
    words.push(...(lines[l]?.words ?? []));
  }
  return { words, at };
}

/** Entrance duration (skill rule 3): <= min(max, 60 % of the word), never below 60 ms. */
export function enterMs(word: TimedWord | null, max = 200): number {
  if (word === null) return max;
  return Math.round(Math.max(60, Math.min(max, (word.end - word.start) * 0.6)));
}

/** Trail lifetime: shorter when words come fast, so trails never pile up (160-420 ms). */
export function trailMs(word: TimedWord | null): number {
  if (word === null) return 420;
  return Math.round(Math.max(160, Math.min(420, (word.end - word.start) * 1.6)));
}

/**
 * Negative animation delay that puts a looping CSS animation of `cycleMs` where it would be at
 * song time `nowMs`: loops are then in step after a reload and identical on both screens.
 */
export const phaseDelay = (nowMs: number, cycleMs: number): string =>
  `${-Math.round(((nowMs % cycleMs) + cycleMs) % cycleMs)}ms`;

/** Words shorter than this skip extra entry effects (ghosts) to stay readable. */
export const FAST_WORD_MS = 200;

/** Font size that keeps `text` on one line within `widthVw`, capped by `maxSize` (CSS length). */
export function fitFont(text: string, maxSize: string, widthVw = 88, face: FontFace = "display"): string {
  const fit = widthVw / Math.max(1, textEm(text, face));
  return `min(${maxSize}, ${fit.toFixed(2)}vw)`;
}

/**
 * Font size for `text` wrapping inside a box of widthVw x heightVh. Solved for 16:9; the vw
 * term keeps it safe on narrower screens (16:10) and the vh term on wider ones (ultrawide).
 * The longest word must also fit on one row, since a single word never wraps.
 */
export function fitParagraph(text: string, maxVh: number, widthVw = 86, heightVh = 70, lineHeight = 1.15, charEm = 0.62): string {
  const widthInVh = widthVw * (16 / 9);
  // rows * lineHeight * size <= height, rows ~ chars * charEm * size / width (+ wrap waste)
  const area = Math.sqrt((heightVh * widthInVh) / (Math.max(1, text.length) * charEm * 1.12 * lineHeight));
  const size = Math.min(maxVh, area);
  const widest = text.split(/\s+/).reduce((max, word) => Math.max(max, textEm(word)), 0.6);
  const wordVw = widthVw / widest;
  return `min(${size.toFixed(2)}vh, ${(size * (9 / 16)).toFixed(2)}vw, ${wordVw.toFixed(2)}vw)`;
}

interface TrailProps {
  text: string;
  color: string;
  fontSize: string;
  /** Anchor position (the old word's center) inside the scene, e.g. { left: "50%", top: "50%" }. */
  style?: CSSProperties;
  copies?: number;
  /** Offset between copies in % of the text height; negative stacks them above (entry ghosts). */
  stepPercent?: number;
  /** How far the whole trail travels while fading. */
  fall?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Motion-blur trail (skill rule 4): 3-5 copies of a word, opacity 0.5 -> 0.1, blur 2 -> 8 px,
 * stepped vertically, falling and fading together. Removes itself when the animation ends.
 * Mount it with `key={wordKey(oldWord)}` so each word change starts a fresh trail.
 */
export function Trail({
  text,
  color,
  fontSize,
  style,
  copies = 4,
  stepPercent = 22,
  fall = "22vh",
  durationMs = 420,
  className = "",
}: TrailProps) {
  const [done, setDone] = useState(false);
  if (done) return null;
  const last = Math.max(1, copies - 1);
  return (
    <div
      className={`lv-trail lv-enter pointer-events-none ${className}`}
      style={{ ...style, animationDuration: `${durationMs}ms`, ["--lv-fall" as string]: fall }}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setDone(true);
      }}
      aria-hidden="true"
    >
      {Array.from({ length: copies }, (_, i) => (
        <span
          key={i}
          className="lv-trail-copy"
          style={{
            color,
            fontSize,
            opacity: 0.5 - (0.4 * i) / last,
            filter: `blur(${2 + (6 * i) / last}px)`,
            transform: `translate(-50%, ${-50 + i * stepPercent}%)`,
          }}
        >
          {text}
        </span>
      ))}
    </div>
  );
}
