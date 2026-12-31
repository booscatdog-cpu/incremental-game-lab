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

  // CRITICAL: Restore persisted save BEFORE hydrating world & UI!
  const loadRes = engine.load();

  let ui = null;
  let pressSaveTimer = null;
  const scheduleSave = () => {
    if (pressSaveTimer) return;
    pressSaveTimer = setTimeout(() => {
      pressSaveTimer = null;
      engine.save();
    }, 450);
  };

  const doManualPress = (pos) => {
    const res = engine.manualPressCane();
    world.triggerWorkBoost(4.5);
    scheduleSave();
    if (ui) {
      if (!ui.photoMeta) ui.photoMeta = { manualPresses: 0, peakSilver: 0 };
      ui.photoMeta.manualPresses = (ui.photoMeta.manualPresses || 0) + 1;
      ui._savePhotos();
      if (pos) {
        ui.spawnFloatText(pos.x, pos.y - 14, "+" + (res.silverGain ?? res.silver ?? 1.2).toFixed(1) + " 銀元");
        ui.spawnFlyingCoins(pos.x, pos.y, 2);
      }
      ui.update(engine.getSnapshot());
    }
  };

  const world = new SugarWorld25D(worldRoot, {
    onLoadProgress(pct, label) {
      if (loadFill) loadFill.style.width = Math.max(8, Math.round(pct * 100)) + "%";
      if (loadStatus) loadStatus.textContent = "載入中：" + label + "（" + Math.round(pct * 100) + "%）";
    },
    onBuildingTap(buildingId, pos) {
      const snap = engine.getSnapshot();
      const b = (snap.buildings || []).find((x) => x.id === buildingId);
      // If building is not unlocked or not affordable, tapping anywhere still presses cane!
      if (!b || b.level <= 0 || !b.affordable) {
        doManualPress(pos);
        return;
      }
      engine.handleBuildingTap(buildingId);
      world.triggerWorkBoost(4.5);
      if (ui) ui.openBuildingCard(buildingId);
    },
    onBuildingLongPress(buildingId, screenPos) {
      const snap = engine.getSnapshot();
      const b = (snap.buildings || []).find((x) => x.id === buildingId);
      if (b && b.level > 0 && ui) ui.openQuickMenu(buildingId, screenPos);
    },
    onManualPress(pos) {
      doManualPress(pos);
    },
    onTimeOfDayChange(period, elapsed, isManual) {
      engine.setTimeOfDay(period, elapsed);
      if (ui) ui.syncTimeButton(period);
      engine.save();
    },
  });

  await world.init();

  // Silently hydrate existing save's building levels BEFORE first UI update so reloads NEVER replay reveals!
  const initSnap = engine.getSnapshot();
  const initLevels = {};
  for (const b of initSnap.buildings || []) {
    initLevels[b.id] = b.level || 0;
  }
  world.hydrateBuildingLevels(initLevels);
  world.setTimeOfDay(initSnap.timeOfDay || "dusk", {
    instant: true,
    silent: true,
    elapsed: initSnap.timeOfDayElapsed || 0,
  });

  ui = new BoutiqueUI(uiRoot, fxRoot, engine, world);
  ui.hydrateInitialState(initSnap, Boolean(loadRes && loadRes.ok));

  engine.on("tick", (snap) => ui.update(snap));
  engine.on("offlineReport", (report) => ui.showOfflineModal(report));

  // Always flush save on page hide / reload / background switch
  const flushSave = () => {
    try {
      engine.setTimeOfDay(world.timeOfDay, world.timeOfDayElapsed);
      engine.save();
    } catch {}
  };
  window.addEventListener("pagehide", flushSave);
  window.addEventListener("beforeunload", flushSave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushSave();
  });

  engine.start();
  ui.update(engine.getSnapshot());
  if (loadRes && loadRes.ok && loadRes.offlineReport && loadRes.offlineReport.silverGain > 0) {
    ui.showOfflineModal(loadRes.offlineReport);
  }

  window.__SUGAR_GAME__ = { engine, world, ui };

  if (loadScreen) {
    loadScreen.classList.add("hidden");
    setTimeout(() => {
      loadScreen.remove();
    }, 420);
  }
}

boot().catch((err) => {
  console.error("Boot failed:", err);
  const s = document.getElementById("load-status");
  if (s) s.textContent = "載入發生錯誤：" + (err?.message || err);
});
