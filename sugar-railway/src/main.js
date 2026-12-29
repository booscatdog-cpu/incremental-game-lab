import "./ui/styles.css";
import { createSugarGameEngine } from "./engine/index.js";
import { buildMergedGameData } from "./content/adapter.js";
import { SugarWorld3D } from "./world/SugarWorld3D.js";
import { GameUI } from "./ui/GameUI.js";

async function boot() {
  const canvasRoot = document.getElementById("canvas-root");
  const uiRoot = document.getElementById("ui-root");
  const loadScreen = document.getElementById("loading-screen");
  const loadFill = document.getElementById("load-bar-fill");
  const loadStatus = document.getElementById("load-status");

  const gameData = buildMergedGameData();
  const engine = createSugarGameEngine({ data: gameData, tickMs: 200 });

  let ui = null;

  const world = new SugarWorld3D(canvasRoot, {
    onLoadProgress(pct, label) {
      if (loadFill) loadFill.style.width = `${Math.max(8, Math.round(pct * 100))}%`;
      if (loadStatus) loadStatus.textContent = `載入中：${label}（${Math.round(pct * 100)}%）`;
    },
    onBuildingTap(buildingId) {
      engine.handleBuildingTap(buildingId);
      if (ui) ui.openBuildingCard(buildingId);
    },
    onManualPress(pos) {
      const res = engine.manualPressCane();
      if (ui && pos) ui.spawnFloatText(pos.x, pos.y - 14, `+${res.silver.toFixed(1)} 銀元`);
    },
  });

  await world.init();

  ui = new GameUI(uiRoot, engine, world);

  engine.on("tick", (snap) => ui.update(snap));
  engine.on("offlineReport", (report) => ui.showOfflineModal(report));

  engine.start();
  ui.update(engine.getSnapshot());

  // Expose debug handle for automated QA verification
  window.__SUGAR_GAME__ = { engine, world, ui };

  if (loadScreen) {
    loadScreen.classList.add("hidden");
    setTimeout(() => loadScreen.remove(), 500);
  }
}

boot().catch((err) => {
  console.error("Boot failed:", err);
  const s = document.getElementById("load-status");
  if (s) s.textContent = "載入發生錯誤：" + (err?.message || err);
});
