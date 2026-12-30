import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { chromium } from "playwright-core";

const LIVE_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?v=" + Date.now();
const ARCHIVE_3D_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway-3d/";
const RELEASE_DIR = "/workspace/weekly-game-lab/week2/release";
const AUDIT_DIR = "/tmp/sprint3-audit";
const VID_DIR = "/tmp/sprint3-video";
fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.mkdirSync(AUDIT_DIR, { recursive: true });
fs.rmSync(VID_DIR, { recursive: true, force: true });
fs.mkdirSync(VID_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  // Quick check that 3D archive & root index respond 200
  const checkCtx = await browser.newContext();
  const checkPage = await checkCtx.newPage();
  const r3d = await checkPage.goto(ARCHIVE_3D_URL, { waitUntil: "domcontentloaded", timeout: 25000 });
  const rRoot = await checkPage.goto("https://booscatdog-cpu.github.io/incremental-game-lab/", { waitUntil: "domcontentloaded", timeout: 25000 });
  console.log("ARCHIVE_3D_STATUS:", r3d.status(), "ROOT_STATUS:", rRoot.status());
  await checkCtx.close();

  // Mobile portrait (412x915) live capture + touch QA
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
  await page.waitForTimeout(700);

  // 1. Prologue Comic auto-opened! Capture & step through 2 panels -> skip
  const comicVisible = await page.locator("#comic-overlay").isVisible();
  console.log("PROLOGUE_COMIC_AUTO_OPENED:", comicVisible);
  if (comicVisible) {
    await page.screenshot({ path: path.join(AUDIT_DIR, "01_comic_p1.png") });
    await page.waitForTimeout(1600);
    await page.click("#comic-next");
    await page.waitForTimeout(1500);
    await page.click("#comic-skip");
    await page.waitForTimeout(400);
  }

  // 2. Era 1 Clean Default Living World screenshot (sprint3_era1.png)
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(RELEASE_DIR, "sprint3_era1.png") });
  await page.screenshot({ path: path.join(AUDIT_DIR, "02_era1_default.png") });

  // Verify buffalo facing matches dx across 6 samples
  const bufChecks = [];
  for (let i = 0; i < 6; i++) {
    const st = await page.evaluate(() => window.__SUGAR_GAME__.world.getStats());
    const ok = (st.buffalo.dx >= 0 && st.buffalo.facing === 1) || (st.buffalo.dx < 0 && st.buffalo.facing === -1);
    bufChecks.push({ ...st.buffalo, fps: st.fps, ok });
    await page.waitForTimeout(350);
  }
  console.log("BUFFALO_CHECKS:", JSON.stringify(bufChecks));

  // 3. Zoom in on Buffalo & Sugar Mill (3.2s)
  await page.evaluate(() => window.__SUGAR_GAME__.world.focusBuilding("stone_mill"));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(AUDIT_DIR, "03_buffalo_closeup.png") });
  await page.waitForTimeout(2000);
  await page.evaluate(() => window.__SUGAR_GAME__.world.resetCamera());
  await page.waitForTimeout(700);

  // 4. Tap Press CTA 5 times (flying coins + rolling numbers!)
  for (let i = 0; i < 5; i++) {
    await page.click("#btn-press");
    await page.waitForTimeout(180);
  }
  // Seed extra silver so we can demo long-press continuous accelerating upgrades smoothly
  await page.evaluate(() => {
    window.__SUGAR_GAME__.engine.state.resources.silver += 6000; window.__SUGAR_GAME__.ui.update(window.__SUGAR_GAME__.engine.getSnapshot());
  });
  await page.waitForTimeout(350);

  // 5. Long-press on Stone Mill building in 2.5D world -> opens Quick Action Menu!
  const millPos = await page.evaluate(() => window.__SUGAR_GAME__.world.getBuildingScreenPos("stone_mill"));
  await page.mouse.move(millPos.x, millPos.y);
  await page.mouse.down();
  await page.waitForTimeout(520);
  await page.mouse.up();
  await page.waitForTimeout(450);
  const qmVisible = await page.locator(".quick-menu").isVisible();
  console.log("LONG_PRESS_QUICK_MENU:", qmVisible);
  await page.screenshot({ path: path.join(AUDIT_DIR, "04_quick_menu.png") });

  // 6. Long-press the Upgrade button inside Quick Menu for 1.3s to verify continuous accelerating buy!
  const qmBuyBtn = page.locator(".quick-menu .hold-buy-btn");
  if (await qmBuyBtn.isVisible()) {
    const box = await qmBuyBtn.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1350);
    await page.mouse.up();
  }
  await page.waitForTimeout(400);
  // If Chapter 1 comic popped up on stone_mill Lv.1, show it briefly then skip!
  if (await page.locator("#comic-overlay").isVisible()) {
    console.log("CH1_COMIC_TRIGGERED: true");
    await page.waitForTimeout(1100);
    await page.click("#comic-skip");
    await page.waitForTimeout(300);
  }
  const millLvAfterHold = await page.evaluate(() => window.__SUGAR_GAME__.world.buildingLevels.stone_mill);
  console.log("MILL_LEVEL_AFTER_LONG_PRESS_BUY:", millLvAfterHold);

  // Close quick menu if still open
  if (await page.locator("#qm-bg").isVisible()) {
    await page.click("#qm-bg", { position: { x: 10, y: 10 } });
    await page.waitForTimeout(250);
  }

  // 7. Tap Boiling House (kongming_pots) -> Concise 1-2 sentence Building Card -> open Codex
  const potPos = await page.evaluate(() => window.__SUGAR_GAME__.world.getBuildingScreenPos("kongming_pots"));
  await page.mouse.click(potPos.x, potPos.y);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(AUDIT_DIR, "05_building_card.png") });
  await page.waitForTimeout(900);
  await page.click("#sheet-close");
  await page.waitForTimeout(300);

  // 8. Upgrade all 4 buildings to Lv.6 & test Night Mode visual!
  await page.evaluate(() => {
    const eng = window.__SUGAR_GAME__.engine;
    eng.state.resources.silver += 500000;
    for (const id of ["cane_farmer", "stone_mill", "kongming_pots", "sugar_funnel"]) {
      for (let k = 0; k < 6; k++) eng.buyBuilding(id, 1);
    }
  });
  await page.waitForTimeout(400);
  while (await page.locator("#comic-overlay").isVisible()) {
    await page.click("#comic-skip");
    await page.waitForTimeout(200);
  }
  await page.click("#btn-time"); // dusk -> night
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(AUDIT_DIR, "06_night_upgraded.png") });

  // Also test Era 2 & Era 3 preview and Power-Save toggle
  await page.click("#btn-time"); // night -> morning
  await page.click("#btn-era"); // Era 2
  await page.waitForTimeout(400);
  await page.click("#btn-era"); // Era 3
  await page.waitForTimeout(400);
  await page.click("#btn-era"); // back to Era 1
  await page.click("#btn-power"); // ON
  await page.waitForTimeout(200);
  await page.click("#btn-power"); // OFF

  const finalStats = await page.evaluate(() => window.__SUGAR_GAME__.world.getStats());
  console.log("FINAL_STATS:", JSON.stringify(finalStats));
  console.log("ERRORS_COUNT:", errors.length);
  if (errors.length) console.log("ERRORS:", errors.join("\n"));

  const vidPath = await page.video().path();
  await ctx.close();
  await browser.close();

  // Convert recorded webm to crisp 18-second H.264 MP4 at release path
  const outMp4 = path.join(RELEASE_DIR, "sprint3_demo.mp4");
  execSync(`ffmpeg -y -i "${vidPath}" -t 19 -c:v libx264 -pix_fmt yuv420p -crf 22 -movflags +faststart "${outMp4}"`, { stdio: "pipe" });
  console.log("SAVED_MP4:", outMp4, fs.statSync(outMp4).size, "bytes");
}

main().catch((e) => {
  console.error("QA_FAILED:", e);
  process.exit(1);
});
