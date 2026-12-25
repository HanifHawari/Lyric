// The RingLyric camera (reference video 2). Every line has its own station in one shared 3D world
// (a block of capitals in a neon frame, far from the others, turned a little). Inside a line the
// camera tracks the sung word: close on the first word, pulled back and orbiting a little in the
// middle, pushing in on the last one. When the line is done the same camera flies through empty
// space to the next line's station (3D camera fly-through with a whip pan, like a camera parented
// to a Null Object in After Effects / Alight Motion). Pure: the same word gives the same camera on
// both screens. The result is the camera rig's CSS transform, always with the same function list,
// so a CSS transition interpolates each part (smooth swing, dolly and travel).

import { mulberry32 } from "../../lib/prng";
import type { WordSpot } from "./layout";

export interface Framing {
  follow: number; // 0..1: how far the camera centers the sung word (1 = dead center)
  zoom: number; // extra push toward the block, vh
}

/** Where a line's block stands in the world (vh, degrees). */
export interface Station {
  x: number;
  y: number;
  z: number;
  yaw: number;
  roll: number;
}

const TILT = -8; // the block leans up to the right, like the reference
const STEP_X = 115; // vh between stations, sideways
const STEP_Z = 150; // and forward

/** Line n's station: alternating left/right, up/down a bit, always further ahead. */
export function stationOf(n: number, salt: number): Station {
  const rng = mulberry32(Math.imul(n + 1, 0x9e3779b1) ^ salt);
  const side = (n + (salt & 1)) % 2 === 0 ? -1 : 1;
  return {
    x: side * STEP_X * (0.8 + rng() * 0.4),
    y: (rng() - 0.5) * 70,
    z: -n * STEP_Z,
    yaw: -side * (16 + rng() * 12), // turned toward the way the camera comes in
    roll: (rng() - 0.5) * 14,
  };
}

/** The station's own placement (on the line's world element). */
export function stationTransform(st: Station): string {
  return `translate3d(${st.x.toFixed(2)}vh, ${st.y.toFixed(2)}vh, ${st.z.toFixed(2)}vh) rotateY(${st.yaw.toFixed(2)}deg) rotateZ(${st.roll.toFixed(2)}deg)`;
}

export function ringCamera(spots: readonly WordSpot[], i: number, seed: number, framing: Framing, st: Station): string {
  const spot = spots[i] ?? { x: 0, y: 0, size: 14 };
  const n = spots.length;
  const rng = mulberry32(seed ^ Math.imul(i + 1, 0x85ebca6b));
  const last = n > 1 && i === n - 1;
  const base = i === 0 ? 22 : last ? 30 : 7 + rng() * 9;
  const small = Math.max(-6, Math.min(12, (14 - spot.size) * 1.1)); // small rows: come closer
  const z = base + small + framing.zoom;
  const side = i % 2 === 0 ? -1 : 1;
  const rx = 7 + (rng() - 0.5) * 8;
  const ry = side * (5 + rng() * 9) - 7;
  const rz = TILT + (rng() - 0.5) * 6;
  const x = -spot.x * framing.follow;
  const y = -spot.y * framing.follow;
  return (
    `translate3d(0, 0, ${z.toFixed(2)}vh) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) ` +
    `translate3d(${x.toFixed(2)}vh, ${y.toFixed(2)}vh, 0) rotateZ(${(-st.roll).toFixed(2)}deg) rotateY(${(-st.yaw).toFixed(2)}deg) ` +
    `translate3d(${(-st.x).toFixed(2)}vh, ${(-st.y).toFixed(2)}vh, ${(-st.z).toFixed(2)}vh)`
  );
}

/** Shuffled reveal order of a word's letters (the chrome lights them in a random order). */
export function revealOrder(length: number, seed: number): number[] {
  const order = Array.from({ length }, (_, k) => k);
  const rng = mulberry32(seed ^ 0x27d4eb2f);
  for (let k = length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [order[k], order[j]] = [order[j] ?? 0, order[k] ?? 0];
  }
  return order;
}
