/**
 * 大數字、時間與百分比格式化模組
 * 規則：萬（1e4）、億（1e8）、兆（1e12），達 1e16 起改用科學記號
 * 全程防禦 NaN、Infinity、負數與極端數值
 */

/**
 * 格式化大數字為繁體中文單位或科學記號
 * @param {number} value
 * @param {{ decimals?: number, signed?: boolean }} [options]
 * @returns {string}
 */
export function formatNumber(value, options = {}) {
  const { decimals = 2, signed = false } = options;
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "0";
  }
  if (!Number.isFinite(value)) {
    return value > 0 ? "∞" : "-∞";
  }
  const sign = value < 0 ? "-" : signed && value > 0 ? "+" : "";
  const abs = Math.abs(value);

  if (abs === 0) return "0";
  if (abs < 1000) {
    if (Number.isInteger(abs)) return sign + String(abs);
    if (abs < 10) return sign + trimTrailingZeros(abs.toFixed(Math.min(decimals, 2)));
    return sign + trimTrailingZeros(abs.toFixed(Math.min(decimals, 1)));
  }
  if (abs < 1e4) {
    return sign + Math.floor(abs).toLocaleString("en-US");
  }
  if (abs < 1e8) {
    return sign + trimTrailingZeros((abs / 1e4).toFixed(decimals)) + " 萬";
  }
  if (abs < 1e12) {
    return sign + trimTrailingZeros((abs / 1e8).toFixed(decimals)) + " 億";
  }
  if (abs < 1e16) {
    return sign + trimTrailingZeros((abs / 1e12).toFixed(decimals)) + " 兆";
  }
  // 1e16 以上改用科學記號
  return sign + abs.toExponential(decimals).replace("+", "");
}

/**
 * 格式化每秒速率
 * @param {number} rate
 * @returns {string}
 */
export function formatRate(rate) {
  if (typeof rate !== "number" || !Number.isFinite(rate) || Math.abs(rate) < 1e-9) {
    return "0/秒";
  }
  return formatNumber(rate, { decimals: 2, signed: rate < 0 }) + "/秒";
}

/**
 * 格式化秒數為可讀繁體中文時間
 * @param {number} seconds
 * @returns {string}
 */
export function formatDuration(seconds) {
  if (typeof seconds !== "number" || Number.isNaN(seconds) || seconds < 0) {
    return "0 秒";
  }
  if (!Number.isFinite(seconds)) {
    return "待產能啟動";
  }
  if (seconds < 1) {
    return "不到 1 秒";
  }
  const s = Math.ceil(seconds);
  if (s < 60) {
    return `${s} 秒`;
  }
  const mins = Math.floor(s / 60);
  const remS = s % 60;
  if (mins < 60) {
    return remS > 0 ? `${mins} 分 ${remS} 秒` : `${mins} 分`;
  }
  const hrs = Math.floor(mins / 60);
  const remM = mins % 60;
  if (hrs < 24) {
    return remM > 0 ? `${hrs} 小時 ${remM} 分` : `${hrs} 小時`;
  }
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  if (days > 999) {
    return "> 999 天";
  }
  return remH > 0 ? `${days} 天 ${remH} 小時` : `${days} 天`;
}

/**
 * 格式化百分比
 * @param {number} ratio 0~1
 * @returns {string}
 */
export function formatPercent(ratio) {
  if (typeof ratio !== "number" || !Number.isFinite(ratio)) return "0%";
  const pct = Math.max(0, Math.min(9999, ratio * 100));
  return `${Math.round(pct)}%`;
}

function trimTrailingZeros(str) {
  if (!str.includes(".")) return str;
  return str.replace(/\.?0+$/, "");
}
