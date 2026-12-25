// FlyType, both screens (reference video 1's animation; the backgrounds are our own). The block's
// words stand along a 3D path (path.ts) and the camera flies from word to word with whip-like
// moves and a motion-blur pulse; each word builds itself letter by letter. Every two lines a new
// section: white flash, the camera pulls back out of the giant first word, a new backdrop and a
// new glow color. Main frames the sung word close; Sub stands back and sees the trail of words.

import { useEffect, useMemo, useRef } from "react";
import { DotsScreen } from "../../components/DotsScreen";
import { Backdrop, BACKDROPS, BASE } from "../backdrops";
import { PAPER } from "../palette";
import { phaseDelay } from "../shared";
import type { SceneProps } from "../types";
import { FLASH, FLY_PALETTE, flyColor } from "./colors";
import { buildPath, type Framing, flyCamera, moveAmount } from "./path";
import { FlyWordView } from "./Word";
import "./styles.css";

const DRIFT_MS = 12000;
const NEAR_VH = 25; // a sung word this much nearer than the camera's target fades (flown past)

interface FlyViewProps {
  scene: SceneProps;
  framing: Framing;
  salt: number;
  trail: number; // how many sung words stay in view behind the current one
  shapes: number; // outline shapes per word
  shapeDepth: [number, number]; // their z range around a word (keep clear of the camera)
}

export function FlyView({ scene, framing, salt, trail, shapes, shapeDepth }: FlyViewProps) {
  const { lines, lineIndex, word, blockStart, blockEnd, blockSeed, getNow } = scene;
  const t0 = useMemo(() => getNow(), [getNow]);
  const path = useMemo(() => buildPath(lines, blockStart, blockEnd, blockSeed), [lines, blockStart, blockEnd, blockSeed]);
  // A word is its line + its index in the line (start times can repeat: untagged words in an
  // enhanced LRC line, or two lines with the same timestamp).
  const lineId = lines[lineIndex]?.index;
  const at = word === null || lineIndex < 0 ? -1 : path.findIndex((f) => f.line === lineId && f.word.index === word.index);
  const stageRef = useRef<HTMLDivElement>(null);
  const shown = useRef(-1);
  const blur = useRef<Animation | null>(null);

  // Motion blur while the camera flies (Web Animations API on the flat lens around the 3D stage).
  useEffect(() => {
    const stage = stageRef.current;
    const fw = path[at];
    if (stage === null || fw === undefined || shown.current === at) return;
    const amount = shown.current === at - 1 ? moveAmount(path[at - 1], fw) : 0;
    shown.current = at;
    if (amount < 0.12) return;
    blur.current?.cancel(); // one blur at a time: fast words must not stack them
    blur.current = stage.animate([{ filter: "blur(0px)" }, { filter: `blur(${(amount * 7).toFixed(1)}px)`, offset: 0.4 }, { filter: "blur(0px)" }], { duration: fw.moveMs, easing: "linear" });
  }, [at, path]);
  useEffect(() => () => blur.current?.cancel(), []);

  const fw = path[at];
  if (fw === undefined) return <DotsScreen palette={FLY_PALETTE} />;
  const section = Math.floor(fw.line / 2);
  const key = `${blockSeed}:${section}`;
  const kind = BACKDROPS[(section + (blockSeed % BACKDROPS.length) + (salt % 2)) % BACKDROPS.length] ?? "silk";
  // The trail: sung words of this section only (a new section starts clean).
  let from = at;
  while (from > 0 && at - from < trail && Math.floor((path[from - 1]?.line ?? -2) / 2) === section) from--;

  return (
    <div className="lv-display lv-fly-root absolute inset-0 overflow-hidden" style={{ ["--lv-fly" as string]: flyColor(section), background: BASE, color: PAPER }}>
      <Backdrop key={`bd-${key}`} kind={kind} seed={(blockSeed ^ salt ^ Math.imul(section + 1, 0x2c1b3c6d)) >>> 0} t0={t0} />
      <div className="lv-fly-lens" ref={stageRef}>
      <div className="lv-fly-stage">
        <div className="lv-fly-drift" style={{ animationDuration: `${DRIFT_MS}ms`, animationDelay: phaseDelay(t0, DRIFT_MS * 2) }}>
          {/* Keyed by block: a new block starts a new path without flying across the old one. */}
          <div key={`cam-${blockSeed}`} className="lv-fly-cam" style={{ transform: flyCamera(fw, framing, salt), transitionDuration: `${fw.moveMs}ms` }}>
            <div key={`pull-${key}`} className="lv-fly-pull lv-enter">
              {path.slice(from, at + 1).map((p, i) => (
                <FlyWordView
                  key={`${p.line}-${p.word.index}`}
                  fw={p}
                  live={from + i === at}
                  past={from + i < at}
                  gone={p.z - fw.z - framing.back > NEAR_VH}
                  shapes={shapes}
                  shapeDepth={shapeDepth}
                  creep={framing.creep}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
      </div>
      <span key={`flash-${key}`} className="lv-fly-flash lv-enter" style={{ background: FLASH }} />
    </div>
  );
}
