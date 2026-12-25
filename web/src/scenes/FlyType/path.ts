// FlyType's camera path (reference video 1 and its render: an Alight Motion 3D camera on a Null
// Object rig). The block's words are set out in 3D space one after another, and the camera flies
// from word to word. Inside a line the words follow one pattern: a row the camera whip-pans along,
// a stack it tilts down (the lower word in the accent color), a zoom-through (the next word stands
// right behind the current one, the camera flies through its letters), or a zigzag. Between lines
// the camera turns (rolls 90 degrees, dives, drops or swings round a corner). Pure and seeded: the
// same block gives the same flight on both screens.

import { mulberry32 } from "../../lib/prng";
import type { TimedLine, TimedWord } from "../../lib/timing";
import { textEm } from "../metrics";

export type Entry = "type" | "track" | "drop" | "flip";
type Pattern = "row" | "stack" | "through" | "zigzag";
type Turn = "roll" | "dive" | "drop" | "swing";

export interface FlyWord {
  word: TimedWord;
  line: number; // the line's index in the song (TimedLine.index)
  first: boolean; // first word of its line
  x: number; // vh, world position of the word's center
  y: number;
  z: number;
  rz: number; // deg: the word's roll in the world
  ry: number; // deg: its own small yaw
  size: number; // vh font size
  width: number; // vh
  entry: Entry;
  curved: boolean; // letters bent round a cylinder
  reflect: boolean; // mirror image below
  accent: boolean; // the lower word of a stack: smaller, in the glow color
  moveMs: number; // camera flight time to this word
}

const PATTERNS: readonly Pattern[] = ["row", "stack", "through", "zigzag", "through", "row"];
const TURNS: readonly Turn[] = ["roll", "dive", "drop", "swing"];
const pick = <T,>(list: readonly T[], r: number): T => list[Math.floor(r * list.length) % list.length] as T;

export function buildPath(lines: readonly TimedLine[], from: number, to: number, seed: number): FlyWord[] {
  const rng = mulberry32(seed ^ 0x6c8e9cf5);
  const path: FlyWord[] = [];
  let x = 0;
  let y = 0;
  let z = 0;
  let rz = 0;
  let side = 1;
  for (let l = from; l <= to; l++) {
    const line = lines[l];
    if (line === undefined) continue;
    const pattern = pick(PATTERNS, rng());
    line.words.forEach((word, k) => {
      const accent = pattern === "stack" && k % 2 === 1;
      const size = Math.min(23, 96 / Math.max(1.2, textEm(word.text))) * (accent ? 0.72 : 1); // x1.3 on main (camera closer)
      const width = textEm(word.text) * size;
      const prev = path[path.length - 1];
      let dx = 0;
      let dy = 0;
      let dz = 0;
      let moveMs = 400;
      if (prev !== undefined && k === 0) {
        // Between lines: the camera turns.
        moveMs = 640;
        const turn = pick(TURNS, rng());
        side = rng() < 0.5 ? -1 : 1;
        if (turn === "roll") {
          rz += side * 90;
          dy = (prev.size + size) * 0.95;
        } else if (turn === "dive") {
          dz = -150;
          dx = (rng() - 0.5) * 30;
          rz += side * 14;
        } else if (turn === "drop") {
          dy = (prev.size + size) * 1.7;
          rz += side * 10;
        } else {
          dx = prev.width / 2 + width / 2 + 40;
          dz = -60;
          rz += side * 6;
        }
      } else if (prev !== undefined) {
        if (pattern === "row") {
          // Whip pan: quick, sideways, blurred.
          dx = prev.width / 2 + width / 2 + size * 0.45;
          dy = (rng() - 0.5) * size * 0.4;
          dz = (rng() - 0.5) * 18;
          moveMs = 340;
        } else if (pattern === "stack") {
          dy = prev.size * 0.62 + size * 0.62 + size * 0.12;
          dx = (rng() - 0.5) * Math.max(prev.width, width) * 0.5;
        } else if (pattern === "through") {
          // Zoom-through: straight on through the current word's letters to the next one.
          dz = -(105 + rng() * 30);
          dx = (rng() - 0.5) * 10;
          dy = (rng() - 0.5) * 8;
          rz += (rng() - 0.5) * 24;
          moveMs = 480;
        } else {
          side = -side;
          dx = side * (prev.width / 2 + width / 2) * 0.55;
          dy = (prev.size + size) * 0.58;
        }
      }
      const a = (rz * Math.PI) / 180;
      x += dx * Math.cos(a) - dy * Math.sin(a);
      y += dx * Math.sin(a) + dy * Math.cos(a);
      z += dz;
      const r = rng();
      const entry: Entry = r < 0.4 ? "type" : r < 0.62 ? "track" : r < 0.86 ? "drop" : "flip";
      path.push({
        word,
        line: line.index,
        first: k === 0,
        x,
        y,
        z,
        rz,
        ry: (rng() - 0.5) * 18,
        size,
        width,
        entry,
        curved: word.text.length >= 5 && entry !== "flip" && rng() < 0.24,
        reflect: (entry === "track" || entry === "flip") && rng() < 0.35,
        accent,
        moveMs,
      });
    });
  }
  return path;
}

export interface Framing {
  back: number; // vh: how far the camera stands back from the word (0 = the word at its size)
  offset: number; // vh: seeded off-center framing
  creep: number; // vh: how far the sung word drifts toward the camera while it is held (dolly-in)
}

/** Camera aimed at a word (same function list for every word, so a transition flies it). */
export function flyCamera(fw: FlyWord | undefined, framing: Framing, seed: number): string {
  if (fw === undefined) return "translate3d(0, 0, 0) rotateY(0deg) rotateZ(0deg) translate3d(0, 0, 0)";
  const rng = mulberry32(seed ^ Math.imul(fw.word.start | 0, 0x9e3779b1));
  const ox = (rng() - 0.5) * framing.offset;
  const oy = (rng() - 0.5) * framing.offset * 0.6;
  return `translate3d(${ox.toFixed(2)}vh, ${oy.toFixed(2)}vh, ${(-framing.back).toFixed(1)}vh) rotateY(${(-fw.ry * 0.6).toFixed(2)}deg) rotateZ(${(-fw.rz).toFixed(2)}deg) translate3d(${(-fw.x).toFixed(2)}vh, ${(-fw.y).toFixed(2)}vh, ${(-fw.z).toFixed(2)}vh)`;
}

/** How hard the camera moved to reach `fw` (for the motion-blur pulse): 0..1. */
export function moveAmount(prev: FlyWord | undefined, fw: FlyWord | undefined): number {
  if (prev === undefined || fw === undefined) return 0;
  const d = Math.hypot(fw.x - prev.x, fw.y - prev.y, fw.z - prev.z) + Math.abs(fw.rz - prev.rz) * 0.8;
  return Math.min(1, d / 160);
}
