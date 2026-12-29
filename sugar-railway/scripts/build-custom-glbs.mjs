import fs from "fs";
import path from "path";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

// Polyfill FileReader for Node.js GLTFExporter binary mode
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend();
        else if (this.onload) this.onload();
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString("base64");
        this.result = "data:" + (blob.type || "application/octet-stream") + ";base64," + b64;
        if (this.onloadend) this.onloadend();
        else if (this.onload) this.onload();
      });
    }
  };
}

const OUT_DIR = path.resolve("public/models");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Named semantic PBR materials — SugarWorld3D binds Poly Haven CC0 textures by material.name!
function makeMats() {
  return {
    thatch: new THREE.MeshStandardMaterial({ name: "pbr_thatch", color: 0xd9b87a, roughness: 0.92, metalness: 0.0 }),
    wood: new THREE.MeshStandardMaterial({ name: "pbr_wood", color: 0x7a5133, roughness: 0.85, metalness: 0.02 }),
    woodDark: new THREE.MeshStandardMaterial({ name: "pbr_wood_dark", color: 0x4b311e, roughness: 0.88, metalness: 0.02 }),
    bamboo: new THREE.MeshStandardMaterial({ name: "pbr_bamboo", color: 0xb99c58, roughness: 0.75, metalness: 0.0 }),
    brick: new THREE.MeshStandardMaterial({ name: "pbr_brick", color: 0xa94a36, roughness: 0.86, metalness: 0.03 }),
    clayTiles: new THREE.MeshStandardMaterial({ name: "pbr_clay_tiles", color: 0x8f3e2d, roughness: 0.78, metalness: 0.04 }),
    corrugated: new THREE.MeshStandardMaterial({ name: "pbr_corrugated", color: 0x5c6873, roughness: 0.55, metalness: 0.55 }),
    stone: new THREE.MeshStandardMaterial({ name: "pbr_stone", color: 0x8c877c, roughness: 0.9, metalness: 0.02 }),
    mud: new THREE.MeshStandardMaterial({ name: "pbr_mud", color: 0x9b7c54, roughness: 0.95, metalness: 0.0 }),
    iron: new THREE.MeshStandardMaterial({ name: "pbr_iron", color: 0x2f3338, roughness: 0.45, metalness: 0.82 }),
    brass: new THREE.MeshStandardMaterial({ name: "pbr_brass", color: 0xc5933a, roughness: 0.32, metalness: 0.85 }),
    terracotta: new THREE.MeshStandardMaterial({ name: "pbr_terracotta", color: 0xb85a38, roughness: 0.82, metalness: 0.02 }),
    ceramic: new THREE.MeshStandardMaterial({ name: "pbr_ceramic", color: 0x4d3426, roughness: 0.35, metalness: 0.08 }),
    sugarWhite: new THREE.MeshStandardMaterial({ name: "pbr_sugar_white", color: 0xf4ece0, roughness: 0.7, metalness: 0.0 }),
    syrup: new THREE.MeshStandardMaterial({ name: "pbr_syrup", color: 0x8b3e0d, roughness: 0.18, metalness: 0.05 }),
    cane: new THREE.MeshStandardMaterial({ name: "pbr_cane", color: 0x5f8b38, roughness: 0.65, metalness: 0.0 }),
    emberGlow: new THREE.MeshStandardMaterial({ name: "pbr_ember_glow", color: 0xff6b22, emissive: 0xff4500, emissiveIntensity: 2.2, roughness: 0.4 }),
    lanternGlow: new THREE.MeshStandardMaterial({ name: "pbr_lantern_glow", color: 0xd93829, emissive: 0xff7b33, emissiveIntensity: 1.1, roughness: 0.5 }),
    windowGlow: new THREE.MeshStandardMaterial({ name: "pbr_window_glow", color: 0xf7d88b, emissive: 0xffb84d, emissiveIntensity: 0.8, roughness: 0.2, metalness: 0.1 }),
    plaster: new THREE.MeshStandardMaterial({ name: "pbr_plaster", color: 0xe6dac4, roughness: 0.88, metalness: 0.0 }),
  };
}

function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  parent.add(m);
  return m;
}

// 1. 清代圓頂茅草石車糖廍 (tangbu_mill.glb)
function buildTangbuMill(M) {
  const g = new THREE.Group();
  g.name = "tangbu_mill";

  // Circular packed-earth ox track & stone plinth
  addMesh(g, new THREE.CylinderGeometry(3.55, 3.75, 0.18, 32), M.mud, [0, 0.09, 0]);
  addMesh(g, new THREE.CylinderGeometry(1.55, 1.72, 0.34, 24), M.stone, [0, 0.24, 0]);

  // 12 perimeter timber posts + horizontal tie beams + eaves ring
  const postR = 2.65;
  const postH = 2.15;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = Math.cos(a) * postR;
    const z = Math.sin(a) * postR;
    // Leave entrance gap at front-left (i === 2, 3) slightly wider visually by skipping crossbar
    addMesh(g, new THREE.CylinderGeometry(0.085, 0.105, postH, 8), M.woodDark, [x, 0.18 + postH / 2, z]);
    // Diagonal rafter up to center peak
    const rafterLen = 2.75;
    const rafter = addMesh(g, new THREE.CylinderGeometry(0.042, 0.052, rafterLen, 6), M.bamboo, [x * 0.50, 2.65, z * 0.50]);
    rafter.lookAt(0, 3.65, 0);
    rafter.rotateX(Math.PI / 2);
  }
  // Wooden ring beam at eaves
  addMesh(g, new THREE.TorusGeometry(postR, 0.09, 8, 24), M.wood, [0, 2.28, 0], [Math.PI / 2, 0, 0]);

  // Graceful concave conical thatched roof using LatheGeometry (layered double eaves!)
  const roofPts = [
    new THREE.Vector2(3.35, 2.02),
    new THREE.Vector2(3.25, 2.18),
    new THREE.Vector2(2.65, 2.68),
    new THREE.Vector2(1.85, 3.28),
    new THREE.Vector2(1.05, 3.82),
    new THREE.Vector2(0.32, 4.25),
    new THREE.Vector2(0.0, 4.42),
  ];
  const roofGeo = new THREE.LatheGeometry(roofPts, 28);
  addMesh(g, roofGeo, M.thatch, [0, 0, 0]);

  // Upper thatch cap layer for handcrafted stepped silhouette
  const capPts = [
    new THREE.Vector2(1.35, 3.68),
    new THREE.Vector2(1.25, 3.82),
    new THREE.Vector2(0.65, 4.25),
    new THREE.Vector2(0.18, 4.55),
    new THREE.Vector2(0.0, 4.65),
  ];
  addMesh(g, new THREE.LatheGeometry(capPts, 20), M.thatch, [0, 0, 0]);
  // Woven bamboo finial at top
  addMesh(g, new THREE.CylinderGeometry(0.16, 0.24, 0.3, 12), M.bamboo, [0, 4.65, 0]);

  // Twin carved granite stone rollers (花崗岩石車) at center
  const rollerPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.49, 0.08),
    new THREE.Vector2(0.49, 1.02),
    new THREE.Vector2(0.45, 1.12),
    new THREE.Vector2(0.16, 1.15),
    new THREE.Vector2(0.16, 1.48),
    new THREE.Vector2(0.0, 1.48),
  ];
  const rollerGeo = new THREE.LatheGeometry(rollerPts, 20);
  addMesh(g, rollerGeo, M.stone, [-0.51, 0.41, 0]);
  addMesh(g, rollerGeo, M.stone, [0.51, 0.41, 0]);

  // Wooden cog teeth collars around top of stone rollers
  for (let side of [-0.51, 0.51]) {
    for (let t = 0; t < 10; t++) {
      const a = (t / 10) * Math.PI * 2;
      addMesh(g, new THREE.BoxGeometry(0.11, 0.14, 0.09), M.woodDark, [side + Math.cos(a) * 0.48, 1.38, Math.sin(a) * 0.48], [0, -a, 0]);
    }
  }

  // Heavy wooden mill frame (車架) bridging both rollers
  addMesh(g, new THREE.BoxGeometry(2.35, 0.18, 0.28), M.woodDark, [0, 1.88, 0]);
  addMesh(g, new THREE.BoxGeometry(0.2, 1.58, 0.22), M.wood, [-1.1, 1.16, 0]);
  addMesh(g, new THREE.BoxGeometry(0.2, 1.58, 0.22), M.wood, [1.1, 1.16, 0]);

  // Bamboo juice pipe (竹管引汁溝) exiting to +X
  addMesh(g, new THREE.CylinderGeometry(0.075, 0.085, 2.8, 10), M.bamboo, [1.9, 0.52, 0.3], [0, 0, Math.PI / 2 + 0.06]);

  // Warm red lanterns hanging from eaves
  for (const ang of [0.5, 2.6, 4.7]) {
    const lx = Math.cos(ang) * 2.82;
    const lz = Math.sin(ang) * 2.82;
    addMesh(g, new THREE.CylinderGeometry(0.015, 0.015, 0.28, 6), M.woodDark, [lx, 2.02, lz]);
    addMesh(g, new THREE.SphereGeometry(0.14, 12, 10), M.lanternGlow, [lx, 1.82, lz], [0, 0, 0], [1, 1.25, 1]);
    addMesh(g, new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), M.woodDark, [lx, 1.98, lz]);
    addMesh(g, new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), M.woodDark, [lx, 1.66, lz]);
  }

  return g;
}

// 2. 五口孔明鼎熬糖寮 (kongming_house.glb)
function buildKongmingHouse(M) {
  const g = new THREE.Group();
  g.name = "kongming_house";

  // Stone foundation slab
  addMesh(g, new THREE.BoxGeometry(4.4, 0.26, 2.9), M.stone, [0, 0.13, 0]);

  // Back & side brick/plaster walls (front open so 5 woks are clearly visible!)
  addMesh(g, new THREE.BoxGeometry(4.1, 1.95, 0.26), M.brick, [0, 1.23, -1.2]);
  addMesh(g, new THREE.BoxGeometry(0.26, 1.95, 2.6), M.brick, [-1.95, 1.23, 0]);
  addMesh(g, new THREE.BoxGeometry(0.26, 1.95, 2.6), M.brick, [1.95, 1.23, 0]);

  // Front timber columns supporting roof eaves
  for (const x of [-1.85, -0.62, 0.62, 1.85]) {
    addMesh(g, new THREE.CylinderGeometry(0.08, 0.09, 2.05, 8), M.woodDark, [x, 1.28, 1.22]);
  }
  addMesh(g, new THREE.BoxGeometry(4.1, 0.14, 0.16), M.woodDark, [0, 2.26, 1.22]);

  // Gabled Taiwanese clay-tile roof (two pitched slopes + ridge + gable triangles)
  const roofSlopeGeo = new THREE.BoxGeometry(4.75, 0.14, 2.15);
  addMesh(g, roofSlopeGeo, M.clayTiles, [0, 2.86, 0.88], [0.46, 0, 0]);
  addMesh(g, roofSlopeGeo, M.clayTiles, [0, 2.86, -0.88], [-0.46, 0, 0]);
  // Ridge beam (屋脊) with slight upward finial accents
  addMesh(g, new THREE.BoxGeometry(4.85, 0.22, 0.24), M.clayTiles, [0, 3.36, 0]);
  addMesh(g, new THREE.BoxGeometry(0.2, 0.36, 0.28), M.plaster, [-2.36, 3.44, 0]);
  addMesh(g, new THREE.BoxGeometry(0.2, 0.36, 0.28), M.plaster, [2.36, 3.44, 0]);

  // Gable wall triangles
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.32, 0);
  gableShape.lineTo(1.32, 0);
  gableShape.lineTo(0, 1.15);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.22, bevelEnabled: false });
  addMesh(g, gableGeo, M.plaster, [-2.06, 2.18, 0], [0, Math.PI / 2, 0]);
  addMesh(g, gableGeo, M.plaster, [1.84, 2.18, 0], [0, Math.PI / 2, 0]);

  // Stepped brick stove bench (五口孔明鼎灶台)
  addMesh(g, new THREE.BoxGeometry(3.4, 0.82, 1.25), M.brick, [-0.1, 0.67, -0.2]);

  // Glowing arched firebox hearth on front-left
  addMesh(g, new THREE.BoxGeometry(0.76, 0.56, 0.28), M.iron, [-1.05, 0.56, 0.4]);
  addMesh(g, new THREE.SphereGeometry(0.28, 12, 8), M.emberGlow, [-1.05, 0.48, 0.44], [0, 0, 0], [1.2, 0.8, 0.6]);

  // 5 cast-iron Kongming cauldrons (孔明鼎) with amber bubbling syrup
  const wokPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.32, 0.16),
    new THREE.Vector2(0.35, 0.26),
    new THREE.Vector2(0.31, 0.26),
    new THREE.Vector2(0.26, 0.14),
    new THREE.Vector2(0.0, 0.08),
  ];
  const wokGeo = new THREE.LatheGeometry(wokPts, 18);
  for (let i = 0; i < 5; i++) {
    const wx = -1.35 + i * 0.63;
    const wy = 1.02 + i * 0.02;
    addMesh(g, wokGeo, M.iron, [wx, wy, -0.18]);
    addMesh(g, new THREE.CylinderGeometry(0.28, 0.26, 0.05, 16), M.syrup, [wx, wy + 0.19, -0.18]);
  }

  // Tapered brick flue chimney rising through roof on right
  addMesh(g, new THREE.CylinderGeometry(0.26, 0.42, 4.85, 12), M.brick, [1.55, 2.68, -0.68]);
  addMesh(g, new THREE.CylinderGeometry(0.34, 0.30, 0.26, 12), M.terracotta, [1.55, 5.15, -0.68]);

  // Hanging lantern at front eave
  addMesh(g, new THREE.SphereGeometry(0.13, 10, 8), M.lanternGlow, [0, 2.02, 1.32], [0, 0, 0], [1, 1.25, 1]);

  return g;
}

// 3. 糖間漏缽棚 (sugar_funnel_shed.glb)
function buildSugarFunnelShed(M) {
  const g = new THREE.Group();
  g.name = "sugar_funnel_shed";

  // Stone paving
  addMesh(g, new THREE.BoxGeometry(3.2, 0.2, 2.3), M.stone, [0, 0.1, 0]);

  // Timber frame & bamboo back wall
  for (const x of [-1.35, 0, 1.35]) {
    addMesh(g, new THREE.CylinderGeometry(0.075, 0.085, 2.1, 8), M.woodDark, [x, 1.15, -0.95]);
    addMesh(g, new THREE.CylinderGeometry(0.075, 0.085, 1.75, 8), M.woodDark, [x, 0.98, 0.95]);
  }
  addMesh(g, new THREE.BoxGeometry(2.85, 1.85, 0.1), M.bamboo, [0, 1.12, -0.98]);

  // Sloped lean-to clay tile roof
  addMesh(g, new THREE.BoxGeometry(3.55, 0.13, 2.65), M.clayTiles, [0, 2.12, 0], [0.22, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(3.6, 0.14, 0.16), M.wood, [0, 2.38, -1.18]);

  // Wooden rack & 6 conical terracotta sugar funnels (糖漏) over molasses jars (漏罐)
  addMesh(g, new THREE.BoxGeometry(2.6, 0.1, 1.15), M.wood, [0, 0.72, 0.05]);
  const jarPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.22, 0.18),
    new THREE.Vector2(0.20, 0.36),
    new THREE.Vector2(0.14, 0.44),
    new THREE.Vector2(0.17, 0.48),
  ];
  const jarGeo = new THREE.LatheGeometry(jarPts, 14);
  const funnelGeo = new THREE.ConeGeometry(0.24, 0.56, 14);

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const fx = -0.82 + col * 0.82;
      const fz = -0.25 + row * 0.58;
      addMesh(g, jarGeo, M.ceramic, [fx, 0.2, fz]);
      // Inverted conical sugar-drip funnel (point down into jar!)
      addMesh(g, funnelGeo, M.terracotta, [fx, 0.88, fz], [Math.PI, 0, 0]);
      // Bleached white sugar cap inside top of funnel
      addMesh(g, new THREE.CylinderGeometry(0.20, 0.18, 0.06, 12), M.sugarWhite, [fx, 1.15, fz]);
    }
  }

  return g;
}

// 4. 蔗園牛車與採收棚 (cane_ox_cart.glb)
function buildCaneOxCart(M) {
  const g = new THREE.Group();
  g.name = "cane_ox_cart";

  // Wooden cart deck + bamboo side slats
  addMesh(g, new THREE.BoxGeometry(1.35, 0.12, 2.2), M.wood, [0, 0.76, 0]);
  addMesh(g, new THREE.BoxGeometry(0.08, 0.52, 2.15), M.bamboo, [-0.66, 1.04, 0]);
  addMesh(g, new THREE.BoxGeometry(0.08, 0.52, 2.15), M.bamboo, [0.66, 1.04, 0]);
  addMesh(g, new THREE.BoxGeometry(1.35, 0.52, 0.08), M.bamboo, [0, 1.04, -1.06]);
  // Twin front pulling shafts (車轅)
  addMesh(g, new THREE.CylinderGeometry(0.045, 0.055, 1.6, 8), M.woodDark, [-0.42, 0.76, 1.75], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.045, 0.055, 1.6, 8), M.woodDark, [0.42, 0.76, 1.75], [Math.PI / 2, 0, 0]);
  // Axle
  addMesh(g, new THREE.CylinderGeometry(0.06, 0.06, 1.76, 8), M.woodDark, [0, 0.65, 0], [0, 0, Math.PI / 2]);

  // Spoked wooden wheels (2 large rural ox-cart wheels)
  for (const sx of [-0.82, 0.82]) {
    const wheel = new THREE.Group();
    wheel.position.set(sx, 0.65, 0);
    addMesh(wheel, new THREE.TorusGeometry(0.62, 0.065, 8, 20), M.woodDark, [0, 0, 0], [0, Math.PI / 2, 0]);
    addMesh(wheel, new THREE.TorusGeometry(0.66, 0.025, 6, 20), M.iron, [0, 0, 0], [0, Math.PI / 2, 0]);
    addMesh(wheel, new THREE.CylinderGeometry(0.12, 0.12, 0.18, 10), M.wood, [0, 0, 0], [0, 0, Math.PI / 2]);
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2;
      addMesh(wheel, new THREE.CylinderGeometry(0.028, 0.032, 1.2, 6), M.wood, [0, 0, 0], [a, 0, 0]);
    }
    g.add(wheel);
  }

  // Stacked green sugarcane bundles inside the cart
  for (let i = 0; i < 14; i++) {
    const bx = -0.44 + (i % 5) * 0.22 + (Math.floor(i / 5) % 2) * 0.06;
    const by = 0.92 + Math.floor(i / 5) * 0.15;
    addMesh(g, new THREE.CylinderGeometry(0.055, 0.06, 2.35, 7), M.cane, [bx, by, -0.05], [Math.PI / 2 + (i % 3 - 1) * 0.03, 0, 0]);
  }

  return g;
}

// 5. 第二時代：紅磚改良糖廍 (improved_mill.glb)
function buildImprovedMill(M) {
  const g = new THREE.Group();
  g.name = "improved_mill";

  // Heavy stone foundation
  addMesh(g, new THREE.BoxGeometry(5.6, 0.35, 3.9), M.stone, [0, 0.175, 0]);
  // Main red-brick mill hall
  addMesh(g, new THREE.BoxGeometry(4.8, 2.65, 3.3), M.brick, [-0.2, 1.67, 0]);

  // Arched industrial windows along front & back
  for (const wx of [-1.75, -0.65, 0.45, 1.45]) {
    addMesh(g, new THREE.BoxGeometry(0.56, 1.05, 0.12), M.windowGlow, [wx, 1.8, 1.63]);
    addMesh(g, new THREE.CylinderGeometry(0.28, 0.28, 0.12, 12), M.windowGlow, [wx, 2.32, 1.63], [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.BoxGeometry(0.68, 0.1, 0.18), M.stone, [wx, 1.25, 1.66]);
  }

  // Pitched clay-tile roof + ventilation ridge monitor
  const slope = new THREE.BoxGeometry(5.35, 0.16, 2.35);
  addMesh(g, slope, M.clayTiles, [-0.2, 3.55, 0.92], [0.48, 0, 0]);
  addMesh(g, slope, M.clayTiles, [-0.2, 3.55, -0.92], [-0.48, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(3.4, 0.55, 0.95), M.woodDark, [-0.2, 4.18, 0]);
  addMesh(g, new THREE.BoxGeometry(3.65, 0.12, 1.25), M.clayTiles, [-0.2, 4.5, 0]);

  // External cast-iron steam boiler & flywheel on right side
  addMesh(g, new THREE.CylinderGeometry(0.62, 0.62, 2.1, 18), M.iron, [2.75, 1.22, 0.2], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.18, 0.18, 0.35, 12), M.brass, [2.75, 1.92, 0.4]);
  // Spoked iron flywheel
  const fly = new THREE.Group();
  fly.position.set(2.3, 1.25, 1.35);
  addMesh(fly, new THREE.TorusGeometry(0.62, 0.08, 10, 22), M.iron, [0, 0, 0]);
  for (let s = 0; s < 6; s++) {
    addMesh(fly, new THREE.CylinderGeometry(0.035, 0.035, 1.18, 6), M.iron, [0, 0, 0], [0, 0, (s / 6) * Math.PI]);
  }
  addMesh(fly, new THREE.CylinderGeometry(0.14, 0.14, 0.22, 10), M.brass, [0, 0, 0], [Math.PI / 2, 0, 0]);
  g.add(fly);

  // Tall tapered brick smokestack
  addMesh(g, new THREE.BoxGeometry(1.05, 1.3, 1.05), M.brick, [2.65, 0.98, -1.25]);
  addMesh(g, new THREE.CylinderGeometry(0.32, 0.52, 6.2, 16), M.brick, [2.65, 4.5, -1.25]);
  addMesh(g, new THREE.TorusGeometry(0.41, 0.05, 8, 16), M.iron, [2.65, 5.4, -1.25], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.42, 0.34, 0.32, 16), M.stone, [2.65, 7.65, -1.25]);

  return g;
}

// 6. 第三時代：橋仔頭式新式糖廠 (modern_factory.glb)
function buildModernFactory(M) {
  const g = new THREE.Group();
  g.name = "modern_factory";

  // Concrete & stone industrial plinth
  addMesh(g, new THREE.BoxGeometry(7.2, 0.42, 4.6), M.stone, [0, 0.21, 0]);

  // Main red-brick basilica factory hall
  addMesh(g, new THREE.BoxGeometry(6.4, 3.4, 3.8), M.brick, [-0.2, 2.1, 0]);

  // 5 tall Meiji/Romanesque arched factory windows (front & back)
  for (const side of [1, -1]) {
    for (let i = 0; i < 5; i++) {
      const wx = -2.5 + i * 1.15;
      addMesh(g, new THREE.BoxGeometry(0.68, 1.65, 0.14), M.windowGlow, [wx, 2.15, side * 1.88]);
      addMesh(g, new THREE.CylinderGeometry(0.34, 0.34, 0.14, 14), M.windowGlow, [wx, 2.98, side * 1.88], [Math.PI / 2, 0, 0]);
      addMesh(g, new THREE.BoxGeometry(0.84, 0.12, 0.22), M.stone, [wx, 1.30, side * 1.91]);
      // Brick pilasters between windows
      addMesh(g, new THREE.BoxGeometry(0.24, 3.35, 0.16), M.brick, [wx + 0.575, 2.1, side * 1.92]);
    }
  }

  // Stone cornice trim around roofline
  addMesh(g, new THREE.BoxGeometry(6.7, 0.22, 4.1), M.stone, [-0.2, 3.88, 0]);

  // Corrugated steel pitched roof + tall clerestory monitor
  const slope = new THREE.BoxGeometry(6.85, 0.16, 2.55);
  addMesh(g, slope, M.corrugated, [-0.2, 4.46, 0.98], [0.42, 0, 0]);
  addMesh(g, slope, M.corrugated, [-0.2, 4.46, -0.98], [-0.42, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(4.8, 0.85, 1.35), M.corrugated, [-0.2, 5.22, 0]);
  addMesh(g, new THREE.BoxGeometry(4.6, 0.42, 1.40), M.windowGlow, [-0.2, 5.25, 0]);
  addMesh(g, new THREE.BoxGeometry(5.15, 0.14, 1.75), M.corrugated, [-0.2, 5.7, 0]);

  // Iconic towering brick chimney (橋仔頭大煙囪)
  addMesh(g, new THREE.BoxGeometry(1.45, 2.0, 1.45), M.brick, [2.95, 1.4, -1.55]);
  addMesh(g, new THREE.CylinderGeometry(0.38, 0.68, 8.8, 20), M.brick, [2.95, 6.4, -1.55]);
  addMesh(g, new THREE.TorusGeometry(0.54, 0.06, 8, 18), M.iron, [2.95, 6.2, -1.55], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.TorusGeometry(0.46, 0.055, 8, 18), M.iron, [2.95, 8.4, -1.55], [Math.PI / 2, 0, 0]);
  addMesh(g, new THREE.CylinderGeometry(0.52, 0.40, 0.42, 18), M.stone, [2.95, 10.9, -1.55]);

  return g;
}

// 7. 糖鐵五分車站 (sugar_station.glb)
function buildSugarStation(M) {
  const g = new THREE.Group();
  g.name = "sugar_station";

  // Raised stone boarding platform
  addMesh(g, new THREE.BoxGeometry(4.6, 0.42, 2.4), M.stone, [0, 0.21, 0]);
  // Wooden station house (日治木造車站)
  addMesh(g, new THREE.BoxGeometry(2.8, 1.85, 1.55), M.plaster, [-0.6, 1.34, -0.35]);
  addMesh(g, new THREE.BoxGeometry(2.88, 0.68, 1.62), M.wood, [-0.6, 0.76, -0.35]);
  // Ticket window
  addMesh(g, new THREE.BoxGeometry(0.85, 0.65, 0.1), M.windowGlow, [-0.6, 1.5, 0.42]);
  // Platform canopy posts
  for (const px of [-1.8, -0.3, 1.2, 2.0]) {
    addMesh(g, new THREE.CylinderGeometry(0.065, 0.075, 1.95, 8), M.woodDark, [px, 1.4, 0.95]);
  }
  // Hipped clay-tile roof extending over platform
  addMesh(g, new THREE.BoxGeometry(4.85, 0.14, 1.65), M.clayTiles, [0.1, 2.52, 0.48], [0.34, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(4.85, 0.14, 1.55), M.clayTiles, [0.1, 2.52, -0.68], [-0.34, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(4.92, 0.18, 0.18), M.clayTiles, [0.1, 2.86, -0.1]);
  // Hanging warm station lantern
  addMesh(g, new THREE.SphereGeometry(0.12, 10, 8), M.lanternGlow, [0.45, 2.15, 0.95]);

  return g;
}

// 8. 橋仔頭酒精工場 (alcohol_plant.glb)
function buildAlcoholPlant(M) {
  const g = new THREE.Group();
  g.name = "alcohol_plant";

  addMesh(g, new THREE.BoxGeometry(3.8, 0.3, 2.8), M.stone, [0, 0.15, 0]);
  addMesh(g, new THREE.BoxGeometry(3.3, 1.85, 2.3), M.brick, [0, 1.22, 0]);
  addMesh(g, new THREE.BoxGeometry(3.55, 0.16, 2.55), M.corrugated, [0, 2.2, 0]);

  // Twin copper/brass fermentation & distillation towers
  for (const tx of [-0.82, 0.82]) {
    addMesh(g, new THREE.CylinderGeometry(0.62, 0.65, 2.75, 18), M.brass, [tx, 3.55, -0.15]);
    addMesh(g, new THREE.SphereGeometry(0.62, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.brass, [tx, 4.92, -0.15]);
    addMesh(g, new THREE.TorusGeometry(0.64, 0.04, 8, 18), M.iron, [tx, 3.1, -0.15], [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.TorusGeometry(0.64, 0.04, 8, 18), M.iron, [tx, 4.2, -0.15], [Math.PI / 2, 0, 0]);
  }
  // Overhead connecting steam pipe
  addMesh(g, new THREE.CylinderGeometry(0.09, 0.09, 1.7, 10), M.iron, [0, 5.25, -0.15], [0, 0, Math.PI / 2]);
  // Glowing gauge window
  addMesh(g, new THREE.BoxGeometry(0.75, 0.68, 0.12), M.windowGlow, [0, 1.35, 1.15]);

  return g;
}

const exporter = new GLTFExporter();
const M = makeMats();
const builders = [
  ["tangbu_mill.glb", buildTangbuMill],
  ["kongming_house.glb", buildKongmingHouse],
  ["sugar_funnel_shed.glb", buildSugarFunnelShed],
  ["cane_ox_cart.glb", buildCaneOxCart],
  ["improved_mill.glb", buildImprovedMill],
  ["modern_factory.glb", buildModernFactory],
  ["sugar_station.glb", buildSugarStation],
  ["alcohol_plant.glb", buildAlcoholPlant],
];

for (const [filename, fn] of builders) {
  const group = fn(M);
  const scene = new THREE.Scene();
  scene.add(group);
  const buf = await new Promise((resolve, reject) => {
    exporter.parse(scene, (res) => resolve(res), reject, { binary: true });
  });
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, Buffer.from(buf));
  console.log("Exported", filename, (buf.byteLength / 1024).toFixed(1) + " KB");
}
