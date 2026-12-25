// UI-only state: how many times `N` (force next scene, PRD 7.6) was pressed for the current
// track. Scene choice itself stays deterministic; the nudge just rotates it. Presses are shared
// with the other screen through the helper (the screens may run in different browser profiles).

import { useSyncExternalStore } from "react";

interface SceneNudge {
  trackId: string | null;
  count: number;
}

let nudge: SceneNudge = { trackId: null, count: 0 };
const listeners = new Set<() => void>();

function setNudge(next: SceneNudge): void {
  if (next.trackId === nudge.trackId && next.count === nudge.count) return;
  nudge = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Key N: rotate to the next scene for this track (resets on the next track). Returns the new count. */
export function nudgeScene(trackId: string): number {
  const count = nudge.trackId === trackId ? nudge.count + 1 : 1;
  setNudge({ trackId, count });
  return count;
}

/** A nudge from the other screen. Counts only grow within a track, so an older one is ignored. */
export function applySceneNudge(trackId: string, count: number): void {
  if (trackId === nudge.trackId && count <= nudge.count) return;
  setNudge({ trackId, count });
}

export function getSceneNudge(trackId: string): number {
  return nudge.trackId === trackId ? nudge.count : 0;
}

export function useSceneNudge(trackId: string): number {
  return useSyncExternalStore(subscribe, () => getSceneNudge(trackId));
}
