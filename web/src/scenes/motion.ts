// Cross-screen direction shared by both screens (PRD 7.4). The monitor (main) sits left of the
// laptop (sub). The block transition sweeps across both screens in this direction, and the Relay
// scene throws words across the bezel. Direction and transition come from the block seed: both
// screens pick the same, without talking to each other.

/** +1: rightward (monitor -> laptop), -1: leftward (laptop -> monitor). */
export type Flow = 1 | -1;

export type BlockTransition = "sweep" | "flash" | "cut";

/** Bit 3 of the seed (the old flash/cut choice used bit 0). */
export function flowFor(seed: number): Flow {
  return (seed >>> 3) & 1 ? 1 : -1;
}

/** Half the blocks sweep across the screens, a quarter flash, a quarter cut. */
export function transitionFor(seed: number): BlockTransition {
  const k = (seed >>> 5) & 3;
  return k < 2 ? "sweep" : k === 2 ? "flash" : "cut";
}

/** The sweep reaches the far screen this much later, so it travels monitor -> laptop (or back). */
export const SWEEP_STAGGER_MS = 120;

/** Which screen the flow reaches first: main for a rightward flow, sub for a leftward one. */
export function sweepDelayMs(screen: "main" | "sub", flow: Flow): number {
  const first = flow === 1 ? "main" : "sub";
  return screen === first ? 0 : SWEEP_STAGGER_MS;
}

export const flowArrow = (flow: Flow): string => (flow === 1 ? "main -> sub" : "sub -> main");
