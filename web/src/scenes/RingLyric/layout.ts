import { textEm } from "../metrics";

// Kinetic-typography block layout for RingLyric: the line's words are broken into short rows of
// heavy condensed capitals, and every row is sized so all rows have the same width (a justified
// block, like a poster). Pure: the same line gives the same block on both screens.

export interface BlockRow {
  words: number[]; // indices into the line's words
  size: number; // font size, in the same unit as `width`
}

const GAP_EM = 0.24; // the row's word gap (styles.css), as wide as an Anton space
const MAX_ROWS = 7;
const LINE_HEIGHT = 0.94; // row pitch, in em of that row (styles.css)
const CAP = 1.5; // a row may be at most this much bigger than the median row (no giant "OK")

function rowEm(texts: readonly string[], words: readonly number[]): number {
  const letters = words.reduce((sum, i) => sum + textEm(texts[i] ?? "", "condensed"), 0);
  return letters + Math.max(0, words.length - 1) * GAP_EM;
}

/** Greedy rows of at most `target` characters (a longer single word gets its own row). */
function breakRows(texts: readonly string[], target: number): number[][] {
  const rows: number[][] = [];
  let row: number[] = [];
  let length = 0;
  texts.forEach((text, i) => {
    const next = row.length === 0 ? text.length : length + 1 + text.length;
    if (row.length > 0 && next > target) {
      rows.push(row);
      row = [i];
      length = text.length;
    } else {
      row.push(i);
      length = next;
    }
  });
  if (row.length > 0) rows.push(row);
  return rows;
}

function sizeRows(texts: readonly string[], rows: number[][], width: number, maxHeight: number): BlockRow[] {
  const natural = rows.map((r) => width / Math.max(0.5, rowEm(texts, r)));
  const sorted = [...natural].sort((a, b) => a - b);
  const median = sorted[Math.floor((sorted.length - 1) / 2)] ?? natural[0] ?? 1; // lower median
  const sizes = natural.map((s) => Math.min(s, median * CAP));
  const height = sizes.reduce((sum, s) => sum + s * LINE_HEIGHT, 0);
  const shrink = height > maxHeight ? maxHeight / height : 1;
  return rows.map((words, i) => ({ words, size: (sizes[i] ?? 1) * shrink }));
}

/** Area the block covers: its widest row times its height (bigger = fills the box better). */
function coverage(texts: readonly string[], rows: readonly BlockRow[]): number {
  const wide = rows.reduce((max, r) => Math.max(max, rowEm(texts, r.words) * r.size), 0);
  const tall = rows.reduce((sum, r) => sum + r.size * LINE_HEIGHT, 0);
  return wide * tall;
}

/**
 * Rows for `texts` filling a block `width` wide and at most `maxHeight` tall (any one unit, e.g.
 * vh): every row length is tried and the layout covering the box best wins, so short lines get
 * big rows of a word or two and long ones a dense poster of up to MAX_ROWS rows.
 */
export function blockRows(texts: readonly string[], width: number, maxHeight: number): BlockRow[] {
  if (texts.length === 0) return [];
  const total = texts.reduce((sum, t) => sum + t.length, 0) + texts.length - 1;
  const longest = texts.reduce((max, t) => Math.max(max, t.length), 1);
  let best: BlockRow[] = [];
  let bestScore = -1;
  for (let target = longest; target <= total; target++) {
    const rows = breakRows(texts, target);
    if (rows.length > MAX_ROWS) continue;
    const sized = sizeRows(texts, rows, width, maxHeight);
    const score = coverage(texts, sized);
    if (score > bestScore * 1.001) {
      best = sized;
      bestScore = score;
    }
    if (rows.length === 1) break;
  }
  return best.length > 0 ? best : sizeRows(texts, breakRows(texts, total), width, maxHeight);
}

/** Where a word sits in the block: its center relative to the block center, and its row size. */
export interface WordSpot {
  x: number;
  y: number;
  size: number;
}

/**
 * Centers of every word (same unit as the rows), from the same widths the rows were sized with:
 * rows are centered, words separated by the row gap. The camera aims at these.
 */
export function wordSpots(texts: readonly string[], rows: readonly BlockRow[]): WordSpot[] {
  const spots: WordSpot[] = texts.map(() => ({ x: 0, y: 0, size: 1 }));
  const height = rows.reduce((sum, r) => sum + r.size * LINE_HEIGHT, 0);
  let top = -height / 2;
  for (const row of rows) {
    const pitch = row.size * LINE_HEIGHT;
    let left = -(rowEm(texts, row.words) * row.size) / 2;
    for (const i of row.words) {
      const width = textEm(texts[i] ?? "", "condensed") * row.size;
      spots[i] = { x: left + width / 2, y: top + pitch / 2, size: row.size };
      left += width + GAP_EM * row.size;
    }
    top += pitch;
  }
  return spots;
}
