import { chromium } from "playwright-core";

const URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?depth=" + Date.now();
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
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
await page.waitForTimeout(1500);

const skipBtn = page.locator("button:has-text('跳過')");
if (await skipBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
  await skipBtn.click();
  await page.waitForTimeout(900);
}

await page.waitForTimeout(2200);
await page.screenshot({ path: "/workspace/weekly-game-lab/week2/release/fix_depth_era1.png" });

const stats = await page.evaluate(() => {
  const w = window.__SUGAR_WORLD__;
  return {
    ready: w?.ready ?? null,
    occluders: w?.manifest?.occluders ? Object.keys(w.manifest.occluders) : [],
    buffalo: w?.buffaloDebug ?? null,
  };
});
console.log("LIVE_STATS:", JSON.stringify(stats));
console.log("ERRORS_COUNT:", errors.length, errors);

await browser.close();
