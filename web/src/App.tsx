import { useCallback, useEffect, useState } from "react";
import { ConnectionIndicator } from "./components/ConnectionIndicator";
import { DebugOverlay } from "./components/DebugOverlay";
import { LyricsStage } from "./components/LyricsStage";
import { Toast } from "./components/Toast";
import { config } from "./config";
import { useAutoHideCursor } from "./hooks/useAutoHideCursor";
import { toggleFullscreen } from "./lib/fullscreen";
import { useKeyboardControls } from "./lib/keyboard";
import { getPlayback, onRemoteOffset, sendToHelper } from "./store/playback";
import { nudgeScene } from "./store/ui";

interface ToastState {
  id: number;
  text: string;
}

const offsetText = (offsetMs: number) => `offset ${offsetMs > 0 ? "+" : ""}${offsetMs} ms`;

export function App() {
  const [debug, setDebug] = useState(config.debug);
  const [toast, setToast] = useState<ToastState | null>(null);
  const hideToast = useCallback(() => setToast(null), []);
  useAutoHideCursor(2000);
  // The other screen changed the offset: show it here too, so both screens confirm the change.
  useEffect(() => onRemoteOffset((offsetMs) => setToast({ id: Date.now(), text: offsetText(offsetMs) })), []);

  useKeyboardControls({
    toggleDebug: () => setDebug((on) => !on),
    offsetChanged: (offsetMs) => {
      sendToHelper({ type: "offset", offsetMs }); // the helper passes it to the other screen
      setToast({ id: Date.now(), text: offsetText(offsetMs) });
    },
    nextScene: () => {
      const trackId = getPlayback().track?.id;
      if (trackId === undefined) return;
      sendToHelper({ type: "nudge", trackId, count: nudgeScene(trackId) });
      setToast({ id: Date.now(), text: "next scene" });
    },
    toggleFullscreen: () => {
      void toggleFullscreen().then((ok) => {
        if (!ok) setToast({ id: Date.now(), text: "fullscreen blocked by the browser (try F11)" });
      });
    },
  });

  return (
    <main className="fixed inset-0 select-none overflow-hidden bg-black text-white" data-screen={config.screen}>
      <LyricsStage screen={config.screen} />
      <ConnectionIndicator />
      {toast !== null && <Toast key={toast.id} text={toast.text} onDone={hideToast} />}
      {debug && <DebugOverlay screen={config.screen} />}
    </main>
  );
}
