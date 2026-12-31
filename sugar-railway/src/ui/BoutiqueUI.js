/**
 * 《蔗煙五分車》全新 2.5D 精品手遊介面（BoutiqueUI）
 * 全新設計，不沿用 3D 版介面框架：
 * - 頂部浮雕柚木資源列（數字平滑跳動＋金幣飛入彈跳回饋）
 * - 資源飛入特效（貝茲曲線金幣飛入銀元槽）
 * - 長按升級按鈕連續購買並逐步加速（300ms -> 200ms -> 120ms -> 60ms）
 * - 長按場景建築跳出快速資訊與操作選單（升級／聚焦特寫／展開圖鑑）
 * - 1～2 句精簡卡片說明 + 可展開完整史實圖鑑
 * - 主線劇情漫畫播放器（4 格分頁、對話框、點擊翻頁、跳過、進度自動觸發與重溫）
 */

import { formatNumber } from "../engine/format.js";
import { TechTreeView } from "./TechTreeView.js";
import { CONCISE_BUILDING_COPY, COMIC_CHAPTERS, STORY_ARC_OUTLINE, PHOTOBOOK_ENTRIES } from "../content/storyData.js";

const ERA1_BUILDING_IDS = ["cane_farmer", "stone_mill", "kongming_pots", "sugar_funnel"];
const COMIC_SEEN_KEY = "sugar25d_comics_seen_v1";

export class BoutiqueUI {
  constructor(uiRoot, fxRoot, engine, world) {
    this.uiRoot = uiRoot;
    this.fxRoot = fxRoot;
    this.engine = engine;
    this.world = world;
    this.baseUrl = import.meta.env.BASE_URL || "./";

    this.snap = null;
    this.displayedSilver = 0;
    this.activeSheet = null;
    this.viewMode = "tree"; // "tree" | "scene"
    this._hydrated = false;
    this.revealedUI = new Set();
    this._pendingComicTimers = new Set();
    this._toastQueue = [];
    this._toastActive = 0; // null | "buildings" | "upgrades" | "story" | "codex" | "building_card"
    this.selectedBuildingId = null;
    this.codexFocusId = null;
    this.quickMenu = null; // { buildingId, x, y }
    this.activeComic = null; // { chapter, panelIndex }
    this.seenComics = this._loadSeenComics();
    this.unreadComic = !this.seenComics.has("ch0");

    // Active hold-to-upgrade state
    this._holdTimer = null;
    this._holdCount = 0;
    this._holdBtn = null;
    this._holdStartTs = 0;
    this._holdLastActivityTs = 0;

    const stopGlobal = () => this._stopHoldUpgrade();
    window.addEventListener("pointerup", stopGlobal, true);
    window.addEventListener("pointercancel", stopGlobal, true);
    window.addEventListener("blur", stopGlobal);
    document.addEventListener("visibilitychange", () => { if (document.hidden) stopGlobal(); });

    this._buildBaseLayout();
    this._startNumberRollLoop();
  }

  _loadSeenComics() {
    try {
      const raw = localStorage.getItem(COMIC_SEEN_KEY);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  }

  _markComicSeen(id) {
    this.seenComics.add(id);
    try {
      localStorage.setItem(COMIC_SEEN_KEY, JSON.stringify([...this.seenComics]));
    } catch {}
    this.unreadComic = false;
    this.photoFilter = "all";
    this.lightboxPhotoId = null;
    this.unreadPhoto = false;
    this.unlockedPhotos = new Set();
    this.photoMeta = { manualPresses: 0, peakSilver: 0 };
    try {
      const savedP = JSON.parse(localStorage.getItem("sugar_railway_photos_v1") || "{}");
      if (Array.isArray(savedP.unlocked)) savedP.unlocked.forEach((id) => this.unlockedPhotos.add(id));
      if (savedP.meta) this.photoMeta = { manualPresses: savedP.meta.manualPresses || 0, peakSilver: savedP.meta.peakSilver || 0 };
    } catch {}
    this._refreshBadges();
  }

  _buildBaseLayout() {
    this.uiRoot.innerHTML = [
      '<div class="top-hud">',
      '  <div class="hud-row">',
      '    <div class="silver-pill" id="silver-pill">',
      '      <div class="coin-badge">銀</div>',
      '      <div class="silver-text">',
      '        <div class="silver-val" id="silver-val">0</div>',
      '        <div class="silver-rate" id="silver-rate">+0.0 /秒</div>',
      '      </div>',
      '    </div>',
      '    <div class="hud-tools">',
      '      <button class="icon-pill view-toggle-pill" id="btn-view-toggle" style="display:none" title="切換蔗節成長與實景">🏯 實景</button>',
      '      <button class="icon-pill" id="btn-era" style="display:none" title="切換時代預覽">第一時代</button>',
      '      <button class="icon-pill" id="btn-time" title="切換日夜光影">🌇</button>',
      '      <button class="icon-pill" id="btn-power" title="省電模式">⚡</button>',
      '    </div>',
      '  </div>',
      '  <div class="res-chips" id="res-chips"></div>',
      '  <div class="goal-strip" id="goal-strip">',
      '    <span class="goal-tag">目標</span>',
      '    <div class="goal-main">',
      '      <div class="goal-title" id="goal-title">開啟糖廍第一輪壓榨</div>',
      '      <div class="goal-bar"><div class="goal-bar-fill" id="goal-bar-fill" style="width:0%"></div></div>',
      '    </div>',
      '  </div>',
      '  <div id="floating-banner-slot"></div>',
      '</div>',
      '<div class="bottom-dock">',
      '  <div class="cta-row">',
      '    <button class="press-cta" id="btn-press">',
      '      <span>🎋 壓榨甘蔗</span>',
      '      <span class="cta-gain" id="cta-gain">+1.2 銀元</span>',
      '    </button>',
      '  </div>',
      '  <div class="nav-bar" id="nav-bar" style="display:none">',
      '    <button class="nav-btn" data-tab="buildings" style="display:none"><span class="nav-ico">🏯</span><span>建築升級</span></button>',
      '    <button class="nav-btn" data-tab="upgrades" style="display:none"><span class="nav-ico">📜</span><span>工藝改良</span></button>',
      '    <button class="nav-btn" data-tab="story" id="nav-story" style="display:none"><span class="nav-ico">🎬</span><span>劇情漫畫</span><span class="badge-dot" id="story-dot" style="display:none"></span></button>',
      '    <button class="nav-btn" data-tab="codex" style="display:none"><span class="nav-ico">📖</span><span>史實圖鑑</span></button>',
      '    <button class="nav-btn" data-tab="photobook" id="nav-photo" style="display:none"><span class="nav-ico">📸</span><span>寫真集</span><span class="badge-dot photo-dot" id="photo-dot" style="display:none"></span></button>',
      '  </div>',
      '</div>',
      '<div id="toast-stack" class="toast-stack"></div>',
      '<div id="modal-slot"></div>',
    ].join("\n");

    this.$silverPill = this.uiRoot.querySelector("#silver-pill");
    this.$silverVal = this.uiRoot.querySelector("#silver-val");
    this.$silverRate = this.uiRoot.querySelector("#silver-rate");
    this.$resChips = this.uiRoot.querySelector("#res-chips");
    this.$goalTitle = this.uiRoot.querySelector("#goal-title");
    this.$goalFill = this.uiRoot.querySelector("#goal-bar-fill");
    this.$bannerSlot = this.uiRoot.querySelector("#floating-banner-slot");
    this.$toastStack = this.uiRoot.querySelector("#toast-stack");
    this.$modalSlot = this.uiRoot.querySelector("#modal-slot");
    this.$btnEra = this.uiRoot.querySelector("#btn-era");
    this.$btnTime = this.uiRoot.querySelector("#btn-time");
    this.$btnPower = this.uiRoot.querySelector("#btn-power");
    this.$ctaGain = this.uiRoot.querySelector("#cta-gain");
    this.$storyDot = this.uiRoot.querySelector("#story-dot");
    this.$photoDot = this.uiRoot.querySelector("#photo-dot");
    this.$btnViewToggle = this.uiRoot.querySelector("#btn-view-toggle");
    this.$navBar = this.uiRoot.querySelector("#nav-bar");

    // Mount Cell-to-Singularity style TechTreeView right inside uiRoot (under HUD/dock)
    this.treeView = new TechTreeView(this.uiRoot, this.engine, {
      onTapAnywhere: (pos) => {
        const res = this.engine.manualPressCane();
        this.world.triggerWorkBoost(4.8);
        if (!this.photoMeta) this.photoMeta = { manualPresses: 0, peakSilver: 0 };
        this.photoMeta.manualPresses = (this.photoMeta.manualPresses || 0) + 1;
        this._savePhotos();
        this.spawnFloatText(pos.x, pos.y - 16, "+" + (res.silverGain ?? res.silver ?? 1.2).toFixed(1) + " 銀元");
        this.spawnFlyingCoins(pos.x, pos.y, 2);
        this.update(this.engine.getSnapshot());
      },
      onToast: (msg) => this.showToast(msg),
      onPurchase: ({ kind, id, firstUnlock, snap }) => {
        this.world.triggerWorkBoost(5.2);
        this.update(snap);
        if (kind === "building" && firstUnlock) {
          const b = (snap.buildings || []).find((x) => x.id === id);
          this.showToast("✨ 新建築解鎖：" + (b?.text?.name || id) + "！");
          // Cell-to-Singularity flow: cut immediately to 2.5D scene & focus on newly rising building!
          this.setViewMode("scene");
          setTimeout(() => {
            this.world.focusBuilding(id);
            this._renderFloatingBanner();
          }, 120);
        } else if (kind === "upgrade") {
          const u = (snap.upgrades || []).find((x) => x.id === id);
          this.showToast("📜 習得工藝：" + (u?.text?.name || id));
        }
      },
    });

    this.$btnViewToggle.addEventListener("click", () => {
      this.setViewMode(this.viewMode === "tree" ? "scene" : "tree");
    });

    // Manual Press CTA with flying coins & bounce
    this.uiRoot.querySelector("#btn-press").addEventListener("click", (e) => {
      const res = this.engine.manualPressCane();
      if (!this.photoMeta) this.photoMeta = { manualPresses: 0, peakSilver: 0 };
      this.photoMeta.manualPresses = (this.photoMeta.manualPresses || 0) + 1;
      this._savePhotos();
      const rect = e.currentTarget.getBoundingClientRect();
      const sx = rect.left + rect.width * (0.35 + Math.random() * 0.3);
      const sy = rect.top + 8;
      this.world.cartBounce = 1.0;
      this.world.triggerWorkBoost(4.8);
      this.spawnFloatText(sx, sy - 12, "+" + (res.silverGain ?? res.silver ?? 1.2).toFixed(1) + " 銀元");
      this.spawnFlyingCoins(sx, sy, 3);
      this.update(this.engine.getSnapshot());
    });

    // Era Switcher (Era 1 playable, Era 2 & 3 preview)
    this.$btnEra.addEventListener("click", () => {
      const next = (this.world.currentEra % 3) + 1;
      this.world.setEra(next);
    this._renderFloatingBanner();
    });

    // Time of Day toggle (manual tap advances period & resets auto-cycle timer)
    this._timeCycle = [
      { key: "morning", ico: "🌅", label: "清晨" },
      { key: "noon", ico: "☀️", label: "正午" },
      { key: "dusk", ico: "🌇", label: "黃昏" },
      { key: "night", ico: "🏮", label: "入夜" },
    ];
    this.$btnTime.addEventListener("click", () => {
      const idx = this._timeCycle.findIndex((t) => t.key === this.world.timeOfDay);
      const next = this._timeCycle[(idx + 1) % this._timeCycle.length];
      this.world.setTimeOfDay(next.key, { manual: true });
      this.syncTimeButton(next.key);
    });
    this.syncTimeButton(this.world.timeOfDay);

    // Power Save toggle
    this.$btnPower.addEventListener("click", () => {
      const next = !this.world.powerSave;
      this.world.setPowerSave(next);
      this.$btnPower.classList.toggle("active", next);
      this.showToast(next ? "已開啟省電模式（30fps）" : "已恢復 60fps 精細動態");
    });

    // Bottom Navigation tabs
    this.uiRoot.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab;
        if (this.activeSheet === tab) {
          this.closeModal();
        } else {
          this.activeSheet = tab;
          this.quickMenu = null;
          this._renderModal();
        }
      });
    });

    this._refreshBadges();
  }

  syncTimeButton(period) {
    if (!this.$btnTime || !this._timeCycle) return;
    const item = this._timeCycle.find((t) => t.key === period) || this._timeCycle[2];
    this.$btnTime.textContent = item.ico;
    this.$btnTime.title = "切換時段（目前：" + item.label + "）";
  }

  _refreshBadges() {
    if (this.$storyDot) {
      this.$storyDot.style.display = this.unreadComic ? "block" : "none";
    }
    if (this.$photoDot) {
      this.$photoDot.style.display = this.unreadPhoto ? "block" : "none";
    }
  }

  _getRes(id) {
    if (!this.snap || !Array.isArray(this.snap.resources)) return { amount: 0, producedRate: 0, netRate: 0, text: { name: id } };
    return this.snap.resources.find((r) => r.id === id) || { amount: 0, producedRate: 0, netRate: 0, text: { name: id } };
  }

  _startNumberRollLoop() {
    const step = () => {
      requestAnimationFrame(step);
      if (!this.snap) return;
      const target = this._getRes("silver").amount;
      const diff = target - this.displayedSilver;
      if (Math.abs(diff) > 0.05) {
        this.displayedSilver += diff * 0.24;
      } else {
        this.displayedSilver = target;
      }
      this.$silverVal.textContent = formatNumber(this.displayedSilver);
    };
    requestAnimationFrame(step);
  }

  triggerStartStoryIfNeeded() {
    if (!this.seenComics.has("ch0")) {
      const ch0 = COMIC_CHAPTERS.find((c) => c.id === "ch0");
      if (ch0) this.openComicChapter(ch0);
    }
  }

  hydrateInitialState(snap, isLoadedSave = false) {
    this.snap = snap;
    this._hydrated = true;
    if (isLoadedSave) {
      for (const b of snap.buildings || []) {
        if ((b.level || 0) >= 1) {
          const ch = COMIC_CHAPTERS.find(
            (c) => c.trigger?.type === "building" && c.trigger.buildingId === b.id && b.level >= c.trigger.level
          );
          if (ch) this.seenComics.add(ch.id);
        }
      }
    }
    const lv = (id) => (snap.buildings || []).find((b) => b.id === id)?.level || 0;
    const hasAnyBuilding = ERA1_BUILDING_IDS.some((id) => lv(id) > 0);
    // Pre-mark already unlocked UI elements silently (no pop/toast flood on old saves!)
    if (lv("cane_farmer") > 0) {
      this.revealedUI.add("nav_bar");
      this.revealedUI.add("view_toggle");
      this.revealedUI.add("tab_buildings");
      this.revealedUI.add("res_cane");
    }
    if (lv("stone_mill") > 0) {
      this.revealedUI.add("tab_upgrades");
      this.revealedUI.add("res_juice");
    }
    if (lv("kongming_pots") > 0) {
      this.revealedUI.add("tab_story");
      this.revealedUI.add("tab_codex");
      this.revealedUI.add("res_rawSugar");
    }
    if (lv("sugar_funnel") > 0) {
      this.revealedUI.add("tab_photobook");
      this.revealedUI.add("res_whiteSugar");
    }
    if ((snap.era || 1) >= 2 || lv("sugar_funnel") >= 5) {
      this.revealedUI.add("btn_era");
    }
    this.treeView.hydrate(snap);
    // Fresh save starts cleanly on the Tech Tree; existing save with buildings starts in Scene (can toggle freely!)
    this.setViewMode(hasAnyBuilding ? "scene" : "tree");
  }

  setViewMode(mode) {
    this.viewMode = mode === "tree" ? "tree" : "scene";
    this.treeView.setVisible(this.viewMode === "tree");
    if (this.$btnViewToggle) {
      this.$btnViewToggle.textContent = this.viewMode === "tree" ? "🏯 實景" : "🎋 蔗節";
    }
    if (this.viewMode === "tree") {
      this.closeModal();
      this._renderFloatingBanner();
    } else if (this.snap) {
      this._renderFloatingBanner();
    }
  }

  _syncProgressiveReveal(snap) {
    const lv = (id) => (snap.buildings || []).find((b) => b.id === id)?.level || 0;
    const reveal = (key, el, toastMsg) => {
      if (!el) return;
      if (el.style.display === "none") {
        el.style.display = "";
        if (!this.revealedUI.has(key)) {
          this.revealedUI.add(key);
          el.classList.remove("ui-reveal-pop");
          void el.offsetWidth;
          el.classList.add("ui-reveal-pop");
          if (toastMsg) this.showToast(toastMsg);
        }
      }
    };

    const hasFarmer = lv("cane_farmer") > 0;
    const hasMill = lv("stone_mill") > 0;
    const hasPots = lv("kongming_pots") > 0;
    const hasFunnel = lv("sugar_funnel") > 0;
    const hasEra2 = (snap.era || 1) >= 2 || lv("sugar_funnel") >= 5;

    if (hasFarmer) {
      reveal("view_toggle", this.$btnViewToggle, "🔓 解鎖「蔗節成長 ⇄ 糖廍實景」切換");
      reveal("nav_bar", this.$navBar, null);
      reveal("tab_buildings", this.uiRoot.querySelector('.nav-btn[data-tab="buildings"]'), null);
    }
    if (hasMill) {
      reveal("tab_upgrades", this.uiRoot.querySelector('.nav-btn[data-tab="upgrades"]'), "🔓 解鎖「工藝改良」");
    }
    if (hasPots) {
      reveal("tab_story", this.uiRoot.querySelector('.nav-btn[data-tab="story"]'), "🔓 解鎖「劇情漫畫」與「史實圖鑑」");
      reveal("tab_codex", this.uiRoot.querySelector('.nav-btn[data-tab="codex"]'), null);
    }
    if (hasFunnel) {
      reveal("tab_photobook", this.uiRoot.querySelector('.nav-btn[data-tab="photobook"]'), "🔓 解鎖「寫真集」");
    }
    if (hasEra2) {
      reveal("btn_era", this.$btnEra, "🔓 解鎖「時代切換」");
    }
  }

  update(snap) {
    this.snap = snap;
    const silverRate = this._getRes("silver").producedRate;
    this.$silverRate.textContent = "+" + formatNumber(silverRate) + " /秒";

    // Sync world building levels & check comic chapter milestones
    for (const b of snap.buildings || []) {
      this.world.updateBuildingLevel(b.id, b.level);
      if (b.level >= 1) {
        const ch = COMIC_CHAPTERS.find(
          (c) => c.trigger?.type === "building" && c.trigger.buildingId === b.id && b.level >= c.trigger.level
        );
        if (ch && !this.seenComics.has(ch.id) && !this.activeComic && !this._pendingComicTimers.has(ch.id)) {
          this._pendingComicTimers.add(ch.id);
          setTimeout(() => {
            this._pendingComicTimers.delete(ch.id);
            if (!this.seenComics.has(ch.id) && !this.activeComic) {
              this.openComicChapter(ch);
            }
          }, 2200);
        }
      }
    }

    // Progressive UI & tab reveal
    this._syncProgressiveReveal(snap);
    if (this.treeView) this.treeView.update(snap);

    // Progressive resource chips — NEVER show 0-amount locked resources!
    const lv = (id) => (snap.buildings || []).find((b) => b.id === id)?.level || 0;
    const chipRules = [
      { id: "cane",       unlocked: this._getRes("cane").amount >= 0.05 },
      { id: "juice",      unlocked: this._getRes("juice").amount >= 0.05 },
      { id: "rawSugar",   unlocked: this._getRes("rawSugar").amount >= 0.05 },
      { id: "whiteSugar", unlocked: this._getRes("whiteSugar").amount >= 0.05 },
    ];
    const visibleChips = chipRules.filter((c) => c.unlocked);
    this.$resChips.style.display = visibleChips.length ? "" : "none";
    this.$resChips.innerHTML = visibleChips
      .map((c) => {
        const r = this._getRes(c.id);
        const key = "res_" + c.id;
        const isNew = !this.revealedUI.has(key);
        if (isNew) this.revealedUI.add(key);
        return '<div class="res-chip' + (isNew ? ' ui-reveal-pop' : '') + '">' + (r.text?.name || c.id) + '<b>' + formatNumber(r.amount) + '</b></div>';
      })
      .join("");

    // Next Era-1 Objective Strip
    const nextB = (snap.buildings || []).find((b) => ERA1_BUILDING_IDS.includes(b.id) && b.level === 0);
    if (nextB) {
      const silver = this._getRes("silver").amount;
      const pct = Math.min(100, Math.round((silver / Math.max(1, nextB.cost)) * 100));
      this.$goalTitle.textContent = "建造「" + (nextB.text?.name || nextB.id) + "」(" + formatNumber(nextB.cost) + " 銀元)";
      this.$goalFill.style.width = pct + "%";
    } else {
      const upgTarget = (snap.buildings || []).find((b) => ERA1_BUILDING_IDS.includes(b.id) && b.level < 5);
      if (upgTarget) {
        this.$goalTitle.textContent = "將「" + (upgTarget.text?.name || upgTarget.id) + "」升至 Lv.5 解鎖進階外觀 (" + upgTarget.level + "/5)";
        this.$goalFill.style.width = Math.round((upgTarget.level / 5) * 100) + "%";
      } else {
        this.$goalTitle.textContent = "第一時代糖廍全面繁榮！累計銀元邁向改良糖廍";
        this.$goalFill.style.width = "100%";
      }
    }

    const pressGain = snap.manualPressSilver ?? 1.2;
    this.$ctaGain.textContent = "+" + pressGain.toFixed(1) + " 銀元";

    this._checkPhotobookAchievements(snap);
    this._renderFloatingBanner();

    // Refresh open modal dynamic numbers without recreating DOM if holding upgrade
    if ((this.activeSheet || this.quickMenu) && !this._holdTimer) {
      this._updateOpenSheetValues();
    }
  }

  _renderFloatingBanner() {
    const eraLabels = { 1: "第一時代", 2: "第二時代", 3: "第三時代" };
    this.$btnEra.textContent = eraLabels[this.world.currentEra] || "第一時代";

    if (this.world.currentEra > 1) {
      this.$bannerSlot.innerHTML =
        '<div class="floating-banner">' +
        '<span>🚧 ' + (this.world.currentEra === 2 ? "第二時代：紅磚改良糖廍" : "第三時代：新式糖廠與五分車") + '（下一階段開發中）</span>' +
        '<button id="btn-back-era1">返回第一時代</button>' +
        '</div>';
      this.$bannerSlot.querySelector("#btn-back-era1").addEventListener("click", () => {
        this.world.setEra(1);
        this._renderFloatingBanner();
      });
    } else if (this.world.camTarget.zoom > 1.15) {
      this.$bannerSlot.innerHTML =
        '<div class="floating-banner">' +
        '<span>🔍 場景特寫中（單指可平移）</span>' +
        '<button id="btn-reset-cam">返回全景</button>' +
        '</div>';
      this.$bannerSlot.querySelector("#btn-reset-cam").addEventListener("click", () => {
        this.world.resetCamera();
        this._renderFloatingBanner();
      });
    } else {
      this.$bannerSlot.innerHTML = "";
    }
  }

  // ============== INTERACTIONS: TAP, LONG-PRESS, HOLD-TO-UPGRADE ==============
  _setFxHidden(hidden) {
    if (!this.fxRoot) return;
    if (hidden) {
      this.fxRoot.innerHTML = "";
      this.fxRoot.classList.add("fx-hidden");
    } else {
      this.fxRoot.classList.remove("fx-hidden");
    }
  }

  openBuildingCard(buildingId) {
    this._stopHoldUpgrade();
    this.world.cancelPointerHold();
    this.quickMenu = null;
    this.selectedBuildingId = buildingId;
    this.activeSheet = "building_card";
    this._renderModal();
  }

  openQuickMenu(buildingId, screenPos) {
    this._stopHoldUpgrade();
    this.world.cancelPointerHold();
    this.activeSheet = null;
    this.quickMenu = { buildingId, x: screenPos.x, y: screenPos.y };
    this._renderQuickMenu();
  }

  openComicChapter(chapter) {
    this._stopHoldUpgrade();
    this.world.cancelPointerHold();
    this._setFxHidden(true);
    this.activeSheet = null;
    this.quickMenu = null;
    this.activeComic = { chapter, panelIndex: 0 };
    this._markComicSeen(chapter.id);
    this._renderComicOverlay();
  }

  closeModal() {
    this._stopHoldUpgrade();
    this.world.cancelPointerHold();
    this.activeSheet = null;
    this.quickMenu = null;
    this.activeComic = null;
    this.$modalSlot.innerHTML = "";
    this._setFxHidden(false);
    this.uiRoot.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  }

  _stopHoldUpgrade() {
    if (this._holdTimer) {
      clearTimeout(this._holdTimer);
      this._holdTimer = null;
    }
    if (this._holdBtn) {
      this._holdBtn.classList.remove("holding");
      this._holdBtn = null;
    }
    this._holdCount = 0;
  }

  _bindHoldToUpgrade(btn, buildingId) {
    const doBuy = () => {
      if (this.activeComic || !btn.isConnected) {
        this._stopHoldUpgrade();
        return false;
      }
      const res = this.engine.buyBuilding(buildingId, 1);
      const bought = typeof res === "boolean" ? res : Boolean(res && res.ok);
      if (bought) {
        this._holdCount++;
        this.world.pulseBuilding(buildingId);
        this.update(this.engine.getSnapshot());
        if (this.activeComic || !btn.isConnected) {
          this._stopHoldUpgrade();
          return false;
        }
        const rect = btn.getBoundingClientRect();
        this.spawnFlyingCoins(rect.left + rect.width * 0.5, rect.top, 2);
        const bPos = this.world.getBuildingScreenPos(buildingId);
        this.spawnFloatText(
          bPos.x,
          bPos.y - 20,
          this._holdCount > 1 ? "連續升級 ×" + this._holdCount + "!" : "升級成功！"
        );
        this._updateSingleBuyBtn(btn, buildingId);
        return true;
      }
      return false;
    };

    const startHold = (e) => {
      e.preventDefault();
      if (btn.disabled || this.activeComic) return;
      this._stopHoldUpgrade();
      this._holdBtn = btn;
      this._holdStartTs = performance.now();
      this._holdLastActivityTs = this._holdStartTs;
      btn.classList.add("holding");
      if (!doBuy()) {
        this._stopHoldUpgrade();
        return;
      }
      let delay = 280;
      const repeat = () => {
        const now = performance.now();
        if (
          this.activeComic ||
          !btn.isConnected ||
          this._holdCount >= 40 ||
          now - this._holdStartTs > 8000 ||
          now - this._holdLastActivityTs > 3500
        ) {
          this._stopHoldUpgrade();
          return;
        }
        if (!doBuy()) {
          this._stopHoldUpgrade();
          return;
        }
        delay = Math.max(60, Math.round(delay * 0.76));
        this._holdTimer = setTimeout(repeat, delay);
      };
      this._holdTimer = setTimeout(repeat, 320);
    };

    const touchMove = () => { this._holdLastActivityTs = performance.now(); };
    const endHold = () => {
      this._stopHoldUpgrade();
      this._updateOpenSheetValues();
    };

    btn.addEventListener("pointerdown", startHold);
    btn.addEventListener("pointermove", touchMove);
    btn.addEventListener("pointerup", endHold);
    btn.addEventListener("pointerleave", endHold);
    btn.addEventListener("pointercancel", endHold);
    btn.addEventListener("lostpointercapture", endHold);
  }

  _updateSingleBuyBtn(btn, buildingId) {
    if (!this.snap) return;
    const b = (this.snap.buildings || []).find((x) => x.id === buildingId);
    if (!b) return;
    const silver = this._getRes("silver").amount;
    const canAfford = silver >= b.cost;
    btn.disabled = !canAfford;
    const costEl = btn.querySelector(".cost-val");
    if (costEl) costEl.textContent = formatNumber(b.cost) + " 銀元";
    const lvEl = btn.closest(".b-card, .quick-menu")?.querySelector(".lv-live");
    if (lvEl) lvEl.textContent = "Lv." + b.level;
  }

  _updateOpenSheetValues() {
    if (!this.snap) return;
    this.$modalSlot.querySelectorAll(".hold-buy-btn[data-bid]").forEach((btn) => {
      this._updateSingleBuyBtn(btn, btn.dataset.bid);
    });
  }

  // ============== QUICK MENU (LONG-PRESS ON BUILDING) ==============
  _renderQuickMenu() {
    if (!this.quickMenu || !this.snap) return;
    const { buildingId, x, y } = this.quickMenu;
    const b = (this.snap.buildings || []).find((item) => item.id === buildingId);
    if (!b) return;
    const copy = CONCISE_BUILDING_COPY[buildingId] || { icon: "🏯", shortEffect: (b.text?.shortDesc || "") };
    const silver = this._getRes("silver").amount;

    const shellRect = this.uiRoot.getBoundingClientRect();
    const left = Math.max(12, Math.min(shellRect.width - 260, x - shellRect.left - 124));
    const top = Math.max(96, Math.min(shellRect.height - 230, y - shellRect.top - 95));

    this.$modalSlot.innerHTML =
      '<div class="quick-menu-backdrop" id="qm-bg">' +
      '  <div class="quick-menu" style="left:' + left + 'px;top:' + top + 'px">' +
      '    <div class="qm-head">' +
      '      <span class="qm-title">' + copy.icon + ' ' + (b.text?.name || b.id) + '</span>' +
      '      <span class="qm-lv lv-live">Lv.' + b.level + '</span>' +
      '    </div>' +
      '    <div class="qm-stat">' + copy.shortEffect + '</div>' +
      '    <div class="qm-btns">' +
      '      <button class="hold-buy-btn" data-bid="' + b.id + '" ' + (silver < b.cost ? "disabled" : "") + '>' +
      '        <span>升級 <span class="hold-hint">(長按連升)</span></span>' +
      '        <span class="cost-val">' + formatNumber(b.cost) + ' 銀元</span>' +
      '      </button>' +
      '      <div class="qm-sub-row">' +
      '        <button class="qm-sec-btn" id="qm-focus">🔍 聚焦特寫</button>' +
      '        <button class="qm-sec-btn" id="qm-codex">📖 詳細圖鑑</button>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    this.$modalSlot.querySelector("#qm-bg").addEventListener("click", (e) => {
      if (e.target.id === "qm-bg") this.closeModal();
    });
    this._bindHoldToUpgrade(this.$modalSlot.querySelector(".hold-buy-btn"), b.id);
    this.$modalSlot.querySelector("#qm-focus").addEventListener("click", () => {
      this.world.focusBuilding(b.id);
      this.closeModal();
      this._renderFloatingBanner();
    });
    this.$modalSlot.querySelector("#qm-codex").addEventListener("click", () => {
      this.codexFocusId = b.id;
      this.quickMenu = null;
      this.activeSheet = "codex";
      this._renderModal();
    });
  }

  // ============== SHEETS (BUILDINGS, CARD, UPGRADES, STORY, CODEX) ==============
  _renderModal() {
    this._stopHoldUpgrade();
    this.uiRoot.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === this.activeSheet);
    });
    if (!this.activeSheet || !this.snap) {
      this.$modalSlot.innerHTML = "";
      return;
    }

    let title = "";
    let bodyHtml = "";

    if (this.activeSheet === "building_card") {
      const b = (this.snap.buildings || []).find((x) => x.id === this.selectedBuildingId);
      if (!b) return this.closeModal();
      title = (CONCISE_BUILDING_COPY[b.id]?.icon || "🏯") + " " + (b.text?.name || b.id);
      bodyHtml = this._buildConciseCardHtml(b, true);
    } else if (this.activeSheet === "buildings") {
      title = "🏯 第一時代・糖廍建築（長按連升）";
      const list = (this.snap.buildings || []).filter((b) => ERA1_BUILDING_IDS.includes(b.id) && b.level > 0);
      bodyHtml = list.map((b) => this._buildConciseCardHtml(b, false)).join("");
    } else if (this.activeSheet === "upgrades") {
      title = "📜 製糖工藝改良";
      const ups = (this.snap.upgrades || []).filter((u) => !u.bought && u.era === 1).slice(0, 8);
      if (ups.length === 0) {
        bodyHtml = '<div class="codex-block">第一時代已解鎖的工藝改良皆已完成！持續升級建築可開啟更多里程碑。</div>';
      } else {
        const silver = this._getRes("silver").amount;
        bodyHtml = ups
          .map(
            (u) =>
              '<div class="b-card">' +
              '  <div class="b-card-top"><div class="b-name">' + (u.text?.name || u.id) + '</div><span class="b-lv">工藝</span></div>' +
              '  <p class="b-short">' + (u.text?.effectDesc || u.text?.shortDesc || "提升糖廍整體製糖效率。") + '</p>' +
              '  <div class="b-actions">' +
              '    <button class="hold-buy-btn upg-buy-btn" data-uid="' + u.id + '" ' + (silver < u.cost ? "disabled" : "") + '>' +
              '      <span>研發改良</span><span>' + formatNumber(u.cost) + ' 銀元</span>' +
              '    </button>' +
              '  </div>' +
              '</div>'
          )
          .join("");
      }
    } else if (this.activeSheet === "story") {
      title = "🎬 主線劇情漫畫・臺灣糖業三時代";
      const chaptersHtml = COMIC_CHAPTERS.filter((ch) => this._isChapterUnlocked(ch)).map((ch) => {
        const unlocked = this._isChapterUnlocked(ch);
        return (
          '<div class="story-card ' + (unlocked ? "" : "locked") + '">' +
          '  <div>' +
          '    <div class="b-name">' + ch.code + '〈' + ch.title + '〉</div>' +
          '    <div class="b-short">' + ch.subtitle + (unlocked ? "" : "（建造對應建築後自動解鎖）") + '</div>' +
          '  </div>' +
          '  <button class="codex-mini-btn play-comic-btn" data-cid="' + ch.id + '" ' + (unlocked ? "" : "disabled") + '>' +
          (unlocked ? "▶ 觀看漫畫" : "🔒 未解鎖") +
          '  </button>' +
          '</div>'
        );
      }).join("");
      const curEra = this.snap?.era || 1;
      const visibleArcs = STORY_ARC_OUTLINE.filter((_, idx) => idx < curEra);
      const arcHtml = visibleArcs.map(
        (a) =>
          '<div class="codex-block"><h4>' + a.title + '（' + a.years + '）</h4>' + a.summary + '</div>'
      ).join("");
      bodyHtml = chaptersHtml + arcHtml;
    } else if (this.activeSheet === "codex") {
      title = "📖 臺灣糖業史實圖鑑";
      const list = (this.snap.buildings || []).filter((b) => ERA1_BUILDING_IDS.includes(b.id));
      bodyHtml = list
        .map((b) => {
          const highlight = this.codexFocusId === b.id ? ' style="border:2px solid #C23B2B"' : "";
          return (
            '<div class="codex-block"' + highlight + '>' +
            '  <h4>' + (CONCISE_BUILDING_COPY[b.id]?.icon || "🏯") + ' ' + (b.text?.name || b.id) + '（Lv.' + b.level + '）</h4>' +
            '  <div><b>歷史考據：</b>' + (b.text?.historyFact || (b.text?.shortDesc || "")) + '</div>' +
            '  <div style="margin-top:4px"><b>經營建議：</b>' + (b.text?.strategyTip || "") + ' ' + (b.text?.buyTiming || "") + '</div>' +
            (b.text?.source ? '<div class="codex-src">參考來源：' + b.text?.source + '</div>' : "") +
            '</div>'
          );
        })
        .join("");
      this.codexFocusId = null;
    } else if (this.activeSheet === "photobook") {
      this.unreadPhoto = false;
      this._refreshBadges();
      const readyPhotos = PHOTOBOOK_ENTRIES.filter((p) => Boolean(p.photoImage));
      const unlockedReady = readyPhotos.filter((p) => this.unlockedPhotos.has(p.id));
      title = "📸 主角寫真集（已收藏 " + unlockedReady.length + " 張）";
      const filters = [
        { id: "all", label: "全部" },
        { id: "ashui", label: "林阿水" },
        { id: "chen", label: "陳師傅" },
        { id: "xiulan", label: "林秀蘭" },
      ];
      const filterHtml =
        '<div class="pb-filters">' +
        filters
          .map(
            (f) =>
              '<button class="pb-filter-btn' +
              (this.photoFilter === f.id ? " active" : "") +
              '" data-pf="' +
              f.id +
              '">' +
              f.label +
              "</button>"
          )
          .join("") +
        "</div>";

      const visible = unlockedReady.filter((p) => this.photoFilter === "all" || p.charId === this.photoFilter);
      const cardsHtml = visible.length
        ? '<div class="pb-grid">' +
          visible
            .map((p) => {
              const imgSrc = this.baseUrl + p.photoImage;
              return (
                '<div class="pb-card is-unlocked" data-pid="' + p.id + '">' +
                '  <div class="pb-thumb-wrap">' +
                '    <img class="pb-thumb" src="' + imgSrc + '" alt="' + p.title + '" loading="lazy" />' +
                '    <span class="pb-tag unlocked">✨ 已收藏</span>' +
                '  </div>' +
                '  <div class="pb-info">' +
                '    <div class="pb-char">' + p.charName + '</div>' +
                '    <div class="pb-title">〈' + p.title + '〉</div>' +
                '    <div class="pb-cond">' + p.caption + '</div>' +
                '  </div>' +
                '</div>'
              );
            })
            .join("") +
          "</div>"
        : '<div class="pb-empty">持續經營糖廍、壓榨甘蔗與研發工藝，即可解鎖更多女主角專屬寫真！</div>';
      bodyHtml =
        '<div class="pb-intro">已收藏 ' + unlockedReady.length + ' / ' + readyPhotos.length + ' 張專屬寫真・點擊卡片可全螢幕欣賞。</div>' +
        filterHtml +
        cardsHtml;
    }

    this.$modalSlot.innerHTML =
      '<div class="sheet-backdrop" id="sheet-bg">' +
      '  <div class="sheet">' +
      '    <div class="sheet-head">' +
      '      <div class="sheet-title">' + title + '</div>' +
      '      <button class="close-btn" id="sheet-close">✕</button>' +
      '    </div>' +
      '    <div class="sheet-body">' + bodyHtml + '</div>' +
      '  </div>' +
      '</div>';

    this.$modalSlot.querySelector("#sheet-bg").addEventListener("click", (e) => {
      if (e.target.id === "sheet-bg") this.closeModal();
    });
    this.$modalSlot.querySelector("#sheet-close").addEventListener("click", () => this.closeModal());

    // Bind hold-to-upgrade on building buttons
    this.$modalSlot.querySelectorAll(".hold-buy-btn[data-bid]").forEach((btn) => {
      this._bindHoldToUpgrade(btn, btn.dataset.bid);
    });

    // Bind photobook filters & unlocked card lightbox
    this.$modalSlot.querySelectorAll(".pb-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.photoFilter = btn.dataset.pf;
        this._renderModal();
      });
    });
    this.$modalSlot.querySelectorAll(".pb-card.is-unlocked").forEach((card) => {
      card.addEventListener("click", () => {
        const entry = PHOTOBOOK_ENTRIES.find((p) => p.id === card.dataset.pid);
        if (entry) this._openPhotoLightbox(entry);
      });
    });

        // Bind codex jump buttons
    this.$modalSlot.querySelectorAll(".open-codex-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.codexFocusId = btn.dataset.bid;
        this.activeSheet = "codex";
        this._renderModal();
      });
    });

    // Bind focus camera buttons
    this.$modalSlot.querySelectorAll(".focus-b-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.world.focusBuilding(btn.dataset.bid);
        this.closeModal();
        this._renderFloatingBanner();
      });
    });

    // Bind upgrades
    this.$modalSlot.querySelectorAll(".upg-buy-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const upgRes = this.engine.buyUpgrade(btn.dataset.uid); if (typeof upgRes === 'boolean' ? upgRes : Boolean(upgRes && upgRes.ok)) {
          const r = btn.getBoundingClientRect();
          this.spawnFlyingCoins(r.left + r.width / 2, r.top, 4);
          this.showToast("工藝改良研發完成！");
          this.update(this.engine.getSnapshot());
          this._renderModal();
        }
      });
    });

    // Bind comic replay buttons
    this.$modalSlot.querySelectorAll(".play-comic-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = COMIC_CHAPTERS.find((c) => c.id === btn.dataset.cid);
        if (ch) this.openComicChapter(ch);
      });
    });
  }

  _buildConciseCardHtml(b, showFocusBtn) {
    const copy = CONCISE_BUILDING_COPY[b.id] || { icon: "🏯", shortEffect: (b.text?.shortDesc || ""), whyWorth: "" };
    const silver = this._getRes("silver").amount;
    const tierTag = b.level >= 5 ? "✨ 繁榮外觀" : "Lv.5 外觀升級";
    return (
      '<div class="b-card">' +
      '  <div class="b-card-top">' +
      '    <div class="b-name-wrap">' +
      '      <div class="b-ico">' + copy.icon + '</div>' +
      '      <div>' +
      '        <div class="b-name">' + (b.text?.name || b.id) + '</div>' +
      '        <span class="b-lv lv-live">Lv.' + b.level + '</span> <span style="font-size:11px;color:#8A693E">' + tierTag + '</span>' +
      '      </div>' +
      '    </div>' +
      (showFocusBtn ? '<button class="codex-mini-btn focus-b-btn" data-bid="' + b.id + '">🔍 特寫</button>' : "") +
      '  </div>' +
      '  <p class="b-short">' + copy.shortEffect + ' ' + copy.whyWorth + '</p>' +
      '  <div class="b-actions">' +
      '    <button class="hold-buy-btn" data-bid="' + b.id + '" ' + (silver < b.cost ? "disabled" : "") + '>' +
      '      <span>升級 <span class="hold-hint">(長按加速)</span></span>' +
      '      <span class="cost-val">' + formatNumber(b.cost) + ' 銀元</span>' +
      '    </button>' +
      '    <button class="codex-mini-btn open-codex-btn" data-bid="' + b.id + '">📖 圖鑑</button>' +
      '  </div>' +
      '</div>'
    );
  }

  _isChapterUnlocked(ch) {
    if (ch.trigger?.type === "start") return true;
    if (ch.trigger?.type === "building" && this.snap) {
      const b = (this.snap.buildings || []).find((x) => x.id === ch.trigger.buildingId);
      return b && b.level >= ch.trigger.level;
    }
    return false;
  }

  // ============== COMIC STORY PLAYER ==============
  _renderComicOverlay() {
    if (!this.activeComic) return;
    const { chapter, panelIndex } = this.activeComic;
    const panel = chapter.panels[panelIndex];
    const isLast = panelIndex >= chapter.panels.length - 1;

    const dots = chapter.panels
      .map((_, i) => '<div class="comic-dot ' + (i === panelIndex ? "active" : "") + '"></div>')
      .join("");

    this.$modalSlot.innerHTML =
      '<div class="comic-overlay" id="comic-overlay">' +
      '  <div class="comic-top">' +
      '    <div class="comic-ch-tag">' + chapter.code + '〈' + chapter.title + '〉・' + (panelIndex + 1) + '/' + chapter.panels.length + '</div>' +
      '    <button class="comic-skip-btn" id="comic-skip">跳過 ✕</button>' +
      '  </div>' +
      '  <div class="comic-stage" id="comic-stage">' +
      '    <img class="comic-panel-img" src="' + this.baseUrl + panel.image + '" alt="' + chapter.title + '" />' +
      '    <div class="comic-narration">' + panel.narration + '</div>' +
      '    <div class="comic-bubble">' +
      '      <div class="comic-speaker ' + panel.speakerRole + '">' + panel.speaker + '</div>' +
      '      <div class="comic-dialogue">' + panel.dialogue + '</div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="comic-foot">' +
      '    <div class="comic-dots">' + dots + '</div>' +
      '    <div class="comic-nav-btns">' +
      (panelIndex > 0 ? '<button class="comic-btn secondary" id="comic-prev">上一格</button>' : "") +
      '      <button class="comic-btn" id="comic-next">' + (isLast ? "進入糖廍 ▶" : "下一格 ▶") + '</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    const goNext = () => {
      if (isLast) {
        this.closeModal();
      } else {
        this.activeComic.panelIndex++;
        this._renderComicOverlay();
      }
    };

    this.$modalSlot.querySelector("#comic-skip").addEventListener("click", () => this.closeModal());
    this.$modalSlot.querySelector("#comic-stage").addEventListener("click", goNext);
    this.$modalSlot.querySelector("#comic-next").addEventListener("click", goNext);
    const prevBtn = this.$modalSlot.querySelector("#comic-prev");
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        this.activeComic.panelIndex = Math.max(0, this.activeComic.panelIndex - 1);
        this._renderComicOverlay();
      });
    }
  }

  // ============== FLYING COINS & JUICE FX ==============
  spawnFlyingCoins(startX, startY, count = 3) {
    if (this.world.powerSave || this.activeComic) return;
    const targetRect = this.$silverPill.getBoundingClientRect();
    const endX = targetRect.left + 26;
    const endY = targetRect.top + targetRect.height * 0.5;

    for (let i = 0; i < count; i++) {
      const el = document.createElement("div");
      el.className = "fly-coin";
      el.textContent = "銀";
      this.fxRoot.appendChild(el);

      const cpX = (startX + endX) * 0.5 + (Math.random() - 0.5) * 120;
      const cpY = Math.min(startY, endY) - 40 - Math.random() * 60;
      const dur = 480 + i * 75;
      const t0 = performance.now();

      const anim = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        const ease = 1 - Math.pow(1 - p, 2.2);
        const inv = 1 - ease;
        const x = inv * inv * startX + 2 * inv * ease * cpX + ease * ease * endX;
        const y = inv * inv * startY + 2 * inv * ease * cpY + ease * ease * endY;
        const sc = 0.75 + Math.sin(p * Math.PI) * 0.45;
        el.style.transform = "translate(" + (x - 11).toFixed(1) + "px, " + (y - 11).toFixed(1) + "px) scale(" + sc.toFixed(2) + ")";
        el.style.opacity = p > 0.85 ? String((1 - p) / 0.15) : "1";
        if (p < 1) {
          requestAnimationFrame(anim);
        } else {
          el.remove();
          this._popSilverPill();
        }
      };
      requestAnimationFrame(anim);
    }
  }

  _popSilverPill() {
    this.$silverPill.classList.remove("pop");
    void this.$silverPill.offsetWidth;
    this.$silverPill.classList.add("pop");
    setTimeout(() => this.$silverPill.classList.remove("pop"), 160);
  }

  spawnFloatText(x, y, text) {
    if (this.activeComic) return;
    const el = document.createElement("div");
    el.className = "float-txt";
    el.textContent = text;
    el.style.left = x + "px";
    el.style.top = y + "px";
    this.fxRoot.appendChild(el);
    setTimeout(() => el.remove(), 920);
  }

  showToast(msg) {
    if (this.activeComic || !msg) return;
    if (this._toastQueue.includes(msg)) return;
    this._toastQueue.push(msg);
    this._drainToastQueue();
  }

  _drainToastQueue() {
    if (!this.$toastStack) return;
    while (this._toastActive < 2 && this._toastQueue.length > 0) {
      const msg = this._toastQueue.shift();
      this._toastActive++;
      const el = document.createElement("div");
      el.className = "toast-msg";
      el.textContent = msg;
      this.$toastStack.appendChild(el);
      setTimeout(() => {
        el.classList.add("toast-out");
        setTimeout(() => {
          el.remove();
          this._toastActive = Math.max(0, this._toastActive - 1);
          this._drainToastQueue();
        }, 220);
      }, 1900);
    }
  }

  showOfflineModal(report) {
    this._stopHoldUpgrade();
    if (!report || !report.silverEarned) return;
    this.showToast("離線收益：+" + formatNumber(report.silverEarned) + " 銀元");
  }

  _savePhotos() {
    try {
      localStorage.setItem(
        "sugar_railway_photos_v1",
        JSON.stringify({
          unlocked: Array.from(this.unlockedPhotos),
          meta: this.photoMeta,
        })
      );
    } catch {}
  }

  _checkPhotobookAchievements(snap) {
    if (!this.photoMeta) this.photoMeta = { manualPresses: 0, peakSilver: 0 };
    if (!this.unlockedPhotos) this.unlockedPhotos = new Set();
    const silver = this._getRes("silver").amount;
    if (silver > (this.photoMeta.peakSilver || 0)) {
      this.photoMeta.peakSilver = silver;
    }
    let newlyUnlocked = null;
    for (const p of PHOTOBOOK_ENTRIES) {
      if (!p.photoImage) continue;
      if (!this.unlockedPhotos.has(p.id) && p.check(snap, this.photoMeta)) {
        this.unlockedPhotos.add(p.id);
        newlyUnlocked = p;
      }
    }
    if (newlyUnlocked) {
      this.unreadPhoto = true;
      this._savePhotos();
      this._refreshBadges();
      this._showPhotoUnlockCelebration(newlyUnlocked);
    }
  }

  _showPhotoUnlockCelebration(entry) {
    if (this.activeComic) return;
    // Sparkling celebration banner at top
    const host = this.$toastStack || this.uiRoot;
    const old = host.querySelector(".pb-unlock-banner");
    if (old) old.remove();
    const banner = document.createElement("button");
    banner.className = "pb-unlock-banner";
    banner.innerHTML =
      '<span class="pb-ub-ico">📸✨</span>' +
      '<span class="pb-ub-txt"><b>寫真解鎖！</b>' + entry.charName + '〈' + entry.title + '〉・點我欣賞 →</span>';
    banner.addEventListener("click", () => {
      banner.remove();
      this.activeSheet = "photobook";
      this._renderModal();
    });
    host.prepend(banner);
    setTimeout(() => { if (banner.isConnected) banner.remove(); }, 4200);

    // Sparkle burst in fxLayer
    if (this.fxLayer && !this.fxLayer.classList.contains("fx-hidden")) {
      const cx = window.innerWidth * 0.5;
      const cy = window.innerHeight * 0.24;
      for (let i = 0; i < 10; i++) {
        const sp = document.createElement("div");
        sp.className = "pb-sparkle";
        sp.textContent = i % 2 === 0 ? "✦" : "♥";
        const ang = (Math.PI * 2 * i) / 10;
        const dist = 42 + Math.random() * 44;
        sp.style.left = cx + "px";
        sp.style.top = cy + "px";
        sp.style.setProperty("--dx", (Math.cos(ang) * dist).toFixed(1) + "px");
        sp.style.setProperty("--dy", (Math.sin(ang) * dist).toFixed(1) + "px");
        this.fxLayer.appendChild(sp);
        setTimeout(() => sp.remove(), 900);
      }
    }
  }

  _openPhotoLightbox(entry) {
    const old = this.uiRoot.querySelector(".pb-lightbox");
    if (old) old.remove();
    const box = document.createElement("div");
    box.className = "pb-lightbox";
    const imgSrc = this.baseUrl + (entry.photoImage || entry.refImage);
    const note = entry.photoImage
      ? ""
      : '<div class="pb-lb-note">✦ 專屬擦邊寫真已排入 B 模型批次生成，目前先以定稿立繪預覽 ✦</div>';
    box.innerHTML =
      '<div class="pb-lb-card">' +
      '  <button class="close-btn pb-lb-close">✕</button>' +
      '  <img class="pb-lb-img" src="' + imgSrc + '" alt="' + entry.title + '" />' +
      '  <div class="pb-lb-meta">' +
      '    <div class="pb-lb-title">' + entry.charName + '・〈' + entry.title + '〉</div>' +
      '    <div class="pb-lb-cap">' + entry.caption + '</div>' +
      note +
      '  </div>' +
      '</div>';
    box.addEventListener("click", (e) => {
      if (e.target === box || e.target.classList.contains("pb-lb-close")) box.remove();
    });
    this.uiRoot.appendChild(box);
  }

}
