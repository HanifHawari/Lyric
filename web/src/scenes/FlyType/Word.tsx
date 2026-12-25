// One word of the flight, standing at its place in the world. The sung word builds itself letter
// by letter like the reference: typed in from the depths, letters closing in from wide tracking,
// letters dropping from above, or the whole word flipping round; some words are bent round a
// cylinder, some stand on their own reflection. While it is held it keeps drifting toward the
// camera and turning a little (the reference's camera never stops), and its letters are thick
// (extruded sides). Outline shapes float next to it for parallax.

import { useMemo } from "react";
import { mulberry32 } from "../../lib/prng";
import { FloatingShapes } from "../backdrops";
import { extrude } from "../depth";
import { INK, mix, PAPER } from "../palette";
import { FLY, WORD_GLOW } from "./colors";
import type { FlyWord } from "./path";

interface FlyWordViewProps {
  fw: FlyWord;
  live: boolean; // the sung word: plays its entrance
  past: boolean;
  gone: boolean; // flown past the camera: fades out
  shapes: number; // outline shapes around it
  shapeDepth: [number, number]; // their z range around the word, vh
  creep: number; // vh: dolly-in while held
}

export function FlyWordView({ fw, live, past, gone, shapes, shapeDepth, creep }: FlyWordViewProps) {
  const letters = useMemo(() => [...fw.word.text], [fw]);
  const c = (letters.length - 1) / 2;
  const wordMs = Math.max(60, fw.word.end - fw.word.start);
  const letterMs = Math.round(Math.min(220, Math.max(90, wordMs * 0.6)));
  const step = Math.min(45, (wordMs * 0.4) / Math.max(1, letters.length));
  const flip = live && fw.entry === "flip";
  const shapeSeed = useMemo(() => mulberry32(fw.word.start | 0)() * 0x7fffffff, [fw]);
  const turn = useMemo(() => (mulberry32((fw.word.start | 0) ^ 0x2545f491)() - 0.5) * 7, [fw]);
  return (
    <div className="lv-fly-word" style={{ transform: `translate3d(${fw.x.toFixed(2)}vh, ${fw.y.toFixed(2)}vh, ${fw.z.toFixed(2)}vh) rotateZ(${fw.rz.toFixed(2)}deg) rotateY(${fw.ry.toFixed(2)}deg)`, fontSize: `${fw.size.toFixed(2)}vh` }}>
      {shapes > 0 && <FloatingShapes seed={shapeSeed | 0} count={shapes} spread={Math.max(fw.width, fw.size * 3) * 0.75} depth={shapeDepth} color={FLY} />}
      <div
        className="lv-fly-creep lv-enter"
        style={{ animationDuration: `${wordMs + 600}ms`, ["--lv-creep" as string]: `${creep}vh`, ["--lv-turn0" as string]: `${(-turn * 0.4).toFixed(2)}deg`, ["--lv-turn1" as string]: `${turn.toFixed(2)}deg` }}
      >
      <div
        className={`lv-fly-text${past ? " is-past" : ""}${gone ? " is-gone" : ""}${fw.reflect ? " is-reflect" : ""}${flip ? " lv-fly-flip lv-enter" : ""}`}
        style={{ color: fw.accent ? mix(FLY, PAPER, 22) : PAPER, textShadow: `${extrude(fw.accent ? mix(FLY, INK, 45) : mix(FLY, INK, 62), 0.08, 5)}, ${WORD_GLOW}`, animationDuration: flip ? `${letterMs + 80}ms` : undefined }}
      >
        {letters.map((ch, k) => {
          const u = c > 0 ? (k - c) / c : 0;
          const bend = fw.curved ? { transform: `translateZ(${(-0.9 * u * u).toFixed(3)}em) rotateY(${(38 * u).toFixed(1)}deg)` } : undefined;
          const anim = live && !flip;
          const delay = fw.entry === "track" ? 0 : Math.round(k * step);
          return (
            <span key={k} className="lv-fly-l" style={bend}>
              <span
                className={anim ? `lv-fly-in lv-fly-${fw.entry} lv-enter` : "lv-fly-in"}
                style={anim ? { animationDelay: `${delay}ms`, animationDuration: `${fw.entry === "track" ? Math.round(letterMs * 1.6) : letterMs}ms`, ["--lv-spread" as string]: `${((k - c) * 0.85).toFixed(2)}em` } : undefined}
              >
                {ch === " " ? "\u00a0" : ch}
              </span>
            </span>
          );
        })}
      </div>
      </div>
    </div>
  );
}
