import pigletAvatarImg from "../assets/images/piglet_avatar_mascot_1797945463812.jpg";
import pigletWritingImg from "../assets/images/piglet_writing_hanzi_1797945465139.jpg";
import pigletListeningImg from "../assets/images/piglet_listening_audio_1797945465358.jpg";
import pigletGrammarImg from "../assets/images/piglet_grammar_laptop_1797945465360.jpg";
import pigletSpeakingImg from "../assets/images/piglet_speaking_study_1797945465459.jpg";
import kidSunnyImg from "../assets/images/kid_sunny_listening_1797945465836.jpg";
import { INITIAL_VOCABULARY } from "./hskCurriculum";
import { getPinyinCardImage, getToneCardImage, PINYIN_FINALS, PINYIN_INITIALS, PINYIN_TONES } from "./pinyinData";
import { KANGXI_RADICALS } from "./radicals";
import { AI_WORD_FAMILY_ITEMS, ILLUSTRATED_VOCAB_THEMES } from "./vocabIconMap";
import type { HSKLevel, StudentVipStatusResponse, VocabWord } from "../types/hsk";

export type RoadmapTrackId =
  | "sounds52"
  | "journey500"
  | "radicals214"
  | "idioms200"
  | "wordFamilies"
  | "confusingPairs"
  | "hskWords";

export type DeckCardKind =
  | "sound"
  | "etymology"
  | "radical"
  | "idiom"
  | "family"
  | "pair"
  | "word";

export interface RoadmapExampleItem {
  hanzi: string;
  pinyin: string;
  meaning: string;
}

export interface RoadmapDeckCard {
  id: string;
  kind: DeckCardKind;
  title: string;
  badgeLabel: string;
  subtitle?: string;
  /** Primary giant glyph/letter */
  glyph: string;
  pinyin: string;
  meaning: string;
  speakText: string;
  /** Optional structure formula e.g. "人 = 🧍 dáng người" */
  structureFormula?: string;
  /** Left box label e.g. "Cách đọc" / "Cấu tạo" / "Cách phân biệt" */
  leftBoxTitle: string;
  leftBoxText: string;
  /** Right box label e.g. "Ghi nhớ" */
  rightBoxTitle: string;
  rightBoxText: string;
  /** Pill warning e.g. "Dễ nhầm: p" */
  cautionText?: string;
  emoji?: string;
  /** Optional cute watercolor illustration */
  image?: string;
  /** Optional full illustrated flashcard image (e.g. exact Pinyin note card) */
  fullCardImage?: string;
  /** List of examples or mind-map satellites */
  examples: RoadmapExampleItem[];
  /** Word ID for syncing mastered HSK words */
  wordId?: string;
  /** Optional part of speech / extra note */
  partOfSpeech?: string;
  /** Second glyph for pair comparison */
  compareGlyph?: string;
  comparePinyin?: string;
  compareMeaning?: string;
  /** Tone contour points 1..5 for tone cards */
  pitchPoints?: number[];
  /** Optional accent color theme */
  noteTint?: "yellow" | "blue" | "peach" | "mint" | "rose";
}

export interface RoadmapLessonPack {
  id: string;
  trackId: RoadmapTrackId;
  code: string;
  title: string;
  subtitle: string;
  coverGlyph: string;
  coverSublabel: string;
  coverNote: string;
  coverTint: "yellow" | "blue" | "peach" | "mint" | "rose";
  coverEmoji?: string;
  coverImage?: string;
  /** Whether free users can access this pack */
  isFreePack: boolean;
  cards: RoadmapDeckCard[];
}

export const MASCOT_IMAGES = [
  pigletAvatarImg,
  pigletWritingImg,
  pigletListeningImg,
  pigletGrammarImg,
  pigletSpeakingImg,
  kidSunnyImg,
];

export function pickMascotForIndex(index: number): string {
  return MASCOT_IMAGES[Math.abs(index) % MASCOT_IMAGES.length];
}

export function isUserPaidVip(
  isOwnerAdmin: boolean,
  vipStatus: StudentVipStatusResponse | null
): boolean {
  if (isOwnerAdmin) return true;
  const tier = vipStatus?.vipTier;
  if (!tier || tier === "free") return false;
  if (vipStatus?.vipExpiresAt) {
    const exp = Date.parse(vipStatus.vipExpiresAt);
    if (!Number.isNaN(exp) && exp < Date.now()) {
      return false;
    }
  }
  return true;
}

export function buildSounds52Packs(): RoadmapLessonPack[] {
  const initialPart1 = PINYIN_INITIALS.slice(0, 10);
  const initialPart2 = PINYIN_INITIALS.slice(10);
  const pickFinalsBySymbols = (symbols: string[]) =>
    symbols
      .map((sym) => PINYIN_FINALS.find((f) => f.symbol === sym))
      .filter((item): item is (typeof PINYIN_FINALS)[number] => Boolean(item));

  const singleFinals = pickFinalsBySymbols(["a", "o", "e", "i", "u", "ü"]);
  const compoundFinals = pickFinalsBySymbols([
    "ai",
    "ei",
    "ao",
    "ou",
    "iou (iu)",
    "uei (ui)",
    "ie",
    "üe",
    "er",
  ]);
  const nasalFinals = pickFinalsBySymbols([
    "an",
    "en",
    "in",
    "uen (un)",
    "ün",
    "ang",
    "eng",
    "ing",
    "ong",
  ]);

  const mapInitial = (item: (typeof PINYIN_INITIALS)[number], idx: number): RoadmapDeckCard => ({
    id: `snd-i-${item.symbol}`,
    kind: "sound",
    title: item.symbol,
    badgeLabel: item.aspirated ? "thanh mẫu · bật hơi" : "thanh mẫu",
    glyph: item.symbol,
    pinyin: `/${item.symbol}/`,
    meaning: item.group.replace(/\s*\([^)]*\)/, ""),
    speakText: item.carrierHanzi || item.examples[0]?.hanzi || item.symbol,
    leftBoxTitle: "Cách đọc",
    leftBoxText: item.mouthTipVi,
    rightBoxTitle: "Ghi nhớ",
    rightBoxText: item.readingGuideVi,
    cautionText: item.commonMistakeVi,
    fullCardImage: getPinyinCardImage(item.symbol),
    examples: item.examples,
    noteTint: idx % 2 === 0 ? "yellow" : "mint",
  });

  const mapFinal = (item: (typeof PINYIN_FINALS)[number], idx: number): RoadmapDeckCard => ({
    id: `snd-f-${item.symbol}`,
    kind: "sound",
    title: item.symbol,
    badgeLabel: item.group.replace(/\s*\([^)]*\)/, "").toLowerCase(),
    glyph: item.symbol,
    pinyin: `/${item.symbol}/`,
    meaning: item.group.replace(/\s*\([^)]*\)/, ""),
    speakText: item.carrierHanzi || item.examples[0]?.hanzi || item.symbol,
    leftBoxTitle: "Cách đọc",
    leftBoxText: item.readingGuideVi,
    rightBoxTitle: "Ghi nhớ",
    rightBoxText: item.spellingRuleVi,
    fullCardImage: getPinyinCardImage(item.symbol),
    examples: item.examples,
    noteTint: idx % 2 === 0 ? "peach" : "blue",
  });

  const mapTone = (item: (typeof PINYIN_TONES)[number]): RoadmapDeckCard => ({
    id: `snd-t-${item.tone}`,
    kind: "sound",
    title: item.name,
    badgeLabel: `thanh ${item.tone === 5 ? "nhẹ" : item.tone}`,
    glyph:
      item.tone === 1
        ? "—"
        : item.tone === 2
          ? "／"
          : item.tone === 3
            ? "∨"
            : item.tone === 4
              ? "＼"
              : "•",
    pinyin: item.markExample,
    meaning: item.name,
    speakText: item.minimalPair[0]?.hanzi || "妈",
    leftBoxTitle: "Đường cao độ",
    leftBoxText: item.pitchContour,
    rightBoxTitle: "Ghi nhớ",
    rightBoxText: item.readingGuideVi,
    examples: item.minimalPair,
    pitchPoints: item.pitchPoints,
    fullCardImage: getToneCardImage(item.tone),
    noteTint: "yellow",
  });

  return [
    {
      id: "sounds-init-1",
      trackId: "sounds52",
      code: "THANH MẪU · PHẦN 1",
      title: "Thanh mẫu · Phần 1",
      subtitle: "b, p, m, f, d, t, n, l, g, k",
      coverGlyph: "b",
      coverSublabel: "/b/ · thanh mẫu",
      coverNote: "Môi khép mở nhẹ, không bật hơi",
      coverTint: "yellow",
      coverImage: "/assets/pinyin-cards/b.jpg",
      isFreePack: true,
      cards: initialPart1.map(mapInitial),
    },
    {
      id: "sounds-init-2",
      trackId: "sounds52",
      code: "THANH MẪU · PHẦN 2",
      title: "Thanh mẫu · Phần 2",
      subtitle: "h, j, q, x, zh, ch, sh, r, z, c, s, y, w",
      coverGlyph: "j",
      coverSublabel: "/j/ · thanh mẫu",
      coverNote: "Đầu lưỡi thấp, không bật hơi",
      coverTint: "blue",
      coverImage: "/assets/pinyin-cards/j.jpg",
      isFreePack: true,
      cards: initialPart2.map(mapInitial),
    },
    {
      id: "sounds-final-single",
      trackId: "sounds52",
      code: "VẬN MẪU ĐƠN",
      title: "Vận mẫu đơn",
      subtitle: "a, o, e, i, u, ü",
      coverGlyph: "a",
      coverSublabel: "/a/ · vận mẫu đơn",
      coverNote: "Miệng mở rộng, âm sáng rõ",
      coverTint: "peach",
      coverImage: "/assets/pinyin-cards/a.jpg",
      isFreePack: true,
      cards: singleFinals.map(mapFinal),
    },
    {
      id: "sounds-final-compound",
      trackId: "sounds52",
      code: "VẬN MẪU GHÉP",
      title: "Vận mẫu ghép",
      subtitle: "ai, ei, ao, ou, iu, ui, ie, üe, er",
      coverGlyph: "ai",
      coverSublabel: "/ai/ · vận mẫu kép",
      coverNote: "Trượt liền hơi từ a sang i",
      coverTint: "mint",
      coverImage: "/assets/pinyin-cards/ai.jpg",
      isFreePack: true,
      cards: compoundFinals.map(mapFinal),
    },
    {
      id: "sounds-final-nasal",
      trackId: "sounds52",
      code: "VẬN MẪU MŨI",
      title: "Vận mẫu mũi",
      subtitle: "an, en, in, un, ün, ang, eng, ing, ong",
      coverGlyph: "an",
      coverSublabel: "/an/ · mũi trước",
      coverNote: "Kết thúc bằng đầu lưỡi chạm lợi",
      coverTint: "rose",
      coverImage: "/assets/pinyin-cards/an.jpg",
      isFreePack: true,
      cards: nasalFinals.map(mapFinal),
    },
    {
      id: "sounds-tones",
      trackId: "sounds52",
      code: "THANH ĐIỆU",
      title: "Thanh điệu",
      subtitle: "Thanh 1, 2, 3, 4 & thanh nhẹ",
      coverGlyph: "—",
      coverSublabel: "/mā/ · thanh 1",
      coverNote: "Cao đều như một đường ngang",
      coverTint: "yellow",
      coverImage: "/assets/tone-cards/tone1.jpg",
      isFreePack: true,
      cards: PINYIN_TONES.map(mapTone),
    },
  ];
}

interface EtymologySeed {
  hanzi: string;
  pinyin: string;
  meaning: string;
  formula: string;
  story: string;
  emoji: string;
  example: RoadmapExampleItem;
}

const JOURNEY_LESSONS: Array<{ title: string; subtitle: string; items: EtymologySeed[] }> = [
  {
    title: "BÀI 1",
    subtitle: "Chữ tượng hình cơ bản",
    items: [
      { hanzi: "人", pinyin: "rén", meaning: "người", formula: "人 = 🧍 dáng người", story: "Chữ 人 giống hệt dáng một người đang đứng bước đi.", emoji: "🧍", example: { hanzi: "很多人", pinyin: "hěn duō rén", meaning: "rất nhiều người" } },
      { hanzi: "大", pinyin: "dà", meaning: "to, lớn", formula: "大 = 人 + 一 (dang tay)", story: "Người dang rộng hai tay hai chân trông thật to lớn.", emoji: "🙆", example: { hanzi: "大家", pinyin: "dàjiā", meaning: "mọi người" } },
      { hanzi: "小", pinyin: "xiǎo", meaning: "nhỏ", formula: "小 = nét chia bé", story: "Gợi hình những vật nhỏ xíu như hạt cát, cục tẩy mini.", emoji: "🐜", example: { hanzi: "小猫", pinyin: "xiǎo māo", meaning: "mèo nhỏ" } },
      { hanzi: "口", pinyin: "kǒu", meaning: "miệng", formula: "口 = hình cái miệng", story: "Gợi hình cái miệng mở vuông, thường dùng trong từ ăn uống, nói năng.", emoji: "👄", example: { hanzi: "入口", pinyin: "rùkǒu", meaning: "lối vào" } },
      { hanzi: "日", pinyin: "rì", meaning: "mặt trời, ngày", formula: "日 = ☀️ mặt trời", story: "Hình vuông có tia sáng bên trong, chỉ mặt trời và ngày nắng.", emoji: "☀️", example: { hanzi: "生日", pinyin: "shēngrì", meaning: "sinh nhật" } },
      { hanzi: "月", pinyin: "yuè", meaning: "mặt trăng, tháng", formula: "月 = 🌙 trăng lưỡi liềm", story: "Gợi hình vầng trăng khuyết trên bầu trời đêm.", emoji: "🌙", example: { hanzi: "月亮", pinyin: "yuèliang", meaning: "mặt trăng" } },
      { hanzi: "山", pinyin: "shān", meaning: "núi", formula: "山 = ⛰️ ba ngọn núi", story: "Ba nét sổ như ba ngọn núi đứng cạnh nhau sừng sững.", emoji: "⛰️", example: { hanzi: "爬山", pinyin: "páshān", meaning: "leo núi" } },
      { hanzi: "水", pinyin: "shuǐ", meaning: "nước", formula: "水 = 🌊 dòng chảy", story: "Gợi hình dòng nước đang chảy róc rách qua khe đá.", emoji: "🌊", example: { hanzi: "喝水", pinyin: "hē shuǐ", meaning: "uống nước" } },
      { hanzi: "火", pinyin: "huǒ", meaning: "lửa", formula: "火 = 🔥 ngọn lửa", story: "Gợi hình đống lửa bập bùng tỏa tia sáng xung quanh.", emoji: "🔥", example: { hanzi: "火车", pinyin: "huǒchē", meaning: "tàu hỏa" } },
      { hanzi: "木", pinyin: "mù", meaning: "cây", formula: "木 = 🌳 thân + cành + rễ", story: "Vẽ rõ thân cây thẳng đứng, tán lá ngang và bộ rễ bám đất.", emoji: "🌳", example: { hanzi: "木头", pinyin: "mùtou", meaning: "gỗ" } },
    ],
  },
  {
    title: "BÀI 2",
    subtitle: "Ghép chữ & Vị trí",
    items: [
      { hanzi: "林", pinyin: "lín", meaning: "rừng nhỏ", formula: "林 = 木 + 木 (hai cây)", story: "Hai cây đứng cạnh nhau tạo thành một khu rừng nhỏ xanh mát.", emoji: "🌳🌳", example: { hanzi: "树林", pinyin: "shùlín", meaning: "rừng cây" } },
      { hanzi: "森", pinyin: "sēn", meaning: "rừng rậm", formula: "森 = 木 + 木 + 木", story: "Ba cây tụ lại thành cánh rừng rậm rạp, bạt ngàn.", emoji: "🌲🌲🌲", example: { hanzi: "森林", pinyin: "sēnlín", meaning: "rừng rậm" } },
      { hanzi: "田", pinyin: "tián", meaning: "ruộng", formula: "田 = thửa ruộng chia ô", story: "Giống hệt mặt ruộng nhìn từ trên cao được chia thành 4 ô.", emoji: "🌾", example: { hanzi: "农田", pinyin: "nóngtián", meaning: "đồng ruộng" } },
      { hanzi: "土", pinyin: "tǔ", meaning: "đất", formula: "土 = mầm trên mặt đất", story: "Một nét ngang mặt đất và mầm cây vươn thẳng lên trời.", emoji: "🪴", example: { hanzi: "土地", pinyin: "tǔdì", meaning: "đất đai" } },
      { hanzi: "天", pinyin: "tiān", meaning: "trời, ngày", formula: "天 = 大 + 一 (trên đầu)", story: "Một nét ngang trên chữ Đại như bầu trời bao la trên đầu người.", emoji: "🌤️", example: { hanzi: "今天", pinyin: "jīntiān", meaning: "hôm nay" } },
      { hanzi: "上", pinyin: "shàng", meaning: "trên", formula: "上 = dấu ở trên đường ngang", story: "Dấu nhỏ nằm phía trên đường kẻ nên có nghĩa là ở trên.", emoji: "⬆️", example: { hanzi: "上学", pinyin: "shàngxué", meaning: "đi học" } },
      { hanzi: "下", pinyin: "xià", meaning: "dưới", formula: "下 = dấu ở dưới đường ngang", story: "Dấu nhỏ chỉ xuống phía dưới đường kẻ nên nghĩa là dưới.", emoji: "⬇️", example: { hanzi: "下雨", pinyin: "xiàyǔ", meaning: "trời mưa" } },
      { hanzi: "中", pinyin: "zhōng", meaning: "giữa", formula: "中 = nét xuyên qua giữa", story: "Mũi tên đi xuyên qua chính giữa tâm bia hình chữ nhật.", emoji: "🎯", example: { hanzi: "中国", pinyin: "Zhōngguó", meaning: "Trung Quốc" } },
      { hanzi: "一", pinyin: "yī", meaning: "một", formula: "一 = 1 nét ngang", story: "Chỉ một nét ngang thẳng tắp tượng trưng cho số một.", emoji: "1️⃣", example: { hanzi: "一个", pinyin: "yīgè", meaning: "một cái" } },
      { hanzi: "二", pinyin: "èr", meaning: "hai", formula: "二 = 2 nét ngang", story: "Hai nét ngang song song xếp chồng biểu thị số hai.", emoji: "2️⃣", example: { hanzi: "二月", pinyin: "èryuè", meaning: "tháng hai" } },
    ],
  },
  {
    title: "BÀI 3",
    subtitle: "Gia đình & Cảm xúc (VIP)",
    items: [
      { hanzi: "三", pinyin: "sān", meaning: "ba", formula: "三 = 3 nét ngang", story: "Ba nét ngang song song như 3 quả táo đặt ngay ngắn.", emoji: "🍎", example: { hanzi: "三天", pinyin: "sān tiān", meaning: "ba ngày" } },
      { hanzi: "门", pinyin: "mén", meaning: "cửa", formula: "门 = cánh cửa 2 cánh", story: "Hình dáng khung cửa ra vào quen thuộc trong mỗi ngôi nhà.", emoji: "🚪", example: { hanzi: "开门", pinyin: "kāimén", meaning: "mở cửa" } },
      { hanzi: "好", pinyin: "hǎo", meaning: "tốt đẹp", formula: "好 = 女 (mẹ) + 子 (con)", story: "Mẹ ở cạnh ôm con chính là điều tốt đẹp nhất trên đời.", emoji: "👩‍👦", example: { hanzi: "你好", pinyin: "nǐ hǎo", meaning: "xin chào" } },
      { hanzi: "休", pinyin: "xiū", meaning: "nghỉ ngơi", formula: "休 = 亻(người) + 木 (cây)", story: "Một người đang tựa lưng vào gốc cây hóng mát nghỉ ngơi.", emoji: "😴", example: { hanzi: "休息", pinyin: "xiūxi", meaning: "nghỉ ngơi" } },
      { hanzi: "明", pinyin: "míng", meaning: "sáng rõ", formula: "明 = 日 (trời) + 月 (trăng)", story: "Mặt trời và mặt trăng cùng tỏa sáng thì cực kỳ sáng tỏ.", emoji: "✨", example: { hanzi: "明天", pinyin: "míngtiān", meaning: "ngày mai" } },
      { hanzi: "安", pinyin: "ān", meaning: "bình an", formula: "安 = 宀 (mái nhà) + 女 (mẹ)", story: "Có mẹ ở dưới mái nhà là nơi bình an nhất trần đời.", emoji: "🏠", example: { hanzi: "安静", pinyin: "ānjìng", meaning: "yên tĩnh" } },
      { hanzi: "家", pinyin: "jiā", meaning: "nhà, gia đình", formula: "家 = 宀 (mái nhà) + 豕 (heo)", story: "Thời xưa nhà có mái che và nuôi heo là tổ ấm sung túc.", emoji: "🏡", example: { hanzi: "回家", pinyin: "huíjiā", meaning: "về nhà" } },
      { hanzi: "男", pinyin: "nán", meaning: "con trai, nam", formula: "男 = 田 (ruộng) + 力 (sức)", story: "Người dùng sức làm việc ngoài đồng ruộng chỉ nam giới.", emoji: "👦", example: { hanzi: "男生", pinyin: "nánshēng", meaning: "nam sinh" } },
      { hanzi: "看", pinyin: "kàn", meaning: "nhìn, xem", formula: "看 = 手 (tay) + 目 (mắt)", story: "Đưa bàn tay che lên trán phía trên mắt để nhìn ra xa.", emoji: "👀", example: { hanzi: "看书", pinyin: "kànshū", meaning: "đọc sách" } },
      { hanzi: "坐", pinyin: "zuò", meaning: "ngồi", formula: "坐 = 人 + 人 + 土 (đất)", story: "Hai người cùng ngồi trò chuyện trên mặt đất.", emoji: "🪑", example: { hanzi: "请坐", pinyin: "qǐng zuò", meaning: "mời ngồi" } },
    ],
  },
  {
    title: "BÀI 4",
    subtitle: "Hành động & Giao tiếp (VIP)",
    items: [
      { hanzi: "说", pinyin: "shuō", meaning: "nói", formula: "说 = 讠(lời) + 兑", story: "Bộ ngôn 讠 bên trái báo hiệu chữ này liên quan tới lời nói.", emoji: "💬", example: { hanzi: "说话", pinyin: "shuōhuà", meaning: "nói chuyện" } },
      { hanzi: "听", pinyin: "tīng", meaning: "nghe", formula: "听 = 口 (miệng) + 斤", story: "Lắng nghe chăm chú từng lời nói phát ra.", emoji: "🎧", example: { hanzi: "听歌", pinyin: "tīng gē", meaning: "nghe nhạc" } },
      { hanzi: "笑", pinyin: "xiào", meaning: "cười", formula: "笑 = 竹 (trúc) + 天", story: "Cười tít mắt rung rinh như lá trúc đung đưa trong gió.", emoji: "😄", example: { hanzi: "开心", pinyin: "kāixīn", meaning: "vui vẻ" } },
      { hanzi: "泪", pinyin: "lèi", meaning: "nước mắt", formula: "泪 = 氵(nước) + 目 (mắt)", story: "Nước chảy ra từ đôi mắt chính là giọt nước mắt.", emoji: "😢", example: { hanzi: "眼泪", pinyin: "yǎnlèi", meaning: "nước mắt" } },
      { hanzi: "吃", pinyin: "chī", meaning: "ăn", formula: "吃 = 口 (miệng) + 乞", story: "Mở miệng thưởng thức bữa cơm nóng hổi.", emoji: "🍜", example: { hanzi: "吃饭", pinyin: "chīfàn", meaning: "ăn cơm" } },
      { hanzi: "喝", pinyin: "hē", meaning: "uống", formula: "喝 = 口 (miệng) + 曷", story: "Trời nắng khát nước liền há miệng uống ực ly trà mát.", emoji: "🥤", example: { hanzi: "喝茶", pinyin: "hē chá", meaning: "uống trà" } },
      { hanzi: "跑", pinyin: "pǎo", meaning: "chạy", formula: "跑 = 足 (chân) + 包", story: "Bộ túc 足 ở bên trái cho biết hành động dùng đôi chân.", emoji: "🏃", example: { hanzi: "跑步", pinyin: "pǎobù", meaning: "chạy bộ" } },
      { hanzi: "走", pinyin: "zǒu", meaning: "đi bộ", formula: "走 = bước chân đi nhanh", story: "Tượng hình người vung tay bước đều trên đường.", emoji: "🚶", example: { hanzi: "走路", pinyin: "zǒulù", meaning: "đi bộ" } },
      { hanzi: "买", pinyin: "mǎi", meaning: "mua", formula: "买 = mở túi gom đồ", story: "Lượm thêm đồ bỏ vào giỏ khi đi siêu thị.", emoji: "🛍️", example: { hanzi: "买菜", pinyin: "mǎi cài", meaning: "mua rau" } },
      { hanzi: "卖", pinyin: "mài", meaning: "bán", formula: "卖 = 十 (thêm chữ thập) + 买", story: "Thêm chữ 十 phía trên chữ 买 thành chữ bán hàng kiếm lời!", emoji: "💰", example: { hanzi: "外卖", pinyin: "wàimài", meaning: "đồ giao tận nơi" } },
    ],
  },
];

export function buildJourney500Packs(paidVip: boolean): RoadmapLessonPack[] {
  const manualPacks: RoadmapLessonPack[] = JOURNEY_LESSONS.map((lesson, lIdx) => ({
    id: `journey-${lIdx + 1}`,
    trackId: "journey500",
    code: lesson.title,
    title: lesson.title,
    subtitle: lesson.subtitle,
    coverGlyph: lesson.items[0].hanzi,
    coverSublabel: `/${lesson.items[0].pinyin}/ · ${lesson.items[0].meaning}`,
    coverNote: lesson.items[0].formula,
    coverTint: lIdx % 2 === 0 ? "yellow" : "mint",
    coverEmoji: lesson.items[0].emoji,
    isFreePack: lIdx < 2 || paidVip,
    cards: lesson.items.map((item, iIdx) => ({
      id: `jr-${lIdx + 1}-${iIdx}`,
      kind: "etymology" as const,
      title: `${lesson.title} · ${item.hanzi}`,
      badgeLabel: `Thẻ ${iIdx + 1}/10`,
      glyph: item.hanzi,
      pinyin: `/${item.pinyin}/`,
      meaning: item.meaning,
      speakText: item.hanzi,
      structureFormula: item.formula,
      leftBoxTitle: "Cấu tạo",
      leftBoxText: item.formula,
      rightBoxTitle: "Ghi nhớ",
      rightBoxText: item.story,
      emoji: item.emoji,
      examples: [item.example],
      noteTint: iIdx % 3 === 0 ? "yellow" : iIdx % 3 === 1 ? "blue" : "peach",
    })),
  }));

  // Extend with HSK 1-2 vocabulary packs so the grid looks rich like the video (10+ lessons!)
  const extraVocab = INITIAL_VOCABULARY.filter((w) => w.level <= 2).slice(0, 80);
  const chunkSize = 10;
  for (let i = 0; i < extraVocab.length; i += chunkSize) {
    const chunk = extraVocab.slice(i, i + chunkSize);
    const lessonNum = manualPacks.length + 1;
    const first = chunk[0];
    manualPacks.push({
      id: `journey-${lessonNum}`,
      trackId: "journey500",
      code: `BÀI ${lessonNum}`,
      title: `BÀI ${lessonNum}`,
      subtitle: `Từ vựng trực quan HSK ${first.level}`,
      coverGlyph: first.hanzi,
      coverSublabel: `/${first.pinyin}/ · ${first.meaning}`,
      coverNote: first.radicalNote || `HSK ${first.level}`,
      coverTint: lessonNum % 2 === 0 ? "peach" : "blue",
      coverImage: pickMascotForIndex(lessonNum),
      isFreePack: paidVip,
      cards: chunk.map((w, idx) => ({
        id: `jr-w-${w.id}`,
        kind: "etymology" as const,
        title: `BÀI ${lessonNum} · ${w.hanzi}`,
        badgeLabel: `HSK ${w.level}`,
        glyph: w.hanzi,
        pinyin: `/${w.pinyin}/`,
        meaning: w.meaning,
        speakText: w.hanzi,
        structureFormula: w.radicalNote || `${w.strokesCount} nét`,
        leftBoxTitle: "Cấu tạo",
        leftBoxText: w.radicalNote || `Gồm ${w.strokesCount} nét chữ Hán.`,
        rightBoxTitle: "Ghi nhớ",
        rightBoxText: w.writingTip || `Từ vựng ${w.partOfSpeech}: ${w.meaning}.`,
        image: pickMascotForIndex(lessonNum + idx),
        wordId: w.id,
        examples: w.exampleHanzi
          ? [{ hanzi: w.exampleHanzi, pinyin: w.examplePinyin, meaning: w.exampleMeaning }]
          : [],
        noteTint: idx % 2 === 0 ? "yellow" : "mint",
      })),
    });
  }

  return manualPacks;
}

export function buildRadicals214Packs(paidVip: boolean): RoadmapLessonPack[] {
  const groups = new Map<number, typeof KANGXI_RADICALS>();
  for (const r of KANGXI_RADICALS) {
    const arr = groups.get(r.strokes) || [];
    arr.push(r);
    groups.set(r.strokes, arr);
  }

  const packs: RoadmapLessonPack[] = [];
  const sortedStrokes = Array.from(groups.keys()).sort((a, b) => a - b);

  for (const strokes of sortedStrokes) {
    const list = groups.get(strokes) || [];
    const maxPerPack = 12;
    const totalParts = Math.ceil(list.length / maxPerPack);
    for (let part = 0; part < totalParts; part++) {
      const slice = list.slice(part * maxPerPack, (part + 1) * maxPerPack);
      const first = slice[0];
      const code =
        totalParts > 1 ? `${strokes} NÉT (PHẦN ${part + 1})` : `${strokes} NÉT`;
      const isFirstPack = packs.length === 0;
      packs.push({
        id: `rad-${strokes}-${part + 1}`,
        trackId: "radicals214",
        code,
        title: code,
        subtitle: slice.map((x) => x.char).slice(0, 6).join(" · "),
        coverGlyph: first.char,
        coverSublabel: `/${first.pinyin}/ · ${first.nameVi}`,
        coverNote: first.meaning,
        coverTint: packs.length % 3 === 0 ? "yellow" : packs.length % 3 === 1 ? "blue" : "peach",
        isFreePack: isFirstPack || paidVip,
        cards: slice.map((rad) => ({
          id: `rad-card-${rad.id}`,
          kind: "radical" as const,
          title: `Bộ ${rad.nameVi}`,
          badgeLabel: `Bộ #${rad.id} · ${rad.strokes} nét`,
          glyph: rad.char,
          pinyin: `/${rad.pinyin}/`,
          meaning: `${rad.nameVi} — ${rad.meaning}`,
          speakText: rad.char,
          structureFormula: rad.displayForms.join(" / "),
          leftBoxTitle: "Dạng viết",
          leftBoxText: rad.variantNote || `Dạng chuẩn: ${rad.displayForms.join(" / ")}`,
          rightBoxTitle: "Ghi nhớ",
          rightBoxText: `Bộ ${rad.nameVi} (${rad.strokes} nét) thường gợi ý về "${rad.meaning}".`,
          examples: [],
          noteTint: rad.id % 2 === 0 ? "mint" : "yellow",
        })),
      });
    }
  }
  return packs;
}

interface WordFamilySeed {
  id: string;
  root: string;
  pinyin: string;
  meaning: string;
  fullCardImage?: string;
  members: RoadmapExampleItem[];
}

const WORD_FAMILIES_LESSON_1: WordFamilySeed[] = [
  {
    id: "le-1",
    root: "乐",
    pinyin: "lè / yuè",
    meaning: "vui; âm nhạc",
    fullCardImage: "/assets/word-family-cards/le_1.jpg",
    members: [
      { hanzi: "乐观", pinyin: "lèguān", meaning: "lạc quan" },
      { hanzi: "可乐", pinyin: "kělè", meaning: "nước ngọt cola" },
      { hanzi: "快乐", pinyin: "kuàilè", meaning: "vui vẻ" },
      { hanzi: "音乐", pinyin: "yīnyuè", meaning: "âm nhạc" },
      { hanzi: "娱乐", pinyin: "yúlè", meaning: "giải trí" },
      { hanzi: "俱乐部", pinyin: "jùlèbù", meaning: "câu lạc bộ" },
    ],
  },
  {
    id: "xi-1",
    root: "习",
    pinyin: "xí",
    meaning: "học; luyện; quen",
    fullCardImage: "/assets/word-family-cards/xi_1.jpg",
    members: [
      { hanzi: "习惯", pinyin: "xíguàn", meaning: "thói quen" },
      { hanzi: "复习", pinyin: "fùxí", meaning: "ôn tập" },
      { hanzi: "学习", pinyin: "xuéxí", meaning: "học tập" },
      { hanzi: "练习", pinyin: "liànxí", meaning: "luyện tập" },
      { hanzi: "自习", pinyin: "zìxí", meaning: "tự học" },
    ],
  },
  {
    id: "xi-2",
    root: "习",
    pinyin: "xí",
    meaning: "học; luyện; quen (tiếp)",
    fullCardImage: "/assets/word-family-cards/xi_2.jpg",
    members: [
      { hanzi: "习性", pinyin: "xíxìng", meaning: "tập tính" },
      { hanzi: "实习", pinyin: "shíxí", meaning: "thực tập" },
      { hanzi: "恶习", pinyin: "èxí", meaning: "thói xấu" },
      { hanzi: "温习", pinyin: "wēnxí", meaning: "ôn bài" },
    ],
  },
  {
    id: "ti-1",
    root: "体",
    pinyin: "tǐ",
    meaning: "cơ thể; thể; hình thức",
    fullCardImage: "/assets/word-family-cards/ti_1.jpg",
    members: [
      { hanzi: "体育", pinyin: "tǐyù", meaning: "thể dục; thể thao" },
      { hanzi: "身体", pinyin: "shēntǐ", meaning: "cơ thể; thân thể" },
      { hanzi: "体力", pinyin: "tǐlì", meaning: "thể lực" },
      { hanzi: "体验", pinyin: "tǐyàn", meaning: "trải nghiệm; thể nghiệm" },
      { hanzi: "字体", pinyin: "zìtǐ", meaning: "phông chữ; kiểu chữ" },
      { hanzi: "简体", pinyin: "jiǎntǐ", meaning: "chữ giản thể; dạng giản thể" },
    ],
  },
  {
    id: "ti-2",
    root: "体",
    pinyin: "tǐ",
    meaning: "cơ thể; thể; hình thức (tiếp)",
    fullCardImage: "/assets/word-family-cards/ti_2.jpg",
    members: [
      { hanzi: "繁体", pinyin: "fántǐ", meaning: "chữ phồn thể; dạng phồn thể" },
      { hanzi: "体制", pinyin: "tǐzhì", meaning: "thể chế; cơ chế tổ chức" },
      { hanzi: "体现", pinyin: "tǐxiàn", meaning: "thể hiện; phản ánh" },
      { hanzi: "体系", pinyin: "tǐxì", meaning: "hệ thống; hệ thống lý luận" },
      { hanzi: "抗体", pinyin: "kàngtǐ", meaning: "kháng thể" },
      { hanzi: "星体", pinyin: "xīngtǐ", meaning: "thiên thể" },
    ],
  },
  {
    id: "guan-1",
    root: "关",
    pinyin: "guān",
    meaning: "đóng; liên quan; cửa ải",
    fullCardImage: "/assets/word-family-cards/guan_1.jpg",
    members: [
      { hanzi: "关于", pinyin: "guānyú", meaning: "liên quan tới" },
      { hanzi: "关心", pinyin: "guānxīn", meaning: "quan tâm" },
      { hanzi: "关注", pinyin: "guānzhù", meaning: "quan tâm; chú ý; theo dõi" },
      { hanzi: "关系", pinyin: "guānxi", meaning: "quan hệ" },
      { hanzi: "开关", pinyin: "kāiguān", meaning: "công tắc" },
      { hanzi: "关门", pinyin: "guānmén", meaning: "đóng cửa" },
    ],
  },
  {
    id: "guan-2",
    root: "关",
    pinyin: "guān",
    meaning: "đóng; liên quan; cửa ải (tiếp)",
    fullCardImage: "/assets/word-family-cards/guan_2.jpg",
    members: [
      { hanzi: "关头", pinyin: "guāntóu", meaning: "thời điểm then chốt; bước ngoặt" },
      { hanzi: "关爱", pinyin: "guān'ài", meaning: "quan tâm và yêu thương" },
      { hanzi: "关税", pinyin: "guānshuì", meaning: "thuế quan" },
      { hanzi: "关键", pinyin: "guānjiàn", meaning: "then chốt" },
      { hanzi: "机关", pinyin: "jīguān", meaning: "cơ quan" },
    ],
  },
  {
    id: "he-1",
    root: "合",
    pinyin: "hé",
    meaning: "hợp; kết hợp; phù hợp",
    fullCardImage: "/assets/word-family-cards/he_1.jpg",
    members: [
      { hanzi: "合作", pinyin: "hézuò", meaning: "hợp tác" },
      { hanzi: "合适", pinyin: "héshì", meaning: "phù hợp" },
      { hanzi: "合力", pinyin: "hélì", meaning: "hợp lực" },
      { hanzi: "合同", pinyin: "hétong", meaning: "hợp đồng" },
      { hanzi: "合格", pinyin: "hégé", meaning: "đạt tiêu chuẩn" },
      { hanzi: "合理", pinyin: "hélǐ", meaning: "hợp lý" },
    ],
  },
  {
    id: "he-2",
    root: "合",
    pinyin: "hé",
    meaning: "hợp; kết hợp; phù hợp (tiếp)",
    fullCardImage: "/assets/word-family-cards/he_2.jpg",
    members: [
      { hanzi: "符合", pinyin: "fúhé", meaning: "phù hợp" },
      { hanzi: "集合", pinyin: "jíhé", meaning: "tập hợp" },
      { hanzi: "合情", pinyin: "héqíng", meaning: "hợp tình; hợp lẽ tình cảm" },
      { hanzi: "缝合", pinyin: "fénghé", meaning: "khâu; khâu kín" },
      { hanzi: "联合国", pinyin: "liánhéguó", meaning: "Liên Hợp Quốc" },
    ],
  },
];

const WORD_FAMILIES_LESSON_2: WordFamilySeed[] = [
  {
    id: "xin-1",
    root: "心",
    pinyin: "xīn",
    meaning: "trái tim; tấm lòng",
    members: [
      { hanzi: "开心", pinyin: "kāixīn", meaning: "vui vẻ" },
      { hanzi: "担心", pinyin: "dānxīn", meaning: "lo lắng" },
      { hanzi: "小心", pinyin: "xiǎoxīn", meaning: "cẩn thận" },
      { hanzi: "放心", pinyin: "fàngxīn", meaning: "yên tâm" },
      { hanzi: "用心", pinyin: "yòngxīn", meaning: "dốc lòng" },
      { hanzi: "心意", pinyin: "xīnyì", meaning: "tấm lòng" },
    ],
  },
  {
    id: "dian-1",
    root: "电",
    pinyin: "diàn",
    meaning: "điện; điện tử",
    members: [
      { hanzi: "电话", pinyin: "diànhuà", meaning: "điện thoại" },
      { hanzi: "电脑", pinyin: "diànnǎo", meaning: "máy tính" },
      { hanzi: "电影", pinyin: "diànyǐng", meaning: "phim ảnh" },
      { hanzi: "电视", pinyin: "diànshì", meaning: "ti vi" },
      { hanzi: "充电", pinyin: "chōngdiàn", meaning: "sạc pin" },
      { hanzi: "电梯", pinyin: "diàntī", meaning: "thang máy" },
    ],
  },
  {
    id: "xue-1",
    root: "学",
    pinyin: "xué",
    meaning: "học; trường học",
    members: [
      { hanzi: "学生", pinyin: "xuésheng", meaning: "học sinh" },
      { hanzi: "学校", pinyin: "xuéxiào", meaning: "trường học" },
      { hanzi: "同学", pinyin: "tóngxué", meaning: "bạn cùng lớp" },
      { hanzi: "大学", pinyin: "dàxué", meaning: "đại học" },
      { hanzi: "留学", pinyin: "liúxué", meaning: "du học" },
      { hanzi: "奖学金", pinyin: "jiǎngxuéjīn", meaning: "học bổng" },
    ],
  },
  {
    id: "shui-1",
    root: "水",
    pinyin: "shuǐ",
    meaning: "nước; chất lỏng",
    members: [
      { hanzi: "水果", pinyin: "shuǐguǒ", meaning: "trái cây" },
      { hanzi: "喝水", pinyin: "hē shuǐ", meaning: "uống nước" },
      { hanzi: "开水", pinyin: "kāishuǐ", meaning: "nước sôi" },
      { hanzi: "游泳", pinyin: "yóuyǒng", meaning: "bơi lội" },
      { hanzi: "泪水", pinyin: "lèishuǐ", meaning: "nước mắt" },
      { hanzi: "香水", pinyin: "xiāngshuǐ", meaning: "nước hoa" },
    ],
  },
  {
    id: "ai-1",
    root: "爱",
    pinyin: "ài",
    meaning: "yêu thương; yêu thích",
    members: AI_WORD_FAMILY_ITEMS.map(({ hanzi, pinyin, meaning }) => ({
      hanzi,
      pinyin,
      meaning,
    })),
  },
];

export function buildWordFamilyPacks(paidVip: boolean): RoadmapLessonPack[] {
  const groups = [
    {
      code: "BÀI 01",
      title: "Bài 01",
      subtitle: "乐 · 习 · 体 · 关 · 合",
      items: WORD_FAMILIES_LESSON_1,
    },
    {
      code: "BÀI 02",
      title: "Bài 02",
      subtitle: "心 · 电 · 学 · 水 · 爱",
      items: WORD_FAMILIES_LESSON_2,
    },
  ];
  const basePacks: RoadmapLessonPack[] = groups.map((g, gIdx) => ({
    id: `fam-${gIdx + 1}`,
    trackId: "wordFamilies",
    code: g.code,
    title: g.title,
    subtitle: g.subtitle,
    coverGlyph: g.items[0].root,
    coverSublabel: `/${g.items[0].pinyin}/ · ${g.items[0].meaning}`,
    coverNote: g.items[0].members.slice(0, 3).map((m) => m.hanzi).join(" · "),
    coverTint: gIdx === 0 ? "yellow" : "peach",
    coverImage: g.items[0].fullCardImage,
    isFreePack: gIdx === 0 || paidVip,
    cards: g.items.map((fam) => ({
      id: `fam-c-${fam.id}`,
      kind: "family" as const,
      title: `Nhóm chữ ${fam.root}`,
      badgeLabel: `${fam.members.length} từ mở rộng`,
      glyph: fam.root,
      pinyin: `/${fam.pinyin}/`,
      meaning: fam.meaning,
      speakText: fam.root,
      leftBoxTitle: "Mẹo mở rộng",
      leftBoxText: `Nhớ một chữ gốc "${fam.root}" (${fam.meaning}) sẽ tự suy ra ngay ${fam.members.length} từ thông dụng.`,
      rightBoxTitle: "Chạm để nghe",
      rightBoxText: "Nhấn vào từng từ bên dưới hoặc nhấn ảnh để nghe phát âm chuẩn.",
      fullCardImage: fam.fullCardImage,
      examples: fam.members,
      noteTint: "yellow",
    })),
  }));

  const themePacks: RoadmapLessonPack[] = ILLUSTRATED_VOCAB_THEMES.map((theme) => ({
    id: `fam-${theme.id}`,
    trackId: "wordFamilies",
    code: theme.code,
    title: theme.title,
    subtitle: theme.subtitle,
    coverGlyph: theme.items[0].hanzi,
    coverSublabel: `/${theme.items[0].pinyin}/ · ${theme.items[0].meaning}`,
    coverNote: theme.items.slice(0, 3).map((m) => m.hanzi).join(" · "),
    coverTint: theme.tint,
    coverImage: theme.items[0].image,
    isFreePack: true,
    cards: theme.items.map((item, idx) => ({
      id: `fam-c-${theme.id}-${idx}`,
      kind: "word" as const,
      title: `${theme.title} · ${item.hanzi}`,
      badgeLabel: `${theme.title} · ${idx + 1}/${theme.items.length}`,
      glyph: item.hanzi,
      pinyin: `/${item.pinyin}/`,
      meaning: item.meaning,
      speakText: item.hanzi,
      leftBoxTitle: "Gợi ý nhớ nhanh",
      leftBoxText: `Gắn hình minh họa với chữ "${item.hanzi}" (${item.meaning}) để nhớ lâu hơn.`,
      rightBoxTitle: "Chạm để nghe",
      rightBoxText: "Nhấn vào thẻ chữ Hán hoặc nút Nghe để luyện phát âm chuẩn.",
      image: item.image,
      examples: [],
      noteTint: theme.tint,
    })),
  }));

  return [...basePacks, ...themePacks];
}

interface PairSeed {
  id: string;
  leftGlyph: string;
  rightGlyph: string;
  leftPinyin: string;
  rightPinyin: string;
  leftMeaning: string;
  rightMeaning: string;
  diffTitle: string;
  diffText: string;
  memoryTip: string;
  mistake: string;
  examples: RoadmapExampleItem[];
}

const CONFUSING_SOUND_PAIRS: PairSeed[] = [
  {
    id: "z-zh",
    leftGlyph: "z",
    rightGlyph: "zh",
    leftPinyin: "z",
    rightPinyin: "zh",
    leftMeaning: "âm phẳng",
    rightMeaning: "âm cuốn lưỡi",
    diffTitle: "Vị trí lưỡi",
    diffText: "z: đầu lưỡi phẳng chạm sau răng. zh: đầu lưỡi uốn cong lên vòm miệng.",
    memoryTip: "z không cong lưỡi · zh có cong lưỡi!",
    mistake: "Hay đọc z thành zh vì quen cuốn lưỡi.",
    examples: [
      { hanzi: "在", pinyin: "zài", meaning: "ở / đang" },
      { hanzi: "这", pinyin: "zhè", meaning: "này" },
    ],
  },
  {
    id: "c-ch",
    leftGlyph: "c",
    rightGlyph: "ch",
    leftPinyin: "c",
    rightPinyin: "ch",
    leftMeaning: "phẳng + bật hơi",
    rightMeaning: "cong + bật hơi",
    diffTitle: "Bật hơi mạnh",
    diffText: "Cả hai đều bật hơi mạnh; c giữ lưỡi phẳng, ch uốn cong đầu lưỡi lên trên.",
    memoryTip: "c = phẳng, ch = cong!",
    mistake: "Quên bật hơi hoặc đọc giống nhau.",
    examples: [
      { hanzi: "菜", pinyin: "cài", meaning: "rau / món ăn" },
      { hanzi: "吃", pinyin: "chī", meaning: "ăn" },
    ],
  },
  {
    id: "s-sh",
    leftGlyph: "s",
    rightGlyph: "sh",
    leftPinyin: "s",
    rightPinyin: "sh",
    leftMeaning: "mỏng, nhẹ",
    rightMeaning: "dày, cong lưỡi",
    diffTitle: "Độ dày âm",
    diffText: "s giống chữ x tiếng Việt, âm mảnh. sh âm dày và trầm hơn do uốn lưỡi.",
    memoryTip: "s như 'x', sh cong lưỡi hơn!",
    mistake: "Đọc sh thành s khi nói nhanh.",
    examples: [
      { hanzi: "四", pinyin: "sì", meaning: "số bốn" },
      { hanzi: "是", pinyin: "shì", meaning: "là" },
    ],
  },
  {
    id: "j-q-x",
    leftGlyph: "j · q",
    rightGlyph: "x",
    leftPinyin: "j / q",
    rightPinyin: "x",
    leftMeaning: "mềm, mặt lưỡi",
    rightMeaning: "nhẹ, xát",
    diffTitle: "Phân biệt bật hơi",
    diffText: "j không bật hơi, q bật hơi mạnh, x là âm xát mềm không cong lưỡi.",
    memoryTip: "j = nhẹ · q = có hơi · x = âm x mềm!",
    mistake: "Đọc q giống j hoặc cong lưỡi.",
    examples: [
      { hanzi: "鸡", pinyin: "jī", meaning: "gà" },
      { hanzi: "七", pinyin: "qī", meaning: "số bảy" },
      { hanzi: "星", pinyin: "xīng", meaning: "ngôi sao" },
    ],
  },
  {
    id: "u-v",
    leftGlyph: "u",
    rightGlyph: "ü",
    leftPinyin: "u",
    rightPinyin: "ü",
    leftMeaning: "tròn môi sau",
    rightMeaning: "tròn môi trước",
    diffTitle: "Khẩu hình môi",
    diffText: "u giống 'u' tiếng Việt. ü giữ môi tròn chu ra nhưng lưỡi phát âm chữ 'i'.",
    memoryTip: "Phát âm 'i' nhưng giữ môi chữ 'u'!",
    mistake: "Đọc ü thành u khiến 'cá' 鱼 biến thành 'muốn' 欲.",
    examples: [
      { hanzi: "路", pinyin: "lù", meaning: "con đường" },
      { hanzi: "绿", pinyin: "lǜ", meaning: "màu xanh lá" },
    ],
  },
];

const CONFUSING_WORD_PAIRS: PairSeed[] = [
  {
    id: "er-liang",
    leftGlyph: "二",
    rightGlyph: "两",
    leftPinyin: "èr",
    rightPinyin: "liǎng",
    leftMeaning: "đếm số, thứ tự",
    rightMeaning: "số lượng + lượng từ",
    diffTitle: "Cách dùng",
    diffText: "二 dùng khi đếm 1-2-3, số điện thoại, tháng, thứ. 两 đứng trước lượng từ (两 个, 两 天).",
    memoryTip: "Có lượng từ chọn 两, đếm số chọn 二!",
    mistake: "Hay nói nhầm '二个人' thay vì '两个人'.",
    examples: [
      { hanzi: "二月", pinyin: "èryuè", meaning: "tháng hai" },
      { hanzi: "两个人", pinyin: "liǎng gè rén", meaning: "hai người" },
    ],
  },
  {
    id: "bu-mei",
    leftGlyph: "不",
    rightGlyph: "没",
    leftPinyin: "bù",
    rightPinyin: "méi",
    leftMeaning: "hiện tại / ý muốn",
    rightMeaning: "quá khứ / không có",
    diffTitle: "Thời gian",
    diffText: "不 phủ định hiện tại, tương lai, thói quen. 没 phủ định hành động đã qua hoặc động từ 有.",
    memoryTip: "Chưa làm → 没 · Không muốn → 不!",
    mistake: "Nói '不有' (sai) thay vì '没有' (đúng).",
    examples: [
      { hanzi: "我不去", pinyin: "wǒ bù qù", meaning: "tôi không đi" },
      { hanzi: "我没去", pinyin: "wǒ méi qù", meaning: "tôi đã chưa/không đi" },
    ],
  },
  {
    id: "you-dian-yi-dian",
    leftGlyph: "有点儿",
    rightGlyph: "一点儿",
    leftPinyin: "yǒudiǎnr",
    rightPinyin: "yīdiǎnr",
    leftMeaning: "hơi... (+ tính từ)",
    rightMeaning: "một chút (đứng sau)",
    diffTitle: "Vị trí trong câu",
    diffText: "有点儿 đứng TRƯỚC tính từ mang ý chê/không hài lòng. 一点儿 đứng SAU tính từ hoặc động từ.",
    memoryTip: "有点儿 + TT · TT/ĐT + 一点儿!",
    mistake: "Đảo ngược vị trí đứng của hai cụm từ.",
    examples: [
      { hanzi: "有点儿冷", pinyin: "yǒudiǎnr lěng", meaning: "hơi lạnh" },
      { hanzi: "便宜一点儿", pinyin: "piányi yīdiǎnr", meaning: "rẻ hơn một chút" },
    ],
  },
  {
    id: "hai-shi-huo-zhe",
    leftGlyph: "还是",
    rightGlyph: "或者",
    leftPinyin: "háishi",
    rightPinyin: "huòzhě",
    leftMeaning: "hay là (câu hỏi)",
    rightMeaning: "hoặc là (câu kể)",
    diffTitle: "Loại câu",
    diffText: "还是 dùng trong câu hỏi lựa chọn A hay B. 或者 dùng trong câu khẳng định.",
    memoryTip: "Có dấu ? chọn 还是 · Câu kể chọn 或者!",
    mistake: "Dùng 或者 để hỏi lựa chọn.",
    examples: [
      { hanzi: "茶还是咖啡？", pinyin: "chá háishi kāfēi?", meaning: "trà hay cà phê?" },
      { hanzi: "茶或者咖啡", pinyin: "chá huòzhě kāfēi", meaning: "trà hoặc cà phê" },
    ],
  },
];

export function buildConfusingPairsPacks(paidVip: boolean): RoadmapLessonPack[] {
  return [
    {
      id: "pair-sound-1",
      trackId: "confusingPairs",
      code: "PHẦN 1",
      title: "Phát âm dễ nhầm (Phần 1)",
      subtitle: "z/zh · c/ch · s/sh · j/q/x · u/ü",
      coverGlyph: "z/zh",
      coverSublabel: "âm phẳng vs cong lưỡi",
      coverNote: "Mẹo đọc không nhầm lẫn",
      coverTint: "blue",
      coverImage: pigletAvatarImg,
      isFreePack: true,
      cards: CONFUSING_SOUND_PAIRS.map((p) => ({
        id: `pair-${p.id}`,
        kind: "pair" as const,
        title: `${p.leftGlyph} và ${p.rightGlyph}`,
        badgeLabel: "Cặp phát âm dễ nhầm",
        glyph: p.leftGlyph,
        compareGlyph: p.rightGlyph,
        pinyin: p.leftPinyin,
        comparePinyin: p.rightPinyin,
        meaning: p.leftMeaning,
        compareMeaning: p.rightMeaning,
        speakText: p.examples.map((e) => e.hanzi).join("，"),
        leftBoxTitle: p.diffTitle,
        leftBoxText: p.diffText,
        rightBoxTitle: "Ghi nhớ",
        rightBoxText: p.memoryTip,
        cautionText: p.mistake,
        examples: p.examples,
        noteTint: "blue",
      })),
    },
    {
      id: "pair-word-2",
      trackId: "confusingPairs",
      code: "PHẦN 2",
      title: "Từ vựng dễ nhầm (Phần 2)",
      subtitle: "二/两 · 不/没 · 有点儿/一点儿 · 还是/或者",
      coverGlyph: "二/两",
      coverSublabel: "hay có trong đề HSK",
      coverNote: "Phân biệt nhanh trong 5 giây",
      coverTint: "peach",
      isFreePack: paidVip,
      cards: CONFUSING_WORD_PAIRS.map((p) => ({
        id: `pair-${p.id}`,
        kind: "pair" as const,
        title: `${p.leftGlyph} và ${p.rightGlyph}`,
        badgeLabel: "Cặp từ HSK dễ nhầm",
        glyph: p.leftGlyph,
        compareGlyph: p.rightGlyph,
        pinyin: p.leftPinyin,
        comparePinyin: p.rightPinyin,
        meaning: p.leftMeaning,
        compareMeaning: p.rightMeaning,
        speakText: p.examples.map((e) => e.hanzi).join("，"),
        leftBoxTitle: p.diffTitle,
        leftBoxText: p.diffText,
        rightBoxTitle: "Ghi nhớ",
        rightBoxText: p.memoryTip,
        cautionText: p.mistake,
        examples: p.examples,
        noteTint: "yellow",
      })),
    },
  ];
}

const IDIOM_SEEDS: EtymologySeed[] = [
  { hanzi: "一举两得", pinyin: "yī jǔ liǎng dé", meaning: "một công đôi việc", formula: "一举 (một lần) + 两得 (được hai)", story: "Làm một việc mà thu về được cả hai lợi ích cùng lúc.", emoji: "🎯", example: { hanzi: "边听歌边学中文，一举两得。", pinyin: "biān tīng gē biān xué Zhōngwén, yī jǔ liǎng dé.", meaning: "Vừa nghe nhạc vừa học tiếng Trung, một công đôi việc." } },
  { hanzi: "半途而废", pinyin: "bàn tú ér fèi", meaning: "bỏ cuộc giữa chừng", formula: "半途 (giữa đường) + 废 (bỏ)", story: "Đi được nửa đường thì quay lại, nhắc nhở học tiếng Trung cần kiên trì.", emoji: "🏃", example: { hanzi: "学习不能半途而废。", pinyin: "xuéxí bù néng bàn tú ér fèi.", meaning: "Học tập không thể bỏ cuộc giữa chừng." } },
  { hanzi: "画蛇添足", pinyin: "huà shé tiān zú", meaning: "vẽ rắn thêm chân", formula: "画蛇 (vẽ rắn) + 添足 (thêm chân)", story: "Làm thừa việc không cần thiết, tự nhiên lại hóa dở.", emoji: "🐍", example: { hanzi: "不要画蛇添足。", pinyin: "bù yào huà shé tiān zú.", meaning: "Đừng vẽ rắn thêm chân." } },
  { hanzi: "马马虎虎", pinyin: "mǎ ma hū hū", meaning: "tàm tạm, qua loa", formula: "马 (ngựa) + 虎 (hổ)", story: "Làm việc không kỹ lưỡng hoặc khiêm tốn bảo 'cũng tạm được'.", emoji: "🐴", example: { hanzi: "我的中文马马虎虎。", pinyin: "wǒ de Zhōngwén mǎ ma hū hū.", meaning: "Tiếng Trung của tôi tàm tạm thôi." } },
  { hanzi: "一帆风顺", pinyin: "yī fān fēng shùn", meaning: "thuận buồm xuôi gió", formula: "一帆 (cánh buồm) + 风顺 (xuôi gió)", story: "Lời chúc mọi việc đều suôn sẻ, trôi chảy.", emoji: "⛵", example: { hanzi: "祝你一路一帆风顺！", pinyin: "zhù nǐ yīlù yī fān fēng shùn!", meaning: "Chúc bạn thượng lộ bình an, thuận buồm xuôi gió!" } },
  { hanzi: "心想事成", pinyin: "xīn xiǎng shì chéng", meaning: "cầu được ước thấy", formula: "心想 (nghĩ trong lòng) + 事成 (việc thành)", story: "Mong ước điều gì trong lòng thì mọi chuyện thành hiện thực.", emoji: "🌟", example: { hanzi: "祝你心想事成！", pinyin: "zhù nǐ xīn xiǎng shì chéng!", meaning: "Chúc bạn vạn sự như ý!" } },
  { hanzi: "人山人海", pinyin: "rén shān rén hǎi", meaning: "đông nghịt người", formula: "人山 (núi người) + 人海 (biển người)", story: "Diễn tả cảnh tượng cực kỳ đông đúc, nhộn nhịp.", emoji: "🏟️", example: { hanzi: "这里人山人海。", pinyin: "zhèlǐ rén shān rén hǎi.", meaning: "Chỗ này đông như trẩy hội." } },
  { hanzi: "五颜六色", pinyin: "wǔ yán liù sè", meaning: "đủ màu sắc rực rỡ", formula: "五颜 + 六色 (đa sắc)", story: "Tô điểm đủ loại sắc màu tươi vui, sinh động.", emoji: "🌈", example: { hanzi: "公园里的花五颜六色。", pinyin: "gōngyuán lǐ de huā wǔ yán liù sè.", meaning: "Hoa trong công viên đủ màu sắc." } },
];

export function buildIdiomPacks(paidVip: boolean): RoadmapLessonPack[] {
  return [
    {
      id: "idiom-1",
      trackId: "idioms200",
      code: "BÀI 1",
      title: "Thành ngữ thông dụng 1",
      subtitle: "一举两得 · 半途而废 · 画蛇添足...",
      coverGlyph: "一举两得",
      coverSublabel: "một công đôi việc",
      coverNote: "4 chữ ý nghĩa sâu sắc",
      coverTint: "peach",
      coverEmoji: "🎯",
      isFreePack: true,
      cards: IDIOM_SEEDS.slice(0, 4).map((it, idx) => ({
        id: `idiom-1-${idx}`,
        kind: "idiom" as const,
        title: it.hanzi,
        badgeLabel: "Thành ngữ HSK",
        glyph: it.hanzi,
        pinyin: `/${it.pinyin}/`,
        meaning: it.meaning,
        speakText: it.hanzi,
        structureFormula: it.formula,
        leftBoxTitle: "Nghĩa từng phần",
        leftBoxText: it.formula,
        rightBoxTitle: "Câu chuyện",
        rightBoxText: it.story,
        emoji: it.emoji,
        examples: [it.example],
        noteTint: idx % 2 === 0 ? "yellow" : "peach",
      })),
    },
    {
      id: "idiom-2",
      trackId: "idioms200",
      code: "BÀI 2",
      title: "Thành ngữ chúc tụng 2",
      subtitle: "一帆风顺 · 心想事成 · 人山人海...",
      coverGlyph: "心想事成",
      coverSublabel: "cầu được ước thấy",
      coverNote: "Mở khóa VIP học tiếp",
      coverTint: "yellow",
      coverEmoji: "🌟",
      isFreePack: paidVip,
      cards: IDIOM_SEEDS.slice(4, 8).map((it, idx) => ({
        id: `idiom-2-${idx}`,
        kind: "idiom" as const,
        title: it.hanzi,
        badgeLabel: "Thành ngữ HSK",
        glyph: it.hanzi,
        pinyin: `/${it.pinyin}/`,
        meaning: it.meaning,
        speakText: it.hanzi,
        structureFormula: it.formula,
        leftBoxTitle: "Nghĩa từng phần",
        leftBoxText: it.formula,
        rightBoxTitle: "Câu chuyện",
        rightBoxText: it.story,
        emoji: it.emoji,
        examples: [it.example],
        noteTint: idx % 2 === 0 ? "mint" : "blue",
      })),
    },
  ];
}

export const HSK_WORD_LESSON_SIZE = 15;

export function getFreeLessonsCountForHskLevel(level: HSKLevel): number {
  if (level === 1) return 4; // HSK 1: Bài 1–4 free, Bài 5+ VIP
  if (level === 2) return 2; // HSK 2: Bài 1–2 free, Bài 3+ VIP
  return 0; // HSK 3–9: require VIP (preview only)
}

export function buildHskWordPacks(
  level: HSKLevel,
  paidVip: boolean
): RoadmapLessonPack[] {
  const words: VocabWord[] = INITIAL_VOCABULARY.filter((w) => w.level === level);
  const packs: RoadmapLessonPack[] = [];
  const freeCount = getFreeLessonsCountForHskLevel(level);

  for (let i = 0; i < words.length; i += HSK_WORD_LESSON_SIZE) {
    const chunk = words.slice(i, i + HSK_WORD_LESSON_SIZE);
    const lessonNumber = Math.floor(i / HSK_WORD_LESSON_SIZE) + 1;
    const isFree = paidVip || lessonNumber <= freeCount;
    packs.push({
      id: `hsk-${level}-lesson-${lessonNumber}`,
      trackId: "hskWords",
      code: `${lessonNumber}`,
      title: `Bài ${lessonNumber} - HSK ${level}`,
      subtitle: `${chunk.length} từ vựng`,
      coverGlyph: String(lessonNumber),
      coverSublabel: `HSK ${level}`,
      coverNote: chunk.slice(0, 3).map((w) => w.hanzi).join(" · "),
      coverTint: "mint",
      isFreePack: isFree,
      cards: chunk.map((w, idx) => ({
        id: `word-${w.id}`,
        kind: "word" as const,
        title: `Bài ${lessonNumber} - HSK ${level}`,
        badgeLabel: `${idx + 1}/${chunk.length}`,
        glyph: w.hanzi,
        pinyin: w.pinyin,
        meaning: w.meaning,
        partOfSpeech: w.partOfSpeech,
        speakText: w.hanzi,
        leftBoxTitle: "Cấu tạo & Bộ thủ",
        leftBoxText: w.radicalNote || `Gồm ${w.strokesCount} nét.`,
        rightBoxTitle: "Mẹo viết & Nhớ",
        rightBoxText: w.writingTip || `Từ loại: ${w.partOfSpeech}`,
        image: idx % 3 === 0 ? pickMascotForIndex(lessonNumber + idx) : undefined,
        wordId: w.id,
        examples: w.exampleHanzi
          ? [{ hanzi: w.exampleHanzi, pinyin: w.examplePinyin, meaning: w.exampleMeaning }]
          : [],
      })),
    });
  }
  return packs;
}
