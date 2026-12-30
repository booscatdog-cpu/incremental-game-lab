import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { chromium } from "playwright-core";

const LIVE_URL = "https://booscatdog-cpu.github.io/incremental-game-lab/sugar-railway/?v=" + Date.now();
const RELEASE_DIR = "/workspace/weekly-game-lab/week2/release";
const REFS_DIR = "/workspace/weekly-game-lab/week2/refs";
const TMP_DIR = "/tmp/sprint2-cmp";
fs.mkdirSync(TMP_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader"],
  });
  // Landscape 640x520 viewport matching the exact aspect ratio of the historical photos!
  const context = await browser.newContext({ viewport: { width: 640, height: 520 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(LIVE_URL, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForFunction(() => window.__SUGAR_WORLD__ && window.__SUGAR_WORLD__.assets, { timeout: 35000 });
  await page.waitForTimeout(1500);

  const hideHud = () => page.evaluate(() => {
    document.querySelectorAll(".hud-top, .side-controls, .hud-bottom, .bottom-nav, .era-transition-banner").forEach((el) => (el.style.visibility = "hidden"));
  });

  // 1. Era 1 Conical Thatched Mill + Water Buffalo (matches ntu_35293_tangbu.jpg)
  await hideHud();
  await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([6.8, 3.8, 9.2], [-2.2, 2.3, -1.2]));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(TMP_DIR, "cmp_3d_tangbu.png") });

  // 2. Era 1 Brick-pillar Molasses Vat + Thatched Lean-to + Sugar Funnels (matches wiki_sugar_27.jpg)
  await page.evaluate(() => window.__SUGAR_WORLD__.setCameraPose([11.8, 2.9, 9.4], [6.5, 1.35, 3.3]));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(TMP_DIR, "cmp_3d_funnel.png") });

  // Switch to Era 3 (click twice)
  await page.evaluate(() => document.querySelectorAll(".side-controls").forEach((el) => (el.style.visibility = "visible")));
  await page.click("#btn-era-view");
  await page.waitForTimeout(400);
  await page.click("#btn-era-view");
  await page.waitForTimeout(2000);
  await hideHud();

  // 3. Era 3 Modern Factory + Twin Smokestacks + Molasses Tanks (matches wiki_sugar_16.jpg)
  await page.evaluate(() => {
    window.__SUGAR_WORLD__.setTimeOfDay("afternoon");
    window.__SUGAR_WORLD__.setCameraPose([-14.5, 7.2, 18.5], [-1.5, 4.4, -3.5]);
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(TMP_DIR, "cmp_3d_factory.png") });

  // 4. Era 3 Twin-Track Five-Point Train Yard + Factory Twin Smokestacks (matches ntu_39643_cane_train.jpg)
  await page.evaluate(() => {
    window.__SUGAR_WORLD__.setTimeOfDay("dusk");
    window.__SUGAR_WORLD__.setCameraPose([14.5, 6.2, 19.5], [0.0, 3.8, -1.0]);
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(TMP_DIR, "cmp_3d_train.png") });

  await browser.close();

  const pairs = [
    { ref: path.join(REFS_DIR, "ntu_35293_tangbu.jpg"), shot: path.join(TMP_DIR, "cmp_3d_tangbu.png"), out: path.join(RELEASE_DIR, "compare_tangbu.png"),
      leftTitle: "歷史老照片｜舊式糖廍（臺大圖書館數位典藏 #35293）", rightTitle: "遊戲 3D 重建｜第一時代・清末舊式糖廍與水牛拉石車" },
    { ref: path.join(REFS_DIR, "wiki_sugar_27.jpg"), shot: path.join(TMP_DIR, "cmp_3d_funnel.png"), out: path.join(RELEASE_DIR, "compare_funnel_shed.png"),
      leftTitle: "歷史老照片｜臺灣砂糖蜜貯藏庫與糖漏（Wikimedia Commons）", rightTitle: "遊戲 3D 重建｜第一時代・磚柱糖蜜大木桶與糖間漏缽" },
    { ref: path.join(REFS_DIR, "wiki_sugar_16.jpg"), shot: path.join(TMP_DIR, "cmp_3d_factory.png"), out: path.join(RELEASE_DIR, "compare_modern_factory.png"),
      leftTitle: "歷史老照片｜阿緱製糖工場與雙煙囪（Wikimedia Commons）", rightTitle: "遊戲 3D 重建｜第三時代・新式糖廠、雙煙囪與糖蜜槽" },
    { ref: path.join(REFS_DIR, "ntu_39643_cane_train.jpg"), shot: path.join(TMP_DIR, "cmp_3d_train.png"), out: path.join(RELEASE_DIR, "compare_five_point_train.png"),
      leftTitle: "歷史老照片｜屏東製糖工場與運蔗列車（臺大圖書館 #39643）", rightTitle: "遊戲 3D 重建｜第三時代・雙軌五分車調車場與蒸汽列車" },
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
    print("Updated:", p["out"])
`;
  fs.writeFileSync(path.join(TMP_DIR, "stitch.py"), py);
  console.log(execSync(`python3 "${path.join(TMP_DIR, "stitch.py")}"`).toString());
}
main().catch((e) => { console.error(e); process.exit(1); });
