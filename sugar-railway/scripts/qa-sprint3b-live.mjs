import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { chromium } from "playwright-core";

const LIVE_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?s3b=" + Date.now();
const RELEASE_DIR = "/workspace/weekly-game-lab/week2/release";
const VID_DIR = "/tmp/sprint3b-vid";
fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.rmSync(VID_DIR, { recursive: true, force: true });
fs.mkdirSync(VID_DIR, { recursive: true });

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
    recordVideo: { dir: VID_DIR, size: { width: 412, height: 915 } },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("CONSOLE: " + m.text()); });

  await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForFunction(() => window.__SUGAR_GAME__?.world?.ready === true, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);

  // Verify Huninn font loaded
  const fontsLoaded = await page.evaluate(() => [...document.fonts].filter(f => f.status === "loaded").map(f => f.family));
  console.log("FONTS_LOADED:", [...new Set(fontsLoaded)]);

  // 1. Prologue Comic (cute cel-shaded + Huninn font + speech bubble tail!) -> sprint3b_comic.png
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(RELEASE_DIR, "sprint3b_comic.png") });
  await page.waitForTimeout(1200);
  await page.click("#comic-next"); // panel 2
  await page.waitForTimeout(1200);
  await page.click("#comic-skip");
  await page.waitForTimeout(450);

  // 2. Era 1 Live Cel-Harmonized World with 4 Adult Female Workers -> sprint3b_era1.png
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(RELEASE_DIR, "sprint3b_era1.png") });

  // 3. Tap Press CTA 4 times (flying coins + rolling numbers)
  for (let i = 0; i < 4; i++) {
    await page.click("#btn-press");
    await page.waitForTimeout(180);
  }

  // 4. Seed silver & open Buildings sheet -> REPRODUCE EXACT LONG-PRESS-TO-COMIC SCENARIO!
  await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    g.engine.state.resources.silver += 50000; g.engine.state.resources.cane += 200; g.engine.state.stats.lifetimeSilver = (g.engine.state.stats.lifetimeSilver || 0) + 50000;
    g.ui.update(g.engine.getSnapshot());
  });
  await page.click('button[data-tab="buildings"]');
  await page.waitForTimeout(400);

  // Long-press cane_farmer first to demo continuous accelerating buy (for 0.9s -> buys multiple levels!)
  const caneBtn = page.locator('.hold-buy-btn[data-bid="cane_farmer"]');
  await caneBtn.dispatchEvent("pointerdown", { button: 0, bubbles: true, cancelable: true });
  await page.waitForTimeout(950);
  await caneBtn.dispatchEvent("pointerup", { button: 0, bubbles: true });
  const caneLv = await page.evaluate(() => window.__SUGAR_GAME__.engine.state.buildings.cane_farmer);
  console.log("CANE_LV_AFTER_HOLD:", caneLv);
  await page.waitForTimeout(300);

  // Now LONG-PRESS stone_mill WITHOUT releasing pointerup -> Chapter 1 Comic auto-opens!
  const millBtn = page.locator('.hold-buy-btn[data-bid="stone_mill"]');
  await millBtn.dispatchEvent("pointerdown", { button: 0, bubbles: true, cancelable: true });
  await page.waitForTimeout(1600);

  const comicHoldCheck = await page.evaluate(() => {
    const g = window.__SUGAR_GAME__;
    const fx = document.getElementById("fx-layer");
    return {
      comicOpen: Boolean(g.ui.activeComic),
      comicId: g.ui.activeComic?.chapter?.id || null,
      holdTimerActive: Boolean(g.ui._holdTimer),
      millLvImmediate: g.engine.state.buildings.stone_mill,
      fxHidden: fx.classList.contains("fx-hidden"),
      fxChildren: fx.children.length,
    };
  });
  // Wait 1.0s MORE without pointerup to prove timer stays dead & millLv never climbs!
  await page.waitForTimeout(1000);
  const millLvAfterWait = await page.evaluate(() => window.__SUGAR_GAME__.engine.state.buildings.stone_mill);
  console.log("COMIC_OVERLAY_FIX_CHECK:", JSON.stringify({ ...comicHoldCheck, millLvAfterWait }));

  // Advance to Chapter 1 Panel 3/4 (exact screen from owner's iQOO 15 bug report!) -> fix_comic_overlay.png
  await page.click("#comic-next");
  await page.waitForTimeout(350);
  await page.click("#comic-next");
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(RELEASE_DIR, "fix_comic_overlay.png") });
  await page.waitForTimeout(1200);
  await page.click("#comic-skip");
  await page.waitForTimeout(400);

  // 5. Buffalo close-up for 2.2s in video
  await page.evaluate(() => window.__SUGAR_GAME__.world.focusBuilding("stone_mill"));
  await page.waitForTimeout(2200);

  const stats = await page.evaluate(() => window.__SUGAR_GAME__.world.getStats());
  console.log("FINAL_STATS:", JSON.stringify(stats));
  console.log("ERRORS_COUNT:", errors.length);
  if (errors.length) console.log("ERRORS:", errors.join("\n"));

  const vidPath = await page.video().path();
  await ctx.close();
  await browser.close();

  const outMp4 = path.join(RELEASE_DIR, "sprint3b_demo.mp4");
  execSync(`ffmpeg -y -i "${vidPath}" -t 16 -c:v libx264 -pix_fmt yuv420p -crf 22 -movflags +faststart "${outMp4}"`, { stdio: "pipe" });
  console.log("SAVED_MP4:", outMp4, fs.statSync(outMp4).size, "bytes");
}

main().catch((e) => { console.error(e); process.exit(1); });
