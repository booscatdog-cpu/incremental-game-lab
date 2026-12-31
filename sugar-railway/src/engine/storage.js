/**
 * 存檔、版本遷移、Base64 備份碼匯出／匯入與離線收益計算模組
 */

import { safeNonNeg, safeNum } from "./math.js";
import { stepEconomy } from "./economy.js";

export const SAVE_STORAGE_KEY = "tw_sugar_railway_save_v1";
export const BACKUP_PREFIX = "TWSUGAR1:";

/**
 * 建立全新的初始遊戲狀態
 * @param {any} data
 * @param {number} [nowMs]
 */
export function createInitialState(data, nowMs = Date.now()) {
  const resources = {};
  for (const r of data.resources) resources[r.id] = 0;

  const buildings = {};
  for (const b of data.buildings) buildings[b.id] = 0;

  return {
    saveVersion: data.meta.saveVersion || 1,
    createdAt: nowMs,
    lastSavedAt: nowMs,
    era: 1,
    highestEra: 1,
    selectedTheme: data.eras[0].themeKey,
    timeOfDay: "dusk", // "morning" | "noon" | "dusk" | "night"
    timeOfDayElapsed: 0,
    buyMode: 1, // 1 | 10 | 100 | "max"
    resources,
    buildings,
    upgrades: [],
    achievements: [],
    allocation: {
      rawSugarToFunnel: 0.7,
      molassesToAlcohol: 0.85,
    },
    prestige: {
      equity: 0,
      totalEquity: 0,
      craftPoints: 0,
      totalCraftPoints: 0,
      upgrades: [],
    },
    unlockedTabs: ["production"],
    activeEvent: null,
    nextEventInSeconds: 180,
    stats: {
      playTimeSeconds: 0,
      manualPresses: 0,
      lifetimeSilver: 0,
      runSilver: 0,
      lifetimeSugarTons: 0,
      prestige1Count: 0,
      prestige2Count: 0,
      upgradesBought: 0,
      eventsResolved: 0,
    },
  };
}

/**
 * 驗證並清理狀態，補齊缺少欄位、清除 NaN / Infinity / 負數，並執行版本遷移
 * @param {any} raw
 * @param {any} data
 * @returns {{ ok: boolean, state?: any, error?: string }}
 */
export function migrateAndSanitizeSave(raw, data) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "存檔格式無效（不是物件）" };
  }

  const base = createInitialState(data, Date.now());
  let working = structuredClone(raw);

  // 版本遷移管線（未來升級 saveVersion 時在此擴充）
  const ver = typeof working.saveVersion === "number" ? working.saveVersion : 0;
  if (ver > base.saveVersion) {
    return { ok: false, error: `存檔版本（v${ver}）高於目前引擎支援版本（v${base.saveVersion}）` };
  }
  if (ver === 0) {
    // v0 -> v1 範例遷移：補齊 allocation 與 unlockedTabs
    working.saveVersion = 1;
    if (!working.allocation) working.allocation = { ...base.allocation };
  }

  const state = createInitialState(data, safeNum(working.createdAt, Date.now()));
  state.saveVersion = base.saveVersion;
  state.lastSavedAt = safeNum(working.lastSavedAt, Date.now());
  state.era = Math.max(1, Math.min(3, Math.floor(safeNum(working.era, 1))));
  state.highestEra = Math.max(state.era, Math.min(3, Math.floor(safeNum(working.highestEra, state.era))));
  state.selectedTheme = typeof working.selectedTheme === "string" ? working.selectedTheme : base.selectedTheme;
  state.timeOfDay = ["morning", "noon", "dusk", "night"].includes(working.timeOfDay) ? working.timeOfDay : base.timeOfDay;
  state.timeOfDayElapsed = Math.max(0, Math.min(100, safeNonNeg(working.timeOfDayElapsed)));
  state.buyMode = [1, 10, 100, "max"].includes(working.buyMode) ? working.buyMode : 1;

  // 資源清理
  if (working.resources && typeof working.resources === "object") {
    for (const r of data.resources) {
      state.resources[r.id] = safeNonNeg(working.resources[r.id]);
    }
  }

  // 建築等級清理（必須為非負整數）
  if (working.buildings && typeof working.buildings === "object") {
    for (const b of data.buildings) {
      state.buildings[b.id] = Math.floor(safeNonNeg(working.buildings[b.id]));
    }
  }

  // 升級與成就（過濾有效 ID 並去重）
  const validUpgIds = new Set(data.upgrades.map((u) => u.id));
  if (Array.isArray(working.upgrades)) {
    state.upgrades = [...new Set(working.upgrades.filter((id) => validUpgIds.has(id)))];
  }
  const validAchIds = new Set(data.achievements.map((a) => a.id));
  if (Array.isArray(working.achievements)) {
    state.achievements = [...new Set(working.achievements.filter((id) => validAchIds.has(id)))];
  }

  // 產能分配（clamp 0~1）
  if (working.allocation && typeof working.allocation === "object") {
    state.allocation.rawSugarToFunnel = Math.max(0, Math.min(1, safeNum(working.allocation.rawSugarToFunnel, 0.7)));
    state.allocation.molassesToAlcohol = Math.max(0, Math.min(1, safeNum(working.allocation.molassesToAlcohol, 0.85)));
  }

  // 轉生資料
  if (working.prestige && typeof working.prestige === "object") {
    state.prestige.equity = Math.floor(safeNonNeg(working.prestige.equity));
    state.prestige.totalEquity = Math.max(state.prestige.equity, Math.floor(safeNonNeg(working.prestige.totalEquity)));
    state.prestige.craftPoints = Math.floor(safeNonNeg(working.prestige.craftPoints));
    state.prestige.totalCraftPoints = Math.max(state.prestige.craftPoints, Math.floor(safeNonNeg(working.prestige.totalCraftPoints)));
    const validPIds = new Set(data.prestigeUpgrades.map((u) => u.id));
    if (Array.isArray(working.prestige.upgrades)) {
      state.prestige.upgrades = [...new Set(working.prestige.upgrades.filter((id) => validPIds.has(id)))];
    }
  }

  // 已解鎖分頁
  if (Array.isArray(working.unlockedTabs) && working.unlockedTabs.length > 0) {
    state.unlockedTabs = [...new Set(["production", ...working.unlockedTabs.filter((t) => typeof t === "string")])];
  }

  // 統計
  if (working.stats && typeof working.stats === "object") {
    for (const k of Object.keys(state.stats)) {
      state.stats[k] = safeNonNeg(working.stats[k]);
    }
  }
  state.stats.upgradesBought = Math.max(state.stats.upgradesBought, state.upgrades.length);

  // 進行中事件
  if (working.activeEvent && typeof working.activeEvent === "object" && typeof working.activeEvent.eventId === "string") {
    const rem = safeNonNeg(working.activeEvent.remainingSeconds);
    if (rem > 0) {
      state.activeEvent = {
        eventId: working.activeEvent.eventId,
        chosenOption: working.activeEvent.chosenOption || null,
        remainingSeconds: rem,
      };
    }
  }
  state.nextEventInSeconds = Math.max(5, safeNum(working.nextEventInSeconds, 180));

  return { ok: true, state };
}

/**
 * 簡易 FNV-1a 32-bit 校驗碼，用於偵測備份碼截斷或打字錯誤
 */
function fnv1aHex(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/**
 * 匯出 Base64 備份碼（附版本前綴與校驗碼）
 * @param {any} state
 * @returns {string}
 */
export function exportBackupCode(state) {
  const json = JSON.stringify(state);
  const b64 = utf8ToBase64(json);
  const sum = fnv1aHex(b64);
  return `${BACKUP_PREFIX}${sum}:${b64}`;
}

/**
 * 匯入並驗證 Base64 備份碼
 * @param {string} code
 * @param {any} data
 * @returns {{ ok: boolean, state?: any, error?: string }}
 */
export function importBackupCode(code, data) {
  if (typeof code !== "string") {
    return { ok: false, error: "備份碼必須為文字" };
  }
  const trimmed = code.trim();
  if (!trimmed.startsWith(BACKUP_PREFIX)) {
    return { ok: false, error: "備份碼格式不符（缺少 TWSUGAR1: 開頭）" };
  }
  const rest = trimmed.slice(BACKUP_PREFIX.length);
  const sep = rest.indexOf(":");
  if (sep !== 8) {
    return { ok: false, error: "備份碼校驗欄位格式錯誤" };
  }
  const sum = rest.slice(0, 8);
  const b64 = rest.slice(9);
  if (!b64) {
    return { ok: false, error: "備份碼內容為空" };
  }
  if (fnv1aHex(b64) !== sum) {
    return { ok: false, error: "備份碼校驗失敗，可能複製不完整或內容已損毀" };
  }
  try {
    const json = base64ToUtf8(b64);
    const parsed = JSON.parse(json);
    return migrateAndSanitizeSave(parsed, data);
  } catch (err) {
    return { ok: false, error: `備份碼解碼失敗：${err && err.message ? err.message : "未知錯誤"}` };
  }
}

/**
 * 建立儲存轉接器（瀏覽器用 localStorage，Node 環境降級為記憶體儲存）
 */
export function createStorageAdapter(customStorage) {
  if (customStorage) return customStorage;
  try {
    if (typeof globalThis !== "undefined" && globalThis.localStorage) {
      // 測試可用性（某些無痕或沙盒 iframe 會拋錯）
      const probe = "__tw_sugar_probe__";
      globalThis.localStorage.setItem(probe, "1");
      globalThis.localStorage.removeItem(probe);
      return {
        available: true,
        getItem: (k) => globalThis.localStorage.getItem(k),
        setItem: (k, v) => globalThis.localStorage.setItem(k, v),
        removeItem: (k) => globalThis.localStorage.removeItem(k),
      };
    }
  } catch {
    // 降級為記憶體模式
  }
  const mem = new Map();
  return {
    available: false,
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
}

/**
 * 計算離線收益（100% 無懲罰，上限 24 小時）
 * 以分段模擬確保上下游資源鏈精準推進
 * @param {any} state
 * @param {any} data
 * @param {number} elapsedSeconds
 */
export function applyOfflineProgress(state, data, elapsedSeconds) {
  const rawElapsed = safeNonNeg(elapsedSeconds);
  const cap = data.constants.offlineCapSeconds;
  const cappedSeconds = Math.min(rawElapsed, cap);
  const wasCapped = rawElapsed > cap;

  if (cappedSeconds < 1) {
    return {
      elapsedSeconds: rawElapsed,
      cappedSeconds: 0,
      wasCapped: false,
      startSilver: safeNonNeg(state.resources.silver),
      endSilver: safeNonNeg(state.resources.silver),
      silverGain: 0,
      sugarTonsGain: 0,
    };
  }

  const startSilver = safeNonNeg(state.resources.silver);
  const startTons = safeNonNeg(state.stats.lifetimeSugarTons);

  // 將離線時間切成最多 120 段模擬，維持準確度又極快
  const steps = Math.min(120, Math.max(1, Math.ceil(cappedSeconds / 10)));
  const dt = cappedSeconds / steps;

  for (let i = 0; i < steps; i++) {
    // 推進進行中的限時事件剩餘時間
    if (state.activeEvent && state.activeEvent.remainingSeconds > 0) {
      state.activeEvent.remainingSeconds = Math.max(0, state.activeEvent.remainingSeconds - dt);
      if (state.activeEvent.remainingSeconds === 0) {
        state.activeEvent = null;
      }
    }
    stepEconomy(state, data, dt);
    state.stats.playTimeSeconds = safeNonNeg(state.stats.playTimeSeconds) + dt;
  }

  const endSilver = safeNonNeg(state.resources.silver);
  const endTons = safeNonNeg(state.stats.lifetimeSugarTons);

  return {
    elapsedSeconds: rawElapsed,
    cappedSeconds,
    wasCapped,
    startSilver,
    endSilver,
    silverGain: Math.max(0, endSilver - startSilver),
    sugarTonsGain: Math.max(0, endTons - startTons),
  };
}
