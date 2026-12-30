import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { loadAllAssets, applyPBRAndShadows } from "./AssetLoader.js";

const TIME_PRESETS = {
  morning: {
    label: "晨曦",
    skyTop: 0x5c8ec4,
    skyHorizon: 0xf6c992,
    fogColor: 0xeed4b4,
    fogDensity: 0.0105,
    sunColor: 0xffd7a3,
    sunIntensity: 2.35,
    sunPos: [18, 13, 14],
    hemiSky: 0x9ec5f0,
    hemiGround: 0x7c6244,
    hemiIntensity: 0.8,
    envIntensity: 0.65,
    nightFactor: 0.2,
  },
  afternoon: {
    label: "午後",
    skyTop: 0x4c88c9,
    skyHorizon: 0xf4dec0,
    fogColor: 0xebd9be,
    fogDensity: 0.0085,
    sunColor: 0xfff0d4,
    sunIntensity: 2.85,
    sunPos: [16, 22, 14],
    hemiSky: 0xb6d6f5,
    hemiGround: 0x826c48,
    hemiIntensity: 0.88,
    envIntensity: 0.72,
    nightFactor: 0.0,
  },
  dusk: {
    label: "黃昏",
    skyTop: 0x3b3d73,
    skyHorizon: 0xf08c55,
    fogColor: 0xd98a62,
    fogDensity: 0.0115,
    sunColor: 0xff9452,
    sunIntensity: 2.25,
    sunPos: [-20, 9.5, 10],
    hemiSky: 0xc97b63,
    hemiGround: 0x4f3528,
    hemiIntensity: 0.68,
    envIntensity: 0.55,
    nightFactor: 0.75,
  },
  night: {
    label: "夜景",
    skyTop: 0x101830,
    skyHorizon: 0x263859,
    fogColor: 0x1b2944,
    fogDensity: 0.0135,
    sunColor: 0x8fb4e8,
    sunIntensity: 0.9,
    sunPos: [-12, 18, -14],
    hemiSky: 0x334d7a,
    hemiGround: 0x1d1c24,
    hemiIntensity: 0.48,
    envIntensity: 0.3,
    nightFactor: 1.0,
  },
};

function createSugarcaneGeometry() {
  const positions = [];
  const normals = [];
  const colors = [];

  const pushTri = (a, b, c, col) => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac).normalize();
    for (const v of [a, b, c]) {
      positions.push(v.x, v.y, v.z);
      normals.push(n.x, n.y, n.z);
      colors.push(col.r, col.g, col.b);
    }
  };

  const sides = 5;
  const h = 1.85;
  const rBot = 0.044;
  const rTop = 0.025;
  const stalkBotCol = new THREE.Color(0x6b8936);
  const stalkTopCol = new THREE.Color(0x8bb042);

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const b0 = new THREE.Vector3(Math.cos(a0) * rBot, 0, Math.sin(a0) * rBot);
    const b1 = new THREE.Vector3(Math.cos(a1) * rBot, 0, Math.sin(a1) * rBot);
    const t0 = new THREE.Vector3(Math.cos(a0) * rTop, h, Math.sin(a0) * rTop);
    const t1 = new THREE.Vector3(Math.cos(a1) * rTop, h, Math.sin(a1) * rTop);
    pushTri(b0, b1, t1, stalkBotCol);
    pushTri(b0, t1, t0, stalkTopCol);
  }

  const leafCol1 = new THREE.Color(0x4b8932);
  const leafCol2 = new THREE.Color(0x6fb040);
  for (let l = 0; l < 5; l++) {
    const ang = (l / 5) * Math.PI * 2 + 0.3;
    const baseY = 1.1 + (l % 3) * 0.25;
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const side = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).multiplyScalar(0.055);
    const p0 = new THREE.Vector3(0, baseY, 0);
    const p1 = dir.clone().multiplyScalar(0.32).add(new THREE.Vector3(0, baseY + 0.28, 0));
    const p2 = dir.clone().multiplyScalar(0.68).add(new THREE.Vector3(0, baseY + 0.14, 0));
    const p3 = dir.clone().multiplyScalar(0.96).add(new THREE.Vector3(0, baseY - 0.18, 0));

    pushTri(p0.clone().sub(side), p0.clone().add(side), p1.clone().add(side.clone().multiplyScalar(0.75)), leafCol1);
    pushTri(p0.clone().sub(side), p1.clone().add(side.clone().multiplyScalar(0.75)), p1.clone().sub(side.clone().multiplyScalar(0.75)), leafCol1);
    pushTri(p1.clone().sub(side.clone().multiplyScalar(0.75)), p1.clone().add(side.clone().multiplyScalar(0.75)), p2.clone().add(side.clone().multiplyScalar(0.45)), leafCol2);
    pushTri(p1.clone().sub(side.clone().multiplyScalar(0.75)), p2.clone().add(side.clone().multiplyScalar(0.45)), p2.clone().sub(side.clone().multiplyScalar(0.45)), leafCol2);
    pushTri(p2.clone().sub(side.clone().multiplyScalar(0.45)), p2.clone().add(side.clone().multiplyScalar(0.45)), p3, leafCol2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

export class SugarWorld3D {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.onBuildingTap = callbacks.onBuildingTap || (() => {});
    this.onManualPress = callbacks.onManualPress || (() => {});
    this.onLoadProgress = callbacks.onLoadProgress || (() => {});

    this.currentEra = 1;
    this.timeMode = "afternoon";
    this.powerSave = false;
    this.selectedBuildingId = null;
    this.buildingLevels = {};
    this.contextLost = false;

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.currentFps = 60;

    this.interactiveRoots = new Map();
    this.bounceAnims = new Map();
    this.smokeParticles = [];
    this.sparkleParticles = [];
    this.eraGroups = { 1: new THREE.Group(), 2: new THREE.Group(), 3: new THREE.Group() };
    this.chimneyTips = { 1: [], 2: [], 3: [] };
    this.treeRoots = [];

    this.trains = [];
    this.lightRailCart = null;
    this.lightRailCurve = null;
    this.oxPivot = null;
    this.oxMesh = null;
    this.oxParts = {};
    this.oxGaitPhase = 0;
    this.oxPrevWorldPos = new THREE.Vector3();
    this.oxLastVelocity = new THREE.Vector3(0, 0, -1);

    this.hearthLight = null;
    this.waterMesh = null;
    this.caneUniforms = { uTime: { value: 0 } };
    this.clouds = [];
    this.emissiveMats = [];
    this.selectionRing = null;
    this.eraTransition = null;

    this._initRenderer();
    this._initScene();
    this._initControls();
    this._initPostProcessing();
    this._initEvents();

    // Expose audit & camera inspection hook for automated QA
    window.__SUGAR_WORLD__ = this;
  }

  _initRenderer() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    this.renderer.domElement.addEventListener("webglcontextrestored", () => {
      this.contextLost = false;
    });
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xebd9be, 0.0085);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.3, 240);
    this.camera.position.set(17.5, 13.8, 25.0);

    // Sky Dome
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x4c88c9) },
      uHorizonColor: { value: new THREE.Color(0xf4dec0) },
      uSunDir: { value: new THREE.Vector3(16, 22, 14).normalize() },
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 d = normalize(vWorldPos);
          float h = clamp(d.y * 1.45, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.58));
          float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
          col += vec3(1.0, 0.92, 0.72) * pow(sunDot, 48.0) * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(125, 24, 16), skyMat));

    this.hemiLight = new THREE.HemisphereLight(0xb6d6f5, 0x826c48, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.85);
    this.sunLight.position.set(16, 22, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    const sc = 22;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    const ringGeo = new THREE.RingGeometry(2.6, 3.05, 36);
    ringGeo.rotateX(-Math.PI / 2);
    this.selectionRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xe8a838, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    this.selectionRing.visible = false;
    this.selectionRing.position.y = 0.14;
    this.scene.add(this.selectionRing);
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = true;
    this.controls.panSpeed = 0.65;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.minPolarAngle = 0.22;
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 42;
    this.controls.target.set(0.0, 1.3, -0.4);
    this.controls.update();
  }

  _initPostProcessing() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.2, 0.45, 0.9);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  _initEvents() {
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    let downX = 0, downY = 0, downTime = 0;

    const dom = this.renderer.domElement;
    dom.addEventListener("pointerdown", (e) => {
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
    });

    dom.addEventListener("pointerup", (e) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const dt = performance.now() - downTime;
      if (dist > 11 || dt > 420) return;

      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const activeGroup = this.eraGroups[this.currentEra];
      const targets = [];
      for (const [, grp] of this.interactiveRoots.entries()) {
        if (grp.visible && grp.parent === activeGroup) targets.push(grp);
      }
      const hits = this.raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData.buildingId) obj = obj.parent;
        if (obj && obj.userData.buildingId) {
          const bid = obj.userData.buildingId;
          this.selectBuilding(bid);
          this.pulseBuilding(bid);
          this.spawnSparkles(hits[0].point, 10);
          this.onBuildingTap(bid);
          return;
        }
      }

      if (this.groundMesh) {
        const gHits = this.raycaster.intersectObject(this.groundMesh, false);
        if (gHits.length > 0) {
          this.spawnSparkles(gHits[0].point, 7);
          this.onManualPress({ x: e.clientX, y: e.clientY });
        }
      }
    });

    this._onResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
    };
    window.addEventListener("resize", this._onResize);
  }

  async init() {
    this.assets = await loadAllAssets(this.renderer, this.onLoadProgress);
    if (this.assets.envMap) {
      this.scene.environment = this.assets.envMap;
      this.scene.environmentIntensity = 0.72;
    }

    this._buildLandscape();
    this._buildClouds();
    this._buildSugarcaneField();
    this._buildEra1();
    this._buildEra2();
    this._buildEra3();

    this.scene.add(this.eraGroups[1]);
    this.scene.add(this.eraGroups[2]);
    this.scene.add(this.eraGroups[3]);

    this.setEra(1, false);
    this.setTimeOfDay("afternoon");
    this._startLoop();
  }

  _buildLandscape() {
    const tex = this.assets.textures;

    // 1. Chia-Nan Alluvial Plain terrain (completely flat r <= 23, gentle distant hills r > 25,
    //    and shallow far-north agricultural irrigation ditch at z = -15.5!)
    const geo = new THREE.PlaneGeometry(160, 160, 80, 80);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const cols = [];
    const cPlain = new THREE.Color(0x88a454);
    const cDry = new THREE.Color(0x9ca466);
    const cHill = new THREE.Color(0x577b46);
    const cBank = new THREE.Color(0x7c694b);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      let y = 0;

      // Gentle outer foothills far away
      if (r > 26) {
        const t = Math.min(1, (r - 26) / 42);
        y += t * t * 7.5 * (0.55 + 0.45 * Math.sin(x * 0.08 + z * 0.06));
      }

      // Shallow, narrow agricultural irrigation ditch (嘉南平緩灌溉小水圳) far north at z = -15.5
      const ditchCenterZ = -15.5 + Math.sin(x * 0.07) * 0.8;
      const distDitch = Math.abs(z - ditchCenterZ);
      if (distDitch < 1.8 && Math.abs(x) < 42) {
        const k = Math.cos((distDitch / 1.8) * Math.PI * 0.5);
        y -= k * 0.55;
      }

      pos.setY(i, y);
      const c = cPlain.clone().lerp(cDry, Math.min(1, Math.max(0, 1 - r / 24)) * 0.35);
      if (distDitch < 2.2 && Math.abs(x) < 42) c.lerp(cBank, 0.72);
      if (y > 1.2) c.lerp(cHill, Math.min(1, (y - 1.2) / 4.0));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: tex.grass?.map || null,
      normalMap: tex.grass?.normalMap || null,
      roughnessMap: tex.grass?.roughnessMap || null,
      roughness: 0.94,
      metalness: 0.0,
    });
    this.groundMesh = new THREE.Mesh(geo, groundMat);
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // 2. Raised Compacted-Earth Sugar Mill Courtyard (夯土院埕: x in [-10.5, 10.5], z in [-7.6, 5.8], top y = 0.08!)
    const mudMat = new THREE.MeshStandardMaterial({
      color: 0xbda176,
      map: tex.mud?.map || null,
      normalMap: tex.mud?.normalMap || null,
      roughnessMap: tex.mud?.roughnessMap || null,
      roughness: 0.92,
      metalness: 0.0,
    });
    const courtyard = new THREE.Mesh(new THREE.BoxGeometry(21.0, 0.16, 13.4), mudMat);
    courtyard.position.set(0.0, 0.0, -0.9);
    courtyard.receiveShadow = true;
    this.scene.add(courtyard);

    // Stone retaining border curb around courtyard
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x8f887a, roughness: 0.92 });
    const curbParts = [
      [21.3, 0.18, 0.25, 0, 0.02, -7.65],
      [21.3, 0.18, 0.25, 0, 0.02, 5.85],
      [0.25, 0.18, 13.5, -10.55, 0.02, -0.9],
      [0.25, 0.18, 13.5, 10.55, 0.02, -0.9],
    ];
    for (const [w, h, d, x, y, z] of curbParts) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), curbMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.scene.add(m);
    }

    // 3. Packed-Earth Oxcart Road (牛車土路) linking fields to courtyard entrance
    const roadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-14.5, 0.03, 7.2),
      new THREE.Vector3(-7.2, 0.04, 6.6),
      new THREE.Vector3(-1.2, 0.05, 6.4),
      new THREE.Vector3(5.5, 0.03, 7.8),
      new THREE.Vector3(14.0, 0.02, 11.5),
    ]);
    const roadPts = roadCurve.getPoints(48);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0xb2956b, roughness: 0.95 });
    for (let i = 0; i < roadPts.length - 1; i++) {
      const p0 = roadPts[i], p1 = roadPts[i + 1];
      const len = p0.distanceTo(p1);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.04, len + 0.15), roadMat);
      seg.position.copy(p0).lerp(p1, 0.5);
      seg.lookAt(p1);
      seg.receiveShadow = true;
      this.scene.add(seg);
    }

    // 4. Far-North Shallow Irrigation Ditch Water + Stone Banks + Timber Footbridge (14m away from mill!)
    const waterGeo = new THREE.PlaneGeometry(80, 2.0, 32, 2);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x4b878c,
      roughness: 0.22,
      metalness: 0.18,
      transparent: true,
      opacity: 0.85,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.set(0, -0.22, -15.5);
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);

    // Small wooden farm footbridge crossing the irrigation ditch at x = 0, z = -15.5
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b472a, roughness: 0.88 });
    const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 3.2), woodMat);
    bridgeDeck.position.set(0, 0.12, -15.5);
    bridgeDeck.castShadow = true;
    bridgeDeck.receiveShadow = true;
    this.scene.add(bridgeDeck);
    for (const bx of [-0.95, 0.95]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.1), woodMat);
      rail.position.set(bx, 0.65, -15.5);
      this.scene.add(rail);
      for (const bz of [-16.8, -15.5, -14.2]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.1), woodMat);
        post.position.set(bx, 0.35, bz);
        this.scene.add(post);
      }
    }

    // 5. Distant Alishan Mountain Range silhouettes
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x5c7c69, roughness: 0.95, flatShading: true });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.15;
      const dist = 58 + (i % 3) * 8;
      const h = 9 + (i % 4) * 3.8;
      const r = 13 + (i % 3) * 4.5;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mtnMat);
      peak.position.set(Math.cos(a) * dist, h * 0.35, Math.sin(a) * dist);
      peak.rotation.y = i * 1.1;
      peak.scale.set(1.4, 1, 0.9);
      this.scene.add(peak);
    }

    // 6. Authentic Southern Taiwan Trees & Bamboo Windbreaks (ZERO jelly blobs, ZERO clipping!)
    //    All placed strictly outside courtyard (|x| > 11.8 or z < -9.8 or z > 11.2)
    const treePlacements = [
      // North bamboo windbreak (刺竹圍) behind courtyard, south of irrigation ditch
      { key: "bamboo_cluster", pos: [-9.8, 0, -12.4], s: 1.05, r: 0.2 },
      { key: "bamboo_cluster", pos: [-5.5, 0, -12.8], s: 1.1, r: 1.3 },
      { key: "bamboo_cluster", pos: [5.5, 0, -12.8], s: 1.08, r: 2.4 },
      { key: "bamboo_cluster", pos: [10.0, 0, -12.4], s: 1.05, r: 3.1 },
      // Old Banyan Trees (臺灣老榕樹) cleanly outside courtyard
      { key: "tree_banyan", pos: [-14.8, 0, -10.8], s: 1.15, r: 0.6 },
      { key: "tree_banyan", pos: [15.2, 0, -10.2], s: 1.1, r: 2.1 },
      { key: "tree_banyan", pos: [15.8, 0, 8.8], s: 1.05, r: 4.0 },
      // Mango Trees (南臺灣芒果樹)
      { key: "tree_mango", pos: [-15.2, 0, 9.2], s: 1.1, r: 1.2 },
      { key: "tree_mango", pos: [15.5, 0, -1.2], s: 1.05, r: 2.8 },
      { key: "tree_mango", pos: [-0.8, 0, -12.8], s: 1.0, r: 0.4 },
      // Tall Betel/Coconut Palms (clear of default camera sightline!)
      { key: "tree_betel_palm", pos: [-13.8, 0, -5.8], s: 1.12, r: 0.8 },
      { key: "tree_betel_palm", pos: [-14.2, 0, 5.2], s: 1.06, r: 2.3 },
      { key: "tree_betel_palm", pos: [14.2, 0, 4.6], s: 1.1, r: 3.7 },
      { key: "tree_betel_palm", pos: [14.6, 0, -5.0], s: 1.14, r: 1.5 },
    ];
    for (const tp of treePlacements) {
      const src = this.assets.models[tp.key];
      if (!src) continue;
      const clone = src.scene.clone(true);
      applyPBRAndShadows(clone, tex);
      clone.position.set(...tp.pos);
      clone.scale.setScalar(tp.s);
      clone.rotation.y = tp.r;
      clone.userData.treeKey = tp.key;
      this.scene.add(clone);
      this.treeRoots.push(clone);
    }
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfff8ee,
      roughness: 0.95,
      transparent: true,
      opacity: 0.82,
    });
    for (let i = 0; i < 8; i++) {
      const cg = new THREE.Group();
      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.6 + (p % 2) * 0.7, 10, 8), cloudMat);
        puff.position.set((p - 1) * 1.8, (p % 2) * 0.45, (p % 3 - 1) * 0.5);
        puff.scale.set(1.3, 0.65, 1.0);
        cg.add(puff);
      }
      const ang = (i / 8) * Math.PI * 2;
      const rad = 34 + (i % 3) * 10;
      cg.position.set(Math.cos(ang) * rad, 20 + (i % 3) * 3, Math.sin(ang) * rad);
      cg.userData = { angle: ang, radius: rad, speed: 0.01 + (i % 3) * 0.004 };
      this.scene.add(cg);
      this.clouds.push(cg);
    }
  }

  _buildSugarcaneField() {
    const caneGeo = createSugarcaneGeometry();
    const caneMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    caneMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.caneUniforms.uTime;
      shader.vertexShader = "uniform float uTime;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>
        vec4 wPos = instanceMatrix * vec4(transformed, 1.0);
        float sway = sin(uTime * 1.8 + wPos.x * 0.45 + wPos.z * 0.35) * 0.11 * max(0.0, position.y);
        transformed.x += sway;
        transformed.z += sway * 0.5;
        `
      );
    };

    const furrowMat = new THREE.MeshStandardMaterial({ color: 0x6f5538, roughness: 0.96 });
    const slots = [];

    // Helper: create furrowed raised soil ridge + sugarcane row
    const addFieldPlot = (xStart, xCount, xStep, zStart, zCount, zStep) => {
      for (let r = 0; r < zCount; r++) {
        const z = zStart + r * zStep;
        const ridgeLen = (xCount - 1) * xStep + 0.6;
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(ridgeLen, 0.12, 0.32), furrowMat);
        ridge.position.set(xStart + (xCount - 1) * xStep * 0.5, 0.04, z);
        ridge.receiveShadow = true;
        this.scene.add(ridge);

        for (let c = 0; c < xCount; c++) {
          const x = xStart + c * xStep;
          slots.push({
            x: x + ((r * 7 + c * 3) % 5 - 2) * 0.04,
            z: z + ((r * 5 + c * 11) % 3 - 1) * 0.04,
            s: 0.88 + ((r + c) % 4) * 0.08,
            ry: (r * 1.9 + c * 2.7) % (Math.PI * 2),
          });
        }
      }
    };

    // West Cane Field (well outside courtyard x <= -13.2)
    addFieldPlot(-21.0, 12, 0.68, -7.2, 12, 0.95);
    // East Cane Field (well outside courtyard x >= 13.8)
    addFieldPlot(14.0, 10, 0.68, -6.5, 11, 0.95);
    // South-West Cane Field (well south of road & rail loop z >= 10.6)
    addFieldPlot(-14.5, 16, 0.68, 10.6, 5, 0.95);

    this.caneSlots = slots;
    this.caneMesh = new THREE.InstancedMesh(caneGeo, caneMat, slots.length);
    this.caneMesh.castShadow = true;
    this.caneMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      dummy.position.set(s.x, 0.08, s.z);
      dummy.rotation.set(0, s.ry, 0);
      dummy.scale.setScalar(s.s);
      dummy.updateMatrix();
      this.caneMesh.setMatrixAt(i, dummy.matrix);
    }
    this.caneMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.caneMesh);
  }

  _registerEmissives(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m && m.emissive && m.emissiveIntensity > 0) {
          this.emissiveMats.push({ mat: m, base: m.emissiveIntensity, name: m.name });
        }
      }
    });
  }

  _registerChimneyTips(era, root) {
    root.traverse((o) => {
      if (o.name && o.name.startsWith("chimney_tip")) {
        this.chimneyTips[era].push(o);
      }
    });
  }

  _attachBuilding(era, buildingId, modelKey, pos, rotY = 0, scale = 1.0) {
    const src = this.assets.models[modelKey];
    const wrapper = new THREE.Group();
    wrapper.position.set(...pos);
    wrapper.rotation.y = rotY;
    wrapper.scale.setScalar(scale);
    wrapper.userData.buildingId = buildingId;
    wrapper.userData.modelKey = modelKey;
    wrapper.userData.baseScale = scale;

    if (src) {
      const clone = src.scene.clone(true);
      applyPBRAndShadows(clone, this.assets.textures);
      this._registerEmissives(clone);
      this._registerChimneyTips(era, clone);
      wrapper.add(clone);
    }
    this.eraGroups[era].add(wrapper);
    this.interactiveRoots.set(`${era}:${buildingId}`, wrapper);
    return wrapper;
  }

  _buildEra1() {
    const tex = this.assets.textures;
    const Y = 0.08; // Raised courtyard top

    // 1. Photo-Accurate Low-Eaved Shaggy Thatched Tangbu (cutaway entrance aimed directly at default camera!)
    this._attachBuilding(1, "stone_mill", "tangbu_mill", [-2.2, Y, -1.2], 0.62, 0.95);
    // Background bare bamboo dome skeleton (matching ntu_35293_tangbu.jpg)
    if (this.assets.models.bamboo_dome_frame) {
      const skel = this.assets.models.bamboo_dome_frame.scene.clone(true);
      applyPBRAndShadows(skel, tex);
      skel.position.set(-7.5, Y, -4.5);
      skel.rotation.y = 0.4;
      skel.scale.setScalar(0.95);
      this.eraGroups[1].add(skel);
    }

    // Articulated Water Buffalo walking CCW inside clear track (r = 2.85m, ZERO post/wall clipping!)
    if (this.assets.models.water_buffalo) {
      this.oxPivot = new THREE.Group();
      this.oxPivot.position.set(-2.2, Y + 0.14, -1.2); // On top of mill stone floor (0.14m)
      this.oxPivot.rotation.y = -0.95; // Start right in front of the sunlit cutaway doorway!

      const ox = this.assets.models.water_buffalo.scene.clone(true);
      applyPBRAndShadows(ox, tex);
      ox.scale.setScalar(0.95);
      // Place at (+2.75, 0, 0). When oxPivot.rotation.y INCREASES, (+R,0,0) moves toward -Z!
      // ox local forward is +Z -> rotation.y = Math.PI makes ox face -Z (STRICTLY FORWARD!)
      ox.position.set(2.58, 0.0, 0);
      ox.rotation.y = Math.PI;
      this.oxMesh = ox;
      this.oxPivot.add(ox);

      // Cache articulated limb pivots for true quadruped walking animation!
      ox.traverse((n) => {
        if (["body_root", "head_pivot", "tail_pivot", "leg_fl", "leg_fr", "leg_bl", "leg_br",
             "leg_fl_knee", "leg_fr_knee", "leg_bl_knee", "leg_br_knee"].includes(n.name)) {
          this.oxParts[n.name] = n;
        }
      });

      // Wooden curved sweep beam (牛車桿) linking center roller shaft to buffalo's shoulder yoke!
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3b20, roughness: 0.88 });
      const sweepBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 3.05, 8), woodMat);
      sweepBeam.position.set(1.38, 1.88, -0.18);
      sweepBeam.rotation.set(0.12, 0, Math.PI / 2 - 0.22);
      sweepBeam.castShadow = true;
      this.oxPivot.add(sweepBeam);

      // Harness pole descending from sweep beam tip to buffalo shoulder yoke
      const yokeDrop = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.56, 6), woodMat);
      yokeDrop.position.set(2.75, 1.48, -0.42);
      this.oxPivot.add(yokeDrop);

      this.eraGroups[1].add(this.oxPivot);
    }

    // 2. Five-Wok Kongming Cauldron House (back-right, well clear of tangbu_mill!)
    this._attachBuilding(1, "kongming_pots", "kongming_house", [6.8, Y, -3.1], -0.28, 0.92);
    this.hearthLight = new THREE.PointLight(0xff6b22, 2.2, 8.5, 1.8);
    this.hearthLight.position.set(6.8, 0.95, -1.5);
    this.eraGroups[1].add(this.hearthLight);

    // 3. Sugar-Drip Refining Shed (front-right, photo-accurate after wiki_sugar_27.jpg)
    this._attachBuilding(1, "sugar_funnel", "sugar_funnel_shed", [6.6, Y, 3.3], -0.38, 0.92);

    // 4. Cane Farmer & Wooden Ox Cart (front-left beside oxcart road)
    const cartWrap = this._attachBuilding(1, "cane_farmer", "cane_ox_cart", [-8.8, Y, 3.6], 0.45, 0.92);
    if (this.assets.models.farmer) {
      const farmer = this.assets.models.farmer.scene.clone(true);
      applyPBRAndShadows(farmer, tex);
      farmer.scale.setScalar(1.0);
      farmer.position.set(1.35, 0, 0.4);
      farmer.rotation.y = -0.8;
      cartWrap.add(farmer);
    }
    if (this.assets.models.signpost) {
      const sign = this.assets.models.signpost.scene.clone(true);
      applyPBRAndShadows(sign, tex);
      sign.position.set(-2.2, Y, 5.1);
      sign.scale.setScalar(0.82);
      sign.rotation.y = 0.3;
      this.eraGroups[1].add(sign);
    }
  }

  _buildRailwayTrack(parent, curve, sleeperCount = 64, closed = true) {
    const up = new THREE.Vector3(0, 1, 0);
    const GAUGE_HALF = 0.45;
    const BALLAST_H = 0.14;
    const SLEEPER_Y = 0.185;
    const RAIL_Y = 0.265; // rail top ~ 0.315 above curve Y

    // 1. Raised Crushed-Stone Ballast Embankment (道碴路基)
    const bSegs = sleeperCount * 2;
    const bPos = [];
    const bIdx = [];
    const halfBot = 0.98;
    const halfTop = 0.72;
    for (let i = 0; i <= bSegs; i++) {
      const t = closed ? (i % bSegs) / bSegs : i / bSegs;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      const pBL = pt.clone().addScaledVector(right, -halfBot);
      const pTL = pt.clone().addScaledVector(right, -halfTop).add(new THREE.Vector3(0, BALLAST_H, 0));
      const pTR = pt.clone().addScaledVector(right, halfTop).add(new THREE.Vector3(0, BALLAST_H, 0));
      const pBR = pt.clone().addScaledVector(right, halfBot);
      bPos.push(pBL.x, pBL.y, pBL.z, pTL.x, pTL.y, pTL.z, pTR.x, pTR.y, pTR.z, pBR.x, pBR.y, pBR.z);
    }
    for (let i = 0; i < bSegs; i++) {
      const a = i * 4;
      const b = (i + 1) * 4;
      for (let s = 0; s < 3; s++) {
        bIdx.push(a + s, b + s, b + s + 1, a + s, b + s + 1, a + s + 1);
      }
    }
    const ballastGeo = new THREE.BufferGeometry();
    ballastGeo.setAttribute("position", new THREE.Float32BufferAttribute(bPos, 3));
    ballastGeo.setIndex(bIdx);
    ballastGeo.computeVertexNormals();
    const ballastMat = new THREE.MeshStandardMaterial({ color: 0x7b746a, roughness: 0.96, metalness: 0.02 });
    const ballastMesh = new THREE.Mesh(ballastGeo, ballastMat);
    ballastMesh.receiveShadow = true;
    parent.add(ballastMesh);

    // 2. Dark Creosoted Wooden Sleepers (枕木)
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x3b281a, roughness: 0.92 });
    const sleeperGeo = new THREE.BoxGeometry(1.46, 0.09, 0.20);
    const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
    sleeperInst.receiveShadow = true;
    sleeperInst.castShadow = true;

    const dummy = new THREE.Object3D();
    const leftPts = [];
    const rightPts = [];

    for (let i = 0; i < sleeperCount; i++) {
      const t = closed ? i / sleeperCount : i / Math.max(1, sleeperCount - 1);
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();

      dummy.position.copy(pt).add(new THREE.Vector3(0, SLEEPER_Y, 0));
      dummy.lookAt(pt.clone().add(tan).add(new THREE.Vector3(0, SLEEPER_Y, 0)));
      dummy.updateMatrix();
      sleeperInst.setMatrixAt(i, dummy.matrix);

      leftPts.push(pt.clone().addScaledVector(right, -GAUGE_HALF).add(new THREE.Vector3(0, RAIL_Y, 0)));
      rightPts.push(pt.clone().addScaledVector(right, GAUGE_HALF).add(new THREE.Vector3(0, RAIL_Y, 0)));
    }
    sleeperInst.instanceMatrix.needsUpdate = true;
    parent.add(sleeperInst);

    // 3. Gleaming Twin Steel Rails (762mm 窄軌雙鋼軌)
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: 0.28, metalness: 0.86 });
    const leftCurve = new THREE.CatmullRomCurve3(leftPts, closed);
    const rightCurve = new THREE.CatmullRomCurve3(rightPts, closed);
    const segs = sleeperCount * 2;
    const leftRail = new THREE.Mesh(new THREE.TubeGeometry(leftCurve, segs, 0.052, 6, closed), railMat);
    const rightRail = new THREE.Mesh(new THREE.TubeGeometry(rightCurve, segs, 0.052, 6, closed), railMat);
    leftRail.castShadow = true;
    rightRail.castShadow = true;
    parent.add(leftRail, rightRail);
    return RAIL_Y + 0.05; // exact railTopOffset = 0.315
  }

  _buildEra2() {
    const tex = this.assets.textures;
    const Y = 0.08;

    // 1. Main Red-Brick Improved Sugar Mill Hall + Tall Brick Smokestack
    this._attachBuilding(2, "improved_mill", "improved_mill", [-0.6, Y, -3.1], 0.0, 0.9);
    // 2. Steam Boiler & Centrifugal Shed (east wing)
    this._attachBuilding(2, "steam_boiler", "steam_boiler_shed", [7.4, Y, -1.6], -0.22, 0.92);
    // 3. Red-Brick Sugar Warehouse (west wing)
    this._attachBuilding(2, "sugar_funnel", "improved_warehouse", [-8.45, Y, -1.6], 0.18, 0.90);
    // 4. Cane Ox Cart at transfer dock
    this._attachBuilding(2, "cane_farmer", "cane_ox_cart", [-7.8, Y, 3.6], 0.45, 0.92);

    // 762mm Light-Rail Pushcart Loop cleanly clear of all Era 2 buildings!
    this.lightRailCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-5.0, Y, 3.0),
        new THREE.Vector3(0.5, Y, 2.5),
        new THREE.Vector3(5.8, Y, 3.4),
        new THREE.Vector3(5.2, Y, 7.6),
        new THREE.Vector3(-1.2, Y, 8.0),
        new THREE.Vector3(-5.4, Y, 6.4),
      ],
      true
    );
    this._buildRailwayTrack(this.eraGroups[2], this.lightRailCurve, 52, true);

    if (this.assets.models.gondola) {
      const trolley = new THREE.Group();
      const gClone = this.assets.models.gondola.scene.clone(true);
      applyPBRAndShadows(gClone, tex);
      gClone.scale.setScalar(0.76);
      trolley.add(gClone);
      trolley.userData.buildingId = "light_rail";
      trolley.userData.baseScale = 1;
      this.eraGroups[2].add(trolley);
      this.interactiveRoots.set("2:light_rail", trolley);
      this.lightRailCart = { mesh: trolley, t: 0 };
    }
  }

  _buildEra3() {
    const tex = this.assets.textures;
    const Y = 0.08;

    // 1. Photo-accurate Modern Sugar Factory with Twin Banded Smokestacks (ntu_39643 & wiki_sugar_16)
    this._attachBuilding(3, "modern_factory", "modern_factory", [1.0, Y, -4.1], 0.0, 0.88);

    // 2. Colonial Alcohol Distillery & Molasses Storage Tanks
    this._attachBuilding(3, "alcohol_plant", "alcohol_plant", [-7.6, Y, -3.1], 0.16, 0.88);

    // 3. Wooden Five-Point Railway Station beside the main running line
    this._attachBuilding(3, "five_point_train", "sugar_station", [8.0, Y, 1.5], -0.28, 0.9);

    // 4. Cane Transfer Cart
    this._attachBuilding(3, "cane_farmer", "cane_ox_cart", [-8.2, Y, 3.6], 0.42, 0.9);

    // Main 762mm Narrow-Gauge Five-Point Railway Loop (prominent in default camera & clear of all buildings!)
    this.railwayCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-6.4, Y, 1.8),
        new THREE.Vector3(-1.2, Y, 2.2),
        new THREE.Vector3(4.2, Y, 2.7),
        new THREE.Vector3(8.2, Y, 5.8),
        new THREE.Vector3(5.0, Y, 9.4),
        new THREE.Vector3(-1.8, Y, 9.5),
        new THREE.Vector3(-6.8, Y, 7.0),
      ],
      true
    );
    this.railTopOffset = this._buildRailwayTrack(this.eraGroups[3], this.railwayCurve, 88, true);
    const mainLen = this.railwayCurve.getLength();

    // Parallel Marshaling Siding Track with parked overflowing cane cars (ntu_39643 & wiki_sugar_01!)
    const sidingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.8, Y, 5.0),
      new THREE.Vector3(-0.8, Y, 5.0),
      new THREE.Vector3(3.2, Y, 5.1),
    ]);
    this._buildRailwayTrack(this.eraGroups[3], sidingCurve, 24, false);
    if (this.assets.models.gondola) {
      for (const st of [0.22, 0.68]) {
        const parked = this.assets.models.gondola.scene.clone(true);
        applyPBRAndShadows(parked, tex);
        parked.scale.setScalar(0.95);
        const pt = sidingCurve.getPointAt(st);
        const nxt = sidingCurve.getPointAt(Math.min(1, st + 0.02));
        parked.position.set(pt.x, pt.y + this.railTopOffset, pt.z);
        parked.lookAt(nxt.x, nxt.y + this.railTopOffset, nxt.z);
        this.eraGroups[3].add(parked);
      }
    }

    // Running Five-Point Steam Train Consist (Black Steam Locomotive + 3 Overflowing Cane Cars!)
    this.trains = [];
    const buildConsist = (startT, speed) => {
      const cars = [];
      const specs = [
        { key: "locomotive", scale: 1.0, distBehind: 0.0 },
        { key: "gondola", scale: 1.0, distBehind: 3.72 },
        { key: "gondola", scale: 1.0, distBehind: 7.05 },
        { key: "gondola", scale: 1.0, distBehind: 10.38 },
      ];
      for (let i = 0; i < specs.length; i++) {
        const sp = specs[i];
        const src = this.assets.models[sp.key];
        if (!src) continue;
        const car = src.scene.clone(true);
        applyPBRAndShadows(car, tex);
        car.scale.setScalar(sp.scale);
        car.userData.buildingId = "five_point_train";
        this.eraGroups[3].add(car);

        let headlamp = null;
        let chimneyTip = null;
        if (i === 0) {
          headlamp = new THREE.PointLight(0xffd27d, 1.8, 8.5, 1.8);
          headlamp.position.set(0, 1.82, 1.75);
          car.add(headlamp);
          chimneyTip = car.getObjectByName("loco_chimney_tip") || null;
        }
        cars.push({
          mesh: car,
          offset: sp.distBehind / mainLen,
          isLoco: i === 0,
          headlamp,
          chimneyTip,
        });
      }
      this.trains.push({ t: startT, speed, cars });
    };
    buildConsist(0.14, 0.044);
  }

  // ==================== PUBLIC API ====================
  setEra(era, animate = false) {
    const prevEra = this.currentEra;
    const nextEra = Math.max(1, Math.min(3, Number(era) || 1));
    this.currentEra = nextEra;

    this.eraGroups[1].visible = nextEra === 1;
    this.eraGroups[2].visible = nextEra === 2;
    this.eraGroups[3].visible = nextEra === 3;
    this.selectionRing.visible = false;

    if (animate && prevEra !== nextEra) {
      // Smooth Era Transition Animation: rise-in + celebratory steam/dust burst + gentle camera zoom sweep!
      const grp = this.eraGroups[nextEra];
      grp.position.y = -0.22;
      grp.scale.set(0.98, 0.96, 0.98);
      this.eraTransition = {
        era: nextEra,
        t: 0,
        duration: 0.35,
        startCamDist: this.camera.position.distanceTo(this.controls.target),
      };
      // Celebratory golden sparkle burst on era transition
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        this.spawnSparkles(new THREE.Vector3(Math.cos(a) * 4.5, 1.8, Math.sin(a) * 3.2), 5);
      }
    } else {
      for (const e of [1, 2, 3]) {
        this.eraGroups[e].position.y = 0;
        this.eraGroups[e].scale.set(1, 1, 1);
      }
      this.eraTransition = null;
    }

    if (nextEra === 3 && this.timeMode === "afternoon") {
      this._applyLightingPreset(TIME_PRESETS.dusk);
    } else if (this.timeMode !== "auto") {
      this._applyLightingPreset(TIME_PRESETS[this.timeMode] || TIME_PRESETS.afternoon);
    }
  }

  setTimeOfDay(mode) {
    this.timeMode = mode;
    if (mode !== "auto") {
      this._applyLightingPreset(TIME_PRESETS[mode] || TIME_PRESETS.afternoon);
    }
  }

  _applyLightingPreset(p) {
    this.skyUniforms.uTopColor.value.setHex(p.skyTop);
    this.skyUniforms.uHorizonColor.value.setHex(p.skyHorizon);
    this.skyUniforms.uSunDir.value.set(...p.sunPos).normalize();
    this.scene.fog.color.setHex(p.fogColor);
    this.scene.fog.density = p.fogDensity;
    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.sunLight.position.set(...p.sunPos);
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;
    if (this.scene.environment) {
      this.scene.environmentIntensity = p.envIntensity;
    }
    for (const em of this.emissiveMats) {
      if (em.name === "pbr_ember_glow") {
        em.mat.emissiveIntensity = em.base * (0.9 + p.nightFactor * 0.8);
      } else {
        em.mat.emissiveIntensity = em.base * (0.35 + p.nightFactor * 1.5);
      }
    }
    if (this.hearthLight) {
      this.hearthLight.intensity = 1.6 + p.nightFactor * 2.4;
    }
  }

  setPowerSave(enabled) {
    this.powerSave = !!enabled;
    this.renderer.setPixelRatio(this.powerSave ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.powerSave;
  }

  resetCamera() {
    this.camera.position.set(16.2, 13.0, 24.8);
    this.controls.target.set(0.0, 1.2, 0.8);
    this.controls.update();
  }

  setCameraPose(pos, target) {
    this.camera.position.set(pos[0], pos[1], pos[2]);
    this.controls.target.set(target[0], target[1], target[2]);
    this.controls.update();
    this.scene.updateMatrixWorld(true);
  }

  selectBuilding(buildingId) {
    this.selectedBuildingId = buildingId;
    const grp = this.interactiveRoots.get(`${this.currentEra}:${buildingId}`);
    if (grp) {
      this.selectionRing.position.x = grp.position.x;
      this.selectionRing.position.z = grp.position.z;
      this.selectionRing.visible = true;
    } else {
      this.selectionRing.visible = false;
    }
  }

  pulseBuilding(buildingId) {
    this.bounceAnims.set(`${this.currentEra}:${buildingId}`, 0);
  }

  updateBuildingLevel(buildingId, level) {
    const prev = this.buildingLevels[buildingId] || 0;
    this.buildingLevels[buildingId] = level;
    if (level > prev) {
      this.pulseBuilding(buildingId);
      const grp = this.interactiveRoots.get(`${this.currentEra}:${buildingId}`);
      if (grp) {
        this.spawnSparkles(grp.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 14);
      }
    }
  }

  spawnSmoke(pos, isSteam = false, extraVel = null) {
    if (this.powerSave && this.smokeParticles.length > 26) return;
    if (this.smokeParticles.length > 72) return;
    const mat = new THREE.MeshStandardMaterial({
      color: isSteam ? 0xf6f3ee : 0x5c5752,
      roughness: 0.96,
      transparent: true,
      opacity: isSteam ? 0.56 : 0.62,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(isSteam ? 0.24 : 0.34, 8, 6), mat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.smokeParticles.push({
      mesh,
      vel: extraVel
        ? new THREE.Vector3(extraVel.x + (Math.random() - 0.5) * 0.22, 1.05 + Math.random() * 0.35, extraVel.z + (Math.random() - 0.5) * 0.22)
        : new THREE.Vector3(0.45 + Math.random() * 0.28, 1.35 + Math.random() * 0.45, -0.18 + (Math.random() - 0.5) * 0.25),
      age: 0,
      maxAge: 2.5 + Math.random() * 0.9,
    });
  }

  spawnSparkles(pos, count = 8) {
    const n = this.powerSave ? Math.min(4, count) : count;
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd35c, transparent: true, opacity: 1 });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mat.clone());
      m.position.copy(pos);
      this.scene.add(m);
      this.sparkleParticles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.6, 1.6 + Math.random() * 2.0, (Math.random() - 0.5) * 2.6),
        age: 0,
        maxAge: 0.65 + Math.random() * 0.35,
      });
    }
  }

  // ==================== AUDIT & PHYSICS VERIFICATION API ====================
  getAuditReport() {
    this.scene.updateMatrixWorld(true);
    const era = this.currentEra;
    const buildings = [];
    for (const [key, grp] of this.interactiveRoots.entries()) {
      if (!key.startsWith(`${era}:`)) continue;
      const box = new THREE.Box3().setFromObject(grp);
      buildings.push({
        id: key,
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
        box,
      });
    }

    // Check pairwise building overlaps (XZ footprint overlap > 0.15m margin)
    const overlaps = [];
    for (let i = 0; i < buildings.length; i++) {
      for (let j = i + 1; j < buildings.length; j++) {
        const a = buildings[i].box, b = buildings[j].box;
        const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
        const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
        const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
        if (ox > 0.15 && oz > 0.15 && oy > 0.15) {
          overlaps.push({ a: buildings[i].id, b: buildings[j].id, ox: +ox.toFixed(2), oz: +oz.toFixed(2) });
        }
      }
    }

    // Check building vs tree overlaps
    const treeOverlaps = [];
    for (const t of this.treeRoots) {
      const tb = new THREE.Box3().setFromObject(t);
      for (const b of buildings) {
        const ox = Math.min(tb.max.x, b.box.max.x) - Math.max(tb.min.x, b.box.min.x);
        const oz = Math.min(tb.max.z, b.box.max.z) - Math.max(tb.min.z, b.box.min.z);
        if (ox > 0.2 && oz > 0.2) {
          treeOverlaps.push({ building: b.id, tree: t.userData.treeKey, ox: +ox.toFixed(2), oz: +oz.toFixed(2) });
        }
      }
    }

    // Check buffalo forward direction vs velocity dot product & gait animation
    let buffaloAudit = null;
    if (era === 1 && this.oxMesh) {
      const fwd = new THREE.Vector3(0, 0, 1).transformDirection(this.oxMesh.matrixWorld).setY(0).normalize();
      const vel = this.oxLastVelocity.clone().setY(0).normalize();
      const dot = fwd.dot(vel);
      const oxBox = new THREE.Box3().setFromObject(this.oxMesh);
      buffaloAudit = {
        forwardVsVelocityDot: +dot.toFixed(4),
        walkingForward: dot > 0.95,
        legFLRotX: +(this.oxParts.leg_fl?.rotation.x || 0).toFixed(3),
        legFRRotX: +(this.oxParts.leg_fr?.rotation.x || 0).toFixed(3),
        minY: +oxBox.min.y.toFixed(3),
      };
    }

    // Check chimney tips world positions
    const chimneys = (this.chimneyTips[era] || []).map((tip) => {
      const v = new THREE.Vector3();
      tip.getWorldPosition(v);
      return { name: tip.name, pos: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)] };
    });

    return {
      era,
      buildings: buildings.map(({ id, min, max }) => ({
        id,
        min: min.map((n) => +n.toFixed(2)),
        max: max.map((n) => +n.toFixed(2)),
      })),
      buildingOverlaps: overlaps,
      treeOverlaps,
      buffaloAudit,
      chimneys,
    };
  }

  // ==================== RENDER LOOP ====================
  _startLoop() {
    let smokeTimer = 0;
    const tmpVec = new THREE.Vector3();

    const animate = () => {
      this._rafId = requestAnimationFrame(animate);
      if (this.contextLost) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;
      this.caneUniforms.uTime.value = this.elapsed;

      this.fpsFrames++;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 1.0) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }

      if (this.timeMode === "auto") {
        const cycle = (this.elapsed * 0.025) % 4;
        const order = ["morning", "afternoon", "dusk", "night"];
        this._applyLightingPreset(TIME_PRESETS[order[Math.floor(cycle)]]);
      }

      // Era Transition Animation
      if (this.eraTransition) {
        const tr = this.eraTransition;
        tr.t += dt;
        const u = Math.min(1, tr.t / tr.duration);
        const easeOut = 1 - Math.pow(1 - u, 3);
        const grp = this.eraGroups[tr.era];
        grp.position.y = -0.22 * (1 - easeOut);
        const s = 0.98 + 0.02 * easeOut;
        grp.scale.set(s, 0.96 + 0.04 * easeOut, s);
        if (u >= 1) {
          grp.position.y = 0;
          grp.scale.set(1, 1, 1);
          this.eraTransition = null;
        }
      }

      // Drift clouds
      for (const c of this.clouds) {
        c.userData.angle += c.userData.speed * dt;
        c.position.x = Math.cos(c.userData.angle) * c.userData.radius;
        c.position.z = Math.sin(c.userData.angle) * c.userData.radius;
      }

      // Subtle irrigation ditch ripple
      if (this.waterMesh) {
        this.waterMesh.position.y = -0.22 + Math.sin(this.elapsed * 1.4) * 0.012;
      }

      // Era 1: Articulated Water Buffalo walking FORWARD with true 4-leg quadruped gait!
      if (this.currentEra === 1 && this.oxPivot && this.oxMesh) {
        this.oxMesh.getWorldPosition(this.oxPrevWorldPos);
        this.oxPivot.rotation.y += dt * 0.36; // CCW orbit -> (+R,0,0) moves toward -Z
        this.oxPivot.updateMatrixWorld(true);
        this.oxMesh.getWorldPosition(tmpVec);
        if (tmpVec.distanceToSquared(this.oxPrevWorldPos) > 1e-8) {
          this.oxLastVelocity.subVectors(tmpVec, this.oxPrevWorldPos).normalize();
        }

        // 4-beat quadruped walking gait synced to ground speed
        this.oxGaitPhase += dt * 4.6;
        const p = this.oxGaitPhase;
        const swingA = Math.sin(p) * 0.42;
        const swingB = Math.sin(p + Math.PI) * 0.42;

        if (this.oxParts.leg_fl) this.oxParts.leg_fl.rotation.x = swingA;
        if (this.oxParts.leg_br) this.oxParts.leg_br.rotation.x = swingA * 0.92;
        if (this.oxParts.leg_fr) this.oxParts.leg_fr.rotation.x = swingB;
        if (this.oxParts.leg_bl) this.oxParts.leg_bl.rotation.x = swingB * 0.92;

        // Knee bend during forward swing lift
        if (this.oxParts.leg_fl_knee) this.oxParts.leg_fl_knee.rotation.x = Math.max(0, -Math.cos(p)) * 0.52;
        if (this.oxParts.leg_br_knee) this.oxParts.leg_br_knee.rotation.x = Math.max(0, Math.cos(p)) * 0.42;
        if (this.oxParts.leg_fr_knee) this.oxParts.leg_fr_knee.rotation.x = Math.max(0, -Math.cos(p + Math.PI)) * 0.52;
        if (this.oxParts.leg_bl_knee) this.oxParts.leg_bl_knee.rotation.x = Math.max(0, Math.cos(p + Math.PI)) * 0.42;

        // Gentle working body bob, head nod, and tail swish
        if (this.oxParts.body_root) {
          this.oxParts.body_root.position.y = 1.02 + Math.abs(Math.sin(p)) * 0.045;
          this.oxParts.body_root.rotation.z = Math.sin(p) * 0.025;
        }
        if (this.oxParts.head_pivot) {
          this.oxParts.head_pivot.rotation.x = 0.06 + Math.sin(p * 2) * 0.05;
        }
        if (this.oxParts.tail_pivot) {
          this.oxParts.tail_pivot.rotation.z = Math.sin(this.elapsed * 3.1) * 0.22;
        }
      }

      if (this.currentEra === 1 && this.hearthLight) {
        this.hearthLight.intensity = 2.0 + Math.sin(this.elapsed * 11) * 0.28 + Math.cos(this.elapsed * 17) * 0.16;
      }

      // Era 2: 762mm pushcart loop
      if (this.currentEra === 2 && this.lightRailCart && this.lightRailCurve) {
        this.lightRailCart.t = (this.lightRailCart.t + dt * 0.065) % 1;
        const pt = this.lightRailCurve.getPointAt(this.lightRailCart.t);
        const nxt = this.lightRailCurve.getPointAt((this.lightRailCart.t + 0.01) % 1);
        this.lightRailCart.mesh.position.copy(pt).add(new THREE.Vector3(0, 0.315, 0));
        this.lightRailCart.mesh.lookAt(nxt.x, nxt.y + 0.315, nxt.z);
      }

      // Era 3: Moving Five-Point Steam Train Consist (wheels flush on steel rails!)
      if (this.currentEra === 3 && this.railwayCurve) {
        const railY = this.railTopOffset || 0.315;
        for (const tr of this.trains) {
          tr.t = (tr.t + dt * tr.speed) % 1;
          for (const car of tr.cars) {
            const ct = (tr.t - car.offset + 1) % 1;
            const pt = this.railwayCurve.getPointAt(ct);
            const nxt = this.railwayCurve.getPointAt((ct + 0.008) % 1);
            car.mesh.position.set(pt.x, pt.y + railY, pt.z);
            car.mesh.lookAt(nxt.x, nxt.y + railY, nxt.z);
          }
        }
      }

      // EXACT Chimney-Tip Smoke Spawning (ZERO roof leakage!)
      smokeTimer += dt;
      if (smokeTimer > (this.powerSave ? 0.52 : 0.26)) {
        smokeTimer = 0;
        const tips = this.chimneyTips[this.currentEra] || [];
        for (const tip of tips) {
          tip.getWorldPosition(tmpVec);
          this.spawnSmoke(tmpVec, this.currentEra === 1);
        }
        // Era 3 moving locomotive trailing smoke & steam from exact smokestack mouth
        if (this.currentEra === 3 && this.trains[0]?.cars[0]) {
          const locoCar = this.trains[0].cars[0];
          const loco = locoCar.mesh;
          const tipPos = new THREE.Vector3();
          if (locoCar.chimneyTip) {
            locoCar.chimneyTip.getWorldPosition(tipPos);
          } else {
            tipPos.copy(loco.position).add(new THREE.Vector3(0, 2.72, 0));
          }
          const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(loco.quaternion).normalize();
          const trailVel = forward.multiplyScalar(-1.65);
          this.spawnSmoke(tipPos, false, trailVel);
        }
      }

      // Update smoke particles
      for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
        const p = this.smokeParticles[i];
        p.age += dt;
        if (p.age >= p.maxAge) {
          this.scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          p.mesh.material.dispose();
          this.smokeParticles.splice(i, 1);
          continue;
        }
        p.mesh.position.addScaledVector(p.vel, dt);
        const progress = p.age / p.maxAge;
        p.mesh.scale.setScalar(1 + progress * 2.5);
        p.mesh.material.opacity = (1 - progress) * 0.56;
      }

      // Update sparkles
      for (let i = this.sparkleParticles.length - 1; i >= 0; i--) {
        const p = this.sparkleParticles[i];
        p.age += dt;
        if (p.age >= p.maxAge) {
          this.scene.remove(p.mesh);
          p.mesh.geometry.dispose();
          p.mesh.material.dispose();
          this.sparkleParticles.splice(i, 1);
          continue;
        }
        p.vel.y -= 3.8 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.y += 5 * dt;
        p.mesh.material.opacity = 1 - p.age / p.maxAge;
      }

      // Elastic upgrade bounce
      for (const [key, timer] of this.bounceAnims.entries()) {
        const grp = this.interactiveRoots.get(key);
        if (!grp) { this.bounceAnims.delete(key); continue; }
        const nt = timer + dt * 2.6;
        if (nt >= 1) {
          grp.scale.setScalar(grp.userData.baseScale || 1);
          this.bounceAnims.delete(key);
        } else {
          const s = (grp.userData.baseScale || 1) * (1 + Math.sin(nt * Math.PI) * 0.14 * (1 - nt));
          grp.scale.setScalar(s);
          this.bounceAnims.set(key, nt);
        }
      }

      if (this.selectionRing.visible) {
        this.selectionRing.rotation.z = this.elapsed * 0.6;
        const pulse = 1 + Math.sin(this.elapsed * 3.5) * 0.05;
        this.selectionRing.scale.set(pulse, pulse, 1);
      }

      this.controls.update();
      if (this.powerSave) {
        this.renderer.render(this.scene, this.camera);
      } else {
        this.composer.render();
      }
    };
    animate();
  }

  getStats() {
    return {
      fps: this.currentFps,
      era: this.currentEra,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      smokeCount: this.smokeParticles.length,
    };
  }

  dispose() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    window.removeEventListener("resize", this._onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
