import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { chromium } from "playwright-core";

const LIVE_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/";
const RELEASE_DIR = "/workspace/weekly-game-lab/week2/release";
const RUN_SOAK = process.argv.includes("--soak");
const CAPTURE_VIDEO = process.argv.includes("--video");

fs.mkdirSync(RELEASE_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--use-gl=angle",
      "--use-angle=swiftshader",
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: "zh-TW",
    ...(CAPTURE_VIDEO
      ? { recordVideo: { dir: "/tmp/sugar-video", size: { width: 390, height: 844 } } }
      : {}),
  });

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    if (res.status() >= 400 && !res.url().includes("favicon")) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  console.log("Opening live URL:", LIVE_URL);
  await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__SUGAR_GAME__), { timeout: 45000 });
  // Wait for loading screen to disappear and 3D scene to settle
  await page.waitForTimeout(2200);

  // Check layout overflow
  const overflowCheck = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    stats: window.__SUGAR_GAME__.world.getStats(),
  }));
  console.log("Initial check:", JSON.stringify(overflowCheck));

  // 1. Capture Era 1 Hero Screenshot
  await page.screenshot({ path: path.join(RELEASE_DIR, "sprint1_era1.png") });
  console.log("Saved sprint1_era1.png");

  // 2. Test manual press + orbit drag
  const camBefore = await page.evaluate(() => window.__SUGAR_GAME__.world.camera.position.toArray());
  await page.mouse.move(195, 420);
  await page.mouse.down();
  await page.mouse.move(115, 390, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const camAfter = await page.evaluate(() => window.__SUGAR_GAME__.world.camera.position.toArray());
  const camMoved = Math.hypot(camAfter[0] - camBefore[0], camAfter[2] - camBefore[2]) > 0.5;
  console.log("Orbit drag moved camera:", camMoved);

  // Reset camera
  await page.click("#btn-cam");
  await page.waitForTimeout(300);

  // Click manual press 15 times to get >= 15 silver
  for (let i = 0; i < 16; i++) {
    await page.click("#btn-manual-press");
  }
  await page.waitForTimeout(350);
  const silverAfterPress = await page.evaluate(() => window.__SUGAR_GAME__.engine.getSnapshot().silver);
  console.log("Silver after 16 presses:", silverAfterPress.toFixed(1));

  // 3. Open cane_farmer card, verify explanation card content & buy x1
  await page.click('.b-card[data-bid="cane_farmer"]');
  await page.waitForTimeout(400);
  const cardText = await page.textContent("#sheet-body");
  const hasCardFields =
    cardText.includes("效果與產能") &&
    cardText.includes("策略用意") &&
    cardText.includes("建議購買時機") &&
    cardText.includes("臺灣糖業歷史小知識");
  console.log("Bottom sheet card has all required fields:", hasCardFields);

  // Capture Building Explanation Card screenshot!
  await page.screenshot({ path: path.join(RELEASE_DIR, "sprint1_card.png") });
  console.log("Saved sprint1_card.png");

  // Buy x1
  await page.click("#cta-buy-building");
  await page.waitForTimeout(300);
  const cfLv = await page.evaluate(
    () => window.__SUGAR_GAME__.engine.getSnapshot().buildings.find((b) => b.id === "cane_farmer").level
  );
  console.log("cane_farmer level after buy:", cfLv);
  await page.click("#sheet-close");
  await page.waitForTimeout(250);

  // Test batch buy mode switching
  await page.click('.buy-mode-btn[data-mode="10"]');
  await page.click('.buy-mode-btn[data-mode="max"]');
  await page.click('.buy-mode-btn[data-mode="1"]');

  // Test tabs: Upgrades, Codex, Ledger + Backup export/import
  for (const tab of ["upgrades", "prestige", "codex", "ledger"]) {
    await page.click(`.tab-btn[data-tab="${tab}"]`);
    await page.waitForTimeout(250);
    if (tab === "ledger") {
      await page.click("#btn-export-save");
      await page.waitForTimeout(150);
      const code = await page.inputValue("#backup-code-box");
      console.log("Backup code exported length:", code.length);
      await page.click("#btn-import-save");
      await page.waitForTimeout(150);
    }
  }
  await page.click("#sheet-close");
  await page.waitForTimeout(250);

  // 4. Test Prestige Layer 1 (Era 2) & Layer 2 (Era 3) + capture Era 3 Golden Dusk screenshot!
  await page.evaluate(() => {
    const eng = window.__SUGAR_GAME__.engine;
    eng.state.resources.silver = 120000;
    eng.state.stats.runSilver = 120000;
    eng.state.stats.lifetimeSilver = 120000;
    eng.doPrestige(1);
  });
  await page.waitForTimeout(700);
  const era2Val = await page.evaluate(() => window.__SUGAR_GAME__.engine.getSnapshot().era);
  console.log("Era after Layer 1 prestige:", era2Val);
  await page.click("#btn-close-cinematic").catch(() => {});

  // Switch to Era 3 & Dusk to showcase Bridgehead Modern Factory + 5-point Steam Train!
  await page.evaluate(() => {
    const eng = window.__SUGAR_GAME__.engine;
    eng.state.resources.silver = 9000000;
    eng.state.stats.runSilver = 9000000;
    eng.state.stats.lifetimeSilver = 9000000;
    eng.doPrestige(2);
    window.__SUGAR_GAME__.ui.viewEraOverride = null;
    window.__SUGAR_GAME__.world.setEra(3);
    window.__SUGAR_GAME__.world.setTimeOfDay("dusk");
    window.__SUGAR_GAME__.ui.el.btnTime.textContent = "黃昏";
    window.__SUGAR_GAME__.ui.el.btnEraView.textContent = "時代三";
  });
  await page.click("#btn-close-cinematic").catch(() => {});
  await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(RELEASE_DIR, "sprint1_era3.png") });
  console.log("Saved sprint1_era3.png");

  // 5. Test Reload + 2-hour Offline Progress Modal
  await page.evaluate(() => {
    const eng = window.__SUGAR_GAME__.engine;
    eng.state.buildings.cane_farmer = 5;
    eng.state.buildings.stone_mill = 3;
    eng.state.buildings.kongming_pots = 2;
    eng.save();
    const raw = localStorage.getItem("tw_sugar_railway_save_v1");
    if (raw) {
      const parsed = JSON.parse(raw);
      parsed.lastSavedAt = Date.now() - 2 * 3600 * 1000;
      parsed.savedAt = Date.now() - 2 * 3600 * 1000;
      parsed.lastTickAt = Date.now() - 2 * 3600 * 1000;
      localStorage.setItem("tw_sugar_railway_save_v1", JSON.stringify(parsed));
    }
  });
  await page.reload({ waitUntil: "networkidle", timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__SUGAR_GAME__), { timeout: 45000 });
  await page.waitForTimeout(1200);
  const offlineVisible = await page.isVisible("#btn-close-offline");
  console.log("Offline modal appeared after 2h away:", offlineVisible);
  if (offlineVisible) await page.click("#btn-close-offline");

  // 6. Optional 16s Demo Video choreography (recorded directly from live URL!)
  if (CAPTURE_VIDEO) {
    // Reset to fresh Era 1 afternoon for clean showcase video
    await page.evaluate(() => {
      window.__SUGAR_GAME__.engine.resetSave();
      window.__SUGAR_GAME__.world.setEra(1);
      window.__SUGAR_GAME__.world.setTimeOfDay("afternoon");
      window.__SUGAR_GAME__.world.resetCamera();
    });
    await page.waitForTimeout(1200);
    // Record a clean separate video context so the MP4 is exactly 17 seconds of pure showcase!
    await context.close();

    const vidCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
      locale: "zh-TW",
      recordVideo: { dir: "/tmp/sugar-demo-clean", size: { width: 390, height: 844 } },
    });
    const vp = await vidCtx.newPage();
    await vp.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 60000 });
    await vp.waitForFunction(() => Boolean(window.__SUGAR_GAME__), { timeout: 45000 });
    await vp.waitForTimeout(1500);

    // 0-5s: Era 1 afternoon, smooth camera orbit around Tangbu Mill & walking bull
    await vp.mouse.move(195, 430);
    await vp.mouse.down();
    await vp.mouse.move(95, 420, { steps: 30 });
    await vp.mouse.up();
    await vp.waitForTimeout(2500);

    // 5-8s: Open building card briefly, buy cane_farmer, close
    await vp.evaluate(() => {
      window.__SUGAR_GAME__.engine.state.resources.silver = 120;
    });
    await vp.click('.b-card[data-bid="stone_mill"]');
    await vp.waitForTimeout(2200);
    await vp.click("#sheet-close");
    await vp.waitForTimeout(600);

    // 8-12s: Switch to Era 2 Red-Brick Improved Mill
    await vp.click("#btn-era-view");
    await vp.waitForTimeout(3500);

    // 12-18s: Switch to Era 3 Modern Sugar Factory + 5-Point Steam Train at Golden Dusk!
    await vp.click("#btn-era-view");
    await vp.click("#btn-time"); // dusk
    await vp.waitForTimeout(5500);

    const videoPath = await vp.video().path();
    await vidCtx.close();

    // Trim initial loading screen (first ~3s) and encode crisp H.264 MP4 (15-18s)
    const outMp4 = path.join(RELEASE_DIR, "sprint1_demo.mp4");
    execSync(
      `ffmpeg -y -loglevel error -ss 3 -i "${videoPath}" -t 17 -c:v libx264 -pix_fmt yuv420p -movflags +faststart -vf "scale=390:844" "${outMp4}"`,
      { stdio: "inherit" }
    );
    console.log("Saved sprint1_demo.mp4");
  }

  // 7. Optional 5-minute soak test
  if (RUN_SOAK) {
    console.log("Starting 5-minute soak test on live URL...");
    const soakCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      hasTouch: true,
      isMobile: true,
    });
    const sp = await soakCtx.newPage();
    sp.on("console", (m) => { if (m.type() === "error") consoleErrors.push("[soak] " + m.text()); });
    sp.on("pageerror", (e) => pageErrors.push("[soak] " + e.message));
    await sp.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 60000 });
    await sp.waitForFunction(() => Boolean(window.__SUGAR_GAME__), { timeout: 45000 });

    const samples = [];
    for (let min = 0; min <= 5; min++) {
      if (min > 0) await sp.waitForTimeout(60000);
      const s = await sp.evaluate(() => ({
        stats: window.__SUGAR_GAME__.world.getStats(),
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      }));
      samples.push({ min, ...s });
      console.log(`Soak min ${min}:`, JSON.stringify(s));
    }
    await soakCtx.close();
  }

  await browser.close();

  console.log("=== QA SUMMARY ===");
  console.log("Console errors:", consoleErrors.length, consoleErrors);
  console.log("Page errors:", pageErrors.length, pageErrors);
  console.log("Failed requests:", failedRequests.length, failedRequests);

  if (consoleErrors.length || pageErrors.length || failedRequests.length) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
