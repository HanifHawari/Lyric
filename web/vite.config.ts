import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Fixed port so the two bookmarked tabs (?screen=main / ?screen=sub) always work.
  server: { port: 5173, strictPort: true },
});
