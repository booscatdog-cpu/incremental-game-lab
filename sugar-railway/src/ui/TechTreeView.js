/**
 * 原創「蔗節成長」主畫面（TechTreeView.js）
 * - 5 階段手繪暖金手遊背景（cane_bg_stage0..4.webp）隨購買進度平滑淡入交融＋微風雲影白鷺日光
 * - 寫實手繪感甘蔗主莖（節間漸層、高光、蔗節環紋、葉鞘），節間左右舒展寫實甘蔗葉（工藝改良）
 * - 購買時甘蔗莖抽高彈伸＋蔗葉舒展＋金露微粒，頂端預留第二／第三時代五分車鐵道延伸
 * - 頂部與底部完整安全留白，絕不與頂部 HUD 或底部按鈕重疊；提示膠囊僅首次短暫浮現即淡出
 */
import { formatNumber } from "../engine/format.js";

const STAGE_W = 360;
const STAGE_H = 1040;
const STALK_X = 180;

// Generous spacing so labels & leaves NEVER collide with each other or with the HUD
const CANE_NODES = [
  { id: "root_land",                kind: "root",     x: STALK_X, y: 925, icon: "🌱", label: "開墾蔗園", sub: "蔗根・已萌芽", parent: null },
  { id: "cane_farmer",              kind: "building", x: STALK_X, y: 790, icon: "🎋", parent: "root_land" },
  { id: "upg_manual_ox_whip",       kind: "upgrade",  x: 68,      y: 745, icon: "🔪", parent: "cane_farmer", side: "left" },
  { id: "stone_mill",               kind: "building", x: STALK_X, y: 635, icon: "🐃", parent: "cane_farmer" },
  { id: "upg_three_oxen_shift",     kind: "upgrade",  x: 292,     y: 590, icon: "⚙️", parent: "stone_mill", side: "right" },
  { id: "kongming_pots",            kind: "building", x: STALK_X, y: 480, icon: "🔥", parent: "stone_mill" },
  { id: "upg_fourth_pot_lime",      kind: "upgrade",  x: 68,      y: 435, icon: "🪵", parent: "kongming_pots", side: "left" },
  { id: "sugar_funnel",             kind: "building", x: STALK_X, y: 325, icon: "🏺", parent: "kongming_pots" },
  { id: "upg_wet_clay_bleach",      kind: "upgrade",  x: 292,     y: 280, icon: "🧱", parent: "sugar_funnel", side: "right" },
  { id: "upg_sugar_guild_contract", kind: "upgrade",  x: 68,      y: 280, icon: "📜", parent: "sugar_funnel", side: "left" },
  // Future stalk growth -> Era 2 & Era 3 五分車鐵道
  { id: "era2_stub",                kind: "future",   x: STALK_X, y: 175, icon: "🏭", parent: "sugar_funnel" },
  { id: "era3_stub",                kind: "future",   x: STALK_X, y: 70,  icon: "🚂", parent: "era2_stub" },
];

const NODE_BY_ID = Object.fromEntries(CANE_NODES.map((n) => [n.id, n]));
const ERA1_IDS = ["cane_farmer", "stone_mill", "kongming_pots", "sugar_funnel"];
const ERA1_UPG_IDS = ["upg_manual_ox_whip", "upg_three_oxen_shift", "upg_fourth_pot_lime", "upg_wet_clay_bleach", "upg_sugar_guild_contract"];

export class TechTreeView {
  constructor(hostEl, engine, callbacks = {}) {
    this.hostEl = hostEl;
    this.engine = engine;
    this.cb = callbacks;
    this.baseUrl = import.meta.env.BASE_URL || "./";
    this.snap = null;
    this.visible = true;
    this.justUnlockedId = null;
    this.justUnlockedAt = 0;
    this._lastRenderSig = "";
    this._currentBgStage = -1;
    this._hintDismissed = false;
    this._didInitialScroll = false;

    this._holdTimer = null;
    this._holdNodeId = null;
    this._holdCount = 0;

    this._build();
    window.addEventListener("resize", () => this._syncSafeZones());
  }

  _syncSafeZones() {
    if (!this.$scroll) return;
    const hud = document.querySelector(".top-hud");
    const goal = document.querySelector(".goal-strip") || document.querySelector("#goal-strip");
    const chips = document.querySelector("#res-chips");
    let topBlock = 112;
    for (const el of [hud, chips, goal]) {
      if (el && el.offsetParent !== null) {
        const r = el.getBoundingClientRect();
        if (r.height > 0) topBlock = Math.max(topBlock, Math.ceil(r.bottom));
      }
    }
    const press = document.querySelector("#btn-press");
    const pressTop = press && press.offsetParent !== null ? Math.floor(press.getBoundingClientRect().top) : window.innerHeight - 130;
    const botBlock = Math.max(150, window.innerHeight - pressTop + 28);

    this._safeTop = topBlock + 36;
    this._safeBot = botBlock + 36;
    this.$scroll.style.paddingTop = this._safeTop + "px";
    this.$scroll.style.paddingBottom = this._safeBot + "px";
    if (this.$hint) {
      this.$hint.style.top = (topBlock + 8) + "px";
    }
    // Apply viewport fade mask to the NON-SCROLLING wrapper (never on the overflow-y:auto scroll container,
    // which breaks scrolling/clipping on mobile Chrome!) so top & bottom nodes stay 100% reachable & visible.
    const vh = window.innerHeight || 915;
    const t0 = Math.max(0, topBlock + 4);
    const t1 = Math.min(vh, topBlock + 28);
    const b0 = Math.max(t1 + 40, pressTop - 28);
    const b1 = Math.max(b0 + 4, pressTop - 4);
    const mask = `linear-gradient(to bottom, transparent 0px, transparent ${t0}px, black ${t1}px, black ${b0}px, transparent ${b1}px, transparent 100%)`;
    if (this.$viewport) {
      this.$viewport.style.webkitMaskImage = mask;
      this.$viewport.style.maskImage = mask;
    }
  }

  _build() {
    this.el = document.createElement("div");
    this.el.className = "cane-growth-screen";
    this.el.id = "cane-growth-screen";

    const bgLayersHtml = [0, 1, 2, 3, 4]
      .map((i) => `<div class="cane-bg-layer${i === 0 ? " active" : ""}" data-stage="${i}" style="background-image:url(${this.baseUrl}art/cane_bg_stage${i}.webp)"></div>`)
      .join("");

    this.el.innerHTML = [
      '<div class="cane-bg-stack" id="cane-bg-stack">' + bgLayersHtml + "</div>",
      '<div class="cane-ambient-fx">',
      '  <div class="cane-sunray"></div>',
      '  <div class="cane-cloud c1"></div>',
      '  <div class="cane-cloud c2"></div>',
      '  <div class="cane-egret e1">🕊️</div>',
      '  <div class="cane-egret e2">🦋</div>',
      "</div>",
      '<div class="cane-bg-scrim"></div>',
      '<div class="cane-hint-pill" id="cane-hint-pill">點擊空白處壓榨甘蔗・長按蔗節可連續抽高</div>',
      '<div class="cane-viewport" id="cane-viewport">',
      '  <div class="cane-scroll-wrap" id="cane-scroll-wrap">',
      '    <div class="cane-stage" id="cane-stage" style="width:' + STAGE_W + "px;height:" + STAGE_H + 'px;">',
      '      <svg class="cane-svg" id="cane-svg" viewBox="0 0 ' + STAGE_W + " " + STAGE_H + '" width="' + STAGE_W + '" height="' + STAGE_H + '"></svg>',
      '      <div class="cane-nodes" id="cane-nodes"></div>',
      '      <div class="cane-fx-layer" id="cane-fx-layer"></div>',
      "    </div>",
      "  </div>",
      "</div>",
    ].join("");
    this.hostEl.appendChild(this.el);

    this.$bgLayers = Array.from(this.el.querySelectorAll(".cane-bg-layer"));
    this.$hint = this.el.querySelector("#cane-hint-pill");
    this.$viewport = this.el.querySelector("#cane-viewport");
    this.$scroll = this.el.querySelector("#cane-scroll-wrap");
    this.$stage = this.el.querySelector("#cane-stage");
    this.$svg = this.el.querySelector("#cane-svg");
    this.$nodes = this.el.querySelector("#cane-nodes");
    this.$fx = this.el.querySelector("#cane-fx-layer");

    // Auto-fade hint pill after 4.2s so it NEVER clutters or covers nodes
    setTimeout(() => {
      if (this.$hint && !this._hintDismissed) {
        this._hintDismissed = true;
        this.$hint.classList.add("faded");
      }
    }, 4200);

    // Tap anywhere on empty space -> press cane + golden ripple
    let downX = 0, downY = 0;
    this.$scroll.addEventListener("pointerdown", (e) => {
      downX = e.clientX;
      downY = e.clientY;
    });
    this.$scroll.addEventListener("click", (e) => {
      if (e.target.closest(".cane-node")) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 14) return;
      this._spawnRipple(e.clientX, e.clientY);
      if (this.cb.onTapAnywhere) this.cb.onTapAnywhere({ x: e.clientX, y: e.clientY });
    });

    // Delegate node click + long-press repeat buy
    const stopHold = () => {
      if (this._holdTimer) {
        clearTimeout(this._holdTimer);
        this._holdTimer = null;
      }
      this._holdNodeId = null;
      this._holdCount = 0;
    };
    window.addEventListener("pointerup", stopHold, true);
    window.addEventListener("pointercancel", stopHold, true);
    window.addEventListener("blur", stopHold);

    this.$nodes.addEventListener("pointerdown", (e) => {
      const btn = e.target.closest(".cane-node");
      if (!btn || btn.classList.contains("silhouette")) return;
      if (btn.dataset.kind !== "building") return;
      const id = btn.dataset.id;
      this._holdNodeId = id;
      this._holdCount = 0;
      const schedule = (delay) => {
        this._holdTimer = setTimeout(() => {
          if (this._holdNodeId !== id || !this.visible) return;
          const ok = this._tryBuyBuilding(id, false);
          if (!ok) { stopHold(); return; }
          this._holdCount++;
          const nextDelay = this._holdCount > 6 ? 80 : this._holdCount > 2 ? 150 : 240;
          schedule(nextDelay);
        }, delay);
      };
      schedule(380);
    });

    this.$nodes.addEventListener("click", (e) => {
      const btn = e.target.closest(".cane-node");
      if (!btn) return;
      e.stopPropagation();
      if (this._holdCount > 0) {
        this._holdCount = 0;
        return;
      }
      this._handleNodeTap(btn, e);
    });
  }

  _dismissHint() {
    if (!this._hintDismissed && this.$hint) {
      this._hintDismissed = true;
      this.$hint.classList.add("faded");
    }
  }

  _computeBgStage(snap) {
    const lv = (id) => (snap.buildings || []).find((b) => b.id === id)?.level || 0;
    const builtCount = ERA1_IDS.filter((id) => lv(id) > 0).length;
    const boughtUpg = ERA1_UPG_IDS.filter((id) => (snap.upgrades || []).find((u) => u.id === id && u.bought)).length;
    if (builtCount >= 4) return 4;
    if (builtCount >= 3 || (builtCount >= 2 && boughtUpg >= 2)) return 3;
    if (builtCount >= 2) return 2;
    if (builtCount >= 1 || boughtUpg >= 1) return 1;
    return 0;
  }

  _updateBackgroundStage(stage) {
    if (stage === this._currentBgStage) return;
    const prev = this._currentBgStage;
    this._currentBgStage = stage;
    this.$bgLayers.forEach((layer, idx) => {
      const active = idx === stage;
      layer.classList.toggle("active", active);
      if (active && prev >= 0 && stage > prev) {
        layer.classList.remove("growing-in");
        void layer.offsetWidth;
        layer.classList.add("growing-in");
      }
    });
  }

  _spawnRipple(clientX, clientY) {
    const rect = this.$stage.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const r = document.createElement("div");
    r.className = "cane-ripple";
    r.style.left = x + "px";
    r.style.top = y + "px";
    this.$fx.appendChild(r);
    setTimeout(() => r.remove(), 520);
  }

  _spawnGrowthSparkles(nodeId) {
    const n = NODE_BY_ID[nodeId];
    if (!n) return;
    for (let i = 0; i < 10; i++) {
      const p = document.createElement("div");
      p.className = "cane-spark";
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
      const dist = 34 + Math.random() * 38;
      p.style.left = n.x + "px";
      p.style.top = n.y + "px";
      p.style.setProperty("--dx", Math.round(Math.cos(ang) * dist) + "px");
      p.style.setProperty("--dy", Math.round(Math.sin(ang) * dist - 14) + "px");
      this.$fx.appendChild(p);
      setTimeout(() => p.remove(), 680);
    }
  }

  _tryBuyBuilding(id, allowCutToScene) {
    const b = (this.snap?.buildings || []).find((x) => x.id === id);
    if (!b || !b.affordable) return false;
    const wasLocked = b.level === 0;
    const res = this.engine.buyBuilding(id);
    if (!res.ok) return false;
    this._dismissHint();
    this.justUnlockedId = id;
    this.justUnlockedAt = performance.now();
    this._spawnGrowthSparkles(id);
    if (this.cb.onBuildingBought) {
      this.cb.onBuildingBought(id, { firstUnlock: wasLocked && allowCutToScene, newLevel: res.level });
    }
    return true;
  }

  _handleNodeTap(btn, e) {
    const id = btn.dataset.id;
    const kind = btn.dataset.kind;
    if (btn.classList.contains("silhouette") || kind === "future" || kind === "root") {
      this._spawnRipple(e.clientX, e.clientY);
      if (this.cb.onTapAnywhere) this.cb.onTapAnywhere({ x: e.clientX, y: e.clientY });
      return;
    }

    if (kind === "building") {
      if (!this._tryBuyBuilding(id, true)) {
        this._spawnRipple(e.clientX, e.clientY);
        if (this.cb.onTapAnywhere) this.cb.onTapAnywhere({ x: e.clientX, y: e.clientY });
      }
      return;
    }

    if (kind === "upgrade") {
      const u = (this.snap?.upgrades || []).find((x) => x.id === id);
      if (!u || u.bought || !u.affordable) {
        this._spawnRipple(e.clientX, e.clientY);
        if (this.cb.onTapAnywhere) this.cb.onTapAnywhere({ x: e.clientX, y: e.clientY });
        return;
      }
      const res = this.engine.buyUpgrade(id);
      if (res.ok) {
        this._dismissHint();
        this.justUnlockedId = id;
        this.justUnlockedAt = performance.now();
        this._spawnGrowthSparkles(id);
        if (this.cb.onUpgradeBought) this.cb.onUpgradeBought(id);
      }
    }
  }

  setVisible(v) {
    this.visible = Boolean(v);
    this.el.classList.toggle("hidden", !this.visible);
    if (this.visible) {
      requestAnimationFrame(() => this.centerOnActiveNode(true));
    }
  }

  centerOnActiveNode(instant = false) {
    if (!this.$scroll || !this.snap) return;
    const bMap = new Map((this.snap.buildings || []).map((b) => [b.id, b]));
    // Scroll to the next affordable or next-to-unlock building node so it sits cleanly in the middle safe band!
    let targetNode = CANE_NODES.find((n) => n.kind === "building" && bMap.get(n.id)?.affordable);
    if (!targetNode) {
      targetNode = CANE_NODES.find((n) => n.kind === "building" && (bMap.get(n.id)?.level || 0) === 0);
    }
    if (!targetNode) targetNode = NODE_BY_ID.sugar_funnel;
    const viewH = this.$scroll.clientHeight || 640;
    // Account for top padding (205px)
    this._syncSafeZones();
    const safeTop = this._safeTop || 190;
    const press = document.querySelector("#btn-press");
    const pressTop = press && press.offsetParent !== null ? press.getBoundingClientRect().top : viewH - 150;
    const midY = (safeTop + pressTop) * 0.5;
    const desiredTop = Math.max(0, (targetNode.y + safeTop) - midY);
    this.$scroll.scrollTo({ top: desiredTop, behavior: instant ? "auto" : "smooth" });
  }

  hydrate(snap) {
    this.update(snap);
  }

  render(snap) {
    this.update(snap);
  }

  update(snap) {
    this.snap = snap;
    this._syncSafeZones();
    const stage = this._computeBgStage(snap);
    this._updateBackgroundStage(stage);
    this._render(snap);
    if (!this._didInitialScroll && this.visible) {
      this._didInitialScroll = true;
      requestAnimationFrame(() => this.centerOnActiveNode(true));
    }
  }

  _render(snap) {
    const bMap = new Map((snap.buildings || []).map((b) => [b.id, b]));
    const uMap = new Map((snap.upgrades || []).map((u) => [u.id, u]));

    const visibleMap = new Map();
    const isNodeOwned = (id) => {
      if (id === "root_land") return true;
      const b = bMap.get(id);
      if (b) return b.level > 0;
      const u = uMap.get(id);
      if (u) return Boolean(u.bought);
      return false;
    };

    for (const n of CANE_NODES) {
      if (n.kind === "root") {
        visibleMap.set(n.id, "owned");
      } else if (n.kind === "future") {
        const parentOwned = isNodeOwned(n.parent);
        visibleMap.set(n.id, parentOwned ? "silhouette" : "hidden");
      } else if (isNodeOwned(n.id)) {
        visibleMap.set(n.id, "owned");
      } else if (n.parent && isNodeOwned(n.parent)) {
        if (n.kind === "upgrade") {
          visibleMap.set(n.id, uMap.get(n.id) ? "available" : "silhouette");
        } else {
          visibleMap.set(n.id, "available");
        }
      } else {
        const parentNode = NODE_BY_ID[n.parent];
        if (parentNode && parentNode.parent && isNodeOwned(parentNode.parent) && n.kind === "building") {
          visibleMap.set(n.id, "silhouette");
        } else {
          visibleMap.set(n.id, "hidden");
        }
      }
    }

    const sigParts = [this.justUnlockedId && performance.now() - this.justUnlockedAt < 900 ? this.justUnlockedId : ""];
    for (const n of CANE_NODES) {
      const st = visibleMap.get(n.id) || "hidden";
      const b = bMap.get(n.id);
      const u = uMap.get(n.id);
      sigParts.push(
        n.id + ":" + st + ":" +
        (b ? b.level + ":" + Math.round(b.cost) + ":" + (b.affordable ? 1 : 0) : "") +
        (u ? (u.bought ? 1 : 0) + ":" + Math.round(u.cost) + ":" + (u.affordable ? 1 : 0) : "")
      );
    }
    const sig = sigParts.join("|");
    if (sig === this._lastRenderSig && this.$nodes.children.length > 0) return;
    this._lastRenderSig = sig;

    // 1. Paint REAL botanical sugarcane stalk & curved cane leaves in SVG
    const svgParts = [
      "<defs>",
      '  <linearGradient id="stalkLive" x1="0%" y1="0%" x2="100%" y2="0%">',
      '    <stop offset="0%" stop-color="#3c6e26"/>',
      '    <stop offset="28%" stop-color="#7ec449"/>',
      '    <stop offset="52%" stop-color="#c9ee7c"/>',
      '    <stop offset="78%" stop-color="#5da337"/>',
      '    <stop offset="100%" stop-color="#2c531b"/>',
      "  </linearGradient>",
      '  <linearGradient id="stalkBud" x1="0%" y1="0%" x2="100%" y2="0%">',
      '    <stop offset="0%" stop-color="#6b8032"/>',
      '    <stop offset="45%" stop-color="#d4e67b"/>',
      '    <stop offset="100%" stop-color="#526a26"/>',
      "  </linearGradient>",
      '  <linearGradient id="stalkHazy" x1="0%" y1="0%" x2="100%" y2="0%">',
      '    <stop offset="0%" stop-color="rgba(165,205,125,0.22)"/>',
      '    <stop offset="50%" stop-color="rgba(225,248,185,0.34)"/>',
      '    <stop offset="100%" stop-color="rgba(130,175,95,0.20)"/>',
      "  </linearGradient>",
      '  <linearGradient id="leafLiveL" x1="100%" y1="50%" x2="0%" y2="20%">',
      '    <stop offset="0%" stop-color="#4e8a2e"/>',
      '    <stop offset="55%" stop-color="#8fd14f"/>',
      '    <stop offset="100%" stop-color="#cde97b"/>',
      "  </linearGradient>",
      '  <linearGradient id="leafLiveR" x1="0%" y1="50%" x2="100%" y2="20%">',
      '    <stop offset="0%" stop-color="#4e8a2e"/>',
      '    <stop offset="55%" stop-color="#8fd14f"/>',
      '    <stop offset="100%" stop-color="#cde97b"/>',
      "  </linearGradient>",
      '  <filter id="stalkShadow" x="-25%" y="-10%" width="150%" height="120%">',
      '    <feDropShadow dx="0" dy="3" stdDeviation="3.5" flood-color="rgba(20,30,12,0.52)"/>',
      "  </filter>",
      "</defs>",
    ];

    for (const n of CANE_NODES) {
      if (!n.parent) continue;
      const st = visibleMap.get(n.id);
      if (st === "hidden") continue;
      const p = NODE_BY_ID[n.parent];
      const isFresh = this.justUnlockedId === n.id && performance.now() - this.justUnlockedAt < 1000;

      if (n.kind === "upgrade") {
        // Painted curved sugarcane leaf blade unfurling from parent joint!
        const dir = n.side === "left" ? -1 : 1;
        const sx = p.x + dir * 20;
        const sy = p.y - 6;
        const ex = n.x - dir * 18;
        const ey = n.y + 6;
        const c1x = sx + dir * 40;
        const c1y = sy - 34;
        const c2x = sx + dir * 48;
        const c2y = sy + 6;
        const fill = st === "owned" ? (dir < 0 ? "url(#leafLiveL)" : "url(#leafLiveR)") : st === "available" ? "rgba(182,226,112,0.72)" : "rgba(195,222,158,0.25)";
        const stroke = st === "owned" ? "#2e5c1a" : "rgba(255,244,195,0.55)";
        svgParts.push(
          '<g class="cane-leaf-group' + (isFresh ? " cane-leaf-unfurl" : "") + '" filter="url(#stalkShadow)">' +
          '<path d="M ' + sx + " " + sy + " Q " + c1x + " " + c1y + " " + ex + " " + ey + " Q " + c2x + " " + c2y + " " + sx + " " + (sy + 11) + ' Z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.5"/>' +
          '<path d="M ' + sx + " " + (sy + 4) + " Q " + (sx + dir * 42) + " " + (sy - 14) + " " + ex + " " + ey + '" fill="none" stroke="rgba(245,255,212,0.68)" stroke-width="1.4" stroke-linecap="round"/>' +
          "</g>"
        );
      } else if (n.kind === "future" && n.id === "era3_stub") {
        // Future Era-3 五分車 narrow-gauge railway stub sprouting from top of cane!
        svgParts.push('<line x1="' + (STALK_X - 10) + '" y1="' + p.y + '" x2="' + (STALK_X - 10) + '" y2="' + n.y + '" class="cane-rail-stub" />');
        svgParts.push('<line x1="' + (STALK_X + 10) + '" y1="' + p.y + '" x2="' + (STALK_X + 10) + '" y2="' + n.y + '" class="cane-rail-stub" />');
        for (let ty = n.y + 18; ty < p.y - 12; ty += 16) {
          svgParts.push('<line x1="' + (STALK_X - 15) + '" y1="' + ty + '" x2="' + (STALK_X + 15) + '" y2="' + ty + '" class="cane-rail-tie" />');
        }
      } else {
        // REAL painted sugarcane internode cylinder with specular highlight & fibrous joint rings!
        const topY = n.y;
        const botY = p.y;
        const segH = Math.max(20, botY - topY);
        const w = st === "owned" ? 26 : st === "available" ? 22 : 18;
        const fill = st === "owned" ? "url(#stalkLive)" : st === "available" ? "url(#stalkBud)" : "url(#stalkHazy)";
        const stroke = st === "owned" ? "#294a17" : st === "available" ? "rgba(255,235,148,0.72)" : "rgba(218,242,188,0.32)";
        const midY = (topY + botY) * 0.5;
        svgParts.push(
          '<g class="cane-internode' + (isFresh ? " cane-seg-grow" : "") + '" filter="url(#stalkShadow)">' +
          '<rect x="' + (STALK_X - w * 0.5) + '" y="' + topY + '" width="' + w + '" height="' + segH + '" rx="8" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>' +
          (st !== "silhouette"
            ? '<line x1="' + (STALK_X - w * 0.14) + '" y1="' + (topY + 14) + '" x2="' + (STALK_X - w * 0.14) + '" y2="' + (botY - 14) + '" stroke="rgba(255,255,228,0.52)" stroke-width="3.2" stroke-linecap="round"/>'
            : "") +
          // Fibrous sugarcane node rings
          '<ellipse cx="' + STALK_X + '" cy="' + midY + '" rx="' + (w * 0.58) + '" ry="4.5" fill="' + (st === "owned" ? "#d9ec9b" : "rgba(232,246,192,0.55)") + '" stroke="' + stroke + '" stroke-width="1.2"/>' +
          '<ellipse cx="' + STALK_X + '" cy="' + (botY - 26) + '" rx="' + (w * 0.56) + '" ry="4" fill="' + (st === "owned" ? "#c9df84" : "rgba(220,238,180,0.45)") + '" stroke="' + stroke + '" stroke-width="1"/>' +
          "</g>"
        );
      }
    }
    this.$svg.innerHTML = svgParts.join("");

    // 2. Render joint badges & painted leaf cards
    const htmlParts = [];
    for (const n of CANE_NODES) {
      const st = visibleMap.get(n.id);
      if (st === "hidden") continue;

      let title = "???";
      let sub = "繼續抽高蔗節解鎖";
      let priceTxt = "";
      let affordable = false;
      let owned = st === "owned";
      let levelBadge = "";

      if (n.kind === "root") {
        title = n.label;
        sub = n.sub;
        owned = true;
      } else if (n.kind === "future") {
        title = "???";
        sub = n.id === "era2_stub" ? "第二時代・未解鎖" : "五分車鐵道・未解鎖";
      } else if (n.kind === "building") {
        const b = bMap.get(n.id);
        if (st === "silhouette") {
          title = "???";
          sub = "上一蔗節成熟後現形";
        } else if (b) {
          title = b.text?.name || n.id;
          affordable = b.affordable;
          priceTxt = formatNumber(b.cost) + " 銀";
          if (b.level > 0) {
            levelBadge = "Lv." + b.level;
            sub = b.prodPerSec > 0 ? ("+" + formatNumber(b.prodPerSec) + "/秒") : "運轉中";
          } else {
            sub = "";
          }
        }
      } else if (n.kind === "upgrade") {
        const u = uMap.get(n.id);
        if (st === "silhouette") {
          title = "???";
          sub = "新芽醞釀中";
        } else if (u) {
          title = u.text?.name || n.id;
          affordable = u.affordable && !u.bought;
          owned = Boolean(u.bought);
          priceTxt = owned ? "已展葉" : formatNumber(u.cost) + " 銀";
          sub = owned ? "葉脈生效" : "工藝蔗葉";
        }
      }

      const isFresh = this.justUnlockedId === n.id && performance.now() - this.justUnlockedAt < 900;
      const cls = [
        "cane-node",
        "kind-" + n.kind,
        n.side ? "side-" + n.side : "",
        st,
        owned ? "owned" : "",
        affordable ? "affordable" : "",
        isFresh ? "fresh-pop" : "",
      ].filter(Boolean).join(" ");

      htmlParts.push(
        '<button type="button" class="' + cls + '" data-id="' + n.id + '" data-kind="' + n.kind + '" style="left:' + n.x + "px;top:" + n.y + 'px;">' +
          (n.kind === "upgrade"
            ? '<div class="cane-leaf-badge ' + (n.side === "left" ? "leaf-l" : "leaf-r") + '">' +
                '<svg class="cane-leaf-svg" viewBox="0 0 88 46" aria-hidden="true">' +
                  '<path d="M 4 32 Q 26 2 84 10 Q 58 44 4 32 Z" class="cane-leaf-blade"/>' +
                  '<path d="M 8 30 Q 42 18 78 12" class="cane-leaf-vein"/>' +
                '</svg>' +
                '<span class="cane-leaf-icon">' + (st === "silhouette" ? "？" : n.icon) + "</span>" +
              "</div>"
            : '<div class="cane-orb">' +
                '<span class="cane-icon">' + (st === "silhouette" ? "？" : n.icon) + "</span>" +
                (levelBadge ? '<span class="cane-lv">' + levelBadge + "</span>" : "") +
              "</div>") +
          '<div class="cane-label">' +
            '<div class="cane-title">' + title + "</div>" +
            '<div class="cane-sub">' + sub + "</div>" +
            (priceTxt ? '<div class="cane-price">' + priceTxt + "</div>" : "") +
          "</div>" +
        "</button>"
      );
    }
    this.$nodes.innerHTML = htmlParts.join("");
  }
}
