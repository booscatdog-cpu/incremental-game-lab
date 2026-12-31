/**
 * 原創「蔗節成長」主畫面（TechTreeView.js）
 * - 以臺灣甘蔗「一節一節向上抽高、節間抽葉」為原創視覺與成長隱喻（完全避開既有進化樹玩法）
 * - 每個「蔗節」對應一座糖廍建築，可持續點擊或長按連買升級；購買時甘蔗莖向上抽出新節並泛出金露光環
 * - 節間左右舒展的「蔗葉」對應工藝改良，解鎖與購買時葉片向外舒展
 * - 頂端預留第二時代（改良糖廍）、第三時代（蔗莖化作五分車鐵道延伸）與世代留種轉生剪影
 * - 未解鎖未來蔗節僅以朦朧半透明輪廓與「???」呈現（隱藏名稱）
 * - 全幅適配 412px 手機寬度（不裁切左緣）、支援上下捲動、長按連買，且點擊空白處或尚買不起的節點皆可壓榨甘蔗！
 */
import { formatNumber } from "../engine/format.js";

const STAGE_W = 388;
const STAGE_H = 880;
const STALK_X = 194;

// Vertical sugarcane stalk layout (bottom-up growth, all nodes cleanly inside [24..364] of 388px!)
const CANE_NODES = [
  { id: "root_land",           kind: "root",     x: STALK_X, y: 785, icon: "🌱", label: "開墾蔗園", sub: "蔗根・已萌芽", parent: null },
  { id: "cane_farmer",         kind: "building", x: STALK_X, y: 665, icon: "🎋", parent: "root_land" },
  { id: "upg_manual_ox_whip",   kind: "upgrade",  x: 76,      y: 625, icon: "🔪", parent: "cane_farmer", side: "left" },
  { id: "stone_mill",          kind: "building", x: STALK_X, y: 535, icon: "🐃", parent: "cane_farmer" },
  { id: "upg_three_oxen_shift", kind: "upgrade",  x: 312,     y: 495, icon: "⚙️", parent: "stone_mill", side: "right" },
  { id: "kongming_pots",       kind: "building", x: STALK_X, y: 405, icon: "🔥", parent: "stone_mill" },
  { id: "upg_fourth_pot_lime",   kind: "upgrade",  x: 76,      y: 365, icon: "🪵", parent: "kongming_pots", side: "left" },
  { id: "sugar_funnel",        kind: "building", x: STALK_X, y: 275, icon: "🏺", parent: "kongming_pots" },
  { id: "upg_wet_clay_bleach",    kind: "upgrade",  x: 312,     y: 235, icon: "🧱", parent: "sugar_funnel", side: "right" },
  { id: "upg_sugar_guild_contract",  kind: "upgrade",  x: 76,      y: 235, icon: "📜", parent: "sugar_funnel", side: "left" },
  // Reserved future stalk growth (Era 2, Era 3 transforming into 5-fen railway tracks, and Prestige seed-saving)
  { id: "era2_stub",           kind: "future",   x: STALK_X, y: 155, icon: "🏭", parent: "sugar_funnel", reqBuilding: "sugar_funnel", reqLv: 3, hint: "第二時代・改良糖廍" },
  { id: "era3_stub",           kind: "future",   x: STALK_X, y: 68,  icon: "🚂", parent: "era2_stub",    reqBuilding: "sugar_funnel", reqLv: 8, hint: "第三時代・五分車鐵道" },
  { id: "prestige_stub",       kind: "future",   x: 312,     y: 112, icon: "🌾", parent: "era2_stub",    reqBuilding: "sugar_funnel", reqLv: 5, hint: "世代留種・傳承" },
];

export class TechTreeView {
  constructor(container, engine, callbacks = {}) {
    this.container = container;
    this.engine = engine;
    this.cb = callbacks;
    this.visible = false;
    this.snap = null;
    this.seenUnlocked = new Set(["root_land"]);
    this.freshBranches = new Set();
    this._holdTimer = null;
    this._holdInterval = null;
    this._holdDidRepeat = false;
    this._lastRenderSig = "";

    this._buildDom();
  }

  _buildDom() {
    this.root = document.createElement("div");
    this.root.className = "cane-growth-screen";
    this.root.style.display = "none";
    this.root.innerHTML =
      '<div class="cane-scroll-wrap" id="cane-scroll-wrap">' +
      '  <div class="cane-hint-pill">點擊空白處壓榨甘蔗・購買蔗節往上抽高、抽芽展葉</div>' +
      '  <div class="cane-stage" id="cane-stage" style="width:' + STAGE_W + 'px;height:' + STAGE_H + 'px">' +
      '    <svg class="cane-svg" id="cane-svg" viewBox="0 0 ' + STAGE_W + ' ' + STAGE_H + '" width="' + STAGE_W + '" height="' + STAGE_H + '"></svg>' +
      '    <div class="cane-nodes" id="cane-nodes"></div>' +
      '  </div>' +
      '</div>';
    this.container.appendChild(this.root);

    this.$scrollWrap = this.root.querySelector("#cane-scroll-wrap");
    this.$stage = this.root.querySelector("#cane-stage");
    this.$svg = this.root.querySelector("#cane-svg");
    this.$nodes = this.root.querySelector("#cane-nodes");

    // Tap anywhere on empty background presses cane!
    let pStart = null;
    this.$scrollWrap.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".cane-node")) return;
      pStart = { x: e.clientX, y: e.clientY };
    });
    this.$scrollWrap.addEventListener("pointerup", (e) => {
      if (!pStart) return;
      const moved = Math.hypot(e.clientX - pStart.x, e.clientY - pStart.y);
      pStart = null;
      if (moved < 12 && !e.target.closest(".cane-node")) {
        this._spawnTapSpark(e.clientX, e.clientY);
        if (this.cb.onTapAnywhere) this.cb.onTapAnywhere({ x: e.clientX, y: e.clientY });
      }
    });
  }

  _stopHold() {
    if (this._holdTimer) { clearTimeout(this._holdTimer); this._holdTimer = null; }
    if (this._holdInterval) { clearInterval(this._holdInterval); this._holdInterval = null; }
  }

  _spawnTapSpark(cx, cy) {
    const sp = document.createElement("div");
    sp.className = "cane-tap-ripple";
    sp.style.left = cx + "px";
    sp.style.top = cy + "px";
    this.root.appendChild(sp);
    setTimeout(() => sp.remove(), 460);
  }

  setVisible(flag) {
    this.visible = Boolean(flag);
    this.root.style.display = this.visible ? "block" : "none";
    if (!this.visible) {
      this._stopHold();
    } else if (this.snap) {
      this._render();
      requestAnimationFrame(() => this._scrollToFrontier());
    }
  }

  hydrate(snap) {
    this.snap = snap;
    for (const n of CANE_NODES) {
      if (this._isNodeOwned(n, snap)) this.seenUnlocked.add(n.id);
    }
  }

  _scrollToFrontier() {
    if (!this.$scrollWrap || !this.snap) return;
    let targetY = 720;
    for (const n of CANE_NODES) {
      if (n.kind === "building" && !this._isNodeOwned(n, this.snap) && this._isParentOwned(n, this.snap)) {
        targetY = n.y;
        break;
      }
      if (n.kind === "building" && this._isNodeOwned(n, this.snap)) {
        targetY = Math.min(targetY, n.y);
      }
    }
    const wrapH = this.$scrollWrap.clientHeight || 620;
    const desired = Math.max(0, targetY - wrapH * 0.52);
    this.$scrollWrap.scrollTo({ top: desired, behavior: "smooth" });
  }

  _isNodeOwned(node, snap) {
    if (!snap) return false;
    if (node.kind === "root") return true;
    if (node.kind === "building") {
      const b = (snap.buildings || []).find((x) => x.id === node.id);
      return (b?.level || 0) > 0;
    }
    if (node.kind === "upgrade") {
      const u = (snap.upgrades || []).find((x) => x.id === node.id);
      return Boolean(u?.bought);
    }
    return false;
  }

  _isParentOwned(node, snap) {
    if (!node.parent) return true;
    const parent = CANE_NODES.find((x) => x.id === node.parent);
    return parent ? this._isNodeOwned(parent, snap) : false;
  }

  _isNodeReqMet(node, snap) {
    if (!node.reqBuilding) return true;
    const b = (snap?.buildings || []).find((x) => x.id === node.reqBuilding);
    return (b?.level || 0) >= (node.reqLv || 1);
  }

  update(snap) {
    this.snap = snap;
    if (!this.visible) return;
    this._render();
  }

  _render() {
    if (!this.snap) return;
    const snap = this.snap;
    const silverNow = (snap.resources || []).find((r) => r.id === "silver")?.amount || 0;
    const sigParts = [];
    for (const n of CANE_NODES) {
      if (n.kind === "building") {
        const b = (snap.buildings || []).find((x) => x.id === n.id);
        sigParts.push(n.id + ":" + (b?.level || 0) + ":" + (b?.affordable || silverNow >= (b?.cost || 1e99) ? 1 : 0));
      } else if (n.kind === "upgrade") {
        const u = (snap.upgrades || []).find((x) => x.id === n.id);
        sigParts.push(n.id + ":" + (u?.bought ? 2 : (u?.affordable || silverNow >= (u?.cost || 1e99) ? 1 : 0)));
      }
    }
    const sig = sigParts.join("|") + "|" + Array.from(this.freshBranches).join(",");
    if (sig === this._lastRenderSig && this.$nodes.children.length > 0) return;
    this._lastRenderSig = sig;
    const silver = (snap.resources || []).find((r) => r.id === "silver")?.amount || 0;

    // Determine visible joints & leaves (progressive reveal)
    const visibleMap = new Map();
    for (const n of CANE_NODES) {
      const owned = this._isNodeOwned(n, snap);
      const parentOwned = this._isParentOwned(n, snap);
      if (owned) {
        visibleMap.set(n.id, "owned");
      } else if (parentOwned) {
        if (n.kind === "future") {
          if (this._isNodeReqMet(n, snap)) visibleMap.set(n.id, "silhouette");
        } else if (n.kind === "upgrade") {
          const uSnap = (snap.upgrades || []).find((x) => x.id === n.id);
          visibleMap.set(n.id, uSnap ? "available" : "silhouette");
        } else {
          visibleMap.set(n.id, "available");
        }
      } else if (n.parent && visibleMap.get(n.parent) === "available" && n.kind === "building") {
        // One hazy silhouette joint ahead on the stalk (name hidden as ???)
        visibleMap.set(n.id, "silhouette");
      }
    }

    // Draw SVG sugarcane stalk segments, horizontal cane rings, railway-track top stub, and curved leaf stems!
    let svgHtml =
      '<defs>' +
      '  <linearGradient id="caneStalkGrad" x1="0%" y1="0%" x2="100%" y2="0%">' +
      '    <stop offset="0%" stop-color="#3E6B2E" />' +
      '    <stop offset="45%" stop-color="#87B855" />' +
      '    <stop offset="100%" stop-color="#4A7A34" />' +
      '  </linearGradient>' +
      '  <linearGradient id="caneAvailGrad" x1="0%" y1="0%" x2="100%" y2="0%">' +
      '    <stop offset="0%" stop-color="#8B6E35" />' +
      '    <stop offset="50%" stop-color="#E7C268" />' +
      '    <stop offset="100%" stop-color="#8B6E35" />' +
      '  </linearGradient>' +
      '</defs>';

    for (const n of CANE_NODES) {
      const vis = visibleMap.get(n.id);
      if (!vis || !n.parent) continue;
      const p = CANE_NODES.find((x) => x.id === n.parent);
      if (!p || !visibleMap.has(p.id)) continue;

      const isFresh = this.freshBranches.has(n.id);
      if (n.kind === "upgrade") {
        // Curved sugarcane leaf blade sprouting from the parent joint!
        const dir = n.side === "left" ? -1 : 1;
        const cpx = p.x + dir * 48;
        const cpy = p.y - 44;
        const cls =
          vis === "owned"
            ? "cane-leaf-stem owned" + (isFresh ? " cane-unfurl" : "")
            : "cane-leaf-stem available" + (isFresh ? " cane-unfurl" : "");
        svgHtml +=
          '<path class="' + cls + '" d="M ' + p.x + ' ' + (p.y - 6) +
          ' Q ' + cpx + ' ' + cpy + ' ' + n.x + ' ' + n.y + '" fill="none" />';
      } else if (n.id === "era3_stub") {
        // Top of stalk turning into a 5-fen railway line preview!
        svgHtml +=
          '<line class="cane-rail-stub" x1="' + (p.x - 7) + '" y1="' + p.y + '" x2="' + (n.x - 7) + '" y2="' + n.y + '" />' +
          '<line class="cane-rail-stub" x1="' + (p.x + 7) + '" y1="' + p.y + '" x2="' + (n.x + 7) + '" y2="' + n.y + '" />';
        for (let ty = n.y + 14; ty < p.y - 10; ty += 16) {
          svgHtml += '<line class="cane-rail-tie" x1="' + (p.x - 13) + '" y1="' + ty + '" x2="' + (p.x + 13) + '" y2="' + ty + '" />';
        }
      } else {
        // Vertical sugarcane internode segment with node wax rings!
        const segCls =
          vis === "owned"
            ? "cane-seg owned" + (isFresh ? " cane-grow-up" : "")
            : vis === "available"
            ? "cane-seg available" + (isFresh ? " cane-grow-up" : "")
            : "cane-seg silhouette";
        const stroke = vis === "owned" ? "url(#caneStalkGrad)" : vis === "available" ? "url(#caneAvailGrad)" : "rgba(180,210,150,0.22)";
        svgHtml +=
          '<line class="' + segCls + '" x1="' + p.x + '" y1="' + p.y + '" x2="' + n.x + '" y2="' + n.y +
          '" stroke="' + stroke + '" />';
        // Sugarcane joint ring halfway up the internode
        if (vis !== "silhouette") {
          const midY = (p.y + n.y) * 0.5;
          svgHtml += '<line class="cane-joint-ring" x1="' + (p.x - 11) + '" y1="' + midY + '" x2="' + (p.x + 11) + '" y2="' + midY + '" />';
        }
      }
    }
    this.$svg.innerHTML = svgHtml;

    // Render interactive cane joint & leaf nodes
    let nodesHtml = "";
    for (const n of CANE_NODES) {
      const vis = visibleMap.get(n.id);
      if (!vis) continue;

      let title = n.label || "???";
      let sub = n.sub || "";
      let badge = "";
      let affordable = false;
      let extraCls = vis;
      if (n.kind === "upgrade") extraCls += " is-leaf";
      if (n.kind === "building") extraCls += " is-joint";

      if (vis === "silhouette") {
        title = "???";
        sub = n.kind === "future" ? "未來的糖業章節" : "繼續抽高蔗節解鎖";
      } else if (n.kind === "building") {
        const b = (snap.buildings || []).find((x) => x.id === n.id);
        title = b?.text?.name || n.id;
        const lv = b?.level || 0;
        const cost = b?.cost || 0;
        affordable = Boolean(b?.affordable) || (silver >= cost && cost > 0);
        if (lv > 0) {
          badge = "Lv." + lv;
          sub = "長按連升 " + formatNumber(cost) + " 銀";
        } else {
          sub = "抽節 " + formatNumber(cost) + " 銀";
        }
        if (affordable) extraCls += " affordable";
      } else if (n.kind === "upgrade") {
        const u = (snap.upgrades || []).find((x) => x.id === n.id);
        title = u?.text?.name || n.id;
        const cost = u?.cost || 0;
        if (u?.bought) {
          badge = "已展葉";
          sub = "工藝生效";
        } else {
          affordable = Boolean(u?.affordable) || (silver >= cost && cost > 0);
          sub = formatNumber(cost) + " 銀元";
          if (affordable) extraCls += " affordable";
        }
      }

      if (this.freshBranches.has(n.id)) extraCls += " fresh-pop";

      nodesHtml +=
        '<button class="cane-node ' + extraCls + '" data-nid="' + n.id + '" data-kind="' + n.kind + '"' +
        ' style="left:' + n.x + 'px;top:' + n.y + 'px">' +
        '  <div class="cane-node-orb">' +
        '    <span class="cane-node-ico">' + (vis === "silhouette" ? "？" : n.icon) + '</span>' +
        (badge ? '<span class="cane-node-badge">' + badge + '</span>' : '') +
        '  </div>' +
        '  <div class="cane-node-lbl">' + title + '</div>' +
        (sub ? '<div class="cane-node-sub">' + sub + '</div>' : '') +
        '</button>';
    }
    this.$nodes.innerHTML = nodesHtml;

    // Bind tap + long-press repeat buy on nodes!
    this.$nodes.querySelectorAll(".cane-node").forEach((btn) => {
      const id = btn.dataset.nid;
      const kind = btn.dataset.kind;

      btn.addEventListener("pointerdown", (e) => {
        this._stopHold();
        this._holdDidRepeat = false;
        if (kind === "building") {
          const b = (this.snap?.buildings || []).find((x) => x.id === id);
          if (b && b.level > 0) {
            this._holdTimer = setTimeout(() => {
              this._holdDidRepeat = true;
              this._tryBuyBuilding(id, false);
              this._holdInterval = setInterval(() => {
                if (!this._tryBuyBuilding(id, false)) {
                  this._stopHold();
                }
              }, 130);
            }, 320);
          }
        }
      });

      const endHold = () => this._stopHold();
      btn.addEventListener("pointerup", endHold);
      btn.addEventListener("pointercancel", endHold);
      btn.addEventListener("pointerleave", endHold);

      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (this._holdDidRepeat) {
          this._holdDidRepeat = false;
          return;
        }
        this._handleNodeTap(id, kind, btn, { x: e.clientX, y: e.clientY });
      });
    });
  }

  _tryBuyBuilding(id, allowFirstUnlockCut = true) {
    const prevLv = ((this.snap?.buildings || []).find((x) => x.id === id)?.level) || 0;
    const res = this.engine.buyBuilding(id);
    const ok = typeof res === "boolean" ? res : Boolean(res && res.ok);
    if (!ok) return false;
    const nextSnap = this.engine.getSnapshot();
    const isFirst = prevLv === 0;
    if (isFirst) this._markNewlyRevealedChildren(id);
    this.update(nextSnap);
    if (this.cb.onPurchase) {
      this.cb.onPurchase({ kind: "building", id, firstUnlock: allowFirstUnlockCut && isFirst, snap: nextSnap });
    }
    return true;
  }

  _handleNodeTap(id, kind, btn, pos) {
    if (btn.classList.contains("silhouette") || kind === "future" || kind === "root") {
      // Tapping non-buyable / root / future nodes still presses cane!
      this._spawnTapSpark(pos.x, pos.y);
      if (this.cb.onTapAnywhere) this.cb.onTapAnywhere(pos);
      return;
    }

    if (kind === "building") {
      if (!this._tryBuyBuilding(id, true)) {
        // Not enough silver -> still press cane instead of blocking with a dead-end toast!
        this._spawnTapSpark(pos.x, pos.y);
        if (this.cb.onTapAnywhere) this.cb.onTapAnywhere(pos);
      }
      return;
    }

    if (kind === "upgrade") {
      const u = (this.snap?.upgrades || []).find((x) => x.id === id);
      if (u?.bought) {
        this._spawnTapSpark(pos.x, pos.y);
        if (this.cb.onTapAnywhere) this.cb.onTapAnywhere(pos);
        return;
      }
      const res = this.engine.buyUpgrade(id);
      const ok = typeof res === "boolean" ? res : Boolean(res && res.ok);
      if (ok) {
        const nextSnap = this.engine.getSnapshot();
        this.freshBranches.add(id);
        setTimeout(() => this.freshBranches.delete(id), 900);
        this.update(nextSnap);
        if (this.cb.onPurchase) {
          this.cb.onPurchase({ kind: "upgrade", id, firstUnlock: true, snap: nextSnap });
        }
      } else {
        // Unaffordable -> still press cane!
        this._spawnTapSpark(pos.x, pos.y);
        if (this.cb.onTapAnywhere) this.cb.onTapAnywhere(pos);
      }
    }
  }

  _markNewlyRevealedChildren(parentId) {
    for (const n of CANE_NODES) {
      if (n.parent === parentId) {
        this.freshBranches.add(n.id);
        setTimeout(() => this.freshBranches.delete(n.id), 1200);
      }
    }
  }
}
