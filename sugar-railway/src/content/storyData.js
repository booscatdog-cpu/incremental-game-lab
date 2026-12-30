/**
 * 《蔗煙五分車：臺灣糖業紀事》主線劇情漫畫資料 & 精簡卡片說明
 * 貫穿三時代的主線角色（全成年女性・6 頭身日系賽璐璐）：
 * 林阿水（主角，24 歲女廍主）、陳師傅（42 歲資深女熬糖師傅）、林秀蘭（21 歲妹妹）
 * 史實考據來源：臺大臺灣舊照片資料庫、臺灣糖業史、國立臺灣歷史博物館（無中資新聞來源）
 */

export const CONCISE_BUILDING_COPY = {
  cane_farmer: {
    shortEffect: "提升每秒甘蔗採收量，穩定供應石車不斷料。",
    whyWorth: "開局最穩定的原料來源，升至 Lv.5 蔗田與牛車將擴建升級。",
    icon: "🎋",
  },
  stone_mill: {
    shortEffect: "牛拉雙石車將甘蔗壓榨為蔗汁，是產能核心。",
    whyWorth: "直接拉高蔗汁產量；升至 Lv.5 解鎖燈籠蔗堆，Lv.8 增加雙牛輪班！",
    icon: "🐃",
  },
  kongming_pots: {
    shortEffect: "五口連灶熬煮蔗汁成含蜜赤糖，自動售予糖郊換銀元。",
    whyWorth: "正式開啟穩定銀元收入，升至 Lv.5 熬糖寮紅磚灶台全面擴建。",
    icon: "🔥",
  },
  sugar_funnel: {
    shortEffect: "以糖漏濕泥脫色煉出高價白糖與糖蜜，收益倍增。",
    whyWorth: "第一時代最高利潤工序，升至 Lv.5 升級瓦頂雙層漏缽間。",
    icon: "🏺",
  },
};

export const STORY_ARC_OUTLINE = [
  {
    era: 1,
    years: "1880–1904",
    title: "第一時代・舊式糖廍",
    summary: "林阿水接手風雨飄搖的家傳草寮糖廍，與資深熬糖師傅陳師傅、妹妹秀蘭齊力點燃孔明鼎火，煉出府城糖郊認可的一號白糖。",
    status: "playable",
  },
  {
    era: 2,
    years: "1905–1907",
    title: "第二時代・紅磚改良糖廍",
    summary: "歐式鐵磨與蒸汽機傳入嘉南平原。陳師傅擔心失了古法靈魂，阿水與秀蘭必須在傳統與機械化間找出活路。",
    status: "coming_soon",
  },
  {
    era: 3,
    years: "1908–1939",
    title: "第三時代・新式糖廠與五分車",
    summary: "762mm 五分車鐵道劃破蔗海。面對會社時代與二林蔗農的時代浪潮，林家糖業迎向 1939 年臺灣糖產量歷史高峰。",
    status: "coming_soon",
  },
];

export const COMIC_CHAPTERS = [
  {
    id: "ch0",
    era: 1,
    code: "序章",
    title: "冬日開廍",
    subtitle: "1880 年・府城嘉南平原",
    trigger: { type: "start" },
    panels: [
      {
        image: "art/comics/ch0_p0.webp",
        narration: "光緒六年冬，東北季風吹過乾爽的嘉南平原，正是甘蔗含糖最足的榨季。",
        speaker: "林阿水",
        speakerRole: "protagonist",
        dialogue: "爹留下的舊糖廍就快撐不住了……今年冬天的第一輪榨季，說什麼都要重新開張！",
      },
      {
        image: "art/comics/ch0_p1.webp",
        narration: "茅草糖廍裡，資深的陳師傅正輕撫著那對沉甸甸的花崗岩雙石車。",
        speaker: "陳師傅",
        speakerRole: "mentor",
        dialogue: "阿水，別慌。只要雙石車還沒裂、灶裡的火還沒斷，咱們牛掛廍就能再轉起來。",
      },
      {
        image: "art/comics/ch0_p2.webp",
        narration: "妹妹秀蘭翻開家裡的宣紙帳簿，眉頭微皺地撥著算盤。",
        speaker: "林秀蘭",
        speakerRole: "sister",
        dialogue: "姊，府城糖郊催得緊，月底前得交出像樣的赤糖和白糖，不然明年借不到蔗種錢了。",
      },
      {
        image: "art/comics/ch0_p3.webp",
        narration: "夕陽灑在阿水堅定的臉龐上，她俐落地捲起靛藍大襟衫袖口。",
        speaker: "林阿水",
        speakerRole: "protagonist",
        dialogue: "好！先收甘蔗、套水牛、點灶火——這座糖廍，由我們姊妹和陳師傅一起救回來！",
      },
    ],
  },
  {
    id: "ch1",
    era: 1,
    code: "第一章",
    title: "雙石初轉",
    subtitle: "牛力壓榨・清甜蔗汁",
    trigger: { type: "building", buildingId: "stone_mill", level: 1 },
    panels: [
      {
        image: "art/comics/ch1_p0.webp",
        narration: "冬春枯水期平原河道乾淺，糖廍仰賴耐勞的臺灣水牛輪班拉動石車。",
        speaker: "林阿水",
        speakerRole: "protagonist",
        dialogue: "老夥計，木軛套穩囉！今天這批竹蔗飽滿得很，就靠你拉開第一轉了。",
      },
      {
        image: "art/comics/ch1_p1.webp",
        narration: "水牛邁開沉穩的步伐，拉動木桿帶起兩座花崗岩石滾輪咬合轉動。",
        speaker: "林阿水",
        speakerRole: "protagonist",
        dialogue: "轉起來了！甘蔗送進石縫，汁水全壓出來了！",
      },
      {
        image: "art/comics/ch1_p2.webp",
        narration: "金綠透亮的生蔗汁順著剖半竹槽汩汩流入木桶，清甜氣息瀰漫整個草寮。",
        speaker: "旁白",
        speakerRole: "narrator",
        dialogue: "舊式石車雖只榨出約五成蔗汁，但那一桶清甜，就是糖廍重生的第一道血脈。",
      },
      {
        image: "art/comics/ch1_p3.webp",
        narration: "陳師傅沾了一滴生蔗汁細細品嘗，眼角露出滿意的溫柔笑容。",
        speaker: "陳師傅",
        speakerRole: "mentor",
        dialogue: "甜度夠厚！阿水、秀蘭，快把熬糖寮的五口孔明鼎架起來，趁新鮮熬成赤糖！",
      },
    ],
  },
  {
    id: "ch2",
    era: 1,
    code: "第二章",
    title: "孔明鼎火",
    subtitle: "五口連灶・赤糖飄香",
    trigger: { type: "building", buildingId: "kongming_pots", level: 1 },
    panels: [
      {
        image: "art/comics/ch2_p0.webp",
        narration: "曬乾的蔗渣成為最省錢的柴火，阿水將一捆捆蔗渣送入紅磚灶口。",
        speaker: "林阿水",
        speakerRole: "protagonist",
        dialogue: "榨完的蔗渣曬乾當柴燒，一點都不浪費！陳師傅，火候夠旺了嗎？",
      },
      {
        image: "art/comics/ch2_p1.webp",
        narration: "五口鐵鼎一字排開，陳師傅揮舞長柄木杓，將滾沸的糖漿逐鍋移煮濃縮。",
        speaker: "陳師傅",
        speakerRole: "mentor",
        dialogue: "一鍋去雜、三鍋收濃、五鍋起糖！看準氣泡翻湧的顏色，差一息就焦了。",
      },
      {
        image: "art/comics/ch2_p2.webp",
        narration: "暮色裡，熬糖寮屋外的紅磚煙囪升起嫋嫋白煙，焦糖甜香飄過整片蔗田。",
        speaker: "旁白",
        speakerRole: "narrator",
        dialogue: "紅磚煙囪立於屋外，既防茅草起火，也讓遠方的糖郊商販一眼望見開廍的信號。",
      },
      {
        image: "art/comics/ch2_p3.webp",
        narration: "秀蘭端起剛冷卻的赤糖碗，算盤珠子劈啪作響，眼裡閃著星光。",
        speaker: "林秀蘭",
        speakerRole: "sister",
        dialogue: "赤糖已經能賣出好價錢！但若能搭起糖漏間煉成白糖，一斤能翻上兩倍價呢！",
      },
    ],
  },
  {
    id: "ch3",
    era: 1,
    code: "第三章",
    title: "泥封白霜",
    subtitle: "蓋泥脫色・時代前夜",
    trigger: { type: "building", buildingId: "sugar_funnel", level: 1 },
    panels: [
      {
        image: "art/comics/ch3_p0.webp",
        narration: "糖漏間內，成排圓錐陶製糖漏架在木桁上，深褐糖蜜正緩緩滴入下方陶甕。",
        speaker: "旁白",
        speakerRole: "narrator",
        dialogue: "這是清代臺灣糖間的看家本領——利用重力與時間，將深色糖蜜與結晶分離。",
      },
      {
        image: "art/comics/ch3_p1.webp",
        narration: "陳師傅細心在糖漏頂端覆上一層細緻濕潤的溪泥，阿水屏息凝神學著手法。",
        speaker: "陳師傅",
        speakerRole: "mentor",
        dialogue: "濕泥的水分會慢慢滲下，把雜質與糖蜜一起帶走，這就叫「蓋泥脫色」。",
      },
      {
        image: "art/comics/ch3_p2.webp",
        narration: "數日後揭開泥蓋，陽光斜照進棚內——漏口頂端竟凝出如雪般晶瑩的一號白糖！",
        speaker: "林秀蘭",
        speakerRole: "sister",
        dialogue: "姊、陳師傅，成功了！這批白糖送上府城糖郊，咱們家再也不用看人臉色了！",
      },
      {
        image: "art/comics/ch3_p3.webp",
        narration: "然而遠方地平線外，新世紀的鐵磨與蒸汽機傳聞正悄悄逼近嘉南平原……",
        speaker: "林阿水",
        speakerRole: "protagonist",
        dialogue: "不管時代怎麼變，只要我們把根札穩，林家的蔗煙就能一路燒向更遠的未來！",
      },
    ],
  },
];
