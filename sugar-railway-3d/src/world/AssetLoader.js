import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";

const BASE = import.meta.env.BASE_URL || "./";

const MODEL_FILES = {
  // Custom photo-accurate Taiwanese sugar heritage GLBs (Sprint 2)
  tangbu_mill: "models/tangbu_mill.glb",
  water_buffalo: "models/water_buffalo.glb",
  kongming_house: "models/kongming_house.glb",
  sugar_funnel_shed: "models/sugar_funnel_shed.glb",
  cane_ox_cart: "models/cane_ox_cart.glb",
  improved_mill: "models/improved_mill.glb",
  steam_boiler_shed: "models/steam_boiler_shed.glb",
  improved_warehouse: "models/improved_warehouse.glb",
  modern_factory: "models/modern_factory.glb",
  sugar_station: "models/sugar_station.glb",
  alcohol_plant: "models/alcohol_plant.glb",
  // Authentic Southern Taiwan trees & bamboo windbreaks (ZERO jelly blobs)
  tree_banyan: "models/tree_banyan.glb",
  tree_mango: "models/tree_mango.glb",
  tree_betel_palm: "models/tree_betel_palm.glb",
  bamboo_cluster: "models/bamboo_cluster.glb",
  bamboo_dome_frame: "models/bamboo_dome_frame.glb",
  locomotive: "models/five_point_locomotive.glb",
  gondola: "models/five_point_cane_car.glb",
  // CC0 Quaternius / Kenney GLBs
  farmer: "models/low-poly-farmer-character.glb",
  tank_car: "models/rail-tank-car.glb",
  signpost: "models/wooden-signpost.glb",
};

const TEXTURE_SETS = [
  "brick",
  "thatch",
  "clay_tiles",
  "bamboo",
  "grass",
  "mud",
  "corrugated",
];

function configureTex(tex, repeatX, repeatY, isColor = false, maxAniso = 4) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export async function loadAllAssets(renderer, onProgress) {
  const gltfLoader = new GLTFLoader();
  const texLoader = new THREE.TextureLoader();
  const rgbeLoader = new RGBELoader();

  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  const totalTasks = Object.keys(MODEL_FILES).length + TEXTURE_SETS.length * 3 + 1;
  let completed = 0;
  const tick = (label) => {
    completed++;
    if (onProgress) onProgress(Math.min(1, completed / totalTasks), label);
  };

  // 1. Load PBR texture sets
  const textures = {};
  const texPromises = [];
  for (const name of TEXTURE_SETS) {
    textures[name] = {};
    const rep = name === "grass" ? 18 : name === "mud" ? 5 : 2;
    for (const [suffix, key, isColor] of [
      ["diff", "map", true],
      ["nor", "normalMap", false],
      ["rough", "roughnessMap", false],
    ]) {
      const url = `${BASE}textures/${name}_${suffix}.jpg`;
      texPromises.push(
        texLoader
          .loadAsync(url)
          .then((t) => {
            textures[name][key] = configureTex(t, rep, rep, isColor, maxAniso);
            tick(`材質 ${name}`);
          })
          .catch(() => tick(`材質 ${name}`))
      );
    }
  }

  // 2. Load HDRI environment map
  let envMap = null;
  const hdriPromise = rgbeLoader
    .loadAsync(`${BASE}env/aarfontein_sunrise_1k.hdr`)
    .then((hdr) => {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      envMap = pmrem.fromEquirectangular(hdr).texture;
      hdr.dispose();
      pmrem.dispose();
      tick("環境光 HDRI");
    })
    .catch(() => tick("環境光 HDRI"));

  // 3. Load all GLB models
  const models = {};
  const modelPromises = Object.entries(MODEL_FILES).map(([key, rel]) =>
    gltfLoader
      .loadAsync(`${BASE}${rel}`)
      .then((gltf) => {
        models[key] = gltf;
        tick(`模型 ${key}`);
      })
      .catch((err) => {
        console.warn("Failed to load model:", key, err);
        tick(`模型 ${key}`);
      })
  );

  await Promise.all([...texPromises, hdriPromise, ...modelPromises]);

  return { models, textures, envMap };
}

/**
 * Bind Poly Haven CC0 PBR texture maps onto semantic material names exported in custom GLBs,
 * and enable crisp shadows on all meshes.
 */
export function applyPBRAndShadows(root, textures, options = {}) {
  const { tintColor = null, receiveShadow = true, castShadow = true } = options;

  const mapByName = {
    pbr_thatch: { set: "thatch", color: 0xcab68a, rough: 0.96, normalScale: 1.0, doubleSide: true },
    pbr_brick: { set: "brick", color: 0xd8a898, rough: 0.88, normalScale: 0.9 },
    pbr_clay_tiles: { set: "clay_tiles", color: 0xd99b88, rough: 0.82, normalScale: 0.95 },
    pbr_bamboo: { set: "bamboo", color: 0xe6d39c, rough: 0.78, normalScale: 0.7 },
    pbr_mud: { set: "mud", color: 0xc9af8b, rough: 0.95, normalScale: 0.7 },
    pbr_corrugated: { set: "corrugated", color: 0xaab4be, rough: 0.55, metal: 0.55, normalScale: 0.8 },
  };

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = castShadow;
    obj.receiveShadow = receiveShadow;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const nextMats = mats.map((m) => {
      if (!m) return m;
      const cloned = m.clone();
      const spec = mapByName[cloned.name];
      if (spec && textures[spec.set]) {
        const ts = textures[spec.set];
        if (ts.map) cloned.map = ts.map;
        if (ts.normalMap) {
          cloned.normalMap = ts.normalMap;
          cloned.normalScale = new THREE.Vector2(spec.normalScale, spec.normalScale);
        }
        if (ts.roughnessMap) cloned.roughnessMap = ts.roughnessMap;
        cloned.color.setHex(spec.color);
        cloned.roughness = spec.rough;
        if (spec.metal !== undefined) cloned.metalness = spec.metal;
        if (spec.doubleSide) cloned.side = THREE.DoubleSide;
      } else if (tintColor !== null && cloned.color) {
        cloned.color.multiply(new THREE.Color(tintColor));
      }
      cloned.needsUpdate = true;
      return cloned;
    });
    obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
  });
  return root;
}
