/**
 * Key F (PRD 7.6): toggle fullscreen for the whole page. Browsers only allow entering
 * fullscreen from a user gesture, which a keydown is. Esc also leaves (browser default).
 * Resolves false when the browser refuses.
 */
export async function toggleFullscreen(): Promise<boolean> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    return true;
  } catch {
    return false;
  }
}
