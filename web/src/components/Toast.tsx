import { useEffect } from "react";

interface ToastProps {
  text: string;
  onDone: () => void;
  durationMs?: number;
}

/** Short feedback at the bottom center (e.g. "offset +50 ms"). Remount with a new key to restart. */
export function Toast({ text, onDone, durationMs = 1200 }: ToastProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, durationMs);
    return () => window.clearTimeout(timer);
  }, [onDone, durationMs]);

  return (
    <div
      className="lv-toast pointer-events-none fixed left-1/2 rounded-full bg-black/70 font-mono text-white ring-1 ring-white/20"
      style={{ bottom: "6vmin", padding: "0.8vmin 2vmin", fontSize: "clamp(12px, 1.8vmin, 22px)" }}
    >
      {text}
    </div>
  );
}
