// PosterStack's column (reference video "3D lyrics" poster edit): every sung word of the block is
// a row of a tall poster stack. Content words are big extruded condensed capitals set to the
// column width; short words are small italic serif capitals, pushed to the left or right edge.
// Pure and seeded: the same block gives the same column on both screens.

import { mulberry32 } from "../../lib/prng";
import type { TimedLine, TimedWord } from "../../lib/timing";
import { textEm } from "../metrics";

export interface Row {
  word: TimedWord;
  line: number; // TimedLine.index
  k: number; // word index in its line
  last: boolean; // last word of its line
  italic: boolean;
  text: string; // in capitals
  size: number; // vh font size
  width: number; // vh
  x: number; // vh: row center from the column axis
  y: number; // vh: row center from the column top
  tinted: boolean; // bold rows alternate: in the section color or white
}

/** Width of capitals in Times New Roman italic, in em (rough, a little generous). */
export function serifEm(text: string): number {
  let w = 0;
  for (const c of text.toUpperCase()) {
    if (c === " ") w += 0.25;
    else if ("IJ'.,!:;|".includes(c)) w += 0.36;
    else if (c === "M" || c === "W") w += 0.9;
    else w += 0.68;
  }
  return Math.max(0.5, w);
}

const BOLD_LH = 0.9; // line box of a capital row, in em (Anton capitals ~0.74em tall)
const SERIF_LH = 0.95;

export function buildColumn(lines: readonly TimedLine[], from: number, to: number, seed: number, colW: number): Row[] {
  const rng = mulberry32(seed ^ 0x3b9ac9ff);
  const rows: Row[] = [];
  let y = 0;
  let side = rng() < 0.5 ? -1 : 1;
  let bold = 0;
  for (let l = from; l <= to; l++) {
    const line = lines[l];
    if (line === undefined) continue;
    if (rows.length > 0) y += colW * 0.06; // a little air between lines
    line.words.forEach((word, k) => {
      const text = word.text.toUpperCase();
      const letters = text.replace(/[^\p{L}\p{N}]/gu, "").length;
      const italic = letters <= 3 || (letters <= 5 && rng() < 0.3);
      let size: number;
      let width: number;
      let x = 0;
      if (italic) {
        size = Math.min(colW * 0.2, (colW * 0.5) / serifEm(text));
        width = serifEm(text) * size;
        side = -side;
        x = (side * (colW - width)) / 2;
      } else {
        size = Math.min(colW * 0.46, colW / Math.max(0.6, textEm(text, "condensed")));
        width = textEm(text, "condensed") * size;
        bold++;
      }
      const h = size * (italic ? SERIF_LH : BOLD_LH);
      y += h / 2;
      rows.push({ word, line: line.index, k, last: k === line.words.length - 1, italic, text, size, width, x, y, tinted: !italic && bold % 2 === 0 });
      y += h / 2;
    });
  }
  return rows;
}

export interface Framing {
  zoom: number; // vh toward the row
  swing: number; // 0..1: how hard the camera turns round the column
}

/** Camera on a row (same function list every time, so the CSS transition flies it). */
export function posterCamera(row: Row, seed: number, framing: Framing): string {
  const rng = mulberry32(seed ^ Math.imul((row.word.start | 0) + 7, 0x9e3779b1));
  const side = (row.k + (row.line & 1)) % 2 === 0 ? -1 : 1;
  const z = framing.zoom + Math.max(-10, Math.min(22, (16 - row.size) * 1.3)) + (row.italic ? 10 : 0);
  const rx = 9 + rng() * 7; // from a little below: the tops and the extruded sides show
  const ry = side * (8 + rng() * 16) * framing.swing;
  const rz = (rng() - 0.5) * 7;
  return cam(z, rx, ry, rz, row.x * 0.7, row.y);
}

/** Pulled far back to see the last lines of the column at once (the end of the block). */
export function overviewCamera(rows: readonly Row[], colW: number): string {
  const top = rows[0]?.y ?? 0;
  const bottom = rows[rows.length - 1]?.y ?? 0;
  const h = bottom - top + colW * 0.5;
  const z = Math.max(-260, 110 * (1 - h / 78));
  return cam(z, 6, 20, -3, 0, (top + bottom) / 2);
}

const cam = (z: number, rx: number, ry: number, rz: number, x: number, y: number): string =>
  `translate3d(0, 0, ${z.toFixed(2)}vh) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) translate3d(${(-x).toFixed(2)}vh, ${(-y).toFixed(2)}vh, 0)`;
