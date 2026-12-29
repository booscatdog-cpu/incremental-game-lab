/**
 * 《蔗煙五分車：臺灣糖業紀事》核心引擎統一入口（ES Module）
 */

export { SugarGameEngine } from "./engine.js";
export { DEFAULT_GAME_DATA, mergeContent } from "./data.js";
export {
  formatNumber,
  formatRate,
  formatDuration,
  formatPercent,
} from "./format.js";
export {
  calcSingleCost,
  calcBulkCost,
  calcMaxAffordable,
  calcMilestoneMultiplier,
  calcLayer1TotalEquity,
  calcLayer2TotalCraftPoints,
} from "./math.js";
export {
  computeModifiers,
  stepEconomy,
  detectBottlenecks,
  computeNextGoal,
  previewBuildingPurchase,
  computePrestigePreview,
} from "./economy.js";
export {
  SAVE_STORAGE_KEY,
  BACKUP_PREFIX,
  createInitialState,
  migrateAndSanitizeSave,
  exportBackupCode,
  importBackupCode,
  applyOfflineProgress,
} from "./storage.js";

import { SugarGameEngine } from "./engine.js";

/**
 * 工廠函式：建立遊戲引擎實例
 * @param {ConstructorParameters<typeof SugarGameEngine>[0]} [options]
 */
export function createSugarGameEngine(options) {
  return new SugarGameEngine(options);
}
