import { chromium } from "playwright-core";

const URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?b3fix=" + Date.now();
const REL = "/workspace/weekly-game-lab/week2/release";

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

// Pre-seed xiulan_1 unlocked so after 5 presses both ashui_1 & xiulan_1 real photos are visible live!
await page.addInitScript(() => {
  localStorage.setItem(
    "sugar_railway_photos_v1",
    JSON.stringify({ unlocked: ["xiulan_1"], meta: { manualPresses: 0, peakSilver: 0 } })
  );
});

await page.goto(URL, { waitUntil: "networkidle", timeout: 45000 });
await page.waitForTimeout(1400);

const skipBtn = page.locator("button:has-text('跳過')");
if (await skipBtn.isVisible({ timeout: 6000 }).catch(() => false)) {
  await skipBtn.click();
  await page.waitForTimeout(600);
}

// 1) Live scene screenshot with 240px B-model farmer & master workers
await page.screenshot({ path: REL + "/sprint4_batch3_live_scene.png" });

// 2) Click press 5 times to genuinely unlock ashui_1 live!
const pressBtn = page.locator("#btn-press");
for (let i = 0; i < 5; i++) {
  await pressBtn.click();
  await page.waitForTimeout(120);
}
await page.waitForTimeout(400);
const bannerVisible = await page.locator(".pb-unlock-banner").isVisible().catch(() => false);

// 3) Open Photobook tab -> capture BOTH unlocked real photos (ashui_1 & xiulan_1) + silhouettes!
await page.locator("#nav-photo").click();
await page.waitForTimeout(650);
const cardCount = await page.locator(".pb-card").count();
const unlockedCount = await page.locator(".pb-card.is-unlocked").count();
const realTagCount = await page.locator(".pb-tag.unlocked").count();
await page.screenshot({ path: REL + "/sprint4_batch3_live_photobook.png" });

// 4) Open Lightbox on ashui_1
await page.locator('.pb-card[data-pid="ashui_1"]').click();
await page.waitForTimeout(450);
const lbVisible = await page.locator(".pb-lightbox").isVisible().catch(() => false);
await page.screenshot({ path: REL + "/sprint4_batch3_live_lightbox.png" });

console.log("BATCH3_LIVE_QA:", JSON.stringify({ bannerVisible, cardCount, unlockedCount, realTagCount, lbVisible, errorCount: errors.length, errors }));
await browser.close();
