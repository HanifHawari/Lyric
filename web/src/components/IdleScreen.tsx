import type { CSSProperties } from "react";
import { Dots } from "./Dots";

const NOTE_RED = "#FF2D55";

function MusicNote({ style }: { style?: CSSProperties }) {
  // Hand-drawn eighth note: tilted head, stem, curved flag.
  return (
    <svg viewBox="0 0 64 64" style={style} aria-hidden="true">
      <ellipse cx="23" cy="49" rx="11.5" ry="8.5" transform="rotate(-22 23 49)" fill="currentColor" />
      <rect x="30.5" y="8" width="5" height="42" rx="2.5" fill="currentColor" />
      <path
        d="M33 8c4.5 1.2 9.5 4.4 12.6 8.6 3.2 4.4 4 9.6 2 15.4-.6-4.6-2.6-8.3-6-10.8-2.6-1.9-5.6-3-8.6-3.4z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Nothing playing (or helper not reachable): black, red note, three dots. Same on main and sub. */
export function IdleScreen() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-black" style={{ gap: "4.5vmin" }}>
      <MusicNote
        style={{
          width: "15vmin",
          height: "15vmin",
          color: NOTE_RED,
          filter: `drop-shadow(0 0 2.5vmin ${NOTE_RED}66)`,
        }}
      />
      <Dots />
    </div>
  );
}
