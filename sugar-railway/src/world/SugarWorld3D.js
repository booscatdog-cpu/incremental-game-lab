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
    fogDensity: 0.0115,
    sunColor: 0xffd7a3,
    sunIntensity: 2.3,
    sunPos: [18, 13, 14],
    hemiSky: 0x9ec5f0,
    hemiGround: 0x7c6244,
    hemiIntensity: 0.78,
    envIntensity: 0.65,
    nightFactor: 0.2,
  },
  afternoon: {
    label: "午後",
    skyTop: 0x4c88c9,
    skyHorizon: 0xf4dec0,
    fogColor: 0xebd9be,
    fogDensity: 0.0095,
    sunColor: 0xfff0d4,
    sunIntensity: 2.85,
    sunPos: [16, 22, 14],
    hemiSky: 0xb6d6f5,
    hemiGround: 0x826c48,
    hemiIntensity: 0.85,
    envIntensity: 0.75,
    nightFactor: 0.0,
  },
  dusk: {
    label: "黃昏",
    skyTop: 0x3b3d73,
    skyHorizon: 0xf08c55,
    fogColor: 0xd98a62,
    fogDensity: 0.0125,
    sunColor: 0xff9452,
    sunIntensity: 2.25,
    sunPos: [-20, 9.5, 10],
    hemiSky: 0xc97b63,
    hemiGround: 0x4f3528,
    hemiIntensity: 0.65,
    envIntensity: 0.55,
    nightFactor: 0.75,
  },
  night: {
    label: "夜景",
    skyTop: 0x101830,
    skyHorizon: 0x263859,
    fogColor: 0x1b2944,
    fogDensity: 0.0145,
    sunColor: 0x8fb4e8,
    sunIntensity: 0.85,
    sunPos: [-12, 18, -14],
    hemiSky: 0x334d7a,
    hemiGround: 0x1d1c24,
    hemiIntensity: 0.45,
    envIntensity: 0.28,
    nightFactor: 1.0,
  },
};

function createSugarcaneGeometry() {
  // Single stalk + 4 curved drooping leaf blades merged into one BufferGeometry for crisp InstancedMesh!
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

  // Stalk: 5-sided tapered prism (height 1.75)
  const sides = 5;
  const h = 1.72;
  const rBot = 0.042;
  const rTop = 0.024;
  const stalkBotCol = new THREE.Color(0x6e8b38);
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

  // 5 arched drooping sugarcane leaves radiating from upper stalk
  const leafCol1 = new THREE.Color(0x4c8a32);
  const leafCol2 = new THREE.Color(0x6fb040);
  for (let l = 0; l < 5; l++) {
    const ang = (l / 5) * Math.PI * 2 + 0.3;
    const baseY = 1.05 + (l % 3) * 0.24;
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const side = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).multiplyScalar(0.055);
    const p0 = new THREE.Vector3(0, baseY, 0);
    const p1 = dir.clone().multiplyScalar(0.32).add(new THREE.Vector3(0, baseY + 0.28, 0));
    const p2 = dir.clone().multiplyScalar(0.68).add(new THREE.Vector3(0, baseY + 0.14, 0));
    const p3 = dir.clone().multiplyScalar(0.95).add(new THREE.Vector3(0, baseY - 0.18, 0));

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
    this.timeMode = "afternoon"; // morning | afternoon | dusk | night | auto
    this.powerSave = false;
    this.selectedBuildingId = null;
    this.buildingLevels = {};
    this.contextLost = false;

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.currentFps = 60;

    this.interactiveRoots = new Map(); // buildingId -> THREE.Group
    this.bounceAnims = new Map(); // buildingId -> timer
    this.smokeParticles = [];
    this.sparkleParticles = [];
    this.eraGroups = { 1: new THREE.Group(), 2: new THREE.Group(), 3: new THREE.Group() };
    this.trains = [];
    this.lightRailCart = null;
    this.lightRailCurve = null;
    this.oxPivot = null;
    this.oxMesh = null;
    this.flywheelMesh = null;
    this.hearthLight = null;
    this.waterMesh = null;
    this.caneUniforms = { uTime: { value: 0 } };
    this.clouds = [];
    this.emissiveMats = [];
    this.selectionRing = null;

    this._initRenderer();
    this._initScene();
    this._initControls();
    this._initPostProcessing();
    this._initEvents();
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
    this.scene.fog = new THREE.FogExp2(0xebd9be, 0.0095);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.3, 220);
    // Framed for mobile portrait (390x844): shows full diorama + distant Alishan foothills & sky!
    this.camera.position.set(17.2, 12.2, 22.8);

    // Sky Dome shader
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x4c88c9) },
      uHorizonColor: { value: new THREE.Color(0xf4dec0) },
      uSunDir: { value: new THREE.Vector3(16, 22, 14).normalize() },
      uSunColor: { value: new THREE.Color(0xfff0d4) },
    };
    const skyGeo = new THREE.SphereGeometry(130, 32, 20);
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
        uniform vec3 uSunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.35 + 0.08, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.65));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 36.0) * 0.55;
          col += uSunColor * pow(sunDot, 6.0) * 0.12;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Lights
    this.hemiLight = new THREE.HemisphereLight(0xb6d6f5, 0x826c48, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.85);
    this.sunLight.position.set(16, 22, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const d = 17;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    // Subtle warm fill light from opposite side so shadowed faces stay readable
    this.fillLight = new THREE.DirectionalLight(0xffd7b0, 0.45);
    this.fillLight.position.set(-14, 10, -12);
    this.scene.add(this.fillLight);

    // Selection ground highlight ring
    const ringGeo = new THREE.RingGeometry(1.75, 2.05, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe6a23c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.09;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 32;
    this.controls.minPolarAngle = 0.32;
    this.controls.maxPolarAngle = 1.18;
    this.controls.target.set(0.4, 1.35, 0.2);
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.85;
    this.controls.update();
  }

  _initPostProcessing() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.45, 0.88);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  _initEvents() {
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let downTime = 0;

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
      for (const [id, grp] of this.interactiveRoots.entries()) {
        if (grp.visible && grp.parent === activeGroup) {
          targets.push(grp);
        }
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

      // Tap anywhere on the sugarcane field or ground -> manual cane press!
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

    this.setEra(1);
    this.setTimeOfDay("afternoon");
    this._startLoop();
  }

  _buildLandscape() {
    const tex = this.assets.textures;

    // 1. Continuous Chia-Nan Plain terrain with gentle outer hills & flat central plaza
    const geo = new THREE.PlaneGeometry(150, 150, 68, 68);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const cols = [];
    const cPlaza = new THREE.Color(0x9fb868);
    const cPlain = new THREE.Color(0x7ca14d);
    const cHill = new THREE.Color(0x557a44);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      let y = 0;
      if (r > 13.5) {
        const t = Math.min(1, (r - 13.5) / 28);
        const wave =
          Math.sin(x * 0.085) * Math.cos(z * 0.075) * 2.2 +
          Math.sin(x * 0.19 + z * 0.14) * 0.65;
        y = t * t * (3.2 + Math.max(0, wave));
      }
      // Carve gentle irrigation canal along back-left (z ~ -10.5..-13)
      const canalCenter = -11.5 + Math.sin(x * 0.12) * 1.4;
      const distCanal = Math.abs(z - canalCenter);
      if (distCanal < 2.3 && r < 36) {
        const ct = 1 - distCanal / 2.3;
        y -= ct * ct * 0.95;
      }
      pos.setY(i, y);

      const c = cPlaza.clone().lerp(cPlain, Math.min(1, r / 20));
      if (y > 1.8) c.lerp(cHill, Math.min(1, (y - 1.8) / 4));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: tex.grass?.map || null,
      normalMap: tex.grass?.normalMap || null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: tex.grass?.roughnessMap || null,
      roughness: 0.94,
      metalness: 0.0,
    });
    this.groundMesh = new THREE.Mesh(geo, groundMat);
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // 2. Warm packed-earth sugar mill courtyard & connecting dirt paths
    const mudMat = new THREE.MeshStandardMaterial({
      color: 0xd4bc96,
      map: tex.mud?.map || null,
      normalMap: tex.mud?.normalMap || null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.95,
    });
    const courtyard = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.6, 0.06, 40), mudMat);
    courtyard.position.set(0.8, 0.015, -0.3);
    courtyard.receiveShadow = true;
    this.scene.add(courtyard);

    // 3. Chia-Nan Irrigation Canal water plane
    const waterGeo = new THREE.PlaneGeometry(76, 4.8, 32, 4);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x3b8698,
      roughness: 0.16,
      metalness: 0.25,
      transparent: true,
      opacity: 0.86,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.set(0, -0.36, -11.5);
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);

    // 4. Distant Alishan Mountain Range silhouettes ringing the horizon
    const mtnMat = new THREE.MeshStandardMaterial({
      color: 0x5c7c69,
      roughness: 0.95,
      flatShading: true,
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.15;
      const dist = 54 + (i % 3) * 8;
      const h = 9 + (i % 4) * 3.8;
      const r = 13 + (i % 3) * 4.5;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mtnMat);
      peak.position.set(Math.cos(a) * dist, h * 0.36, Math.sin(a) * dist);
      peak.rotation.y = i * 1.1;
      peak.scale.set(1.4, 1, 0.9);
      this.scene.add(peak);
    }

    // 5. Real CC0 Tropical Trees (Palms, Banyan/Oaks, Acacias) around perimeter
    const treePlacements = [
      { key: "palm_curved", pos: [-8.5, 0, -6.8], s: 2.2, r: 0.4 },
      { key: "palm_tall", pos: [-6.8, 0, -8.2], s: 2.5, r: 1.7 },
      { key: "palm_curved", pos: [8.8, 0, -6.5], s: 2.3, r: 2.4 },
      { key: "oak_tree", pos: [10.4, 0, -3.2], s: 2.2, r: 0.8 },
      { key: "acacia_tree", pos: [-10.8, 0, -1.2], s: 2.1, r: 1.3 },
      { key: "palm_tall", pos: [9.6, 0, 5.8], s: 2.2, r: 3.1 },
      { key: "oak_tree", pos: [-9.8, 0, 6.4], s: 2.0, r: 2.1 },
      { key: "palm_curved", pos: [1.5, 0, -9.2], s: 2.1, r: 4.1 },
      { key: "acacia_tree", pos: [-2.8, 0, -9.0], s: 1.9, r: 0.5 },
      { key: "oak_tree", pos: [12.5, 0.3, -9.5], s: 2.5, r: 1.9 },
      { key: "palm_tall", pos: [-12.6, 0.2, -7.8], s: 2.4, r: 2.9 },
    ];
    for (const tp of treePlacements) {
      const src = this.assets.models[tp.key];
      if (!src) continue;
      const clone = src.scene.clone(true);
      applyPBRAndShadows(clone, tex, { tintColor: 0x9aa47a });
      clone.traverse((m) => { if (m.isMesh && m.material) { m.material.roughness = 0.94; m.material.envMapIntensity = 0.32; } });
      clone.position.set(...tp.pos);
      clone.scale.setScalar(tp.s);
      clone.rotation.y = tp.r;
      this.scene.add(clone);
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
      const rad = 32 + (i % 3) * 10;
      cg.position.set(Math.cos(ang) * rad, 19 + (i % 3) * 3, Math.sin(ang) * rad);
      cg.userData = { angle: ang, radius: rad, speed: 0.012 + (i % 3) * 0.005 };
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

    // Inject organic wind-wave vertex shader sway!
    caneMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.caneUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec4 wpCane = instanceMatrix * vec4(transformed, 1.0);
          float hFactor = clamp(position.y / 1.7, 0.0, 1.0);
          float sway = sin(uTime * 2.1 + wpCane.x * 0.55 + wpCane.z * 0.42) * 0.14 * hFactor * hFactor;
          float swayZ = cos(uTime * 1.65 + wpCane.z * 0.6) * 0.08 * hFactor * hFactor;
          transformed.x += sway;
          transformed.z += swayZ;
          `
        );
    };

    // Organize sugarcane into neat Taiwanese furrow plots on the front-left & far-left
    const slots = [];
    // Plot A: front-left furrows
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 15; col++) {
        const x = -9.6 + col * 0.58 + (row % 2) * 0.16;
        const z = 4.2 + row * 0.62 + (col % 2) * 0.08;
        if (Math.hypot(x + 4.4, z - 2.2) < 2.2) continue;
        slots.push({ x, z, s: 0.86 + ((row * 7 + col * 3) % 5) * 0.07, ry: (row + col) * 1.3 });
      }
    }
    // Plot B: far-left rows
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        const x = -11.4 + col * 0.56;
        const z = -2.6 + row * 0.64;
        slots.push({ x, z, s: 0.82 + ((row * 5 + col * 2) % 5) * 0.07, ry: (row * 2 + col) * 0.9 });
      }
    }
    // Plot C: front-right patch
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 9; col++) {
        const x = 4.6 + col * 0.58;
        const z = 6.2 + row * 0.62;
        slots.push({ x, z, s: 0.84 + ((row + col) % 4) * 0.08, ry: col * 1.7 });
      }
    }

    this.caneSlots = slots;
    this.caneMesh = new THREE.InstancedMesh(caneGeo, caneMat, slots.length);
    this.caneMesh.castShadow = true;
    this.caneMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      dummy.position.set(s.x, 0, s.z);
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

  _attachBuilding(era, buildingId, modelKey, pos, rotY = 0, scale = 1.0) {
    const src = this.assets.models[modelKey];
    const wrapper = new THREE.Group();
    wrapper.position.set(...pos);
    wrapper.rotation.y = rotY;
    wrapper.scale.setScalar(scale);
    wrapper.userData.buildingId = buildingId;
    wrapper.userData.baseScale = scale;

    if (src) {
      const clone = src.scene.clone(true);
      applyPBRAndShadows(clone, this.assets.textures);
      this._registerEmissives(clone);
      wrapper.add(clone);
    }
    this.eraGroups[era].add(wrapper);
    this.interactiveRoots.set(`${era}:${buildingId}`, wrapper);
    return wrapper;
  }

  _buildEra1() {
    const tex = this.assets.textures;

    // 1. Stone Mill Tangbu (centerpiece)
    const tangbu = this._attachBuilding(1, "stone_mill", "tangbu_mill", [-0.6, 0, -0.8], 0.35, 1.08);

    // Animated Water Buffalo (Quaternius CC0 Bull) tethered by wooden yoke walking around the stone mill!
    if (this.assets.models.bull) {
      this.oxPivot = new THREE.Group();
      this.oxPivot.position.set(-0.6, 0, -0.8);

      const bull = this.assets.models.bull.scene.clone(true);
      applyPBRAndShadows(bull, tex);
      bull.scale.setScalar(0.95);
      // Bull faces +Z in source GLB; place at radius 3.45 on +X, facing +Z (tangent CCW!)
      bull.position.set(3.45, 0.06, 0);
      bull.rotation.y = 0;
      this.oxMesh = bull;
      this.oxPivot.add(bull);

      // Wooden pulling yoke beam (牽木) from center mill frame to bull's shoulders
      const yokeMat = new THREE.MeshStandardMaterial({ color: 0x5c3b20, roughness: 0.88 });
      const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 3.3, 8), yokeMat);
      yoke.rotation.z = Math.PI / 2;
      yoke.position.set(1.75, 1.25, 0);
      yoke.castShadow = true;
      this.oxPivot.add(yoke);

      this.eraGroups[1].add(this.oxPivot);
    }

    // 2. Five-Wok Kongming Cauldron House (right-back)
    const kongming = this._attachBuilding(1, "kongming_pots", "kongming_house", [6.1, 0, -2.5], -0.48, 1.02);
    // Warm flickering hearth fire PointLight
    this.hearthLight = new THREE.PointLight(0xff6b22, 2.2, 8.5, 1.8);
    this.hearthLight.position.set(5.2, 0.9, -1.6);
    this.eraGroups[1].add(this.hearthLight);

    // 3. Sugar-Drip Refining Shed (front-right)
    this._attachBuilding(1, "sugar_funnel", "sugar_funnel_shed", [4.3, 0, 4.1], -0.68, 1.02);

    // 4. Cane Farmer & Wooden Ox Cart (front-left beside sugarcane furrows)
    const cartWrap = this._attachBuilding(1, "cane_farmer", "cane_ox_cart", [-5.4, 0, 2.3], 0.58, 1.02);
    if (this.assets.models.farmer) {
      const farmer = this.assets.models.farmer.scene.clone(true);
      applyPBRAndShadows(farmer, tex);
      farmer.scale.setScalar(1.05);
      farmer.position.set(1.25, 0, 0.45);
      farmer.rotation.y = -0.8;
      cartWrap.add(farmer);
    }
    if (this.assets.models.signpost) {
      const sign = this.assets.models.signpost.scene.clone(true);
      applyPBRAndShadows(sign, tex);
      sign.position.set(-1.6, 0, 4.6);
      sign.scale.setScalar(0.85);
      sign.rotation.y = 0.4;
      this.eraGroups[1].add(sign);
    }
    // Keep reference to tangbu so unused var lint doesn't complain
    void tangbu;
    void kongming;
  }

  _buildRailwayTrack(parent, curve, sleeperCount = 64) {
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x4b3423, roughness: 0.9 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x5c636b, roughness: 0.35, metalness: 0.85 });
    const sleeperGeo = new THREE.BoxGeometry(1.18, 0.08, 0.16);

    const sleeperInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
    sleeperInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const leftPts = [];
    const rightPts = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < sleeperCount; i++) {
      const t = i / sleeperCount;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();

      dummy.position.copy(pt).add(new THREE.Vector3(0, 0.05, 0));
      dummy.lookAt(pt.clone().add(tan));
      dummy.updateMatrix();
      sleeperInst.setMatrixAt(i, dummy.matrix);

      leftPts.push(pt.clone().addScaledVector(right, -0.34).add(new THREE.Vector3(0, 0.11, 0)));
      rightPts.push(pt.clone().addScaledVector(right, 0.34).add(new THREE.Vector3(0, 0.11, 0)));
    }
    sleeperInst.instanceMatrix.needsUpdate = true;
    parent.add(sleeperInst);

    const leftCurve = new THREE.CatmullRomCurve3(leftPts, true);
    const rightCurve = new THREE.CatmullRomCurve3(rightPts, true);
    const leftRail = new THREE.Mesh(new THREE.TubeGeometry(leftCurve, sleeperCount * 2, 0.036, 5, true), railMat);
    const rightRail = new THREE.Mesh(new THREE.TubeGeometry(rightCurve, sleeperCount * 2, 0.036, 5, true), railMat);
    leftRail.castShadow = true;
    rightRail.castShadow = true;
    parent.add(leftRail, rightRail);
  }

  _buildEra2() {
    const tex = this.assets.textures;
    // Red-brick improved sugar mill centerpiece
    const imp = this._attachBuilding(2, "iron_mill", "improved_mill", [0.2, 0, -1.5], -0.18, 1.08);
    // Also map steam_engine to improved_mill / boiler side
    this.interactiveRoots.set("2:steam_engine", imp);

    // Upgraded auxiliary buildings
    this._attachBuilding(2, "kongming_pots", "kongming_house", [5.6, 0, -0.2], -0.85, 0.92);
    this._attachBuilding(2, "sugar_funnel", "sugar_funnel_shed", [-5.2, 0, -1.6], 0.52, 0.96);
    this._attachBuilding(2, "cane_farmer", "cane_ox_cart", [-4.8, 0, 3.8], 0.65, 1.0);

    // 762mm Light-rail pushcart loop!
    this.lightRailCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-4.2, 0, 4.6),
        new THREE.Vector3(0.5, 0, 3.4),
        new THREE.Vector3(4.8, 0, 4.8),
        new THREE.Vector3(3.2, 0, 7.6),
        new THREE.Vector3(-2.4, 0, 7.2),
      ],
      true
    );
    this._buildRailwayTrack(this.eraGroups[2], this.lightRailCurve, 44);

    if (this.assets.models.gondola) {
      const trolley = new THREE.Group();
      const gClone = this.assets.models.gondola.scene.clone(true);
      applyPBRAndShadows(gClone, tex);
      gClone.scale.setScalar(0.85);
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

    // Monumental Bridgehead Modern Sugar Factory
    this._attachBuilding(3, "modern_factory", "modern_factory", [1.0, 0, -3.2], -0.15, 1.06);

    // Bridgehead Alcohol Distillery
    this._attachBuilding(3, "alcohol_plant", "alcohol_plant", [-5.6, 0, -3.2], 0.25, 1.02);

    // Wooden Sugar Railway Station (tapping opens five_point_train card!)
    this._attachBuilding(3, "five_point_train", "sugar_station", [5.9, 0, 2.5], -0.62, 1.02);

    // Cane depot cart
    this._attachBuilding(3, "cane_farmer", "cane_ox_cart", [-5.4, 0, 3.6], 0.45, 0.96);

    // Full 762mm Curved Narrow-Gauge Sugar Railway Loop!
    this.railwayCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-6.8, 0, 0.8),
        new THREE.Vector3(-2.5, 0, 2.0),
        new THREE.Vector3(3.2, 0, 2.2),
        new THREE.Vector3(7.4, 0, 4.8),
        new THREE.Vector3(5.6, 0, 8.2),
        new THREE.Vector3(-0.8, 0, 8.5),
        new THREE.Vector3(-6.4, 0, 6.2),
      ],
      true
    );
    this._buildRailwayTrack(this.eraGroups[3], this.railwayCurve, 78);

    // Build 1 full steam train consist (Locomotive + 2 Cane Gondolas + 1 Molasses/Alcohol Tank Car)
    this.trains = [];
    const buildConsist = (startT, speed) => {
      const cars = [];
      const keys = ["locomotive", "gondola", "gondola", "tank_car"];
      for (let i = 0; i < keys.length; i++) {
        const src = this.assets.models[keys[i]];
        if (!src) continue;
        const car = src.scene.clone(true);
        applyPBRAndShadows(car, tex);
        car.scale.setScalar(i === 0 ? 1.05 : 0.95);
        car.userData.buildingId = "five_point_train";
        this.eraGroups[3].add(car);

        let headlamp = null;
        if (i === 0) {
          headlamp = new THREE.PointLight(0xffd27d, 1.6, 7, 1.8);
          headlamp.position.set(0, 0.85, 1.1);
          car.add(headlamp);
        }
        cars.push({ mesh: car, offset: i * 0.046, isLoco: i === 0, headlamp });
      }
      this.trains.push({ t: startT, speed, cars });
    };
    buildConsist(0.08, 0.055);
  }

  // ==================== PUBLIC API ====================

  setEra(era) {
    this.currentEra = Math.max(1, Math.min(3, Number(era) || 1));
    this.eraGroups[1].visible = this.currentEra === 1;
    this.eraGroups[2].visible = this.currentEra === 2;
    this.eraGroups[3].visible = this.currentEra === 3;
    this.selectionRing.visible = false;
    this.selectedBuildingId = null;

    // Era-specific subtle camera & atmosphere framing
    if (this.currentEra === 3 && this.timeMode === "afternoon") {
      // Slightly wider view for the grand factory + railway loop
      this.controls.target.set(0.5, 1.4, 1.2);
    } else {
      this.controls.target.set(0.4, 1.35, 0.2);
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
    this.skyUniforms.uSunColor.value.setHex(p.sunColor);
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

    // Boost warm lanterns, furnace embers & arched windows at dusk/night!
    for (const em of this.emissiveMats) {
      if (em.name === "pbr_ember_glow") {
        em.mat.emissiveIntensity = em.base * (0.9 + p.nightFactor * 0.85);
      } else {
        em.mat.emissiveIntensity = em.base * (0.35 + p.nightFactor * 1.65);
      }
    }
    if (this.hearthLight) {
      this.hearthLight.intensity = 1.4 + p.nightFactor * 2.6;
    }
  }

  setPowerSave(enabled) {
    this.powerSave = Boolean(enabled);
    const maxDpr = this.powerSave ? 1.25 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.powerSave;
  }

  resetCamera() {
    this.camera.position.set(17.2, 12.2, 22.8);
    this.controls.target.set(0.4, 1.35, 0.2);
    this.controls.update();
  }

  selectBuilding(buildingId) {
    this.selectedBuildingId = buildingId;
    const grp = this.interactiveRoots.get(`${this.currentEra}:${buildingId}`);
    if (grp) {
      this.selectionRing.position.set(grp.position.x, 0.09, grp.position.z);
      this.selectionRing.visible = true;
    } else {
      this.selectionRing.visible = false;
    }
  }

  pulseBuilding(buildingId) {
    this.bounceAnims.set(`${this.currentEra}:${buildingId}`, 0.001);
  }

  updateBuildingLevel(buildingId, level) {
    const prev = this.buildingLevels[buildingId] || 0;
    this.buildingLevels[buildingId] = level;
    if (level > prev) {
      this.pulseBuilding(buildingId);
      const grp = this.interactiveRoots.get(`${this.currentEra}:${buildingId}`);
      if (grp) {
        this.spawnSparkles(grp.position.clone().add(new THREE.Vector3(0, 2.0, 0)), 12);
      }
    }
  }

  spawnSmoke(pos, isSteam = false) {
    if (this.powerSave && this.smokeParticles.length > 26) return;
    if (this.smokeParticles.length > 65) return;
    const geo = new THREE.SphereGeometry(isSteam ? 0.16 : 0.22, 7, 6);
    const mat = new THREE.MeshStandardMaterial({
      color: isSteam ? 0xfbf8f2 : 0xded9d0,
      roughness: 1.0,
      transparent: true,
      opacity: isSteam ? 0.58 : 0.65,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    this.scene.add(m);
    this.smokeParticles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.22 + 0.18, isSteam ? 0.95 : 1.25, (Math.random() - 0.5) * 0.18),
      age: 0,
      maxAge: isSteam ? 2.1 : 3.2,
    });
  }

  spawnSparkles(pos, count = 8) {
    const n = this.powerSave ? Math.ceil(count / 2) : count;
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffd35c : 0xfff3c4,
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.4, (Math.random() - 0.5) * 0.6));
      this.scene.add(m);
      this.sparkleParticles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.8, 1.8 + Math.random() * 1.6, (Math.random() - 0.5) * 1.8),
        age: 0,
        maxAge: 0.85 + Math.random() * 0.35,
      });
    }
  }

  // ==================== RENDER LOOP ====================

  _startLoop() {
    let smokeTimer = 0;
    const animate = () => {
      this._rafId = requestAnimationFrame(animate);
      if (this.contextLost) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;
      this.caneUniforms.uTime.value = this.elapsed;

      // Track FPS
      this.fpsFrames++;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 1.0) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }

      // Auto day/night cycle
      if (this.timeMode === "auto") {
        const phase = (this.elapsed * 0.04) % 4;
        const keys = ["morning", "afternoon", "dusk", "night"];
        const idx = Math.floor(phase);
        this._applyLightingPreset(TIME_PRESETS[keys[idx]]);
      }

      // Clouds drift
      for (const c of this.clouds) {
        c.userData.angle += c.userData.speed * dt;
        c.position.x = Math.cos(c.userData.angle) * c.userData.radius;
        c.position.z = Math.sin(c.userData.angle) * c.userData.radius;
      }

      // Water subtle shimmer
      if (this.waterMesh) {
        this.waterMesh.position.y = -0.36 + Math.sin(this.elapsed * 1.5) * 0.02;
      }

      // Era 1: Animated Water Buffalo walking around stone mill!
      if (this.currentEra === 1 && this.oxPivot && this.oxMesh) {
        const speed = 0.42 + Math.min(0.45, (this.buildingLevels.stone_mill || 0) * 0.015);
        this.oxPivot.rotation.y += speed * dt;
        // Organic walk cycle bob, shoulder sway & gentle head pitch
        const stride = this.elapsed * (4.8 + speed * 2.0);
        this.oxMesh.position.y = 0.06 + Math.abs(Math.sin(stride)) * 0.075;
        this.oxMesh.rotation.z = Math.sin(stride) * 0.055;
        this.oxMesh.rotation.x = Math.cos(stride * 0.5) * 0.035;
      }

      // Era 1 hearth fire flicker
      if (this.currentEra === 1 && this.hearthLight) {
        this.hearthLight.intensity = 1.8 + Math.sin(this.elapsed * 11.3) * 0.35 + Math.cos(this.elapsed * 7.1) * 0.2;
      }

      // Era 2: Light-rail cane trolley rolling along 762mm track
      if (this.currentEra === 2 && this.lightRailCart && this.lightRailCurve) {
        this.lightRailCart.t = (this.lightRailCart.t + 0.075 * dt) % 1;
        const pt = this.lightRailCurve.getPointAt(this.lightRailCart.t);
        const tan = this.lightRailCurve.getTangentAt(this.lightRailCart.t);
        this.lightRailCart.mesh.position.copy(pt).add(new THREE.Vector3(0, 0.14, 0));
        this.lightRailCart.mesh.lookAt(pt.clone().add(tan));
      }

      // Era 3: 5-Point Narrow-Gauge Steam Train running smoothly along curved railway!
      if (this.currentEra === 3 && this.railwayCurve) {
        for (const tr of this.trains) {
          tr.t = (tr.t + tr.speed * dt) % 1;
          for (const car of tr.cars) {
            const ct = (tr.t - car.offset + 1) % 1;
            const pt = this.railwayCurve.getPointAt(ct);
            const tan = this.railwayCurve.getTangentAt(ct);
            car.mesh.position.copy(pt).add(new THREE.Vector3(0, 0.14, 0));
            car.mesh.lookAt(pt.clone().add(tan));
          }
        }
      }

      // Smoke & steam emission
      smokeTimer += dt;
      if (smokeTimer > (this.powerSave ? 0.55 : 0.28)) {
        smokeTimer = 0;
        if (this.currentEra === 1) {
          // Kongming chimney smoke + cauldron steam
          this.spawnSmoke(new THREE.Vector3(7.3, 5.3, -3.0), false);
          this.spawnSmoke(new THREE.Vector3(5.8, 1.8, -2.3), true);
        } else if (this.currentEra === 2) {
          this.spawnSmoke(new THREE.Vector3(3.0, 8.2, -2.4), false);
          this.spawnSmoke(new THREE.Vector3(2.9, 2.3, -1.1), true);
        } else if (this.currentEra === 3) {
          // Towering modern factory chimney smoke
          this.spawnSmoke(new THREE.Vector3(4.1, 11.4, -4.4), false);
          // Moving locomotive steam puff!
          if (this.trains[0]?.cars[0]) {
            const locoPos = this.trains[0].cars[0].mesh.position.clone().add(new THREE.Vector3(0, 1.35, 0));
            this.spawnSmoke(locoPos, true);
          }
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
        const sc = 1 + progress * 2.4;
        p.mesh.scale.setScalar(sc);
        p.mesh.material.opacity = (1 - progress) * 0.55;
      }

      // Update sparkle particles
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

      // Elastic upgrade bounce animation
      for (const [key, timer] of this.bounceAnims.entries()) {
        const grp = this.interactiveRoots.get(key);
        if (!grp) {
          this.bounceAnims.delete(key);
          continue;
        }
        const nt = timer + dt * 4.2;
        if (nt >= 1) {
          grp.scale.setScalar(grp.userData.baseScale || 1);
          this.bounceAnims.delete(key);
        } else {
          const pop = 1 + Math.sin(nt * Math.PI) * 0.14 * (1 - nt * 0.4);
          grp.scale.setScalar((grp.userData.baseScale || 1) * pop);
          this.bounceAnims.set(key, nt);
        }
      }

      // Selection ring pulse
      if (this.selectionRing.visible) {
        const s = 1 + Math.sin(this.elapsed * 4.2) * 0.06;
        this.selectionRing.scale.set(s, s, 1);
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
      timeMode: this.timeMode,
      powerSave: this.powerSave,
      contextLost: this.contextLost,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  dispose() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    window.removeEventListener("resize", this._onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
