// Relay timing: when each word of a line leaves one screen and lands on the other. Pure
// functions of the line and the block, so both tabs compute the same flights without talking.
//
// One flight, for a word sung at `start`:
//   lift   start            the word pops toward the viewer on the source screen (the sung cue)
//   exit   + LIFT_MS        it spins away through the bezel edge
//   cross  + EXIT_MS        it is inside the bezel (the physical gap between the screens)
//   enter  + BEZEL_MS       it comes out of the other screen's bezel edge
//   land   + ENTRY_MS*0.72  it hits its slot in the sentence (shockwave)
//   settle + ENTRY_MS       the landing wobble is over

import type { TimedLine, TimedWord } from "../../lib/timing";
import type { Flow } from "../motion";

export const LIFT_MS = 90;
export const EXIT_MS = 280;
export const BEZEL_MS = 50;
export const ENTRY_MS = 400;
export const LAND_RATIO = 0.72; // where lv-relay-in reaches the slot (its 72 % keyframe)
export const REVEAL_MS = 220; // source cards flip in when the line starts
export const REVEAL_WAIT_MS = 70; // ...after the previous line's cards are mostly gone
export const REVEAL_STAGGER_MS = 24;
export const FLIP_OUT_MS = 180; // the previous line's landed cards drop away
export const FLIP_OUT_STAGGER_MS = 14;
export const GHOST_LAGS_MS = [34, 68] as const; // motion-blur copies trailing each card

export type RelaySide = "main" | "sub";

/**
 * Direction of a line's relay: the block's flow for its first line, then alternating, so the
 * words go monitor -> laptop, back laptop -> monitor, and so on (main sits left of sub).
 */
export function relayDirection(flow: Flow, lineIndex: number, blockStart: number): Flow {
  const parity = Math.abs(lineIndex - blockStart) % 2;
  return (parity === 0 ? flow : -flow) as Flow;
}

/** The screen the words leave from: main for a rightward relay, sub for a leftward one. */
export function sourceSide(direction: Flow): RelaySide {
  return direction === 1 ? "main" : "sub";
}

export interface Flight {
  lift: number;
  exit: number;
  cross: number;
  enter: number;
  land: number;
  settle: number;
}

/** When a source card flips in: the first one at once (it is about to fly), the rest a beat later. */
export function revealAt(line: Pick<TimedLine, "start">, index: number): number {
  return index === 0 ? line.start : line.start + REVEAL_WAIT_MS + index * REVEAL_STAGGER_MS;
}

export function flightOf(word: Pick<TimedWord, "start">): Flight {
  const lift = word.start;
  const exit = lift + LIFT_MS;
  const cross = exit + EXIT_MS;
  const enter = cross + BEZEL_MS;
  return { lift, exit, cross, enter, land: enter + Math.round(ENTRY_MS * LAND_RATIO), settle: enter + ENTRY_MS };
}

/**
 * How long a landed word stays hot (bright) on the destination: until the next word lands, or
 * until the line ends for the last one. At least 240 ms so fast words still flash.
 */
export function hotUntil(line: TimedLine, wordIndex: number): number {
  const word = line.words[wordIndex];
  if (word === undefined) return line.end;
  const next = line.words[wordIndex + 1];
  const land = flightOf(word).land;
  const until = next === undefined ? Math.max(line.end, land + 600) : flightOf(next).land;
  return Math.max(land + 240, until);
}
