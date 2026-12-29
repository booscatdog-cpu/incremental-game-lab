import { defineConfig } from "vite";

export default defineConfig({
  base: "/incremental-game-lab/sugar-railway/",
  build: {
    outDir: "dist",
    assetsDir: "assets",
    target: "es2020",
    sourcemap: false,
  },
});
