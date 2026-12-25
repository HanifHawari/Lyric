// RingLyric, both screens (reference video 2, animation only; the backgrounds are our own). Every
// line stands at its own station in one 3D world. The camera tracks the sung word through the
// line's tilted block of capitals and pushes in on the last word; then it flies through empty
// space to the next line's block (3D camera fly-through with a whip pan: motion blur and speed
// lines on the way, the new block swinging in and settling). A new block switches the light color
// under a flash. Main and Sub differ in framing (Sub sits closer) and decorations.

import { useEffect, useMemo, useRef } from "react";
import { DotsScreen } from "../../components/DotsScreen";
import { mulberry32 } from "../../lib/prng";
import { Backdrop, BASE, type BackdropKind } from "../backdrops";
import { useCoverUrl, useTrack } from "../cover";
import { alpha, mix, PAPER } from "../palette";
import { phaseDelay } from "../shared";
import type { SceneProps } from "../types";
import { type Framing, ringCamera, stationOf } from "./camera";
import { FLASH, RING, RING_PALETTE, ringColor } from "./colors";
import { LineWorld, useLineLayout, type WorldSize } from "./World";
import "./styles.css";

const KINDS: readonly BackdropKind[] = ["silk", "ribbons", "prism", "dots"];
const DRIFT_MS = 11000;
const TRAVEL_MS = 1100; // the flight from one line's block to the next
const FOLLOW_MS = 560; // word to word inside a block
const LINE_GAP_MS = 2500; // a longer gap: no flight, the next block arrives from the depths
const TRAVEL_EASE = "cubic-bezier(0.7, 0, 0.18, 1)"; // a hard whip out, a long settle in
const FOLLOW_EASE = "cubic-bezier(0.65, 0, 0.35, 1)";
const BLUR_PX = 7;

interface RingViewProps {
  scene: SceneProps;
  framing: Framing;
  size: WorldSize;
  salt: number;
  polaroids: number;
}

export function RingView(props: RingViewProps) {
  const { scene } = props;
  const line = scene.lineIndex >= 0 ? scene.lines[scene.lineIndex] : undefined;
  if (line === undefined || scene.word === null) return <DotsScreen palette={RING_PALETTE} />;
  return <RingWorlds {...props} />;
}

function RingWorlds({ scene, framing, size, salt, polaroids }: RingViewProps) {
  const { lines, lineIndex, wordIndex, blockSeed, getNow } = scene;
  const line = lines[lineIndex]!; // checked by RingView
  const word = scene.word!;
  const t0 = useMemo(() => getNow(), [getNow]);
  const lensRef = useRef<HTMLDivElement>(null);

  const before = lines[lineIndex - 1];
  const beforeEnd = before?.words[before.words.length - 1]?.end ?? -Infinity;
  const linked = before !== undefined && line.start - beforeEnd < LINE_GAP_MS;
  const travelling = linked && word.start - line.start < TRAVEL_MS;
  const station = stationOf(line.index, salt);
  const { spots, seed } = useLineLayout(line, size, salt);
  const at = Math.max(0, Math.min(wordIndex, line.words.length - 1));
  const camera = ringCamera(spots, at, seed, framing, station);
  const flight = travelling && at === 0;
  const revealMs = Math.round(Math.min(260, (word.end - word.start) * 0.55));
  const kind = KINDS[(blockSeed ^ salt) % KINDS.length] ?? "silk";

  // Motion blur on the flight (Web Animations API on the flat lens around the 3D stage).
  // One blur at a time; it runs its course even when the first word arrives mid-flight.
  const flewTo = useRef(-1);
  const blur = useRef<Animation | null>(null);
  useEffect(() => {
    if (!flight || flewTo.current === line.index) return;
    flewTo.current = line.index;
    const lens = lensRef.current;
    if (lens === null || typeof lens.animate !== "function") return;
    blur.current?.cancel();
    blur.current = lens.animate(
      [{ filter: "blur(0px)" }, { filter: `blur(${BLUR_PX}px)`, offset: 0.3 }, { filter: `blur(${BLUR_PX * 0.4}px)`, offset: 0.55 }, { filter: "blur(0px)" }],
      { duration: TRAVEL_MS, easing: "linear" },
    );
  }, [flight, line.index]);
  useEffect(() => () => blur.current?.cancel(), []);

  const dx = before === undefined ? 1 : Math.sign(station.x - stationOf(before.index, salt).x) || 1;

  return (
    <div className="lv-display lv-ring-root absolute inset-0 overflow-hidden" style={{ ["--lv-ring" as string]: ringColor(blockSeed), background: BASE, color: PAPER }}>
      <Backdrop key={`bd-${blockSeed}`} kind={kind} seed={blockSeed ^ salt} t0={t0} />
      <span className="lv-ring-tint" style={{ background: `radial-gradient(ellipse 55% 60% at 50% 48%, ${alpha(RING, 26)}, transparent 70%)` }} />
      <div className="lv-ring-lens" ref={lensRef}>
        <div className="lv-ring-stage">
          <div className="lv-ring-drift" style={{ animationDuration: `${DRIFT_MS}ms`, animationDelay: phaseDelay(t0, DRIFT_MS * 2) }}>
            <div className="lv-ring-cam" style={{ transform: camera, transitionDuration: `${flight ? TRAVEL_MS : FOLLOW_MS}ms`, transitionTimingFunction: flight ? TRAVEL_EASE : FOLLOW_EASE }}>
              {/* Same key while a line is current and while the camera leaves it: kept, not rebuilt. */}
              {travelling && (
                <LineWorld key={`w-${before.index}`} line={before} active={before.words.length - 1} size={size} salt={salt} revealMs={0} settled station={stationOf(before.index, salt)} arrive={false} />
              )}
              <LineWorld key={`w-${line.index}`} line={line} active={wordIndex} size={size} salt={salt} revealMs={revealMs} settled={false} station={station} arrive={!linked} />
            </div>
          </div>
        </div>
      </div>
      {flight && <SpeedLines key={`sp-${line.index}`} seed={seed} dir={dx} />}
      <LineExtras key={`fx-${line.index}`} lineIndex={line.index} salt={salt} polaroids={polaroids} frameVh={size.frame} delayMs={linked ? TRAVEL_MS * 0.6 : 0} />
      <Credit />
      <span key={`flash-${blockSeed}`} className="lv-ring-flash-screen lv-enter" style={{ background: FLASH }} />
    </div>
  );
}

/** Thin speed lines streaking against the flight (the scenery rushing by during the whip). */
function SpeedLines({ seed, dir }: { seed: number; dir: number }) {
  const rng = mulberry32(seed ^ 0x51ed27);
  return (
    <div className="lv-ring-speed" style={{ ["--lv-speed-dir" as string]: String(-dir), rotate: `${((rng() - 0.5) * 16).toFixed(1)}deg` }}>
      {Array.from({ length: 14 }, (_, i) => (
        <span
          key={i}
          className="lv-ring-streak lv-enter"
          style={{ top: `${(4 + rng() * 92).toFixed(1)}%`, width: `${(14 + rng() * 26).toFixed(1)}vw`, animationDelay: `${Math.round(90 + rng() * 260)}ms`, background: `linear-gradient(90deg, transparent, ${mix(RING, PAPER, 70)}, transparent)` }}
        />
      ))}
    </div>
  );
}

/** Per line: a dotted comet across the frame and the cover as polaroids popping in. */
function LineExtras({ lineIndex, salt, polaroids, frameVh, delayMs }: { lineIndex: number; salt: number; polaroids: number; frameVh: number; delayMs: number }) {
  const cover = useCoverUrl();
  const rng = mulberry32(Math.imul(lineIndex + 1, 0x9e3779b1) ^ salt);
  const spots = [
    [-0.42, -0.3],
    [0.36, -0.36],
    [0.4, 0.28],
    [-0.46, 0.24],
  ] as const;
  const start = Math.floor(rng() * spots.length);
  const angle = -30 + rng() * 22;
  return (
    <div className="lv-ring-center">
      <span className="lv-ring-comet" style={{ rotate: `${angle.toFixed(1)}deg`, marginLeft: `${-frameVh * 0.75}vh`, ["--lv-comet-run" as string]: `${frameVh * 1.5}vh` }}>
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="lv-ring-dot lv-enter" style={{ animationDelay: `${Math.round(delayMs * 0.4) + 120 + i * 22}ms`, scale: `${1 - i * 0.07}`, background: mix(RING, PAPER, 60) }} />
        ))}
      </span>
      {cover !== null &&
        Array.from({ length: polaroids }, (_, i) => {
          const [x, y] = spots[(start + i * 2) % spots.length]!;
          return (
            <span
              key={i}
              className="lv-ring-polaroid lv-enter"
              style={{ left: `${x * frameVh}vh`, top: `${y * frameVh}vh`, rotate: `${((rng() - 0.5) * 30).toFixed(1)}deg`, animationDelay: `${Math.round(delayMs + 180 + i * 160 + rng() * 120)}ms` }}
            >
              <span className="lv-ring-polaroid-float">
                <img src={cover} alt="" draggable={false} />
              </span>
            </span>
          );
        })}
    </div>
  );
}

function Credit() {
  const track = useTrack();
  if (track === null) return null;
  return (
    <div className="lv-ring-credit" style={{ color: alpha(PAPER, 45) }}>
      {track.artist} — {track.title}
    </div>
  );
}
