
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const OUT = "/workspace/weekly-game-lab/week2/release";
fs.mkdirSync(OUT, { recursive: true });

// Serve built dist/ (exact commit beb4bd7) on local port 4179
const srv = spawn("npx", ["vite", "preview", "--port", "4179", "--host", "127.0.0.1"], {
  cwd: "/workspace/incremental-game-lab/sugar-railway",
  stdio: "ignore",
});
await new Promise((r) => setTimeout(r, 1800));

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
  await page.goto("http://127.0.0.1:4179/incremental-game-lab/sugar-railway/", { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__SUGAR_GAME__ && window.__SUGAR_GAME__.world?.ready), { timeout: 25000 });
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__SUGAR_GAME__ && window.__SUGAR_GAME__.world?.ready), { timeout: 25000 });
  await page.waitForTimeout(800);

  // Dismiss intro comic if open so we see fresh 蔗節成長 cleanly
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.ui.seenComics.add("ch0"); g.ui.seenComics.add("ch1"); g.ui.seenComics.add("ch2"); g.ui.seenComics.add("ch3");
    if (g.ui.activeComic) g.ui.closeComic();
    g.ui.setViewMode("tree");
  });
  await page.waitForTimeout(700);

  // === 1. Capture 5 Painted Growing Stages of 蔗節成長 ===
  await page.screenshot({ path: path.join(OUT, "sprint6d_cane_stage0.png") });
  const stage0Audit = await page.evaluate(() => {
    const hud = document.querySelector(".top-hud")?.getBoundingClientRect();
    const nodes = Array.from(document.querySelectorAll(".cane-node")).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.id, top: Math.round(r.top), bot: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), txt: el.innerText.replace(/\s+/g, " ") };
    });
    return { hudBot: hud ? Math.round(hud.bottom) : 0, nodes };
  });
  console.log("Stage 0 audit:", JSON.stringify(stage0Audit));

  // Record short cane-growth purchase video (stage 0 -> stage 1)
  const growDir = "/tmp/s6d_grow_frames";
  fs.mkdirSync(growDir, { recursive: true });
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.engine.state.resources.silver = 500;
    g.engine.state.stats.lifetimeSilver = 500;
    g.ui.update(g.engine.getSnapshot());
  });
  await page.waitForTimeout(300);
  for (let i = 0; i < 6; i++) {
    await page.screenshot({ path: path.join(growDir, "f_" + String(i).padStart(3, "0") + ".png") });
    await page.waitForTimeout(90);
  }
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.ui.treeView._tryBuyBuilding("cane_farmer", false);
    g.ui.update(g.engine.getSnapshot());
  });
  for (let i = 6; i < 24; i++) {
    await page.screenshot({ path: path.join(growDir, "f_" + String(i).padStart(3, "0") + ".png") });
    await page.waitForTimeout(85);
  }
  await page.screenshot({ path: path.join(OUT, "sprint6d_cane_stage1.png") });

  // Stage 2: +stone_mill
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.engine.state.resources.silver = 5000;
    g.engine.state.stats.lifetimeSilver = 5000;
    g.engine.buyBuilding("stone_mill");
    g.engine.buyUpgrade("upg_manual_ox_whip");
    g.ui.update(g.engine.getSnapshot());
    g.ui.treeView.centerOnActiveNode(true);
  });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: path.join(OUT, "sprint6d_cane_stage2.png") });

  // Stage 3: +kongming_pots
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.engine.state.resources.silver = 25000;
    g.engine.state.stats.lifetimeSilver = 25000;
    g.engine.buyBuilding("kongming_pots");
    g.engine.buyUpgrade("upg_three_oxen_shift");
    g.ui.update(g.engine.getSnapshot());
    g.ui.treeView.centerOnActiveNode(true);
  });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: path.join(OUT, "sprint6d_cane_stage3.png") });

  // Stage 4: +sugar_funnel + all Era-1 leaves
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.engine.state.resources.silver = 100000;
    g.engine.state.stats.lifetimeSilver = 100000;
    g.engine.buyBuilding("sugar_funnel");
    g.engine.buyUpgrade("upg_fourth_pot_lime");
    g.engine.buyUpgrade("upg_wet_clay_bleach");
    g.engine.buyUpgrade("upg_sugar_guild_contract");
    g.ui.update(g.engine.getSnapshot());
    g.ui.treeView.centerOnActiveNode(true);
  });
  await page.waitForTimeout(1300);
  await page.screenshot({ path: path.join(OUT, "sprint6d_cane_stage4.png") });

  // Check zero raw IDs on 蔗節成長
  const rawCheck = await page.evaluate(() => document.querySelector("#cane-nodes")?.innerText || "");
  console.log("Raw ID leak check (should be false):", /upg_/.test(rawCheck));

  // === 2. Switch to Scene View & Verify All 4 Whole Seamless Stages + Zero 0-value Chips ===
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.ui.setViewMode("scene");
    g.world.workBoostTimer = 0;
    // Stage 0: empty lot (only cane_farmer)
    g.engine.state.buildings.stone_mill = 0;
    g.engine.state.buildings.kongming_pots = 0;
    g.engine.state.buildings.sugar_funnel = 0;
    g.engine.state.resources.rawSugar = 0;
    g.engine.state.resources.whiteSugar = 0;
    const snap = g.engine.getSnapshot();
    for (const b of snap.buildings) g.world.buildingLevels[b.id] = b.level;;
    g.ui.update(snap);
  });
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(OUT, "sprint6d_scene_stage0.png") });

  // Stage 1: +stone_mill
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.engine.state.buildings.stone_mill = 1;
    g.engine.state.resources.rawSugar = 0;
    const snap = g.engine.getSnapshot();
    for (const b of snap.buildings) g.world.buildingLevels[b.id] = b.level;;
    g.ui.update(snap);
  });
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(OUT, "sprint6d_scene_stage1.png") });

  // Stage 2: +stone_mill + kongming_pots (with rawSugar === 0 to verify chip is HIDDEN!)
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.engine.state.buildings.kongming_pots = 1;
    g.engine.state.resources.rawSugar = 0;
    const snap = g.engine.getSnapshot();
    for (const b of snap.buildings) g.world.buildingLevels[b.id] = b.level;;
    g.ui.update(snap);
  });
  await page.waitForTimeout(1100);
  const chipCheck = await page.evaluate(() => document.querySelector("#res-chips")?.innerText || "");
  console.log("Chips at Stage 2 with rawSugar=0 (should NOT contain 含蜜赤糖 0):", JSON.stringify(chipCheck));
  await page.screenshot({ path: path.join(OUT, "sprint6d_scene_stage2.png") });

  // Stage 3: All 3 buildings unlocked
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.engine.state.buildings.sugar_funnel = 1;
    g.engine.state.resources.rawSugar = 12;
    const snap = g.engine.getSnapshot();
    for (const b of snap.buildings) g.world.buildingLevels[b.id] = b.level;;
    g.ui.update(snap);
  });
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(OUT, "sprint6d_scene_stage3.png") });

  // === 3. REAL CDP Two-Finger Pinch Zoom Test! ===
  const zoomBefore = await page.evaluate(() => window.__SUGAR_GAME__.world.camTarget.zoom);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { id: 1, x: 165, y: 460 },
      { id: 2, x: 245, y: 460 },
    ],
  });
  for (let step = 1; step <= 8; step++) {
    const spread = 40 + step * 16;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        { id: 1, x: 205 - spread, y: 460 },
        { id: 2, x: 205 + spread, y: 460 },
      ],
    });
    await page.waitForTimeout(35);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(500);
  const zoomAfterPinch = await page.evaluate(() => ({
    targetZoom: Number(window.__SUGAR_GAME__.world.camTarget.zoom.toFixed(2)),
    camZoom: Number(window.__SUGAR_GAME__.world.cam.zoom.toFixed(2)),
  }));
  console.log("CDP Two-Finger Pinch Zoom:", zoomBefore, "->", JSON.stringify(zoomAfterPinch));
  await page.screenshot({ path: path.join(OUT, "sprint6d_pinch_zoom.png") });

  // Reset camera cleanly for 4-Period Daily Schedule recording
  await page.evaluate(() => { window.__SUGAR_GAME__.world.resetCamera(); });
  await page.waitForTimeout(600);

  // === 4. Verify ALL 4 Time-of-Day Daily Schedule Periods (morning, noon, dusk, night) ===
  const todDir = "/tmp/s6d_tod_frames";
  fs.mkdirSync(todDir, { recursive: true });
  let frameNum = 0;
  for (const period of ["morning", "noon", "dusk", "night"]) {
    await page.evaluate((p) => {
      const g = window.__SUGAR_GAME__;
      g.world.setTimeOfDay(p);
      g.world.workBoostTimer = 0;
      for (const st of Object.values(g.world._dailyWorkers)) { st.wpIdx = 0; st.wait = 0; }
    }, period);
    await page.waitForTimeout(2600);
    const dbg = await page.evaluate(() => window.__SUGAR_GAME__.world.workerScheduleDebug);
    console.log("Period " + period + " workers:", JSON.stringify(dbg));
    await page.screenshot({ path: path.join(OUT, "sprint6d_tod_" + period + ".png") });
    for (let k = 0; k < 10; k++) {
      await page.screenshot({ path: path.join(todDir, "f_" + String(frameNum++).padStart(3, "0") + ".png") });
      await page.waitForTimeout(140);
    }
  }

  // === 5. Reload Persistence Verification ===
  await page.evaluate(() => { window.__SUGAR_GAME__.engine.save(); });
  const preReload = await page.evaluate(() => ({
    silver: Math.round(window.__SUGAR_GAME__.engine.state.resources.silver),
    mill: window.__SUGAR_GAME__.engine.state.buildings.stone_mill,
    pots: window.__SUGAR_GAME__.engine.state.buildings.kongming_pots,
    funnel: window.__SUGAR_GAME__.engine.state.buildings.sugar_funnel,
  }));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => Boolean(window.__SUGAR_GAME__ && window.__SUGAR_GAME__.world?.ready), { timeout: 25000 });
  const postReload = await page.evaluate(() => ({
    silver: Math.round(window.__SUGAR_GAME__.engine.state.resources.silver),
    mill: window.__SUGAR_GAME__.engine.state.buildings.stone_mill,
    pots: window.__SUGAR_GAME__.engine.state.buildings.kongming_pots,
    funnel: window.__SUGAR_GAME__.engine.state.buildings.sugar_funnel,
  }));
  console.log("Reload persistence:", JSON.stringify({ preReload, postReload }));
  console.log("Console/Page errors:", errors.length, errors.slice(0, 5));
} finally {
  await browser.close();
  srv.kill();
}
