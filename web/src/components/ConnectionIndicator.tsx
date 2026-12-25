import { useEffect, useState } from "react";
import { usePlayback } from "../store/playback";

const SHOW_AFTER_MS = 3000; // PRD 7.5: only when disconnected for more than 3 s

/** Small corner badge while the helper WebSocket is down. */
export function ConnectionIndicator() {
  const disconnectedSince = usePlayback((v) => v.disconnectedSince);
  const [shownFor, setShownFor] = useState<number | null>(null);

  useEffect(() => {
    if (disconnectedSince === null) return;
    const wait = Math.max(0, disconnectedSince + SHOW_AFTER_MS - Date.now());
    const timer = window.setTimeout(() => setShownFor(disconnectedSince), wait);
    return () => window.clearTimeout(timer);
  }, [disconnectedSince]);

  if (disconnectedSince === null || shownFor !== disconnectedSince) return null;
  return (
    <div
      className="fixed flex items-center rounded-full bg-white/10 text-white/80 backdrop-blur"
      style={{
        right: "2vmin",
        bottom: "2vmin",
        gap: "0.8vmin",
        padding: "0.6vmin 1.4vmin",
        fontSize: "clamp(11px, 1.4vmin, 16px)",
      }}
    >
      <span className="block animate-pulse rounded-full bg-[#FF2D55]" style={{ width: "1vmin", height: "1vmin" }} />
      helper terputus, mencoba lagi…
    </div>
  );
}
