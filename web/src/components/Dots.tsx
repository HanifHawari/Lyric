interface DotsProps {
  color?: string;
  /** Any CSS length; defaults to a size that scales with the screen. */
  size?: string;
}

/** Three bouncing dots (idle, loading, instrumental pauses). */
export function Dots({ color = "#ffffff", size = "clamp(8px, 1.3vmin, 20px)" }: DotsProps) {
  return (
    <div className="flex items-center" style={{ gap: `calc(${size} * 0.9)` }} role="status" aria-label="menunggu">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="lv-dot block rounded-full"
          style={{ width: size, height: size, background: color, animationDelay: `${i * 0.16}s` }}
        />
      ))}
    </div>
  );
}
