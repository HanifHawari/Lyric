import type { SceneProps } from "../types";
import { RelayView } from "./RelayView";

/** Laptop (right): its bezel is its left edge. */
export function Sub(props: SceneProps) {
  return <RelayView {...props} screen="sub" />;
}
