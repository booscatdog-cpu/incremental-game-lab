/**
 * 經濟系統、資源鏈、產能分配、瓶頸偵測與「下一個目標」計算模組
 * 純函式為主，方便單元測試與 Node 模擬腳本重複呼叫
 */

import {
  calcBulkCost,
  calcLayer1TotalEquity,
  calcLayer2TotalCraftPoints,
  calcMilestoneMultiplier,
  calcSingleCost,
  safeNonNeg,
  safeNum,
} from "./math.js";
import { formatDuration, formatNumber } from "./format.js";

/**
 * 計算當前所有倍率（建築、商品售價、成本折扣、全廠產能、手動點擊）
 * @param {any} state
 * @param {any} data
 */
export function computeModifiers(state, data) {
  const buildingMult = {};
  const costDiscount = {};
  const priceMult = {};
  for (const b of data.buildings) {
    buildingMult[b.id] = 1;
    costDiscount[b.id] = 1;
  }
  for (const r of data.resources) {
    priceMult[r.id] = 1;
  }

  let globalProdMult = 1;
  let globalPriceMult = 1;
  let manualMult = 1;

  // 1. 成就永久加成（每項 +3%）
  const achCount = state.achievements ? state.achievements.length : 0;
  globalProdMult *= 1 + achCount * data.constants.achievementBonusPerItem;

  // 2. 轉生貨幣被動加成（使用累計曾獲得的總股權與工藝點數，確保花費轉生貨幣買升級不會反而變弱）
  const totalEquity = safeNonNeg(state.prestige.totalEquity);
  const totalCraft = safeNonNeg(state.prestige.totalCraftPoints);
  globalProdMult *= 1 + totalEquity * data.constants.equityPassiveBonus;
  globalProdMult *= 1 + totalCraft * data.constants.craftPointPassiveBonus;

  // 3. 時代基礎躍遷加成（確保換時代手感明顯提升）
  // 時代躍遷加速由轉生貨幣與轉生商店透明提供
  if (state.era >= 3) globalProdMult *= 1.15;

  // 4. 銀元升級效果
  const boughtUpgrades = new Set(state.upgrades || []);
  for (const u of data.upgrades) {
    if (!boughtUpgrades.has(u.id)) continue;
    const eff = u.effect;
    if (!eff) continue;
    if (eff.type === "manual_mult") manualMult *= eff.mult;
    else if (eff.type === "global_mult") globalProdMult *= eff.mult;
    else if (eff.type === "building_mult" && eff.target) {
      buildingMult[eff.target] = (buildingMult[eff.target] || 1) * eff.mult;
    } else if (eff.type === "price_mult" && eff.resource) {
      priceMult[eff.resource] = (priceMult[eff.resource] || 1) * eff.mult;
    } else if (eff.type === "cost_discount" && Array.isArray(eff.targets)) {
      for (const tid of eff.targets) {
        costDiscount[tid] = (costDiscount[tid] || 1) * eff.mult;
      }
    }
  }

  // 5. 轉生商店升級效果
  const boughtPrestige = new Set(state.prestige.upgrades || []);
  for (const pu of data.prestigeUpgrades) {
    if (!boughtPrestige.has(pu.id)) continue;
    const eff = pu.effect;
    if (eff && eff.type === "global_mult") {
      globalProdMult *= eff.mult;
    }
  }

  // 6. 建築里程碑倍率與協同加速（如發動機組、五分車）
  for (const b of data.buildings) {
    const lv = safeNonNeg(state.buildings[b.id] || 0);
    const { mult } = calcMilestoneMultiplier(lv, b.milestones);
    buildingMult[b.id] *= mult;

    if (lv > 0 && b.boostPerLevel && Array.isArray(b.boostTargets)) {
      // 發動機組與五分車的協同加速：1 + lv * boostPerLevel * milestoneMult
      const boostFactor = 1 + lv * b.boostPerLevel * mult;
      for (const targetId of b.boostTargets) {
        buildingMult[targetId] = (buildingMult[targetId] || 1) * boostFactor;
      }
    }
  }

  // 7. 進行中的隨機事件效果
  if (state.activeEvent && state.activeEvent.chosenOption && state.activeEvent.remainingSeconds > 0) {
    const eff = state.activeEvent.chosenOption.effect || {};
    if (typeof eff.prodMult === "number") globalProdMult *= eff.prodMult;
    if (typeof eff.priceMult === "number") globalPriceMult *= eff.priceMult;
  }

  return {
    buildingMult,
    costDiscount,
    priceMult,
    globalProdMult,
    globalPriceMult,
    manualMult,
  };
}

/**
 * 檢查解鎖條件是否滿足
 * @param {any} cond
 * @param {any} state
 */
export function checkCondition(cond, state) {
  if (!cond || cond.always) return true;
  if (cond.minEra && state.era < cond.minEra) return false;
  if (cond.silverLifetime && safeNonNeg(state.stats.lifetimeSilver) < cond.silverLifetime) return false;
  if (cond.building) {
    const lv = safeNonNeg(state.buildings[cond.building.id] || 0);
    if (lv < cond.building.level) return false;
  }
  if (cond.upgrade) {
    if (!(state.upgrades || []).includes(cond.upgrade)) return false;
  }
  return true;
}

/**
 * 推進一個經濟時間步長 dt（秒），同時回傳各資源速率與瓶頸指標
 * 會直接更新 state.resources 與 state.stats（確保不出現負數或 NaN）
 * @param {any} state
 * @param {any} data
 * @param {number} dt 秒數
 */
export function stepEconomy(state, data, dt) {
  const safeDt = Math.max(0, safeNum(dt, 0));
  const mods = computeModifiers(state, data);

  const resMap = {};
  for (const r of data.resources) resMap[r.id] = r;

  const producedRate = {};
  const consumedRate = {};
  const netRate = {};
  for (const r of data.resources) {
    producedRate[r.id] = 0;
    consumedRate[r.id] = 0;
    netRate[r.id] = 0;
  }

  const buildingMetrics = {};
  for (const b of data.buildings) {
    buildingMetrics[b.id] = {
      level: safeNonNeg(state.buildings[b.id] || 0),
      utilization: 1,
      demand: {},
      actualInput: {},
      actualOutput: {},
    };
  }

  if (safeDt <= 0) {
    return { mods, producedRate, consumedRate, netRate, buildingMetrics, bottlenecks: [] };
  }

  const getRes = (id) => safeNonNeg(state.resources[id] || 0);
  const setRes = (id, val) => {
    state.resources[id] = safeNonNeg(val);
  };

  // --- 階段 1：甘蔗純生產器（蔗農、輕便臺車道、五分車） ---
  let caneProduced = 0;
  for (const b of data.buildings) {
    if (b.role !== "producer" || !b.outputs || !b.outputs.cane) continue;
    const lv = safeNonNeg(state.buildings[b.id] || 0);
    if (lv <= 0) continue;
    const rate = lv * b.outputs.cane * mods.buildingMult[b.id] * mods.globalProdMult;
    const amt = rate * safeDt;
    caneProduced += amt;
    producedRate.cane += rate;
    buildingMetrics[b.id].actualOutput.cane = rate;
  }
  setRes("cane", getRes("cane") + caneProduced);

  // --- 階段 2：甘蔗加工者（石車、歐式鐵磨、橋仔頭式新式工場） ---
  const caneConsumers = data.buildings.filter((b) => b.role === "processor" && b.inputs && b.inputs.cane > 0);
  let totalCaneDemand = 0;
  const caneDemandByB = {};
  for (const b of caneConsumers) {
    const lv = safeNonNeg(state.buildings[b.id] || 0);
    if (lv <= 0) continue;
    const reqRate = lv * b.inputs.cane * mods.buildingMult[b.id] * mods.globalProdMult;
    caneDemandByB[b.id] = reqRate * safeDt;
    buildingMetrics[b.id].demand.cane = reqRate;
    totalCaneDemand += caneDemandByB[b.id];
  }

  const availCane = getRes("cane");
  const caneFillRatio = totalCaneDemand > 0 ? Math.min(1, availCane / totalCaneDemand) : 1;
  let caneConsumed = 0;
  let juiceProduced = 0;
  let directWhiteSugar = 0;
  let directMolasses = 0;

  for (const b of caneConsumers) {
    const lv = safeNonNeg(state.buildings[b.id] || 0);
    if (lv <= 0) continue;
    const util = caneFillRatio;
    buildingMetrics[b.id].utilization = util;
    const used = (caneDemandByB[b.id] || 0) * util;
    caneConsumed += used;
    consumedRate.cane += used / safeDt;
    buildingMetrics[b.id].actualInput.cane = used / safeDt;

    for (const [outId, outBase] of Object.entries(b.outputs || {})) {
      const outRate = lv * outBase * mods.buildingMult[b.id] * mods.globalProdMult * util;
      const outAmt = outRate * safeDt;
      producedRate[outId] += outRate;
      buildingMetrics[b.id].actualOutput[outId] = outRate;
      if (outId === "juice") juiceProduced += outAmt;
      else if (outId === "whiteSugar") directWhiteSugar += outAmt;
      else if (outId === "molasses") directMolasses += outAmt;
    }
  }
  setRes("cane", Math.max(0, availCane - caneConsumed));
  setRes("juice", getRes("juice") + juiceProduced);

  // --- 階段 3：蔗汁熬煮（五口孔明鼎） ---
  const potsB = data.buildings.find((b) => b.id === "kongming_pots");
  let rawSugarProduced = 0;
  if (potsB) {
    const lv = safeNonNeg(state.buildings[potsB.id] || 0);
    if (lv > 0) {
      const reqRate = lv * potsB.inputs.juice * mods.buildingMult[potsB.id] * mods.globalProdMult;
      const reqAmt = reqRate * safeDt;
      const availJuice = getRes("juice");
      const util = reqAmt > 0 ? Math.min(1, availJuice / reqAmt) : 1;
      const used = reqAmt * util;
      const outRate = lv * potsB.outputs.rawSugar * mods.buildingMult[potsB.id] * mods.globalProdMult * util;
      rawSugarProduced = outRate * safeDt;

      buildingMetrics[potsB.id].demand.juice = reqRate;
      buildingMetrics[potsB.id].utilization = util;
      buildingMetrics[potsB.id].actualInput.juice = used / safeDt;
      buildingMetrics[potsB.id].actualOutput.rawSugar = outRate;

      consumedRate.juice += used / safeDt;
      producedRate.rawSugar += outRate;
      setRes("juice", Math.max(0, availJuice - used));
    }
  }
  setRes("rawSugar", getRes("rawSugar") + rawSugarProduced);

  // --- 階段 4：赤糖產能分配 → 糖間漏缽煉白糖 vs 糖郊直售 ---
  const funnelB = data.buildings.find((b) => b.id === "sugar_funnel");
  const funnelLv = funnelB ? safeNonNeg(state.buildings[funnelB.id] || 0) : 0;
  const rawAlloc = funnelLv > 0 ? Math.max(0, Math.min(1, safeNum(state.allocation.rawSugarToFunnel, 0.7))) : 0;
  const availRaw = getRes("rawSugar");
  const rawForFunnelPool = availRaw * rawAlloc;

  let rawUsedByFunnel = 0;
  let funnelWhite = 0;
  let funnelMolasses = 0;

  if (funnelB && funnelLv > 0) {
    const reqRate = funnelLv * funnelB.inputs.rawSugar * mods.buildingMult[funnelB.id] * mods.globalProdMult;
    const reqAmt = reqRate * safeDt;
    const util = reqAmt > 0 ? Math.min(1, rawForFunnelPool / reqAmt) : 1;
    rawUsedByFunnel = reqAmt * util;

    const wRate = funnelLv * funnelB.outputs.whiteSugar * mods.buildingMult[funnelB.id] * mods.globalProdMult * util;
    const mRate = funnelLv * funnelB.outputs.molasses * mods.buildingMult[funnelB.id] * mods.globalProdMult * util;
    funnelWhite = wRate * safeDt;
    funnelMolasses = mRate * safeDt;

    buildingMetrics[funnelB.id].demand.rawSugar = reqRate;
    buildingMetrics[funnelB.id].utilization = util;
    buildingMetrics[funnelB.id].actualInput.rawSugar = rawUsedByFunnel / safeDt;
    buildingMetrics[funnelB.id].actualOutput.whiteSugar = wRate;
    buildingMetrics[funnelB.id].actualOutput.molasses = mRate;

    consumedRate.rawSugar += rawUsedByFunnel / safeDt;
    producedRate.whiteSugar += wRate;
    producedRate.molasses += mRate;
  }

  // 剩餘未被漏缽消耗的赤糖（主要是直售份額 + 未消化盈餘）由糖郊售出
  const rawRemaining = Math.max(0, availRaw - rawUsedByFunnel);
  // 留一點點緩衝給漏缽（若漏缽有開且分配>0），其餘直接售出換銀元
  const rawSold = funnelLv > 0 ? rawRemaining * (1 - rawAlloc * 0.5) : rawRemaining;
  setRes("rawSugar", Math.max(0, rawRemaining - rawSold));

  setRes("whiteSugar", getRes("whiteSugar") + directWhiteSugar + funnelWhite);
  setRes("molasses", getRes("molasses") + directMolasses + funnelMolasses);

  // --- 階段 5：糖蜜產能分配 → 橋仔頭酒精工場 vs 直售 ---
  const alcB = data.buildings.find((b) => b.id === "alcohol_plant");
  const alcLv = alcB ? safeNonNeg(state.buildings[alcB.id] || 0) : 0;
  const molAlloc = alcLv > 0 ? Math.max(0, Math.min(1, safeNum(state.allocation.molassesToAlcohol, 0.85))) : 0;
  const availMol = getRes("molasses");
  const molForAlcPool = availMol * molAlloc;

  let molUsedByAlc = 0;
  let alcoholProduced = 0;
  if (alcB && alcLv > 0) {
    const reqRate = alcLv * alcB.inputs.molasses * mods.buildingMult[alcB.id] * mods.globalProdMult;
    const reqAmt = reqRate * safeDt;
    const util = reqAmt > 0 ? Math.min(1, molForAlcPool / reqAmt) : 1;
    molUsedByAlc = reqAmt * util;
    const aRate = alcLv * alcB.outputs.alcohol * mods.buildingMult[alcB.id] * mods.globalProdMult * util;
    alcoholProduced = aRate * safeDt;

    buildingMetrics[alcB.id].demand.molasses = reqRate;
    buildingMetrics[alcB.id].utilization = util;
    buildingMetrics[alcB.id].actualInput.molasses = molUsedByAlc / safeDt;
    buildingMetrics[alcB.id].actualOutput.alcohol = aRate;

    consumedRate.molasses += molUsedByAlc / safeDt;
    producedRate.alcohol += aRate;
  }
  const molRemaining = Math.max(0, availMol - molUsedByAlc);
  const molSold = alcLv > 0 ? molRemaining * (1 - molAlloc * 0.5) : molRemaining;
  setRes("molasses", Math.max(0, molRemaining - molSold));
  setRes("alcohol", getRes("alcohol") + alcoholProduced);

  // --- 階段 6：糖郊自動售糖結算銀元 ---
  const whiteSold = getRes("whiteSugar");
  const alcSold = getRes("alcohol");
  setRes("whiteSugar", 0);
  setRes("alcohol", 0);

  const rawSilver = rawSold * resMap.rawSugar.sellPrice * mods.priceMult.rawSugar * mods.globalPriceMult;
  const whiteSilver = whiteSold * resMap.whiteSugar.sellPrice * mods.priceMult.whiteSugar * mods.globalPriceMult;
  const molSilver = molSold * resMap.molasses.sellPrice * mods.priceMult.molasses * mods.globalPriceMult;
  const alcSilver = alcSold * resMap.alcohol.sellPrice * mods.priceMult.alcohol * mods.globalPriceMult;

  // 若還沒建孔明鼎但有蔗農或石車，允許初期過剩蔗汁微幅外售（讓玩家不至於完全卡死於 0 銀元/秒）
  let earlyJuiceSilver = 0;
  if (safeNonNeg(state.buildings.kongming_pots || 0) === 0 && getRes("juice") > 0) {
    const soldJuice = getRes("juice") * Math.min(1, 0.5 * safeDt);
    earlyJuiceSilver = soldJuice * 0.65 * mods.globalPriceMult;
    setRes("juice", Math.max(0, getRes("juice") - soldJuice));
    consumedRate.juice += soldJuice / safeDt;
  }

  const totalSilverGain = safeNonNeg(rawSilver + whiteSilver + molSilver + alcSilver + earlyJuiceSilver);
  setRes("silver", getRes("silver") + totalSilverGain);

  producedRate.silver = totalSilverGain / safeDt;
  state.stats.lifetimeSilver = safeNonNeg(state.stats.lifetimeSilver) + totalSilverGain;
  state.stats.runSilver = safeNonNeg(state.stats.runSilver) + totalSilverGain;

  // 累計歷史糖產量（公噸尺度）
  const sugarTonsGain =
    (rawSugarProduced * (resMap.rawSugar.sugarTonFactor || 0)) +
    ((directWhiteSugar + funnelWhite) * (resMap.whiteSugar.sugarTonFactor || 0));
  state.stats.lifetimeSugarTons = safeNonNeg(state.stats.lifetimeSugarTons) + sugarTonsGain;

  // 計算各資源淨速率
  for (const r of data.resources) {
    netRate[r.id] = producedRate[r.id] - consumedRate[r.id];
  }

  // 瓶頸偵測
  const bottlenecks = detectBottlenecks(buildingMetrics, producedRate, consumedRate, state, data);

  return {
    mods,
    producedRate,
    consumedRate,
    netRate,
    buildingMetrics,
    bottlenecks,
  };
}

/**
 * 偵測資源鏈瓶頸，供 UI 顯示瓶頸條與建議升級
 * @param {Record<string, any>} buildingMetrics
 * @param {Record<string, number>} producedRate
 * @param {Record<string, number>} consumedRate
 * @param {any} state
 * @param {any} data
 */
export function detectBottlenecks(buildingMetrics, producedRate, consumedRate, state, data) {
  const issues = [];
  const resName = (id) => {
    const r = data.resources.find((x) => x.id === id);
    return r ? r.text.name : id;
  };
  const bName = (id) => {
    const b = data.buildings.find((x) => x.id === id);
    return b ? b.text.name : id;
  };

  // 1. 檢查每個運作中的加工建築是否因上游斷料而利用率偏低
  const supplierHint = {
    cane: state.era >= 3 ? "five_point_train" : state.era >= 2 ? "light_rail" : "cane_farmer",
    juice: state.era >= 2 ? "iron_mill" : "stone_mill",
    rawSugar: "kongming_pots",
    molasses: state.era >= 3 ? "modern_factory" : "sugar_funnel",
  };

  for (const b of data.buildings) {
    const m = buildingMetrics[b.id];
    if (!m || m.level <= 0 || b.role !== "processor") continue;
    const inputId = Object.keys(b.inputs || {})[0];
    if (!inputId) continue;

    if (m.utilization < 0.85) {
      const severity = m.utilization < 0.5 ? "critical" : "warning";
      const suggestId = supplierHint[inputId] || "cane_farmer";
      issues.push({
        type: "input_shortage",
        severity,
        buildingId: b.id,
        resourceId: inputId,
        utilization: m.utilization,
        suggestBuildingId: suggestId,
        message: `${resName(inputId)}供應不足，${bName(b.id)}利用率僅 ${Math.round(m.utilization * 100)}%（建議擴充${bName(suggestId)}）`,
      });
    }
  }

  // 2. 檢查上游資源是否嚴重堆積（產出遠大於消耗）
  const downstreamHint = {
    cane: state.era >= 3 ? "modern_factory" : state.era >= 2 ? "iron_mill" : "stone_mill",
    juice: "kongming_pots",
  };
  for (const rid of ["cane", "juice"]) {
    const prod = producedRate[rid] || 0;
    const cons = consumedRate[rid] || 0;
    if (prod > 1 && cons < prod * 0.6) {
      const suggestId = downstreamHint[rid];
      issues.push({
        type: "output_backup",
        severity: cons === 0 ? "critical" : "warning",
        buildingId: suggestId,
        resourceId: rid,
        utilization: prod > 0 ? cons / prod : 0,
        suggestBuildingId: suggestId,
        message: `${resName(rid)}堆積（產 ${formatNumber(prod)}/秒、耗 ${formatNumber(cons)}/秒），建議加蓋${bName(suggestId)}`,
      });
    }
  }

  // 依嚴重程度與利用率排序（最嚴重的放前面）
  const sevScore = { critical: 0, warning: 1, ok: 2 };
  issues.sort((a, b) => (sevScore[a.severity] - sevScore[b.severity]) || (a.utilization - b.utilization));
  return issues;
}

/**
 * 計算「下一個目標」與預估所需時間（ETA），供畫面頂部固定目標條顯示
 * @param {any} state
 * @param {any} data
 * @param {number} silverPerSec
 * @param {any} mods
 */
export function computeNextGoal(state, data, silverPerSec, mods) {
  const curSilver = safeNonNeg(state.resources.silver);
  const lifeSilver = safeNonNeg(state.stats.lifetimeSilver);
  const rate = safeNonNeg(silverPerSec);

  const makeGoal = (id, type, title, current, target) => {
    const safeTarget = Math.max(1, target);
    const progress = Math.max(0, Math.min(1, current / safeTarget));
    const remaining = Math.max(0, safeTarget - current);
    const etaSeconds = remaining === 0 ? 0 : rate > 0 ? remaining / rate : Infinity;
    return {
      id,
      type,
      title,
      current,
      target: safeTarget,
      progress,
      etaSeconds,
      etaText: remaining === 0 ? "已可達成！" : formatDuration(etaSeconds),
    };
  };

  // 優先級 1：尚未擁有但屬於當前時代的關鍵新建築
  for (const b of data.buildings) {
    if (b.era !== state.era) continue;
    const lv = safeNonNeg(state.buildings[b.id] || 0);
    if (lv === 0) {
      const cost = calcSingleCost(b.baseCost, b.costRate, 0, mods.costDiscount[b.id]);
      return makeGoal(`unlock_${b.id}`, "building", `建造第一座「${b.text.name}」`, curSilver, cost);
    }
  }

  // 優先級 2：尚未購買且前置已滿足、價格合理的當前時代升級
  const bought = new Set(state.upgrades || []);
  const nextUpg = data.upgrades
    .filter((u) => u.era <= state.era && !bought.has(u.id) && checkCondition(u.prereq, state))
    .sort((a, b) => a.cost - b.cost)[0];

  if (nextUpg && (state.era === 3 || nextUpg.cost < (state.era === 1 ? data.constants.prestige1Threshold : data.constants.prestige2Threshold))) {
    return makeGoal(`upg_${nextUpg.id}`, "upgrade", `購買升級「${nextUpg.text.name}」`, curSilver, nextUpg.cost);
  }

  // 優先級 3：第 1 層轉生（改組：改良糖廍）
  if (state.era === 1) {
    const target = data.constants.prestige1Threshold;
    return makeGoal("prestige_1", "prestige", "第一次轉生：改組為紅磚改良糖廍（獲得糖業股權）", lifeSilver, target);
  }

  // 優先級 4：第 2 層轉生（會社化：新式糖廠）
  if (state.era === 2) {
    const target = data.constants.prestige2Threshold;
    return makeGoal("prestige_2", "prestige", "第二次轉生：會社化進入新式糖廠與五分車時代", lifeSilver, target);
  }

  // 優先級 5：第三時代後期升級（例如鹽水港營業線客運）
  if (nextUpg) {
    return makeGoal(`upg_${nextUpg.id}`, "upgrade", `購買升級「${nextUpg.text.name}」`, curSilver, nextUpg.cost);
  }

  // 優先級 6：1939 年史詩產量紀錄（141.87 萬公噸）
  const tons = safeNonNeg(state.stats.lifetimeSugarTons);
  if (tons < 1418700) {
    // 估算每秒糖產量較複雜，直接用目標進度顯示
    return {
      id: "epic_1939",
      type: "milestone",
      title: "史詩目標：追平 1939 年臺灣糖產高峰（141.87 萬公噸）",
      current: tons,
      target: 1418700,
      progress: Math.min(1, tons / 1418700),
      etaSeconds: Infinity,
      etaText: `已完成 ${Math.round((tons / 1418700) * 100)}%`,
    };
  }

  // 優先級 7：長期無盡目標（累積更多近代工藝點數）
  const curCraft = calcLayer2TotalCraftPoints(lifeSilver);
  const nextCraftTarget = Math.pow((curCraft + 5) / 5, 3) * 5000000;
  return makeGoal("endless_craft", "prestige", `長期目標：累積至 ${curCraft + 5} 點近代工藝點數`, lifeSilver, nextCraftTarget);
}

/**
 * 預覽某個建築的批次購買（x1 / x10 / x100 / max）
 */
export function previewBuildingPurchase(building, owned, silver, discountMult, mode) {
  if (mode === "max") {
    const budget = safeNonNeg(silver);
    const first = calcSingleCost(building.baseCost, building.costRate, owned, discountMult);
    if (!Number.isFinite(first) || first >= Number.MAX_VALUE || budget < first) {
      return { count: 1, cost: first, affordable: false, isMaxFallback: true };
    }
    // 動態 import 會非同步，直接用等比反推
    const r = building.costRate;
    let est = Math.floor(Math.log(1 + (budget * (r - 1)) / first) / Math.log(r));
    est = Math.max(1, Math.min(10000, est));
    while (est > 1 && calcBulkCost(building.baseCost, r, owned, est, discountMult) > budget * (1 + 1e-12)) est--;
    while (est < 10000 && calcBulkCost(building.baseCost, r, owned, est + 1, discountMult) <= budget) est++;
    const cost = Math.min(budget, calcBulkCost(building.baseCost, r, owned, est, discountMult));
    return { count: est, cost, affordable: true, isMaxFallback: false };
  }
  const count = Math.max(1, Math.floor(safeNum(Number(mode), 1)));
  const cost = calcBulkCost(building.baseCost, building.costRate, owned, count, discountMult);
  const validCost = Number.isFinite(cost) && cost < Number.MAX_VALUE;
  return { count, cost: validCost ? cost : Number.MAX_VALUE, affordable: validCost && safeNonNeg(silver) >= cost, isMaxFallback: false };
}

/**
 * 計算轉生預覽（Layer 1 或 Layer 2）
 */
export function computePrestigePreview(state, data, layer) {
  const lifeSilver = safeNonNeg(state.stats.lifetimeSilver);
  if (layer === 1) {
    const total = calcLayer1TotalEquity(lifeSilver);
    const earned = Math.max(0, total - safeNonNeg(state.prestige.totalEquity));
    const threshold = data.constants.prestige1Threshold;
    const canDo = lifeSilver >= threshold && (earned > 0 || state.era < 2);
    return {
      layer: 1,
      currency: "equity",
      currencyName: "糖業股權",
      threshold,
      currentTotal: total,
      gain: earned,
      canPrestige: canDo,
      nextEra: Math.max(state.era, 2),
    };
  }
  const total = calcLayer2TotalCraftPoints(lifeSilver);
  const earned = Math.max(0, total - safeNonNeg(state.prestige.totalCraftPoints));
  const threshold = data.constants.prestige2Threshold;
  const canDo = state.era >= 2 && lifeSilver >= threshold && (earned > 0 || state.era < 3);
  return {
    layer: 2,
    currency: "craftPoints",
    currencyName: "近代工藝點數",
    threshold,
    currentTotal: total,
    gain: earned,
    canPrestige: canDo,
    nextEra: Math.max(state.era, 3),
  };
}
