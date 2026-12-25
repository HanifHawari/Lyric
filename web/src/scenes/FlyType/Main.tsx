// Scene 13 main: the camera flies from word to word through 3D space (FlyView.tsx), framing the
// sung word close.

import type { SceneProps } from "../types";
import { FlyView } from "./FlyView";

const FRAMING = { back: -22, offset: 8, creep: 14 }; // negative: closer than the word's own size

const MAIN_DEPTH: [number, number] = [-60, 8];

export function Main(props: SceneProps) {
  return <FlyView scene={props} framing={FRAMING} salt={0} trail={3} shapes={2} shapeDepth={MAIN_DEPTH} />;
}
