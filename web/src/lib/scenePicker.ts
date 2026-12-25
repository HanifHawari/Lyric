// Group lyric lines into blocks and pick a scene per block (PRD 7.4). Everything is derived
// from the track id and line timing, so the main and sub tabs agree without talking.

import { hashString, mulberry32 } from "./prng";
import type { TimedLine } from "./timing";

export const BLOCK_GAP_MS = 2500; // a silence longer than this starts a new block
const MIN_BLOCK_LINES = 4;
const MAX_BLOCK_LINES = 6;

export interface Block {
  index: number;
  firstLine: number; // inclusive, index into the timed lines
  lastLine: number; // inclusive
  seed: number; // deterministic per (track, block): colors, directions, flash or cut
  sceneIndex: number; // index into the scene registry
  run: number; // first block of the run showing this scene (a "long" scene spans two blocks)
}

export function blockSeed(trackId: string, blockIndex: number): number {
  return hashString(`${trackId}:${blockIndex}`);
}

/** A scene index from the seed that differs from `previous` (-1 = no previous block). */
export function pickSceneIndex(seed: number, sceneCount: number, previous: number): number {
  if (sceneCount <= 1) return 0;
  const rng = mulberry32(seed);
  const index = Math.floor(rng() * sceneCount);
  if (index !== previous) return index;
  return (index + 1 + Math.floor(rng() * (sceneCount - 1))) % sceneCount;
}

/** Scene of the first block: used for the title card palette before lyrics start. */
export function firstSceneIndex(trackId: string, sceneCount: number): number {
  return pickSceneIndex(blockSeed(trackId, 0), sceneCount, -1);
}

function maxLinesForBlock(trackId: string, blockIndex: number): number {
  const rng = mulberry32(hashString(`${trackId}:size:${blockIndex}`));
  return MIN_BLOCK_LINES + Math.floor(rng() * (MAX_BLOCK_LINES - MIN_BLOCK_LINES + 1));
}

function sungUntil(line: TimedLine): number {
  return line.words[line.words.length - 1]?.end ?? line.start;
}

/**
 * `longScenes`: registry indices of scenes shown twice as long. When one is picked, the next block
 * keeps it (same run: the stage does not remount it or play a transition), then picking resumes.
 */
export function buildBlocks(lines: readonly TimedLine[], trackId: string, sceneCount: number, longScenes: readonly number[] = []): Block[] {
  const blocks: Block[] = [];
  let firstLine = 0;
  let previousScene = -1;
  let maxLines = maxLinesForBlock(trackId, 0);

  const closeBlock = (lastLine: number) => {
    const index = blocks.length;
    const seed = blockSeed(trackId, index);
    const before = blocks[index - 1];
    const holds = before !== undefined && before.run === before.index && longScenes.includes(before.sceneIndex);
    const sceneIndex = holds ? before.sceneIndex : pickSceneIndex(seed, sceneCount, previousScene);
    blocks.push({ index, firstLine, lastLine, seed, sceneIndex, run: holds ? before.run : index });
    previousScene = sceneIndex;
    firstLine = lastLine + 1;
    maxLines = maxLinesForBlock(trackId, blocks.length);
  };

  lines.forEach((line, i) => {
    const next = lines[i + 1];
    if (next === undefined) {
      closeBlock(i);
      return;
    }
    const size = i - firstLine + 1;
    if (next.start - sungUntil(line) > BLOCK_GAP_MS || size >= maxLines) closeBlock(i);
  });
  return blocks;
}

/** lineToBlock[lineIndex] = block index. */
export function mapLinesToBlocks(blocks: readonly Block[], lineCount: number): number[] {
  const map = new Array<number>(lineCount).fill(0);
  for (const block of blocks) {
    for (let i = block.firstLine; i <= block.lastLine && i < lineCount; i++) map[i] = block.index;
  }
  return map;
}
