import { defineConfig } from "vite";

export default defineConfig({
  base: "/incremental-game-lab/sugar-railway-3d/",
  build: {
    outDir: "dist",
    assetsDir: "assets",
    target: "es2020",
    sourcemap: false,
  },
});
