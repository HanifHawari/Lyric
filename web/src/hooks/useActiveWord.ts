import { useEffect, useRef, useState } from "react";
import { clock } from "../lib/clock";
import { findCursor, type LyricCursor, sameCursor, type TimedLine } from "../lib/timing";

/**
 * Active line/word for the current song position. Reads the clock every animation frame but
 * only calls setState when the line, word or phase changes (never once per frame).
 */
export function useActiveWord(lines: readonly TimedLine[], durationMs: number): LyricCursor {
  const [cursor, setCursor] = useState<LyricCursor>(() => findCursor(lines, clock.now(), durationMs));
  const currentRef = useRef(cursor);

  useEffect(() => {
    const update = (nowMs: number) => {
      const next = findCursor(lines, nowMs, durationMs);
      if (sameCursor(currentRef.current, next)) return;
      currentRef.current = next;
      setCursor(next);
    };
    update(clock.now()); // lines changed (new track / lyrics): resync right away
    return clock.subscribe(update);
  }, [lines, durationMs]);

  return cursor;
}
