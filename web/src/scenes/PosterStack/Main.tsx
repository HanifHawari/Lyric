// PosterStack main (monitor): the camera keeps a few rows of the column around the sung word.

import type { SceneProps } from "../types";
import { PosterView } from "./PosterView";

const FRAMING = { zoom: 0, swing: 0.8 };

export function Main(props: SceneProps) {
  return <PosterView scene={props} framing={FRAMING} colW={58} salt={0} />;
}
