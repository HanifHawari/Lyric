// Scene 12 sub: the same flight through the block (RingView.tsx), framed closer for the laptop,
// with its own frame shape, floating shapes and polaroid.

import type { SceneProps } from "../types";
import { RingView } from "./RingView";

const FRAMING = { follow: 0.95, zoom: 16 };
const SIZE = { blockW: 58, blockH: 60, frame: 90 };

export function Sub(props: SceneProps) {
  return <RingView scene={props} framing={FRAMING} size={SIZE} salt={0x2f6b1e95} polaroids={1} />;
}
