import { chromium } from "playwright-core";

const URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?pb=" + Date.now();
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
await page.waitForTimeout(1400);

const skipBtn = page.locator("button:has-text('跳過')");
if (await skipBtn.isVisible({ timeout: 8000 }).catch(() => false)) {
  await skipBtn.click();
  await page.waitForTimeout(600);
}

// Click manual press 5 times to unlock 林阿水〈初榨微汗〉 live!
const pressBtn = page.locator("#btn-press");
for (let i = 0; i < 5; i++) {
  await pressBtn.click();
  await page.waitForTimeout(120);
}
await page.waitForTimeout(350);

const bannerVisible = await page.locator(".pb-unlock-banner").isVisible().catch(() => false);
await page.screenshot({ path: "/workspace/weekly-game-lab/week2/release/sprint4_batch2_unlock.png" });

// Open Photobook tab
await page.locator("#nav-photo").click();
await page.waitForTimeout(550);
const cardCount = await page.locator(".pb-card").count();
const unlockedCount = await page.locator(".pb-card.is-unlocked").count();
const lockedCount = await page.locator(".pb-card.is-locked").count();
await page.screenshot({ path: "/workspace/weekly-game-lab/week2/release/sprint4_batch2_photobook.png" });

console.log("PHOTOBOOK_QA:", JSON.stringify({ bannerVisible, cardCount, unlockedCount, lockedCount }));
console.log("ERRORS_COUNT:", errors.length, errors);

await browser.close();
