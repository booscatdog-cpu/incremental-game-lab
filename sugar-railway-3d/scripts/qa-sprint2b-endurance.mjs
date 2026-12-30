import fs from "fs";
import { chromium } from "playwright-core";

const LIVE_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?v=" + Date.now();
const OUT_JSON = "/workspace/weekly-game-lab/week2/release/sprint2b_qa_report.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader"],
  });
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("CONSOLE: " + m.text()); });

  await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForFunction(() => window.__SUGAR_GAME__?.world?.assets, { timeout: 35000 });
  await sleep(1200);

  // 1. Audit bounding boxes & buffalo forward walking in Era 1
  const auditEra1 = await page.evaluate(() => window.__SUGAR_GAME__.world.getAuditReport());

  // 2. Mobile touch full flow: press cane x16 -> open building card -> buy -> close sheet
  for (let i = 0; i < 16; i++) await page.click("#btn-manual-press");
  await sleep(250);
  const silverBeforeBuy = await page.textContent("#hud-silver");

  await page.locator("#building-dock .b-card").first().click();
  await sleep(250);
  const sheetOpened = await page.evaluate(() => !document.querySelector("#sheet-backdrop")?.classList.contains("hidden"));
  const buyBtn = page.locator("#sheet-body button.cta-seal, #sheet-body button").first();
  if (await buyBtn.count()) await buyBtn.click().catch(() => {});
  await sleep(250);
  await page.evaluate(() => window.__SUGAR_GAME__.ui.closeSheet());
  await sleep(250);
  const lvAfterBuy = await page.evaluate(() => window.__SUGAR_GAME__.engine.getSnapshot().buildings[0].level);
  const silverAfterBuy = await page.textContent("#hud-silver");

  // 3. Era 2 & Era 3 Preview UI Consistency + Audit + Return button
  await page.click("#btn-era-view");
  await page.waitForFunction(() => window.__SUGAR_GAME__.world.currentEra === 2 && window.__SUGAR_GAME__.world.eraTransition === null, { timeout: 15000 });
  await sleep(400);
  const auditEra2 = await page.evaluate(() => window.__SUGAR_GAME__.world.getAuditReport());
  const era2Hud = await page.evaluate(() => ({
    caption: document.querySelector("#hud-era-caption")?.textContent,
    btnText: document.querySelector("#btn-era-view")?.textContent,
    previewBannerVisible: getComputedStyle(document.querySelector("#preview-banner")).display !== "none",
    actionStripHidden: getComputedStyle(document.querySelector(".action-strip")).display === "none",
    previewDockVisible: getComputedStyle(document.querySelector("#preview-dock")).display !== "none",
  }));

  await page.click("#btn-era-view");
  await page.waitForFunction(() => window.__SUGAR_GAME__.world.currentEra === 3 && window.__SUGAR_GAME__.world.eraTransition === null, { timeout: 15000 });
  await sleep(400);
  const auditEra3 = await page.evaluate(() => window.__SUGAR_GAME__.world.getAuditReport());
  const era3Hud = await page.evaluate(() => ({
    caption: document.querySelector("#hud-era-caption")?.textContent,
    btnText: document.querySelector("#btn-era-view")?.textContent,
    previewBannerVisible: getComputedStyle(document.querySelector("#preview-banner")).display !== "none",
    actionStripHidden: getComputedStyle(document.querySelector(".action-strip")).display === "none",
    previewDockVisible: getComputedStyle(document.querySelector("#preview-dock")).display !== "none",
  }));

  await page.click("#btn-preview-return");
  await page.waitForFunction(() => window.__SUGAR_GAME__.world.currentEra === 1, { timeout: 10000 });
  await sleep(300);
  const returnedToEra1 = await page.evaluate(() => window.__SUGAR_GAME__.world.currentEra === 1 && getComputedStyle(document.querySelector("#preview-banner")).display === "none");

  // 4. All 5 bottom tabs
  const tabsOk = [];
  for (const tab of ["upgrades", "prestige", "codex", "ledger", "world"]) {
    await page.click(`.tab-btn[data-tab="${tab}"]`);
    await sleep(140);
    tabsOk.push(tab);
  }

  // 5. Reload persistence check
  await page.reload({ waitUntil: "networkidle", timeout: 45000 });
  await page.waitForFunction(() => window.__SUGAR_GAME__?.world?.assets, { timeout: 35000 });
  const persistedLv = await page.evaluate(() => window.__SUGAR_GAME__.engine.getSnapshot().buildings[0].level);

  // 6. 5-Minute (300s) Endurance Test sampling every 60s across Era 1 & Era 3
  const samples = [];
  const sampleStats = async (sec) => {
    const st = await page.evaluate(() => {
      const w = window.__SUGAR_GAME__.world;
      const stats = w.getStats();
      const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
      return {
        era: w.currentEra,
        fps: stats.fps,
        smokeCount: stats.smokeCount,
        heapMB: mem,
        silver: window.__SUGAR_GAME__.engine.getSnapshot().silverText,
      };
    });
    samples.push({ sec, ...st });
    fs.appendFileSync("/tmp/qa2b_progress.log", `[${new Date().toISOString()}] t=${sec}s ${JSON.stringify(st)}\n`);
  };

  fs.writeFileSync("/tmp/qa2b_progress.log", "START\n");
  await sampleStats(0);
  for (let m = 1; m <= 5; m++) {
    await sleep(60000);
    if (m === 3) {
      await page.evaluate(() => {
        window.__SUGAR_GAME__.ui.viewEraOverride = 3;
        window.__SUGAR_GAME__.world.setEra(3, false);
        window.__SUGAR_GAME__.ui.update(window.__SUGAR_GAME__.engine.getSnapshot());
      });
      await sleep(500);
    }
    await sampleStats(m * 60);
  }

  const report = {
    liveUrl: LIVE_URL,
    timestampUtc: new Date().toISOString(),
    errors,
    errorCount: errors.length,
    mobileTouchFlow: {
      silverBeforeBuy,
      sheetOpened,
      lvAfterBuy,
      silverAfterBuy,
      returnedToEra1,
      tabsTested: tabsOk,
      persistedLv,
    },
    previewConsistency: { era2Hud, era3Hud },
    audit: {
      era1Overlaps: auditEra1.overlaps,
      era2Overlaps: auditEra2.overlaps,
      era3Overlaps: auditEra3.overlaps,
      buffalo: auditEra1.buffalo,
    },
    endurance300s: {
      durationSec: 300,
      samples,
      passed: errors.length === 0 && samples.length === 6,
    },
  };
  fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));
  fs.appendFileSync("/tmp/qa2b_progress.log", "DONE\n");
  await ctx.close();
  await browser.close();
}

main().catch((e) => {
  fs.appendFileSync("/tmp/qa2b_progress.log", "ERR: " + e.stack + "\n");
  process.exit(1);
});
