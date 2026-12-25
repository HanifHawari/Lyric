import type { SceneProps } from "../types";
import { RelayView } from "./RelayView";

/** Monitor (left): its bezel is its right edge. */
export function Main(props: SceneProps) {
  return <RelayView {...props} screen="main" />;
}
