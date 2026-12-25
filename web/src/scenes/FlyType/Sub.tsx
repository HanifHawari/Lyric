// Scene 13 sub: the same flight (FlyView.tsx) seen from further back, so the trail of sung words
// stays in view on the laptop.

import type { SceneProps } from "../types";
import { FlyView } from "./FlyView";

const FRAMING = { back: 55, offset: 0, creep: 6 };

const SUB_DEPTH: [number, number] = [-70, -5];

export function Sub(props: SceneProps) {
  return <FlyView scene={props} framing={FRAMING} salt={0x3c6ef373} trail={7} shapes={1} shapeDepth={SUB_DEPTH} />;
}
