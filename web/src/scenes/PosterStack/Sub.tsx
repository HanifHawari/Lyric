// PosterStack sub (laptop): closer, harder turns round the column (the reference's close-ups).

import type { SceneProps } from "../types";
import { PosterView } from "./PosterView";

const FRAMING = { zoom: 16, swing: 1.15 };

export function Sub(props: SceneProps) {
  return <PosterView scene={props} framing={FRAMING} colW={54} salt={0x51a7e3} />;
}
