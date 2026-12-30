import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { chromium } from "playwright-core";

const LIVE_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?v=" + Date.now();
const RELEASE_DIR = "/workspace/weekly-game-lab/week2/release";
const REFS_DIR = "/workspace/weekly-game-lab/week2/refs";
const AUDIT_DIR = "/workspace/weekly-game-lab/week2/audit2b";
const TMP_DIR = "/tmp/sprint2b-live";
fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.mkdirSync(AUDIT_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

async function launchBrowser() {
  return chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader"],
  });
}

async function main() {
  const browser = await launchBrowser();

  // ========================================================
  // PART A: Mobile Portrait (412x915) Release Shots + 18s Demo Video + Mobile Touch QA
  // ========================================================
  const vidDir = path.join(TMP_DIR, "video");
  fs.mkdirSync(vidDir, { recursive: true });
  const mCtx = await browser.newContext({
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    recordVideo: { dir: vidDir, size: { width: 412, height: 915 } },
  });
  const mPage = await mCtx.newPage();
  const errors = [];
  mPage.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
  mPage.on("console", (m) => { if (m.type() === "error") errors.push("CONSOLE: " + m.text()); });

  await mPage.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
  await mPage.waitForFunction(() => window.__SUGAR_GAME__?.world?.assets, { timeout: 35000 });
  await mPage.waitForFunction(() => window.__SUGAR_GAME__.world.eraTransition === null, { timeout: 15000 });
  await mPage.waitForTimeout(1200);

  // 1. Era 1 live mobile screenshot
  await mPage.screenshot({ path: path.join(RELEASE_DIR, "sprint2b_era1.png") });
  const auditEra1 = await mPage.evaluate(() => window.__SUGAR_GAME__.world.getAuditReport());

  // Video segment 1: Era 1 default view (2.5s) -> Buffalo close-up walking forward (4.5s)
  await mPage.waitForTimeout(1500);
  await mPage.evaluate(() => {
    window.__SUGAR_GAME__.world.setCameraPose([2.8, 2.3, 4.9], [-2.2, 1.15, -1.2]);
  });
  await mPage.waitForTimeout(4500);

  // Verify buffalo forward walking dot product after animation frames
  const buffaloCheck = await mPage.evaluate(() => {
    const w = window.__SUGAR_GAME__.world;
    const rep = w.getAuditReport();
    return rep.buffalo;
  });

  // Reset camera & switch to Era 2 via real UI click
  await mPage.evaluate(() => window.__SUGAR_GAME__.world.resetCamera());
  await mPage.click("#btn-era-view");
  await mPage.waitForFunction(() => window.__SUGAR_GAME__.world.currentEra === 2 && window.__SUGAR_GAME__.world.eraTransition === null, { timeout: 15000 });
  await mPage.waitForTimeout(900);
  await mPage.screenshot({ path: path.join(RELEASE_DIR, "sprint2b_era2.png") });
  const auditEra2 = await mPage.evaluate(() => window.__SUGAR_GAME__.world.getAuditReport());
  const era2Hud = await mPage.evaluate(() => ({
    caption: document.querySelector("#hud-era-caption")?.textContent,
    previewBannerVisible: getComputedStyle(document.querySelector("#preview-banner")).display !== "none",
    actionStripHidden: getComputedStyle(document.querySelector(".action-strip")).display === "none",
    previewDockVisible: getComputedStyle(document.querySelector("#preview-dock")).display !== "none",
  }));

  // Video segment 2: Era 2 view (2s) -> switch to Era 3 via real UI click
  await mPage.waitForTimeout(1800);
  await mPage.click("#btn-era-view");
  await mPage.waitForFunction(() => window.__SUGAR_GAME__.world.currentEra === 3 && window.__SUGAR_GAME__.world.eraTransition === null, { timeout: 15000 });
  await mPage.waitForTimeout(1200);
  await mPage.screenshot({ path: path.join(RELEASE_DIR, "sprint2b_era3.png") });
  const auditEra3 = await mPage.evaluate(() => window.__SUGAR_GAME__.world.getAuditReport());
  const era3Hud = await mPage.evaluate(() => ({
    caption: document.querySelector("#hud-era-caption")?.textContent,
    btnText: document.querySelector("#btn-era-view")?.textContent,
    previewBannerVisible: getComputedStyle(document.querySelector("#preview-banner")).display !== "none",
    actionStripHidden: getComputedStyle(document.querySelector(".action-strip")).display === "none",
    previewDockVisible: getComputedStyle(document.querySelector("#preview-dock")).display !== "none",
  }));

  // Video segment 3: Era 3 default view (2.5s) -> Close-up of black steam locomotive & overflowing cane cars + trailing smoke (5.5s)!
  await mPage.waitForTimeout(2000);
  await mPage.evaluate(() => {
    window.__SUGAR_GAME__.world.setTimeOfDay("dusk");
    window.__SUGAR_GAME__.world.setCameraPose([11.2, 4.4, 15.2], [-0.4, 2.0, 2.8]);
  });
  await mPage.waitForTimeout(5500);

  // Stop video recording cleanly & convert to crisp 18s H.264 MP4
  const videoObj = mPage.video();
  await mPage.close();
  const rawWebm = await videoObj.path();
  await mCtx.close();

  const outMp4 = path.join(RELEASE_DIR, "sprint2b_demo.mp4");
  // Trim initial loading frames (first 2.5s) and cap cleanly at 18s
  execSync(`ffmpeg -y -ss 2.2 -i "${rawWebm}" -t 18 -c:v libx264 -preset fast -crf 23 -pix_fmt yuv420p -movflags +faststart "${outMp4}"`, { stdio: "pipe" });
  const durStr = execSync(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${outMp4}"`).toString().trim();

  // ========================================================
  // PART B: Landscape (640x520 @2x) Photo-Comparison Renders from LIVE URL
  // ========================================================
  const cCtx = await browser.newContext({ viewport: { width: 640, height: 520 }, deviceScaleFactor: 2 });
  const cPage = await cCtx.newPage();
  await cPage.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
  await cPage.waitForFunction(() => window.__SUGAR_GAME__?.world?.assets, { timeout: 35000 });
  await cPage.waitForFunction(() => window.__SUGAR_GAME__.world.eraTransition === null, { timeout: 15000 });
  await cPage.waitForTimeout(1000);

  const hideHud = (p) => p.evaluate(() => {
    document.querySelectorAll(".hud-top, .side-controls, .hud-bottom, .era-transition-banner").forEach((el) => (el.style.visibility = "hidden"));
  });
  await hideHud(cPage);

  // 1. compare_tangbu.png: Low-eaved shaggy conical thatched tangbu + background bamboo dome frame + visible buffalo!
  await cPage.evaluate(() => {
    window.__SUGAR_GAME__.world.setTimeOfDay("afternoon");
    window.__SUGAR_GAME__.world.setCameraPose([5.6, 3.3, 8.8], [-2.5, 2.2, -1.5]);
  });
  await cPage.waitForTimeout(700);
  await cPage.screenshot({ path: path.join(TMP_DIR, "cmp_3d_tangbu.png") });

  // 2. compare_five_point_train.png: Era 3 twin-track marshaling yard + black steam loco + overflowing cane cars + twin smokestacks!
  await cPage.evaluate(() => {
    window.__SUGAR_GAME__.world.setEra(3, false);
    window.__SUGAR_GAME__.world.setTimeOfDay("dusk");
    window.__SUGAR_GAME__.world.setCameraPose([12.8, 4.9, 16.5], [-0.4, 2.6, 0.8]);
  });
  await cPage.waitForTimeout(1400);
  await cPage.screenshot({ path: path.join(TMP_DIR, "cmp_3d_train.png") });

  // 3. 8-angle + top-down audit shots for Era 1 & Era 3
  for (const era of [1, 2, 3]) {
    await cPage.evaluate((e) => {
      window.__SUGAR_GAME__.world.setEra(e, false);
      window.__SUGAR_GAME__.world.setTimeOfDay(e === 3 ? "dusk" : "afternoon");
    }, era);
    await cPage.waitForTimeout(500);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const r = 21;
      await cPage.evaluate(({ x, z }) => window.__SUGAR_GAME__.world.setCameraPose([x, 10.5, z], [0, 1.5, 0]), {
        x: Math.cos(ang) * r,
        z: Math.sin(ang) * r,
      });
      await cPage.waitForTimeout(180);
      await cPage.screenshot({ path: path.join(AUDIT_DIR, `era${era}_ang${i}.png`) });
    }
    await cPage.evaluate(() => window.__SUGAR_GAME__.world.setCameraPose([0.01, 28, 0.01], [0, 0, 0]));
    await cPage.waitForTimeout(220);
    await cPage.screenshot({ path: path.join(AUDIT_DIR, `audit_era${era}_top.png`) });
  }
  await cCtx.close();

  // ========================================================
  // PART C: Mobile Touch Full-Flow QA (press, buy, building card, all tabs, preview return, reload persistence)
  // ========================================================
  const qaCtx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const qaPage = await qaCtx.newPage();
  qaPage.on("pageerror", (e) => errors.push("QA_PAGEERROR: " + e.message));
  qaPage.on("console", (m) => { if (m.type() === "error") errors.push("QA_CONSOLE: " + m.text()); });
  await qaPage.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
  await qaPage.waitForFunction(() => window.__SUGAR_GAME__?.world?.assets, { timeout: 35000 });

  for (let i = 0; i < 16; i++) await qaPage.click("#btn-manual-press");
  await qaPage.waitForTimeout(300);
  const silverBeforeBuy = await qaPage.textContent("#hud-silver");
  await qaPage.locator("#building-dock .b-card").first().click();
  await qaPage.waitForTimeout(300);
  const silverAfterBuy = await qaPage.textContent("#hud-silver");

  // Test preview mode & return button
  await qaPage.click("#btn-era-view");
  await qaPage.waitForTimeout(400);
  await qaPage.click("#btn-preview-return");
  await qaPage.waitForTimeout(400);
  const returnedToEra1 = await qaPage.evaluate(() => window.__SUGAR_GAME__.world.currentEra === 1 && getComputedStyle(document.querySelector("#preview-banner")).display === "none");

  // Test all 5 tabs
  for (const tab of ["upgrades", "prestige", "codex", "ledger", "world"]) {
    await qaPage.click(`.tab-btn[data-tab="${tab}"]`);
    await qaPage.waitForTimeout(160);
  }
  // Test reload persistence
  await qaPage.reload({ waitUntil: "networkidle", timeout: 45000 });
  await qaPage.waitForFunction(() => window.__SUGAR_GAME__?.world?.assets, { timeout: 35000 });
  const persistedLv = await qaPage.evaluate(() => window.__SUGAR_GAME__.engine.getSnapshot().buildings[0].level);
  await qaCtx.close();
  await browser.close();

  // Stitch comparison PNGs + 8-angle grids via Python PIL
  const pairs = [
    { ref: path.join(REFS_DIR, "ntu_35293_tangbu.jpg"), shot: path.join(TMP_DIR, "cmp_3d_tangbu.png"), out: path.join(RELEASE_DIR, "compare_tangbu.png"),
      leftTitle: "歷史老照片｜舊式糖廍（臺大圖書館數位典藏 #35293）", rightTitle: "遊戲 3D 重建｜第一時代・低垂茅草糖廍、竹骨架與水牛拉石車" },
    { ref: path.join(REFS_DIR, "ntu_39643_cane_train.jpg"), shot: path.join(TMP_DIR, "cmp_3d_train.png"), out: path.join(RELEASE_DIR, "compare_five_point_train.png"),
      leftTitle: "歷史老照片｜屏東製糖工場與運蔗列車（臺大圖書館 #39643）", rightTitle: "遊戲 3D 重建｜第三時代・762mm 黑色蒸汽五分車與滿載甘蔗敞車" },
  ];
  const py = `
import os
from PIL import Image, ImageDraw, ImageFont
pairs = ${JSON.stringify(pairs)}
font_paths = ["/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc","/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc","/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc","/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc","/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]
fp = next((p for p in font_paths if os.path.exists(p)), None)
font = ImageFont.truetype(fp, 22) if fp else ImageFont.load_default()
W, H, HDR = 640, 520, 48
def fit(im, tw, th):
    iw, ih = im.size
    s = max(tw / iw, th / ih)
    im = im.resize((int(iw*s), int(ih*s)), Image.LANCZOS)
    x0, y0 = (im.size[0]-tw)//2, (im.size[1]-th)//2
    return im.crop((x0, y0, x0+tw, y0+th))
for p in pairs:
    c = Image.new("RGB", (W*2+12, H+HDR), (38, 28, 22))
    d = ImageDraw.Draw(c)
    c.paste(fit(Image.open(p["ref"]).convert("RGB"), W, H), (0, HDR))
    c.paste(fit(Image.open(p["shot"]).convert("RGB"), W, H), (W+12, HDR))
    d.text((16, 12), p["leftTitle"], fill=(250, 240, 220), font=font)
    d.text((W+28, 12), p["rightTitle"], fill=(250, 225, 165), font=font)
    c.save(p["out"], quality=95)
for era in [1, 2, 3]:
    grid = Image.new("RGB", (320*4, 260*2), (24, 20, 18))
    for i in range(8):
        im = Image.open(f"${AUDIT_DIR}/era{era}_ang{i}.png").convert("RGB").resize((320, 260), Image.LANCZOS)
        grid.paste(im, ((i % 4)*320, (i // 4)*260))
    grid.save(f"${AUDIT_DIR}/audit_era{era}_8angles.png", quality=92)
print("STITCH_OK")
`;
  fs.writeFileSync(path.join(TMP_DIR, "stitch.py"), py);
  execSync(`python3 "${path.join(TMP_DIR, "stitch.py")}"`, { stdio: "inherit" });

  const summary = {
    liveUrl: LIVE_URL,
    videoDurationSec: Number(durStr),
    errors,
    buffaloCheck,
    era2Hud,
    era3Hud,
    qaFlow: { silverBeforeBuy, silverAfterBuy, returnedToEra1, persistedLv },
    auditOverlaps: {
      era1: auditEra1.overlaps,
      era2: auditEra2.overlaps,
      era3: auditEra3.overlaps,
    },
  };
  fs.writeFileSync(path.join(RELEASE_DIR, "sprint2b_qa_report.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}
main().catch((e) => { console.error(e); process.exit(1); });
