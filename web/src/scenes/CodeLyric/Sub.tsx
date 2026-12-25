// CodeLyric sub (laptop): close on the caret, turned harder (the reference's framing).

import type { SceneProps } from "../types";
import { CodeView } from "./CodeView";

const FRAMING = { fs: 10.5, zoom: 6, ox: 6, swing: 1.1 };

export function Sub(props: SceneProps) {
  return <CodeView scene={props} framing={FRAMING} salt={0x2d9f4c71} />;
}
