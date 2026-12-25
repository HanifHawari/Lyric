// CodeLyric main (monitor): a little further back, a few lines of code in view.

import type { SceneProps } from "../types";
import { CodeView } from "./CodeView";

const FRAMING = { fs: 8.5, zoom: 0, ox: 12, swing: 0.85 };

export function Main(props: SceneProps) {
  return <CodeView scene={props} framing={FRAMING} salt={0} />;
}
