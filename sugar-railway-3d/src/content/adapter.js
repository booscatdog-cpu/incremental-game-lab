import contentRaw from "./content.json";
import { DEFAULT_GAME_DATA, mergeContent } from "../engine/index.js";

// Map content.json generator IDs -> engine/data.js building IDs
const GEN_ID_MAP = {
  gen_cane_farmers: "cane_farmer",
  gen_stone_mill: "stone_mill",
  gen_kongming_pans: "kongming_pots",
  gen_sugar_cones: "sugar_funnel",
  gen_iron_mill: "iron_mill",
  gen_steam_engine: "steam_engine",
  gen_light_trolley: "light_rail",
  gen_modern_factory: "modern_factory",
  gen_wufenche_loco: "five_point_train",
  gen_alcohol_plant: "alcohol_plant",
};

// Map content.json upgrade IDs -> engine/data.js upgrade IDs where names match
const UPG_ID_MAP = {
  upg_three_oxen_shift: "upg_three_oxen_shift",
  upg_fourth_pan_lime: "upg_fourth_pot_lime",
  upg_wet_clay_bleaching: "upg_wet_clay_bleach",
  upg_molasses_liquor_pigs: "upg_molasses_wine_pig",
  upg_sugar_subsidy_1902: "upg_sugar_incentive_act",
  upg_bagasse_boiler: "upg_bagasse_boiler",
  upg_yenshui_passenger_line: "upg_yenshui_passenger_line",
};

function formatSources(sources) {
  if (!sources) return "";
  if (typeof sources === "string") return sources;
  if (!Array.isArray(sources)) return String(sources.label || sources.title || sources.ref || "");
  return sources
    .map((s) => {
      if (typeof s === "string") return s;
      if (s && typeof s === "object") {
        const parts = [s.title || s.name || s.label || s.ref, s.author, s.year].filter(Boolean);
        return parts.join(" · ") || s.url || "";
      }
      return "";
    })
    .filter(Boolean)
    .join("；");
}

export { formatSources };

export function buildMergedGameData() {
  const buildingsPatch = {};
  for (const card of contentRaw.cards.generators || []) {
    const engineId = GEN_ID_MAP[card.id];
    if (!engineId) continue;
    buildingsPatch[engineId] = {
      name: card.name,
      effectDesc: card.oneLineEffect,
      strategyTip: card.strategicPurpose,
      buyTiming: card.recommendedTiming,
      historyFact: card.historicalTrivia,
      source: formatSources(card.sources),
    };
  }

  const upgradesPatch = {};
  for (const card of contentRaw.cards.upgrades || []) {
    const engineId = UPG_ID_MAP[card.id] || card.id;
    upgradesPatch[engineId] = {
      name: card.name,
      effectDesc: card.oneLineEffect,
      strategyTip: card.strategicPurpose,
      buyTiming: card.recommendedTiming,
      historyFact: card.historicalTrivia,
      source: formatSources(card.sources),
    };
  }

  const merged = mergeContent(DEFAULT_GAME_DATA, {
    buildings: buildingsPatch,
    upgrades: upgradesPatch,
  });

  return merged;
}

export const GAME_CONTENT = contentRaw;

export const ASSET_CREDITS = [
  {
    name: "水牛、熱帶椰樹、橡樹、農夫、蒸汽機關車、甘蔗貨車、槽車、工廠煙囪、木車輪、木路標",
    author: "Quaternius & Kenney（經 mintdotgg/free-low-poly-models 彙整）",
    license: "CC0 1.0 Public Domain",
    url: "https://github.com/mintdotgg/free-low-poly-models",
  },
  {
    name: "PBR 材質貼圖（紅磚、茅草、紅瓦、竹編、草地、泥土、浪板）與日出 HDRI 環境光",
    author: "Poly Haven",
    license: "CC0 1.0 Public Domain",
    url: "https://polyhaven.com/",
  },
  {
    name: "臺灣糖業歷史建築專屬 3D 模型（石車糖廍、孔明鼎熬糖寮、糖間漏缽棚、蔗園牛車、紅磚改良糖廍、橋仔頭新式糖廠、糖鐵五分車站、酒精工場）",
    author: "每週增量遊戲工作室 3D 美術部（專案內建 GLB）",
    license: "專案原創",
    url: "",
  },
  {
    name: "字體：思源宋體（Noto Serif TC）與思源黑體（Noto Sans TC）",
    author: "Google Fonts / Adobe",
    license: "SIL Open Font License 1.1",
    url: "https://fonts.google.com/",
  },
];
