import { chromium } from "playwright-core";

const LIVE_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?endurance=" + Date.now();
const DURATION_MS = 300000; // Full 5-minute endurance test

async function main() {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  const ctx = await browser.newContext({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("CONSOLE: " + m.text()); });

  await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForFunction(() => window.__SUGAR_GAME__?.world?.ready === true, { timeout: 30000 });
  await page.waitForTimeout(700);
  if (await page.locator("#comic-skip").isVisible()) {
    await page.click("#comic-skip");
    await page.waitForTimeout(200);
  }

  const samples = [];
  const t0 = Date.now();
  let step = 0;
  while (Date.now() - t0 < DURATION_MS) {
    step++;
    // Periodic realistic player interactions
    if (step % 2 === 0) await page.click("#btn-press").catch(() => {});
    if (step % 5 === 0) {
      await page.evaluate(() => {
        const g = window.__SUGAR_GAME__;
        const b = g.engine.getSnapshot().buildings.find((x) => x.era === 1 && x.affordable);
        if (b) g.engine.buyBuilding(b.id, 1);
      });
    }
    if (await page.locator("#comic-skip").isVisible().catch(() => false)) {
      await page.click("#comic-skip").catch(() => {});
    }
    if (step % 6 === 0) {
      const m = await page.evaluate(() => ({
        tSec: Math.round(performance.now() / 1000),
        fps: window.__SUGAR_GAME__.world.getStats().fps,
        particles: window.__SUGAR_GAME__.world.getStats().particles,
        heapMB: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1)) : null,
      }));
      samples.push(m);
    }
    await page.waitForTimeout(5000);
  }

  const fpsList = samples.map((s) => s.fps);
  const minFps = Math.min(...fpsList);
  const avgFps = Math.round(fpsList.reduce((a, b) => a + b, 0) / fpsList.length);
  const heaps = samples.map((s) => s.heapMB).filter((v) => v !== null);
  console.log("ENDURANCE_5MIN_DONE:", JSON.stringify({
    durationSec: Math.round((Date.now() - t0) / 1000),
    samplesCount: samples.length,
    minFps,
    avgFps,
    heapStartMB: heaps[0] ?? null,
    heapEndMB: heaps[heaps.length - 1] ?? null,
    errorsCount: errors.length,
  }));
  if (errors.length) console.log("ENDURANCE_ERRORS:", errors.join("\n"));

  await ctx.close();
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
