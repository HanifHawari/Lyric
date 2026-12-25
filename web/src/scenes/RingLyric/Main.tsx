// Scene 12 main: the camera follows the sung word through a tilted block of chrome capitals
// (RingView.tsx). Monitor framing: the camera keeps some of the block around the word.

import type { SceneProps } from "../types";
import { RingView } from "./RingView";

const FRAMING = { follow: 0.72, zoom: 0 };
const SIZE = { blockW: 54, blockH: 58, frame: 86 };

export function Main(props: SceneProps) {
  return <RingView scene={props} framing={FRAMING} size={SIZE} salt={0} polaroids={2} />;
}
