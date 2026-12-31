import { chromium } from "playwright-core";
import fs from "node:fs";

const URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?s5=" + Date.now();
const REL = "/workspace/weekly-game-lab/week2/release";

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--use-gl=angle", "--use-angle=swiftshader"],
});
const context = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();

const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(URL, { waitUntil: "networkidle", timeout: 45000 });
await page.waitForTimeout(1400);

const skipBtn = page.locator("button:has-text('跳過')");
if (await skipBtn.isVisible({ timeout: 6000 }).catch(() => false)) {
  await skipBtn.click();
  await page.waitForTimeout(500);
}

// Hide HUD slightly? No, keep real game UI visible or capture canvas cleanly — let's record the real live canvas at 60fps!
const telemetry = [];

const webmBase64 = await page.evaluate(async () => {
  const world = window.__SUGAR_WORLD;
  const canvas = world.canvas;
  const stream = canvas.captureStream(60);
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const statsLog = [];
  const sampleStats = (tag) => {
    const st = world.getStats();
    statsLog.push({ tag, ...st });
  };

  rec.start(250);

  // 0.0 - 3.6s: Grounded Water Buffalo close-up
  world.focusOnPoint(344, 882, 2.35);
  await sleep(1200); sampleStats("buffalo_1");
  await sleep(1200); sampleStats("buffalo_2");
  await sleep(1200); sampleStats("buffalo_3");

  // 3.6 - 7.2s: Farmer (蔗農) chopping cycle + cane leaves
  world.focusOnPoint(344, 1072, 2.55);
  await sleep(1800); sampleStats("farmer_1");
  await sleep(1800); sampleStats("farmer_2");

  // 7.2 - 10.8s: Master (熬糖師傅) stirring + syrup inspection
  world.focusOnPoint(576, 1028, 2.55);
  await sleep(1800); sampleStats("master_1");
  await sleep(1800); sampleStats("master_2");

  // 10.8 - 14.8s: Driver (牛車夫) walking, unloading & turning around
  world.focusOnPoint(435, 1068, 2.20);
  await sleep(2000); sampleStats("driver_1");
  await sleep(2000); sampleStats("driver_2");

  // 14.8 - 18.0s: Funnel Worker (糖漏工人) mud-sealing + wiping brow
  world.focusOnPoint(612, 695, 2.75);
  await sleep(1600); sampleStats("funnel_1");
  await sleep(1600); sampleStats("funnel_2");

  world.resetCamera();
  await sleep(400);

  await new Promise((resolve) => {
    rec.onstop = resolve;
    rec.stop();
  });

  const blob = new Blob(chunks, { type: mime });
  const ab = await blob.arrayBuffer();
  const bytes = new Uint8Array(ab);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  window.__S5_STATS = statsLog;
  return btoa(bin);
});

const statsLog = await page.evaluate(() => window.__S5_STATS || []);
fs.writeFileSync(REL + "/sprint5_anim_demo.webm", Buffer.from(webmBase64, "base64"));

console.log("RECORDED_WEBM_BYTES:", fs.statSync(REL + "/sprint5_anim_demo.webm").size);
console.log("TELEMETRY:", JSON.stringify(statsLog));
console.log("ERRORS_COUNT:", errors.length, errors);
await browser.close();
