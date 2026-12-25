// Song clock (PRD 7.2). Lives outside React: components read it in requestAnimationFrame
// callbacks and only re-render when something they display actually changes.

export interface ClockSample {
  playing: boolean;
  positionMs: number;
  sampledAt: number; // epoch ms
}

type FrameListener = (nowMs: number) => void;

const SNAP_THRESHOLD_MS = 150; // smaller corrections are smoothed, larger ones snap
const LERP_MS = 300;
const OFFSET_STEP_MS = 50;
const OFFSET_LIMIT_MS = 5000;
const OFFSET_STORAGE_KEY = "lyric-viz:offsetMs";

function loadOffset(): number {
  try {
    const value = Number(window.localStorage.getItem(OFFSET_STORAGE_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0; // storage disabled (privacy mode, file://, ...)
  }
}

function saveOffset(value: number): void {
  try {
    window.localStorage.setItem(OFFSET_STORAGE_KEY, String(value));
  } catch {
    // Not persisted; the offset still applies for this session.
  }
}

export class PlaybackClock {
  private sample: ClockSample | null = null;
  private correctionFrom = 0; // ms still to blend away, at correctionStart
  private correctionStart = 0;
  private offset = loadOffset();
  private readonly listeners = new Set<FrameListener>();
  private rafId = 0;

  /** Position from the latest sample alone, no smoothing. */
  private raw(at: number): number {
    const s = this.sample;
    if (!s) return 0;
    return s.playing ? s.positionMs + (at - s.sampledAt) : s.positionMs;
  }

  private correction(at: number): number {
    if (this.correctionFrom === 0) return 0;
    const progress = (at - this.correctionStart) / LERP_MS;
    if (progress >= 1) {
      this.correctionFrom = 0;
      return 0;
    }
    return this.correctionFrom * (1 - progress);
  }

  get hasSample(): boolean {
    return this.sample !== null;
  }

  get playing(): boolean {
    return this.sample?.playing ?? false;
  }

  /** Epoch ms of the latest sample (debug), or null when idle. */
  get sampledAt(): number | null {
    return this.sample?.sampledAt ?? null;
  }

  /** Smoothed song position in ms, without the user offset. */
  position(at: number = Date.now()): number {
    return this.raw(at) + this.correction(at);
  }

  /** Song position plus the user offset: what lyrics should follow. */
  now(at: number = Date.now()): number {
    return this.position(at) + this.offset;
  }

  /**
   * Apply a new sample from the helper. Small corrections (< 150 ms) on the same track and
   * play state are blended in over 300 ms; anything else (seek, play/pause, new track) snaps.
   */
  update(next: ClockSample, sameTrack: boolean): void {
    const at = Date.now();
    const previous = this.sample;
    const before = this.position(at);
    this.sample = next;
    const diff = before - this.raw(at);
    const smooth =
      previous !== null && sameTrack && previous.playing === next.playing && Math.abs(diff) < SNAP_THRESHOLD_MS;
    this.correctionFrom = smooth ? diff : 0;
    this.correctionStart = at;
  }

  reset(): void {
    this.sample = null;
    this.correctionFrom = 0;
  }

  get offsetMs(): number {
    return this.offset;
  }

  setOffset(value: number): void {
    this.offset = Math.max(-OFFSET_LIMIT_MS, Math.min(OFFSET_LIMIT_MS, Math.round(value)));
    saveOffset(this.offset);
  }

  /** `]` -> +50 ms (lyrics earlier), `[` -> -50 ms (lyrics later). */
  nudgeOffset(steps: number): void {
    this.setOffset(this.offset + steps * OFFSET_STEP_MS);
  }

  /** Call `listener(nowMs)` every animation frame until unsubscribed. */
  subscribe(listener: FrameListener): () => void {
    this.listeners.add(listener);
    if (this.rafId === 0) this.rafId = requestAnimationFrame(this.tick);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.rafId !== 0) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    };
  }

  private readonly tick = (): void => {
    const nowMs = this.now();
    for (const listener of this.listeners) listener(nowMs);
    this.rafId = this.listeners.size > 0 ? requestAnimationFrame(this.tick) : 0;
  };
}

export const clock = new PlaybackClock();
