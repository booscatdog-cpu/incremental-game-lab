/**
 * 《蔗煙五分車》糖業發展樹（Cell to Singularity 風格演進樹）
 * - 初始僅顯示起點「開墾蔗園」，點擊背景任意處皆可壓榨賺取銀元
 * - 購買節點後樹枝發光向外延伸，揭露後續分支；未解鎖前置之節點僅顯示淡影「???」
 * - 建築節點首次解鎖時自動切入 2.5D 糖廍實景觀看地基升起與角色登場，之後可持續升級
 * - 預留第二時代（改良糖廍）、第三時代（五分車會社）與轉生（世代傳承）節點架構
 */

import { formatNumber } from "../engine/format.js";

export const TREE_NODES = [
  { id: "root_cane", kind: "root", x: 360, y: 840, icon: "🌱", name: "開墾蔗園", desc: "點擊畫面任意處壓榨甘蔗，累積創業銀元", parent: null },

  // Era 1 Main History Spine (Buildings)
  { id: "cane_farmer", kind: "building", x: 360, y: 690, icon: "🎋", parent: "root_cane" },
  { id: "stone_mill", kind: "building", x: 360, y: 530, icon: "🐃", parent: "cane_farmer" },
  { id: "kongming_pots", kind: "building", x: 360, y: 370, icon: "🔥", parent: "stone_mill" },
  { id: "sugar_funnel", kind: "building", x: 360, y: 210, icon: "🏺", parent: "kongming_pots" },

  // Era 1 Craft / Tech Side Branches (Upgrades)
  { id: "upg_manual_ox_whip", kind: "upgrade", x: 185, y: 630, icon: "🪢", parent: "cane_farmer" },
  { id: "upg_cane_bundle_cart", kind: "upgrade", x: 155, y: 520, icon: "🛞", parent: "upg_manual_ox_whip", reqBuilding: { id: "cane_farmer", lv: 8 } },
  { id: "upg_three_oxen_shift", kind: "upgrade", x: 535, y: 470, icon: "🐂", parent: "stone_mill", reqBuilding: { id: "stone_mill", lv: 2 } },
  { id: "upg_fourth_pot_lime", kind: "upgrade", x: 185, y: 320, icon: "🪨", parent: "kongming_pots", reqBuilding: { id: "kongming_pots", lv: 3 } },
  { id: "upg_wet_clay_bleach", kind: "upgrade", x: 185, y: 165, icon: "🥣", parent: "sugar_funnel", reqBuilding: { id: "sugar_funnel", lv: 2 } },
  { id: "upg_molasses_wine_pig", kind: "upgrade", x: 535, y: 165, icon: "🍶", parent: "sugar_funnel", reqBuilding: { id: "sugar_funnel", lv: 5 } },
  { id: "upg_sugar_guild_contract", kind: "upgrade", x: 555, y: 70, icon: "📜", parent: "upg_molasses_wine_pig" },

  // Reserved Architecture for Era 2, Era 3 & Prestige (shown only as faint silhouettes once Era 1 nears completion)
  { id: "era2_stub", kind: "future", x: 360, y: 75, icon: "🏭", name: "改良糖廍", desc: "第二時代（即將開放）", parent: "sugar_funnel" },
  { id: "era3_stub", kind: "future", x: 255, y: -45, icon: "🚂", name: "五分車會社", desc: "第三時代（即將開放）", parent: "era2_stub" },
  { id: "prestige_stub", kind: "future", x: 465, y: -45, icon: "✨", name: "世代傳承", desc: "轉生永久加成（即將開放）", parent: "era2_stub" },
];

export class TechTreeView {
  constructor(container, engine, callbacks = {}) {
    this.container = container;
    this.engine = engine;
    this.cb = callbacks;
    this.snap = null;
    this.visible = false;
    this.knownUnlocked = new Set(["root_cane"]);
    this.newlyRevealed = new Set();

    // Camera pan state in tree-canvas coords (720 x 980 virtual space)
    this.panX = 0;
    this.panY = -120;
    this.dragging = false;
    this.moved = false;
    this.dragStart = { x: 0, y: 0, px: 0, py: 0 };

    this._buildDom();
  }

  _buildDom() {
    this.$el = document.createElement("div");
    this.$el.className = "tech-tree-screen";
    this.$el.innerHTML = [
      '<div class="tree-bg-glow"></div>',
      '<div class="tree-hint" id="tree-hint">點擊空白處壓榨甘蔗賺銀元・點擊發光節點拓展糖業史</div>',
      '<div class="tree-viewport" id="tree-viewport">',
      '  <div class="tree-stage" id="tree-stage">',
      '    <svg class="tree-svg" id="tree-svg" viewBox="0 -100 720 1040" width="720" height="1040"></svg>',
      '    <div class="tree-nodes" id="tree-nodes"></div>',
      '  </div>',
      '</div>',
    ].join("\n");
    this.container.appendChild(this.$el);

    this.$viewport = this.$el.querySelector("#tree-viewport");
    this.$stage = this.$el.querySelector("#tree-stage");
    this.$svg = this.$el.querySelector("#tree-svg");
    this.$nodes = this.$el.querySelector("#tree-nodes");
    this.$hint = this.$el.querySelector("#tree-hint");

    // Pan & Tap-anywhere-to-earn on viewport
    this.$viewport.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".tree-node")) return;
      this.dragging = true;
      this.moved = false;
      this.dragStart = { x: e.clientX, y: e.clientY, px: this.panX, py: this.panY };
    });
    window.addEventListener("pointermove", (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      if (Math.hypot(dx, dy) > 8) this.moved = true;
      this.panX = Math.max(-220, Math.min(220, this.dragStart.px + dx));
      this.panY = Math.max(-340, Math.min(260, this.dragStart.py + dy));
      this._applyTransform();
    });
    window.addEventListener("pointerup", (e) => {
      if (!this.dragging) return;
      const wasMoved = this.moved;
      this.dragging = false;
      if (!wasMoved && this.visible && !e.target.closest(".tree-node")) {
        if (this.cb.onTapAnywhere) {
          this.cb.onTapAnywhere({ x: e.clientX, y: e.clientY });
        }
        this._spawnTreeTapSpark(e.clientX, e.clientY);
      }
    });
  }

  _spawnTreeTapSpark(cx, cy) {
    const ring = document.createElement("div");
    ring.className = "tree-tap-ring";
    ring.style.left = cx + "px";
    ring.style.top = cy + "px";
    this.$el.appendChild(ring);
    setTimeout(() => ring.remove(), 520);
  }

  setVisible(flag) {
    this.visible = !!flag;
    this.$el.classList.toggle("active", this.visible);
    if (this.visible) {
      this._centerOnFrontier();
      this._render();
    }
  }

  hydrate(snap) {
    this.snap = snap;
    this.knownUnlocked.clear();
    this.knownUnlocked.add("root_cane");
    for (const n of TREE_NODES) {
      if (this._isNodeOwned(n, snap)) this.knownUnlocked.add(n.id);
    }
  }

  _centerOnFrontier() {
    const vw = this.$viewport.clientWidth || window.innerWidth || 412;
    const vh = this.$viewport.clientHeight || window.innerHeight || 915;
    // Find highest owned node Y so player always sees the active growing frontier
    let minOwnedY = 840;
    if (this.snap) {
      for (const n of TREE_NODES) {
        if (this._isNodeOwned(n, this.snap) && n.y < minOwnedY) {
          minOwnedY = n.y;
        }
      }
    }
    const targetY = Math.max(160, minOwnedY - 70);
    this.panX = vw * 0.5 - 360;
    this.panY = vh * 0.52 - (targetY + 100);
    this._applyTransform();
  }

  _applyTransform() {
    this.$stage.style.transform = `translate3d(${this.panX.toFixed(1)}px, ${this.panY.toFixed(1)}px, 0)`;
  }

  _isNodeOwned(node, snap) {
    if (!snap) return node.kind === "root";
    if (node.kind === "root") return true;
    if (node.kind === "building") {
      const b = (snap.buildings || []).find((x) => x.id === node.id);
      return !!(b && b.level > 0);
    }
    if (node.kind === "upgrade") {
      const u = (snap.upgrades || []).find((x) => x.id === node.id);
      return !!(u && u.bought);
    }
    return false;
  }

  _isParentOwned(node, snap) {
    if (!node.parent) return true;
    const parent = TREE_NODES.find((x) => x.id === node.parent);
    return parent ? this._isNodeOwned(parent, snap) : false;
  }

  _isNodeReqMet(node, snap) {
    if (!this._isParentOwned(node, snap)) return false;
    if (node.reqBuilding) {
      const b = (snap.buildings || []).find((x) => x.id === node.reqBuilding.id);
      if (!b || b.level < node.reqBuilding.lv) return false;
    }
    return true;
  }

  update(snap) {
    this.snap = snap;
    if (!this.visible) return;
    this._render();
  }

  _render() {
    const snap = this.snap;
    if (!snap) return;
    const silver = (snap.resources || []).find((r) => r.id === "silver")?.amount || 0;

    // Determine visible nodes (owned OR direct child of an owned node)
    const visibleNodes = TREE_NODES.filter((n) => this._isNodeOwned(n, snap) || this._isParentOwned(n, snap));

    // Build SVG Bezier branches
    let svgHtml = "";
    for (const n of visibleNodes) {
      if (!n.parent) continue;
      const p = TREE_NODES.find((x) => x.id === n.parent);
      if (!p) continue;
      const owned = this._isNodeOwned(n, snap);
      const reqMet = this._isNodeReqMet(n, snap);
      const isNew = this.newlyRevealed.has(n.id);
      const x1 = p.x, y1 = p.y;
      const x2 = n.x, y2 = n.y;
      const midY = (y1 + y2) * 0.5;
      const cls = owned
        ? "tree-branch owned"
        : (reqMet && n.kind !== "future" ? "tree-branch available" : "tree-branch locked");
      svgHtml += `<path class="${cls}${isNew ? " growing" : ""}" d="M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}" />`;
    }
    this.$svg.innerHTML = svgHtml;

    // Build interactive HTML node cards
    let nodesHtml = "";
    for (const n of visibleNodes) {
      const owned = this._isNodeOwned(n, snap);
      const reqMet = this._isNodeReqMet(n, snap);
      const isNew = this.newlyRevealed.has(n.id);

      let title = "???";
      let sub = "條件未達成";
      let cost = 0;
      let canBuy = false;
      let lvBadge = "";

      if (n.kind === "root") {
        title = n.name;
        sub = "起點・已開墾";
      } else if (n.kind === "building") {
        const b = (snap.buildings || []).find((x) => x.id === n.id);
        if (b) {
          cost = b.cost || 0;
          if (owned) {
            title = b.text?.name || n.id;
            lvBadge = `<span class="tn-lv">Lv.${b.level}</span>`;
            sub = `升級 ${formatNumber(cost)} 銀元`;
            canBuy = silver >= cost;
          } else if (reqMet) {
            title = b.text?.name || n.id;
            sub = `解鎖 ${formatNumber(cost)} 銀元`;
            canBuy = silver >= cost;
          } else {
            title = "???";
            sub = "尚待探索";
          }
        }
      } else if (n.kind === "upgrade") {
        const u = (snap.upgrades || []).find((x) => x.id === n.id);
        if (u) {
          cost = u.cost || 0;
          if (owned) {
            title = u.text?.name || n.id;
            lvBadge = '<span class="tn-lv done">✓</span>';
            sub = "已習得";
          } else if (reqMet) {
            title = u.text?.name || n.id;
            sub = `${formatNumber(cost)} 銀元`;
            canBuy = silver >= cost;
          } else {
            title = "???";
            sub = n.reqBuilding ? `需前置達 Lv.${n.reqBuilding.lv}` : "尚待探索";
          }
        }
      } else if (n.kind === "future") {
        title = "???";
        sub = "未來時代預留";
      }

      const stateCls = owned
        ? (canBuy ? "owned can-buy" : "owned")
        : (reqMet && n.kind !== "future" ? (canBuy ? "unlocked can-buy" : "unlocked") : "silhouette");

      // Position in stage (stage top is y=-100 -> offset +100)
      const left = n.x;
      const top = n.y + 100;

      nodesHtml += `
        <button class="tree-node ${stateCls}${isNew ? " pop-reveal" : ""}" data-id="${n.id}" data-kind="${n.kind}" style="left:${left}px;top:${top}px">
          <div class="tn-orb">${stateCls === "silhouette" ? "？" : n.icon}${lvBadge}</div>
          <div class="tn-label">${title}</div>
          <div class="tn-sub">${sub}</div>
        </button>`;
    }
    this.$nodes.innerHTML = nodesHtml;

    // Bind node taps
    this.$nodes.querySelectorAll(".tree-node").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const kind = btn.dataset.kind;
        this._handleNodeTap(id, kind, btn);
      });
    });
  }

  _handleNodeTap(id, kind, btn) {
    const snap = this.snap;
    if (!snap) return;
    if (kind === "root") {
      const r = btn.getBoundingClientRect();
      if (this.cb.onTapAnywhere) this.cb.onTapAnywhere({ x: r.left + r.width * 0.5, y: r.top });
      return;
    }
    if (kind === "future") {
      if (this.cb.onToast) this.cb.onToast("後續時代與轉生架構已預留，敬請期待！");
      return;
    }
    const node = TREE_NODES.find((x) => x.id === id);
    if (!node || !this._isNodeReqMet(node, snap)) {
      if (this.cb.onToast) this.cb.onToast("請先完成前置節點以揭露此分支");
      return;
    }

    if (kind === "building") {
      const prevLv = (snap.buildings || []).find((x) => x.id === id)?.level || 0;
      const res = this.engine.buyBuilding(id, 1);
      const ok = typeof res === "boolean" ? res : Boolean(res && res.ok);
      if (ok) {
        const nextSnap = this.engine.getSnapshot();
        this._markNewlyRevealedChildren(id);
        if (this.cb.onPurchase) this.cb.onPurchase({ kind: "building", id, firstUnlock: prevLv === 0, snap: nextSnap });
      } else if (this.cb.onToast) {
        this.cb.onToast("銀元尚不足，點擊空白處壓榨甘蔗吧！");
      }
    } else if (kind === "upgrade") {
      const u = (snap.upgrades || []).find((x) => x.id === id);
      if (u?.bought) return;
      const res = this.engine.buyUpgrade(id);
      const ok = typeof res === "boolean" ? res : Boolean(res && res.ok);
      if (ok) {
        const nextSnap = this.engine.getSnapshot();
        this._markNewlyRevealedChildren(id);
        if (this.cb.onPurchase) this.cb.onPurchase({ kind: "upgrade", id, firstUnlock: true, snap: nextSnap });
      } else if (this.cb.onToast) {
        this.cb.onToast("銀元尚不足，點擊空白處壓榨甘蔗吧！");
      }
    }
  }

  _markNewlyRevealedChildren(parentId) {
    for (const child of TREE_NODES) {
      if (child.parent === parentId) {
        this.newlyRevealed.add(child.id);
        setTimeout(() => this.newlyRevealed.delete(child.id), 1200);
      }
    }
  }
}
