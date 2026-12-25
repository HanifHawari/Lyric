// A glowing heart that pops in beside the block on some lines and, on some of those, cracks in two
// and falls apart before the line ends (reference video 2). Two halves of one heart, cut along a
// zigzag: they sit together until the break.

import { useId } from "react";
import { alpha, INK, mix, PAPER } from "../palette";
import { RING } from "./colors";

const HEART = "M50 88 C20 65 0 46 0 26 C0 10 12 0 26 0 C37 0 45 6 50 15 C55 6 63 0 74 0 C88 0 100 10 100 26 C100 46 80 65 50 88 Z";
const LEFT = "0,0 52,0 50,15 57,33 45,50 56,66 50,92 0,92";
const RIGHT = "52,0 100,0 100,92 50,92 56,66 45,50 57,33 50,15";

interface HeartProps {
  x: number; // vh from the world origin
  y: number;
  z: number;
  sizeVh: number;
  breakAtMs: number | null; // when it cracks, from mount; null: it stays whole
}

export function Heart({ x, y, z, sizeVh, breakAtMs }: HeartProps) {
  const id = useId();
  const half = (side: "l" | "r") => (
    <span className={`lv-ring-heart-half is-${side}${breakAtMs === null ? "" : " is-breaking lv-enter"}`} style={breakAtMs === null ? undefined : { animationDelay: `${breakAtMs}ms` }}>
      <svg viewBox="0 0 100 92">
        <defs>
          <linearGradient id={`${id}-fill-${side}`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stopColor={mix(RING, PAPER, 45)} />
            <stop offset="0.5" stopColor={RING} />
            <stop offset="1" stopColor={mix(RING, INK, 30)} />
          </linearGradient>
          <clipPath id={`${id}-${side}`}>
            <polygon points={side === "l" ? LEFT : RIGHT} />
          </clipPath>
        </defs>
        <path d={HEART} fill={`url(#${id}-fill-${side})`} clipPath={`url(#${id}-${side})`} />
        <path d="M24 14 C16 15 10 21 10 29" fill="none" stroke={alpha(PAPER, 70)} strokeWidth="4" strokeLinecap="round" clipPath={`url(#${id}-${side})`} />
        <path d={HEART} fill="none" stroke={PAPER} strokeWidth="2.6" clipPath={`url(#${id}-${side})`} />
      </svg>
    </span>
  );
  return (
    <span className="lv-ring-heart" style={{ width: `${sizeVh}vh`, height: `${sizeVh * 0.92}vh`, transform: `translate3d(${x}vh, ${y}vh, ${z}vh) rotate(-8deg)` }}>
      <span className="lv-ring-heart-pop lv-enter">
        <span className="lv-ring-heart-glow" style={{ background: `radial-gradient(circle, ${alpha(RING, 45)} 0%, transparent 65%)` }} />
        {half("l")}
        {half("r")}
      </span>
    </span>
  );
}
