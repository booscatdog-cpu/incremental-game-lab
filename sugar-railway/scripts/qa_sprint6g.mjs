
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const outDir = "/workspace/weekly-game-lab/week2/release";
fs.mkdirSync(outDir, { recursive: true });

const srv = spawn("npx", ["vite", "preview", "--port", "4189", "--host", "127.0.0.1"], {
  cwd: "/workspace/incremental-game-lab/sugar-railway",
  stdio: "ignore",
});
await new Promise((r) => setTimeout(r, 1800));
const url = "http://127.0.0.1:4189/incremental-game-lab/sugar-railway/";

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu-sandbox"],
});
const context = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2.6,
  isMobile: true,
  hasTouch: true,
});
const page = await context.newPage();

const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push("console: " + msg.text());
});
page.on("pageerror", (err) => errors.push("pageerror: " + err.message));

try {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__SUGAR_GAME__ && window.__SUGAR_WORLD?.ready, { timeout: 15000 });
  await page.waitForTimeout(700);

  // Dismiss comics and ensure world view
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    for (const c of ["ch0", "ch1", "ch2", "ch3"]) g.ui.seenComics.add(c);
    if (g.ui.activeComic) g.ui.closeComic();
    if (g.ui.setViewMode) g.ui.setViewMode("world");
  });

  // Unlock all 4 workers continuously (no reload!)
  await page.evaluate(() => {
    const { engine, world, ui } = window.__SUGAR_GAME__;
    engine.state.resources.silver = 50000;
    engine.state.stats.lifetimeSilver = 50000;
    for (const id of ["cane_farmer", "stone_mill", "kongming_pots", "sugar_funnel"]) {
      engine.buyBuilding(id);
    }
    world.workBoostTimer = 0;
    ui.update(engine.getSnapshot());
  });
  await page.waitForTimeout(500);

  // 1. Verify natural real-time clock progression at timeCycleSpeed = 1 (~100s/period)
  const t0 = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    elapsed: window.__SUGAR_WORLD.timeOfDayElapsed,
    periodDuration: window.__SUGAR_WORLD.periodDuration,
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
  }));
  await page.waitForTimeout(2500);
  const t1 = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    elapsed: window.__SUGAR_WORLD.timeOfDayElapsed,
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
  }));
  console.log("Real-time check (2.5s):", {
    periodDuration: t0.periodDuration,
    deltaSec: Number((t1.elapsed - t0.elapsed).toFixed(2)),
    period: t1.period,
    btnIcon: t1.btnIcon,
  });

  // Settle farmer at dusk wash spot so we can photograph the wooden wash basin prop!
  await page.evaluate(() => {
    const w = window.__SUGAR_WORLD;
    const st = w.actors.farmer;
    if (st) {
      st.stepIdx = 0;
      st.mode = "act";
      st.timer = 9;
      st.x = 332;
      st.y = 1155;
    }
  });
  await page.waitForFunction(() => window.__SUGAR_WORLD.workerScheduleDebug?.farmer?.clip === "farmer_wash_canal", { timeout: 6000 });
  await page.waitForTimeout(250);
  const duskInfo = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
    workers: window.__SUGAR_WORLD.workerScheduleDebug,
  }));
  await page.screenshot({ path: path.join(outDir, "sprint6g_cycle_dusk_wash.png") });
  console.log("Captured dusk_wash:", duskInfo.period, duskInfo.btnIcon, duskInfo.workers?.farmer);

  // 2. Watch a FULL natural automatic cycle (dusk -> night -> morning -> noon -> dusk) using timeCycleSpeed = 28 (zero manual setTimeOfDay!)
  await page.evaluate(() => {
    window.__SUGAR_WORLD.timeCycleSpeed = 28;
    window.__SUGAR_WORLD.timeOfDayElapsed = 94;
  });

  // Wait for natural transition into night & capture mid-fade!
  await page.waitForFunction(() => window.__SUGAR_WORLD.timeOfDay === "night", { timeout: 6000 });
  await page.waitForTimeout(320);
  const midNight = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    prev: window.__SUGAR_WORLD._prevTimeOfDay,
    blend: Number(window.__SUGAR_WORLD._todBlend.toFixed(2)),
    weights: window.__SUGAR_WORLD._getTodWeights(),
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
  }));
  await page.screenshot({ path: path.join(outDir, "sprint6g_cycle_transition_dusk_to_night.png") });
  console.log("Captured mid dusk->night transition:", midNight);

  // Full night + workers walking to night routine
  await page.waitForFunction(() => window.__SUGAR_WORLD._todBlend >= 0.99, { timeout: 6000 });
  await page.waitForTimeout(600);
  const nightSnap = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
    workers: window.__SUGAR_WORLD.workerScheduleDebug,
  }));
  await page.screenshot({ path: path.join(outDir, "sprint6g_cycle_night.png") });
  console.log("Captured natural night:", nightSnap.period, nightSnap.btnIcon);

  // Natural auto-transition night -> morning
  await page.waitForFunction(() => window.__SUGAR_WORLD.timeOfDay === "morning", { timeout: 8000 });
  await page.waitForFunction(() => window.__SUGAR_WORLD._todBlend >= 0.99, { timeout: 6000 });
  await page.waitForTimeout(600);
  const morningSnap = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
    workers: window.__SUGAR_WORLD.workerScheduleDebug,
  }));
  await page.screenshot({ path: path.join(outDir, "sprint6g_cycle_morning.png") });
  console.log("Captured natural morning:", morningSnap.period, morningSnap.btnIcon);

  // Natural auto-transition morning -> noon
  await page.waitForFunction(() => window.__SUGAR_WORLD.timeOfDay === "noon", { timeout: 8000 });
  await page.waitForFunction(() => window.__SUGAR_WORLD._todBlend >= 0.99, { timeout: 6000 });
  await page.waitForTimeout(600);
  const noonSnap = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
    workers: window.__SUGAR_WORLD.workerScheduleDebug,
  }));
  await page.screenshot({ path: path.join(outDir, "sprint6g_cycle_noon.png") });
  console.log("Captured natural noon:", noonSnap.period, noonSnap.btnIcon);

  // Natural auto-transition noon -> dusk (completes full 4-period natural cycle!)
  await page.waitForFunction(() => window.__SUGAR_WORLD.timeOfDay === "dusk", { timeout: 8000 });
  await page.evaluate(() => { window.__SUGAR_WORLD.timeCycleSpeed = 1; });
  await page.waitForTimeout(2200);

  // 3. Test manual tap on top time button: advances period (dusk -> night) & resets timer!
  const beforeTap = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    elapsed: Number(window.__SUGAR_WORLD.timeOfDayElapsed.toFixed(2)),
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
  }));
  await page.tap("#btn-time");
  await page.waitForTimeout(250);
  const afterTap = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    elapsed: Number(window.__SUGAR_WORLD.timeOfDayElapsed.toFixed(2)),
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
    savedTod: JSON.parse(localStorage.getItem("tw_sugar_railway_save_v1") || "{}").timeOfDay,
  }));
  console.log("Manual tap test:", { beforeTap, afterTap });

  // 4. Reload persistence verification (after full continuous cycle!)
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__SUGAR_GAME__ && window.__SUGAR_WORLD?.ready, { timeout: 15000 });
  await page.waitForTimeout(500);
  const afterReload = await page.evaluate(() => ({
    period: window.__SUGAR_WORLD.timeOfDay,
    btnIcon: document.querySelector("#btn-time")?.textContent?.trim(),
  }));
  console.log("After reload persistence:", afterReload);
  console.log("Errors count:", errors.length, errors);
} finally {
  await browser.close();
  srv.kill();
}
if (errors.length > 0) process.exit(1);
