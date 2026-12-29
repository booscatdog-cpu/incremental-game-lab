/**
 * Sprint 2 Photo-Accurate Custom GLB Generator for 《蔗煙五分車：臺灣糖業紀事》
 * Grounded in historical photographs from NTU Library Digital Collections & Wikimedia Commons:
 * - ntu_35293_tangbu.jpg / wiki_sugar_26_tangbu.jpg (舊式糖廍圓錐茅草棚)
 * - wiki_sugar_27.jpg (舊式糖蜜貯藏庫與糖漏)
 * - ntu_39643_cane_train.jpg / wiki_sugar_01.jpg / wiki_sugar_16.jpg (新式糖廠、雙煙囪與五分車)
 * - wiki_sugar_24.jpg (屏東製糖會社椰子樹大通)
 *
 * Every chimney carries an exact named anchor node ("chimney_tip", "chimney_tip_1", "chimney_tip_2")
 * so smoke particles ALWAYS spawn from the true flue mouth with zero roof leakage.
 * Water buffalo has articulated limb & head/tail pivots for true quadruped walking animation.
 */
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

// Polyfill FileReader for Node.js GLTFExporter binary export
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend({ target: this });
        if (this.onload) this.onload({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString("base64");
        this.result = "data:" + (blob.type || "application/octet-stream") + ";base64," + b64;
        if (this.onloadend) this.onloadend({ target: this });
        if (this.onload) this.onload({ target: this });
      });
    }
  };
}

const OUT_DIR = path.resolve("/workspace/incremental-game-lab/sugar-railway/public/models");
fs.mkdirSync(OUT_DIR, { recursive: true });

function makeMats() {
  return {
    thatch: new THREE.MeshStandardMaterial({ name: "pbr_thatch", color: 0xc9a96e, roughness: 0.94, metalness: 0.0 }),
    thatchDark: new THREE.MeshStandardMaterial({ name: "pbr_thatch_dark", color: 0xa4844e, roughness: 0.96, metalness: 0.0 }),
    bamboo: new THREE.MeshStandardMaterial({ name: "pbr_bamboo", color: 0x8e7c44, roughness: 0.78, metalness: 0.0 }),
    bambooGreen: new THREE.MeshStandardMaterial({ name: "mat_bamboo_green", color: 0x5c7f3b, roughness: 0.72, metalness: 0.0 }),
    wood: new THREE.MeshStandardMaterial({ name: "mat_wood", color: 0x6e4728, roughness: 0.86, metalness: 0.0 }),
    woodDark: new THREE.MeshStandardMaterial({ name: "mat_wood_dark", color: 0x462b16, roughness: 0.9, metalness: 0.0 }),
    stone: new THREE.MeshStandardMaterial({ name: "mat_stone", color: 0x9b9588, roughness: 0.9, metalness: 0.04 }),
    granite: new THREE.MeshStandardMaterial({ name: "mat_granite", color: 0x7d7a73, roughness: 0.86, metalness: 0.06 }),
    brick: new THREE.MeshStandardMaterial({ name: "pbr_brick", color: 0xa84832, roughness: 0.88, metalness: 0.0 }),
    brickDark: new THREE.MeshStandardMaterial({ name: "pbr_brick_dark", color: 0x7c3324, roughness: 0.92, metalness: 0.0 }),
    plaster: new THREE.MeshStandardMaterial({ name: "mat_plaster", color: 0xdfd3bc, roughness: 0.9, metalness: 0.0 }),
    clayTile: new THREE.MeshStandardMaterial({ name: "pbr_clay_tiles", color: 0xa54a2b, roughness: 0.84, metalness: 0.0 }),
    iron: new THREE.MeshStandardMaterial({ name: "mat_iron", color: 0x35393e, roughness: 0.45, metalness: 0.78 }),
    steel: new THREE.MeshStandardMaterial({ name: "mat_steel", color: 0x68727b, roughness: 0.42, metalness: 0.72 }),
    corrugated: new THREE.MeshStandardMaterial({ name: "pbr_corrugated", color: 0xb7bdc2, roughness: 0.54, metalness: 0.48 }),
    copper: new THREE.MeshStandardMaterial({ name: "mat_copper", color: 0xb86d35, roughness: 0.34, metalness: 0.82 }),
    terracotta: new THREE.MeshStandardMaterial({ name: "mat_terracotta", color: 0xba623a, roughness: 0.85, metalness: 0.0 }),
    syrup: new THREE.MeshStandardMaterial({ name: "mat_syrup", color: 0x7b3a0c, roughness: 0.2, metalness: 0.08 }),
    cane: new THREE.MeshStandardMaterial({ name: "mat_cane", color: 0x678f37, roughness: 0.72, metalness: 0.0 }),
    ember: new THREE.MeshStandardMaterial({
      name: "pbr_ember_glow",
      color: 0xff6b22,
      emissive: new THREE.Color(0xff5511),
      emissiveIntensity: 1.8,
      roughness: 0.5,
    }),
    windowWarm: new THREE.MeshStandardMaterial({
      name: "pbr_window_glow",
      color: 0xfff0c2,
      emissive: new THREE.Color(0xffbe55),
      emissiveIntensity: 0.65,
      roughness: 0.3,
    }),
    whiteBand: new THREE.MeshStandardMaterial({ name: "mat_white_band", color: 0xebe5d8, roughness: 0.8, metalness: 0.0 }),
    // Buffalo materials
    buffaloHide: new THREE.MeshStandardMaterial({ name: "mat_buffalo_hide", color: 0x454240, roughness: 0.9, metalness: 0.0 }),
    buffaloBelly: new THREE.MeshStandardMaterial({ name: "mat_buffalo_belly", color: 0x5c5753, roughness: 0.92, metalness: 0.0 }),
    buffaloHorn: new THREE.MeshStandardMaterial({ name: "mat_buffalo_horn", color: 0x2a2623, roughness: 0.6, metalness: 0.05 }),
    buffaloNose: new THREE.MeshStandardMaterial({ name: "mat_buffalo_nose", color: 0x2d2927, roughness: 0.5, metalness: 0.0 }),
    // Tree materials
    barkDark: new THREE.MeshStandardMaterial({ name: "mat_bark_dark", color: 0x523c28, roughness: 0.95, metalness: 0.0 }),
    barkGrey: new THREE.MeshStandardMaterial({ name: "mat_bark_grey", color: 0x6b5c49, roughness: 0.94, metalness: 0.0 }),
    palmBark: new THREE.MeshStandardMaterial({ name: "mat_palm_bark", color: 0x7d6850, roughness: 0.92, metalness: 0.0 }),
    leafDeep: new THREE.MeshStandardMaterial({ name: "mat_leaf_deep", color: 0x355c28, roughness: 0.85, metalness: 0.0 }),
    leafMid: new THREE.MeshStandardMaterial({ name: "mat_leaf_mid", color: 0x497632, roughness: 0.82, metalness: 0.0 }),
    leafBright: new THREE.MeshStandardMaterial({ name: "mat_leaf_bright", color: 0x64913c, roughness: 0.8, metalness: 0.0 }),
    leafPalm: new THREE.MeshStandardMaterial({ name: "mat_leaf_palm", color: 0x4d7c30, roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide }),
  };
}

function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], name = "") {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addAnchor(parent, name, pos) {
  const node = new THREE.Object3D();
  node.name = name;
  node.position.set(pos[0], pos[1], pos[2]);
  parent.add(node);
  return node;
}

// ============================================================
// 1. 舊式糖廍 (tangbu_mill.glb) — Photo-accurate conical thatched mill
//    Clearance: stone rollers r <= 1.15m, buffalo track r = 2.85m, posts r = 4.65m!
// ============================================================
function buildTangbuMill(M) {
  const g = new THREE.Group();
  g.name = "tangbu_mill";

  // Compacted circular earth & stone mill floor ring (r = 4.9m)
  addMesh(g, new THREE.CylinderGeometry(4.85, 5.0, 0.14, 36), M.stone, [0, 0.07, 0]);
  // Inner recessed beaten-earth buffalo track ring
  addMesh(g, new THREE.RingGeometry(2.15, 3.55, 36), M.thatchDark, [0, 0.145, 0], [-Math.PI / 2, 0, 0]);

  // Center raised stone pedestal for the twin granite rollers
  addMesh(g, new THREE.CylinderGeometry(1.18, 1.3, 0.34, 20), M.stone, [0, 0.24, 0]);

  // Twin vertical granite rollers (雙輪花崗岩石車) meshing side by side
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.44, 1.18, 18), M.granite, [-0.43, 0.96, 0], [0, 0, 0], [1, 1, 1], "stone_roller_active");
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.44, 1.18, 18), M.granite, [0.43, 0.96, 0], [0, 0, 0], [1, 1, 1], "stone_roller_passive");
  // Wooden top gear crowns (木齒輪)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    addMesh(g, new THREE.BoxGeometry(0.09, 0.16, 0.12), M.woodDark, [-0.43 + Math.cos(a) * 0.36, 1.62, Math.sin(a) * 0.36], [0, -a, 0]);
    addMesh(g, new THREE.BoxGeometry(0.09, 0.16, 0.12), M.woodDark, [0.43 + Math.cos(a + 0.3) * 0.36, 1.62, Math.sin(a + 0.3) * 0.36], [0, -(a + 0.3), 0]);
  }
  // Vertical wooden drive shaft rising from active roller to crossbeam
  addMesh(g, new THREE.CylinderGeometry(0.11, 0.12, 1.1, 10), M.wood, [-0.43, 2.05, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.09, 0.1, 0.7, 10), M.wood, [0.43, 1.9, 0]);

  // Heavy timber gantry frame (車架立柱與橫樑) straddling rollers (x = +-1.05, z = 0)
  addMesh(g, new THREE.BoxGeometry(0.18, 2.25, 0.18), M.woodDark, [-1.05, 1.25, 0]);
  addMesh(g, new THREE.BoxGeometry(0.18, 2.25, 0.18), M.woodDark, [1.05, 1.25, 0]);
  addMesh(g, new THREE.BoxGeometry(2.45, 0.2, 0.22), M.woodDark, [0, 2.25, 0]);

  // Bamboo cane-juice trough (竹筧) draining into buried collection vat (蔗汁桶)
  addMesh(g, new THREE.CylinderGeometry(0.07, 0.08, 1.7, 8), M.bamboo, [0, 0.44, 0.95], [Math.PI / 2 - 0.12, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.38, 0.34, 0.52, 14), M.wood, [0, 0.35, 1.65]);
  addMesh(g, new THREE.CylinderGeometry(0.33, 0.33, 0.04, 14), M.syrup, [0, 0.58, 1.65]);

  // 8 Perimeter Timber Support Posts at r = 4.55m (well outside the buffalo track r = 2.85m!)
  const postR = 4.55;
  const eaveY = 2.38;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * postR;
    const pz = Math.sin(a) * postR;
    addMesh(g, new THREE.CylinderGeometry(0.1, 0.12, eaveY, 10), M.wood, [px, eaveY / 2 + 0.1, pz]);
    // Diagonal bamboo knee-braces supporting ring beam
    const bx = Math.cos(a) * (postR - 0.25);
    const bz = Math.sin(a) * (postR - 0.25);
    addMesh(g, new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), M.bamboo, [bx, eaveY - 0.2, bz], [0, -a, 0.65]);
  }
  // Ring beam tying posts together
  addMesh(g, new THREE.TorusGeometry(postR, 0.09, 8, 32), M.woodDark, [0, eaveY + 0.08, 0], [Math.PI / 2, 0, 0]);

  // Photo-accurate Layered Conical Thatched Roof (照 ntu_35293 & wiki_sugar_26 圓錐茅草層疊屋頂!)
  // Open below y = 2.35 so the interior mill and walking buffalo are clearly visible!
  const tiers = [
    { rBot: 5.15, rTop: 4.15, h: 0.85, y: 2.65, mat: M.thatch },
    { rBot: 4.25, rTop: 3.15, h: 0.88, y: 3.42, mat: M.thatchDark },
    { rBot: 3.25, rTop: 2.05, h: 0.88, y: 4.20, mat: M.thatch },
    { rBot: 2.15, rTop: 0.95, h: 0.85, y: 4.96, mat: M.thatchDark },
    { rBot: 1.05, rTop: 0.12, h: 0.78, y: 5.66, mat: M.thatch },
  ];
  for (const t of tiers) {
    addMesh(g, new THREE.CylinderGeometry(t.rTop, t.rBot, t.h, 28, 1, false), t.mat, [0, t.y, 0]);
    // Horizontal bamboo binding hoop (竹箍) visible on historical photos!
    addMesh(g, new THREE.TorusGeometry((t.rBot + t.rTop) * 0.49, 0.045, 6, 28), M.bamboo, [0, t.y, 0], [Math.PI / 2, 0, 0]);
  }
  // Top finial spire (草尖) just like ntu_35293_tangbu.jpg
  addMesh(g, new THREE.CylinderGeometry(0.05, 0.14, 0.55, 10), M.bamboo, [0, 6.22, 0]);

  // Low bamboo woven windbreak wall along the back-north arc ONLY (leaving front 220 deg open for viewing)
  for (let i = 0; i < 14; i++) {
    const a = -Math.PI * 0.85 + (i / 13) * Math.PI * 0.7;
    const wx = Math.cos(a) * (postR + 0.05);
    const wz = Math.sin(a) * (postR + 0.05);
    addMesh(g, new THREE.BoxGeometry(0.68, 1.35, 0.1), M.bamboo, [wx, 0.78, wz], [0, -a + Math.PI / 2, 0]);
  }

  // Freshly cut sugarcane bundle pile outside front entrance (just like ntu_35293!)
  for (let i = 0; i < 7; i++) {
    addMesh(g, new THREE.CylinderGeometry(0.055, 0.06, 1.5, 6), M.cane,
      [-2.8 + (i % 4) * 0.18, 0.22 + Math.floor(i / 4) * 0.12, 4.55 + (i % 3) * 0.1],
      [Math.PI / 2, 0.35 + (i % 2) * 0.1, 0]);
  }

  return g;
}

// ============================================================
// 2. 臺灣水牛 (water_buffalo.glb) — Articulated rig facing +Z!
//    Pivots: leg_fl, leg_fr, leg_bl, leg_br, head_pivot, tail_pivot
// ============================================================
function buildWaterBuffalo(M) {
  const g = new THREE.Group();
  g.name = "water_buffalo";

  // Main barrel torso centered around y = 1.02, length along Z (-0.82..+0.82)
  const body = new THREE.Group();
  body.name = "body_root";
  body.position.set(0, 1.02, 0);
  g.add(body);

  // Ribcage & belly
  addMesh(body, new THREE.CapsuleGeometry(0.41, 0.92, 8, 14), M.buffaloHide, [0, 0.0, 0.02], [Math.PI / 2, 0, 0], [0.92, 1.0, 1.05]);
  // Muscular shoulder hump (水牛肩峰)
  addMesh(body, new THREE.SphereGeometry(0.38, 12, 10), M.buffaloHide, [0, 0.14, 0.42], [0, 0, 0], [0.92, 0.95, 1.05]);
  // Broad hindquarters
  addMesh(body, new THREE.SphereGeometry(0.36, 12, 10), M.buffaloHide, [0, 0.05, -0.48], [0, 0, 0], [0.95, 0.96, 1.0]);
  // Lighter underbelly
  addMesh(body, new THREE.SphereGeometry(0.34, 10, 8), M.buffaloBelly, [0, -0.14, 0.0], [0, 0, 0], [0.85, 0.72, 1.5]);

  // Curved wooden yoke (牛軛) resting on shoulders
  addMesh(body, new THREE.TorusGeometry(0.32, 0.065, 8, 14, Math.PI * 1.15), M.wood, [0, 0.25, 0.52], [0.25, 0, Math.PI * 0.92]);

  // Head & Neck pivot (at front of shoulders, z = +0.68)
  const headPivot = new THREE.Group();
  headPivot.name = "head_pivot";
  headPivot.position.set(0, 0.16, 0.68);
  body.add(headPivot);

  // Thick neck angled forward/slightly down (working posture!)
  addMesh(headPivot, new THREE.CylinderGeometry(0.22, 0.30, 0.46, 10), M.buffaloHide, [0, -0.02, 0.16], [1.15, 0, 0]);
  // Head skull
  addMesh(headPivot, new THREE.BoxGeometry(0.30, 0.28, 0.42), M.buffaloHide, [0, -0.06, 0.44], [0.28, 0, 0]);
  // Broad wet muzzle/snout
  addMesh(headPivot, new THREE.BoxGeometry(0.24, 0.18, 0.20), M.buffaloNose, [0, -0.14, 0.66], [0.25, 0, 0]);
  // Drooping ears
  addMesh(headPivot, new THREE.BoxGeometry(0.20, 0.07, 0.12), M.buffaloHide, [-0.20, 0.02, 0.34], [0, 0, -0.35]);
  addMesh(headPivot, new THREE.BoxGeometry(0.20, 0.07, 0.12), M.buffaloHide, [0.20, 0.02, 0.34], [0, 0, 0.35]);
  // Distinctive Taiwan Water Buffalo swept-back crescent horns (彎月角!)
  for (const side of [-1, 1]) {
    addMesh(headPivot, new THREE.CylinderGeometry(0.032, 0.052, 0.34, 8), M.buffaloHorn,
      [side * 0.22, 0.08, 0.30], [0.4, side * 0.35, -side * 1.15]);
    addMesh(headPivot, new THREE.CylinderGeometry(0.012, 0.032, 0.30, 8), M.buffaloHorn,
      [side * 0.38, 0.16, 0.14], [-0.5, side * 0.2, -side * 0.55]);
  }

  // Tail pivot (at rear z = -0.82)
  const tailPivot = new THREE.Group();
  tailPivot.name = "tail_pivot";
  tailPivot.position.set(0, 0.10, -0.80);
  body.add(tailPivot);
  addMesh(tailPivot, new THREE.CylinderGeometry(0.032, 0.022, 0.62, 6), M.buffaloHide, [0, -0.28, -0.06], [0.22, 0, 0]);
  addMesh(tailPivot, new THREE.ConeGeometry(0.055, 0.18, 6), M.buffaloHorn, [0, -0.60, -0.13], [Math.PI, 0, 0]);

  // Helper to build articulated leg with upper leg + knee pivot + lower leg + hoof
  function makeLeg(name, x, y, z) {
    const hip = new THREE.Group();
    hip.name = name;
    hip.position.set(x, y, z);
    body.add(hip);
    // Upper thigh/shoulder
    addMesh(hip, new THREE.CylinderGeometry(0.11, 0.085, 0.48, 8), M.buffaloHide, [0, -0.22, 0]);
    const knee = new THREE.Group();
    knee.name = name + "_knee";
    knee.position.set(0, -0.45, 0);
    hip.add(knee);
    // Lower shin
    addMesh(knee, new THREE.CylinderGeometry(0.072, 0.058, 0.42, 8), M.buffaloHide, [0, -0.20, 0]);
    // Cloven hoof touching y = 0 in world space (1.02 - 0.12 - 0.45 - 0.42 - 0.03 = 0.00!)
    addMesh(knee, new THREE.CylinderGeometry(0.065, 0.078, 0.09, 8), M.buffaloHorn, [0, -0.42, 0.02]);
    return hip;
  }

  makeLeg("leg_fl", -0.25, -0.12, 0.46);
  makeLeg("leg_fr", 0.25, -0.12, 0.46);
  makeLeg("leg_bl", -0.25, -0.12, -0.48);
  makeLeg("leg_br", 0.25, -0.12, -0.48);

  return g;
}

// ============================================================
// 3. 五口孔明鼎熬糖寮 (kongming_house.glb)
//    Brick hearth + 5 woks + clay-tile roof + exterior brick chimney with exact chimney_tip!
// ============================================================
function buildKongmingHouse(M) {
  const g = new THREE.Group();
  g.name = "kongming_house";

  // Solid stone plinth
  addMesh(g, new THREE.BoxGeometry(5.2, 0.22, 3.6), M.stone, [0, 0.11, 0]);

  // Back wall & side walls (red brick lower + lime plaster upper, authentic Taiwanese farmhouse!)
  addMesh(g, new THREE.BoxGeometry(4.9, 1.35, 0.24), M.brick, [0, 0.89, -1.55]);
  addMesh(g, new THREE.BoxGeometry(4.9, 0.95, 0.22), M.plaster, [0, 2.04, -1.55]);
  for (const sx of [-2.35, 2.35]) {
    addMesh(g, new THREE.BoxGeometry(0.24, 1.35, 3.2), M.brick, [sx, 0.89, 0]);
    addMesh(g, new THREE.BoxGeometry(0.22, 0.95, 3.2), M.plaster, [sx, 2.04, 0]);
  }
  // Front timber eaves columns (open front so player sees the 5 woks & glowing hearth!)
  for (const sx of [-2.35, -0.8, 0.8, 2.35]) {
    addMesh(g, new THREE.CylinderGeometry(0.09, 0.1, 2.25, 8), M.wood, [sx, 1.34, 1.52]);
  }
  // Front lintel beam
  addMesh(g, new THREE.BoxGeometry(5.0, 0.16, 0.16), M.woodDark, [0, 2.45, 1.52]);

  // Gable end triangles (front/back roof peaks)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.7, 0);
  gableShape.lineTo(1.7, 0);
  gableShape.lineTo(0, 1.25);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.2, bevelEnabled: false });
  addMesh(g, gableGeo, M.plaster, [-2.45, 2.5, 0], [0, Math.PI / 2, 0]);
  addMesh(g, gableGeo, M.plaster, [2.25, 2.5, 0], [0, Math.PI / 2, 0]);

  // Traditional red clay-tile dual-pitched gabled roof (紅瓦雙坡頂)
  addMesh(g, new THREE.BoxGeometry(5.5, 0.14, 2.4), M.clayTile, [0, 3.08, -0.92], [-0.58, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(5.5, 0.14, 2.4), M.clayTile, [0, 3.08, 0.92], [0.58, 0, 0]);
  // Ridge tile beam (屋脊)
  addMesh(g, new THREE.BoxGeometry(5.58, 0.2, 0.24), M.brickDark, [0, 3.74, 0]);

  // Long brick stove bench (灶台) inside with 5 graduated iron Kongming woks (五口孔明鼎)
  addMesh(g, new THREE.BoxGeometry(4.1, 0.86, 1.25), M.brick, [0, 0.65, -0.25]);
  for (let i = 0; i < 5; i++) {
    const wx = -1.6 + i * 0.8;
    const wr = 0.34 - i * 0.02;
    addMesh(g, new THREE.CylinderGeometry(wr, wr * 0.72, 0.22, 14), M.iron, [wx, 1.12, -0.25]);
    addMesh(g, new THREE.CylinderGeometry(wr * 0.86, wr * 0.86, 0.04, 14), M.syrup, [wx, 1.21, -0.25]);
  }
  // Glowing hearth firebox opening (灶口火光) at right-front end of stove
  addMesh(g, new THREE.BoxGeometry(0.66, 0.56, 0.18), M.brickDark, [1.55, 0.54, 0.42]);
  addMesh(g, new THREE.BoxGeometry(0.46, 0.38, 0.16), M.ember, [1.55, 0.50, 0.46]);

  // EXTERIOR Brick Chimney attached cleanly to the back-left outside wall (x = -2.85, z = -0.95)
  // Does NOT intersect the roof! Rises clearly above ridge to y = 5.45m!
  addMesh(g, new THREE.BoxGeometry(0.95, 1.6, 0.95), M.brick, [-2.85, 0.92, -0.95]);
  addMesh(g, new THREE.CylinderGeometry(0.32, 0.48, 3.85, 8), M.brick, [-2.85, 3.45, -0.95]);
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.36, 0.22, 8), M.brickDark, [-2.85, 5.42, -0.95]);
  addMesh(g, new THREE.CylinderGeometry(0.24, 0.24, 0.12, 8), M.iron, [-2.85, 5.52, -0.95]);
  // EXACT smoke emission anchor at the flue mouth!
  addAnchor(g, "chimney_tip", [-2.85, 5.62, -0.95]);

  // Bagasse (蔗渣) fuel pile beside stove
  addMesh(g, new THREE.DodecahedronGeometry(0.55, 1), M.thatchDark, [2.95, 0.38, 0.7], [0, 0.4, 0], [1.2, 0.65, 1.0]);

  return g;
}

// ============================================================
// 4. 糖間漏缽與糖蜜貯藏庫 (sugar_funnel_shed.glb) — Photo-accurate after wiki_sugar_27.jpg!
// ============================================================
function buildSugarFunnelShed(M) {
  const g = new THREE.Group();
  g.name = "sugar_funnel_shed";

  // Solid stone foundation pad
  addMesh(g, new THREE.BoxGeometry(4.6, 0.2, 3.1), M.stone, [0, 0.1, 0]);

  // Left half: Brick-pillar tiled-roof molasses vat shelter (照 wiki_sugar_27.jpg 左側大木桶棚!)
  for (const [px, pz] of [[-2.0, -1.2], [-2.0, 1.2], [-0.1, -1.2], [-0.1, 1.2]]) {
    addMesh(g, new THREE.BoxGeometry(0.32, 2.2, 0.32), M.brick, [px, 1.3, pz]);
  }
  addMesh(g, new THREE.BoxGeometry(2.3, 0.18, 0.18), M.woodDark, [-1.05, 2.38, 1.2]);
  addMesh(g, new THREE.BoxGeometry(2.3, 0.18, 0.18), M.woodDark, [-1.05, 2.38, -1.2]);
  // Gabled tile roof over vat shelter
  addMesh(g, new THREE.BoxGeometry(2.55, 0.12, 1.75), M.clayTile, [-1.05, 2.84, -0.68], [-0.46, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(2.55, 0.12, 1.75), M.clayTile, [-1.05, 2.84, 0.68], [0.46, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(2.6, 0.16, 0.2), M.brickDark, [-1.05, 3.24, 0]);

  // Giant wooden molasses vat bound with 4 bamboo hoops (照 wiki_sugar_27.jpg!)
  addMesh(g, new THREE.CylinderGeometry(0.76, 0.72, 1.65, 16), M.wood, [-1.05, 1.04, 0]);
  for (const hy of [0.45, 0.85, 1.25, 1.62]) {
    addMesh(g, new THREE.TorusGeometry(0.76, 0.04, 6, 18), M.bamboo, [-1.05, hy, 0], [Math.PI / 2, 0, 0]);
  }
  addMesh(g, new THREE.CylinderGeometry(0.71, 0.71, 0.04, 16), M.syrup, [-1.05, 1.85, 0]);

  // Right half: Low thatched drying lean-to (照 wiki_sugar_27.jpg 中央茅草棚!)
  for (const [px, pz] of [[0.15, -1.1], [2.05, -1.1], [2.05, 1.1]]) {
    addMesh(g, new THREE.CylinderGeometry(0.08, 0.09, 1.85, 8), M.bamboo, [px, 1.12, pz]);
  }
  addMesh(g, new THREE.BoxGeometry(2.35, 0.18, 2.65), M.thatch, [1.1, 2.08, 0], [0.16, 0, 0]);

  // Rows of conical terracotta 糖漏 (sugar funnels) & catch jars (漏罐) under & beside lean-to!
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const fx = 0.45 + c * 0.68;
      const fz = -0.45 + r * 0.85;
      addMesh(g, new THREE.CylinderGeometry(0.20, 0.18, 0.34, 12), M.terracotta, [fx, 0.37, fz]);
      addMesh(g, new THREE.ConeGeometry(0.23, 0.56, 12), M.terracotta, [fx, 0.78, fz], [Math.PI, 0, 0]);
      addMesh(g, new THREE.CylinderGeometry(0.21, 0.21, 0.04, 12), M.plaster, [fx, 1.05, fz]);
    }
  }

  return g;
}

// ============================================================
// 5. 蔗農與牛車 (cane_ox_cart.glb) — Heavy Taiwanese wooden-wheel cane cart
// ============================================================
function buildCaneOxCart(M) {
  const g = new THREE.Group();
  g.name = "cane_ox_cart";

  // Wooden chassis & two shafts
  addMesh(g, new THREE.BoxGeometry(1.5, 0.14, 2.4), M.wood, [0, 0.82, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.055, 0.06, 1.9, 8), M.woodDark, [-0.52, 0.82, 1.95], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.055, 0.06, 1.9, 8), M.woodDark, [0.52, 0.82, 1.95], [Math.PI / 2, 0, 0]);
  // Axle
  addMesh(g, new THREE.CylinderGeometry(0.07, 0.07, 2.05, 8), M.woodDark, [0, 0.72, 0], [0, 0, Math.PI / 2]);

  // Two large traditional spoked wooden wheels (r = 0.72m -> bottom touches y = 0!)
  for (const sx of [-0.92, 0.92]) {
    addMesh(g, new THREE.TorusGeometry(0.68, 0.065, 8, 20), M.woodDark, [sx, 0.72, 0], [0, Math.PI / 2, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.14, 0.14, 0.18, 10), M.wood, [sx, 0.72, 0], [0, 0, Math.PI / 2]);
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI;
      addMesh(g, new THREE.CylinderGeometry(0.032, 0.032, 1.32, 6), M.wood, [sx, 0.72, 0], [a, 0, 0]);
    }
  }

  // Bamboo side stakes
  for (const sx of [-0.72, 0.72]) {
    for (const sz of [-0.95, 0, 0.95]) {
      addMesh(g, new THREE.CylinderGeometry(0.035, 0.04, 0.95, 6), M.bamboo, [sx, 1.32, sz]);
    }
    addMesh(g, new THREE.BoxGeometry(0.06, 0.08, 2.2), M.bamboo, [sx, 1.55, 0]);
  }

  // Overflowing load of freshly harvested sugarcane stalks
  for (let i = 0; i < 14; i++) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    addMesh(g, new THREE.CylinderGeometry(0.055, 0.06, 2.5, 6), M.cane,
      [-0.48 + col * 0.24, 0.98 + row * 0.17, (i % 3 - 1) * 0.08],
      [Math.PI / 2, (i % 2 - 0.5) * 0.06, 0]);
  }

  return g;
}

// ============================================================
// 6. 第二時代：紅磚改良糖廍主廠 (improved_mill.glb)
//    Red-brick gabled hall, clerestory monitor, steel 3-roller crusher, tall brick chimney!
// ============================================================
function buildImprovedMill(M) {
  const g = new THREE.Group();
  g.name = "improved_mill";

  // Stone masonry plinth
  addMesh(g, new THREE.BoxGeometry(8.2, 0.34, 5.6), M.stone, [0, 0.17, 0]);

  // Main Red-Brick Factory Hall (紅磚廠房)
  addMesh(g, new THREE.BoxGeometry(7.6, 3.3, 4.8), M.brick, [0, 1.98, -0.2]);
  // Brick pilasters along front & back walls
  for (const px of [-3.65, -1.8, 0, 1.8, 3.65]) {
    addMesh(g, new THREE.BoxGeometry(0.32, 3.4, 0.18), M.brickDark, [px, 2.02, 2.22]);
    addMesh(g, new THREE.BoxGeometry(0.32, 3.4, 0.18), M.brickDark, [px, 2.02, -2.62]);
  }
  // Warm arched industrial windows
  for (const wx of [-2.7, -0.9, 0.9, 2.7]) {
    addMesh(g, new THREE.BoxGeometry(0.92, 1.25, 0.12), M.windowWarm, [wx, 2.15, 2.24]);
    addMesh(g, new THREE.BoxGeometry(0.92, 1.25, 0.12), M.windowWarm, [wx, 2.15, -2.64]);
  }

  // Dual-pitched clay-tile / corrugated roof + clerestory monitor (太子樓通風天窗)
  addMesh(g, new THREE.BoxGeometry(8.2, 0.16, 3.15), M.clayTile, [0, 4.35, -1.55], [-0.46, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(8.2, 0.16, 3.15), M.clayTile, [0, 4.35, 1.15], [0.46, 0, 0]);
  // Monitor roof
  addMesh(g, new THREE.BoxGeometry(5.6, 0.72, 1.35), M.brickDark, [0, 5.15, -0.2]);
  addMesh(g, new THREE.BoxGeometry(5.85, 0.12, 1.65), M.corrugated, [0, 5.58, -0.2]);

  // Open side veranda housing visible Iron 3-Roller Crusher & Flywheel (鐵製壓榨機與飛輪!)
  addMesh(g, new THREE.BoxGeometry(2.6, 0.14, 3.6), M.corrugated, [5.0, 2.85, 0.0], [0, 0, -0.22]);
  for (const vz of [-1.5, 1.5]) {
    addMesh(g, new THREE.BoxGeometry(0.18, 2.6, 0.18), M.iron, [6.1, 1.48, vz]);
  }
  addMesh(g, new THREE.BoxGeometry(1.9, 1.1, 1.5), M.iron, [4.8, 0.85, 0]);
  // Big cast-iron flywheel
  addMesh(g, new THREE.TorusGeometry(0.88, 0.09, 8, 20), M.steel, [4.8, 1.35, 0.92]);
  addMesh(g, new THREE.CylinderGeometry(0.14, 0.14, 0.3, 10), M.iron, [4.8, 1.35, 0.92], [Math.PI / 2, 0, 0]);

  // Tall Red-Brick Industrial Smokestack standing on brick pedestal at back-left (x = -4.85, z = -1.8)
  addMesh(g, new THREE.BoxGeometry(1.65, 2.3, 1.65), M.brickDark, [-4.85, 1.3, -1.8]);
  addMesh(g, new THREE.CylinderGeometry(0.46, 0.72, 7.2, 12), M.brick, [-4.85, 5.9, -1.8]);
  addMesh(g, new THREE.CylinderGeometry(0.56, 0.48, 0.32, 12), M.brickDark, [-4.85, 9.58, -1.8]);
  addMesh(g, new THREE.CylinderGeometry(0.36, 0.36, 0.14, 12), M.iron, [-4.85, 9.74, -1.8]);
  addAnchor(g, "chimney_tip", [-4.85, 9.86, -1.8]);

  return g;
}

// ============================================================
// 7. 第二時代：蒸汽鍋爐與分蜜機間 (steam_boiler_shed.glb)
// ============================================================
function buildSteamBoilerShed(M) {
  const g = new THREE.Group();
  g.name = "steam_boiler_shed";

  addMesh(g, new THREE.BoxGeometry(4.4, 0.24, 3.6), M.stone, [0, 0.12, 0]);
  addMesh(g, new THREE.BoxGeometry(4.0, 2.4, 3.2), M.brick, [0, 1.44, 0]);
  addMesh(g, new THREE.BoxGeometry(4.4, 0.14, 2.2), M.corrugated, [0, 3.05, -0.82], [-0.42, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(4.4, 0.14, 2.2), M.corrugated, [0, 3.05, 0.82], [0.42, 0, 0]);
  // Horizontal cylindrical steam boiler drum visible at side
  addMesh(g, new THREE.CylinderGeometry(0.68, 0.68, 2.6, 14), M.iron, [0, 1.35, 1.65], [0, 0, Math.PI / 2]);
  addMesh(g, new THREE.BoxGeometry(0.65, 0.55, 0.2), M.ember, [0, 0.85, 1.98]);
  // Secondary iron boiler stack
  addMesh(g, new THREE.CylinderGeometry(0.24, 0.32, 3.6, 10), M.iron, [1.55, 4.1, -0.6]);
  addAnchor(g, "chimney_tip", [1.55, 5.95, -0.6]);

  return g;
}

// ============================================================
// 8. 第二時代：紅磚砂糖倉庫 (improved_warehouse.glb)
// ============================================================
function buildImprovedWarehouse(M) {
  const g = new THREE.Group();
  g.name = "improved_warehouse";

  addMesh(g, new THREE.BoxGeometry(4.8, 0.26, 3.4), M.stone, [0, 0.13, 0]);
  addMesh(g, new THREE.BoxGeometry(4.4, 2.5, 3.0), M.brick, [0, 1.5, 0]);
  // Double wooden sliding cargo doors
  addMesh(g, new THREE.BoxGeometry(1.75, 2.0, 0.14), M.woodDark, [0, 1.26, 1.52]);
  // Clay tile roof
  addMesh(g, new THREE.BoxGeometry(4.85, 0.14, 2.1), M.clayTile, [0, 3.18, -0.78], [-0.45, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(4.85, 0.14, 2.1), M.clayTile, [0, 3.18, 0.78], [0.45, 0, 0]);
  // Stacked burlap sugar sacks on loading dock
  for (let i = 0; i < 6; i++) {
    addMesh(g, new THREE.BoxGeometry(0.55, 0.28, 0.38), M.thatch,
      [-1.3 + (i % 3) * 0.58, 0.4 + Math.floor(i / 3) * 0.28, 1.85]);
  }
  return g;
}

// ============================================================
// 9. 第三時代：新式糖廠 (modern_factory.glb)
//    Photo-accurate after ntu_39643_cane_train.jpg & wiki_sugar_16.jpg (阿緱/屏東製糖工場)!
//    Multi-bay gabled halls + open cane-unloading truss bay + TWIN tall banded smokestacks!
// ============================================================
function buildModernFactory(M) {
  const g = new THREE.Group();
  g.name = "modern_factory";

  // Heavy concrete & stone industrial platform
  addMesh(g, new THREE.BoxGeometry(11.6, 0.36, 7.0), M.stone, [0, 0.18, 0]);

  // Main Milling & Boiling Hall (corrugated steel + red brick base, like wiki_sugar_16.jpg)
  addMesh(g, new THREE.BoxGeometry(6.8, 1.6, 5.4), M.brick, [-1.4, 1.16, -0.3]);
  addMesh(g, new THREE.BoxGeometry(6.8, 3.1, 5.4), M.corrugated, [-1.4, 3.45, -0.3]);
  // Gabled steel roof + clerestory monitor
  addMesh(g, new THREE.BoxGeometry(7.2, 0.16, 3.6), M.corrugated, [-1.4, 5.75, -1.7], [-0.42, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(7.2, 0.16, 3.6), M.corrugated, [-1.4, 5.75, 1.1], [0.42, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(5.8, 0.8, 1.4), M.steel, [-1.4, 6.65, -0.3]);
  addMesh(g, new THREE.BoxGeometry(6.0, 0.14, 1.65), M.corrugated, [-1.4, 7.1, -0.3]);

  // Row of glowing industrial factory windows
  for (let i = 0; i < 5; i++) {
    addMesh(g, new THREE.BoxGeometry(0.85, 1.3, 0.14), M.windowWarm, [-3.8 + i * 1.2, 3.3, 2.42]);
  }

  // Right Wing: Open Steel-Truss Cane Unloading Shed (照 wiki_sugar_16.jpg & wiki_sugar_28.jpg!)
  addMesh(g, new THREE.BoxGeometry(4.2, 0.16, 3.1), M.corrugated, [4.0, 4.45, -1.35], [-0.4, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(4.2, 0.16, 3.1), M.corrugated, [4.0, 4.45, 1.05], [0.4, 0, 0]);
  for (const [sx, sz] of [[2.2, -2.5], [5.6, -2.5], [2.2, 2.2], [5.6, 2.2]]) {
    addMesh(g, new THREE.BoxGeometry(0.22, 3.6, 0.22), M.steel, [sx, 2.15, sz]);
  }
  // Sloped cane conveyor ramp inside unloading shed
  addMesh(g, new THREE.BoxGeometry(3.2, 0.22, 1.6), M.iron, [3.8, 1.5, -0.2], [0, 0, 0.35]);

  // TWIN Towering Smokestacks with iconic white top band (照 wiki_sugar_16.jpg & ntu_39643!)
  // Primary tall brick stack
  addMesh(g, new THREE.BoxGeometry(1.9, 2.6, 1.9), M.brickDark, [-3.8, 1.6, -3.5]);
  addMesh(g, new THREE.CylinderGeometry(0.55, 0.92, 9.6, 16), M.brick, [-3.8, 7.6, -3.5]);
  addMesh(g, new THREE.CylinderGeometry(0.60, 0.63, 0.55, 16), M.whiteBand, [-3.8, 11.4, -3.5]);
  addMesh(g, new THREE.CylinderGeometry(0.66, 0.56, 0.36, 16), M.brickDark, [-3.8, 12.5, -3.5]);
  addAnchor(g, "chimney_tip_1", [-3.8, 12.78, -3.5]);

  // Secondary steel/brick stack
  addMesh(g, new THREE.BoxGeometry(1.4, 2.0, 1.4), M.brickDark, [1.2, 1.3, -3.6]);
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.66, 7.8, 14), M.iron, [1.2, 6.1, -3.6]);
  addMesh(g, new THREE.CylinderGeometry(0.48, 0.44, 0.28, 14), M.steel, [1.2, 10.05, -3.6]);
  addAnchor(g, "chimney_tip_2", [1.2, 10.3, -3.6]);

  return g;
}

// ============================================================
// 10. 第三時代：酒精工場與糖蜜槽 (alcohol_plant.glb) — Photo-accurate after wiki_sugar_16 right side!
// ============================================================
function buildAlcoholPlant(M) {
  const g = new THREE.Group();
  g.name = "alcohol_plant";

  addMesh(g, new THREE.BoxGeometry(6.0, 0.3, 4.4), M.stone, [0, 0.15, 0]);
  // Red brick distillery hall
  addMesh(g, new THREE.BoxGeometry(3.4, 3.0, 3.6), M.brick, [-1.1, 1.8, 0]);
  addMesh(g, new THREE.BoxGeometry(3.7, 0.14, 2.4), M.clayTile, [-1.1, 3.85, -0.92], [-0.45, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(3.7, 0.14, 2.4), M.clayTile, [-1.1, 3.85, 0.92], [0.45, 0, 0]);
  // Copper distillation tower
  addMesh(g, new THREE.CylinderGeometry(0.55, 0.62, 4.6, 14), M.copper, [0.95, 2.6, -0.8]);
  addMesh(g, new THREE.SphereGeometry(0.55, 12, 10), M.copper, [0.95, 4.9, -0.8]);
  // Twin cylindrical steel molasses storage tanks (just like right edge of wiki_sugar_16.jpg!)
  addMesh(g, new THREE.CylinderGeometry(1.05, 1.05, 2.8, 18), M.steel, [1.85, 1.7, 0.85]);
  addMesh(g, new THREE.ConeGeometry(1.08, 0.45, 18), M.corrugated, [1.85, 3.3, 0.85]);
  // Small distillery stack
  addMesh(g, new THREE.CylinderGeometry(0.24, 0.34, 5.2, 10), M.brickDark, [-2.4, 4.0, -1.6]);
  addAnchor(g, "chimney_tip", [-2.4, 6.68, -1.6]);

  return g;
}

// ============================================================
// 11. 第三時代：木造五分車站 (sugar_station.glb)
// ============================================================
function buildSugarStation(M) {
  const g = new THREE.Group();
  g.name = "sugar_station";

  // Raised stone & timber platform
  addMesh(g, new THREE.BoxGeometry(5.2, 0.46, 3.2), M.stone, [0, 0.23, 0]);
  // Wooden Japanese-era station house
  addMesh(g, new THREE.BoxGeometry(4.0, 2.3, 2.1), M.wood, [0, 1.6, -0.35]);
  addMesh(g, new THREE.BoxGeometry(3.8, 1.0, 2.14), M.plaster, [0, 1.95, -0.35]);
  // Warm ticket window
  addMesh(g, new THREE.BoxGeometry(1.1, 0.9, 0.14), M.windowWarm, [0, 1.65, 0.72]);
  // Hipped clay-tile roof with wide veranda overhang
  addMesh(g, new THREE.BoxGeometry(4.9, 0.14, 2.1), M.clayTile, [0, 3.15, -0.95], [-0.42, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(4.9, 0.14, 2.5), M.clayTile, [0, 3.05, 0.65], [0.38, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(4.95, 0.18, 0.22), M.brickDark, [0, 3.55, -0.15]);
  // Veranda posts
  for (const px of [-2.1, -0.7, 0.7, 2.1]) {
    addMesh(g, new THREE.BoxGeometry(0.14, 2.25, 0.14), M.woodDark, [px, 1.58, 1.38]);
  }
  // Railway semaphore signal post beside platform (just like ntu_39643!)
  addMesh(g, new THREE.CylinderGeometry(0.06, 0.08, 4.4, 8), M.iron, [2.75, 2.2, 1.1]);
  addMesh(g, new THREE.CylinderGeometry(0.28, 0.28, 0.06, 14), M.brick, [2.75, 4.25, 1.1], [Math.PI / 2, 0, 0]);

  return g;
}

// ============================================================
// 12. AUTHENTIC SOUTHERN TAIWAN TREES (ZERO JELLY BLOBS!)
// ============================================================

// 臺灣老榕樹 (tree_banyan.glb): Buttressed trunk, spreading boughs, hanging aerial roots, layered canopy!
function buildTreeBanyan(M) {
  const g = new THREE.Group();
  g.name = "tree_banyan";

  // Flared buttress trunk
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.78, 2.4, 10), M.barkGrey, [0, 1.15, 0]);
  // 5 spreading primary boughs
  const boughs = [
    { ang: 0.2, tilt: 0.75, len: 2.6, y: 2.1, r: 0.22 },
    { ang: 1.45, tilt: 0.82, len: 2.4, y: 2.2, r: 0.20 },
    { ang: 2.7, tilt: 0.72, len: 2.7, y: 2.0, r: 0.22 },
    { ang: 3.95, tilt: 0.8, len: 2.5, y: 2.25, r: 0.20 },
    { ang: 5.2, tilt: 0.7, len: 2.3, y: 2.15, r: 0.19 },
  ];
  const leafMats = [M.leafDeep, M.leafMid, M.leafBright];
  let idx = 0;
  for (const b of boughs) {
    const bx = Math.cos(b.ang) * b.len * 0.45;
    const bz = Math.sin(b.ang) * b.len * 0.45;
    const br = new THREE.Group();
    br.position.set(0, b.y, 0);
    br.rotation.y = -b.ang;
    addMesh(br, new THREE.CylinderGeometry(b.r * 0.55, b.r, b.len, 8), M.barkGrey, [b.len * 0.45, b.len * 0.35, 0], [0, 0, -b.tilt]);
    g.add(br);

    // Hanging aerial roots (榕樹氣根!)
    const arx = Math.cos(b.ang) * (b.len * 0.65);
    const arz = Math.sin(b.ang) * (b.len * 0.65);
    addMesh(g, new THREE.CylinderGeometry(0.03, 0.035, 2.5, 5), M.barkGrey, [arx, 1.35, arz]);

    // Multi-layered flattened organic foliage clusters at branch tips (NOT single blobs!)
    const tipX = Math.cos(b.ang) * (b.len * 0.82);
    const tipZ = Math.sin(b.ang) * (b.len * 0.82);
    const tipY = b.y + b.len * 0.58;
    for (let k = 0; k < 4; k++) {
      const ka = b.ang + (k - 1.5) * 0.55;
      const ox = tipX + Math.cos(ka) * 0.72;
      const oz = tipZ + Math.sin(ka) * 0.72;
      const oy = tipY + (k % 2) * 0.38 - 0.15;
      addMesh(g, new THREE.SphereGeometry(0.95 + (k % 2) * 0.22, 10, 8), leafMats[(idx + k) % 3],
        [ox, oy, oz], [0, ka, 0], [1.28, 0.58, 1.15]);
    }
    idx++;
  }
  // Upper crown layers
  addMesh(g, new THREE.SphereGeometry(1.55, 12, 9), M.leafMid, [0, 4.35, 0], [0, 0, 0], [1.35, 0.55, 1.3]);
  addMesh(g, new THREE.SphereGeometry(1.15, 10, 8), M.leafBright, [0.35, 4.85, -0.25], [0, 0.5, 0], [1.25, 0.5, 1.2]);
  addMesh(g, new THREE.SphereGeometry(1.05, 10, 8), M.leafDeep, [-0.5, 4.55, 0.45], [0, 1.2, 0], [1.2, 0.52, 1.15]);

  return g;
}

// 南臺灣芒果樹 (tree_mango.glb): Stout dark trunk + dense layered umbrella crown
function buildTreeMango(M) {
  const g = new THREE.Group();
  g.name = "tree_mango";

  addMesh(g, new THREE.CylinderGeometry(0.28, 0.44, 2.3, 10), M.barkDark, [0, 1.15, 0]);
  const leafMats = [M.leafDeep, M.leafMid, M.leafBright];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const br = new THREE.Group();
    br.position.set(0, 2.0, 0);
    br.rotation.y = -a;
    addMesh(br, new THREE.CylinderGeometry(0.10, 0.17, 1.85, 7), M.barkDark, [0.55, 0.65, 0], [0, 0, -0.62]);
    g.add(br);

    const cx = Math.cos(a) * 1.15;
    const cz = Math.sin(a) * 1.15;
    for (let k = 0; k < 3; k++) {
      addMesh(g, new THREE.SphereGeometry(0.82 + (k % 2) * 0.15, 10, 8), leafMats[(i + k) % 3],
        [cx + (k - 1) * 0.45, 3.15 + (k % 2) * 0.45, cz + ((k + i) % 2 - 0.5) * 0.45],
        [0, a, 0], [1.18, 0.68, 1.12]);
    }
  }
  addMesh(g, new THREE.SphereGeometry(1.25, 10, 8), M.leafBright, [0, 4.15, 0], [0, 0, 0], [1.2, 0.68, 1.15]);

  return g;
}

// 檳榔／椰子樹 (tree_betel_palm.glb) — Photo-accurate after wiki_sugar_24.jpg!
function buildTreeBetelPalm(M) {
  const g = new THREE.Group();
  g.name = "tree_betel_palm";

  // Slender gently curved segmented trunk (7 segments)
  let cx = 0, cy = 0;
  for (let i = 0; i < 7; i++) {
    const h = 0.88;
    const rBot = 0.24 - i * 0.018;
    const rTop = 0.22 - i * 0.018;
    const lean = 0.05 + i * 0.015;
    addMesh(g, new THREE.CylinderGeometry(rTop, rBot, h + 0.04, 10), M.palmBark, [cx, cy + h / 2, 0], [0, 0, -lean]);
    cx += Math.sin(lean) * h;
    cy += Math.cos(lean) * h;
  }
  // Green crownshaft
  addMesh(g, new THREE.CylinderGeometry(0.13, 0.15, 0.65, 10), M.bambooGreen, [cx, cy + 0.3, 0]);
  const topY = cy + 0.6;

  // 12 Gracefully arched pinnate palm fronds (curved multi-segment leaf blades!)
  for (let f = 0; f < 12; f++) {
    const ang = (f / 12) * Math.PI * 2 + (f % 2) * 0.18;
    const elev = f % 2 === 0 ? 0.35 : 0.72;
    const frond = new THREE.Group();
    frond.position.set(cx, topY, 0);
    frond.rotation.y = ang;
    // 3 arching segments per frond
    addMesh(frond, new THREE.BoxGeometry(0.55, 0.04, 0.95), M.leafPalm, [0, 0.18 * elev, 0.48], [-0.32 * elev, 0, 0]);
    addMesh(frond, new THREE.BoxGeometry(0.68, 0.04, 1.05), M.leafMid, [0, 0.24 * elev - 0.12, 1.38], [0.28, 0, 0]);
    addMesh(frond, new THREE.ConeGeometry(0.32, 0.95, 4), M.leafBright, [0, 0.12 * elev - 0.56, 2.18], [Math.PI / 2 + 0.75, 0, 0], [1.0, 1.0, 0.14]);
    g.add(frond);
  }

  return g;
}

// 刺竹圍 (bamboo_cluster.glb) — Essential Southern Taiwan village windbreak!
function buildBambooCluster(M) {
  const g = new THREE.Group();
  g.name = "bamboo_cluster";

  const culmCount = 9;
  for (let i = 0; i < culmCount; i++) {
    const a = (i / culmCount) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.28 + (i % 3) * 0.18;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const h = 4.2 + (i % 3) * 0.85;
    const leanX = Math.cos(a) * 0.14;
    const leanZ = Math.sin(a) * 0.14;

    const culm = new THREE.Group();
    culm.position.set(bx, 0, bz);
    culm.rotation.set(leanZ, 0, -leanX);
    addMesh(culm, new THREE.CylinderGeometry(0.045, 0.072, h, 7), i % 2 === 0 ? M.bambooGreen : M.bamboo, [0, h / 2, 0]);
    // Delicate upper bamboo foliage sprays
    for (let k = 0; k < 3; k++) {
      const ly = h * (0.58 + k * 0.18);
      const la = a + k * 2.1;
      addMesh(culm, new THREE.SphereGeometry(0.48 - k * 0.06, 8, 6), k === 2 ? M.leafBright : M.leafMid,
        [Math.cos(la) * 0.35, ly, Math.sin(la) * 0.35], [0, la, 0], [1.35, 0.42, 0.9]);
    }
    g.add(culm);
  }
  return g;
}

const M = makeMats();
const builders = [
  ["tangbu_mill.glb", buildTangbuMill],
  ["water_buffalo.glb", buildWaterBuffalo],
  ["kongming_house.glb", buildKongmingHouse],
  ["sugar_funnel_shed.glb", buildSugarFunnelShed],
  ["cane_ox_cart.glb", buildCaneOxCart],
  ["improved_mill.glb", buildImprovedMill],
  ["steam_boiler_shed.glb", buildSteamBoilerShed],
  ["improved_warehouse.glb", buildImprovedWarehouse],
  ["modern_factory.glb", buildModernFactory],
  ["alcohol_plant.glb", buildAlcoholPlant],
  ["sugar_station.glb", buildSugarStation],
  ["tree_banyan.glb", buildTreeBanyan],
  ["tree_mango.glb", buildTreeMango],
  ["tree_betel_palm.glb", buildTreeBetelPalm],
  ["bamboo_cluster.glb", buildBambooCluster],
];

const exporter = new GLTFExporter();
for (const [filename, fn] of builders) {
  const root = fn(M);
  root.updateMatrixWorld(true);
  const glb = await new Promise((resolve, reject) => {
    exporter.parse(root, (res) => resolve(Buffer.from(res)), (err) => reject(err), { binary: true });
  });
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, glb);
  console.log(`Built ${filename} (${(glb.length / 1024).toFixed(1)} KB)`);
}
console.log("ALL 15 SPRINT-2 GLBs BUILT SUCCESSFULLY!");
