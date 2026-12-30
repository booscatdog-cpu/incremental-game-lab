import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { chromium } from "playwright-core";

const LIVE_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?v=" + Date.now();
const AUDIT_DIR = "/workspace/weekly-game-lab/week2/audit";
const RELEASE_DIR = "/workspace/weekly-game-lab/week2/release";
fs.mkdirSync(AUDIT_DIR, { recursive: true });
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
  });

  const page = await context.newPage();
  const errors = [];
  const failedReqs = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("CONSOLE: " + m.text()); });
  page.on("requestfailed", (r) => failedReqs.push(r.url()));

  await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForFunction(() => window.__SUGAR_WORLD__ && window.__SUGAR_WORLD__.assets, { timeout: 35000 });
  await page.waitForTimeout(1800);

  const report = { url: LIVE_URL, errors, failedReqs, eras: {} };

  for (const era of [1, 2, 3]) {
    if (era > 1) {
      await page.click("#btn-era-view");
      await page.waitForTimeout(1600);
    }
    await page.evaluate((e) => {
      window.__SUGAR_WORLD__.setTimeOfDay(e === 3 ? "dusk" : "afternoon");
      window.__SUGAR_WORLD__.resetCamera();
    }, era);
    await page.waitForTimeout(1200);

    // Default player view screenshot
    await page.screenshot({ path: path.join(RELEASE_DIR, `sprint2_era${era}.png`) });

    // Mathematical audit (plus 2nd sample 0.5s later for Era 1 buffalo leg gait verification)
    const audit1 = await page.evaluate(() => window.__SUGAR_WORLD__.getAuditReport());
    await page.waitForTimeout(550);
    const audit2 = await page.evaluate(() => window.__SUGAR_WORLD__.getAuditReport());
    report.eras[era] = {
      audit1,
      legMoved: era === 1 ? Math.abs((audit2.buffaloAudit?.legFLRotX || 0) - (audit1.buffaloAudit?.legFLRotX || 0)) > 0.05 : null,
    };

    // Hide HUD temporarily for clean architectural 8-angle + top-down + close-up inspection
    await page.evaluate(() => {
      document.querySelectorAll(".hud-top, .side-controls, .hud-bottom, .bottom-nav").forEach((el) => (el.style.visibility = "hidden"));
    });

    // 8 orbital angles around scene (r = 21, y = 9.5)
    const anglePaths = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cx = Math.cos(a) * 21.5;
      const cz = Math.sin(a) * 21.5;
      await page.evaluate(([x, z]) => window.__SUGAR_WORLD__.setCameraPose([x, 9.8, z], [0, 1.4, -0.5]), [cx, cz]);
      await page.waitForTimeout(260);
      const p = path.join(AUDIT_DIR, `era${era}_ang${i}.png`);
      await page.screenshot({ path: p });
      anglePaths.push(p);
    }

    // Stitch 8 angles into 4x2 contact sheet
    const sheetPath = path.join(AUDIT_DIR, `audit_era${era}_8angles.png`);
    execSync(
      `ffmpeg -y ${anglePaths.map((p) => `-i "${p}"`).join(" ")} -filter_complex "xstack=inputs=8:layout=0_0|w0_0|w0+w1_0|w0+w1+w2_0|0_h0|w0_h0|w0+w1_h0|w0+w1+w2_h0,scale=1600:-1" "${sheetPath}"`,
      { stdio: "ignore" }
    );

    // Top-down architectural layout shot
    await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([0.01, 31.0, 2.5], [0, 0, -1.0]));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(AUDIT_DIR, `audit_era${era}_top.png`) });

    // Era-specific close-ups!
    if (era === 1) {
      // Close-up 1: Water buffalo + stone mill (2 frames 0.45s apart)
      await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([3.4, 1.9, 3.8], [-2.2, 1.15, -1.2]));
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(AUDIT_DIR, "audit_era1_buffalo_a.png") });
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(AUDIT_DIR, "audit_era1_buffalo_b.png") });

      // Close-up 2: Kongming house exterior chimney + smoke
      await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([10.5, 5.2, 3.6], [5.8, 2.8, -2.5]));
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(AUDIT_DIR, "audit_era1_chimney.png") });

      // Close-up 3: Sugar funnel shed (wiki_sugar_27 match)
      await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([9.8, 3.2, 8.2], [6.4, 1.2, 3.1]));
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(AUDIT_DIR, "audit_era1_funnel.png") });
    } else if (era === 2) {
      // Close-up: Red-brick improved mill & chimney
      await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([7.5, 6.2, 8.5], [-0.5, 3.2, -2.8]));
      await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(AUDIT_DIR, "audit_era2_close.png") });
    } else if (era === 3) {
      // Close-up: Twin smokestacks + five-point train yard (ntu_39643 match!)
      await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([8.5, 6.5, 13.5], [0.5, 3.8, -1.5]));
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(AUDIT_DIR, "audit_era3_close.png") });
    }

    // Restore HUD
    await page.evaluate(() => {
      document.querySelectorAll(".hud-top, .side-controls, .hud-bottom, .bottom-nav").forEach((el) => (el.style.visibility = "visible"));
    });
  }

  fs.writeFileSync(path.join(AUDIT_DIR, "audit_report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
