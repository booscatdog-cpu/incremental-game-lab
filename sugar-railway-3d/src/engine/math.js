/**
 * 增量遊戲核心數學公式模組
 * 依據《創作過程研究》（Pecorella 數學三部曲）與 GDD 第七節：
 * - 單次成本：Cost(k) = b * r^k * discount
 * - 批次購買：b * r^k * (r^n - 1) / (r - 1) * discount
 * - 第 1 層轉生（糖業股權）：floor(10 * sqrt(c_L / 50,000))
 * - 第 2 層轉生（近代工藝點數）：floor(5 * cbrt(c_L / 5,000,000))
 */

/**
 * 確保數值安全（非負有限數）
 * @param {number} n
 * @param {number} [fallback=0]
 * @returns {number}
 */
export function safeNum(n, fallback = 0) {
  if (typeof n !== "number" || !Number.isFinite(n) || Number.isNaN(n)) {
    return fallback;
  }
  return n;
}

/**
 * 確保非負安全數
 * @param {number} n
 * @returns {number}
 */
export function safeNonNeg(n) {
  const v = safeNum(n, 0);
  return v < 0 ? 0 : v;
}

/**
 * 計算下一個（第 owned 個）的成本
 * @param {number} baseCost 基礎成本 b
 * @param {number} rate 成本倍率 r
 * @param {number} owned 已擁有數量 k
 * @param {number} [discountMult=1] 成本折扣係數（例如 0.85 代表減免 15%）
 * @returns {number}
 */
export function calcSingleCost(baseCost, rate, owned, discountMult = 1) {
  const b = safeNonNeg(baseCost);
  const r = Math.max(1, safeNum(rate, 1.1));
  const k = Math.max(0, Math.floor(safeNonNeg(owned)));
  const d = Math.max(0.01, safeNum(discountMult, 1));
  const cost = b * Math.pow(r, k) * d;
  return Number.isFinite(cost) ? cost : Number.MAX_VALUE;
}

/**
 * 計算批次購買 count 個的總成本
 * 公式：b * r^k * (r^n - 1) / (r - 1) * d
 * @param {number} baseCost
 * @param {number} rate
 * @param {number} owned
 * @param {number} count
 * @param {number} [discountMult=1]
 * @returns {number}
 */
export function calcBulkCost(baseCost, rate, owned, count, discountMult = 1) {
  const n = Math.floor(safeNonNeg(count));
  if (n <= 0) return 0;
  if (n === 1) return calcSingleCost(baseCost, rate, owned, discountMult);

  const b = safeNonNeg(baseCost);
  const r = Math.max(1, safeNum(rate, 1.1));
  const k = Math.max(0, Math.floor(safeNonNeg(owned)));
  const d = Math.max(0.01, safeNum(discountMult, 1));

  if (Math.abs(r - 1) < 1e-9) {
    const linear = b * n * d;
    return Number.isFinite(linear) ? linear : Number.MAX_VALUE;
  }

  const first = b * Math.pow(r, k) * d;
  if (!Number.isFinite(first)) return Number.MAX_VALUE;

  const powN = Math.pow(r, n);
  if (!Number.isFinite(powN)) return Number.MAX_VALUE;

  const total = first * ((powN - 1) / (r - 1));
  return Number.isFinite(total) ? total : Number.MAX_VALUE;
}

/**
 * 計算在給定預算內最多可購買幾個
 * @param {number} baseCost
 * @param {number} rate
 * @param {number} owned
 * @param {number} budget
 * @param {number} [discountMult=1]
 * @param {number} [maxCap=10000] 安全上限避免無窮迴圈
 * @returns {{ count: number, cost: number }}
 */
export function calcMaxAffordable(baseCost, rate, owned, budget, discountMult = 1, maxCap = 10000) {
  const bud = safeNonNeg(budget);
  const firstCost = calcSingleCost(baseCost, rate, owned, discountMult);
  if (bud <= 0 || firstCost <= 0 || bud < firstCost) {
    return { count: 0, cost: 0 };
  }

  const r = Math.max(1, safeNum(rate, 1.1));
  let est;
  if (Math.abs(r - 1) < 1e-9) {
    est = Math.floor(bud / firstCost);
  } else {
    const inner = 1 + (bud * (r - 1)) / firstCost;
    if (!Number.isFinite(inner) || inner <= 1) {
      est = 0;
    } else {
      est = Math.floor(Math.log(inner) / Math.log(r));
    }
  }

  est = Math.max(0, Math.min(maxCap, est));

  // 校正浮點數邊界誤差（最多加減幾步）
  while (est > 0 && calcBulkCost(baseCost, r, owned, est, discountMult) > bud * (1 + 1e-12)) {
    est--;
  }
  while (est < maxCap && calcBulkCost(baseCost, r, owned, est + 1, discountMult) <= bud) {
    est++;
  }

  const finalCost = est > 0 ? calcBulkCost(baseCost, r, owned, est, discountMult) : 0;
  return { count: est, cost: Math.min(finalCost, bud) };
}

/**
 * 計算建築因錯開里程碑獲得的總倍率
 * @param {number} level
 * @param {Array<{ level: number, mult: number }>} milestones
 * @returns {{ mult: number, nextMilestone: { level: number, mult: number } | null }}
 */
export function calcMilestoneMultiplier(level, milestones = []) {
  const lv = Math.max(0, Math.floor(safeNonNeg(level)));
  let mult = 1;
  let nextMilestone = null;
  for (const m of milestones) {
    if (lv >= m.level) {
      mult *= m.mult;
    } else if (!nextMilestone) {
      nextMilestone = m;
    }
  }
  return { mult, nextMilestone };
}

/**
 * 第 1 層轉生公式（改組：改良糖廍 → 糖業股權）
 * 參考 AdVenture Capitalist 平方根原理：每加倍股權約需 4 倍累計收益
 * p1 = floor(10 * sqrt(c_L / 50,000))
 * @param {number} lifetimeSilver 累計銀元
 * @returns {number} 總應得糖業股權
 */
export function calcLayer1TotalEquity(lifetimeSilver) {
  const c = safeNonNeg(lifetimeSilver);
  if (c < 50000) return 0;
  return Math.floor(10 * Math.sqrt(c / 50000));
}

/**
 * 第 2 層轉生公式（會社化：新式糖廠 → 近代工藝點數）
 * 參考 Cookie Clicker 立方根原理：
 * p2 = floor(5 * cbrt(c_L / 5,000,000))
 * @param {number} lifetimeSilver 累計銀元
 * @returns {number} 總應得近代工藝點數
 */
export function calcLayer2TotalCraftPoints(lifetimeSilver) {
  const c = safeNonNeg(lifetimeSilver);
  if (c < 5000000) return 0;
  return Math.floor(5 * Math.cbrt(c / 5000000));
}
