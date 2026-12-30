import { GAME_CONTENT, ASSET_CREDITS, formatSources } from "../content/adapter.js";
import { formatNumber, formatDuration } from "../engine/index.js";

const ERA_SEALS = { 1: "廍", 2: "改", 3: "鐵" };
const ERA_PREVIEW_META = {
  1: { years: "1880–1904", shortName: "舊式糖廍", unlockHint: "起始時代" },
  2: { years: "1904–1915", shortName: "紅磚改良糖廍", unlockHint: "累計 5 萬銀元改組解鎖" },
  3: { years: "1915–1939", shortName: "新式糖廠與五分車", unlockHint: "累計 500 萬銀元成立會社解鎖" },
};
const TIME_CYCLE = ["afternoon", "dusk", "night", "morning", "auto"];
const TIME_LABELS = {
  afternoon: "午後",
  dusk: "黃昏",
  night: "夜景",
  morning: "晨曦",
  auto: "自動",
};

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export class GameUI {
  constructor(rootEl, engine, world) {
    this.root = rootEl;
    this.engine = engine;
    this.world = world;

    this.activeTab = "world"; // world | upgrades | prestige | codex | ledger
    this.openBuildingId = null;
    this.lastSnap = null;
    this.timeIdx = 0;
    this.viewEraOverride = null; // null = follow engine era
    this.dismissedOnboarding = false;
    this.codexSubTab = "achievements"; // achievements | codex
    this._lastAlertHtml = "";
    this._dockEraKey = null;

    this._buildShell();
    this._bindEvents();
  }

  _buildShell() {
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="ledger-bar">
          <div class="era-seal" id="hud-seal">廍</div>
          <div class="ledger-main">
            <div class="era-caption" id="hud-era-caption">1880–1904 · 清末舊式糖廍</div>
            <div class="silver-row">
              <span class="silver-val" id="hud-silver">0 銀元</span>
              <span class="silver-rate" id="hud-rate">+0/秒</span>
            </div>
          </div>
          <div class="res-pills" id="hud-res-pills"></div>
        </div>
        <div class="goal-bar" id="hud-goal-bar">
          <div class="goal-fill" id="hud-goal-fill" style="width:0%"></div>
          <div class="goal-content">
            <span class="goal-text" id="hud-goal-text">下一個目標：開始壓榨第一批甘蔗</span>
            <span class="goal-eta" id="hud-goal-eta">進行中</span>
          </div>
        </div>
        <div class="preview-banner" id="preview-banner" style="display:none">
          <span id="preview-banner-text">場景預覽中</span>
          <button class="preview-return-btn" id="btn-preview-return" type="button">返回目前時代</button>
        </div>
        <div class="alert-row" id="hud-alerts"></div>
      </div>

      <div class="side-controls">
        <button class="side-btn" id="btn-time" type="button">午後</button>
        <button class="side-btn" id="btn-era-view" type="button">時代一</button>
        <button class="side-btn" id="btn-cam" type="button">復位</button>
        <button class="side-btn" id="btn-powersave" type="button">省電</button>
      </div>

      <div class="hud-bottom">
        <div class="action-strip">
          <button class="btn-press" id="btn-manual-press" type="button">
            <span>壓榨甘蔗</span>
          </button>
          <div class="buy-mode-group" id="buy-mode-group">
            <button class="buy-mode-btn active" data-mode="1" type="button">×1</button>
            <button class="buy-mode-btn" data-mode="10" type="button">×10</button>
            <button class="buy-mode-btn" data-mode="100" type="button">×100</button>
            <button class="buy-mode-btn" data-mode="max" type="button">MAX</button>
          </div>
        </div>
        <div class="building-dock" id="building-dock"></div>
        <div class="preview-dock" id="preview-dock" style="display:none"></div>
        <div class="tab-bar" id="tab-bar">
          <button class="tab-btn active" data-tab="world" type="button">沙盤</button>
          <button class="tab-btn" data-tab="upgrades" type="button">升級<span class="tab-badge" id="badge-upg" style="display:none"></span></button>
          <button class="tab-btn" data-tab="prestige" type="button">轉生<span class="tab-badge" id="badge-prestige" style="display:none"></span></button>
          <button class="tab-btn" data-tab="codex" type="button">圖鑑</button>
          <button class="tab-btn" data-tab="ledger" type="button">帳簿</button>
        </div>
      </div>

      <div class="sheet-backdrop hidden" id="sheet-backdrop">
        <div class="sheet-panel" id="sheet-panel">
          <div class="sheet-header">
            <h3 class="sheet-title" id="sheet-title">詳情</h3>
            <button class="sheet-close" id="sheet-close" type="button">關閉</button>
          </div>
          <div class="sheet-body" id="sheet-body"></div>
        </div>
      </div>

      <div class="modal-overlay hidden" id="modal-overlay">
        <div class="modal-card" id="modal-card"></div>
      </div>
    `;

    this.el = {
      seal: this.root.querySelector("#hud-seal"),
      eraCaption: this.root.querySelector("#hud-era-caption"),
      silver: this.root.querySelector("#hud-silver"),
      rate: this.root.querySelector("#hud-rate"),
      resPills: this.root.querySelector("#hud-res-pills"),
      goalFill: this.root.querySelector("#hud-goal-fill"),
      goalText: this.root.querySelector("#hud-goal-text"),
      goalEta: this.root.querySelector("#hud-goal-eta"),
      alerts: this.root.querySelector("#hud-alerts"),
      dock: this.root.querySelector("#building-dock"),
      actionStrip: this.root.querySelector(".action-strip"),
      goalBar: this.root.querySelector("#hud-goal-bar"),
      previewBanner: this.root.querySelector("#preview-banner"),
      previewBannerText: this.root.querySelector("#preview-banner-text"),
      btnPreviewReturn: this.root.querySelector("#btn-preview-return"),
      previewDock: this.root.querySelector("#preview-dock"),
      btnPress: this.root.querySelector("#btn-manual-press"),
      buyModeGroup: this.root.querySelector("#buy-mode-group"),
      tabBar: this.root.querySelector("#tab-bar"),
      badgeUpg: this.root.querySelector("#badge-upg"),
      badgePrestige: this.root.querySelector("#badge-prestige"),
      btnTime: this.root.querySelector("#btn-time"),
      btnEraView: this.root.querySelector("#btn-era-view"),
      btnCam: this.root.querySelector("#btn-cam"),
      btnPowerSave: this.root.querySelector("#btn-powersave"),
      sheetBackdrop: this.root.querySelector("#sheet-backdrop"),
      sheetTitle: this.root.querySelector("#sheet-title"),
      sheetBody: this.root.querySelector("#sheet-body"),
      sheetClose: this.root.querySelector("#sheet-close"),
      modalOverlay: this.root.querySelector("#modal-overlay"),
      modalCard: this.root.querySelector("#modal-card"),
    };
  }

  _bindEvents() {
    this.el.btnPress.addEventListener("click", (e) => {
      const res = this.engine.manualPressCane();
      const rect = this.el.btnPress.getBoundingClientRect();
      this.spawnFloatText(rect.left + rect.width / 2, rect.top - 8, `+${formatNumber(res.silver)} 銀元`);
    });

    this.el.buyModeGroup.addEventListener("click", (e) => {
      const btn = e.target.closest(".buy-mode-btn");
      if (!btn) return;
      const mode = btn.dataset.mode === "max" ? "max" : Number(btn.dataset.mode);
      this.engine.setBuyMode(mode);
      this._updateBuyModeButtons(mode);
      if (this.openBuildingId) this._renderBuildingSheet(this.openBuildingId);
    });

    this.el.tabBar.addEventListener("click", (e) => {
      const btn = e.target.closest(".tab-btn");
      if (!btn) return;
      const tab = btn.dataset.tab;
      this.openTab(tab);
    });

    this.el.btnTime.addEventListener("click", () => {
      this.timeIdx = (this.timeIdx + 1) % TIME_CYCLE.length;
      const mode = TIME_CYCLE[this.timeIdx];
      this.world.setTimeOfDay(mode);
      this.el.btnTime.textContent = TIME_LABELS[mode];
    });

    this.el.btnEraView.addEventListener("click", () => {
      const cur = this.world.currentEra;
      const next = (cur % 3) + 1;
      const actualEra = this.lastSnap?.era || 1;
      this.viewEraOverride = next === actualEra ? null : next;
      this.world.setEra(next, true);
      this._flashEraBanner(next);
      if (this.lastSnap) this.update(this.lastSnap);
    });

    this.el.btnPreviewReturn.addEventListener("click", () => {
      const actualEra = this.lastSnap?.era || 1;
      this.viewEraOverride = null;
      this.world.setEra(actualEra, true);
      this._flashEraBanner(actualEra);
      if (this.lastSnap) this.update(this.lastSnap);
    });

    this.el.btnCam.addEventListener("click", () => {
      this.world.resetCamera();
    });

    this.el.btnPowerSave.addEventListener("click", () => {
      const next = !this.world.powerSave;
      this.world.setPowerSave(next);
      this.el.btnPowerSave.classList.toggle("active", next);
      this.el.btnPowerSave.textContent = next ? "省電開" : "省電";
    });

    this.el.sheetClose.addEventListener("click", () => this.closeSheet());
    this.el.sheetBackdrop.addEventListener("click", (e) => {
      if (e.target === this.el.sheetBackdrop) this.closeSheet();
    });
  }

  _updateBuyModeButtons(mode) {
    const key = String(mode);
    for (const b of this.el.buyModeGroup.querySelectorAll(".buy-mode-btn")) {
      b.classList.toggle("active", b.dataset.mode === key);
    }
  }

  spawnFloatText(x, y, text) {
    const div = document.createElement("div");
    div.className = "float-pop";
    div.style.left = `${x}px`;
    div.style.top = `${y}px`;
    div.textContent = text;
    document.body.appendChild(div);
    setTimeout(() => div.remove(), 920);
  }

  openTab(tab) {
    this.activeTab = tab;
    this.openBuildingId = null;
    for (const b of this.el.tabBar.querySelectorAll(".tab-btn")) {
      b.classList.toggle("active", b.dataset.tab === tab);
    }
    if (tab === "world") {
      this.closeSheet(false);
      return;
    }
    this.el.sheetBackdrop.classList.remove("hidden");
    if (tab === "upgrades") this._renderUpgradesSheet();
    else if (tab === "prestige") this._renderPrestigeSheet();
    else if (tab === "codex") this._renderCodexSheet();
    else if (tab === "ledger") this._renderLedgerSheet();
  }

  openBuildingCard(buildingId) {
    this.openBuildingId = buildingId;
    this.world.selectBuilding(buildingId);
    this.el.sheetBackdrop.classList.remove("hidden");
    this._renderBuildingSheet(buildingId);
  }

  closeSheet(resetTab = true) {
    this.el.sheetBackdrop.classList.add("hidden");
    this.openBuildingId = null;
    if (resetTab) {
      this.activeTab = "world";
      for (const b of this.el.tabBar.querySelectorAll(".tab-btn")) {
        b.classList.toggle("active", b.dataset.tab === "world");
      }
    }
  }

  update(snap) {
    this.lastSnap = snap;
    const isPreview = this.viewEraOverride !== null && this.viewEraOverride !== snap.era;
    const displayEra = isPreview ? this.viewEraOverride : snap.era;
    if (this.world.currentEra !== displayEra && !isPreview) {
      this.world.setEra(snap.era);
    }
    const eraNumLabel = displayEra === 1 ? "時代一" : displayEra === 2 ? "時代二" : "時代三";
    this.el.btnEraView.textContent = isPreview ? `預覽・${eraNumLabel}` : eraNumLabel;
    this.el.btnEraView.classList.toggle("active", isPreview);

    // Sync building levels to 3D world
    for (const b of snap.buildings) {
      this.world.updateBuildingLevel(b.id, b.level);
    }

    // Top HUD (strictly consistent with preview vs live era!)
    if (isPreview) {
      const pm = ERA_PREVIEW_META[displayEra] || ERA_PREVIEW_META[1];
      this.el.seal.textContent = ERA_SEALS[displayEra] || "鐵";
      this.el.eraCaption.textContent = `【場景預覽】${pm.years} · ${pm.shortName}`;
      this.el.silver.textContent = `實際進度：第 ${snap.era} 時代`;
      this.el.rate.textContent = `${snap.silverText} 銀元`;
      this.el.resPills.innerHTML = `<div class="res-pill preview-pill"><div class="res-pill-label">狀態</div><div class="res-pill-val">預覽中</div></div>`;
      this.el.goalBar.style.display = "none";
      this.el.previewBanner.style.display = "flex";
      this.el.previewBannerText.textContent = `預覽第 ${displayEra} 時代場景（${pm.unlockHint}）`;
      this.el.actionStrip.style.display = "none";
      this.el.dock.style.display = "none";
      this.el.previewDock.style.display = "flex";
      const previewBuildings = snap.buildings.filter((b) => b.era === displayEra).slice(0, 4);
      const pKey = `preview:${displayEra}:${snap.era}`;
      if (this._dockEraKey !== pKey) {
        this._dockEraKey = pKey;
        this.el.previewDock.innerHTML = `
          <div class="preview-dock-cards">
            ${previewBuildings.map((b) => `
              <button class="b-card preview-locked" data-bid="${b.id}" type="button">
                <div class="b-card-name">${esc(b.text.name)}</div>
                <div class="b-card-lv">第 ${displayEra} 時代</div>
                <div class="b-card-cost preview-lock-tag">尚未解鎖</div>
              </button>`).join("")}
          </div>
          <button class="btn-return-live" id="btn-dock-return-live" type="button">返回第 ${snap.era} 時代繼續經營</button>
        `;
        this.el.previewDock.querySelectorAll(".b-card").forEach((btn) => {
          btn.addEventListener("click", () => this.openBuildingCard(btn.dataset.bid));
        });
        this.el.previewDock.querySelector("#btn-dock-return-live")?.addEventListener("click", () => {
          this.viewEraOverride = null;
          this.world.setEra(snap.era, true);
          this._flashEraBanner(snap.era);
          if (this.lastSnap) this.update(this.lastSnap);
        });
      }
    } else {
      this.el.seal.textContent = ERA_SEALS[snap.era] || "廍";
      this.el.eraCaption.textContent = `${snap.eraInfo.years} · ${snap.eraInfo.text.shortName}`;
      this.el.silver.textContent = `${snap.silverText} 銀元`;
      this.el.rate.textContent = snap.silverRateText;
      const pillIds = snap.era === 1 ? ["cane", "rawSugar"] : snap.era === 2 ? ["juice", "whiteSugar"] : ["whiteSugar", "alcohol"];
      const pillsHtml = pillIds
        .map((id) => {
          const r = snap.resources.find((x) => x.id === id);
          if (!r) return "";
          return `<div class="res-pill"><div class="res-pill-label">${esc(r.text.name.split("（")[0])}</div><div class="res-pill-val">${esc(r.amountText)}</div></div>`;
        })
        .join("");
      this.el.resPills.innerHTML = pillsHtml;
      this.el.goalBar.style.display = "";
      this.el.previewBanner.style.display = "none";
      this.el.actionStrip.style.display = "";
      this.el.dock.style.display = "";
      this.el.previewDock.style.display = "none";
    }

    // Next Goal
    if (snap.nextGoal) {
      const pct = Math.max(0, Math.min(100, Math.round((snap.nextGoal.progress || 0) * 100)));
      this.el.goalFill.style.width = `${pct}%`;
      this.el.goalText.textContent = `下一個目標：${snap.nextGoal.label || snap.nextGoal.title || "擴建糖廍"}`;
      this.el.goalEta.textContent = snap.nextGoal.etaText || (pct >= 100 ? "可達成" : `${pct}%`);
    }

    // Bottlenecks or Onboarding pill
    let alertHtml = "";
    if (snap.bottlenecks && snap.bottlenecks.length > 0) {
      const bn = snap.bottlenecks[0];
      alertHtml = `<button class="bottleneck-pill" data-bn-bid="${esc(bn.suggestedBuildingId || "cane_farmer")}" type="button">瓶頸：${esc(bn.message || bn.resourceName + " 供應不足")} →</button>`;
    } else if (!this.dismissedOnboarding) {
      const tip = this._getOnboardingTip(snap);
      if (tip) {
        alertHtml = `<div class="onboarding-pill" id="btn-dismiss-tip">${esc(tip)}</div>`;
      }
    }
    if (alertHtml !== this._lastAlertHtml) {
      this._lastAlertHtml = alertHtml;
      this.el.alerts.innerHTML = alertHtml;
      const bnBtn = this.el.alerts.querySelector(".bottleneck-pill");
      if (bnBtn) {
        bnBtn.addEventListener("click", () => this.openBuildingCard(bnBtn.dataset.bnBid));
      }
      const tipEl = this.el.alerts.querySelector("#btn-dismiss-tip");
      if (tipEl) {
        tipEl.addEventListener("click", () => {
          this.dismissedOnboarding = true;
          this._lastAlertHtml = "";
          this.el.alerts.innerHTML = "";
        });
      }
    }

    // Notification badges
    const anyUpg = snap.upgrades.some((u) => !u.bought && u.affordable);
    this.el.badgeUpg.style.display = anyUpg ? "block" : "none";
    const anyPrestige = snap.prestige.layer1.canPrestige || snap.prestige.layer2.canPrestige;
    this.el.badgePrestige.style.display = anyPrestige ? "block" : "none";

    this._renderDock(snap);
    this._updateBuyModeButtons(snap.buyMode);

    // Refresh open building card CTA affordability without destroying scroll
    if (this.openBuildingId) {
      const cta = this.el.sheetBody.querySelector("#cta-buy-building");
      const b = snap.buildings.find((x) => x.id === this.openBuildingId);
      if (cta && b) {
        cta.disabled = !b.affordable;
        cta.textContent = b.unlocked
          ? `購買 ×${b.buyCount}｜${b.costText} 銀元`
          : `尚未解鎖（需進入第 ${b.era} 時代）`;
      }
    }

    // Active historical event modal
    if (snap.activeEvent && snap.activeEvent.chosenOption === null && this.el.modalOverlay.classList.contains("hidden")) {
      this.showEventModal(snap.activeEvent);
    }
  }

  _getOnboardingTip(snap) {
    const cf = snap.buildings.find((b) => b.id === "cane_farmer");
    const sm = snap.buildings.find((b) => b.id === "stone_mill");
    if ((cf?.level || 0) === 0 && snap.silver < 15) {
      return "點「壓榨甘蔗」或直接點 3D 沙盤累積銀元，單指拖曳可旋轉視角";
    }
    if ((cf?.level || 0) === 0 && snap.silver >= 15) {
      return "銀元夠了！點「蔗農與牛車」閱讀說明卡並買下第一座設施";
    }
    if ((sm?.level || 0) === 0) {
      return "點中央 3D 茅草糖廍或下方卡片，啟動花崗岩石車壓榨蔗汁";
    }
    return null;
  }

  _renderDock(snap) {
    const eraBuildings = snap.buildings.filter((b) => b.era === snap.era).slice(0, 4);
    const eraKey = eraBuildings.map((b) => b.id).join(",");
    if (this._dockEraKey !== eraKey) {
      this._dockEraKey = eraKey;
      this.el.dock.innerHTML = eraBuildings
        .map(
          (b) => `
          <div class="b-card" data-bid="${esc(b.id)}">
            <span class="b-card-dot" style="display:none"></span>
            <div class="b-card-name">${esc(b.text.name)}</div>
            <div class="b-card-lv">Lv.${b.level}</div>
            <div class="b-card-cost">${esc(b.costText)}</div>
          </div>
        `
        )
        .join("");
      for (const card of this.el.dock.querySelectorAll(".b-card")) {
        card.addEventListener("click", () => {
          const bid = card.dataset.bid;
          this.world.pulseBuilding(bid);
          this.openBuildingCard(bid);
        });
      }
    }
    for (const b of eraBuildings) {
      const card = this.el.dock.querySelector(`.b-card[data-bid="${b.id}"]`);
      if (!card) continue;
      card.classList.toggle("affordable", Boolean(b.affordable));
      card.classList.toggle("selected", this.openBuildingId === b.id);
      const dot = card.querySelector(".b-card-dot");
      if (dot) dot.style.display = b.affordable ? "block" : "none";
      const lvEl = card.querySelector(".b-card-lv");
      if (lvEl) lvEl.textContent = `Lv.${b.level}`;
      const costEl = card.querySelector(".b-card-cost");
      if (costEl) costEl.textContent = b.costText;
    }
  }

  _renderBuildingSheet(buildingId) {
    const snap = this.lastSnap;
    if (!snap) return;
    const b = snap.buildings.find((x) => x.id === buildingId);
    if (!b) return;

    this.el.sheetTitle.textContent = `${b.text.name}（Lv.${b.level}）`;
    const nextMs = b.nextMilestone ? `Lv.${b.nextMilestone.level} (×${b.nextMilestone.mult})` : "已滿階";

    this.el.sheetBody.innerHTML = `
      <div class="stat-grid">
        <div class="stat-box"><div class="stat-box-k">目前等級</div><div class="stat-box-v">Lv.${b.level}</div></div>
        <div class="stat-box"><div class="stat-box-k">稼動率</div><div class="stat-box-v">${esc(b.utilizationText)}</div></div>
        <div class="stat-box"><div class="stat-box-k">下個里程碑</div><div class="stat-box-v">${esc(nextMs)}</div></div>
      </div>

      <button class="cta-buy" id="cta-buy-building" ${b.affordable ? "" : "disabled"} type="button">
        ${b.unlocked ? `購買 ×${b.buyCount}｜${b.costText} 銀元` : `尚未解鎖（需進入第 ${b.era} 時代）`}
      </button>

      <div class="info-block">
        <div class="info-label">效果與產能</div>
        <div class="info-text">${esc(b.text.effectDesc || b.text.shortDesc)}</div>
      </div>

      <div class="info-block">
        <div class="info-label">策略用意（為什麼要升）</div>
        <div class="info-text">${esc(b.text.strategyTip || "提升此環節可擴大整體糖業產能。")}</div>
      </div>

      <div class="info-block">
        <div class="info-label">建議購買時機</div>
        <div class="info-text">${esc(b.text.buyTiming || "當上游資源充裕或本環節成為瓶頸時優先升級。")}</div>
      </div>

      <div class="info-block">
        <div class="info-label">臺灣糖業歷史小知識</div>
        <div class="info-text">${esc(b.text.historyFact || "")}</div>
        ${b.text.source ? `<div class="info-source">史料來源：${esc(b.text.source)}</div>` : ""}
      </div>
    `;

    const buyBtn = this.el.sheetBody.querySelector("#cta-buy-building");
    buyBtn.addEventListener("click", () => {
      const r = this.engine.buyBuilding(buildingId);
      if (r && r.ok) {
        this.world.pulseBuilding(buildingId);
        this._renderBuildingSheet(buildingId);
      }
    });
  }

  _renderUpgradesSheet() {
    const snap = this.lastSnap;
    if (!snap) return;
    this.el.sheetTitle.textContent = "製糖工藝升級（含策略用意與史料）";
    const list = snap.upgrades;
    if (!list.length) {
      this.el.sheetBody.innerHTML = `<div class="info-block"><div class="info-text">目前尚無可解鎖的升級，請先建設糖廍設施！</div></div>`;
      return;
    }

    this.el.sheetBody.innerHTML = list
      .map(
        (u) => `
      <div class="list-card">
        <div class="list-card-top">
          <span class="list-card-title">${esc(u.text.name)}</span>
          <span class="tag-pill ${u.bought ? "done" : ""}">${u.bought ? "已習得" : `${u.costText} 銀元`}</span>
        </div>
        <div class="info-text"><strong>效果：</strong>${esc(u.text.effectDesc || u.text.shortDesc)}</div>
        ${u.text.strategyTip ? `<div class="info-text"><strong>用意：</strong>${esc(u.text.strategyTip)}</div>` : ""}
        ${u.text.buyTiming ? `<div class="info-text"><strong>時機：</strong>${esc(u.text.buyTiming)}</div>` : ""}
        ${u.text.historyFact ? `<div class="info-source">史實：${esc(u.text.historyFact)}（${esc(u.text.source || "臺灣糖業史")}）</div>` : ""}
        ${
          u.bought
            ? ""
            : `<button class="cta-buy" data-upg="${esc(u.id)}" ${u.affordable ? "" : "disabled"} type="button">習得工藝｜${esc(u.costText)} 銀元</button>`
        }
      </div>
    `
      )
      .join("");

    for (const btn of this.el.sheetBody.querySelectorAll("[data-upg]")) {
      btn.addEventListener("click", () => {
        const res = this.engine.buyUpgrade(btn.dataset.upg);
        if (res && res.ok) this._renderUpgradesSheet();
      });
    }
  }

  _renderPrestigeSheet() {
    const snap = this.lastSnap;
    if (!snap) return;
    this.el.sheetTitle.textContent = "時代更迭與轉生";
    const p1 = snap.prestige.layer1;
    const p2 = snap.prestige.layer2;

    this.el.sheetBody.innerHTML = `
      <div class="stat-grid">
        <div class="stat-box"><div class="stat-box-k">糖業股權</div><div class="stat-box-v">${formatNumber(snap.prestige.equity)}</div></div>
        <div class="stat-box"><div class="stat-box-k">近代工藝點</div><div class="stat-box-v">${formatNumber(snap.prestige.craftPoints)}</div></div>
        <div class="stat-box"><div class="stat-box-k">目前時代</div><div class="stat-box-v">第 ${snap.era} 時代</div></div>
      </div>

      <div class="list-card">
        <div class="list-card-top">
          <span class="list-card-title">第一層轉生：改組「紅磚改良糖廍」</span>
          <span class="tag-pill">可獲 +${formatNumber(p1.gain)} 股權</span>
        </div>
        <div class="info-text">累計銀元達 5 萬即可改組，重置本輪資源但永久保留糖業股權（每點 +1% 全廠產能），並解鎖第二時代紅磚改良糖廍 3D 場景與歐式鐵磨！</div>
        <button class="cta-seal" id="btn-prestige-1" ${p1.canPrestige ? "" : "disabled"} type="button">
          ${p1.canPrestige ? `改組改良糖廍（+${formatNumber(p1.gain)} 股權）` : "尚未達 50,000 累計銀元門檻"}
        </button>
      </div>

      <div class="list-card">
        <div class="list-card-top">
          <span class="list-card-title">第二層轉生：會社化「新式糖廠與五分車」</span>
          <span class="tag-pill">可獲 +${formatNumber(p2.gain)} 工藝點</span>
        </div>
        <div class="info-text">累計銀元達 500 萬即可成立製糖會社，解鎖第三時代橋仔頭式新式糖廠、762mm 五分車蒸汽機關車與酒精工場！</div>
        <button class="cta-seal" id="btn-prestige-2" ${p2.canPrestige ? "" : "disabled"} type="button">
          ${p2.canPrestige ? `會社化建廠（+${formatNumber(p2.gain)} 工藝點）` : "尚未達 5,000,000 累計銀元門檻"}
        </button>
      </div>

      <div class="info-label">永久傳承升級</div>
      ${snap.prestige.upgrades
        .map(
          (pu) => `
        <div class="list-card">
          <div class="list-card-top">
            <span class="list-card-title">${esc(pu.text.name)}</span>
            <span class="tag-pill ${pu.bought ? "done" : ""}">${pu.bought ? "已永久生效" : `${pu.cost} ${pu.currency === "equity" ? "股權" : "工藝點"}`}</span>
          </div>
          <div class="info-text">${esc(pu.text.effectDesc || pu.text.shortDesc)}</div>
          ${pu.bought ? "" : `<button class="cta-buy" data-pupg="${esc(pu.id)}" ${pu.affordable ? "" : "disabled"} type="button">兌換永久傳承</button>`}
        </div>
      `
        )
        .join("")}
    `;

    this.el.sheetBody.querySelector("#btn-prestige-1")?.addEventListener("click", () => {
      const r = this.engine.doPrestige(1);
      if (r && r.ok) {
        this.viewEraOverride = null;
        this.closeSheet();
        this.showPrestigeCinematic(2, "1905｜改組紅磚改良糖廍", "茅草棚退場，紅磚砌起蒸汽鍋爐與歐式鐵磨，臺灣糖業邁入半機械化時代！");
      }
    });
    this.el.sheetBody.querySelector("#btn-prestige-2")?.addEventListener("click", () => {
      const r = this.engine.doPrestige(2);
      if (r && r.ok) {
        this.viewEraOverride = null;
        this.closeSheet();
        this.showPrestigeCinematic(3, "1908｜橋仔頭新式糖廠與五分車通車", "大煙囪升起白煙，762 毫米五分車滿載甘蔗奔馳於嘉南平原，邁向 1939 年史上最高產量！");
      }
    });
    for (const btn of this.el.sheetBody.querySelectorAll("[data-pupg]")) {
      btn.addEventListener("click", () => {
        const r = this.engine.buyPrestigeUpgrade(btn.dataset.pupg);
        if (r && r.ok) this._renderPrestigeSheet();
      });
    }
  }

  _renderCodexSheet() {
    const snap = this.lastSnap;
    if (!snap) return;
    this.el.sheetTitle.textContent = "糖業圖鑑與成就";
    const achUnlocked = snap.achievements.filter((a) => a.unlocked).length;

    const tabsHtml = `
      <div style="display:flex;gap:8px;">
        <button class="cta-secondary" id="sub-ach" style="${this.codexSubTab === "achievements" ? "background:var(--ink);color:#FAF3E3;" : ""}" type="button">成就（${achUnlocked}/${snap.achievements.length}）</button>
        <button class="cta-secondary" id="sub-codex" style="${this.codexSubTab === "codex" ? "background:var(--ink);color:#FAF3E3;" : ""}" type="button">臺灣糖史圖鑑（${GAME_CONTENT.codex.length}）</button>
      </div>
    `;

    let bodyHtml = "";
    if (this.codexSubTab === "achievements") {
      bodyHtml = snap.achievements
        .map(
          (a) => `
        <div class="list-card">
          <div class="list-card-top">
            <span class="list-card-title">${esc(a.text.name)}</span>
            <span class="tag-pill ${a.unlocked ? "done" : ""}">${a.unlocked ? "已達成 (+3%)" : "未解鎖"}</span>
          </div>
          <div class="info-text">${esc(a.text.shortDesc || a.text.conditionDesc || "")}</div>
        </div>
      `
        )
        .join("");
    } else {
      bodyHtml = GAME_CONTENT.codex
        .map(
          (c) => `
        <div class="list-card">
          <div class="list-card-top">
            <span class="list-card-title">${esc(c.name)}</span>
            <span class="tag-pill">${esc(c.type)}</span>
          </div>
          <div class="info-text">${esc(c.shortHistory)}</div>
          <div class="info-source">來源：${esc(formatSources(c.sources))}</div>
        </div>
      `
        )
        .join("");
    }

    this.el.sheetBody.innerHTML = tabsHtml + bodyHtml;
    this.el.sheetBody.querySelector("#sub-ach").addEventListener("click", () => {
      this.codexSubTab = "achievements";
      this._renderCodexSheet();
    });
    this.el.sheetBody.querySelector("#sub-codex").addEventListener("click", () => {
      this.codexSubTab = "codex";
      this._renderCodexSheet();
    });
  }

  _renderLedgerSheet() {
    this.el.sheetTitle.textContent = "糖郊總帳簿與設定";
    const wp = GAME_CONTENT.meta.whyPlay;
    const stats = this.world.getStats();

    this.el.sheetBody.innerHTML = `
      <div class="info-block">
        <div class="info-label">為什麼值得玩這款遊戲？</div>
        <div class="info-text"><strong>${esc(wp.headline)}</strong><br/>${esc(wp.pitch)}</div>
      </div>

      ${(wp.fiveAppeals || [])
        .map(
          (ap) => `
        <div class="list-card">
          <div class="list-card-title">${esc(ap.title)}</div>
          <div class="info-text">${esc(ap.description)}</div>
        </div>
      `
        )
        .join("")}

      <div class="info-block">
        <div class="info-label">存檔與備份碼（每 5 秒自動存檔）</div>
        <div style="display:flex;gap:8px;margin:8px 0;">
          <button class="cta-secondary" id="btn-export-save" type="button">匯出備份碼</button>
          <button class="cta-secondary" id="btn-import-save" type="button">匯入備份碼</button>
        </div>
        <textarea class="backup-textarea" id="backup-code-box" placeholder="按「匯出備份碼」產生代碼，或貼上代碼後按「匯入備份碼」"></textarea>
        <div id="backup-msg" class="info-source"></div>
      </div>

      <div class="info-block">
        <div class="info-label">效能狀態</div>
        <div class="info-text">FPS：${stats.fps} · 繪製呼叫：${stats.drawCalls} · 三角面數：${stats.triangles} · 省電模式：${stats.powerSave ? "開" : "關"}</div>
      </div>

      <div class="info-block">
        <div class="info-label">3D 模型與材質授權名單（Credits）</div>
        ${ASSET_CREDITS.map(
          (cr) => `<div class="info-source" style="margin-top:6px;">• <strong>${esc(cr.name)}</strong><br/>作者：${esc(cr.author)} ｜ 授權：${esc(cr.license)}</div>`
        ).join("")}
      </div>

      <button class="cta-seal" id="btn-reset-save" type="button">清除存檔重新開始</button>
    `;

    const box = this.el.sheetBody.querySelector("#backup-code-box");
    const msg = this.el.sheetBody.querySelector("#backup-msg");

    this.el.sheetBody.querySelector("#btn-export-save").addEventListener("click", () => {
      box.value = this.engine.exportBackup();
      msg.textContent = "已產生備份碼，請複製保存！";
    });
    this.el.sheetBody.querySelector("#btn-import-save").addEventListener("click", () => {
      const res = this.engine.importBackup(box.value.trim());
      msg.textContent = res.ok ? "備份碼匯入成功！" : `匯入失敗：${res.reason || "格式錯誤"}`;
    });
    this.el.sheetBody.querySelector("#btn-reset-save").addEventListener("click", () => {
      this.engine.resetSave();
      this.viewEraOverride = null;
      this.closeSheet();
    });
  }

  showEventModal(evt) {
    this.el.modalOverlay.classList.remove("hidden");
    this.el.modalCard.innerHTML = `
      <h2>${esc(evt.year ? evt.year + " 年｜" : "")}${esc(evt.text.name || evt.text.title)}</h2>
      <div class="info-text">${esc(evt.text.shortDesc || evt.text.narrative || "")}</div>
      ${(evt.options || [])
        .map(
          (opt, idx) => `
        <button class="cta-buy" data-ev-opt="${idx}" type="button">${esc(opt.label || opt.text?.name || "選擇方案 " + (idx + 1))}</button>
      `
        )
        .join("")}
    `;
    for (const b of this.el.modalCard.querySelectorAll("[data-ev-opt]")) {
      b.addEventListener("click", () => {
        this.engine.chooseEventOption(Number(b.dataset.evOpt));
        this.el.modalOverlay.classList.add("hidden");
      });
    }
  }

  showOfflineModal(report) {
    if (!report || report.elapsedSeconds < 10) return;
    this.el.modalOverlay.classList.remove("hidden");
    this.el.modalCard.innerHTML = `
      <h2>離線收益結算</h2>
      <div class="info-text">你離開了 <strong>${esc(formatDuration(report.elapsedSeconds))}</strong>，糖廍仍依 100% 效率持續運轉！</div>
      <div class="stat-grid">
        <div class="stat-box"><div class="stat-box-k">獲得銀元</div><div class="stat-box-v">+${formatNumber(report.gained?.silver || 0)}</div></div>
        <div class="stat-box"><div class="stat-box-k">產出赤糖</div><div class="stat-box-v">+${formatNumber(report.gained?.rawSugar || 0)}</div></div>
        <div class="stat-box"><div class="stat-box-k">產出白糖</div><div class="stat-box-v">+${formatNumber(report.gained?.whiteSugar || 0)}</div></div>
      </div>
      <button class="cta-seal" id="btn-close-offline" type="button">收入糖郊帳簿</button>
    `;
    this.el.modalCard.querySelector("#btn-close-offline").addEventListener("click", () => {
      this.el.modalOverlay.classList.add("hidden");
    });
  }

  _flashEraBanner(era) {
    let el = document.querySelector(".era-transition-banner");
    if (!el) { el = document.createElement("div"); el.className = "era-transition-banner"; document.body.appendChild(el); }
    const labels = { 1: ["1880–1904 · 第一時代", "清末舊式糖廍"], 2: ["1904–1915 · 第二時代", "紅磚改良糖廍"], 3: ["1915–1939 · 第三時代", "新式糖廠與五分車"] };
    const [sub, title] = labels[era] || labels[1];
    el.innerHTML = `<div class="etb-sub">${sub}</div><div class="etb-title">${title}</div>`;
    el.classList.add("show");
    clearTimeout(this._eraBannerTimer);
    this._eraBannerTimer = setTimeout(() => el.classList.remove("show"), 1800);
  }

  showPrestigeCinematic(era, title, desc) {
    this.world.setEra(era, true);
    this._flashEraBanner(era);
    this.el.modalOverlay.classList.remove("hidden");
    this.el.modalCard.innerHTML = `
      <h2>${esc(title)}</h2>
      <div class="info-text">${esc(desc)}</div>
      <button class="cta-seal" id="btn-close-cinematic" type="button">展開新時代</button>
    `;
    this.el.modalCard.querySelector("#btn-close-cinematic").addEventListener("click", () => {
      this.el.modalOverlay.classList.add("hidden");
    });
  }
}
