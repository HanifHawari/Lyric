// Scene 4 sub: bright song color, one giant letter of the active word advancing letter by letter with
// the word's progress, and the whole word small underneath.

import { useMemo } from "react";
import { DotsScreen } from "../../components/DotsScreen";
import type { TimedWord } from "../../lib/timing";
import { BRIGHT, INK, withMotif } from "../palette";
import { enterMs, fitFont } from "../shared";
import type { SceneProps } from "../types";
import "./styles.css";

const LETTER = /[\p{L}\p{N}]/u;

interface LetterSlot {
  char: string;
  delayMs: number; // negative = this slot already started
  durationMs: number;
  last: boolean;
}

/** Split the word's time evenly over its letters, relative to `nowMs`. */
function letterSlots(word: TimedWord, nowMs: number): LetterSlot[] {
  const letters = Array.from(word.text).filter((ch) => LETTER.test(ch));
  const chars = letters.length > 0 ? letters : [word.text.charAt(0) || "·"];
  const length = Math.max(1, word.end - word.start);
  const slot = length / chars.length;
  const elapsed = Math.min(length, Math.max(0, nowMs - word.start));
  return chars.map((char, i) => ({
    char: char.toUpperCase(),
    delayMs: Math.round(i * slot - elapsed),
    durationMs: Math.max(1, Math.round(slot)),
    last: i === chars.length - 1,
  }));
}

export function Sub({ word, getNow }: SceneProps) {
  // getNow is read once per word (not per frame): the CSS delays take it from there.
  const slots = useMemo(() => (word === null ? [] : letterSlots(word, getNow())), [word, getNow]);
  if (word === null) return <DotsScreen palette={{ bg: withMotif(BRIGHT), fg: INK, muted: INK }} />;
  const popMs = Math.min(enterMs(word, 140), Math.max(40, (slots[0]?.durationMs ?? 100) * 0.6));

  return (
    <div className="lv-display absolute inset-0 overflow-hidden" style={{ background: withMotif(BRIGHT), color: INK }}>
      <div className="absolute left-0 right-0" style={{ top: "6vh", height: "62vh" }}>
        {slots.map((s, i) => (
          <span
            key={`${word.start}-${i}`}
            className={s.last ? "lv-letter lv-letter-last" : "lv-letter"}
            style={{ animationDelay: `${s.delayMs}ms`, animationDuration: `${s.durationMs}ms` }}
          >
            <span
              className="lv-pop-in"
              style={{ fontSize: "min(54vh, 44vw)", animationDelay: `${s.delayMs}ms`, animationDuration: `${popMs}ms` }}
            >
              {s.char}
            </span>
          </span>
        ))}
      </div>
      <div className="absolute left-0 right-0 flex justify-center" style={{ bottom: "12vh" }}>
        <span
          key={word.start}
          className="lv-rise-in lv-enter whitespace-nowrap"
          style={{ fontSize: fitFont(word.text, "7vh", 80), animationDuration: `${enterMs(word)}ms` }}
        >
          {word.text}
        </span>
      </div>
    </div>
  );
}
