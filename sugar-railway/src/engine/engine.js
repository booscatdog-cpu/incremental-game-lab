/**
 * 《蔗煙五分車：臺灣糖業紀事》純 JavaScript 核心引擎（ES Module）
 * 完全與 UI 和 Three.js 畫面分離，僅透過事件（on/off）與 3D 轉接器（bind3DAdapter）溝通。
 */

import { DEFAULT_GAME_DATA, mergeContent } from "./data.js";
import {
  checkCondition,
  computeModifiers,
  computeNextGoal,
  computePrestigePreview,
  previewBuildingPurchase,
  stepEconomy,
} from "./economy.js";
import { formatDuration, formatNumber, formatPercent, formatRate } from "./format.js";
import { calcMilestoneMultiplier, safeNonNeg, safeNum } from "./math.js";
import {
  SAVE_STORAGE_KEY,
  applyOfflineProgress,
  createInitialState,
  createStorageAdapter,
  exportBackupCode,
  importBackupCode,
  migrateAndSanitizeSave,
} from "./storage.js";

export class SugarGameEngine {
  /**
   * @param {{
   *   data?: typeof DEFAULT_GAME_DATA,
   *   content?: Record<string, any>,
   *   storage?: any,
   *   storageKey?: string,
   *   clock?: () => number,
   *   rng?: () => number,
   *   tickIntervalMs?: number,
   *   enableEvents?: boolean,
   * }} [options]
   */
  constructor(options = {}) {
    const baseData = options.data || DEFAULT_GAME_DATA;
    this.data = options.content ? mergeContent(baseData, options.content) : structuredClone(baseData);
    this.storage = createStorageAdapter(options.storage);
    this.storageKey = options.storageKey || SAVE_STORAGE_KEY;
    this.clock = typeof options.clock === "function" ? options.clock : () => Date.now();
    this.rng = typeof options.rng === "function" ? options.rng : () => Math.random();
    this.tickIntervalMs = Math.max(50, safeNum(options.tickIntervalMs, 100));
    this.enableEvents = options.enableEvents !== false;

    /** @type {Map<string, Set<Function>>} */
    this._listeners = new Map();
    /** @type {Set<any>} */
    this._adapters3D = new Set();

    this.state = createInitialState(this.data, this.clock());
    this._lastEconomy = stepEconomy(this.state, this.data, 0);
    this._timerId = null;
    this._lastTickMs = this.clock();
    this._autoSaveAccum = 0;
    this._autoBuyAccum = 0;
    this._running = false;
  }

  // ==================== 事件系統 ====================

  /**
   * 訂閱引擎事件
   * @param {string} event
   * @param {Function} handler
   * @returns {() => void} 取消訂閱函式
   */
  on(event, handler) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(handler);
    return () => this.off(event, handler);
  }

  off(event, handler) {
    const set = this._listeners.get(event);
    if (set) set.delete(handler);
  }

  emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set || set.size === 0) return;
    for (const fn of [...set]) {
      try {
        fn(payload);
      } catch (err) {
        // 避免外部 UI 回呼拋錯導致核心迴圈中斷
        if (event !== "error") {
          this.emit("error", { source: `listener:${event}`, error: err });
        }
      }
    }
  }

  // ==================== 3D 世界轉接介面 ====================

  /**
   * 綁定 Three.js 3D 世界轉接器
   * 支援介面：{ setEra(n), setBuildingLevel(id, lv), onBuildingTap?(cb) }
   * @param {{ setEra?: (n: number) => void, setBuildingLevel?: (id: string, lv: number) => void, onBuildingTap?: (cb: (id: string) => void) => void }} adapter
   */
  bind3DAdapter(adapter) {
    if (!adapter || typeof adapter !== "object") return () => {};
    this._adapters3D.add(adapter);
    this._sync3DAdapter(adapter);
    if (typeof adapter.onBuildingTap === "function") {
      adapter.onBuildingTap((id) => this.handleBuildingTap(id));
    }
    return () => {
      this._adapters3D.delete(adapter);
    };
  }

  /**
   * 當 3D 世界中的建築被點擊時呼叫（亦可由 UI 呼叫）
   * @param {string} buildingId
   */
  handleBuildingTap(buildingId) {
    const snap = this.getSnapshot();
    const building = snap.buildings.find((b) => b.id === buildingId) || null;
    const payload = { buildingId, building };
    this.emit("buildingTapped", payload);
    return payload;
  }

  _sync3DAdapter(adapter) {
    try {
      if (typeof adapter.setEra === "function") {
        adapter.setEra(this.state.era);
      }
      if (typeof adapter.setBuildingLevel === "function") {
        for (const b of this.data.buildings) {
          adapter.setBuildingLevel(b.id, safeNonNeg(this.state.buildings[b.id] || 0));
        }
      }
    } catch (err) {
      this.emit("error", { source: "3dAdapter", error: err });
    }
  }

  _notify3DEra(era) {
    for (const a of this._adapters3D) {
      try {
        if (typeof a.setEra === "function") a.setEra(era);
      } catch (err) {
        this.emit("error", { source: "3dAdapter:setEra", error: err });
      }
    }
  }

  _notify3DBuilding(id, lv) {
    for (const a of this._adapters3D) {
      try {
        if (typeof a.setBuildingLevel === "function") a.setBuildingLevel(id, lv);
      } catch (err) {
        this.emit("error", { source: "3dAdapter:setBuildingLevel", error: err });
      }
    }
  }

  // ==================== 生命週期與 FPS 脫鉤 Tick 迴圈 ====================

  /**
   * 啟動遊戲迴圈（與畫面 FPS 脫鉤，使用 wall-clock 計算真實時間差）
   */
  start() {
    if (this._running) return;
    this._running = true;
    this._lastTickMs = this.clock();
    this._timerId = setInterval(() => {
      this._onWallClockTick();
    }, this.tickIntervalMs);
  }

  stop() {
    this._running = false;
    if (this._timerId !== null) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  }

  _onWallClockTick() {
    const now = this.clock();
    const elapsedSec = Math.max(0, (now - this._lastTickMs) / 1000);
    this._lastTickMs = now;

    if (elapsedSec <= 0) return;

    // 若切到背景超過 10 秒，自動走離線收益結算（無懲罰，上限 24 小時）
    if (elapsedSec > 10) {
      const report = applyOfflineProgress(this.state, this.data, elapsedSec);
      this._lastEconomy = stepEconomy(this.state, this.data, 0);
      this._checkUnlocks();
      this._checkAchievements();
      this.save();
      this.emit("offlineReport", report);
      this.emit("tick", this.getSnapshot());
      return;
    }

    // 短時間內以最多 0.25s 小步長推進，確保資源鏈平滑不扣負
    let rem = elapsedSec;
    while (rem > 0) {
      const dt = Math.min(0.25, rem);
      this.step(dt, { emitTick: false });
      rem -= dt;
    }

    this._autoSaveAccum += elapsedSec;
    if (this._autoSaveAccum >= this.data.constants.autoSaveIntervalSeconds) {
      this._autoSaveAccum = 0;
      this.save();
    }

    this.emit("tick", this.getSnapshot());
  }

  /**
   * 決定性推進 dt 秒（供模擬腳本、單元測試或手動步進使用）
   * @param {number} dtSeconds
   * @param {{ emitTick?: boolean }} [opts]
   */
  step(dtSeconds, opts = {}) {
    const dt = Math.max(0, safeNum(dtSeconds, 0));
    if (dt <= 0) return this._lastEconomy;

    // 1. 推進隨機事件計時器
    this._stepEvents(dt);

    // 2. 推進經濟資源鏈
    this._lastEconomy = stepEconomy(this.state, this.data, dt);
    this.state.stats.playTimeSeconds = safeNonNeg(this.state.stats.playTimeSeconds) + dt;

    // 3. 自動化管事（若已買轉生自動購買升級）
    this._autoBuyAccum += dt;
    if (this._autoBuyAccum >= 1) {
      const cycles = Math.min(5, Math.floor(this._autoBuyAccum));
      this._autoBuyAccum -= cycles;
      for (let i = 0; i < cycles; i++) {
        this._runAutoBuyers();
      }
    }

    // 4. 檢查分頁解鎖與成就
    this._checkUnlocks();
    this._checkAchievements();

    if (opts.emitTick !== false) {
      this.emit("tick", this.getSnapshot());
    }
    return this._lastEconomy;
  }

  // ==================== 玩家操作 API ====================

  /**
   * 手動「壓榨甘蔗」（開局核心互動）
   */
  manualPressCane() {
    const mods = computeModifiers(this.state, this.data);
    const caneGain = this.data.constants.manualPressBaseCane * mods.manualMult * Math.max(1, Math.sqrt(mods.globalProdMult));
    const silverGain = this.data.constants.manualPressBaseSilver * mods.manualMult * mods.globalPriceMult * Math.max(1, Math.sqrt(mods.globalProdMult));

    this.state.resources.cane = safeNonNeg(this.state.resources.cane) + caneGain;
    this.state.resources.silver = safeNonNeg(this.state.resources.silver) + silverGain;
    this.state.stats.lifetimeSilver = safeNonNeg(this.state.stats.lifetimeSilver) + silverGain;
    this.state.stats.runSilver = safeNonNeg(this.state.stats.runSilver) + silverGain;
    this.state.stats.manualPresses = safeNonNeg(this.state.stats.manualPresses) + 1;

    this._checkUnlocks();
    this._checkAchievements();

    const result = { caneGain, silverGain };
    this.emit("tapFeedback", result);
    return result;
  }

  /**
   * 設定購買倍率模式（1 | 10 | 100 | "max"）
   */
  setBuyMode(mode) {
    if (![1, 10, 100, "max"].includes(mode)) return false;
    this.state.buyMode = mode;
    this.emit("buyModeChanged", { mode });
    return true;
  }

  /**
   * 購買建築（支援指定 mode 或沿用 state.buyMode）
   * @param {string} buildingId
   * @param {1 | 10 | 100 | "max"} [mode]
   */
  buyBuilding(buildingId, mode) {
    const b = this.data.buildings.find((x) => x.id === buildingId);
    if (!b) return { ok: false, error: "找不到該建築" };
    if (b.era > this.state.era || !checkCondition(b.unlockCondition, this.state)) {
      return { ok: false, error: "該建築尚未解鎖" };
    }

    const useMode = mode !== undefined ? mode : this.state.buyMode;
    const mods = computeModifiers(this.state, this.data);
    const owned = safeNonNeg(this.state.buildings[b.id] || 0);
    const preview = previewBuildingPurchase(b, owned, this.state.resources.silver, mods.costDiscount[b.id], useMode);

    if (!preview.affordable || preview.count <= 0) {
      return { ok: false, error: "銀元不足", needed: preview.cost };
    }

    this.state.resources.silver = Math.max(0, safeNonNeg(this.state.resources.silver) - preview.cost);
    const nextLevel = owned + preview.count;
    this.state.buildings[b.id] = nextLevel;

    this._notify3DBuilding(b.id, nextLevel);
    this._checkUnlocks();
    this._checkAchievements();

    const res = { ok: true, buildingId: b.id, bought: preview.count, level: nextLevel, cost: preview.cost };
    this.emit("buildingLevelChanged", res);
    return res;
  }

  /**
   * 購買一般銀元升級
   * @param {string} upgradeId
   */
  buyUpgrade(upgradeId) {
    const u = this.data.upgrades.find((x) => x.id === upgradeId);
    if (!u) return { ok: false, error: "找不到該升級" };
    if (this.state.upgrades.includes(u.id)) return { ok: false, error: "已購買此升級" };
    if (u.era > this.state.era || !checkCondition(u.prereq, this.state)) {
      return { ok: false, error: "尚未達成前置條件" };
    }
    if (safeNonNeg(this.state.resources.silver) < u.cost) {
      return { ok: false, error: "銀元不足", needed: u.cost };
    }

    this.state.resources.silver = Math.max(0, safeNonNeg(this.state.resources.silver) - u.cost);
    this.state.upgrades.push(u.id);
    this.state.stats.upgradesBought = safeNonNeg(this.state.stats.upgradesBought) + 1;

    this._checkUnlocks();
    this._checkAchievements();

    const res = { ok: true, upgradeId: u.id, cost: u.cost };
    this.emit("upgradePurchased", res);
    return res;
  }

  /**
   * 購買轉生商店升級（消耗糖業股權或近代工藝點數）
   * @param {string} prestigeUpgradeId
   */
  buyPrestigeUpgrade(prestigeUpgradeId) {
    const pu = this.data.prestigeUpgrades.find((x) => x.id === prestigeUpgradeId);
    if (!pu) return { ok: false, error: "找不到該轉生升級" };
    if (this.state.prestige.upgrades.includes(pu.id)) return { ok: false, error: "已購買此升級" };

    const curKey = pu.currency === "craftPoints" ? "craftPoints" : "equity";
    const avail = safeNonNeg(this.state.prestige[curKey]);
    if (avail < pu.cost) return { ok: false, error: "轉生貨幣不足", needed: pu.cost };

    this.state.prestige[curKey] = Math.max(0, avail - pu.cost);
    this.state.prestige.upgrades.push(pu.id);

    // 若買的是開局自動建築，立即補齊當前輪次的最低等級
    if (pu.effect && pu.effect.type === "auto_start_buildings") {
      for (const [bid, minLv] of Object.entries(pu.effect.buildings || {})) {
        if (safeNonNeg(this.state.buildings[bid] || 0) < minLv) {
          this.state.buildings[bid] = minLv;
          this._notify3DBuilding(bid, minLv);
        }
      }
    }

    this.save();
    const res = { ok: true, upgradeId: pu.id, currency: curKey, cost: pu.cost };
    this.emit("prestigeUpgradePurchased", res);
    return res;
  }

  /**
   * 調整產能分配比例（rawSugarToFunnel / molassesToAlcohol）
   */
  setAllocation(key, ratio) {
    if (!Object.prototype.hasOwnProperty.call(this.state.allocation, key)) {
      return { ok: false, error: "無效的產能分配項目" };
    }
    const clamped = Math.max(0, Math.min(1, safeNum(ratio, 0.5)));
    this.state.allocation[key] = clamped;
    this.emit("allocationChanged", { key, ratio: clamped });
    return { ok: true, key, ratio: clamped };
  }

  /**
   * 切換收藏的時代配色
   */
  setTheme(themeKey) {
    const eraObj = this.data.eras.find((e) => e.themeKey === themeKey);
    if (!eraObj || eraObj.id > this.state.highestEra) {
      return { ok: false, error: "該時代配色尚未解鎖" };
    }
    this.state.selectedTheme = themeKey;
    this.emit("themeChanged", { themeKey });
    return { ok: true, themeKey };
  }

  // ==================== 多層轉生（換時代） ====================

  previewPrestige(layer) {
    return computePrestigePreview(this.state, this.data, layer);
  }

  canPrestige(layer) {
    return this.previewPrestige(layer).canPrestige;
  }

  /**
   * 執行第 1 層（改組：改良糖廍）或第 2 層（會社化：新式糖廠）轉生
   * @param {1 | 2} layer
   */
  doPrestige(layer) {
    const prev = this.previewPrestige(layer);
    if (!prev.canPrestige) {
      return { ok: false, error: "尚未達成轉生條件", preview: prev };
    }

    const oldEra = this.state.era;
    if (layer === 1) {
      this.state.prestige.equity = safeNonNeg(this.state.prestige.equity) + prev.gain;
      this.state.prestige.totalEquity = Math.max(this.state.prestige.totalEquity, prev.currentTotal);
      this.state.stats.prestige1Count = safeNonNeg(this.state.stats.prestige1Count) + 1;
    } else {
      this.state.prestige.craftPoints = safeNonNeg(this.state.prestige.craftPoints) + prev.gain;
      this.state.prestige.totalCraftPoints = Math.max(this.state.prestige.totalCraftPoints, prev.currentTotal);
      this.state.stats.prestige2Count = safeNonNeg(this.state.stats.prestige2Count) + 1;
    }

    this.state.era = prev.nextEra;
    this.state.highestEra = Math.max(this.state.highestEra, this.state.era);
    const eraInfo = this.data.eras.find((e) => e.id === this.state.era);
    if (eraInfo) this.state.selectedTheme = eraInfo.themeKey;

    // 重置本輪資源、建築與一般升級（保留成就、歷史累計統計、轉生貨幣與轉生升級）
    for (const r of this.data.resources) {
      this.state.resources[r.id] = 0;
    }
    for (const b of this.data.buildings) {
      this.state.buildings[b.id] = 0;
    }
    this.state.upgrades = [];
    this.state.stats.runSilver = 0;
    this.state.activeEvent = null;

    // 轉生起手啟動資金與自動化班底（讓轉生後 30 秒內明顯比前輪更快）
    this.state.resources.silver = layer === 2 ? 250 : 60;
    this.state.buildings.cane_farmer = layer === 2 ? 5 : 2;
    if (layer >= 2) {
      this.state.buildings.stone_mill = 2;
      this.state.buildings.kongming_pots = 1;
    }

    // 套用已購轉生開局建築升級
    for (const puId of this.state.prestige.upgrades) {
      const pu = this.data.prestigeUpgrades.find((x) => x.id === puId);
      if (pu && pu.effect && pu.effect.type === "auto_start_buildings") {
        for (const [bid, minLv] of Object.entries(pu.effect.buildings || {})) {
          this.state.buildings[bid] = Math.max(this.state.buildings[bid] || 0, minLv);
        }
      }
    }

    // 通知 3D 世界切換時代並更新全部建築等級
    if (this.state.era !== oldEra) {
      this._notify3DEra(this.state.era);
      this.emit("eraChanged", { from: oldEra, to: this.state.era });
    }
    for (const b of this.data.buildings) {
      this._notify3DBuilding(b.id, this.state.buildings[b.id]);
    }

    this._checkUnlocks();
    this._checkAchievements();
    this._lastEconomy = stepEconomy(this.state, this.data, 0);
    this.save();

    const payload = { ok: true, layer, gain: prev.gain, era: this.state.era };
    this.emit("prestige", payload);
    return payload;
  }

  // ==================== 隨機事件 ====================

  _stepEvents(dt) {
    if (this.state.activeEvent) {
      if (this.state.activeEvent.chosenOption) {
        this.state.activeEvent.remainingSeconds = Math.max(0, this.state.activeEvent.remainingSeconds - dt);
        if (this.state.activeEvent.remainingSeconds <= 0) {
          const endedId = this.state.activeEvent.eventId;
          this.state.activeEvent = null;
          this.emit("eventEnded", { eventId: endedId });
        }
      }
      return;
    }

    if (!this.enableEvents) return;
    // 須先解鎖商行分頁（或進入第二時代）才會自動觸發隨機事件
    if (!this.state.unlockedTabs.includes("market")) return;

    this.state.nextEventInSeconds = safeNum(this.state.nextEventInSeconds, 180) - dt;
    if (this.state.nextEventInSeconds <= 0) {
      this.triggerEvent();
      const min = this.data.constants.eventMinIntervalSeconds;
      const max = this.data.constants.eventMaxIntervalSeconds;
      this.state.nextEventInSeconds = min + this.rng() * (max - min);
    }
  }

  /**
   * 觸發一則歷史隨機事件（可指定 eventId 供測試）
   * @param {string} [eventId]
   */
  triggerEvent(eventId) {
    const pool = this.data.events.filter((e) => e.minEra <= this.state.era);
    if (pool.length === 0) return null;
    const chosen = eventId
      ? pool.find((e) => e.id === eventId) || pool[0]
      : pool[Math.floor(this.rng() * pool.length)];

    this.state.activeEvent = {
      eventId: chosen.id,
      chosenOption: null,
      remainingSeconds: chosen.durationSeconds,
    };
    this.emit("eventTriggered", { event: chosen });
    return chosen;
  }

  /**
   * 玩家對當前歷史事件做出決策
   * @param {number} optionIndex
   */
  chooseEventOption(optionIndex) {
    if (!this.state.activeEvent) return { ok: false, error: "目前沒有進行中的事件" };
    if (this.state.activeEvent.chosenOption) return { ok: false, error: "此事件已做出決策" };

    const evt = this.data.events.find((e) => e.id === this.state.activeEvent.eventId);
    if (!evt || !evt.options[optionIndex]) return { ok: false, error: "無效的事件選項" };

    const opt = evt.options[optionIndex];
    this.state.activeEvent.chosenOption = opt;
    this.state.activeEvent.remainingSeconds = evt.durationSeconds;
    this.state.stats.eventsResolved = safeNonNeg(this.state.stats.eventsResolved) + 1;

    // 若選項包含立即銀元補助
    let instantSilver = 0;
    if (opt.effect && opt.effect.instantSecondsOfIncome > 0) {
      const rate = safeNonNeg(this._lastEconomy.producedRate.silver || 0);
      instantSilver = Math.max(50, rate * opt.effect.instantSecondsOfIncome);
      this.state.resources.silver = safeNonNeg(this.state.resources.silver) + instantSilver;
      this.state.stats.lifetimeSilver = safeNonNeg(this.state.stats.lifetimeSilver) + instantSilver;
      this.state.stats.runSilver = safeNonNeg(this.state.stats.runSilver) + instantSilver;
    }

    this._checkAchievements();
    const res = { ok: true, eventId: evt.id, optionIndex, option: opt, instantSilver };
    this.emit("eventResolved", res);
    return res;
  }

  // ==================== 自動化、逐步解鎖與成就 ====================

  _runAutoBuyers() {
    const bought = new Set(this.state.prestige.upgrades || []);
    const autoEras = [];
    for (const pu of this.data.prestigeUpgrades) {
      if (bought.has(pu.id) && pu.effect && pu.effect.type === "auto_buy_era") {
        autoEras.push(pu.effect.era);
      }
    }
    if (autoEras.length === 0) return;

    const mods = computeModifiers(this.state, this.data);
    const budget = safeNonNeg(this.state.resources.silver) * 0.25;
    if (budget <= 0) return;

    // 挑出符合自動化時代且最便宜的一座建築
    let best = null;
    for (const b of this.data.buildings) {
      if (!autoEras.includes(b.era)) continue;
      if (b.era > this.state.era || !checkCondition(b.unlockCondition, this.state)) continue;
      const owned = safeNonNeg(this.state.buildings[b.id] || 0);
      const preview = previewBuildingPurchase(b, owned, budget, mods.costDiscount[b.id], 1);
      if (preview.affordable && (!best || preview.cost < best.cost)) {
        best = { id: b.id, cost: preview.cost };
      }
    }
    if (best) {
      this.buyBuilding(best.id, 1);
    }
  }

  _checkUnlocks() {
    const tabs = new Set(this.state.unlockedTabs);
    const beforeSize = tabs.size;
    const life = safeNonNeg(this.state.stats.lifetimeSilver);

    tabs.add("production");
    if (life >= 25 || this.state.stats.manualPresses >= 10 || this.state.era >= 2) tabs.add("upgrades");
    if (safeNonNeg(this.state.buildings.sugar_funnel || 0) >= 1 || life >= 1200 || this.state.era >= 2) tabs.add("achievements");
    if (life >= 4000 || this.state.stats.playTimeSeconds >= 900 || this.state.era >= 2) tabs.add("market");
    if (life >= 20000 || this.state.era >= 2) tabs.add("prestige");
    if (this.state.era >= 2) tabs.add("allocation");
    if (this.state.era >= 3) tabs.add("railway");

    if (tabs.size !== beforeSize) {
      this.state.unlockedTabs = [...tabs];
      this.emit("unlockChanged", { unlockedTabs: this.state.unlockedTabs });
    }
  }

  _checkAchievements() {
    const owned = new Set(this.state.achievements);
    const newlyUnlocked = [];

    for (const a of this.data.achievements) {
      if (owned.has(a.id)) continue;
      const c = a.check;
      let ok = false;
      if (c.stat) {
        ok = safeNonNeg(this.state.stats[c.stat]) >= c.gte;
      } else if (c.building) {
        ok = safeNonNeg(this.state.buildings[c.building] || 0) >= c.gte;
      }
      if (ok) {
        this.state.achievements.push(a.id);
        owned.add(a.id);
        newlyUnlocked.push(a);
      }
    }

    for (const a of newlyUnlocked) {
      this.emit("achievementUnlocked", { achievement: a });
    }
  }

  setTimeOfDay(period, elapsed = 0) {
    if (["morning", "noon", "dusk", "night"].includes(period)) {
      this.state.timeOfDay = period;
    }
    if (typeof elapsed === "number" && Number.isFinite(elapsed)) {
      this.state.timeOfDayElapsed = Math.max(0, Math.min(100, elapsed));
    }
  }

  // ==================== 存檔、讀檔與備份碼 ====================

  save() {
    this.state.lastSavedAt = this.clock();
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(this.state));
      this.emit("saved", { savedAt: this.state.lastSavedAt, persistent: this.storage.available });
      return { ok: true, persistent: this.storage.available };
    } catch (err) {
      this.emit("error", { source: "save", error: err });
      return { ok: false, error: err && err.message ? err.message : "存檔失敗" };
    }
  }

  /**
   * 從儲存空間讀檔，並自動結算離線收益
   */
  load() {
    try {
      const rawStr = this.storage.getItem(this.storageKey);
      if (!rawStr) return { ok: false, reason: "no_save" };
      const parsed = JSON.parse(rawStr);
      const migrated = migrateAndSanitizeSave(parsed, this.data);
      if (!migrated.ok) {
        return { ok: false, error: migrated.error };
      }

      const now = this.clock();
      const elapsedSec = Math.max(0, (now - migrated.state.lastSavedAt) / 1000);
      this.state = migrated.state;

      let offlineReport = null;
      if (elapsedSec >= 5) {
        offlineReport = applyOfflineProgress(this.state, this.data, elapsedSec);
      }
      this.state.lastSavedAt = now;
      this._lastTickMs = now;
      this._lastEconomy = stepEconomy(this.state, this.data, 0);
      this._checkUnlocks();
      this._checkAchievements();

      for (const a of this._adapters3D) this._sync3DAdapter(a);

      this.emit("loaded", { state: this.state, offlineReport });
      if (offlineReport && offlineReport.silverGain > 0) {
        this.emit("offlineReport", offlineReport);
      }
      return { ok: true, offlineReport };
    } catch (err) {
      return { ok: false, error: `讀檔失敗：${err && err.message ? err.message : "存檔資料損毀"}` };
    }
  }

  resetSave() {
    this.storage.removeItem(this.storageKey);
    this.state = createInitialState(this.data, this.clock());
    this._lastTickMs = this.clock();
    this._lastEconomy = stepEconomy(this.state, this.data, 0);
    for (const a of this._adapters3D) this._sync3DAdapter(a);
    this.emit("loaded", { state: this.state, offlineReport: null, isReset: true });
    return { ok: true };
  }

  exportBackup() {
    this.state.lastSavedAt = this.clock();
    return exportBackupCode(this.state);
  }

  /**
   * 匯入備份碼（失敗時絕不影響目前進度）
   * @param {string} code
   */
  importBackup(code) {
    const res = importBackupCode(code, this.data);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    this.state = res.state;
    this.state.lastSavedAt = this.clock();
    this._lastTickMs = this.clock();
    this._lastEconomy = stepEconomy(this.state, this.data, 0);
    this._checkUnlocks();
    this._checkAchievements();
    for (const a of this._adapters3D) this._sync3DAdapter(a);
    this.save();
    this.emit("loaded", { state: this.state, offlineReport: null, fromBackup: true });
    return { ok: true };
  }

  // ==================== 給 UI 的完整快照 API ====================

  getSnapshot() {
    const mods = computeModifiers(this.state, this.data);
    const econ = this._lastEconomy || stepEconomy(this.state, this.data, 0);
    const silverRate = safeNonNeg(econ.producedRate.silver || 0);
    const manualPressSilver = safeNonNeg(this.data.constants.manualPressBaseSilver * mods.manualMult * mods.globalPriceMult * Math.max(1, Math.sqrt(mods.globalProdMult)));
    const curEraObj = this.data.eras.find((e) => e.id === this.state.era) || this.data.eras[0];

    const resources = this.data.resources.map((r) => ({
      id: r.id,
      unit: r.unit,
      era: r.era,
      amount: safeNonNeg(this.state.resources[r.id] || 0),
      amountText: formatNumber(safeNonNeg(this.state.resources[r.id] || 0)),
      producedRate: safeNonNeg(econ.producedRate[r.id] || 0),
      consumedRate: safeNonNeg(econ.consumedRate[r.id] || 0),
      netRate: safeNum(econ.netRate[r.id] || 0),
      netRateText: formatRate(safeNum(econ.netRate[r.id] || 0)),
      text: r.text,
    }));

    const buildings = this.data.buildings.map((b) => {
      const lv = safeNonNeg(this.state.buildings[b.id] || 0);
      const unlocked = b.era <= this.state.era && checkCondition(b.unlockCondition, this.state);
      const preview = previewBuildingPurchase(b, lv, this.state.resources.silver, mods.costDiscount[b.id], this.state.buyMode);
      const ms = calcMilestoneMultiplier(lv, b.milestones);
      const m = econ.buildingMetrics[b.id] || { utilization: 1, actualOutput: {}, actualInput: {} };
      const outValues = Object.values(m.actualOutput || {});
      const prodPerSec = outValues.reduce((sum, v) => sum + safeNonNeg(v), 0);
      return {
        id: b.id,
        era: b.era,
        role: b.role,
        level: lv,
        unlocked,
        visible: b.era <= this.state.era,
        buyCount: preview.count,
        cost: preview.cost,
        costText: formatNumber(preview.cost),
        affordable: unlocked && preview.affordable,
        milestoneMult: ms.mult,
        nextMilestone: ms.nextMilestone,
        utilization: m.utilization,
        utilizationText: formatPercent(m.utilization),
        prodPerSec,
        actualOutput: m.actualOutput,
        actualInput: m.actualInput,
        text: b.text,
      };
    });

    const boughtUpg = new Set(this.state.upgrades);
    const upgrades = this.data.upgrades
      .filter((u) => u.era <= this.state.era && checkCondition(u.prereq, this.state))
      .map((u) => ({
        id: u.id,
        era: u.era,
        cost: u.cost,
        costText: formatNumber(u.cost),
        bought: boughtUpg.has(u.id),
        affordable: !boughtUpg.has(u.id) && safeNonNeg(this.state.resources.silver) >= u.cost,
        effect: u.effect,
        text: u.text,
      }));

    const boughtPUpg = new Set(this.state.prestige.upgrades);
    const prestigeUpgrades = this.data.prestigeUpgrades.map((pu) => {
      const avail = safeNonNeg(this.state.prestige[pu.currency]);
      return {
        id: pu.id,
        layer: pu.layer,
        currency: pu.currency,
        cost: pu.cost,
        bought: boughtPUpg.has(pu.id),
        affordable: !boughtPUpg.has(pu.id) && avail >= pu.cost,
        text: pu.text,
      };
    });

    let activeEventSnap = null;
    if (this.state.activeEvent) {
      const evtDef = this.data.events.find((e) => e.id === this.state.activeEvent.eventId);
      if (evtDef) {
        activeEventSnap = {
          id: evtDef.id,
          year: evtDef.year,
          text: evtDef.text,
          options: evtDef.options,
          chosenOption: this.state.activeEvent.chosenOption,
          remainingSeconds: this.state.activeEvent.remainingSeconds,
          remainingText: formatDuration(this.state.activeEvent.remainingSeconds),
        };
      }
    }

    const ownedAch = new Set(this.state.achievements);
    const achievements = this.data.achievements.map((a) => ({
      id: a.id,
      era: a.era,
      unlocked: ownedAch.has(a.id),
      text: a.text,
    }));

    const nextGoal = computeNextGoal(this.state, this.data, silverRate, mods);

    return {
      era: this.state.era,
      highestEra: this.state.highestEra,
      eraInfo: curEraObj,
      selectedTheme: this.state.selectedTheme,
      timeOfDay: this.state.timeOfDay || "dusk",
      timeOfDayElapsed: this.state.timeOfDayElapsed || 0,
      buyMode: this.state.buyMode,
      unlockedTabs: [...this.state.unlockedTabs],
      storagePersistent: this.storage.available,
      silver: safeNonNeg(this.state.resources.silver),
      silverText: formatNumber(safeNonNeg(this.state.resources.silver)),
      silverRate,
      manualPressSilver,
      silverRateText: formatRate(silverRate),
      resources,
      buildings,
      upgrades,
      prestige: {
        equity: this.state.prestige.equity,
        totalEquity: this.state.prestige.totalEquity,
        craftPoints: this.state.prestige.craftPoints,
        totalCraftPoints: this.state.prestige.totalCraftPoints,
        layer1: this.previewPrestige(1),
        layer2: this.previewPrestige(2),
        upgrades: prestigeUpgrades,
      },
      allocation: { ...this.state.allocation },
      bottlenecks: econ.bottlenecks,
      nextGoal,
      activeEvent: activeEventSnap,
      achievements,
      achievementBonusText: `+${Math.round(this.state.achievements.length * this.data.constants.achievementBonusPerItem * 100)}%`,
      historicalScales: this.data.historicalScales.map((s) => ({
        ...s,
        progress: Math.min(1, safeNonNeg(this.state.stats.lifetimeSugarTons) / s.tons),
        reached: safeNonNeg(this.state.stats.lifetimeSugarTons) >= s.tons,
      })),
      stats: { ...this.state.stats },
    };
  }
}
