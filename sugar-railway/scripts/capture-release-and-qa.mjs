import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { chromium } from "playwright-core";

const LIVE_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?v=" + Date.now();
const RELEASE_DIR = "/workspace/weekly-game-lab/week2/release";
const REFS_DIR = "/workspace/weekly-game-lab/week2/refs";
const TMP_DIR = "/tmp/sprint2-cap";
fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

async function launchContext(recordVideo = false) {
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
    ...(recordVideo ? { recordVideo: { dir: TMP_DIR, size: { width: 390, height: 844 } } } : {}),
  });
  return { browser, context };
}

async function main() {
  const report = { url: LIVE_URL, finalAudit: {}, uiChecks: {}, soak: {}, errors: [], failedReqs: [] };

  // ================================================================
  // PART 1: Final Audit + Release Era Screenshots + 4 Comparison Renders
  // ================================================================
  {
    const { browser, context } = await launchContext(false);
    const page = await context.newPage();
    page.on("pageerror", (e) => report.errors.push("PAGEERROR: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") report.errors.push("CONSOLE: " + m.text()); });
    page.on("requestfailed", (r) => report.failedReqs.push(r.url()));

    await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForFunction(() => window.__SUGAR_WORLD__ && window.__SUGAR_WORLD__.assets, { timeout: 35000 });
    await page.waitForTimeout(1800);

    for (const era of [1, 2, 3]) {
      if (era > 1) {
        await page.click("#btn-era-view");
        await page.waitForTimeout(2100); // wait for transition & banner to settle cleanly
      }
      await page.evaluate((e) => {
        window.__SUGAR_WORLD__.setTimeOfDay(e === 3 ? "dusk" : "afternoon");
        window.__SUGAR_WORLD__.resetCamera();
      }, era);
      await page.waitForTimeout(1000);

      // Final clean release screenshot for each era
      await page.screenshot({ path: path.join(RELEASE_DIR, `sprint2_era${era}.png`) });

      const a1 = await page.evaluate(() => window.__SUGAR_WORLD__.getAuditReport());
      await page.waitForTimeout(550);
      const a2 = await page.evaluate(() => window.__SUGAR_WORLD__.getAuditReport());
      report.finalAudit[era] = {
        buildingOverlaps: a1.buildingOverlaps,
        treeOverlaps: a1.treeOverlaps,
        buffaloAudit: a1.buffaloAudit,
        legMoved: era === 1 ? Math.abs((a2.buffaloAudit?.legFLRotX || 0) - (a1.buffaloAudit?.legFLRotX || 0)) > 0.05 : null,
        chimneys: a1.chimneys,
      };

      // Capture matched-angle HUD-free 3D shots for side-by-side comparison plates!
      await page.evaluate(() => {
        document.querySelectorAll(".hud-top, .side-controls, .hud-bottom, .bottom-nav, .era-transition-banner").forEach((el) => (el.style.visibility = "hidden"));
      });
      if (era === 1) {
        // Angle matching ntu_35293_tangbu.jpg (conical thatched mill + buffalo + cane pile)
        await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([5.8, 3.6, 7.6], [-2.2, 2.2, -1.2]));
        await page.waitForTimeout(450);
        await page.screenshot({ path: path.join(TMP_DIR, "cmp_3d_tangbu.png") });

        // Angle matching wiki_sugar_27.jpg (brick-pillar molasses vat shelter + thatched lean-to + sugar funnels)
        await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([10.5, 2.8, 8.2], [6.4, 1.3, 3.3]));
        await page.waitForTimeout(450);
        await page.screenshot({ path: path.join(TMP_DIR, "cmp_3d_funnel.png") });
      } else if (era === 3) {
        // Angle matching wiki_sugar_16.jpg (modern factory + twin smokestacks + molasses tanks)
        await page.evaluate(() => {
          window.__SUGAR_WORLD__.setTimeOfDay("afternoon");
          window.__SUGAR_WORLD__.setCameraPose([-11.5, 6.2, 13.8], [-1.5, 3.8, -3.5]);
        });
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(TMP_DIR, "cmp_3d_factory.png") });

        // Angle matching ntu_39643_cane_train.jpg (twin-track five-point train yard + factory twin stacks)
        await page.evaluate(() => {
          window.__SUGAR_WORLD__.setTimeOfDay("dusk");
          window.__SUGAR_WORLD__.setCameraPose([10.5, 4.8, 13.8], [-0.5, 3.2, -1.5]);
        });
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(TMP_DIR, "cmp_3d_train.png") });
      }
      await page.evaluate(() => {
        document.querySelectorAll(".hud-top, .side-controls, .hud-bottom, .bottom-nav, .era-transition-banner").forEach((el) => (el.style.visibility = "visible"));
      });
    }

    // UI Flow & Bug Fix Checks (mobile touch)
    await page.click("#btn-era-view"); // back to Era 1
    await page.waitForTimeout(500);
    // Tap press button 15 times to buy cane_farmer
    for (let i = 0; i < 16; i++) {
      await page.click("#btn-manual-press");
    }
    await page.waitForTimeout(400);
    const firstDock = page.locator(".b-card").first();
    await firstDock.click();
    await page.waitForTimeout(400);
    const silverAfterBuy = await page.textContent("#hud-silver");

    // Verify side-controls top vs alert-row bottom (zero overlap!)
    const layoutOverlap = await page.evaluate(() => {
      const side = document.querySelector(".side-controls")?.getBoundingClientRect();
      const alert = document.querySelector(".alert-row")?.getBoundingClientRect();
      return { sideTop: side?.top, alertBottom: alert?.bottom, overlaps: side && alert ? side.top < alert.bottom : false };
    });

    // Check tabs
    for (const tab of ["upgrades", "prestige", "codex", "ledger", "world"]) {
      await page.click(`.tab-btn[data-tab="${tab}"]`);
      await page.waitForTimeout(180);
    }

    // Check power-save toggle
    await page.click("#btn-powersave");
    await page.waitForTimeout(250);
    await page.click("#btn-powersave");

    report.uiChecks = { silverAfterBuy, layoutOverlap };
    await browser.close();
  }

  // ================================================================
  // PART 2: Stitch 4 Side-by-Side "Historical Photo vs 3D Model" Plates
  // ================================================================
  const pairs = [
    {
      ref: path.join(REFS_DIR, "ntu_35293_tangbu.jpg"),
      shot: path.join(TMP_DIR, "cmp_3d_tangbu.png"),
      out: path.join(RELEASE_DIR, "compare_tangbu.png"),
      leftTitle: "歷史老照片｜舊式糖廍（臺大圖書館數位典藏 #35293）",
      rightTitle: "遊戲 3D 重建｜第一時代・清末舊式糖廍與水牛拉石車",
    },
    {
      ref: path.join(REFS_DIR, "wiki_sugar_27.jpg"),
      shot: path.join(TMP_DIR, "cmp_3d_funnel.png"),
      out: path.join(RELEASE_DIR, "compare_funnel_shed.png"),
      leftTitle: "歷史老照片｜臺灣砂糖蜜貯藏庫與糖漏（Wikimedia Commons）",
      rightTitle: "遊戲 3D 重建｜第一時代・磚柱糖蜜大木桶與糖間漏缽",
    },
    {
      ref: path.join(REFS_DIR, "wiki_sugar_16.jpg"),
      shot: path.join(TMP_DIR, "cmp_3d_factory.png"),
      out: path.join(RELEASE_DIR, "compare_modern_factory.png"),
      leftTitle: "歷史老照片｜阿緱製糖工場與雙煙囪（Wikimedia Commons）",
      rightTitle: "遊戲 3D 重建｜第三時代・新式糖廠、雙煙囪與糖蜜槽",
    },
    {
      ref: path.join(REFS_DIR, "ntu_39643_cane_train.jpg"),
      shot: path.join(TMP_DIR, "cmp_3d_train.png"),
      out: path.join(RELEASE_DIR, "compare_five_point_train.png"),
      leftTitle: "歷史老照片｜屏東製糖工場與運蔗列車（臺大圖書館 #39643）",
      rightTitle: "遊戲 3D 重建｜第三時代・雙軌五分車調車場與蒸汽列車",
    },
  ];

  // Use Python PIL (Pillow) if available, else ffmpeg hstack for crisp side-by-side plates with Traditional Chinese headers!
  const pyStitch = `
import os
from PIL import Image, ImageDraw, ImageFont

pairs = ${JSON.stringify(pairs)}
font_paths = [
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
font_path = next((p for p in font_paths if os.path.exists(p)), None)
font = ImageFont.truetype(font_path, 22) if font_path else ImageFont.load_default()

W, H, HDR = 640, 520, 48
for p in pairs:
    left = Image.open(p["ref"]).convert("RGB")
    right = Image.open(p["shot"]).convert("RGB")
    # Center-crop & resize both to W x H cleanly
    def fit(im, tw, th):
        iw, ih = im.size
        scale = max(tw / iw, th / ih)
        nw, nh = int(iw * scale), int(ih * scale)
        im = im.resize((nw, nh), Image.LANCZOS)
        x0 = (nw - tw) // 2
        y0 = (nh - th) // 2
        return im.crop((x0, y0, x0 + tw, y0 + th))
    canvas = Image.new("RGB", (W * 2 + 12, H + HDR), (38, 28, 22))
    draw = ImageDraw.Draw(canvas)
    canvas.paste(fit(left, W, H), (0, HDR))
    canvas.paste(fit(right, W, H), (W + 12, HDR))
    draw.text((16, 12), p["leftTitle"], fill=(250, 240, 220), font=font)
    draw.text((W + 28, 12), p["rightTitle"], fill=(250, 225, 165), font=font)
    canvas.save(p["out"], quality=95)
    print("Saved comparison:", p["out"])
`;
  fs.writeFileSync(path.join(TMP_DIR, "stitch.py"), pyStitch);
  try {
    console.log(execSync(`python3 "${path.join(TMP_DIR, "stitch.py")}"`).toString());
  } catch (e) {
    // Fallback to ffmpeg hstack if Pillow not installed
    for (const p of pairs) {
      execSync(`ffmpeg -y -i "${p.ref}" -i "${p.shot}" -filter_complex "[0:v]scale=640:520:force_original_aspect_ratio=increase,crop=640:520[l];[1:v]scale=640:520:force_original_aspect_ratio=increase,crop=640:520[r];[l][r]hstack=inputs=2" "${p.out}"`, { stdio: "ignore" });
      console.log("Saved ffmpeg comparison:", p.out);
    }
  }

  // ================================================================
  // PART 3: Record 18-second Live Demo Video (sprint2_demo.mp4)
  // ================================================================
  {
    const { browser, context } = await launchContext(true);
    const page = await context.newPage();
    await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForFunction(() => window.__SUGAR_WORLD__ && window.__SUGAR_WORLD__.assets, { timeout: 35000 });
    await page.waitForTimeout(1200);

    // 0-5s: Era 1 close-up of walking water buffalo + stone mill -> pull back to Era 1 full view & chimney smoke
    await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([4.2, 2.5, 4.6], [-2.2, 1.2, -1.2]));
    await page.waitForTimeout(3200);
    await page.evaluate(() => window.__SUGAR_WORLD__.resetCamera());
    await page.waitForTimeout(2600);

    // 6-11s: Smooth Era 1 -> Era 2 transition + red-brick improved mill & moving pushcart!
    await page.click("#btn-era-view");
    await page.waitForTimeout(4800);

    // 11-18s: Smooth Era 2 -> Era 3 transition + five-point steam train running & twin smokestacks!
    await page.click("#btn-era-view");
    await page.waitForTimeout(6800);

    const videoPath = await page.video().path();
    await context.close();
    await browser.close();

    // Trim initial loading & encode crisp H.264 MP4 (17-19s)
    const outMp4 = path.join(RELEASE_DIR, "sprint2_demo.mp4");
    execSync(`ffmpeg -y -ss 2.2 -i "${videoPath}" -t 18 -c:v libx264 -pix_fmt yuv420p -crf 22 -movflags +faststart "${outMp4}"`, { stdio: "ignore" });
    console.log("Saved demo video:", outMp4);
  }

  // ================================================================
  // PART 4: 5-Minute Continuous Soak Test on Live URL (300 seconds)
  // ================================================================
  {
    const { browser, context } = await launchContext(false);
    const page = await context.newPage();
    const soakErrors = [];
    page.on("pageerror", (e) => soakErrors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") soakErrors.push(m.text()); });

    await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForFunction(() => window.__SUGAR_WORLD__ && window.__SUGAR_WORLD__.assets, { timeout: 35000 });
    await page.waitForTimeout(1000);

    const samples = [];
    const totalSec = 300;
    const stepSec = 30;
    for (let s = 0; s <= totalSec; s += stepSec) {
      if (s > 0) {
        // Interact periodically during soak (press cane, cycle era every 60s)
        await page.click("#btn-manual-press").catch(() => {});
        if (s % 60 === 0) await page.click("#btn-era-view").catch(() => {});
      }
      const stats = await page.evaluate(() => ({
        ...window.__SUGAR_WORLD__.getStats(),
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      }));
      samples.push({ tSec: s, ...stats });
      console.log(`Soak t=${s}s: era=${stats.era} fps=${stats.fps} draw=${stats.drawCalls} geo=${stats.geometries} tex=${stats.textures} heap=${stats.heapMB}MB`);
      if (s < totalSec) await page.waitForTimeout(stepSec * 1000);
    }

    report.soak = { durationSec: totalSec, errors: soakErrors, samples };
    await browser.close();
  }

  fs.writeFileSync(path.join(RELEASE_DIR, "sprint2_qa_report.json"), JSON.stringify(report, null, 2));
  console.log("=== ALL RELEASE DELIVERABLES & 5-MIN SOAK COMPLETE ===");
  console.log(JSON.stringify({ finalAudit: report.finalAudit, uiChecks: report.uiChecks, errors: report.errors, failedReqs: report.failedReqs, soakErrors: report.soak.errors }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
