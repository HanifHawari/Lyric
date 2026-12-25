import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Self-hosted Montserrat (OFL): the display type of every scene. Only the weights the scenes use;
// each file covers all subsets via unicode-range, so the browser fetches just what the text needs.
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/montserrat/900.css";
import "@fontsource/montserrat/800-italic.css";
import "@fontsource/montserrat/900-italic.css";
// Anton (OFL): heavy condensed capitals for the RingLyric scene. One weight only (400).
import "@fontsource/anton/400.css";
import "./styles/index.css";
import { App } from "./App";
import { SplitView } from "./components/SplitView";
import { config } from "./config";
import { startSplitHalf } from "./lib/splitBridge";
import { startHelperSync } from "./store/playback";
import { startThemeSync } from "./theme/sync";

const rootElement = document.getElementById("root");
if (rootElement === null) throw new Error("#root element missing in index.html");

if (config.split) {
  // ?screen=split: only a frame around two halves; each half is a full app with its own link.
  createRoot(rootElement).render(
    <StrictMode>
      <SplitView />
    </StrictMode>,
  );
} else {
  // The WebSocket lives outside React so StrictMode's double effects can't open two connections.
  const stopSync = startHelperSync(config.wsUrl, config.screen, config.inSplit);
  const stopTheme = startThemeSync(); // per-song colors + motif as CSS variables on <html>
  const stopSplit = config.inSplit ? startSplitHalf() : () => {}; // keys from the split window
  import.meta.hot?.dispose(() => {
    stopSplit();
    stopTheme();
    stopSync();
  });

  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
