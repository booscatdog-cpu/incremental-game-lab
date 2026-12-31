/**
 * 《蔗煙五分車：臺灣糖業紀事》遊戲核心資料（資料驅動）
 * 說明文字欄位（text）先放簡短佔位與 GDD 史實摘要，留待文案部門透過 mergeContent() 覆寫補全。
 */

export const DEFAULT_GAME_DATA = {
  meta: {
    id: "tw-sugar-railway",
    title: "蔗煙五分車：臺灣糖業紀事",
    version: "0.1.0",
    saveVersion: 1,
  },

  constants: {
    // 離線收益上限：24 小時（86,400 秒），100% 無懲罰
    offlineCapSeconds: 24 * 3600,
    // 自動存檔間隔（秒）
    autoSaveIntervalSeconds: 5,
    // 隨機事件間隔範圍（秒）
    eventMinIntervalSeconds: 180,
    eventMaxIntervalSeconds: 360,
    // 每項成就永久產出加成（+3%）
    achievementBonusPerItem: 0.03,
    // 第 1 層轉生門檻（累計銀元）
    prestige1Threshold: 50000,
    // 第 2 層轉生門檻（累計銀元）
    prestige2Threshold: 5000000,
    // 每點糖業股權（未花費或累計）提供的被動全廠加成
    equityPassiveBonus: 0.01,
    // 每點近代工藝點數提供的被動全廠加成
    craftPointPassiveBonus: 0.06,
    // 手動壓榨甘蔗基礎產量
    manualPressBaseCane: 2,
    manualPressBaseSilver: 1.2,
  },

  eras: [
    {
      id: 1,
      key: "tangbu",
      themeKey: "brown_sugar_dusk",
      years: "1880–1904",
      text: {
        name: "第一時代：清末舊式糖廍",
        shortName: "舊式糖廍",
        subtitle: "茅草棚、牛拉石車與五口孔明鼎",
        intro: "1880 年府城牛掛廍起步，從甘蔗壓榨到糖漏煉白糖。",
      },
    },
    {
      id: 2,
      key: "improved_mill",
      themeKey: "red_brick_steam",
      years: "1905–1907",
      text: {
        name: "第二時代：紅磚改良糖廍",
        shortName: "改良糖廍",
        subtitle: "歐式鐵磨、蒸汽動力與輕便臺車道",
        intro: "改組為改良糖廍，榨出率躍升至 68%，導入機械動力與產能分配。",
      },
    },
    {
      id: 3,
      key: "modern_factory",
      themeKey: "steel_blue_railway",
      years: "1908–1939",
      text: {
        name: "第三時代：新式糖廠與五分車",
        shortName: "新式糖廠",
        subtitle: "橋仔頭式連續製糖、五分車與酒精工場",
        intro: "會社化建起放射狀五分車鐵道網絡與酒精工場，邁向 1939 年產量高峰。",
      },
    },
  ],

  /**
   * 資源定義與基礎糖郊售價（銀元／單位）
   * sugarTonFactor：每單位產出換算為「歷史累計糖產量（公噸）」的遊戲尺度係數
   */
  resources: [
    { id: "cane", unit: "斤", sellPrice: 0.25, autoSell: false, era: 1, text: { name: "甘蔗", shortDesc: "蔗園採收之原料甘蔗" } },
    { id: "juice", unit: "斗", sellPrice: 0.8, autoSell: false, era: 1, text: { name: "蔗汁", shortDesc: "壓榨甘蔗所得生汁" } },
    { id: "rawSugar", unit: "斤", sellPrice: 1.35, autoSell: true, era: 1, sugarTonFactor: 0.00024, text: { name: "含蜜赤糖", shortDesc: "五口孔明鼎熬煮之赤糖（上斗至漏菜）" } },
    { id: "whiteSugar", unit: "斤", sellPrice: 3.1, autoSell: true, era: 1, sugarTonFactor: 0.00022, text: { name: "白糖（一至四號）", shortDesc: "糖間漏缽濕泥脫色精煉白糖" } },
    { id: "molasses", unit: "桶", sellPrice: 1.8, autoSell: true, era: 1, text: { name: "糖蜜／流蜜", shortDesc: "煉糖滴出之副產物，可供釀酒與製酒精" } },
    { id: "alcohol", unit: "升", sellPrice: 18.0, autoSell: true, era: 3, text: { name: "工業酒精", shortDesc: "橋仔頭酒精工場以糖蜜發酵蒸餾之高價酒精" } },
    { id: "silver", unit: "銀元", sellPrice: 1, autoSell: false, era: 1, isCurrency: true, text: { name: "銀元／會社資金", shortDesc: "經府城、北港與鹿港糖郊售糖結算之資金" } },
  ],

  /**
   * 10 種核心生產器（依 GDD 第四節，含錯開里程碑）
   * role:
   * - producer: 純產出資源
   * - processor: 消耗上游資源產出下游資源（具備瓶頸偵測）
   * - booster: 提供全廠或特定工序的加速倍率（並可附帶小量產出）
   */
  buildings: [
    {
      id: "cane_farmer",
      era: 1,
      role: "producer",
      baseCost: 15,
      costRate: 1.10,
      outputs: { cane: 4.5 },
      inputs: {},
      milestones: [
        { level: 10, mult: 2 },
        { level: 25, mult: 1.15 },
        { level: 50, mult: 1.15 },
        { level: 100, mult: 1.4 },
      ],
      unlockCondition: { always: true },
      text: {
        name: "蔗農與牛車",
        shortDesc: "自動採收並運送甘蔗至糖廍",
        effectDesc: "每秒穩定供應甘蔗，解決石車與鐵磨斷料問題。",
        strategyTip: "開局優先維持甘蔗供給略高於石車需求。",
        buyTiming: "隨時在甘蔗出現瓶頸警示時補買。",
        historyFact: "清代漢人種蔗並以牛車運蔗，「一犇」為三隻牛輪班拉車。",
        source: "臺灣糖業史〔3〕、江怡樺 2015〔11〕",
      },
    },
    {
      id: "stone_mill",
      era: 1,
      role: "processor",
      baseCost: 60,
      costRate: 1.13,
      inputs: { cane: 1.0 },
      // 基礎榨出率 50%：每消耗 2 單位甘蔗得 1 單位蔗汁
      outputs: { juice: 1.7 },
      extractionRate: 0.5,
      milestones: [
        { level: 10, mult: 2 },
        { level: 25, mult: 1.15 },
        { level: 50, mult: 1.15 },
        { level: 100, mult: 1.4 },
      ],
      unlockCondition: { silverLifetime: 20 },
      text: {
        name: "花崗岩石車",
        shortDesc: "甘蔗 → 蔗汁（基礎榨出率 50%）",
        effectDesc: "將甘蔗壓榨為蔗汁送往孔明鼎熬煮。",
        strategyTip: "若甘蔗庫存堆積，就該加蓋石車提高壓榨量。",
        buyTiming: "蔗農達 Lv.2 以上即可開始配置。",
        historyFact: "茅草棚內二至四個花崗岩石臼由水牛拉動，蔗汁沿竹管流入熬糖室。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "kongming_pots",
      era: 1,
      role: "processor",
      baseCost: 280,
      costRate: 1.14,
      inputs: { juice: 1.5 },
      outputs: { rawSugar: 2.4 },
      milestones: [
        { level: 10, mult: 2 },
        { level: 20, mult: 1.15 },
        { level: 40, mult: 1.15 },
        { level: 80, mult: 1.4 },
      ],
      unlockCondition: { building: { id: "stone_mill", level: 1 } },
      text: {
        name: "五口孔明鼎",
        shortDesc: "蔗汁 → 含蜜赤糖",
        effectDesc: "逐鍋熬煮蔗汁產出赤糖，赤糖可直接售予糖郊換銀元。",
        strategyTip: "第一時代最主要的穩定現金流來源，建議與石車同步推進。",
        buyTiming: "石車開工後儘早買下第一座，開啟自動銀元收入。",
        historyFact: "熬糖室設五口大鍋俗稱「孔明鼎」，爐火由強到弱逐鍋移轉熬煮。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "sugar_funnel",
      era: 1,
      role: "processor",
      baseCost: 2000,
      costRate: 1.15,
      inputs: { rawSugar: 1.2 },
      // 煉出高價白糖與 30% 流蜜
      outputs: { whiteSugar: 1.12, molasses: 0.48 },
      usesAllocation: "rawSugarToFunnel",
      milestones: [
        { level: 10, mult: 2 },
        { level: 25, mult: 1.15 },
        { level: 50, mult: 1.15 },
      ],
      unlockCondition: { silverLifetime: 600 },
      text: {
        name: "糖間漏缽",
        shortDesc: "赤糖 → 一至四號白糖＋流蜜",
        effectDesc: "以濕泥脫色精煉出高價白糖，大幅提升單位甘蔗的銀元毛利。",
        strategyTip: "搭配「濕泥矽素脫色法」升級，是衝刺第一次轉生的關鍵。",
        buyTiming: "孔明鼎達 Lv.6 以上、赤糖穩定盈餘時建置。",
        historyFact: "底孔塞稻草之陶缸，缽口塗含矽素濕泥洗去糖蜜，得一至四號白糖與 30% 流蜜。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "iron_mill",
      era: 2,
      role: "processor",
      baseCost: 12000,
      costRate: 1.15,
      inputs: { cane: 3.4 },
      // 歐式鐵磨榨出率躍升至 68%：12 甘蔗 → 8.16 蔗汁
      outputs: { juice: 0.68 },
      extractionRate: 0.68,
      milestones: [
        { level: 15, mult: 1.2 },
        { level: 30, mult: 1.5 },
        { level: 60, mult: 1.4 },
      ],
      unlockCondition: { minEra: 2 },
      text: {
        name: "歐式鐵磨壓榨機",
        shortDesc: "甘蔗 → 高量蔗汁（榨出率 68%）",
        effectDesc: "單座壓榨量遠勝花崗岩石車，且同樣甘蔗能榨出更多蔗汁。",
        strategyTip: "進入第二時代後優先投資，再補孔明鼎與漏缽消化龐大蔗汁。",
        buyTiming: "改組為改良糖廍並累積 1.2 萬資金後立即建置。",
        historyFact: "100 磅甘蔗石車壓二次僅得 50 磅汁，洋式鐵磨可得 68 磅。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "steam_engine",
      era: 2,
      role: "booster",
      baseCost: 45000,
      costRate: 1.145,
      inputs: {},
      outputs: {},
      // 每級提升全廠壓榨與熬煮速度 +18%（疊加乘法或線性係數，詳見 economy.js）
      boostPerLevel: 0.0025,
      boostTargets: ["stone_mill", "iron_mill", "kongming_pots", "sugar_funnel"],
      milestones: [
        { level: 10, mult: 1.15 },
        { level: 25, mult: 1.15 },
        { level: 50, mult: 1.2 },
      ],
      unlockCondition: { minEra: 2, silverLifetime: 20000 },
      text: {
        name: "石油／蒸汽發動機組",
        shortDesc: "取代牛力，全廠壓榨與熬糖加速",
        effectDesc: "每級提升壓榨與熬糖速度 +18%，突破牛力上限。",
        strategyTip: "當鐵磨與孔明鼎已有一定規模時，發動機組的邊際效益極高。",
        buyTiming: "鐵磨 Lv.5 以上後開始投資。",
        historyFact: "約 1905 年起改良糖廍改用石油或蒸汽動力，日壓量達 20～120 噸。",
        source: "臺灣糖業史〔3〕、江怡樺 2015〔11〕",
      },
    },
    {
      id: "light_rail",
      era: 2,
      role: "producer",
      baseCost: 150000,
      costRate: 1.15,
      inputs: {},
      outputs: { cane: 1.8 },
      milestones: [
        { level: 10, mult: 1.2 },
        { level: 25, mult: 1.15 },
        { level: 50, mult: 1.15 },
      ],
      unlockCondition: { minEra: 2, silverLifetime: 80000 },
      text: {
        name: "762mm 輕便臺車道",
        shortDesc: "擴大甘蔗供應半徑，解鎖鐵道前置",
        effectDesc: "大幅供應遠郊甘蔗，支撐改良糖廍滿載運轉並為五分車鋪路。",
        strategyTip: "衝刺第二次轉生（500 萬資金）前必備的上游運力核心。",
        buyTiming: "發動機組啟動後、甘蔗開始跟不上鐵磨時購買。",
        historyFact: "1906 年橋頭糖廠鋪設 762 毫米軌道，初期以水牛或人力推臺車。",
        source: "五分車鐵道史〔5〕",
      },
    },
    {
      id: "modern_factory",
      era: 3,
      role: "processor",
      baseCost: 1200000,
      costRate: 1.14,
      inputs: { cane: 16 },
      // 五步驟連續製糖：直接吃大量甘蔗產出海量白糖與糖蜜
      outputs: { whiteSugar: 72, molasses: 30 },
      milestones: [
        { level: 10, mult: 2 },
        { level: 25, mult: 1.15 },
        { level: 50, mult: 1.15 },
      ],
      unlockCondition: { minEra: 3 },
      text: {
        name: "橋仔頭式新式工場",
        shortDesc: "五步驟連續製糖（壓榨→清淨→蒸發→結晶→分蜜）",
        effectDesc: "跳過舊式逐鍋熬煮，直接將大量甘蔗轉化為高純度白糖與分蜜糖蜜。",
        strategyTip: "第三時代核心印鈔機，需搭配五分車確保甘蔗供應充足。",
        buyTiming: "會社化進入第三時代後首要目標。",
        historyFact: "1902 年臺灣首座新式糖廠於橋仔頭啟用，第一工場日壓甘蔗 1,000 公噸。",
        source: "橋頭糖廠史料〔4〕、江怡樺 2015〔11〕",
      },
    },
    {
      id: "five_point_train",
      era: 3,
      role: "producer",
      baseCost: 6500000,
      costRate: 1.14,
      inputs: {},
      outputs: { cane: 150 },
      // 同時提供全廠產能協同加成（每級 +8%）
      boostPerLevel: 0.01,
      boostTargets: ["modern_factory", "alcohol_plant"],
      milestones: [
        { level: 10, mult: 2 },
        { level: 25, mult: 1.15 },
        { level: 50, mult: 1.15 },
      ],
      unlockCondition: { minEra: 3, building: { id: "modern_factory", level: 1 } },
      text: {
        name: "五分車蒸汽機車",
        shortDesc: "連結放射狀專用線遠郊蔗園，海量供應甘蔗",
        effectDesc: "每秒運進海量甘蔗，並提升新式工場與酒精工場調度效率。",
        strategyTip: "與新式工場成對擴建，讓放射狀鐵道滿載奔馳。",
        buyTiming: "新式工場出現原料不足時優先加購。",
        historyFact: "1907 年 11 月啟用蒸汽機車，762 公釐軌距呈放射狀串聯全臺蔗區。",
        source: "五分車鐵道史〔5〕",
      },
    },
    {
      id: "alcohol_plant",
      era: 3,
      role: "processor",
      baseCost: 35000000,
      costRate: 1.15,
      inputs: { molasses: 18 },
      outputs: { alcohol: 60 },
      usesAllocation: "molassesToAlcohol",
      milestones: [
        { level: 10, mult: 2 },
        { level: 25, mult: 1.15 },
        { level: 50, mult: 1.15 },
      ],
      unlockCondition: { minEra: 3, building: { id: "five_point_train", level: 1 } },
      text: {
        name: "橋仔頭酒精工場",
        shortDesc: "消耗分蜜糖蜜，產出高價值工業酒精",
        effectDesc: "把新式工場大量排出的糖蜜轉化為高價工業酒精，開啟後期指數爆發。",
        strategyTip: "將產能分配中的「糖蜜進酒精工場」調高以最大化收益。",
        buyTiming: "新式工場糖蜜產量穩定大於 120/秒時啟動。",
        historyFact: "1908 年橋仔頭酒精工場開工，為臺灣首座以糖蜜製造工業酒精的工廠。",
        source: "橋頭糖廠史料〔4〕",
      },
    },
  ],

  /**
   * 銀元購買升級（涵蓋 GDD 第五節全部 7 項與各時代關鍵橋接升級）
   */
  upgrades: [
    {
      id: "upg_manual_ox_whip",
      era: 1,
      cost: 40,
      prereq: { always: true },
      effect: { type: "manual_mult", mult: 2.5 },
      text: {
        name: "熟手趕牛壓榨",
        shortDesc: "手動壓榨甘蔗產量 ×2.5",
        effectDesc: "每次點擊壓榨甘蔗的甘蔗與銀元收益提升為 2.5 倍。",
        strategyTip: "開局前 2 分鐘最划算的加速投資，能快速湊出第一座石車。",
        buyTiming: "剛攢到 40 銀元時立刻買下。",
        historyFact: "舊式糖廍開工前會祭拜土地公，熟練牛夫懂得掌握水牛步頻避免石臼卡死。",
        source: "臺灣糖業民俗紀錄",
      },
    },
    {
      id: "upg_three_oxen_shift",
      era: 1,
      cost: 220,
      prereq: { building: { id: "stone_mill", level: 1 } },
      effect: { type: "building_mult", target: "stone_mill", mult: 1.3 },
      text: {
        name: "一犇三牛輪班制",
        shortDesc: "花崗岩石車壓榨速度 ×1.5",
        effectDesc: "石車壓榨甘蔗產出蔗汁的速度永久提升 50%。",
        strategyTip: "解決開局上游蔗汁瓶頸，讓剛蓋好的孔明鼎有足夠蔗汁可熬。",
        buyTiming: "建議花崗岩石車達 Lv.3～5 時購買。",
        historyFact: "臺灣糖廍以三頭牛為「一犇」，日夜輪流拉石車以免牛隻過勞。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "upg_fourth_pot_lime",
      era: 1,
      cost: 850,
      prereq: { building: { id: "kongming_pots", level: 1 } },
      effect: { type: "building_mult", target: "kongming_pots", mult: 1.35 },
      text: {
        name: "第四鍋加石灰乳",
        shortDesc: "五口孔明鼎赤糖產出 ×1.35",
        effectDesc: "孔明鼎產率從 1.0× 提升至 1.35×，不需多蓋石車即可拉高赤糖毛利。",
        strategyTip: "加速跨過 2,000 銀元門檻以解鎖「糖間漏缽」。",
        buyTiming: "建議五口孔明鼎達 Lv.5 以上時購買。",
        historyFact: "熬糖師傅在第四口鼎加入適量石灰乳，促使雜質浮起凝結，提升赤糖成色。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "upg_cane_bundle_cart",
      era: 1,
      cost: 1400,
      prereq: { building: { id: "cane_farmer", level: 8 } },
      effect: { type: "building_mult", target: "cane_farmer", mult: 1.4 },
      text: {
        name: "大輪牛車運蔗法",
        shortDesc: "蔗農與牛車產出 ×1.8",
        effectDesc: "甘蔗自動採收與運送量提升為 1.8 倍。",
        strategyTip: "在開通漏缽前先穩固甘蔗原料供應，避免石車空轉。",
        buyTiming: "蔗農 Lv.8～10 時購買。",
        historyFact: "府城蔗園農民以特製大木輪牛車在泥濘蔗田間成隊運蔗入廍。",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "upg_wet_clay_bleach",
      era: 1,
      cost: 6500,
      prereq: { building: { id: "sugar_funnel", level: 1 } },
      effect: { type: "price_mult", resource: "whiteSugar", mult: 1.35 },
      text: {
        name: "濕泥矽素脫色法",
        shortDesc: "白糖售價 ×1.6（一號白糖比例 5%→12%）",
        effectDesc: "精選含矽素細泥覆蓋漏缽口，顯著拉高一號上等白糖比例與售價。",
        strategyTip: "第一時代毛利躍升關鍵，買下後距離首次轉生大幅縮短。",
        buyTiming: "糖間漏缽 Lv.2 以上即可優先存錢購買。",
        historyFact: "糖間於漏缽口敷上含矽素濕粘土，讓水份緩慢滲下洗去糖蜜完成自然脫色。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "upg_molasses_wine_pig",
      era: 1,
      cost: 18000,
      prereq: { building: { id: "sugar_funnel", level: 5 } },
      effect: { type: "global_mult", mult: 1.06 },
      text: {
        name: "流蜜釀酒與酒糟養豬",
        shortDesc: "30% 流蜜轉額外全廠收益 +25%",
        effectDesc: "將漏缽滴出的流蜜釀成糖酒並以酒糟養豬，全廠收益永久 +25%。",
        strategyTip: "消除副產物浪費，作為衝刺 5 萬銀元首次轉生的最後助推器。",
        buyTiming: "漏缽 Lv.5 以上、準備衝刺改組前購買。",
        historyFact: "傳統糖間滴出的 30% 流蜜不浪費，多轉賣釀酒，剩餘酒糟則用於養豬。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "upg_sugar_guild_contract",
      era: 1,
      cost: 32000,
      prereq: { building: { id: "sugar_funnel", level: 1 } },
      effect: { type: "global_mult", mult: 1.08 },
      text: {
        name: "府城三郊包銷契約",
        shortDesc: "全廠糖業售出收益 ×1.3",
        effectDesc: "與李勝興、金永興等糖郊簽訂穩定收購契，全廠銀元收益提升 30%。",
        strategyTip: "若打算多累積一些糖業股權再轉生，買下此項效益極佳。",
        buyTiming: "接近首次轉生或第二輪快速推進時購買。",
        historyFact: "清代臺灣外銷糖多由府城、北港與鹿港糖郊商號統一收購運銷大陸與日本。",
        source: "臺灣糖業史〔3〕",
      },
    },
    // 第二時代升級
    {
      id: "upg_iron_roller_groove",
      era: 2,
      cost: 28000,
      prereq: { minEra: 2, building: { id: "iron_mill", level: 2 } },
      effect: { type: "building_mult", target: "iron_mill", mult: 1.25 },
      text: {
        name: "三滾輪刻槽壓榨",
        shortDesc: "歐式鐵磨壓榨機產出 ×1.6",
        effectDesc: "鐵磨滾輪刻槽增加咬合力，單座壓榨產能大幅提高。",
        strategyTip: "讓第二時代的蔗汁供應瞬間甩開石車世代。",
        buyTiming: "歐式鐵磨 Lv.2 以上時購買。",
        historyFact: "改良糖廍引進西洋三滾輪鐵磨，壓榨效率與耐用度遠超花崗岩石車。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "upg_sugar_incentive_act",
      era: 2,
      cost: 80000,
      prereq: { minEra: 2, building: { id: "steam_engine", level: 1 } },
      effect: { type: "cost_discount", targets: ["iron_mill", "steam_engine"], mult: 0.85 },
      text: {
        name: "糖業獎勵規則補助",
        shortDesc: "鐵磨與發動機成本 -15%",
        effectDesc: "向總督府申請設備補助，歐式鐵磨與蒸汽發動機組建造成本永久打 85 折。",
        strategyTip: "壓低批次購買門檻，幫助更快衝上 Lv.15／Lv.25 里程碑倍率。",
        buyTiming: "在大量批次購買鐵磨與發動機組前務必先買。",
        historyFact: "1901 年新渡戶稻造提出糖業改良意見書，1902 年 6 月 14 日頒布〈糖業獎勵規則〉。",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "upg_vacuum_pan_trial",
      era: 2,
      cost: 260000,
      prereq: { minEra: 2, building: { id: "light_rail", level: 1 } },
      effect: { type: "global_mult", mult: 1.15 },
      text: {
        name: "改良結晶鍋試運轉",
        shortDesc: "全廠糖業產值 ×1.55",
        effectDesc: "引進改良蒸發技術，大幅減少熬糖焦化損耗，全廠收益提升 55%。",
        strategyTip: "第二時代中段跳板，加速邁向 500 萬資金的會社化轉生。",
        buyTiming: "輕便臺車道開通後儘早購入。",
        historyFact: "改良糖廍介於舊式糖廍與新式糖廠之間，是日治初期產量擴張的重要過渡。",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "upg_light_rail_network",
      era: 2,
      cost: 900000,
      prereq: { minEra: 2, building: { id: "light_rail", level: 5 } },
      effect: { type: "building_mult", target: "light_rail", mult: 1.15 },
      text: {
        name: "複線臺車會車道",
        shortDesc: "762mm 輕便臺車道運量 ×2.0",
        effectDesc: "在主幹道增設會車線，甘蔗日運量直接翻倍。",
        strategyTip: "確保鐵磨與發動機組全速運轉不斷料，全力衝刺第二次轉生。",
        buyTiming: "臺車道 Lv.5 以上時購買。",
        historyFact: "早期輕便軌道透過增設避車線讓滿載甘蔗與空車交會，大幅縮短等待時間。",
        source: "五分車鐵道史〔5〕",
      },
    },
    // 第三時代升級
    {
      id: "upg_bagasse_boiler",
      era: 3,
      cost: 4800000,
      prereq: { minEra: 3, building: { id: "modern_factory", level: 2 } },
      effect: { type: "global_mult", mult: 1.4 },
      text: {
        name: "蔗渣鍋爐燃料循環",
        shortDesc: "免除燃料瓶頸、全廠產能 ×1.4",
        effectDesc: "壓榨後的蔗渣直接送回鍋爐燃燒發電供汽，全廠產能永久提升 40%。",
        strategyTip: "第三時代必買的自動化基礎，徹底消除舊時代燃料微管理。",
        buyTiming: "橋仔頭式新式工場 Lv.2 以上即可買下。",
        historyFact: "新式糖廠利用壓榨完的甘蔗纖維（蔗渣）當鍋爐燃料，形成高效率循環。",
        source: "《台糖通訊》2014〔12〕",
      },
    },
    {
      id: "upg_five_point_dispatch",
      era: 3,
      cost: 22000000,
      prereq: { minEra: 3, building: { id: "five_point_train", level: 3 } },
      effect: { type: "building_mult", target: "five_point_train", mult: 1.8 },
      text: {
        name: "放射狀專用線調度表",
        shortDesc: "五分車蒸汽機車運力 ×1.8",
        effectDesc: "依採收區排定蒸汽機車班表，甘蔗運量大幅躍升。",
        strategyTip: "支撐多座新式工場同時運作，拉高糖蜜產量為酒精工場做準備。",
        buyTiming: "五分車 Lv.3 以上時購買。",
        historyFact: "糖廠以工場為圓心向四周蔗區鋪設專用線，形成臺灣獨特的放射狀糖鐵地景。",
        source: "五分車鐵道史〔5〕",
      },
    },
    {
      id: "upg_alcohol_rectification",
      era: 3,
      cost: 120000000,
      prereq: { minEra: 3, building: { id: "alcohol_plant", level: 2 } },
      effect: { type: "price_mult", resource: "alcohol", mult: 1.85 },
      text: {
        name: "高純度工業酒精蒸餾塔",
        shortDesc: "工業酒精售價 ×1.85",
        effectDesc: "升級連續蒸餾設備，使糖蜜酒精成為第三時代最高利潤支柱。",
        strategyTip: "配合高比例糖蜜投入酒精工場，收益將迎來爆發期。",
        buyTiming: "酒精工場 Lv.2 以上時購買。",
        historyFact: "1908 年橋仔頭酒精工場啟用後，糖蜜副產物成為製糖會社極具價值的第二財源。",
        source: "橋頭糖廠史料〔4〕",
      },
    },
    {
      id: "upg_yenshui_passenger_line",
      era: 3,
      cost: 500000000,
      prereq: { minEra: 3, building: { id: "alcohol_plant", level: 5 } },
      effect: { type: "global_mult", mult: 1.75 },
      text: {
        name: "鹽水港營業線客運",
        shortDesc: "全體收益 ×1.75 並開啟全島糖鐵史詩里程碑",
        effectDesc: "兼辦地方客貨運營業線，全島糖鐵網絡全面串聯，收益 ×1.75。",
        strategyTip: "第三時代主線核心升級，買下後全力衝刺 1939 年最高產量紀錄。",
        buyTiming: "酒精工場 Lv.5 以上、資金達 5 億時購買。",
        historyFact: "1909 年 5 月 20 日新營至岸內開辦長期客運；戰後糖鐵總長曾達 2,964.6 公里，日運旅客約 6 萬人。",
        source: "五分車鐵道史〔5〕",
      },
    },
  ],

  /**
   * 轉生商店升級（分別消耗第 1 層「糖業股權」與第 2 層「近代工藝點數」）
   */
  prestigeUpgrades: [
    {
      id: "p1_auto_harvest",
      layer: 1,
      currency: "equity",
      cost: 4,
      effect: { type: "auto_start_buildings", buildings: { cane_farmer: 5, stone_mill: 2, kongming_pots: 1 } },
      text: {
        name: "老字號糖廍班底",
        shortDesc: "每次轉生開局自動擁有 5 蔗農、2 石車、1 孔明鼎",
        effectDesc: "轉生後免去漫長開局點擊，30 秒內立即進入高速運轉。",
        strategyTip: "第一次改組後最推薦先買的自動化升級。",
        buyTiming: "獲得首批糖業股權後優先購入。",
        historyFact: "改組後的改良糖廍多延攬原本熟稔地方蔗農網絡的舊廍師傅擔任班底。",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "p1_allocation_unlock",
      layer: 1,
      currency: "equity",
      cost: 5,
      effect: { type: "global_mult", mult: 1.5 },
      text: {
        name: "商號產能調度帳冊",
        shortDesc: "全廠產率永久 ×1.5，強化產能分配效率",
        effectDesc: "以近代複式記帳管理糖廍進出料，全廠產出永久提升 50%。",
        strategyTip: "大幅縮短第二時代存到 500 萬資金會社化的時間。",
        buyTiming: "第一或第二次改組時購入。",
        historyFact: "日治初期改良糖廍開始建立標準秤重與出糖率帳冊，取代傳統經驗估計。",
        source: "江怡樺 2015〔11〕",
      },
    },
    {
      id: "p1_auto_buyer_era1",
      layer: 1,
      currency: "equity",
      cost: 12,
      effect: { type: "auto_buy_era", era: 1 },
      text: {
        name: "舊式糖廍自動管事",
        shortDesc: "自動為第一時代建築逢低補貨（每秒最多買 1 座）",
        effectDesc: "將舊時代微管理自動化，讓玩家專心經營鐵磨與蒸汽機組。",
        strategyTip: "遵循「新系統出現時把舊系統自動化」原則，大幅減輕操作量。",
        buyTiming: "第二次改組或股權充裕時購入。",
        historyFact: "大型糖業商號常派駐管事專責舊廍原料與設備維護。",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "p2_radial_railway",
      layer: 2,
      currency: "craftPoints",
      cost: 3,
      effect: { type: "global_mult", mult: 2.0 },
      text: {
        name: "放射狀五分車路網規劃",
        shortDesc: "全廠產出永久 ×2.0，並啟動第三時代鐵道紅利",
        effectDesc: "統籌全區原料採取區域與五分車幹線，全廠產能直接翻倍。",
        strategyTip: "會社化後第一筆近代工藝點數的首選投資。",
        buyTiming: "首次會社化後立刻購入。",
        historyFact: "「原料採取區域制度」搭配放射狀糖鐵，奠定新式糖廠穩定原料來源。",
        source: "五分車鐵道史〔5〕",
      },
    },
    {
      id: "p2_auto_buyer_era2",
      layer: 2,
      currency: "craftPoints",
      cost: 5,
      effect: { type: "auto_buy_era", era: 2 },
      text: {
        name: "改良工場機械技師團",
        shortDesc: "自動為第二時代建築補貨，專注經營新式糖廠與酒精工場",
        effectDesc: "自動採購鐵磨、發動機組與輕便臺車道，免除重複點擊。",
        strategyTip: "進入第三時代後解放雙手，專注衝刺全島糖鐵與 1939 里程碑。",
        buyTiming: "工藝點數達 5 點以上時購入。",
        historyFact: "新式製糖會社常設機械技師班巡迴維護各分廠動力與軌道。",
        source: "橋頭糖廠史料〔4〕",
      },
    },
  ],

  /**
   * 歷史隨機事件（涵蓋 GDD 第八節全部 5 大事件 + 策略決策選項）
   */
  events: [
    {
      id: "evt_1876_west_indies_boom",
      minEra: 1,
      year: "1876",
      durationSeconds: 75,
      options: [
        {
          label: "加班搶市外銷",
          desc: "糖價 ×1.6，持續 75 秒",
          effect: { priceMult: 1.6, prodMult: 1.0 },
        },
        {
          label: "穩健囤貨保質",
          desc: "糖價 ×1.25 且全廠產出 ×1.2，持續 75 秒",
          effect: { priceMult: 1.25, prodMult: 1.2 },
        },
      ],
      text: {
        title: "西印度與法國蔗糖歉收",
        body: "海外產區歉收導致國際糖價大漲，府城糖郊洋行紛紛加價搶購臺灣糖！",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "evt_1884_price_crash",
      minEra: 1,
      year: "1884",
      durationSeconds: 60,
      options: [
        {
          label: "轉精煉白糖避險",
          desc: "糖價暫降為 0.7×，但熬煮與煉糖速度 ×1.35（持續 60 秒）",
          effect: { priceMult: 0.7, prodMult: 1.35 },
        },
        {
          label: "低價清倉換現",
          desc: "立即獲得當前 45 秒銀元收益，之後 60 秒糖價 0.75×",
          effect: { instantSecondsOfIncome: 45, priceMult: 0.75, prodMult: 1.0 },
        },
      ],
      text: {
        title: "1884 年國際糖價驟跌",
        body: "全球甜菜糖傾銷，臺糖市價由每擔 2.8 元跌至 1.5 元，考驗糖廍周轉能力。",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "evt_1884_sino_french_blockade",
      minEra: 1,
      year: "1884",
      durationSeconds: 60,
      options: [
        {
          label: "改走內陸牛車轉運",
          desc: "售價維持 0.85×，全廠產能正常運轉（持續 60 秒）",
          effect: { priceMult: 0.85, prodMult: 1.05 },
        },
        {
          label: "趁封鎖整修石車與鼎灶",
          desc: "前 60 秒售價 0.65×，但全廠產出 ×1.5",
          effect: { priceMult: 0.65, prodMult: 1.5 },
        },
      ],
      text: {
        title: "中法戰爭封鎖港口",
        body: "法艦封鎖臺灣港口，外銷航運受阻，糖郊倉庫一度積壓大量赤糖。",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "evt_1909_nitto_scandal",
      minEra: 2,
      year: "1909",
      durationSeconds: 75,
      options: [
        {
          label: "趁機併購周邊原料區",
          desc: "全廠產出 ×1.45，持續 75 秒",
          effect: { priceMult: 1.0, prodMult: 1.45 },
        },
        {
          label: "穩固自有商譽直銷",
          desc: "售價 ×1.35，持續 75 秒",
          effect: { priceMult: 1.35, prodMult: 1.0 },
        },
      ],
      text: {
        title: "1909 年日糖事件震盪",
        body: "大日本製糖爆發賄賂醜聞，市場版圖重新洗牌，正是穩健經營者擴張良機。",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "evt_1911_typhoon_storm",
      minEra: 2,
      year: "1911–1912",
      durationSeconds: 60,
      options: [
        {
          label: "搶收倒伏甘蔗",
          desc: "產出暫降為 0.75×，但搶收急單售價 ×1.4（持續 60 秒）",
          effect: { priceMult: 1.4, prodMult: 0.75 },
        },
        {
          label: "加固廠房保設備",
          desc: "產出 0.85×，並獲得 30 秒防災補助資金",
          effect: { instantSecondsOfIncome: 30, priceMult: 1.0, prodMult: 0.85 },
        },
      ],
      text: {
        title: "1911～1912 連年暴風雨侵襲",
        body: "強烈颱風重創中南部蔗園與輕便軌道，必須立刻決策搶收或護廠！",
        source: "臺灣糖業史〔3〕",
      },
    },
    {
      id: "evt_1908_alcohol_order",
      minEra: 3,
      year: "1908",
      durationSeconds: 90,
      options: [
        {
          label: "全速供應工業酒精",
          desc: "全體售價 ×1.55，持續 90 秒",
          effect: { priceMult: 1.55, prodMult: 1.1 },
        },
        {
          label: "同步擴建五分車調度",
          desc: "全廠產出 ×1.55，持續 90 秒",
          effect: { priceMult: 1.1, prodMult: 1.55 },
        },
      ],
      text: {
        title: "橋仔頭酒精急單湧入",
        body: "工業酒精需求大增，糖蜜副產物身價水漲船高！",
        source: "橋頭糖廠史料〔4〕",
      },
    },
  ],

  /**
   * 成就系統（24 項分時代成就，每項永久 +3% 全廠產出）
   */
  achievements: [
    // 第一時代（8 項）
    { id: "ach_first_press", era: 1, check: { stat: "manualPresses", gte: 1 }, text: { name: "開廍第一榨", desc: "親手完成第一次壓榨甘蔗" } },
    { id: "ach_press_50", era: 1, check: { stat: "manualPresses", gte: 50 }, text: { name: "牛夫好手勁", desc: "累計手動壓榨甘蔗 50 次" } },
    { id: "ach_farmer_10", era: 1, check: { building: "cane_farmer", gte: 10 }, text: { name: "府城蔗園成行", desc: "蔗農與牛車達 Lv.10" } },
    { id: "ach_stone_10", era: 1, check: { building: "stone_mill", gte: 10 }, text: { name: "石臼聲聲響", desc: "花崗岩石車達 Lv.10" } },
    { id: "ach_pots_10", era: 1, check: { building: "kongming_pots", gte: 10 }, text: { name: "五鼎蔗煙起", desc: "五口孔明鼎達 Lv.10" } },
    { id: "ach_funnel_5", era: 1, check: { building: "sugar_funnel", gte: 5 }, text: { name: "漏缽滴雪白", desc: "糖間漏缽達 Lv.5" } },
    { id: "ach_silver_10k", era: 1, check: { stat: "lifetimeSilver", gte: 10000 }, text: { name: "萬貫糖郊客", desc: "累計銀元達 1 萬" } },
    { id: "ach_scale_1644", era: 1, check: { stat: "lifetimeSugarTons", gte: 540 }, text: { name: "荷治尺度：90 萬斤", desc: "累計糖產量追平 1644 年 90 萬斤（約 540 公噸）" } },

    // 第二時代（8 項）
    { id: "ach_prestige_1", era: 2, check: { stat: "prestige1Count", gte: 1 }, text: { name: "改組紅磚廍", desc: "完成第一次轉生：改組為改良糖廍" } },
    { id: "ach_iron_10", era: 2, check: { building: "iron_mill", gte: 10 }, text: { name: "六成八榨出率", desc: "歐式鐵磨壓榨機達 Lv.10" } },
    { id: "ach_steam_10", era: 2, check: { building: "steam_engine", gte: 10 }, text: { name: "蒸汽代牛力", desc: "石油／蒸汽發動機組達 Lv.10" } },
    { id: "ach_light_rail_10", era: 2, check: { building: "light_rail", gte: 10 }, text: { name: "七六二輕便軌", desc: "762mm 輕便臺車道達 Lv.10" } },
    { id: "ach_silver_1m", era: 2, check: { stat: "lifetimeSilver", gte: 1000000 }, text: { name: "百萬改良業主", desc: "累計資金達 100 萬" } },
    { id: "ach_upg_8", era: 2, check: { stat: "upgradesBought", gte: 8 }, text: { name: "工藝改良先鋒", desc: "累計購買 8 項工藝升級" } },
    { id: "ach_event_3", era: 2, check: { stat: "eventsResolved", gte: 3 }, text: { name: "商海掌舵手", desc: "妥善應對 3 次歷史隨機事件" } },
    { id: "ach_scale_1880", era: 2, check: { stat: "lifetimeSugarTons", gte: 72849 }, text: { name: "清代高峰：7.28 萬公噸", desc: "累計糖產量追平 1880 年清代高峰（72,849 公噸）" } },

    // 第三時代（8 項）
    { id: "ach_prestige_2", era: 3, check: { stat: "prestige2Count", gte: 1 }, text: { name: "會社化新紀元", desc: "完成第二次轉生：進入新式糖廠時代" } },
    { id: "ach_modern_10", era: 3, check: { building: "modern_factory", gte: 10 }, text: { name: "日壓千噸工場", desc: "橋仔頭式新式工場達 Lv.10" } },
    { id: "ach_train_10", era: 3, check: { building: "five_point_train", gte: 10 }, text: { name: "五分車鳴笛", desc: "五分車蒸汽機車達 Lv.10" } },
    { id: "ach_alcohol_10", era: 3, check: { building: "alcohol_plant", gte: 10 }, text: { name: "糖蜜化玉液", desc: "橋仔頭酒精工場達 Lv.10" } },
    { id: "ach_silver_1e8", era: 3, check: { stat: "lifetimeSilver", gte: 1e8 }, text: { name: "億萬糖業王國", desc: "累計資金達 1 億" } },
    { id: "ach_silver_1e10", era: 3, check: { stat: "lifetimeSilver", gte: 1e10 }, text: { name: "全島鐵道帝國", desc: "累計資金達 100 億" } },
    { id: "ach_all_upg", era: 3, check: { stat: "upgradesBought", gte: 14 }, text: { name: "百年製糖全書", desc: "累計購買 14 項工藝升級" } },
    { id: "ach_scale_1939", era: 3, check: { stat: "lifetimeSugarTons", gte: 1418700 }, text: { name: "1939 史詩巔峰", desc: "累計糖產量追平 1939 年歷史最高紀錄（141.87 萬公噸）" } },
  ],

  /**
   * 統計頁對照之臺灣真實糖產尺度（GDD 第八節）
   */
  historicalScales: [
    { year: 1644, label: "荷治時期（90 萬斤）", tons: 540 },
    { year: 1880, label: "清代高峰（7.28 萬公噸）", tons: 72849 },
    { year: 1939, label: "日治最高紀錄（141.87 萬公噸）", tons: 1418700 },
  ],
};

/**
 * 合併文案部門提供的 content 補丁（只覆寫文字欄位，不改動數值公式）
 * @param {typeof DEFAULT_GAME_DATA} baseData
 * @param {Record<string, any>} [contentPatch]
 * @returns {typeof DEFAULT_GAME_DATA}
 */
export function mergeContent(baseData, contentPatch) {
  const merged = structuredClone(baseData);
  if (!contentPatch || typeof contentPatch !== "object") return merged;

  const listKeys = ["eras", "resources", "buildings", "upgrades", "prestigeUpgrades", "events", "achievements"];
  for (const key of listKeys) {
    const patchMap = contentPatch[key];
    if (!patchMap || typeof patchMap !== "object") continue;
    for (const item of merged[key]) {
      const patch = Array.isArray(patchMap)
        ? patchMap.find((p) => p && p.id === item.id)
        : patchMap[item.id];
      if (patch && typeof patch === "object") {
        const textSource = patch.text && typeof patch.text === "object" ? patch.text : patch;
        item.text = { ...(item.text || {}), ...textSource };
      }
    }
  }
  return merged;
}
