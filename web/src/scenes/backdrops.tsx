// Original backgrounds for the camera scenes (RingLyric, FlyType): no space, no stars. All are
// song-colored (palette roles), dark enough for white text, and move only with transform /
// opacity loops whose phase comes from the song position (t0), so both screens agree and a pause
// freezes them. 2D layers sit behind the 3D stage; FloatingShapes and NeonFrame live inside a
// preserve-3d world, so the camera's moves give them parallax.

import { useId, useMemo } from "react";
import { mulberry32 } from "../lib/prng";
import { alpha, between, DEEP, GLOW_A, GLOW_B, INK, mix, PAPER, PRIMARY } from "./palette";
import { phaseDelay } from "./shared";
import "./backdrops.css";

export type BackdropKind = "silk" | "ribbons" | "waves" | "stripes" | "dots" | "prism";
export const BACKDROPS: readonly BackdropKind[] = ["silk", "ribbons", "waves", "stripes", "dots", "prism"];

/** Dark song-colored base under every backdrop. */
export const BASE = `linear-gradient(160deg, ${mix(DEEP, INK, 42)} 0%, ${mix(DEEP, INK, 18)} 55%, ${INK} 100%)`;

interface LoopProps {
  seed: number;
  t0: number; // song position at mount (loop phase)
}

const loop = (t0: number, ms: number) => ({ animationDuration: `${ms}ms`, animationDelay: phaseDelay(t0, ms * 2) });

/** Big soft color blobs drifting under a slow sheen band, like light through silk. */
export function Silk({ seed, t0 }: LoopProps) {
  const blobs = useMemo(() => {
    const rng = mulberry32(seed ^ 0x51ed270b);
    const colors = [GLOW_A, GLOW_B, PRIMARY];
    return colors.map((color, i) => ({
      color,
      x: 15 + rng() * 70,
      y: 15 + rng() * 70,
      size: 70 + rng() * 50,
      ms: Math.round(17000 + i * 6000 + rng() * 4000),
      dx: (rng() - 0.5) * 40,
      dy: (rng() - 0.5) * 30,
    }));
  }, [seed]);
  return (
    <div className="lv-bd" aria-hidden="true">
      {blobs.map((b, i) => (
        <span
          key={i}
          className="lv-bd-blob"
          style={{
            left: `${b.x.toFixed(1)}%`,
            top: `${b.y.toFixed(1)}%`,
            width: `${b.size.toFixed(1)}vmax`,
            height: `${b.size.toFixed(1)}vmax`,
            background: `radial-gradient(circle, ${alpha(b.color, 55)} 0%, ${alpha(b.color, 22)} 38%, transparent 68%)`,
            ["--lv-dx" as string]: `${b.dx.toFixed(1)}vw`,
            ["--lv-dy" as string]: `${b.dy.toFixed(1)}vh`,
            ...loop(t0, b.ms),
          }}
        />
      ))}
      <span className="lv-bd-sheen" style={{ background: `linear-gradient(100deg, transparent 35%, ${alpha(PAPER, 9)} 47%, ${alpha(PAPER, 16)} 50%, ${alpha(PAPER, 9)} 53%, transparent 65%)`, ...loop(t0, 14000) }} />
    </div>
  );
}

/** A periodic wave path across 400 x 100 (4 periods), so sliding it by half loops seamlessly. */
function wavePath(level: number, amp: number, fill: boolean): string {
  let d = `M0,${level}`;
  for (let k = 0; k < 8; k++) d += ` Q${k * 50 + 25},${level + (k % 2 === 0 ? -amp : amp)} ${(k + 1) * 50},${level}`;
  return fill ? `${d} L400,100 L0,100 Z` : d;
}

/** Wide silk ribbons flowing sideways, each with its own gradient and speed. */
export function Ribbons({ seed, t0 }: LoopProps) {
  const id = useId();
  const ribbons = useMemo(() => {
    const rng = mulberry32(seed ^ 0x2545f491);
    return [GLOW_A, GLOW_B, mix(GLOW_A, PAPER, 60)].map((color, i) => ({
      color,
      top: 18 + i * 22 + rng() * 10,
      amp: 10 + rng() * 14,
      width: 7 + rng() * 9,
      ms: Math.round(16000 + rng() * 14000),
      tilt: (rng() - 0.5) * 16,
      reverse: rng() < 0.5,
    }));
  }, [seed]);
  return (
    <div className="lv-bd" aria-hidden="true">
      <span className="lv-bd-glow" style={{ background: `radial-gradient(ellipse 70% 55% at 50% 50%, ${alpha(between(GLOW_A, GLOW_B), 30)}, transparent 70%)` }} />
      {ribbons.map((r, i) => (
        <span key={i} className="lv-bd-ribbon" style={{ top: `${r.top.toFixed(1)}%`, rotate: `${r.tilt.toFixed(1)}deg` }}>
          <svg
            className="lv-bd-slide"
            viewBox="0 0 400 100"
            preserveAspectRatio="none"
            style={{ animationDuration: `${r.ms}ms`, animationDelay: phaseDelay(t0, r.ms), animationDirection: r.reverse ? "reverse" : "normal" }}
          >
            <defs>
              <linearGradient id={`${id}-r${i}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor={r.color} stopOpacity="0.15" />
                <stop offset="0.5" stopColor={r.color} stopOpacity="0.7" />
                <stop offset="1" stopColor={r.color} stopOpacity="0.15" />
              </linearGradient>
            </defs>
            <path d={wavePath(50, r.amp, false)} fill="none" stroke={`url(#${id}-r${i})`} strokeWidth={r.width} strokeLinecap="round" />
            <path d={wavePath(50 + r.width * 0.25, r.amp, false)} fill="none" stroke={PAPER} strokeOpacity="0.22" strokeWidth="0.6" />
          </svg>
        </span>
      ))}
    </div>
  );
}

/** Layered paper waves rising from the bottom, sliding at different speeds (parallax). */
export function Waves({ seed, t0 }: LoopProps) {
  const layers = useMemo(() => {
    const rng = mulberry32(seed ^ 0x68e31da4);
    return [0, 1, 2, 3].map((i) => ({
      color: [mix(GLOW_B, INK, 58), mix(GLOW_A, INK, 50), mix(between(GLOW_A, GLOW_B), INK, 40), mix(GLOW_A, PAPER, 82)][i] ?? DEEP,
      height: 34 - i * 6,
      amp: 12 + rng() * 10,
      ms: Math.round(26000 - i * 5000 + rng() * 3000),
      opacity: i === 3 ? 0.35 : 0.92,
    }));
  }, [seed]);
  return (
    <div className="lv-bd" aria-hidden="true">
      <span className="lv-bd-glow" style={{ background: `radial-gradient(ellipse 80% 50% at 50% 100%, ${alpha(GLOW_A, 38)}, transparent 70%)` }} />
      {layers.map((l, i) => (
        <span key={i} className="lv-bd-wave" style={{ height: `${l.height}vh`, opacity: l.opacity }}>
          <svg className="lv-bd-slide" viewBox="0 0 400 100" preserveAspectRatio="none" style={{ animationDuration: `${l.ms}ms`, animationDelay: phaseDelay(t0, l.ms), animationDirection: i % 2 === 0 ? "normal" : "reverse" }}>
            <path d={wavePath(30, l.amp, true)} fill={l.color} />
          </svg>
        </span>
      ))}
    </div>
  );
}

/** Bold diagonal stripes gliding along, under a slow light. Kinetic poster energy. */
export function Stripes({ seed, t0 }: LoopProps) {
  const tilt = useMemo(() => (mulberry32(seed ^ 0x7feb352d)() < 0.5 ? -1 : 1), [seed]);
  const a = mix(PRIMARY, INK, 52);
  const b = mix(DEEP, INK, 30);
  return (
    <div className="lv-bd" aria-hidden="true">
      <span
        className="lv-bd-stripes"
        style={{ background: `repeating-linear-gradient(${tilt * 45}deg, ${a} 0 6vh, ${b} 6vh 12vh)`, ["--lv-run" as string]: `${tilt * -16.97}vh`, animationDuration: "2400ms", animationDelay: phaseDelay(t0, 2400) }}
      />
      <span className="lv-bd-glow" style={{ background: `radial-gradient(ellipse 60% 70% at 50% 50%, ${alpha(GLOW_A, 34)}, transparent 72%), linear-gradient(180deg, ${alpha(INK, 55)}, transparent 30%, transparent 70%, ${alpha(INK, 55)})` }} />
    </div>
  );
}

/** Pop-art halftone dots breathing under a wandering spotlight. */
export function Dots({ seed, t0 }: LoopProps) {
  const rng = mulberry32(seed ^ 0x1656667b);
  const spot = { x: (rng() - 0.5) * 40, y: (rng() - 0.5) * 30 };
  return (
    <div className="lv-bd" aria-hidden="true">
      <span className="lv-bd-dots" style={{ backgroundImage: `radial-gradient(circle, ${alpha(GLOW_B, 55)} 0 26%, transparent 30%)`, ...loop(t0, 9000) }} />
      <span
        className="lv-bd-spot"
        style={{
          background: `radial-gradient(circle, ${alpha(GLOW_A, 50)} 0%, ${alpha(GLOW_A, 18)} 35%, transparent 65%)`,
          ["--lv-dx" as string]: `${spot.x.toFixed(1)}vw`,
          ["--lv-dy" as string]: `${spot.y.toFixed(1)}vh`,
          ...loop(t0, 12000),
        }}
      />
      <span className="lv-bd-glow" style={{ background: `radial-gradient(ellipse 75% 75% at 50% 50%, transparent 40%, ${alpha(INK, 80)} 100%)` }} />
    </div>
  );
}

const SHAPES = {
  triangle: "50,4 96,88 4,88",
  square: "8,8 92,8 92,92 8,92",
  diamond: "50,2 98,50 50,98 2,50",
  hexagon: "27,5 73,5 96,50 73,95 27,95 4,50",
  octagon: "30,3 70,3 97,30 97,70 70,97 30,97 3,70 3,30",
} as const;
export type ShapeName = keyof typeof SHAPES;
const SHAPE_NAMES = Object.keys(SHAPES) as ShapeName[];
export const shapeAt = (seed: number): ShapeName => SHAPE_NAMES[seed % SHAPE_NAMES.length] ?? "hexagon";

/** Translucent glass tiles drifting and turning slowly (2D). */
export function Prism({ seed, t0 }: LoopProps) {
  const id = useId();
  const tiles = useMemo(() => {
    const rng = mulberry32(seed ^ 0x3c6ef372);
    return Array.from({ length: 11 }, (_, i) => ({
      shape: SHAPE_NAMES[Math.floor(rng() * SHAPE_NAMES.length)] ?? "square",
      x: rng() * 100,
      y: rng() * 100,
      size: 8 + rng() * 22,
      turn: rng() * 360,
      ms: Math.round(16000 + rng() * 16000),
      color: i % 2 === 0 ? GLOW_A : GLOW_B,
    }));
  }, [seed]);
  return (
    <div className="lv-bd" aria-hidden="true">
      <span className="lv-bd-glow" style={{ background: `radial-gradient(ellipse 65% 60% at 50% 50%, ${alpha(GLOW_B, 26)}, transparent 72%)` }} />
      {tiles.map((t, i) => (
        <span
          key={i}
          className="lv-bd-tile"
          style={{ left: `${t.x.toFixed(1)}%`, top: `${t.y.toFixed(1)}%`, width: `${t.size.toFixed(1)}vh`, height: `${t.size.toFixed(1)}vh`, rotate: `${t.turn.toFixed(0)}deg`, ...loop(t0, t.ms) }}
        >
          <svg viewBox="0 0 100 100">
            <defs>
              <linearGradient id={`${id}-t${i}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor={PAPER} stopOpacity="0.28" />
                <stop offset="0.45" stopColor={t.color} stopOpacity="0.2" />
                <stop offset="1" stopColor={t.color} stopOpacity="0.04" />
              </linearGradient>
            </defs>
            <polygon points={SHAPES[t.shape]} fill={`url(#${id}-t${i})`} stroke={t.color} strokeOpacity="0.55" strokeWidth="1.2" />
          </svg>
        </span>
      ))}
    </div>
  );
}

/** The backdrop of a kind. */
export function Backdrop({ kind, seed, t0 }: LoopProps & { kind: BackdropKind }) {
  switch (kind) {
    case "silk":
      return <Silk seed={seed} t0={t0} />;
    case "ribbons":
      return <Ribbons seed={seed} t0={t0} />;
    case "waves":
      return <Waves seed={seed} t0={t0} />;
    case "stripes":
      return <Stripes seed={seed} t0={t0} />;
    case "dots":
      return <Dots seed={seed} t0={t0} />;
    case "prism":
      return <Prism seed={seed} t0={t0} />;
  }
}

interface ShapesProps {
  seed: number;
  count: number;
  spread: number; // vh: half width / height of the field around the world origin
  depth: [number, number]; // z range, vh (negative = behind)
  color: string;
}

/** Outline shapes floating in the 3D world (inside a preserve-3d parent), turning slowly. */
export function FloatingShapes({ seed, count, spread, depth, color }: ShapesProps) {
  const shapes = useMemo(() => {
    const rng = mulberry32(seed ^ 0x6a09e667);
    return Array.from({ length: count }, () => {
      const side = rng() < 0.5 ? -1 : 1;
      return {
        shape: SHAPE_NAMES[Math.floor(rng() * SHAPE_NAMES.length)] ?? "triangle",
        x: side * (0.45 + rng() * 0.75) * spread,
        y: (rng() - 0.5) * 1.6 * spread,
        z: depth[0] + rng() * (depth[1] - depth[0]),
        size: 5 + rng() * 12,
        rx: (rng() - 0.5) * 70,
        ry: (rng() - 0.5) * 70,
        ms: Math.round(9000 + rng() * 9000),
        solid: rng() < 0.35,
      };
    });
  }, [seed, count, spread, depth]);
  return (
    <>
      {shapes.map((s, i) => (
        <span
          key={i}
          className="lv-bd-float"
          style={{ width: `${s.size.toFixed(1)}vh`, height: `${s.size.toFixed(1)}vh`, transform: `translate3d(${s.x.toFixed(1)}vh, ${s.y.toFixed(1)}vh, ${s.z.toFixed(1)}vh) rotateX(${s.rx.toFixed(0)}deg) rotateY(${s.ry.toFixed(0)}deg)` }}
        >
          <svg viewBox="0 0 100 100" className="lv-bd-spin" style={{ animationDuration: `${s.ms}ms`, animationDirection: i % 2 === 0 ? "normal" : "reverse" }}>
            <polygon points={SHAPES[s.shape]} fill={s.solid ? alpha(color, 16) : "none"} stroke={color} strokeOpacity="0.75" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
        </span>
      ))}
    </>
  );
}

/** A neon outline (hexagon, diamond, ...) around the block: a wide soft stroke and a bright core. */
export function NeonFrame({ shape, sizeVh, color, z }: { shape: ShapeName; sizeVh: number; color: string; z: number }) {
  return (
    <span className="lv-bd-neon" style={{ width: `${sizeVh}vh`, height: `${sizeVh}vh`, transform: `translateZ(${z}vh)` }}>
      <svg viewBox="-4 -4 108 108">
        <polygon points={SHAPES[shape]} fill="none" stroke={color} strokeOpacity="0.18" strokeWidth="5" strokeLinejoin="round" />
        <polygon points={SHAPES[shape]} fill="none" stroke={color} strokeOpacity="0.45" strokeWidth="2" strokeLinejoin="round" />
        <polygon points={SHAPES[shape]} fill="none" stroke={mix(color, PAPER, 35)} strokeWidth="0.6" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
