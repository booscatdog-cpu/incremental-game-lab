import { SpriteSheet, SpriteActor } from "./SpriteAnimator.js";
import {
  WorkerRigInstance,
  SpringValue,
  evaluateFarmer,
  evaluateMaster,
  evaluateDriver,
  evaluateFunnelWorker,
} from "./SkeletalRig.js";

/**
 * 《蔗煙五分車：臺灣糖業紀事》2.5D 精緻手繪動態世界引擎（SugarWorld25D）
 * 60fps HTML5 Canvas：
 * - 切件骨架水牛沿 2.5D 橢圓繞行花崗岩雙石車（正向行進＋真遮擋＋木桿連動）
 * - 四位清末人物動態循環（蔗農砍蔗、牛車夫裝載巡行、熬糖師傅攪灶、糖漏工人覆泥）
 * - 屋外紅磚煙囪上升煙霧粒子、灶口火光與火星、灌溉水圳流水波紋、甘蔗與樹冠隨風搖擺
 * - 飛鳥、流雲、日光微塵、晨光／暮色／夜燈三段光影
 * - 建築升級在地羽化外觀切換、點擊彈跳回饋、長按徑向蓄力環與快速選單、鏡頭聚焦特寫
 */

const SCENE_W = 900;
const SCENE_H = 1600;

export const BUILDING_HOTSPOTS = [
  {
    id: "stone_mill",
    label: "舊式糖廍・花崗岩石車",
    cx: 325,
    cy: 745,
    rx: 195,
    ry: 165,
    focus: { x: 350, y: 845, zoom: 2.15 },
    upgradeLevel: 5,
    patchKey: "upg_stone_mill",
  },
  {
    id: "kongming_pots",
    label: "熬糖寮・五口孔明鼎",
    cx: 695,
    cy: 935,
    rx: 180,
    ry: 145,
    focus: { x: 695, y: 920, zoom: 1.95 },
    upgradeLevel: 5,
    patchKey: "upg_kongming_pots",
  },
  {
    id: "sugar_funnel",
    label: "糖漏間・泥封脫色",
    cx: 745,
    cy: 575,
    rx: 165,
    ry: 130,
    focus: { x: 740, y: 585, zoom: 2.0 },
    upgradeLevel: 5,
    patchKey: "upg_sugar_funnel",
  },
  {
    id: "cane_farmer",
    label: "蔗田畦與牛車路",
    cx: 415,
    cy: 1325,
    rx: 135,
    ry: 82,
    focus: { x: 420, y: 1230, zoom: 1.75 },
    upgradeLevel: 5,
    patchKey: "upg_cane_farmer",
  },
];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(new Error("Failed to load image: " + src));
    img.src = src;
  });
}

export class SugarWorld25D {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.cb = callbacks;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "world-canvas";
    this.ctx = this.canvas.getContext("2d", { alpha: false });
    this.container.appendChild(this.canvas);

    this.baseUrl = import.meta.env.BASE_URL || "./";
    this.manifest = null;
    this.images = {};
    this.ready = false;

    this.currentEra = 1;
    this.timeOfDay = "dusk"; // "morning" | "noon" | "dusk" | "night"
    this._prevTimeOfDay = "dusk";
    this._todBlend = 1;
    this._todBlendDur = 8.0;
    this.periodDuration = 100; // ~100s per period automatic cycle
    this.timeOfDayElapsed = 0;
    this.timeCycleSpeed = 1;
    this.powerSave = false;

    // Building levels & visual states
    this.buildingLevels = {
      cane_farmer: 0,
      stone_mill: 0,
      kongming_pots: 0,
      sugar_funnel: 0,
    };
    this.patchAlphas = {
      cane_farmer: 0,
      stone_mill: 0,
      kongming_pots: 0,
      sugar_funnel: 0,
    };
    this.pulses = {}; // buildingId -> { t: 0..1 }
    this.selectedBuilding = null;

    // Camera state (scene coordinates)
    this.cam = { x: 465, y: 910, zoom: 1.15 };
    this.camTarget = { x: 465, y: 910, zoom: 1.15 };
    // Progressive building reveal animations (id -> { t, dur }) & tap-to-work timer
    this.revealAnims = {};
    this.workBoostTimer = 0;
    this.driverPatrolTime = 0;
    this.actors = {};
    this.dustPuffs = [];
    this.sparkles = [];
    this.butterflies = [
      { x: 240, y: 1080, phase: 0.4, speed: 22, color: "#FFE680" },
      { x: 640, y: 820, phase: 2.1, speed: 18, color: "#FFF6D1" },
    ];
    this.viewW = 412;
    this.viewH = 915;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Animation clocks & particles
    this.elapsed = 0;
    this.buffaloTheta = 0.35;
    this.buffaloDebug = { theta: 0.35, facing: 1, dx: 1, bodyPitchDeg: 0 };
    this.buffaloFacingSprings = [new SpringValue(1, 110, 18), new SpringValue(-1, 110, 18)];
    this.buffaloPitchSprings = [new SpringValue(0, 70, 14), new SpringValue(0, 70, 14)];
    this.rigs = {};
    this.sprites = {};
    this._driverLastUnload = -1;
    this._farmerLastSlash = -1;
    this._lastDt = 1 / 60;
    if (typeof window !== "undefined") window.__SUGAR_WORLD = this;
    this.smoke = [];
    this.embers = [];
    this.steam = [];
    this.leaves = [];
    this.ripples = [];
    this.motes = [];
    this.clouds = [
      { x: 120, y: 105, w: 220, h: 48, speed: 6.5, alpha: 0.34 },
      { x: 540, y: 82, w: 260, h: 56, speed: 4.8, alpha: 0.28 },
      { x: 820, y: 138, w: 190, h: 42, speed: 5.5, alpha: 0.25 },
    ];
    this.birds = [
      { x: 140, y: 185, speed: 34, phase: 0.0, scale: 1.0 },
      { x: 182, y: 202, speed: 32, phase: 1.3, scale: 0.85 },
      { x: 640, y: 145, speed: 27, phase: 2.4, scale: 0.75 },
    ];
    this.cartBounce = 0;

    // Pointer / Long-press state
    this.pointer = {
      active: false,
      id: null,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      startTime: 0,
      moved: false,
      longPressTriggered: false,
      hitBuilding: null,
      holdProgress: 0,
      timer: null,
    };

    // FPS tracking
    this._raf = null;
    this._lastTs = 0;
    this._fpsSamples = [];
    this.fps = 60;

    for (let i = 0; i < 24; i++) {
      this.motes.push({
        x: Math.random() * SCENE_W,
        y: 260 + Math.random() * 1050,
        r: 1.5 + Math.random() * 2.5,
        vx: 4 + Math.random() * 8,
        vy: -3 - Math.random() * 6,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  async init() {
    const report = (pct, label) => {
      if (this.cb.onLoadProgress) this.cb.onLoadProgress(pct, label);
    };
    report(0.08, "讀取場景清單");
    const [mRes, rRes, sRes] = await Promise.all([
      fetch(this.baseUrl + "art/manifest.json"),
      fetch(this.baseUrl + "art/rigs/rigs.json"),
      fetch(this.baseUrl + "art/sprites/sprites.json"),
    ]);
    this.manifest = await mRes.json();
    this.rigManifest = rRes.ok ? await rRes.json() : null;
    this.spriteManifest = sRes.ok ? await sRes.json() : null;

    const assetList = [
      ["era1_base", "art/era1_base.webp"],
      ["era1_empty_base", "art/era1_empty_base.webp"],
      ["era1_stage1_mill", "art/era1_stage1_mill.webp"],
      ["era1_stage2_mill_pots", "art/era1_stage2_mill_pots.webp"],
      ["empty_stone_mill", "art/empty_stone_mill.webp"],
      ["empty_kongming_pots", "art/empty_kongming_pots.webp"],
      ["empty_sugar_funnel", "art/empty_sugar_funnel.webp"],
      ["era2_preview", "art/era2_preview.webp"],
      ["era3_preview", "art/era3_preview.webp"],
      ["upg_stone_mill", "art/upg_stone_mill.webp"],
      ["upg_kongming_pots", "art/upg_kongming_pots.webp"],
      ["upg_sugar_funnel", "art/upg_sugar_funnel.webp"],
      ["upg_cane_farmer", "art/upg_cane_farmer.webp"],
      ["mill_door_mask", "art/mill_door_mask.webp"],
      ["mill_rollers_fg", "art/mill_rollers_fg.webp"],
      ["buf_tail", "art/buffalo/tail.webp"],
      ["buf_leg_br", "art/buffalo/leg_br.webp"],
      ["buf_leg_bl", "art/buffalo/leg_bl.webp"],
      ["buf_leg_fl", "art/buffalo/leg_fl.webp"],
      ["buf_leg_fr", "art/buffalo/leg_fr.webp"],
      ["buf_body", "art/buffalo/body.webp"],
      ["buf_head", "art/buffalo/head.webp"],
      ["w_farmer", "art/workers/farmer.webp"],
      ["w_driver", "art/workers/driver.webp"],
      ["w_master", "art/workers/master.webp"],
      ["w_funnel", "art/workers/funnel_worker.webp"],
      ["occl_cane_left_fg", "art/occl_cane_left_fg.webp"],
      ["occl_oxcart", "art/occl_oxcart.webp"],
      ["occl_cane_right_fg", "art/occl_cane_right_fg.webp"],
      ["occl_boiling_eave", "art/occl_boiling_eave.webp"],
    ];

    let loaded = 0;
    await Promise.all(
      assetList.map(async ([key, rel]) => {
        this.images[key] = await loadImage(this.baseUrl + rel);
        loaded++;
        report(0.12 + 0.85 * (loaded / assetList.length), "繪製嘉南平原與人物分件");
      })
    );

    // Load Spine-style cut-out skeletal rig parts for all 4 workers
    if (this.rigManifest) {
      await Promise.all(
        Object.entries(this.rigManifest).map(async ([workerId, rMeta]) => {
          const partImgs = {};
          await Promise.all(
            Object.keys(rMeta.parts || {}).map(async (partName) => {
              partImgs[partName] = await loadImage(this.baseUrl + "art/rigs/" + workerId + "/" + partName + ".webp");
            })
          );
          this.rigs[workerId] = new WorkerRigInstance(workerId, rMeta, partImgs);
        })
      );
    }

    // Load 24-frame seamless-loop WebP sprite sheets for all 4 workers + buffalo
    if (this.spriteManifest) {
      await Promise.all(
        Object.entries(this.spriteManifest).map(async ([name, sMeta]) => {
          const img = await loadImage(this.baseUrl + "art/sprites/" + sMeta.file);
          this.sprites[name] = new SpriteSheet(name, sMeta, img);
        })
      );
    }

    // Wire smooth crossfade actors (work + 3 slow-life idle clips per worker)
    for (const id of ["farmer", "master", "driver", "funnel_worker"]) {
      if (this.sprites[id]) {
        const idles = [
          this.sprites[id + "_idle1"],
          this.sprites[id + "_idle2"],
          this.sprites[id + "_idle3"],
        ].filter(Boolean);
        this.actors[id] = new SpriteActor(this.sprites[id], idles);
      }
    }

    this._swayCache = {};
    this._activePointers = new Map();
    this._pinchState = null;
    this._panVelX = 0;
    this._panVelY = 0;
    this._lastTapTs = 0;
    this._lastTapX = 0;
    this._lastTapY = 0;
    this._prevStageKey = null;
    this._stageFade = 1;
    this._dailyWorkers = {
      farmer:        { x: 386, y: 1106, facing: 1, alpha: 1, wpIdx: 0, wait: 0, actTimer: 0, mode: "idle" },
      driver:        { x: 430, y: 1035, facing: 1, alpha: 1, wpIdx: 0, wait: 0, actTimer: 0, mode: "idle" },
      master:        { x: 578, y: 1074, facing: -1, alpha: 1, wpIdx: 0, wait: 0, actTimer: 0, mode: "idle" },
      funnel_worker: { x: 682, y: 746, facing: 1, alpha: 1, wpIdx: 0, wait: 0, actTimer: 0, mode: "idle" },
    };
    this._lanternPos = { x: 578, y: 1074, active: false };
    this.resize();
    this._bindEvents();
    this.ready = true;
    report(1.0, "完成");
    this._startLoop();
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    this.viewW = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.viewH = Math.max(480, Math.round(rect.height || window.innerHeight));
    this.dpr = this.powerSave ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
    this.canvas.style.width = this.viewW + "px";
    this.canvas.style.height = this.viewH + "px";
  }

  _getBaseScale() {
    return Math.max(this.viewW / SCENE_W, this.viewH / SCENE_H);
  }

  screenToScene(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const s = this._getBaseScale() * this.cam.zoom;
    const sx = (x - this.viewW * 0.5) / s + this.cam.x;
    const sy = (y - this.viewH * 0.5) / s + this.cam.y;
    return { x: sx, y: sy };
  }

  sceneToScreen(sx, sy) {
    const rect = this.canvas.getBoundingClientRect();
    const s = this._getBaseScale() * this.cam.zoom;
    const x = (sx - this.cam.x) * s + this.viewW * 0.5 + rect.left;
    const y = (sy - this.cam.y) * s + this.viewH * 0.5 + rect.top;
    return { x, y };
  }

  _hitTestBuilding(sx, sy) {
    if (this.currentEra !== 1) return null;
    for (const h of BUILDING_HOTSPOTS) {
      if ((this.buildingLevels[h.id] || 0) <= 0) continue;
      const dx = (sx - h.cx) / h.rx;
      const dy = (sy - h.cy) / h.ry;
      if (dx * dx + dy * dy <= 1.0) return h;
    }
    return null;
  }

  _clampCam(x, y, zoom) {
    const z = Math.max(1.0, Math.min(2.35, zoom));
    const baseS = this._getBaseScale();
    const halfVisW = (this.viewW / (baseS * z)) * 0.5;
    const halfVisH = (this.viewH / (baseS * z)) * 0.5;
    const minX = Math.min(SCENE_W * 0.5, Math.max(0, halfVisW));
    const maxX = Math.max(SCENE_W * 0.5, Math.min(SCENE_W, SCENE_W - halfVisW));
    const minY = Math.min(SCENE_H * 0.5, Math.max(0, halfVisH));
    const maxY = Math.max(SCENE_H * 0.5, Math.min(SCENE_H, SCENE_H - halfVisH));
    return {
      x: Math.max(minX, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y)),
      zoom: z,
    };
  }

  _bindEvents() {
    window.addEventListener("resize", () => this.resize());
    const cancelAll = () => {
      this.cancelPointerHold();
      this._activePointers.clear();
      this._pinchState = null;
    };
    window.addEventListener("blur", cancelAll);
    document.addEventListener("visibilitychange", () => { if (document.hidden) cancelAll(); });

    const clearHold = () => {
      if (this.pointer.timer) {
        clearTimeout(this.pointer.timer);
        this.pointer.timer = null;
      }
      this.pointer.holdProgress = 0;
    };

    const startPinchIfReady = () => {
      if (this._activePointers.size === 2) {
        clearHold();
        this.pointer.active = false;
        this.pointer.moved = true;
        const pts = Array.from(this._activePointers.values());
        const dist = Math.max(20, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        const sceneMid = this.screenToScene(midX, midY);
        this._pinchState = {
          startDist: dist,
          startZoom: this.camTarget.zoom,
          sceneMidX: sceneMid.x,
          sceneMidY: sceneMid.y,
        };
        this._panVelX = 0;
        this._panVelY = 0;
      }
    };

    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      try { this.canvas.setPointerCapture(e.pointerId); } catch {}
      this._activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this._panVelX = 0;
      this._panVelY = 0;

      if (this._activePointers.size >= 2) {
        startPinchIfReady();
        return;
      }

      const pt = this.screenToScene(e.clientX, e.clientY);
      const hit = this._hitTestBuilding(pt.x, pt.y);

      this.pointer.active = true;
      this.pointer.id = e.pointerId;
      this.pointer.startX = e.clientX;
      this.pointer.startY = e.clientY;
      this.pointer.lastX = e.clientX;
      this.pointer.lastY = e.clientY;
      this.pointer.startTime = performance.now();
      this.pointer.moved = false;
      this.pointer.longPressTriggered = false;
      this.pointer.hitBuilding = hit;
      this.pointer.holdProgress = 0;

      if (hit) {
        this.pointer.timer = setTimeout(() => {
          if (this.pointer.active && !this.pointer.moved && this.pointer.hitBuilding && this._activePointers.size === 1) {
            this.pointer.longPressTriggered = true;
            this.pointer.holdProgress = 0;
            this.pulseBuilding(hit.id);
            if (this.cb.onBuildingLongPress) {
              this.cb.onBuildingLongPress(hit.id, { x: this.pointer.lastX, y: this.pointer.lastY });
            }
          }
        }, 400);
      }
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (this._activePointers.has(e.pointerId)) {
        this._activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Two-finger pinch zoom anchored on pinch midpoint!
      if (this._activePointers.size >= 2 && this._pinchState) {
        const pts = Array.from(this._activePointers.values());
        const dist = Math.max(20, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        const nextZoom = Math.max(1.0, Math.min(2.35, this._pinchState.startZoom * (dist / this._pinchState.startDist)));
        const rect = this.canvas.getBoundingClientRect();
        const sx = midX - rect.left;
        const sy = midY - rect.top;
        const s = this._getBaseScale() * nextZoom;
        const targetX = this._pinchState.sceneMidX - (sx - this.viewW * 0.5) / s;
        const targetY = this._pinchState.sceneMidY - (sy - this.viewH * 0.5) / s;
        const clamped = this._clampCam(targetX, targetY, nextZoom);
        this.camTarget.zoom = clamped.zoom;
        this.camTarget.x = clamped.x;
        this.camTarget.y = clamped.y;
        return;
      }

      if (!this.pointer.active || e.pointerId !== this.pointer.id) return;
      const dx = e.clientX - this.pointer.startX;
      const dy = e.clientY - this.pointer.startY;
      if (Math.hypot(dx, dy) > 10) {
        this.pointer.moved = true;
        clearHold();
      }
      if (this.pointer.moved) {
        const s = this._getBaseScale() * this.cam.zoom;
        const stepX = (e.clientX - this.pointer.lastX) / s;
        const stepY = (e.clientY - this.pointer.lastY) / s;
        const clamped = this._clampCam(this.camTarget.x - stepX, this.camTarget.y - stepY, this.camTarget.zoom);
        this.camTarget.x = clamped.x;
        this.camTarget.y = clamped.y;
        this._panVelX = -stepX * 0.72;
        this._panVelY = -stepY * 0.72;
      }
      this.pointer.lastX = e.clientX;
      this.pointer.lastY = e.clientY;
    });

    const onEnd = (e) => {
      this._activePointers.delete(e.pointerId);
      if (this._activePointers.size < 2) {
        this._pinchState = null;
      }
      if (!this.pointer.active || e.pointerId !== this.pointer.id) return;
      clearHold();
      const wasMoved = this.pointer.moved;
      const wasLong = this.pointer.longPressTriggered;
      const hit = this.pointer.hitBuilding;
      this.pointer.active = false;
      this.pointer.hitBuilding = null;

      if (wasMoved || wasLong) return;

      // Double-tap cancels single-tap press/work boost cleanly!
      const now = performance.now();
      if (now - this._lastTapTs < 270 && Math.hypot(e.clientX - this._lastTapX, e.clientY - this._lastTapY) < 36) {
        this._lastTapTs = 0;
        if (this._singleTapTimer) {
          clearTimeout(this._singleTapTimer);
          this._singleTapTimer = null;
        }
        if (this.camTarget.zoom > 1.18) {
          this.resetCamera();
        } else {
          const pt = this.screenToScene(e.clientX, e.clientY);
          const clamped = this._clampCam(pt.x, pt.y, 1.75);
          this.camTarget.x = clamped.x;
          this.camTarget.y = clamped.y;
          this.camTarget.zoom = clamped.zoom;
        }
        return;
      }
      this._lastTapTs = now;
      this._lastTapX = e.clientX;
      this._lastTapY = e.clientY;

      const tapX = e.clientX;
      const tapY = e.clientY;
      const pt = this.screenToScene(tapX, tapY);
      if (this._singleTapTimer) clearTimeout(this._singleTapTimer);
      this._singleTapTimer = setTimeout(() => {
        this._singleTapTimer = null;
        if (hit && this.currentEra === 1) {
          this.pulseBuilding(hit.id);
          this.selectedBuilding = hit.id;
          if (this.cb.onBuildingTap) {
            this.cb.onBuildingTap(hit.id, { x: tapX, y: tapY });
          }
        } else {
          this.selectedBuilding = null;
          this.spawnTapRipple(pt.x, pt.y, "#FFE082");
          this.triggerWorkBoost(4.5);
          if (this.cb.onManualPress) {
            this.cb.onManualPress({ x: tapX, y: tapY, sceneX: pt.x, sceneY: pt.y });
          }
        }
      }, 220);
    };

    this.canvas.addEventListener("pointerup", onEnd);
    this.canvas.addEventListener("pointercancel", onEnd);

    // Desktop mouse wheel zoom centered on cursor
    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      const nextZoom = Math.max(1.0, Math.min(2.35, this.camTarget.zoom * factor));
      const scenePt = this.screenToScene(e.clientX, e.clientY);
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const s = this._getBaseScale() * nextZoom;
      const targetX = scenePt.x - (sx - this.viewW * 0.5) / s;
      const targetY = scenePt.y - (sy - this.viewH * 0.5) / s;
      const clamped = this._clampCam(targetX, targetY, nextZoom);
      this.camTarget.zoom = clamped.zoom;
      this.camTarget.x = clamped.x;
      this.camTarget.y = clamped.y;
    }, { passive: false });
  }

  cancelPointerHold() {
    if (this.pointer.timer) {
      clearTimeout(this.pointer.timer);
      this.pointer.timer = null;
    }
    this.pointer.active = false;
    this.pointer.hitBuilding = null;
    this.pointer.holdProgress = 0;
  }

  // Public API used by BoutiqueUI & QA
  setEra(era) {
    this.currentEra = Math.max(1, Math.min(3, era));
    this.resetCamera();
  }

  setTimeOfDay(mode, opts = {}) {
    if (!["morning", "noon", "dusk", "night"].includes(mode)) return;
    const prev = this.timeOfDay;
    if (opts.instant) {
      this.timeOfDay = mode;
      this._prevTimeOfDay = mode;
      this._todBlend = 1;
    } else if (mode !== prev) {
      this._prevTimeOfDay = prev;
      this.timeOfDay = mode;
      this._todBlend = 0;
      this._todBlendDur = opts.manual ? 1.6 : 8.0;
    }
    if (typeof opts.elapsed === "number" && Number.isFinite(opts.elapsed)) {
      this.timeOfDayElapsed = Math.max(0, Math.min(this.periodDuration, opts.elapsed));
    } else if (opts.manual || !opts.keepTimer) {
      this.timeOfDayElapsed = 0;
    }
    if (!opts.silent && this.cb.onTimeOfDayChange) {
      this.cb.onTimeOfDayChange(this.timeOfDay, this.timeOfDayElapsed, Boolean(opts.manual));
    }
  }

  _getTodWeights() {
    const w = { morning: 0, noon: 0, dusk: 0, night: 0 };
    const t = Math.max(0, Math.min(1, this._todBlend));
    const s = t * t * (3 - 2 * t); // smoothstep
    if (this._prevTimeOfDay === this.timeOfDay || s >= 0.999) {
      w[this.timeOfDay] = 1;
    } else {
      w[this._prevTimeOfDay] = (w[this._prevTimeOfDay] || 0) + (1 - s);
      w[this.timeOfDay] = (w[this.timeOfDay] || 0) + s;
    }
    return w;
  }

  setPowerSave(flag) {
    this.powerSave = Boolean(flag);
    this.resize();
  }

  hydrateBuildingLevels(levelsMap = {}) {
    for (const [id, lv] of Object.entries(levelsMap)) {
      this.buildingLevels[id] = lv || 0;
      if ((lv || 0) >= 5 && this.patchAlphas[id] !== undefined) {
        this.patchAlphas[id] = 1;
      }
    }
  }

  triggerWorkBoost(seconds = 4.5) {
    this.workBoostTimer = Math.max(this.workBoostTimer, seconds);
    if (this.dustPuffs.length < 10) {
      this.dustPuffs.push({
        x: 412 + (Math.random() - 0.5) * 28,
        y: 1392 + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 16,
        vy: -12 - Math.random() * 10,
        r: 4 + Math.random() * 4,
        age: 0,
        life: 0.45 + Math.random() * 0.18,
      });
    }
  }

  updateBuildingLevel(id, lv, opts = {}) {
    const prev = this.buildingLevels[id] || 0;
    this.buildingLevels[id] = lv;
    if (lv > prev && !opts.silent) {
      this.pulses[id] = { t: 0 };
      if (id === "cane_farmer") this.cartBounce = 1.0;
      if (prev === 0 && lv >= 1) {
        this.revealAnims[id] = { t: 0, dur: 1.45 };
        const h = BUILDING_HOTSPOTS.find((b) => b.id === id);
        if (h) {
          // Rising construction dust + golden reveal sparkles
          for (let i = 0; i < 14; i++) {
            const ang = (i / 14) * Math.PI * 2;
            this.dustPuffs.push({
              x: h.cx + Math.cos(ang) * h.rx * 0.45,
              y: h.cy + h.ry * 0.35 + (Math.random() - 0.5) * 20,
              vx: Math.cos(ang) * (20 + Math.random() * 24),
              vy: -14 - Math.random() * 22,
              r: 12 + Math.random() * 12,
              age: 0,
              life: 0.9 + Math.random() * 0.45,
            });
          }
          for (let i = 0; i < 18; i++) {
            this.sparkles.push({
              x: h.cx + (Math.random() - 0.5) * h.rx * 1.1,
              y: h.cy + (Math.random() - 0.5) * h.ry * 0.9,
              vy: -26 - Math.random() * 34,
              r: 2.5 + Math.random() * 3.5,
              age: 0,
              life: 0.95 + Math.random() * 0.55,
            });
          }
        }
      }
    }
  }

  selectBuilding(id) {
    this.selectedBuilding = id;
  }

  pulseBuilding(id) {
    this.pulses[id] = { t: 1.0 };
    if (id === "cane_farmer") this.cartBounce = 1.0;
  }

  focusBuilding(id) {
    const h = BUILDING_HOTSPOTS.find((b) => b.id === id);
    if (!h) return;
    this.camTarget = { x: h.focus.x, y: h.focus.y, zoom: h.focus.zoom };
  }

  focusOnPoint(x, y, zoom = 2.0) {
    this.camTarget = { x, y, zoom };
  }

  resetCamera() {
    this.camTarget = { x: 465, y: 910, zoom: 1.15 };
  }

  spawnTapRipple(sx, sy, color = "#FFF2C2") {
    this.ripples.push({ x: sx, y: sy, r: 8, maxR: 72, alpha: 0.9, color });
  }

  getBuildingScreenPos(id) {
    const h = BUILDING_HOTSPOTS.find((b) => b.id === id);
    if (!h) return { x: this.viewW * 0.5, y: this.viewH * 0.5 };
    return this.sceneToScreen(h.cx, h.cy);
  }

  getStats() {
    return {
      fps: Math.round(this.fps),
      era: this.currentEra,
      timeOfDay: this.timeOfDay,
      powerSave: this.powerSave,
      camZoom: Number(this.cam.zoom.toFixed(2)),
      buffalo: { ...this.buffaloDebug },
      particles: this.smoke.length + this.embers.length + this.steam.length,
    };
  }

  _startLoop() {
    this._lastTs = performance.now();
    const tick = (now) => {
      this._raf = requestAnimationFrame(tick);
      const rawDt = (now - this._lastTs) / 1000;
      this._lastTs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this._lastDt = dt;

      if (rawDt > 0) {
        this._fpsSamples.push(1 / rawDt);
        if (this._fpsSamples.length > 25) this._fpsSamples.shift();
        this.fps = this._fpsSamples.reduce((a, b) => a + b, 0) / this._fpsSamples.length;
      }

      this._update(dt, now);
      if (this.powerSave) {
        this._psAccum = (this._psAccum || 0) + dt;
        if (this._psAccum < 1 / 30) return;
        this._psAccum = 0;
      }
      this._render();
    };
    this._raf = requestAnimationFrame(tick);
  }

  _update(dt, now) {
    this.elapsed += dt;

    // P0 FIX: Always advance stage crossfade & pan inertia every frame!
    if (this._stageFade < 1) {
      this._stageFade = Math.min(1, this._stageFade + dt * 1.45);
    }
    if (!this.pointer.active && !this._pinchState && (Math.abs(this._panVelX) > 0.08 || Math.abs(this._panVelY) > 0.08)) {
      const clamped = this._clampCam(this.camTarget.x + this._panVelX, this.camTarget.y + this._panVelY, this.camTarget.zoom);
      this.camTarget.x = clamped.x;
      this.camTarget.y = clamped.y;
      this._panVelX *= 0.86;
      this._panVelY *= 0.86;
    }

    // Smooth camera tween
    const k = Math.min(1, dt * 7.5);
    this.cam.x += (this.camTarget.x - this.cam.x) * k;
    this.cam.y += (this.camTarget.y - this.cam.y) * k;
    this.cam.zoom += (this.camTarget.zoom - this.cam.zoom) * k;

    // Update long-press hold ring progress
    if (this.pointer.active && !this.pointer.moved && !this.pointer.longPressTriggered && this.pointer.hitBuilding) {
      const held = now - this.pointer.startTime;
      this.pointer.holdProgress = Math.max(0, Math.min(1, (held - 70) / 310));
    } else {
      this.pointer.holdProgress = 0;
    }

    // Building upgrade patch cross-fade
    for (const h of BUILDING_HOTSPOTS) {
      const targetA = this.buildingLevels[h.id] >= h.upgradeLevel ? 1 : 0;
      this.patchAlphas[h.id] += (targetA - this.patchAlphas[h.id]) * Math.min(1, dt * 3.5);
    }

    // Building pulse decay
    for (const key of Object.keys(this.pulses)) {
      this.pulses[key].t -= dt * 2.4;
      if (this.pulses[key].t <= 0) delete this.pulses[key];
    }

    if (this.cartBounce > 0) this.cartBounce = Math.max(0, this.cartBounce - dt * 2.8);

    // Smooth automatic time-of-day cycle (~100s per period: morning -> noon -> dusk -> night)
    const speed = Math.max(0, this.timeCycleSpeed || 1);
    if (speed > 0 && this.periodDuration > 0) {
      this.timeOfDayElapsed += dt * speed;
      if (this.timeOfDayElapsed >= this.periodDuration) {
        const order = ["morning", "noon", "dusk", "night"];
        const curIdx = Math.max(0, order.indexOf(this.timeOfDay));
        const nextPeriod = order[(curIdx + 1) % order.length];
        this.timeOfDayElapsed -= this.periodDuration;
        this._prevTimeOfDay = this.timeOfDay;
        this.timeOfDay = nextPeriod;
        this._todBlend = 0;
        this._todBlendDur = 8.0;
        if (this.cb.onTimeOfDayChange) {
          this.cb.onTimeOfDayChange(this.timeOfDay, this.timeOfDayElapsed, false);
        }
      }
    }
    if (this._todBlend < 1) {
      const blendRate = Math.max(0.1, this._todBlendDur || 8.0);
      this._todBlend = Math.min(1, this._todBlend + (dt * Math.max(1, speed > 1 ? Math.min(speed * 0.35, 8) : 1)) / blendRate);
    }

    // Tap-to-work decay (work for ~4.5s after tap, then smoothly return to slow-life idle!)
    if (this.workBoostTimer > 0) {
      this.workBoostTimer = Math.max(0, this.workBoostTimer - dt);
    }

    // Advance building rising-from-foundation reveal animations and clean up when done!
    for (const id of Object.keys(this.revealAnims)) {
      const anim = this.revealAnims[id];
      anim.t += dt / (anim.dur || 1.35);
      if (anim.t >= 1) delete this.revealAnims[id];
    }

    // Age & remove dust puffs and reveal sparkles (prevents permanent buildup!)
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const d = this.dustPuffs[i];
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.r += 5 * dt;
      if (d.age >= d.life) this.dustPuffs.splice(i, 1);
    }
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const sp = this.sparkles[i];
      sp.age += dt;
      sp.y += sp.vy * dt;
      if (sp.age >= sp.life) this.sparkles.splice(i, 1);
    }
    for (const bf of this.butterflies) {
      bf.phase += dt * 2.6;
      bf.x += Math.cos(bf.phase * 0.7) * bf.speed * dt;
      bf.y += Math.sin(bf.phase * 1.1) * bf.speed * 0.65 * dt;
      if (bf.x < 120) bf.x = 780;
      if (bf.x > 800) bf.x = 140;
      if (bf.y < 680) bf.y = 1140;
      if (bf.y > 1180) bf.y = 700;
    }

    // Buffalo orbit speed: calm slow-life stroll when idle, brisk work pace on tap!
    const millLv = this.buildingLevels.stone_mill || 0;
    const isWorkingNow = this.workBoostTimer > 0;
    const orbitSpeed = (isWorkingNow ? 0.62 : 0.24) + Math.min(0.28, millLv * 0.015);
    this.buffaloTheta = (this.buffaloTheta + dt * orbitSpeed) % (Math.PI * 2);

    // Clouds & birds
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x - c.w > SCENE_W + 60) c.x = -c.w - 40;
    }
    for (const b of this.birds) {
      b.x += b.speed * dt;
      b.phase += dt * 7.2;
      if (b.x > SCENE_W + 80) {
        b.x = -60 - Math.random() * 140;
        b.y = 120 + Math.random() * 110;
      }
    }

    // Dust motes
    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += (m.vy + Math.sin(this.elapsed * 1.5 + m.phase) * 3) * dt;
      if (m.x > SCENE_W + 10) m.x = -10;
      if (m.y < 220) m.y = 1320;
    }

    if ((this.buildingLevels.kongming_pots || 0) <= 0) {
      this.smoke.length = 0;
      this.embers.length = 0;
    }
    // Chimney smoke emission (ONLY when 孔明鼎 is built!) from EXACT exterior red-brick chimney rim (x=806, y=714)
    const potLv = this.buildingLevels.kongming_pots || 0;
    const smokeRate = this.powerSave ? 3.5 : 7.0 + Math.min(6, potLv * 0.5);
    if (Math.random() < smokeRate * dt) {
      const originX = this.currentEra === 1 ? 808 : this.currentEra === 2 ? 784 : 278;
      const originY = this.currentEra === 1 ? 732 : this.currentEra === 2 ? 530 : 300;
      this.smoke.push({
        x: originX + (Math.random() - 0.5) * 14,
        y: originY,
        vx: 10 + Math.random() * 14,
        vy: -32 - Math.random() * 20,
        r: 12 + Math.random() * 8,
        grow: 18 + Math.random() * 12,
        age: 0,
        life: 3.4 + Math.random() * 1.6,
        alpha: 0.56 + Math.random() * 0.16,
      });
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const s = this.smoke[i];
      s.age += dt;
      s.x += (s.vx + Math.sin(s.age * 2.1 + i) * 6) * dt;
      s.y += s.vy * dt;
      s.r += s.grow * dt;
      if (s.age >= s.life) this.smoke.splice(i, 1);
    }

    // Hearth embers & boiling steam (Era 1)
    if (this.currentEra === 1) {
      const emberRate = this.powerSave ? 2.5 : 7.5;
      if (Math.random() < emberRate * dt) {
        this.embers.push({
          x: 632 + (Math.random() - 0.5) * 34,
          y: 992 + (Math.random() - 0.5) * 16,
          vx: (Math.random() - 0.4) * 16,
          vy: -28 - Math.random() * 28,
          r: 1.6 + Math.random() * 2.2,
          age: 0,
          life: 0.9 + Math.random() * 0.7,
        });
      }
      if (Math.random() < (this.powerSave ? 1.5 : 3.2) * dt) {
        this.steam.push({
          x: 625 + (Math.random() - 0.5) * 44,
          y: 945,
          vx: 5 + Math.random() * 8,
          vy: -18 - Math.random() * 12,
          r: 10 + Math.random() * 8,
          age: 0,
          life: 1.8 + Math.random() * 0.8,
        });
      }
      // Cane leaf flutter near farmer
      if (Math.random() < (this.powerSave ? 0.5 : 1.4) * dt) {
        this.leaves.push({
          x: 205 + (Math.random() - 0.5) * 35,
          y: 1140 + (Math.random() - 0.5) * 25,
          vx: 14 + Math.random() * 20,
          vy: -18 + Math.random() * 12,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 5,
          age: 0,
          life: 1.3 + Math.random() * 0.6,
        });
      }
    }

    for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i];
      e.age += dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.age >= e.life) this.embers.splice(i, 1);
    }
    for (let i = this.steam.length - 1; i >= 0; i--) {
      const st = this.steam[i];
      st.age += dt;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.r += 14 * dt;
      if (st.age >= st.life) this.steam.splice(i, 1);
    }
    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const lf = this.leaves[i];
      lf.age += dt;
      lf.x += lf.vx * dt;
      lf.vy += 38 * dt;
      lf.y += lf.vy * dt;
      lf.rot += lf.vrot * dt;
      if (lf.age >= lf.life) this.leaves.splice(i, 1);
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 140 * dt;
      rp.alpha -= 1.6 * dt;
      if (rp.alpha <= 0) this.ripples.splice(i, 1);
    }
  }

  _render() {
    if (!this.ready) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Clear backdrop
    ctx.fillStyle = "#2A1F16";
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Apply camera transform
    const s = this._getBaseScale() * this.cam.zoom;
    ctx.translate(this.viewW * 0.5, this.viewH * 0.5);
    ctx.scale(s, s);
    ctx.translate(-this.cam.x, -this.cam.y);

    if (this.currentEra === 1) {
      this._renderEra1(ctx);
    } else if (this.currentEra === 2) {
      ctx.drawImage(this.images.era2_preview, 0, 0, SCENE_W, SCENE_H);
      this._renderSkyLife(ctx);
      this._renderSmoke(ctx);
      this._renderTimeGrading(ctx);
    } else {
      ctx.drawImage(this.images.era3_preview, 0, 0, SCENE_W, SCENE_H);
      this._renderSkyLife(ctx);
      this._renderSmoke(ctx);
      this._renderTimeGrading(ctx);
    }

    ctx.restore();

    // Screen-space Long-Press Radial Hold Ring
    if (this.pointer.holdProgress > 0.02) {
      this._renderHoldRing(ctx);
    }
  }

  _renderEra1(ctx) {
    // 1. WHOLE seamless full-scene base art per unlock stage (ZERO mask cuts, ZERO clipped roofs/chimneys!)
    const hasMill = (this.buildingLevels.stone_mill || 0) > 0;
    const hasPots = (this.buildingLevels.kongming_pots || 0) > 0;
    const hasFunnel = (this.buildingLevels.sugar_funnel || 0) > 0;
    let stageKey = "era1_empty_base";
    if (hasMill && hasPots && hasFunnel) stageKey = "era1_base";
    else if (hasMill && hasPots) stageKey = "era1_stage2_mill_pots";
    else if (hasMill) stageKey = "era1_stage1_mill";

    if (this._prevStageKey && this._prevStageKey !== stageKey) {
      this._fadeFromKey = this._prevStageKey;
      this._stageFade = 0;
    }
    this._prevStageKey = stageKey;

    const curBase = this.images[stageKey] || this.images.era1_base;
    if (this._stageFade < 1 && this._fadeFromKey && this.images[this._fadeFromKey]) {
      ctx.drawImage(this.images[this._fadeFromKey], 0, 0, SCENE_W, SCENE_H);
      ctx.save();
      ctx.globalAlpha = this._stageFade;
      ctx.drawImage(curBase, 0, 0, SCENE_W, SCENE_H);
      ctx.restore();
    } else {
      ctx.drawImage(curBase, 0, 0, SCENE_W, SCENE_H);
    }

    // Subtle atmospheric perspective haze on distant horizon/mountains for rich spatial depth
    const hazeGrad = ctx.createLinearGradient(0, 120, 0, 440);
    hazeGrad.addColorStop(0, this.timeOfDay === "night" ? "rgba(28, 40, 78, 0.24)" : "rgba(255, 240, 205, 0.16)");
    hazeGrad.addColorStop(1, "rgba(255, 240, 205, 0)");
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(0, 120, SCENE_W, 320);

    // 2. Feathered upgraded building patches (fade in smoothly at Lv.5+)
    for (const h of BUILDING_HOTSPOTS) {
      const a = this.patchAlphas[h.id];
      if (a > 0.01) {
        const pm = this.manifest.patches[h.patchKey];
        const img = this.images[h.patchKey];
        if (pm && img) {
          ctx.save();
          ctx.globalAlpha = a;
          ctx.drawImage(img, pm.x, pm.y, pm.w, pm.h);
          ctx.restore();
        }
      }
    }

    // 3. Animated flowing Irrigation Canal water shimmer (left & right segments)
    this._renderCanalWater(ctx);

    // 4. Swaying plants (foreground sugarcane stalks + subtle banyan & palm breeze)
    this._renderSwayingPlants(ctx);

    // 5. Sky clouds & gliding egrets
    this._renderSkyLife(ctx);

    // 6. Articulated Water Buffalo(s) inside the Conical Thatched Sugar Mill with TRUE 2.5D Occlusion!
    // Water buffalo(s) are now unified into _renderWorkers(ctx) for true Y-sorting & actor spacing!

    // 7. Four Animated Late-Qing Workers (with grounded shadows & action cycles)
    this._renderWorkers(ctx);

    // 8. Hearth flickering firelight, rising embers, boiling steam & exterior chimney smoke (only when unlocked!)
    if ((this.buildingLevels.kongming_pots || 0) > 0 && this._stageFade >= 0.7) {
      this._renderHearthAndSteam(ctx);
      this._renderSmoke(ctx);
    }
    this._renderLivingFx(ctx);

    // 9. Building selection / tap bounce highlights & tap ripples
    this._renderBuildingFeedback(ctx);

    // 10. Floating golden sunlight motes & cut cane leaves
    this._renderAmbientParticles(ctx);

    // 11. Time-of-day atmospheric color grading & night lanterns
    this._renderTimeGrading(ctx);
  }

  _renderCanalWater(ctx) {
    const t = this.elapsed;
    ctx.save();
    // Clip to the two visible stretches of the irrigation canal behind the dome
    ctx.beginPath();
    // Left canal stretch
    ctx.moveTo(0, 560);
    ctx.lineTo(155, 535);
    ctx.lineTo(135, 622);
    ctx.lineTo(0, 646);
    ctx.closePath();
    // Mid-right canal stretch curving past banyan toward sugar funnel shed
    ctx.moveTo(22, 368);
    ctx.lineTo(125, 365);
    ctx.lineTo(660, 492);
    ctx.lineTo(615, 540);
    ctx.lineTo(390, 472);
    ctx.lineTo(10, 392);
    ctx.closePath();
    ctx.clip();

    // Flowing sunlit water streaks moving smoothly downstream (left -> right)
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 14; i++) {
      const progress = ((t * 0.22 + i / 14) % 1);
      const wx = -40 + progress * 740;
      const wy = 378 + progress * 140 + Math.sin(t * 2.5 + i) * 4;
      const len = 34 + (i % 3) * 18;
      ctx.strokeStyle = "rgba(210, 245, 255, " + (0.22 + 0.14 * Math.sin(t * 3 + i)).toFixed(3) + ")";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + len * 0.5, wy + 4, wx + len, wy + 7);
      ctx.stroke();
    }
    // Left-lower canal ripples
    for (let i = 0; i < 5; i++) {
      const p = ((t * 0.26 + i / 5) % 1);
      const wx = -15 + p * 175;
      const wy = 595 - p * 22 + Math.sin(t * 3 + i) * 3;
      ctx.strokeStyle = "rgba(215, 248, 255, 0.28)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + 28, wy - 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  _getFeatheredPatch(cacheKey, srcImg, x, y, w, h) {
    if (!this._swayCache) this._swayCache = {};
    if (this._swayCache[cacheKey]) return this._swayCache[cacheKey];
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    g.drawImage(srcImg, x, y, w, h, 0, 0, w, h);
    // Soft-feather all 4 edges with smooth destination-in gradients so ZERO rectangular hard edges ever appear!
    g.globalCompositeOperation = "destination-in";
    const f = Math.min(28, Math.floor(Math.min(w, h) * 0.22));
    // Horizontal feather (skip left edge if x === 0, skip right edge if x + w >= SCENE_W)
    const gH = g.createLinearGradient(0, 0, w, 0);
    gH.addColorStop(0, x <= 2 ? "rgba(0,0,0,1)" : "rgba(0,0,0,0)");
    gH.addColorStop(Math.min(0.45, f / w), "rgba(0,0,0,1)");
    gH.addColorStop(Math.max(0.55, 1 - f / w), "rgba(0,0,0,1)");
    gH.addColorStop(1, x + w >= SCENE_W - 2 ? "rgba(0,0,0,1)" : "rgba(0,0,0,0)");
    g.fillStyle = gH;
    g.fillRect(0, 0, w, h);
    // Vertical feather
    const gV = g.createLinearGradient(0, 0, 0, h);
    gV.addColorStop(0, "rgba(0,0,0,0)");
    gV.addColorStop(Math.min(0.45, f / h), "rgba(0,0,0,1)");
    gV.addColorStop(Math.max(0.55, 1 - f / h), "rgba(0,0,0,1)");
    gV.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gV;
    g.fillRect(0, 0, w, h);
    this._swayCache[cacheKey] = c;
    return c;
  }

  _renderSwayingPlants(ctx) {
    if (this.powerSave) return;
    const t = this.elapsed;
    const baseSrc = this.images.era1_base;
    const emptySrc = this.images.era1_empty_base || baseSrc;
    const hasFunnel = (this.buildingLevels.sugar_funnel || 0) > 0;

    // Helper: draw pre-feathered patch in horizontal strips with smooth sine wind sway (zero hard seams!)
    const swayPatch = (id, srcImg, x, y, w, h, amp, freq, phase) => {
      const patch = this._getFeatheredPatch(id, srcImg, x, y, w, h);
      const strips = 8;
      const sh = h / strips;
      for (let i = 0; i < strips; i++) {
        const ratio = 1 - i / strips; // top sways most, bottom anchored = 0
        const dx = Math.sin(t * freq + phase + i * 0.24) * amp * ratio * ratio;
        ctx.drawImage(patch, 0, i * sh, w, sh + 1, x + dx, y + i * sh, w, sh + 1);
      }
    };

    // Lower-left sugarcane row below occl_cane_left_fg
    swayPatch("ll_cane", baseSrc, 0, 1275, 230, 260, 4.8, 1.9, 1.1);
    // Upper-right & far-left sugarcane fields — sample from empty base when sugar_funnel is locked so pots NEVER leak!
    swayPatch(hasFunnel ? "ur_top_b" : "ur_top_e", hasFunnel ? baseSrc : emptySrc, 555, 340, 345, 95, 3.0, 1.85, 0.9);
    if (!hasFunnel) {
      swayPatch("ur_empty_cane", emptySrc, 545, 485, 355, 195, 3.6, 1.95, 1.6);
    }
    swayPatch("fl_cane", baseSrc, 0, 205, 365, 125, 2.8, 1.65, 2.5);
    // Betel nut palm crowns (upper-right)
    swayPatch("palms", baseSrc, 715, 145, 185, 185, 3.6, 1.7, 0.7);
    // Old banyan canopy subtle breath
    swayPatch("banyan", baseSrc, 410, 150, 315, 165, 2.2, 1.3, 1.8);
  }

  _renderSkyLife(ctx) {
    const t = this.elapsed;
    // Soft drifting watercolor clouds
    ctx.save();
    for (const c of this.clouds) {
      const g = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, c.w * 0.55);
      g.addColorStop(0, "rgba(255, 246, 226, " + c.alpha + ")");
      g.addColorStop(1, "rgba(255, 246, 226, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.55, c.h * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gliding white egrets with animated wingbeats
    ctx.strokeStyle = this.timeOfDay === "night" ? "rgba(200,215,240,0.55)" : "rgba(255,250,238,0.88)";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    for (const b of this.birds) {
      const flap = Math.sin(b.phase) * 5.5 * b.scale;
      const w = 11 * b.scale;
      ctx.beginPath();
      ctx.moveTo(b.x - w, b.y + flap);
      ctx.quadraticCurveTo(b.x - w * 0.4, b.y - 4 * b.scale, b.x, b.y);
      ctx.quadraticCurveTo(b.x + w * 0.4, b.y - 4 * b.scale, b.x + w, b.y + flap);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderMillAndBuffaloes(ctx) {
    const millLv = this.buildingLevels.stone_mill || 0;
    if (millLv <= 0) return;

    // Grounded sunlit courtyard mill-front apron (100% whole, unclipped, opaque!)
    const cx = 345;
    const cy = 964;
    const rx = 64;
    const ry = 18;
    const count = millLv >= 8 ? 2 : 1;
    const dt = this._lastDt || 1 / 60;
    const isWorking = this.workBoostTimer > 0;
    const isNight = this.timeOfDay === "night" && !isWorking;

    const leadSin = Math.abs(Math.sin(this.buffaloTheta));
    const strideMult = isNight ? 0.12 : (0.72 + 0.36 * leadSin) * (isWorking ? 1.32 : 0.45);
    if (this.sprites.buffalo) {
      this.sprites.buffalo.step(dt, strideMult);
    }

    const list = [];
    for (let i = 0; i < count; i++) {
      const theta = isNight ? 0.6 : (this.buffaloTheta + i * Math.PI) % (Math.PI * 2);
      const x = cx + Math.cos(theta) * rx;
      const y = cy + Math.sin(theta) * ry;
      const tx = -rx * Math.sin(theta);
      const facing = tx >= 0 ? 1 : -1;
      const depthSin = Math.sin(theta);
      const absSin = Math.abs(depthSin);
      const turnZone = 0.22;
      let turnScaleX = 1.0;
      if (absSin < turnZone) {
        const u = absSin / turnZone;
        const ease = u * u * (3 - 2 * u);
        turnScaleX = 0.74 + 0.26 * ease;
      }
      list.push({ theta, x, y, dx: tx, facing, depthSin, turnScaleX, index: i });
      if (i === 0) {
        this.buffaloDebug = {
          theta: Number(theta.toFixed(2)),
          facing,
          dx: Number(tx.toFixed(2)),
          y: Number(y.toFixed(1)),
          turnScaleX: Number(turnScaleX.toFixed(2)),
          mode: isNight ? "night_rest" : isWorking ? "work_fast" : "idle_slow",
        };
      }
    }
    list.sort((a, b) => a.y - b.y);
    for (const b of list) {
      this._drawArticulatedBuffalo(ctx, b.x, b.y, b.facing, b.turnScaleX, b.depthSin, b.theta, b.index);
    }
  }

  _drawArticulatedBuffalo(ctx, x, y, facing, turnScaleX, depthSin, _theta, idx = 0) {
    const sp = this.sprites.buffalo;
    // Realistic water buffalo shoulder height (~104..114 scene px = ~0.80 of adult worker height, fitting cleanly inside 165px mill doorway!)
    const worldH = 108 + depthSin * 6;
    const scaleNorm = worldH / 108;

    // Wooden sweep beam connecting granite roller top (348, 796) to buffalo yoke
    const yokeX = x + facing * turnScaleX * 26 * scaleNorm;
    const yokeY = y - 35 * scaleNorm;
    ctx.save();
    ctx.strokeStyle = "#6B4423";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(348, 796);
    ctx.lineTo(yokeX, yokeY);
    ctx.stroke();
    ctx.restore();

    // Two-layer contact shadow directly under hooves
    const bsRx = 48 * scaleNorm * (0.45 + 0.55 * turnScaleX);
    const bsRy = 11 * scaleNorm;
    ctx.save();
    ctx.translate(x, y + 1);
    ctx.scale(1, bsRy / bsRx);
    const bsg = ctx.createRadialGradient(0, 0, bsRx * 0.1, 0, 0, bsRx);
    bsg.addColorStop(0, "rgba(20, 11, 4, 0.62)");
    bsg.addColorStop(0.55, "rgba(26, 15, 7, 0.28)");
    bsg.addColorStop(1, "rgba(26, 15, 7, 0)");
    ctx.fillStyle = bsg;
    ctx.beginPath();
    ctx.arc(0, 0, bsRx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (sp) {
      const frameOffset = idx * 8;
      const curFrame = (Math.floor(sp.frameFloat) + frameOffset) % sp.meta.frames;
      sp.draw(ctx, x, y, worldH, facing, curFrame, 0, 1.0, turnScaleX);
    }
  }

  _perspectiveScale(y) {
    const t = Math.max(0, Math.min(1, (y - 680) / (1520 - 680)));
    return 0.40 + t * 0.30;
  }

  _drawGroundedShadow(ctx, x, y, scale, widthMult = 1.0) {
    const rx = 28 * scale * 1.7 * widthMult;
    const ry = 8.0 * scale * 1.7;
    ctx.save();
    ctx.translate(x, y + 1);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, "rgba(18, 10, 4, 0.62)");
    g.addColorStop(0.45, "rgba(24, 14, 6, 0.34)");
    g.addColorStop(0.75, "rgba(32, 18, 8, 0.12)");
    g.addColorStop(1, "rgba(32, 18, 8, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderLivingFx(ctx) {
    for (const bf of this.butterflies) {
      const flap = Math.abs(Math.sin(bf.phase * 4.5));
      ctx.save();
      ctx.translate(bf.x, bf.y);
      ctx.fillStyle = bf.color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(-3.5 * flap, -1, 4.2 * flap + 0.8, 2.8, -0.35, 0, Math.PI * 2);
      ctx.ellipse(3.5 * flap, -1, 4.2 * flap + 0.8, 2.8, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const d of this.dustPuffs) {
      const a = Math.max(0, 1 - d.age / d.life) * 0.22;
      ctx.save();
      ctx.fillStyle = "rgba(218, 178, 122, " + a.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const sp of this.sparkles) {
      const a = Math.max(0, 1 - sp.age / sp.life);
      ctx.save();
      ctx.fillStyle = "rgba(255, 232, 140, " + a.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _clampToWalkableGround(id, pos, isIndoors = false) {
    if (isIndoors) return;
    if (id === "funnel_worker") {
      // Zone B: Open dirt front yard of the sugar funnel shed (strictly between shed y>=748 & boiling roof y<=795)
      pos.x = Math.max(625, Math.min(785, pos.x));
      pos.y = Math.max(748, Math.min(795, pos.y));
      return;
    }
    // Zone A: Main open sunlit dirt courtyard & road (strictly clear of mill y>=962, oxcart y<=1192, cane borders x:205..620)
    pos.x = Math.max(205, Math.min(620, pos.x));
    pos.y = Math.max(962, Math.min(1192, pos.y));
    // Hard exclusion of Boiling House footprint & roof (x > 462 && y < 1102)!
    if ((this.buildingLevels.kongming_pots || 0) > 0 && pos.x > 462 && pos.y < 1102) {
      const dxOut = pos.x - 462;
      const dyOut = 1102 - pos.y;
      if (dxOut < dyOut) {
        pos.x = 462;
      } else {
        pos.y = 1102;
      }
    }
    // Hard exclusion of oxcart footprint (x: 295..565, y > 1192)
    if (pos.y > 1192) pos.y = 1192;
  }

  _getDailySchedule(id, period) {
    // 100% VERIFIED OPEN DIRT GROUND waypoints (every single point inside Zone A or Zone B — ZERO roofs, ZERO walls, ZERO cart!)
    const S = {
      morning: {
        farmer: [
          { x: 350, y: 1125, dwell: 5.0, clip: "farmer_sweeping", facing: 1, act: "sweep_yard" },
          { x: 245, y: 1085, dwell: 4.8, clip: "farmer_eat_porridge", facing: 1, act: "eat_porridge" },
        ],
        driver: [
          { x: 235, y: 985, dwell: 2.5, clip: "driver_carry_water", facing: 1, act: "carry_water" },
          { x: 425, y: 1005, dwell: 5.0, clip: "driver_feed_buffalo", facing: -1, act: "feed_buffalo" },
        ],
        master: [
          { x: 545, y: 1135, dwell: 4.5, clip: "master_idle1", facing: 1, act: "light_stove" },
          { x: 468, y: 1165, dwell: 5.0, clip: "master_tea_rest", facing: -1, act: "breakfast_tea" },
        ],
        funnel_worker: [
          { x: 650, y: 762, dwell: 4.0, clip: "funnel_worker_idle1", facing: 1, act: "tidy_pots" },
          { x: 745, y: 778, dwell: 4.0, clip: "funnel_worker_idle2", facing: -1, act: "check_clay" },
        ],
      },
      noon: {
        // Shady courtyard rest well spaced apart (farmer left-shade, driver mid-left, master hearth-side shade, funnel shed porch)
        farmer: [
          { x: 245, y: 1055, dwell: 6.0, clip: "farmer_fan_hat", facing: 1, act: "fan_with_hat" },
          { x: 295, y: 1135, dwell: 5.0, clip: "farmer_eat_porridge", facing: 1, act: "eat_lunch" },
        ],
        driver: [
          { x: 405, y: 1025, dwell: 6.0, clip: "driver_idle2", facing: 1, act: "shade_rest" },
          { x: 435, y: 1075, dwell: 4.5, clip: "driver_idle3", facing: -1, act: "noon_break" },
        ],
        master: [
          { x: 555, y: 1145, dwell: 6.5, clip: "master_nap_tree", facing: -1, act: "nap_shade" },
          { x: 485, y: 1170, dwell: 5.5, clip: "master_tea_rest", facing: -1, act: "drink_tea_shade" },
        ],
        funnel_worker: [
          { x: 648, y: 772, dwell: 5.5, clip: "funnel_worker_idle2", facing: -1, act: "shade_rest" },
          { x: 735, y: 765, dwell: 5.0, clip: "funnel_worker_idle3", facing: 1, act: "sip_tea" },
        ],
      },
      dusk: {
        farmer: [
          { x: 332, y: 1155, dwell: 5.2, clip: "farmer_wash_canal", facing: 1, act: "wash_hands" },
          { x: 315, y: 1110, dwell: 5.5, clip: "farmer_idle1", facing: 1, act: "chat_in_pairs" },
        ],
        driver: [
          { x: 425, y: 1110, dwell: 5.5, clip: "driver_idle1", facing: -1, act: "chat_in_pairs" },
          { x: 395, y: 1005, dwell: 4.2, clip: "driver_feed_buffalo", facing: -1, act: "return_buffalo" },
        ],
        master: [
          { x: 565, y: 1138, dwell: 2.2, clip: "master_walk_lantern", facing: -1, act: "light_lanterns" },
          { x: 445, y: 1165, dwell: 2.2, clip: "master_walk_lantern", facing: -1, act: "light_lanterns" },
          { x: 295, y: 1145, dwell: 2.4, clip: "master_walk_lantern", facing: 1, act: "light_lanterns" },
        ],
        funnel_worker: [
          { x: 745, y: 768, dwell: 3.0, clip: "funnel_worker_idle1", facing: -1, act: "pack_tools" },
          { x: 642, y: 785, dwell: 3.5, clip: "funnel_walk_life", facing: -1, act: "carry_tools_home" },
        ],
      },
      night: {
        farmer: [
          { x: 325, y: 958, dwell: 99, clip: "farmer_idle1", facing: -1, act: "indoors", indoors: true },
        ],
        driver: [
          { x: 385, y: 960, dwell: 99, clip: "driver_idle1", facing: -1, act: "indoors", indoors: true },
        ],
        master: [
          { x: 275, y: 1095, dwell: 2.0, clip: "master_walk_lantern", facing: 1, act: "night_watch_lantern" },
          { x: 415, y: 1145, dwell: 1.8, clip: "master_walk_lantern", facing: 1, act: "night_watch_lantern" },
          { x: 565, y: 1140, dwell: 2.0, clip: "master_walk_lantern", facing: -1, act: "night_watch_lantern" },
          { x: 415, y: 1120, dwell: 1.8, clip: "master_walk_lantern", facing: -1, act: "night_watch_lantern" },
        ],
        funnel_worker: [
          { x: 715, y: 748, dwell: 99, clip: "funnel_worker_idle1", facing: 1, act: "indoors", indoors: true },
        ],
      },
    };
    return (S[period] || S.dusk)[id] || [];
  }

  _renderWorkers(ctx) {
    const dt = this._lastDt || 1 / 60;
    const isWorking = this.workBoostTimer > 0;
    const period = this.timeOfDay || "dusk";

    // Consistent perspective height across courtyard (y:740 -> 110px, y:1180 -> 136px)
    const workerWorldH = (y, bias = 1.0) => {
      const u = Math.max(0, Math.min(1, (y - 740) / (1180 - 740)));
      return (110 + u * 26) * bias;
    };

    const workHomes = {
      farmer:        { x: 275, y: 1125, facing: 1 },
      driver:        { x: 415, y: 1035, facing: -1 },
      master:        { x: 552, y: 1132, facing: 1 },
      funnel_worker: { x: 690, y: 765, facing: 1 },
    };

    const walkClipFor = (id, periodNow) => {
      if (id === "master") return (periodNow === "dusk" || periodNow === "night") ? "master_walk_lantern" : "master_walk_life";
      if (id === "driver") return periodNow === "morning" ? "driver_carry_water" : "driver";
      if (id === "farmer") return "farmer_walk_life";
      if (id === "funnel_worker") return "funnel_walk_life";
      return id;
    };

    const drawCustomSheet = (sheetName, fallbackId, x, y, facing, alpha, extraDy = 0) => {
      if (alpha <= 0.02) return;
      const h = workerWorldH(y, 1.0);
      const shadowScale = (h / 185) * alpha;
      this._drawGroundedShadow(ctx, x, y, shadowScale, 0.85 * alpha);
      const sh = this.sprites[sheetName] || this.sprites[fallbackId];
      if (sh) {
        sh.step(dt, 1.0);
        sh.draw(ctx, x, y, h, facing, null, extraDy, alpha, 1.0);
      }
    };

    const queue = [];
    this._lanternPos.active = false;

    // 1. Unified water buffalo(s) on mill-front dirt apron (y: 952..980)
    const buffaloActors = [];
    const millLv = this.buildingLevels.stone_mill || 0;
    if (millLv > 0) {
      const cx = 335, cy = 966, rx = 58, ry = 14;
      const count = millLv >= 8 ? 2 : 1;
      const isNightRest = period === "night" && !isWorking;
      const leadSin = Math.abs(Math.sin(this.buffaloTheta));
      const strideMult = isNightRest ? 0.12 : (0.72 + 0.36 * leadSin) * (isWorking ? 1.32 : 0.45);
      if (this.sprites.buffalo) this.sprites.buffalo.step(dt, strideMult);

      for (let i = 0; i < count; i++) {
        const theta = isNightRest ? 0.6 : (this.buffaloTheta + i * Math.PI) % (Math.PI * 2);
        const bx = cx + Math.cos(theta) * rx;
        const by = cy + Math.sin(theta) * ry;
        const tx = -rx * Math.sin(theta);
        const facing = tx >= 0 ? 1 : -1;
        const depthSin = Math.sin(theta);
        const absSin = Math.abs(depthSin);
        let turnScaleX = 1.0;
        if (absSin < 0.22) {
          const u = absSin / 0.22;
          turnScaleX = 0.74 + 0.26 * (u * u * (3 - 2 * u));
        }
        buffaloActors.push({ x: bx, y: by });
        if (i === 0) {
          this.buffaloDebug = {
            theta: Number(theta.toFixed(2)), facing, dx: Number(tx.toFixed(2)),
            y: Number(by.toFixed(1)), turnScaleX: Number(turnScaleX.toFixed(2)),
            mode: isNightRest ? "night_rest" : isWorking ? "work_fast" : "idle_slow",
          };
        }
        queue.push({
          sortY: by,
          draw: () => this._drawArticulatedBuffalo(ctx, bx, by, facing, turnScaleX, depthSin, theta, i),
        });
      }
    }

    // 2. Step all 4 unlocked workers along walkable ground waypoints
    const specs = [
      { id: "funnel_worker", unlocked: (this.buildingLevels.sugar_funnel || 0) > 0 },
      { id: "master",        unlocked: (this.buildingLevels.kongming_pots || 0) > 0 },
      { id: "driver",        unlocked: (this.buildingLevels.stone_mill || 0) > 0 },
      { id: "farmer",        unlocked: (this.buildingLevels.cane_farmer || 0) > 0 },
    ];

    this.workerScheduleDebug = {};
    const activeWorkers = [];

    for (const sp of specs) {
      if (!sp.unlocked) continue;
      const st = this._dailyWorkers[sp.id];
      if (!st) continue;

      let chosenSheet = sp.id;
      let bobY = 0;
      let isIndoors = false;

      if (isWorking) {
        const home = workHomes[sp.id];
        const dx = home.x - st.x;
        const dy = home.y - st.y;
        const dist = Math.hypot(dx, dy);
        st.alpha = Math.min(1, st.alpha + dt * 2.4);
        if (dist > 8) {
          const step = Math.min(dist, 98 * dt);
          st.x += (dx / dist) * step;
          st.y += (dy / dist) * step;
          st.facing = dx >= 0 ? 1 : -1;
          chosenSheet = walkClipFor(sp.id, period);
          bobY = Math.abs(Math.sin(this.elapsed * 9.5)) * -2.6;
          st.mode = "walking_to_work";
        } else {
          st.facing = home.facing;
          chosenSheet = sp.id;
          st.mode = "working";
        }
      } else {
        const wps = this._getDailySchedule(sp.id, period);
        if (wps.length > 0) {
          const wp = wps[st.wpIdx % wps.length];
          const dx = wp.x - st.x;
          const dy = wp.y - st.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6) {
            const spd = period === "night" ? 38 : 54;
            const step = Math.min(dist, spd * dt);
            st.x += (dx / dist) * step;
            st.y += (dy / dist) * step;
            if (Math.abs(dx) > 1.5) st.facing = dx >= 0 ? 1 : -1;
            st.alpha = Math.min(1, st.alpha + dt * 1.6);
            chosenSheet = walkClipFor(sp.id, period);
            bobY = Math.abs(Math.sin(this.elapsed * 6.8)) * -2.2;
            st.mode = "walking:" + wp.act;
          } else {
            st.facing = wp.facing || st.facing;
            if (wp.indoors) {
              isIndoors = true;
              st.alpha = Math.max(0, st.alpha - dt * 1.2);
              chosenSheet = wp.clip;
              st.mode = "indoors";
            } else {
              st.alpha = Math.min(1, st.alpha + dt * 1.6);
              chosenSheet = wp.clip;
              st.wait += dt;
              st.mode = wp.act;
              if (st.wait >= (wp.dwell || 4.0) && wps.length > 1) {
                st.wait = 0;
                st.wpIdx = (st.wpIdx + 1) % wps.length;
              }
            }
          }
        }
      }

      // First clamp strictly into walkable ground
      this._clampToWalkableGround(sp.id, st, isIndoors);
      activeWorkers.push({ id: sp.id, st, chosenSheet, bobY, isIndoors });
    }

    // 3. Enforce pairwise spacing AFTER clamping (and re-clamp) so ZERO workers EVER stack or step onto a roof!
    const MIN_W_DIST = 96;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < activeWorkers.length; i++) {
        const a = activeWorkers[i];
        if (a.st.alpha < 0.25 || a.isIndoors) continue;
        for (let j = i + 1; j < activeWorkers.length; j++) {
          const b = activeWorkers[j];
          if (b.st.alpha < 0.25 || b.isIndoors) continue;
          const dx = b.st.x - a.st.x;
          const dy = b.st.y - a.st.y;
          const d = Math.hypot(dx, dy);
          if (d < MIN_W_DIST) {
            const push = (MIN_W_DIST - d) * 0.52;
            const nx = d > 0.1 ? dx / d : (i % 2 === 0 ? -1 : 1);
            const ny = d > 0.1 ? dy / d : 0.2;
            a.st.x -= nx * push;
            a.st.y -= ny * push * 0.5;
            b.st.x += nx * push;
            b.st.y += ny * push * 0.5;
          }
        }
        for (const buf of buffaloActors) {
          const dx = a.st.x - buf.x;
          const dy = a.st.y - buf.y;
          const d = Math.hypot(dx, dy);
          if (d < 92 && d > 0.1) {
            const push = (92 - d) * 0.6;
            a.st.x += (dx / d) * push;
            a.st.y += (dy / d) * push * 0.5;
          }
        }
        this._clampToWalkableGround(a.id, a.st, a.isIndoors);
      }
    }

    for (const w of activeWorkers) {
      if (w.id === "master" && (period === "night" || period === "dusk") && !isWorking) {
        this._lanternPos = { x: w.st.x + w.st.facing * 18, y: w.st.y - 44, active: true };
      }
      this.workerScheduleDebug[w.id] = {
        period,
        mode: w.st.mode,
        clip: w.chosenSheet,
        x: Math.round(w.st.x),
        y: Math.round(w.st.y),
        alpha: Number(w.st.alpha.toFixed(2)),
      };
      const drawX = w.st.x, drawY = w.st.y, drawF = w.st.facing, drawA = w.st.alpha, drawSh = w.chosenSheet, drawBob = w.bobY;
      queue.push({
        sortY: drawY,
        draw: () => {
          if (drawSh === "farmer_wash_canal") {
            this._drawWoodenWashBasin(ctx, drawX, drawY + 8, drawA, "back");
          }
          drawCustomSheet(drawSh, w.id, drawX, drawY, drawF, drawA, drawBob);
          if (drawSh === "farmer_wash_canal") {
            this._drawWoodenWashBasin(ctx, drawX, drawY + 8, drawA, "front");
          }
        },
      });
    }

    // 4. Foreground 2.5D cane occluders
    const parallaxFgX = (this.cam.x - SCENE_W * 0.5) * -0.045;
    const occls = this.manifest?.occluders;
    if (occls) {
      const drawSwayingOccluder = (imgKey, meta, amp, freq, phase) => {
        const img = this.images[imgKey];
        if (!img || !meta) return;
        if (this.powerSave) {
          ctx.drawImage(img, meta.x + parallaxFgX, meta.y, meta.w, meta.h);
          return;
        }
        const strips = 8;
        const sh = img.height / strips;
        const dh = meta.h / strips;
        for (let i = 0; i < strips; i++) {
          const ratio = 1 - i / strips;
          const dx = Math.sin(this.elapsed * freq + phase + i * 0.25) * amp * ratio * ratio;
          ctx.drawImage(img, 0, i * sh, img.width, sh + 1, meta.x + parallaxFgX + dx, meta.y + i * dh, meta.w, dh + 1);
        }
      };
      if (occls.cane_left_fg) {
        queue.push({ sortY: occls.cane_left_fg.sortY, draw: () => drawSwayingOccluder("occl_cane_left_fg", occls.cane_left_fg, 3.8, 1.85, 0.2) });
      }
      if (occls.cane_right_fg) {
        queue.push({ sortY: occls.cane_right_fg.sortY, draw: () => drawSwayingOccluder("occl_cane_right_fg", occls.cane_right_fg, 3.4, 1.65, 1.9) });
      }
    }

    queue.sort((a, b) => a.sortY - b.sortY);
    for (const item of queue) item.draw();
  }

  _renderHearthAndSteam(ctx) {
    const t = this.elapsed;
    const flicker = 0.78 + 0.22 * Math.sin(t * 14.5) * Math.cos(t * 9.2);

    // Warm glowing firelight pulsing from the boiling house firebox (636, 986)
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const r = (this.timeOfDay === "night" ? 95 : 62) * (0.94 + 0.08 * flicker);
    const g = ctx.createRadialGradient(636, 986, 6, 636, 986, r);
    g.addColorStop(0, "rgba(255, 195, 90, " + (0.42 * flicker).toFixed(3) + ")");
    g.addColorStop(0.5, "rgba(255, 110, 30, " + (0.22 * flicker).toFixed(3) + ")");
    g.addColorStop(1, "rgba(255, 80, 10, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(636, 986, r, 0, Math.PI * 2);
    ctx.fill();

    // Rising orange embers
    for (const e of this.embers) {
      const a = 1 - e.age / e.life;
      ctx.fillStyle = "rgba(255, 200, 90, " + (a * 0.9).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Soft boiling steam wisps
    ctx.save();
    for (const st of this.steam) {
      const p = st.age / st.life;
      const a = Math.sin(p * Math.PI) * 0.24;
      const sg = ctx.createRadialGradient(st.x, st.y, 2, st.x, st.y, st.r);
      sg.addColorStop(0, "rgba(255, 250, 240, " + a.toFixed(3) + ")");
      sg.addColorStop(1, "rgba(255, 250, 240, 0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderSmoke(ctx) {
    ctx.save();
    for (const s of this.smoke) {
      const p = s.age / s.life;
      const fade = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
      const a = s.alpha * Math.max(0, fade);
      const sg = ctx.createRadialGradient(s.x - s.r * 0.2, s.y - s.r * 0.2, s.r * 0.1, s.x, s.y, s.r);
      if (this.timeOfDay === "night") {
        sg.addColorStop(0, "rgba(210, 200, 190, " + (a * 0.65).toFixed(3) + ")");
        sg.addColorStop(1, "rgba(180, 175, 175, 0)");
      } else {
        sg.addColorStop(0, "rgba(255, 248, 236, " + a.toFixed(3) + ")");
        sg.addColorStop(0.6, "rgba(235, 224, 210, " + (a * 0.55).toFixed(3) + ")");
        sg.addColorStop(1, "rgba(220, 210, 195, 0)");
      }
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderBuildingFeedback(ctx) {
    // Active tap/upgrade pulse rings on buildings
    for (const h of BUILDING_HOTSPOTS) {
      const p = this.pulses[h.id];
      if (p && p.t > 0) {
        const inv = 1 - p.t;
        ctx.save();
        ctx.strokeStyle = "rgba(255, 226, 130, " + (p.t * 0.85).toFixed(3) + ")";
        ctx.lineWidth = 5 * p.t;
        ctx.beginPath();
        ctx.ellipse(h.cx, h.cy + 30, h.rx * (0.65 + inv * 0.32), h.ry * (0.5 + inv * 0.28), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Courtyard tap ripples
    for (const rp of this.ripples) {
      ctx.save();
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = Math.max(0, rp.alpha);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ox-cart subtle visual highlight bounce when cartBounce > 0
    if (this.cartBounce > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.cartBounce * 0.32;
      ctx.fillStyle = "#FFE082";
      ctx.beginPath();
      ctx.ellipse(425, 1260, 135, 72, 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _renderAmbientParticles(ctx) {
    // Floating sunlight motes
    ctx.save();
    for (const m of this.motes) {
      const a = 0.22 + 0.18 * Math.sin(this.elapsed * 2.2 + m.phase);
      ctx.fillStyle = this.timeOfDay === "night"
        ? "rgba(255, 232, 130, " + (a * 1.4).toFixed(3) + ")"
        : "rgba(255, 246, 200, " + a.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cut cane leaves near farmer
    for (const lf of this.leaves) {
      const a = 1 - lf.age / lf.life;
      ctx.save();
      ctx.translate(lf.x, lf.y);
      ctx.rotate(lf.rot);
      ctx.fillStyle = "rgba(125, 168, 72, " + (a * 0.85).toFixed(3) + ")";
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawWoodenWashBasin(ctx, x, y, alpha = 1, pass = "back") {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const rx = 25; // half-width of wooden wash basin (木盆)
    const ry = 9.5; // rim ellipse height
    const h = 15; // tub height

    if (pass === "back") {
      // Soft ground contact shadow under wooden basin
      const sh = ctx.createRadialGradient(x, y + 6, 4, x, y + 6, rx + 9);
      sh.addColorStop(0, "rgba(26, 16, 8, 0.36)");
      sh.addColorStop(0.68, "rgba(26, 16, 8, 0.16)");
      sh.addColorStop(1, "rgba(26, 16, 8, 0)");
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(x, y + 6, rx + 9, ry + 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Back interior wood rim
      ctx.fillStyle = "#7D522D";
      ctx.strokeStyle = "#3E2614";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, y - h + 4, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Shimmering water surface inside basin
      const wg = ctx.createRadialGradient(x - 4, y - h + 3, 2, x, y - h + 5, rx - 2);
      wg.addColorStop(0, "#9ED1DC");
      wg.addColorStop(0.55, "#6AA2B8");
      wg.addColorStop(1, "#4A7A91");
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.ellipse(x, y - h + 5, rx - 2.2, ry - 1.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Gentle animated water ripples where her hands dip
      const rp1 = (this.elapsed * 0.9) % 1;
      const rp2 = (this.elapsed * 0.9 + 0.5) % 1;
      for (const rp of [rp1, rp2]) {
        ctx.strokeStyle = "rgba(235, 250, 255, " + ((1 - rp) * 0.58).toFixed(3) + ")";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(x, y - h + 5.2, 4 + rp * (rx - 9), 1.6 + rp * (ry - 4.2), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      // Front wooden tub body (warm painted cedar staves)
      const bodyGrad = ctx.createLinearGradient(x - rx, y - h, x + rx, y + 3);
      bodyGrad.addColorStop(0, "#8B5A32");
      bodyGrad.addColorStop(0.32, "#B8824E");
      bodyGrad.addColorStop(0.7, "#9E6A3B");
      bodyGrad.addColorStop(1, "#6C4323");
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(x, y - h + 4, rx, ry, 0, 0, Math.PI);
      ctx.lineTo(x - rx + 4, y + 1);
      ctx.ellipse(x, y + 1, rx - 4, ry * 0.78, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#3E2614";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Vertical wooden stave lines
      ctx.strokeStyle = "rgba(62, 38, 20, 0.42)";
      ctx.lineWidth = 1.0;
      for (const frac of [-0.62, -0.32, 0.0, 0.32, 0.62]) {
        const tx = x + frac * (rx - 2);
        const bx = x + frac * (rx - 5);
        const topY = y - h + 4 + Math.sqrt(Math.max(0, 1 - frac * frac)) * ry;
        const botY = y + 1 + Math.sqrt(Math.max(0, 1 - frac * frac)) * (ry * 0.78);
        ctx.beginPath();
        ctx.moveTo(tx, topY);
        ctx.lineTo(bx, botY);
        ctx.stroke();
      }

      // Dark woven bamboo/iron hoop bands around the wooden tub
      ctx.strokeStyle = "#4A301B";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(x, y - h * 0.52 + 3, rx - 1.6, ry * 0.9, 0, 0.06, Math.PI - 0.06);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y - 2.2, rx - 3.3, ry * 0.82, 0, 0.08, Math.PI - 0.08);
      ctx.stroke();

      // Front wooden rim highlight
      ctx.strokeStyle = "#D4A672";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(x, y - h + 4.2, rx - 0.6, ry - 0.4, 0, 0.06, Math.PI - 0.06);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderTimeGrading(ctx) {
    const w = this._getTodWeights();
    ctx.save();

    if (w.morning > 0.005) {
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = "rgba(210, 240, 255, " + (0.32 * w.morning).toFixed(3) + ")";
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    }
    if (w.noon > 0.005) {
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = "rgba(255, 250, 224, " + (0.14 * w.noon).toFixed(3) + ")";
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    }
    if (w.night > 0.005) {
      ctx.globalCompositeOperation = "multiply";
      // Smoothly interpolate multiply color from white (255,255,255) -> deep indigo night (32,42,78)
      const n = w.night;
      const mr = Math.round(255 + (32 - 255) * n);
      const mg = Math.round(255 + (42 - 255) * n);
      const mb = Math.round(255 + (78 - 255) * n);
      ctx.fillStyle = "rgba(" + mr + "," + mg + "," + mb + "," + (0.74 * n).toFixed(3) + ")";
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);

      // Warm glowing red lanterns, hearth & moving night-watch patrol lantern!
      ctx.globalCompositeOperation = "screen";
      const lights = [
        { x: 636, y: 986, r: 195, rgb: "255, 150, 50", a: 0.68 * n },
        { x: 348, y: 845, r: 175, rgb: "255, 178, 82", a: 0.48 * n },
        { x: 745, y: 585, r: 125, rgb: "255, 192, 102", a: 0.36 * n },
      ];
      if (this._lanternPos && this._lanternPos.active) {
        lights.push({ x: this._lanternPos.x, y: this._lanternPos.y, r: 145, rgb: "255, 132, 46", a: 0.78 * n });
      }
      for (const l of lights) {
        const g = ctx.createRadialGradient(l.x, l.y, 8, l.x, l.y, l.r);
        g.addColorStop(0, "rgba(" + l.rgb + "," + l.a.toFixed(3) + ")");
        g.addColorStop(1, "rgba(255, 140, 40, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _renderHoldRing(ctx) {
    const x = this.pointer.lastX;
    const y = this.pointer.lastY;
    const p = this.pointer.holdProgress;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.beginPath();
    ctx.arc(x, y, 32, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(42, 28, 16, 0.45)";
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
    ctx.strokeStyle = "#FFD166";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
  }
}
