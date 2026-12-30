import "./ui/boutique.css";
import { createSugarGameEngine } from "./engine/index.js";
import { buildMergedGameData } from "./content/adapter.js";
import { SugarWorld25D } from "./world/SugarWorld25D.js";
import { BoutiqueUI } from "./ui/BoutiqueUI.js";

async function boot() {
  const worldRoot = document.getElementById("world-root");
  const fxRoot = document.getElementById("fx-layer");
  const uiRoot = document.getElementById("ui-root");
  const loadScreen = document.getElementById("loading-screen");
  const loadFill = document.getElementById("load-bar-fill");
  const loadStatus = document.getElementById("load-status");

  const gameData = buildMergedGameData();
  const engine = createSugarGameEngine({ data: gameData, tickMs: 200 });

  let ui = null;

  const world = new SugarWorld25D(worldRoot, {
    onLoadProgress(pct, label) {
      if (loadFill) loadFill.style.width = Math.max(8, Math.round(pct * 100)) + "%";
      if (loadStatus) loadStatus.textContent = "載入中：" + label + "（" + Math.round(pct * 100) + "%）";
    },
    onBuildingTap(buildingId) {
      engine.handleBuildingTap(buildingId);
      if (ui) ui.openBuildingCard(buildingId);
    },
    onBuildingLongPress(buildingId, screenPos) {
      if (ui) ui.openQuickMenu(buildingId, screenPos);
    },
    onManualPress(pos) {
      const res = engine.manualPressCane();
      if (ui && pos) {
        ui.spawnFloatText(pos.x, pos.y - 14, "+" + (res.silverGain ?? res.silver ?? 1.2).toFixed(1) + " 銀元");
        ui.spawnFlyingCoins(pos.x, pos.y, 2);
      }
    },
  });

  await world.init();

  ui = new BoutiqueUI(uiRoot, fxRoot, engine, world);

  engine.on("tick", (snap) => ui.update(snap));
  engine.on("offlineReport", (report) => ui.showOfflineModal(report));

  engine.start();
  ui.update(engine.getSnapshot());

  // Expose debug handle for automated QA verification
  window.__SUGAR_GAME__ = { engine, world, ui };

  if (loadScreen) {
    loadScreen.classList.add("hidden");
    setTimeout(() => {
      loadScreen.remove();
      ui.triggerStartStoryIfNeeded();
    }, 450);
  }
}

boot().catch((err) => {
  console.error("Boot failed:", err);
  const s = document.getElementById("load-status");
  if (s) s.textContent = "載入發生錯誤：" + (err?.message || err);
});
