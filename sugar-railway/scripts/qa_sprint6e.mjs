
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const OUT = "/workspace/weekly-game-lab/week2/release";
fs.mkdirSync(OUT, { recursive: true });

const srv = spawn("npx", ["vite", "preview", "--port", "4185", "--host", "127.0.0.1"], {
  cwd: "/workspace/incremental-game-lab/sugar-railway",
  stdio: "ignore",
});
await new Promise((r) => setTimeout(r, 1600));

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu-sandbox"],
});

const context = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2.6,
  hasTouch: true,
  isMobile: true,
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);

const errors = [];
page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("CONSOLE: " + m.text()); });

try {
  // === Fresh save, CONTINUOUS play without reload ===
  await page.goto("http://127.0.0.1:4185/incremental-game-lab/sugar-railway/", { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__SUGAR_GAME__ && window.__SUGAR_GAME__.world?.ready), { timeout: 25000 });
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__SUGAR_GAME__ && window.__SUGAR_GAME__.world?.ready), { timeout: 25000 });
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    for (const c of ["ch0", "ch1", "ch2", "ch3"]) g.ui.seenComics.add(c);
    if (g.ui.activeComic) g.ui.closeComic();
    g.ui.setViewMode("tree");
  });
  await page.waitForTimeout(600);

  // Verify ALL sprite sheets have valid finite anchorX/anchorY/nativeFacing
  const anchorAudit = await page.evaluate(() => {
    const s = window.__SUGAR_GAME__.world.sprites;
    const bad = [];
    for (const [k, sh] of Object.entries(s)) {
      const m = sh.meta;
      if (!Number.isFinite(m.anchorX) || !Number.isFinite(m.anchorY) || !Number.isFinite(m.nativeFacing)) bad.push(k);
    }
    return { total: Object.keys(s).length, bad };
  });
  console.log("P0 Anchor Audit:", JSON.stringify(anchorAudit));

  // Stage 0 Cane
  await page.screenshot({ path: path.join(OUT, "sprint6e_cane_stage0.png") });

  // Buy Stage 1 (cane_farmer) CONTINUOUSLY -> check scene Stage 0 (empty lot, NO smoke/embers!)
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.engine.state.resources.silver = 100;
    g.engine.state.stats.lifetimeSilver = 100;
    g.engine.buyBuilding("cane_farmer");
    g.ui.update(g.engine.getSnapshot());
    g.ui.treeView.centerOnActiveNode(true);
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, "sprint6e_cane_stage1.png") });

  const prodCheck = await page.evaluate(() => {
    const txt = document.querySelector('.cane-node[data-id="cane_farmer"]')?.innerText || "";
    const hasLeafSvg = document.querySelectorAll(".cane-leaf-svg").length;
    return { farmerText: txt.replace(/\s+/g, " "), leafSvgCount: hasLeafSvg };
  });
  console.log("P1 ProdPerSec & Leaf SVG Check:", JSON.stringify(prodCheck));

  await page.evaluate(() => { window.__SUGAR_GAME__.ui.setViewMode("scene"); });
  await page.waitForTimeout(1200);
  const stage0Smoke = await page.evaluate(() => ({
    stageFade: window.__SUGAR_GAME__.world._stageFade,
    smoke: window.__SUGAR_GAME__.world.smoke.length,
    embers: window.__SUGAR_GAME__.world.embers.length,
  }));
  console.log("Stage 0 Scene (continuous, no reload):", JSON.stringify(stage0Smoke));
  await page.screenshot({ path: path.join(OUT, "sprint6e_scene_stage0.png") });

  // P2 Test: Empty ground at (210, 610) must NOT hit cane_farmer hotspot!
  const hit210 = await page.evaluate(() => {
    const w = window.__SUGAR_GAME__.world;
    const pt = w.screenToScene(210, 610);
    const h = w._hitTestBuilding(pt.x, pt.y);
    return { scenePt: { x: Math.round(pt.x), y: Math.round(pt.y) }, hit: h ? h.id : null };
  });
  console.log("P2 Empty ground (210,610) hit test (should be null):", JSON.stringify(hit210));

  // Buy Stage 2 (stone_mill) CONTINUOUSLY WITHOUT RELOAD -> verify mill appears & _stageFade === 1 & smoke === 0!
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.ui.setViewMode("tree");
    g.engine.state.resources.silver = 500;
    g.engine.state.stats.lifetimeSilver = 500;
    g.engine.buyBuilding("stone_mill");
    g.engine.buyUpgrade("upg_manual_ox_whip");
    g.ui.update(g.engine.getSnapshot());
    g.ui.treeView.centerOnActiveNode(true);
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(OUT, "sprint6e_cane_stage2.png") });

  await page.evaluate(() => { window.__SUGAR_GAME__.ui.setViewMode("scene"); });
  await page.waitForTimeout(1200);
  const stage1State = await page.evaluate(() => ({
    stageFade: Number(window.__SUGAR_GAME__.world._stageFade.toFixed(2)),
    stageKey: window.__SUGAR_GAME__.world._prevStageKey,
    smoke: window.__SUGAR_GAME__.world.smoke.length,
    embers: window.__SUGAR_GAME__.world.embers.length,
  }));
  console.log("P0+P1 Stage 1 Scene (+Mill continuous, NO reload):", JSON.stringify(stage1State));
  await page.screenshot({ path: path.join(OUT, "sprint6e_scene_stage1.png") });

  // Buy Stage 3 (kongming_pots) CONTINUOUSLY WITHOUT RELOAD -> verify boiling house appears & cane_bg_stage3 is real sugarcane!
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.ui.setViewMode("tree");
    g.engine.state.resources.silver = 5000;
    g.engine.state.stats.lifetimeSilver = 5000;
    g.engine.buyBuilding("kongming_pots");
    g.engine.buyUpgrade("upg_three_oxen_shift");
    g.ui.update(g.engine.getSnapshot());
    g.ui.treeView.centerOnActiveNode(true);
  });
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(OUT, "sprint6e_cane_stage3.png") });

  await page.evaluate(() => { window.__SUGAR_GAME__.ui.setViewMode("scene"); });
  await page.waitForTimeout(1200);
  const stage2State = await page.evaluate(() => ({
    stageFade: Number(window.__SUGAR_GAME__.world._stageFade.toFixed(2)),
    stageKey: window.__SUGAR_GAME__.world._prevStageKey,
  }));
  console.log("P0 Stage 2 Scene (+Mill+Pots continuous, NO reload):", JSON.stringify(stage2State));
  await page.screenshot({ path: path.join(OUT, "sprint6e_scene_stage2.png") });

  // Buy Stage 4 (sugar_funnel) CONTINUOUSLY WITHOUT RELOAD -> verify funnel shed appears!
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.ui.setViewMode("tree");
    g.engine.state.resources.silver = 50000;
    g.engine.state.stats.lifetimeSilver = 50000;
    g.engine.buyBuilding("sugar_funnel");
    g.engine.buyUpgrade("upg_fourth_pot_lime");
    g.engine.buyUpgrade("upg_wet_clay_bleach");
    g.engine.buyUpgrade("upg_sugar_guild_contract");
    g.ui.update(g.engine.getSnapshot());
    g.ui.treeView.centerOnActiveNode(true);
  });
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(OUT, "sprint6e_cane_stage4.png") });

  await page.evaluate(() => { window.__SUGAR_GAME__.ui.setViewMode("scene"); });
  await page.waitForTimeout(1200);
  const stage3State = await page.evaluate(() => ({
    stageFade: Number(window.__SUGAR_GAME__.world._stageFade.toFixed(2)),
    stageKey: window.__SUGAR_GAME__.world._prevStageKey,
  }));
  console.log("P0 Stage 3 Scene (All 3 continuous, NO reload):", JSON.stringify(stage3State));
  await page.screenshot({ path: path.join(OUT, "sprint6e_scene_stage3.png") });

  // P2 Test: Double-tap zoom should NOT trigger workBoostTimer!
  await page.evaluate(() => { window.__SUGAR_GAME__.world.workBoostTimer = 0; });
  await page.touchscreen.tap(210, 480);
  await page.waitForTimeout(90);
  await page.touchscreen.tap(210, 480);
  await page.waitForTimeout(450);
  const dblTapRes = await page.evaluate(() => ({
    zoom: Number(window.__SUGAR_GAME__.world.camTarget.zoom.toFixed(2)),
    workBoost: Number(window.__SUGAR_GAME__.world.workBoostTimer.toFixed(2)),
  }));
  console.log("P2 Double-tap test (zoom should be ~1.75, workBoost MUST be 0):", JSON.stringify(dblTapRes));
  await page.evaluate(() => { window.__SUGAR_GAME__.world.resetCamera(); });
  await page.waitForTimeout(500);

  // Test all 4 Time-of-Day Daily Schedule periods + actor spacing check + record video!
  const todDir = "/tmp/s6e_tod_frames";
  fs.mkdirSync(todDir, { recursive: true });
  let fn = 0;
  for (const period of ["morning", "noon", "dusk", "night"]) {
    await page.evaluate((p) => {
      const g = window.__SUGAR_GAME__;
      g.world.setTimeOfDay(p);
      g.world.workBoostTimer = 0;
      for (const st of Object.values(g.world._dailyWorkers)) { st.wpIdx = 0; st.wait = 0; }
    }, period);
    await page.waitForTimeout(3200);
    const info = await page.evaluate(() => {
      const dbg = window.__SUGAR_GAME__.world.workerScheduleDebug;
      const vis = Object.values(dbg).filter((w) => w.alpha > 0.3);
      let minDist = 999;
      for (let i = 0; i < vis.length; i++) {
        for (let j = i + 1; j < vis.length; j++) {
          minDist = Math.min(minDist, Math.hypot(vis[i].x - vis[j].x, vis[i].y - vis[j].y));
        }
      }
      return { dbg, minDist: Math.round(minDist) };
    });
    console.log("Period " + period + " (minSpacing=" + info.minDist + "px):", JSON.stringify(info.dbg));
    await page.screenshot({ path: path.join(OUT, "sprint6e_tod_" + period + ".png") });
    for (let k = 0; k < 10; k++) {
      await page.screenshot({ path: path.join(todDir, "f_" + String(fn++).padStart(3, "0") + ".png") });
      await page.waitForTimeout(130);
    }
  }

  // Final reload persistence check
  await page.evaluate(() => { window.__SUGAR_GAME__.engine.save(); });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__SUGAR_GAME__ && window.__SUGAR_GAME__.world?.ready), { timeout: 25000 });
  const reloaded = await page.evaluate(() => ({
    mill: window.__SUGAR_GAME__.engine.state.buildings.stone_mill,
    pots: window.__SUGAR_GAME__.engine.state.buildings.kongming_pots,
    funnel: window.__SUGAR_GAME__.engine.state.buildings.sugar_funnel,
    silver: Math.round(window.__SUGAR_GAME__.engine.state.resources.silver),
  }));
  console.log("Reload persistence:", JSON.stringify(reloaded));
  console.log("Console/Page errors:", errors.length, errors.slice(0, 5));
} finally {
  await browser.close();
  srv.kill();
}
