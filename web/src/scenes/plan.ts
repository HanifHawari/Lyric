// Which scene shows when: shared by the stage and the debug overlay so they never disagree.

import { config } from "../config";
import { type Block, buildBlocks, firstSceneIndex, mapLinesToBlocks } from "../lib/scenePicker";
import type { TimedLine } from "../lib/timing";
import { sceneIndexById, SCENES } from "./registry";
import type { SceneDef } from "./types";

export interface ScenePlan {
  blocks: Block[];
  lineToBlock: number[];
}

// Registry indices of the scenes that stay for two blocks.
const LONG_SCENES = SCENES.flatMap((scene, i) => (scene.long === true ? [i] : []));

export function planScenes(lines: readonly TimedLine[], trackId: string): ScenePlan {
  const blocks = buildBlocks(lines, trackId, SCENES.length, LONG_SCENES);
  return { blocks, lineToBlock: mapLinesToBlocks(blocks, lines.length) };
}

export function blockForLine(plan: ScenePlan, lineIndex: number): Block | undefined {
  const blockIndex = plan.lineToBlock[lineIndex];
  return blockIndex === undefined ? undefined : plan.blocks[blockIndex];
}

const forcedScene = sceneIndexById(config.scene); // ?scene=<id> preview, -1 = off

/** Final scene: picked index, or the ?scene= override, rotated by the N-key nudge. */
export function resolveScene(pickedIndex: number, nudge: number): SceneDef {
  const base = forcedScene >= 0 ? forcedScene : pickedIndex;
  const index = (((base + nudge) % SCENES.length) + SCENES.length) % SCENES.length;
  return SCENES[index] ?? SCENES[0]!; // registry is a non-empty constant
}

/** Scene of the song's first block: colors for the title card before the lyrics start. */
export function titleScene(trackId: string, nudge: number): SceneDef {
  return resolveScene(firstSceneIndex(trackId, SCENES.length), nudge);
}
