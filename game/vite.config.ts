import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const gameRoot = fileURLToPath(new URL(".", import.meta.url));
const repoRoot = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig({
  root: gameRoot,
  // Preset JSON can be imported with `?raw`, or as an asset URL.
  assetsInclude: ["**/*.json"],
  server: {
    fs: {
      // Allow importing /maze and /planner from outside the /game root.
      allow: [repoRoot],
    },
  },
  build: {
    outDir: fileURLToPath(new URL("../dist", import.meta.url)),
    emptyOutDir: true,
    // Three.js sits in its own lazy chunk; the gzip sizes are reported (no cap) by scripts/check-bundle.ts.
    chunkSizeWarningLimit: 600,
  },
});
