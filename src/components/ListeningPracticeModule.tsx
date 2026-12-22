import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Film,
  Headphones,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Volume2,
  X,
  XCircle,
} from "lucide-react";
import photoCampusImg from "../assets/images/listening_photo_campus_1795422536505.jpg";
import photoDiningImg from "../assets/images/listening_photo_dining_1795422536785.jpg";
import photoHomeImg from "../assets/images/listening_photo_home_1795422536057.jpg";
import photoHospitalImg from "../assets/images/listening_photo_hospital_1795423635656.jpg";
import photoOfficeImg from "../assets/images/listening_photo_office_1795422538609.jpg";
import photoParkImg from "../assets/images/listening_photo_park_1795423634597.jpg";
import photoShoppingImg from "../assets/images/listening_photo_shopping_1795423635318.jpg";
import photoStreetImg from "../assets/images/listening_photo_street_1795422538754.jpg";
import photoTeahouseImg from "../assets/images/listening_photo_teahouse_1795423635068.jpg";
import photoTransitImg from "../assets/images/listening_photo_transit_1795422538532.jpg";
import sceneCultureImg from "../assets/images/listening_scene_culture_1795420662192.jpg";
import sceneDailyImg from "../assets/images/listening_scene_daily_1795420661829.jpg";
import sceneTravelImg from "../assets/images/listening_scene_travel_1795420661929.jpg";
import sceneWorkImg from "../assets/images/listening_scene_work_1795420661429.jpg";
import cutawayCafeImg from "../assets/images/listening_cutaway_cafe_table_1795439421561.jpg";
import cutawayCityImg from "../assets/images/listening_cutaway_city_evening_1795439421233.jpg";
import cutawayClinicImg from "../assets/images/listening_cutaway_clinic_desk_1795439421466.jpg";
import cutawayDiningImg from "../assets/images/listening_cutaway_dining_table_1795439421768.jpg";
import cutawayStationImg from "../assets/images/listening_cutaway_station_board_1795439421098.jpg";
import cutawayStudyImg from "../assets/images/listening_cutaway_study_desk_1795439420527.jpg";
import {
  countHanziInText,
  DIALOGUE_TURN_PAUSE_MS,
  estimatePassageDurationSec,
  estimateSentenceDurationSec,
  formatDurationSeconds,
  INTER_SENTENCE_PAUSE_MS,
  LISTENING_PASSAGES,
} from "../data/listening";
import {
  HSKLevel,
  ListeningFormat,
  ListeningPassage,
  VoiceProfileId,
} from "../types/hsk";
import {
  checkPinyinMatch,
  dismissTtsNotice,
  fetchChineseTtsBase64,
  getSelectedVoiceId,
  getTtsNotice,
  isAiTtsAvailable,
  normalizeHanzi,
  playChineseSentenceAsync,
  resetAiTtsCooldown,
  SentencePlaybackController,
  SentencePlaybackResult,
  setSelectedVoiceId,
  speakChinese,
  stopChineseSpeech,
  subscribeTtsNotice,
  subscribeVoiceChange,
  unlockChineseAudio,
  VOICE_PROFILES,
} from "../utils/chineseHelpers";
import { getUserStorageItem, setUserStorageItem } from "../utils/userStorage";
import ResilientImage from "./ResilientImage";
import { useActiveAchievementTheme } from "../utils/achievementThemes";

export type ListeningFormatFilter = "all" | ListeningFormat;
type SubtitleVisibility = "hidden" | "hanzi" | "hanzi_pinyin" | "full";
type StudioTab = "quiz" | "transcript" | "vocab";

const STORAGE_LISTENING_SCORES_KEY = "hanngu_hsk30_listening_scores_v1";

const SCENE_CATALOG = {
  home: {
    src: photoHomeImg,
    label: "Không gian gia đình & sinh hoạt",
    defaultCue: "Trò chuyện sinh hoạt thường ngày tại nhà",
  },
  campus: {
    src: photoCampusImg,
    label: "Giảng đường, thư viện & tự học",
    defaultCue: "Trao đổi bài học & ôn luyện trong khuôn viên trường",
  },
  dining: {
    src: photoDiningImg,
    label: "Nhà hàng & ẩm thực Trung Hoa",
    defaultCue: "Gọi món và thưởng thức bữa ăn cùng bạn bè",
  },
  transit: {
    src: photoTransitImg,
    label: "Ga tàu cao tốc, sân bay & hành trình",
    defaultCue: "Làm thủ tục, xem lịch trình & di chuyển",
  },
  office: {
    src: photoOfficeImg,
    label: "Văn phòng, phỏng vấn & công nghệ",
    defaultCue: "Thảo luận công việc, dự án & chuyên môn",
  },
  street: {
    src: photoStreetImg,
    label: "Phố phường & giao thông đô thị",
    defaultCue: "Hỏi đường & di chuyển trên đường phố",
  },
  hospital: {
    src: photoHospitalImg,
    label: "Bệnh viện & phòng khám sức khỏe",
    defaultCue: "Bác sĩ & bệnh nhân trao đổi tình trạng sức khỏe",
  },
  shopping: {
    src: photoShoppingImg,
    label: "Cửa hàng, siêu thị & mua sắm",
    defaultCue: "Khách hàng xem mẫu, hỏi giá & thanh toán",
  },
  park: {
    src: photoParkImg,
    label: "Công viên, thể thao & dã ngoại",
    defaultCue: "Tập luyện, dạo bộ và trò chuyện ngoài trời",
  },
  teahouse: {
    src: photoTeahouseImg,
    label: "Quán trà, cà phê & gặp gỡ",
    defaultCue: "Thư giãn thưởng trà và tâm sự cùng bạn",
  },
  scene_daily: {
    src: sceneDailyImg,
    label: "Nhịp sống thường nhật",
    defaultCue: "Khoảnh khắc sinh hoạt gần gũi mỗi ngày",
  },
  scene_work: {
    src: sceneWorkImg,
    label: "Không gian làm việc hiện đại",
    defaultCue: "Trao đổi kế hoạch và công việc chuyên môn",
  },
  scene_travel: {
    src: sceneTravelImg,
    label: "Cảnh sắc du lịch & khám phá",
    defaultCue: "Hành trình trải nghiệm địa điểm mới",
  },
  scene_culture: {
    src: sceneCultureImg,
    label: "Văn hóa & truyền thống Trung Hoa",
    defaultCue: "Khám phá nét đẹp văn hóa và lịch sử",
  },
  cutaway_dining: {
    src: cutawayDiningImg,
    label: "Cận cảnh bàn ăn & món ngon",
    defaultCue: "Thưởng thức món ăn nóng hổi trên bàn tiệc",
  },
  cutaway_cafe: {
    src: cutawayCafeImg,
    label: "Cận cảnh tách trà & cà phê",
    defaultCue: "Bên ly trà ấm trò chuyện thân tình",
  },
  cutaway_study: {
    src: cutawayStudyImg,
    label: "Cận cảnh bàn học & ghi chép",
    defaultCue: "Ghi chú kiến thức và ôn luyện từ vựng",
  },
  cutaway_station: {
    src: cutawayStationImg,
    label: "Cận cảnh bảng giờ tàu & vé đi",
    defaultCue: "Theo dõi giờ khởi hành và cổng soát vé",
  },
  cutaway_clinic: {
    src: cutawayClinicImg,
    label: "Cận cảnh đơn thuốc & khám bệnh",
    defaultCue: "Lắng nghe dặn dò chăm sóc sức khỏe",
  },
  cutaway_city: {
    src: cutawayCityImg,
    label: "Cận cảnh phố thị lên đèn",
    defaultCue: "Nhịp phố về chiều rộn ràng ánh đèn",
  },
} as const;

type SceneKey = keyof typeof SCENE_CATALOG;

interface StoryShot {
  id: string;
  sceneKey: SceneKey;
  src: string;
  label: string;
  shotLabel: string;
  cueVi: string;
  motionClass: string;
  startIndex: number;
  endIndex: number;
}

const MOTION_PRESETS = [
  "video-kb-zoom-in",
  "video-kb-pan-right",
  "video-kb-zoom-out",
  "video-kb-pan-left",
  "video-kb-tilt-up",
] as const;

const STORY_ARCS: Record<SceneKey, SceneKey[]> = {
  home: ["home", "scene_daily", "cutaway_dining", "cutaway_cafe", "home"],
  campus: ["campus", "cutaway_study", "teahouse", "scene_culture", "campus"],
  dining: ["dining", "cutaway_dining", "cutaway_cafe", "street", "dining"],
  transit: ["transit", "cutaway_station", "scene_travel", "cutaway_city", "transit"],
  office: ["office", "scene_work", "cutaway_cafe", "cutaway_study", "office"],
  street: ["street", "cutaway_city", "scene_daily", "cutaway_cafe", "street"],
  hospital: ["hospital", "cutaway_clinic", "scene_daily", "teahouse", "hospital"],
  shopping: ["shopping", "cutaway_city", "cutaway_cafe", "scene_daily", "shopping"],
  park: ["park", "scene_travel", "cutaway_cafe", "scene_culture", "park"],
  teahouse: ["teahouse", "cutaway_cafe", "scene_culture", "cutaway_city", "teahouse"],
  scene_daily: ["scene_daily", "home", "cutaway_cafe", "cutaway_city", "scene_daily"],
  scene_work: ["scene_work", "office", "cutaway_study", "cutaway_cafe", "office"],
  scene_travel: ["scene_travel", "transit", "cutaway_station", "cutaway_city", "park"],
  scene_culture: ["scene_culture", "teahouse", "cutaway_cafe", "campus", "scene_culture"],
  cutaway_dining: ["dining", "cutaway_dining", "cutaway_cafe", "street", "dining"],
  cutaway_cafe: ["teahouse", "cutaway_cafe", "scene_daily", "cutaway_city", "teahouse"],
  cutaway_study: ["campus", "cutaway_study", "scene_work", "teahouse", "campus"],
  cutaway_station: ["transit", "cutaway_station", "scene_travel", "cutaway_city", "transit"],
  cutaway_clinic: ["hospital", "cutaway_clinic", "home", "teahouse", "hospital"],
  cutaway_city: ["street", "cutaway_city", "shopping", "cutaway_cafe", "street"],
};

function hasWholeTerm(text: string, terms: string[]): boolean {
  return terms.some((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[^\\p{L}])${escaped}([^\\p{L}]|$)`, "u");
    return regex.test(text);
  });
}

function detectPrimarySceneKey(passage: ListeningPassage): SceneKey {
  const titleTopic = `${passage.topic} ${passage.title} ${passage.summaryVi}`.toLowerCase();

  if (
    hasWholeTerm(titleTopic, [
      "bệnh viện",
      "cảm lạnh",
      "sức khỏe",
      "bác sĩ",
      "phòng khám",
      "uống thuốc",
    ])
  ) {
    return "hospital";
  }

  if (
    hasWholeTerm(titleTopic, [
      "mua sắm",
      "cửa hàng",
      "đơn hàng",
      "siêu thị",
      "quần áo",
      "giá cả",
      "thương mại điện tử",
    ])
  ) {
    return "shopping";
  }

  if (hasWholeTerm(titleTopic, ["trà", "cà phê", "quán nước", "trà đạo", "tâm sự"])) {
    return "teahouse";
  }

  if (
    hasWholeTerm(titleTopic, [
      "thời tiết",
      "chạy bộ",
      "dã ngoại",
      "cắm trại",
      "công viên",
      "thể thao",
      "môi trường",
    ])
  ) {
    return "park";
  }

  if (
    hasWholeTerm(titleTopic, [
      "gia đình",
      "ở nhà",
      "mẹ",
      "bố",
      "sinh nhật",
      "thú cưng",
      "nấu ăn",
      "bữa cơm",
      "thuê nhà",
      "chung cư",
      "hàng xóm",
    ])
  ) {
    return "home";
  }

  if (
    hasWholeTerm(titleTopic, [
      "ẩm thực",
      "nhà hàng",
      "gọi món",
      "ăn trưa",
      "tứ xuyên",
      "món ăn",
      "bữa tối",
    ])
  ) {
    return "dining";
  }

  if (
    hasWholeTerm(titleTopic, [
      "tàu hỏa",
      "ga tàu",
      "sân bay",
      "máy bay",
      "du lịch",
      "đặt vé",
      "hành trình",
      "tàu điện ngầm",
    ])
  ) {
    return "transit";
  }

  if (
    hasWholeTerm(titleTopic, [
      "trường học",
      "đại học",
      "học tập",
      "tự học",
      "đọc sách",
      "chữ hán",
      "giáo viên",
      "giáo dục",
      "sách giấy",
      "ngôn ngữ học",
      "văn học",
    ])
  ) {
    return "campus";
  }

  if (
    hasWholeTerm(titleTopic, [
      "công sở",
      "công việc",
      "việc làm",
      "phỏng vấn",
      "thực tập",
      "nghề nghiệp",
      "kinh tế",
      "công nghệ",
      "trí tuệ nhân tạo",
      "thuật toán",
      "giấc ngủ trưa",
    ])
  ) {
    return "office";
  }

  if (
    hasWholeTerm(titleTopic, [
      "xe đạp",
      "lạc đường",
      "hỏi đường",
      "tình nguyện",
      "đô thị",
      "xem phim",
    ])
  ) {
    return "street";
  }

  if (hasWholeTerm(titleTopic, ["văn hóa", "lịch sử", "truyền thống", "lễ hội", "tết"])) {
    return "scene_culture";
  }

  return "scene_daily";
}

function detectSentenceSceneOverride(
  sentence?: { hanzi: string; meaning: string; speaker?: string }
): SceneKey | null {
  if (!sentence) return null;
  const line = `${sentence.hanzi} ${sentence.meaning}`.toLowerCase();
  if (/(药|处方|挂号|体检|发烧|头疼|咳嗽|uống thuốc|khám bệnh|đơn thuốc)/.test(line)) {
    return "cutaway_clinic";
  }
  if (/(医院|医生|护士|生病|感冒|看病|药店|bệnh viện|bác sĩ|phòng khám)/.test(line)) {
    return "hospital";
  }
  if (/(点菜|菜单|菜|好吃|味道|饺子|面条|米饭|gọi món|thực đơn|món ăn|vị)/.test(line)) {
    return "cutaway_dining";
  }
  if (/(餐厅|饭馆|晚饭|午饭|nhà hàng|bữa tối|bữa trưa)/.test(line)) {
    return "dining";
  }
  if (/(茶|咖啡|奶茶|杯|uống trà|cà phê|trà sữa)/.test(line)) {
    return "cutaway_cafe";
  }
  if (/(茶馆|咖啡馆|咖啡店|quán trà|quán cà phê)/.test(line)) {
    return "teahouse";
  }
  if (/(火车票|机票|检票|站台|航班|时刻|vé tàu|vé máy bay|cổng soát|giờ bay)/.test(line)) {
    return "cutaway_station";
  }
  if (/(火车|高铁|机场|登机|火车站|地铁|sân bay|ga tàu|tàu điện)/.test(line)) {
    return "transit";
  }
  if (/(作业|笔记|复习|考试|练习|书|词典|bài tập|ghi chép|ôn tập|sách|từ vựng)/.test(line)) {
    return "cutaway_study";
  }
  if (/(图书馆|教室|自习|上课|校园|老师|同学|trường|lớp học|thư viện)/.test(line)) {
    return "campus";
  }
  if (/(晚上|夜景|路灯|下班|逛街|buổi tối|phố|tan làm|lên đèn)/.test(line)) {
    return "cutaway_city";
  }
  if (/(商店|超市|商场|买东西|买衣服|试穿|打折|收银|尺码|价格|cửa hàng|siêu thị|mua sắm|quần áo)/.test(line)) {
    return "shopping";
  }
  if (/(公园|跑步|散步|露营|野餐|运动|天气|爬山|công viên|chạy bộ|dã ngoại|thời tiết)/.test(line)) {
    return "park";
  }
  if (/(办公室|会议室|面试|职场|公司|加班|văn phòng|công ty|phỏng vấn|họp)/.test(line)) {
    return "office";
  }
  if (/(街道|红绿灯|问路|公交|自行车|hỏi đường|lạc đường|ngã tư)/.test(line)) {
    return "street";
  }
  if (/(客厅|厨房|卧室|房间|在家|gia đình|ở nhà|phòng khách)/.test(line)) {
    return "home";
  }
  return null;
}

function inferActionCue(
  passage: ListeningPassage,
  fallbackCue: string,
  sent?: { hanzi: string; meaning: string; speaker?: string }
): string {
  const isDialogue = passage.format === "dialogue";
  if (!sent) return fallbackCue;
  const text = `${sent.hanzi} ${sent.meaning}`.toLowerCase();
  if (/(你好|早上好|好久不见|请问|xin chào|chào)/.test(text)) {
    return isDialogue
      ? `${sent.speaker || "Nhân vật"} mở đầu cuộc trò chuyện`
      : "Lời chào mở đầu bài chia sẻ";
  }
  if (/(多少钱|打折|便宜|贵|试穿|尺码|刷卡|支付|giá|bao nhiêu tiền|thử|thanh toán)/.test(text)) {
    return "Hỏi giá, chọn mẫu & trao đổi thanh toán";
  }
  if (/(点菜|菜单|喝茶|咖啡|辣|好吃|味道|gọi món|thực đơn|vị)/.test(text)) {
    return "Xem thực đơn & trao đổi hương vị món ăn";
  }
  if (/(发烧|头疼|咳嗽|吃药|检查|挂号|休息|sốt|đau|thuốc|khám)/.test(text)) {
    return "Hỏi thăm triệu chứng & tư vấn chăm sóc";
  }
  if (/(几点|火车|航班|检票|站台|机票|chuyến|giờ|vé|sân ga)/.test(text)) {
    return "Kiểm tra giờ giấc & thông tin chuyến đi";
  }
  if (/(谢谢|再见|不客气|没关系|cảm ơn|tạm biệt)/.test(text)) {
    return "Cảm ơn và khép lại tình huống tự nhiên";
  }
  if (sent.meaning.includes("?")) {
    return isDialogue
      ? `${sent.speaker || "Nhân vật"} đặt câu hỏi trao đổi`
      : "Đặt câu hỏi gợi mở vấn đề";
  }
  return fallbackCue;
}

function buildVideoStoryboard(passage: ListeningPassage): StoryShot[] {
  const sentences = passage.sentences || [];
  if (sentences.length === 0) {
    const primaryKey = detectPrimarySceneKey(passage);
    const meta = SCENE_CATALOG[primaryKey];
    return [
      {
        id: `${passage.id}-seg-0`,
        sceneKey: primaryKey,
        src: meta.src,
        label: meta.label,
        shotLabel: "Mở đầu",
        cueVi: meta.defaultCue,
        motionClass: MOTION_PRESETS[0],
        startIndex: 0,
        endIndex: 0,
      },
    ];
  }

  const primaryKey = detectPrimarySceneKey(passage);
  const arc = STORY_ARCS[primaryKey] || STORY_ARCS.scene_daily;
  const segmentCount = Math.min(5, Math.max(2, Math.ceil(sentences.length / 3)));
  const stageTitles = ["Mở đầu", "Góc nhìn", "Chi tiết", "Cao trào", "Kết thúc"];
  const shots: StoryShot[] = [];

  for (let i = 0; i < segmentCount; i++) {
    const startIndex = Math.floor((i * sentences.length) / segmentCount);
    const endIndex = Math.max(
      startIndex,
      Math.floor(((i + 1) * sentences.length) / segmentCount) - 1
    );

    // Check whether a sentence inside this chunk evokes a specific cutaway scene
    let chosenKey: SceneKey = arc[i % arc.length];
    if (i > 0) {
      for (let sIdx = startIndex; sIdx <= endIndex; sIdx++) {
        const override = detectSentenceSceneOverride(sentences[sIdx]);
        if (override && override !== shots[i - 1]?.sceneKey) {
          chosenKey = override;
          break;
        }
      }
    }
    if (i > 0 && chosenKey === shots[i - 1].sceneKey) {
      chosenKey = arc[(i + 1) % arc.length];
    }

    const meta = SCENE_CATALOG[chosenKey];
    shots.push({
      id: `${passage.id}-seg-${i}`,
      sceneKey: chosenKey,
      src: meta.src,
      label: meta.label,
      shotLabel: `Cảnh ${i + 1} · ${stageTitles[i] || "Chuyển cảnh"}`,
      cueVi: inferActionCue(passage, meta.defaultCue, sentences[startIndex]),
      motionClass: MOTION_PRESETS[i % MOTION_PRESETS.length],
      startIndex,
      endIndex,
    });
  }

  return shots;
}

function resolveSentenceShot(
  passage: ListeningPassage,
  sentenceIndex: number,
  storyboard: StoryShot[]
): StoryShot {
  const sentence = passage.sentences[sentenceIndex];
  const baseShot =
    storyboard.find(
      (shot) => sentenceIndex >= shot.startIndex && sentenceIndex <= shot.endIndex
    ) || storyboard[0];

  const overrideKey = detectSentenceSceneOverride(sentence);
  const useKey = overrideKey || baseShot.sceneKey;
  const meta = SCENE_CATALOG[useKey];
  const motionClass = MOTION_PRESETS[sentenceIndex % MOTION_PRESETS.length];

  return {
    ...baseShot,
    id: `${baseShot.id}-s${sentenceIndex}-${useKey}`,
    sceneKey: useKey,
    src: meta.src,
    label: meta.label,
    cueVi: inferActionCue(passage, meta.defaultCue, sentence),
    motionClass,
  };
}

interface ListeningPracticeModuleProps {
  levelFilter: HSKLevel | "all";
  isLevelLocked?: boolean;
  maxUnlockedLevel?: HSKLevel;
  formatFilter: ListeningFormatFilter;
  customPassages: ListeningPassage[];
  latestAiPassageId?: string;
  listenedTrackIds: string[];
  onTrackListened: (trackId: string) => void;
}

export default function ListeningPracticeModule({
  levelFilter,
  isLevelLocked = false,
  maxUnlockedLevel = 9,
  formatFilter,
  customPassages,
  latestAiPassageId,
  listenedTrackIds,
  onTrackListened,
}: ListeningPracticeModuleProps) {
  const theme = useActiveAchievementTheme();
  const [searchQuery, setSearchQuery] = useState("");

  const [bestQuizScores, setBestQuizScores] = useState<Record<string, number>>(() => {
    try {
      const raw = getUserStorageItem(STORAGE_LISTENING_SCORES_KEY);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  // Selected passage
  const [selectedId, setSelectedId] = useState<string>("");

  // Player state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState(0);
  const [sentenceElapsedSec, setSentenceElapsedSec] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [loopSentence, setLoopSentence] = useState(false);
  const [voiceId, setVoiceId] = useState<VoiceProfileId>(() => getSelectedVoiceId());
  const [measuredDurations, setMeasuredDurations] = useState<Record<string, number>>({});
  const [ttsNotice, setTtsNotice] = useState<string | null>(() => getTtsNotice());
  const [silentAudioWarning, setSilentAudioWarning] = useState<string | null>(null);
  const [silentReadMode, setSilentReadMode] = useState(false);

  // Studio display & tabs
  const [subtitleMode, setSubtitleMode] = useState<SubtitleVisibility>("hanzi_pinyin");
  const [studioTab, setStudioTab] = useState<StudioTab>("quiz");
  const [showVideoStage, setShowVideoStage] = useState(true);
  const [isTheaterMode, setIsTheaterMode] = useState(false);

  // Comprehension quiz state (keyed by passageId -> questionId -> selected option index)
  const [quizAnswers, setQuizAnswers] = useState<Record<string, Record<string, number>>>({});
  const [quizSubmittedMap, setQuizSubmittedMap] = useState<Record<string, boolean>>({});

  // Dictation drill state
  const [dictationIndex, setDictationIndex] = useState(0);
  const [dictationInput, setDictationInput] = useState("");
  const [dictationResult, setDictationResult] = useState<{
    isCorrect: boolean;
    message: string;
  } | null>(null);

  // Refs for clean async playback loop
  const studioRef = useRef<HTMLDivElement | null>(null);
  const nativeAudioRef = useRef<HTMLAudioElement | null>(null);
  const nativeClipEndSecRef = useRef<number | null>(null);
  const pendingSeekSecRef = useRef<number | null>(null);
  const [nativeCurrentTimeSec, setNativeCurrentTimeSec] = useState(0);
  const [nativeDurationSec, setNativeDurationSec] = useState(0);
  const playbackRunIdRef = useRef(0);
  const activeControllerRef = useRef<SentencePlaybackController | null>(null);
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const loopSentenceRef = useRef(loopSentence);
  loopSentenceRef.current = loopSentence;
  const voiceIdRef = useRef(voiceId);
  voiceIdRef.current = voiceId;
  const silentReadModeRef = useRef(silentReadMode);
  silentReadModeRef.current = silentReadMode;

  useEffect(() => {
    const unsubVoice = subscribeVoiceChange((v) => setVoiceId(v));
    const unsubNotice = subscribeTtsNotice((notice) => setTtsNotice(notice));
    return () => {
      unsubVoice();
      unsubNotice();
    };
  }, []);

  useEffect(() => {
    if (latestAiPassageId) {
      setSelectedId(latestAiPassageId);
    }
  }, [latestAiPassageId]);

  useEffect(() => {
    setUserStorageItem(
      STORAGE_LISTENING_SCORES_KEY,
      JSON.stringify(bestQuizScores)
    );
  }, [bestQuizScores]);

  const allPassages = useMemo(
    () => [...customPassages, ...LISTENING_PASSAGES],
    [customPassages]
  );

  const filteredPassages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPassages.filter((p) => {
      if (levelFilter !== "all" && p.level !== levelFilter) return false;
      if (formatFilter !== "all" && p.format !== formatFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.topic.toLowerCase().includes(q) ||
        p.summaryVi.toLowerCase().includes(q)
      );
    });
  }, [allPassages, levelFilter, formatFilter, searchQuery]);

  const activePassage = useMemo(() => {
    return (
      filteredPassages.find((p) => p.id === selectedId) ||
      filteredPassages[0] ||
      allPassages[0]
    );
  }, [filteredPassages, selectedId, allPassages]);

  useEffect(() => {
    if (activePassage && activePassage.id !== selectedId) {
      setSelectedId(activePassage.id);
    }
  }, [activePassage, selectedId]);

  const stopPlaybackEngine = useCallback(() => {
    playbackRunIdRef.current += 1;
    nativeClipEndSecRef.current = null;
    pendingSeekSecRef.current = null;
    if (pauseTimerRef.current) {
      clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (activeControllerRef.current) {
      activeControllerRef.current.stop();
      activeControllerRef.current = null;
    }
    if (nativeAudioRef.current) {
      nativeAudioRef.current.pause();
    }
    stopChineseSpeech();
    setIsPlaying(false);
    setSentenceElapsedSec(0);
  }, []);

  const hasNativeAudio = Boolean(activePassage?.audioUrl);
  const nativeSliceStartSec = activePassage?.audioStartSec ?? 0;
  const nativeSliceEndSec =
    activePassage?.audioEndSec !== undefined
      ? activePassage.audioEndSec
      : nativeDurationSec > 0
        ? nativeDurationSec
        : activePassage?.audioDurationSec ?? 0;

  const activeLocked = Boolean(
    isLevelLocked || (activePassage && activePassage.level > maxUnlockedLevel)
  );

  // Stop playback when switching passage or unmounting or locked
  useEffect(() => {
    stopPlaybackEngine();
    setSilentAudioWarning(null);
    setSilentReadMode(false);
    silentReadModeRef.current = false;
    setCurrentSentenceIndex(0);
    const sliceStart = activePassage?.audioStartSec ?? 0;
    setNativeCurrentTimeSec(sliceStart);
    setNativeDurationSec(activePassage?.audioDurationSec || 0);
    if (nativeAudioRef.current) {
      if (nativeAudioRef.current.readyState >= 1) {
        nativeAudioRef.current.currentTime = sliceStart;
      } else {
        pendingSeekSecRef.current = sliceStart;
      }
    }
    setDictationIndex(0);
    setDictationInput("");
    setDictationResult(null);
  }, [
    activePassage?.id,
    activePassage?.audioStartSec,
    activePassage?.audioEndSec,
    activePassage?.audioDurationSec,
    stopPlaybackEngine,
  ]);

  useEffect(() => {
    if (activeLocked) {
      stopPlaybackEngine();
    }
  }, [activeLocked, stopPlaybackEngine]);

  useEffect(() => {
    const handleHide = () => {
      stopPlaybackEngine();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        stopPlaybackEngine();
      }
    };
    window.addEventListener("pagehide", handleHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", handleHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      playbackRunIdRef.current += 1;
      nativeClipEndSecRef.current = null;
      pendingSeekSecRef.current = null;
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
      if (activeControllerRef.current) activeControllerRef.current.stop();
      if (nativeAudioRef.current) {
        nativeAudioRef.current.pause();
      }
      stopChineseSpeech();
    };
  }, [stopPlaybackEngine]);

  const resolveVoiceForSentence = useCallback(
    (passage: ListeningPassage, index: number): VoiceProfileId => {
      const sentence = passage.sentences[index];
      if (passage.format === "dialogue" && sentence?.speakerGender) {
        if (sentence.speakerGender === "male") {
          return voiceIdRef.current.startsWith("male_")
            ? voiceIdRef.current
            : "male_warm";
        }
        return voiceIdRef.current.startsWith("male_")
          ? "female_gentle"
          : voiceIdRef.current;
      }
      return voiceIdRef.current;
    },
    []
  );

  const playFromIndex = useCallback(
    (passage: ListeningPassage, startIndex: number) => {
      if (
        !passage ||
        passage.sentences.length === 0 ||
        isLevelLocked ||
        passage.level > maxUnlockedLevel
      ) {
        return;
      }

      // Cancel any running playback loop cleanly
      playbackRunIdRef.current += 1;
      const runId = playbackRunIdRef.current;
      if (pauseTimerRef.current) {
        clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = null;
      }
      if (activeControllerRef.current) {
        activeControllerRef.current.stop();
        activeControllerRef.current = null;
      }

      const safeIdx = Math.max(
        0,
        Math.min(startIndex, passage.sentences.length - 1)
      );
      setSilentAudioWarning(null);
      setIsPlaying(true);
      setCurrentSentenceIndex(safeIdx);
      setSentenceElapsedSec(0);

      const step = async (idx: number) => {
        if (playbackRunIdRef.current !== runId) return;
        const sentence = passage.sentences[idx];
        if (!sentence) {
          setIsPlaying(false);
          setSentenceElapsedSec(0);
          return;
        }

        setCurrentSentenceIndex(idx);
        setSentenceElapsedSec(0);

        const sentenceVoice = resolveVoiceForSentence(passage, idx);

        // Background prefetch next sentence when AI TTS is active
        const nextSentence = passage.sentences[idx + 1];
        if (nextSentence && isAiTtsAvailable()) {
          const nextVoice = resolveVoiceForSentence(passage, idx + 1);
          void fetchChineseTtsBase64(nextSentence.hanzi, nextVoice);
        }

        const outcomeHolder: { value: SentencePlaybackResult | null } = {
          value: null,
        };
        if (!silentReadModeRef.current) {
          const ctrl = playChineseSentenceAsync({
            text: sentence.hanzi,
            rate: playbackRateRef.current,
            voiceId: sentenceVoice,
            onDuration: (durSec) => {
              if (playbackRunIdRef.current !== runId) return;
              setMeasuredDurations((prev) => {
                if (prev[sentence.id] === durSec) return prev;
                return { ...prev, [sentence.id]: durSec };
              });
            },
            onTimeUpdate: (currSec) => {
              if (playbackRunIdRef.current !== runId) return;
              setSentenceElapsedSec(currSec);
            },
            onPlaybackResult: (res) => {
              outcomeHolder.value = res;
              if (res.played && playbackRunIdRef.current === runId) {
                setSilentAudioWarning(null);
              }
            },
          });
          activeControllerRef.current = ctrl;

          await ctrl.finished;
          if (activeControllerRef.current === ctrl) {
            activeControllerRef.current = null;
          }
          if (playbackRunIdRef.current !== runId) return;

          if (outcomeHolder.value && !outcomeHolder.value.played) {
            setIsPlaying(false);
            setSentenceElapsedSec(0);
            setSilentAudioWarning(
              "Không thể phát tiếng bài nghe: giọng AI Free Tier đang tạm hết hạn mức và trình duyệt/khung xem trước hiện tại chưa phát được giọng đọc tiếng Trung."
            );
            return;
          }
        } else {
          // Explicit silent paced-subtitle reading mode when no TTS voice is available
          const estSec = estimateSentenceDurationSec(
            sentence,
            playbackRateRef.current,
            passage.format === "dialogue"
          );
          const startedAt = Date.now();
          await new Promise<void>((resolve) => {
            const tickTimer = setInterval(() => {
              if (playbackRunIdRef.current !== runId) {
                clearInterval(tickTimer);
                resolve();
                return;
              }
              const elapsed = (Date.now() - startedAt) / 1000;
              setSentenceElapsedSec(Math.min(elapsed, estSec));
              if (elapsed >= estSec) {
                clearInterval(tickTimer);
                resolve();
              }
            }, 150);
          });
          if (playbackRunIdRef.current !== runId) return;
        }

        const basePause =
          passage.format === "dialogue"
            ? DIALOGUE_TURN_PAUSE_MS
            : INTER_SENTENCE_PAUSE_MS;
        const scaledPause = Math.round(
          basePause / Math.max(0.7, playbackRateRef.current)
        );

        await new Promise<void>((resolve) => {
          pauseTimerRef.current = setTimeout(() => {
            pauseTimerRef.current = null;
            resolve();
          }, scaledPause);
        });

        if (playbackRunIdRef.current !== runId) return;

        if (loopSentenceRef.current) {
          void step(idx);
          return;
        }

        if (idx + 1 < passage.sentences.length) {
          void step(idx + 1);
        } else {
          setIsPlaying(false);
          setSentenceElapsedSec(0);
          onTrackListened(passage.id);
        }
      };

      void step(safeIdx);
    },
    [isLevelLocked, maxUnlockedLevel, onTrackListened, resolveVoiceForSentence]
  );

  const seekAndPlayNative = useCallback(
    (sec: number, autoPlay: boolean, clipEndSec: number | null = null) => {
      const audio = nativeAudioRef.current;
      if (!audio || !activePassage?.audioUrl || activeLocked) return;
      stopChineseSpeech();
      nativeClipEndSecRef.current = clipEndSec;
      const safeSec = Math.max(0, sec);
      audio.playbackRate = playbackRateRef.current;
      if (audio.readyState >= 1) {
        audio.currentTime = safeSec;
        setNativeCurrentTimeSec(safeSec);
      } else {
        pendingSeekSecRef.current = safeSec;
        setNativeCurrentTimeSec(safeSec);
      }
      if (autoPlay) {
        void audio
          .play()
          .then(() => {
            setIsPlaying(true);
            setSilentAudioWarning(null);
          })
          .catch(() => {
            setIsPlaying(false);
          });
      } else {
        audio.pause();
        setIsPlaying(false);
      }
    },
    [activePassage?.audioUrl, activeLocked]
  );

  const handleTogglePlay = () => {
    if (!activePassage || activeLocked) return;
    if (hasNativeAudio) {
      const audio = nativeAudioRef.current;
      if (!audio) return;
      if (isPlaying) {
        audio.pause();
        nativeClipEndSecRef.current = null;
        setIsPlaying(false);
      } else {
        stopChineseSpeech();
        nativeClipEndSecRef.current = null;
        audio.playbackRate = playbackRateRef.current;
        const atSliceEnd =
          nativeSliceEndSec > nativeSliceStartSec &&
          audio.currentTime >= nativeSliceEndSec - 0.25;
        const beforeSliceStart = audio.currentTime < nativeSliceStartSec - 0.1;
        if (atSliceEnd || beforeSliceStart) {
          if (audio.readyState >= 1) {
            audio.currentTime = nativeSliceStartSec;
            setNativeCurrentTimeSec(nativeSliceStartSec);
          } else {
            pendingSeekSecRef.current = nativeSliceStartSec;
            setNativeCurrentTimeSec(nativeSliceStartSec);
          }
        }
        void audio
          .play()
          .then(() => {
            setIsPlaying(true);
            setSilentAudioWarning(null);
          })
          .catch(() => {
            setIsPlaying(false);
          });
      }
      return;
    }
    if (isPlaying) {
      stopPlaybackEngine();
    } else {
      unlockChineseAudio();
      playFromIndex(activePassage, currentSentenceIndex);
    }
  };

  const handleJumpToSentence = (idx: number, autoPlay = true) => {
    if (!activePassage || activeLocked) return;
    const clamped = Math.max(
      0,
      Math.min(idx, activePassage.sentences.length - 1)
    );
    if (hasNativeAudio) {
      const target = activePassage.sentences[clamped];
      setCurrentSentenceIndex(clamped);
      seekAndPlayNative(target?.startSec ?? 0, autoPlay, null);
      return;
    }
    if (autoPlay) {
      unlockChineseAudio();
      playFromIndex(activePassage, clamped);
    } else {
      stopPlaybackEngine();
      setCurrentSentenceIndex(clamped);
    }
  };

  const handleChangeSpeed = (newRate: number) => {
    setPlaybackRate(newRate);
    playbackRateRef.current = newRate;
    if (hasNativeAudio) {
      if (nativeAudioRef.current) {
        nativeAudioRef.current.playbackRate = newRate;
      }
      return;
    }
    if (isPlaying && activePassage) {
      playFromIndex(activePassage, currentSentenceIndex);
    }
  };

  const handleChangeVoice = (newVoice: VoiceProfileId) => {
    setVoiceId(newVoice);
    voiceIdRef.current = newVoice;
    setSelectedVoiceId(newVoice);
    if (!hasNativeAudio && isPlaying && activePassage) {
      playFromIndex(activePassage, currentSentenceIndex);
    }
  };

  // Cumulative start timestamps for every sentence in activePassage
  const sentenceOffsets = useMemo(() => {
    if (!activePassage) return [];
    if (activePassage.audioUrl) {
      return activePassage.sentences.map((s) => s.startSec ?? 0);
    }
    const isDialogue = activePassage.format === "dialogue";
    const offsets: number[] = [];
    let acc = 0;
    for (const s of activePassage.sentences) {
      offsets.push(acc);
      const dur =
        measuredDurations[s.id] ||
        estimateSentenceDurationSec(s, playbackRate, isDialogue);
      acc += dur;
    }
    return offsets;
  }, [activePassage, measuredDurations, playbackRate]);

  const totalDurationSec = useMemo(() => {
    if (!activePassage) return 0;
    if (activePassage.audioUrl) {
      if (
        activePassage.audioEndSec !== undefined &&
        activePassage.audioEndSec > (activePassage.audioStartSec ?? 0)
      ) {
        return Math.round(
          activePassage.audioEndSec - (activePassage.audioStartSec ?? 0)
        );
      }
      return Math.round(
        nativeDurationSec || activePassage.audioDurationSec || 0
      );
    }
    return estimatePassageDurationSec(
      activePassage,
      playbackRate,
      measuredDurations
    );
  }, [activePassage, playbackRate, measuredDurations, nativeDurationSec]);

  const totalElapsedSec = useMemo(() => {
    if (hasNativeAudio) {
      return Math.min(
        totalDurationSec,
        Math.max(0, Math.floor(nativeCurrentTimeSec - nativeSliceStartSec))
      );
    }
    const offset = sentenceOffsets[currentSentenceIndex] || 0;
    return Math.min(totalDurationSec, Math.round(offset + sentenceElapsedSec));
  }, [
    hasNativeAudio,
    nativeCurrentTimeSec,
    nativeSliceStartSec,
    sentenceOffsets,
    currentSentenceIndex,
    sentenceElapsedSec,
    totalDurationSec,
  ]);

  const progressPct =
    totalDurationSec > 0
      ? Math.min(100, Math.round((totalElapsedSec / totalDurationSec) * 100))
      : 0;

  const totalHanziCount = useMemo(() => {
    if (!activePassage) return 0;
    return activePassage.sentences.reduce(
      (acc, s) => acc + countHanziInText(s.hanzi),
      0
    );
  }, [activePassage]);

  // Quiz handlers
  const activeAnswers = activePassage
    ? quizAnswers[activePassage.id] || {}
    : {};
  const isQuizSubmitted = activePassage
    ? Boolean(quizSubmittedMap[activePassage.id])
    : false;

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (!activePassage || isQuizSubmitted || activeLocked) return;
    setQuizAnswers((prev) => ({
      ...prev,
      [activePassage.id]: {
        ...(prev[activePassage.id] || {}),
        [questionId]: optionIdx,
      },
    }));
  };

  const handleSubmitQuiz = () => {
    if (!activePassage || activeLocked) return;
    setQuizSubmittedMap((prev) => ({ ...prev, [activePassage.id]: true }));

    const total = activePassage.questions.length;
    const correct = activePassage.questions.reduce((sum, q) => {
      return sum + (activeAnswers[q.id] === q.correctIndex ? 1 : 0);
    }, 0);
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

    setBestQuizScores((prev) => ({
      ...prev,
      [activePassage.id]: Math.max(prev[activePassage.id] || 0, pct),
    }));
    if (pct >= 60) {
      onTrackListened(activePassage.id);
    }
  };

  const handleResetQuiz = () => {
    if (!activePassage || activeLocked) return;
    setQuizSubmittedMap((prev) => ({ ...prev, [activePassage.id]: false }));
    setQuizAnswers((prev) => ({ ...prev, [activePassage.id]: {} }));
  };

  // Dictation check
  const dictationSentence =
    activePassage?.sentences[dictationIndex] || activePassage?.sentences[0];

  const handleCheckDictation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dictationSentence || activeLocked) return;
    const raw = dictationInput.trim();
    if (!raw) return;

    const hasHanzi = /[\u4e00-\u9fff\u3400-\u4dbf]/.test(raw);
    if (hasHanzi) {
      const ok = normalizeHanzi(raw) === normalizeHanzi(dictationSentence.hanzi);
      setDictationResult({
        isCorrect: ok,
        message: ok
          ? "Chính xác hoàn toàn từng chữ Hán!"
          : `Chưa khớp hết. Câu chuẩn là: ${dictationSentence.hanzi}`,
      });
    } else {
      const pMatch = checkPinyinMatch(raw, dictationSentence.pinyin);
      if (pMatch === "exact") {
        setDictationResult({
          isCorrect: true,
          message: "Pinyin và thanh điệu chuẩn xác!",
        });
      } else if (pMatch === "tone_mismatch") {
        setDictationResult({
          isCorrect: false,
          message: `Đúng âm tiết nhưng lệch thanh điệu. Chuẩn là: ${dictationSentence.pinyin}`,
        });
      } else {
        setDictationResult({
          isCorrect: false,
          message: `Chưa khớp. Đáp án chuẩn: ${dictationSentence.hanzi} (${dictationSentence.pinyin})`,
        });
      }
    }
  };

  const activeSentence =
    activePassage?.sentences[currentSentenceIndex] ||
    activePassage?.sentences[0];

  const storyboard = useMemo(
    () => (activePassage ? buildVideoStoryboard(activePassage) : []),
    [activePassage]
  );

  const activeScene = useMemo(
    () =>
      activePassage && storyboard.length > 0
        ? resolveSentenceShot(activePassage, currentSentenceIndex, storyboard)
        : null,
    [activePassage, currentSentenceIndex, storyboard]
  );

  const [prevShot, setPrevShot] = useState<StoryShot | null>(null);
  const [incomingFadeReady, setIncomingFadeReady] = useState(true);
  const lastShotSrcRef = useRef<string | null>(null);
  const lastShotIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeScene) return;
    if (lastShotSrcRef.current && lastShotSrcRef.current !== activeScene.src) {
      setPrevShot({
        ...activeScene,
        id: lastShotIdRef.current || activeScene.id,
        src: lastShotSrcRef.current,
      });
      setIncomingFadeReady(false);
      const raf = requestAnimationFrame(() => {
        setIncomingFadeReady(true);
      });
      const timer = setTimeout(() => {
        setPrevShot(null);
      }, 720);
      lastShotSrcRef.current = activeScene.src;
      lastShotIdRef.current = activeScene.id;
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
      };
    }
    lastShotSrcRef.current = activeScene.src;
    lastShotIdRef.current = activeScene.id;
  }, [activeScene]);

  useEffect(() => {
    if (!isTheaterMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsTheaterMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isTheaterMode]);

  const dialogueSpeakers = useMemo(() => {
    if (!activePassage || activePassage.format !== "dialogue") return [];
    const seen = new Map<
      string,
      { name: string; gender?: "male" | "female" }
    >();
    for (const s of activePassage.sentences) {
      const name = s.speaker?.trim();
      if (name && !seen.has(name)) {
        seen.set(name, { name, gender: s.speakerGender });
        if (seen.size >= 2) break;
      }
    }
    return Array.from(seen.values());
  }, [activePassage]);

  const spotlightVocab =
    activePassage && activePassage.keyVocabulary.length > 0
      ? activePassage.keyVocabulary[
          currentSentenceIndex % activePassage.keyVocabulary.length
        ]
      : null;

  const quizCorrectCount = activePassage
    ? activePassage.questions.reduce(
        (sum, q) => sum + (activeAnswers[q.id] === q.correctIndex ? 1 : 0),
        0
      )
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
      {activePassage?.audioUrl && (
        <audio
          key={activePassage.audioUrl}
          ref={nativeAudioRef}
          src={activePassage.audioUrl}
          preload="metadata"
          className="hidden"
          onLoadedMetadata={(e) => {
            const audio = e.currentTarget;
            if (Number.isFinite(audio.duration) && audio.duration > 0) {
              setNativeDurationSec(audio.duration);
            }
            audio.playbackRate = playbackRateRef.current;
            if (pendingSeekSecRef.current !== null) {
              audio.currentTime = pendingSeekSecRef.current;
              setNativeCurrentTimeSec(pendingSeekSecRef.current);
              pendingSeekSecRef.current = null;
            } else if (
              activePassage.audioStartSec !== undefined &&
              audio.currentTime < activePassage.audioStartSec
            ) {
              audio.currentTime = activePassage.audioStartSec;
              setNativeCurrentTimeSec(activePassage.audioStartSec);
            }
          }}
          onTimeUpdate={(e) => {
            const audio = e.currentTarget;
            if (audio.seeking) return;
            const t = audio.currentTime;
            setNativeCurrentTimeSec(t);

            if (
              nativeClipEndSecRef.current !== null &&
              t >= nativeClipEndSecRef.current
            ) {
              audio.pause();
              nativeClipEndSecRef.current = null;
              setIsPlaying(false);
              return;
            }

            const sents = activePassage.sentences;
            if (loopSentenceRef.current && sents[currentSentenceIndex]) {
              const curr = sents[currentSentenceIndex];
              if (
                curr.endSec !== undefined &&
                t >= curr.endSec &&
                curr.startSec !== undefined
              ) {
                audio.currentTime = curr.startSec;
                setNativeCurrentTimeSec(curr.startSec);
                return;
              }
            }

            if (
              activePassage.audioEndSec !== undefined &&
              t >= activePassage.audioEndSec - 0.05
            ) {
              audio.pause();
              nativeClipEndSecRef.current = null;
              setNativeCurrentTimeSec(activePassage.audioEndSec);
              setIsPlaying(false);
              onTrackListened(activePassage.id);
              return;
            }

            let matched = 0;
            for (let i = 0; i < sents.length; i++) {
              const start = sents[i].startSec;
              if (start !== undefined && t >= start - 0.15) {
                matched = i;
              }
            }
            if (matched !== currentSentenceIndex) {
              setCurrentSentenceIndex(matched);
            }
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onError={() => {
            nativeClipEndSecRef.current = null;
            setIsPlaying(false);
            setSilentAudioWarning(
              "Không tìm thấy tệp âm thanh MP3 gốc trên máy chủ. Vui lòng tải lại file MP3 này để phát trực tiếp."
            );
          }}
          onEnded={() => {
            nativeClipEndSecRef.current = null;
            setIsPlaying(false);
            onTrackListened(activePassage.id);
          }}
        />
      )}
      {/* Left on Desktop / First on Mobile: Listening Library */}
      <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Danh sách bài nghe (≥ 2 phút)
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {filteredPassages.length} bài · {listenedTrackIds.length}/{allPassages.length} xong
            </span>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tiêu đề, chủ đề..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700"
            />
          </div>
        </div>

        {/* Passage List */}
        {filteredPassages.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Không tìm thấy bài nghe phù hợp bộ lọc.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[200px] sm:max-h-[300px] lg:max-h-[560px] overflow-y-auto">
            {filteredPassages.map((passage) => {
              const active = activePassage?.id === passage.id;
              const estSec = estimatePassageDurationSec(passage, 1.0);
              const hanziTotal = passage.sentences.reduce(
                (acc, s) => acc + countHanziInText(s.hanzi),
                0
              );
              const isDone = listenedTrackIds.includes(passage.id);
              const bestScore = bestQuizScores[passage.id];

              return (
                <button
                  key={passage.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(passage.id);
                    if (typeof window !== "undefined" && window.innerWidth < 1024) {
                      studioRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "nearest",
                      });
                    }
                  }}
                  className={`w-full text-left px-4 py-3 sm:py-3.5 border transition-colors cursor-pointer ${
                    active
                      ? `${theme.activeSoftClass} ring-inset rounded-lg`
                      : `border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 ${theme.hoverBorderClass}`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1 text-[11px]">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 min-w-0">
                      <span className={`font-mono-tabular font-semibold shrink-0 ${theme.accentTextClass}`}>
                        HSK {passage.level}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">
                        {passage.audioUrl
                          ? "MP3 gốc"
                          : passage.format === "dialogue"
                            ? "Đối thoại"
                            : "Độc thoại"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-slate-700 dark:text-slate-300 font-medium shrink-0">
                        {formatDurationSeconds(estSec)}
                      </span>
                    </div>
                    {isDone ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span className="font-mono-tabular">
                          {bestScore !== undefined ? `${bestScore}%` : "Đã nghe"}
                        </span>
                      </span>
                    ) : bestScore !== undefined ? (
                      <span className="font-mono-tabular text-amber-700 dark:text-amber-400 font-medium shrink-0">
                        {bestScore}%
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">
                    {passage.title}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    <span className="truncate">{passage.topic}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular shrink-0">
                      {passage.sentences.length} câu · {hanziTotal} chữ
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right on Desktop / Second on Mobile: Listening Studio */}
      {activePassage && (
        <div ref={studioRef} className="lg:col-span-8 space-y-4 sm:space-y-5">
          {/* Audio Player Console */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-4 sm:space-y-5">
            {/* Metadata & Title */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular font-semibold text-red-700 dark:text-red-400">
                    HSK {activePassage.level}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activePassage.format === "dialogue"
                      ? "Hội thoại 2 giọng"
                      : "Độc thoại chuẩn"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activePassage.topic}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular text-slate-700 dark:text-slate-200 font-medium">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {formatDurationSeconds(totalDurationSec)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {totalHanziCount} chữ Hán
                  </span>
                </div>
                <h2 className="text-base sm:text-xl font-bold text-slate-900 dark:text-white text-balance">
                  {activePassage.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  {activePassage.summaryVi}
                </p>
              </div>

              {/* Voice selector / Native MP3 badge + Video toggle */}
              <div className="flex flex-wrap items-end gap-2 shrink-0">
                {hasNativeAudio ? (
                  <div className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-lg whitespace-nowrap">
                    <Headphones className="w-3.5 h-3.5" />
                    <span>{activePassage.audioSourceLabel || "MP3 bản ngữ"}</span>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Giọng đọc chính
                    </label>
                    <select
                      value={voiceId}
                      onChange={(e) =>
                        handleChangeVoice(e.target.value as VoiceProfileId)
                      }
                      className="min-h-[40px] sm:min-h-0 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-red-700 cursor-pointer"
                    >
                      {VOICE_PROFILES.map((vp) => (
                        <option key={vp.id} value={vp.id}>
                          {vp.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowVideoStage((v) => !v)}
                  aria-pressed={showVideoStage}
                  className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    showVideoStage
                      ? "bg-slate-900 dark:bg-slate-700 border-slate-900 dark:border-slate-700 text-white"
                      : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>{showVideoStage ? "Ẩn video" : "Hiện video minh họa"}</span>
                </button>
              </div>
            </div>

            {((!hasNativeAudio && (ttsNotice || silentAudioWarning)) ||
              (hasNativeAudio && silentAudioWarning)) && (
              <div
                role="alert"
                className="flex flex-col gap-2.5 px-3.5 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">
                      {silentAudioWarning || ttsNotice}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {!hasNativeAudio && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setSilentReadMode(false);
                            silentReadModeRef.current = false;
                            setSilentAudioWarning(null);
                            resetAiTtsCooldown();
                            unlockChineseAudio();
                            if (activePassage && !activeLocked) {
                              playFromIndex(activePassage, currentSentenceIndex);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-amber-100 dark:bg-amber-900/60 hover:bg-amber-200 text-amber-900 dark:text-amber-100 rounded-md cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Thử lại AI
                        </button>
                        {typeof window !== "undefined" &&
                          (() => {
                            try {
                              return window.self !== window.top;
                            } catch {
                              return true;
                            }
                          })() && (
                            <a
                              href={typeof window !== "undefined" ? window.location.href : "#"}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 hover:bg-amber-100 rounded-md whitespace-nowrap"
                            >
                              Mở tab mới để nghe
                            </a>
                          )}
                        {silentAudioWarning && !silentReadMode && (
                          <button
                            type="button"
                            onClick={() => {
                              setSilentReadMode(true);
                              silentReadModeRef.current = true;
                              setSilentAudioWarning(null);
                              if (activePassage && !activeLocked) {
                                playFromIndex(activePassage, currentSentenceIndex);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap"
                          >
                            Đọc phụ đề theo nhịp
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSilentAudioWarning(null);
                        dismissTtsNotice();
                      }}
                      aria-label="Đóng thông báo âm thanh"
                      className="p-1 text-amber-700 dark:text-amber-300 hover:text-amber-950 rounded-md cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Synchronized 16:9 Multi-Segment Storyboard Video Stage */}
            {showVideoStage && activeScene && (
              <div className="space-y-2.5">
                <div
                  className={
                    isTheaterMode
                      ? "fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-2.5 sm:p-6"
                      : ""
                  }
                >
                  <div
                    className={`relative aspect-video w-full overflow-hidden bg-slate-950 select-none group ${
                      isTheaterMode
                        ? "max-w-5xl rounded-2xl border border-white/15 shadow-2xl"
                        : "rounded-xl border border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    {/* Outgoing scene layer for smooth 700ms crossfade */}
                    {prevShot && (
                      <ResilientImage
                        key={`prev-${prevShot.id}`}
                        src={prevShot.src}
                        alt={prevShot.label}
                        className="absolute inset-0 w-full h-full object-cover object-center"
                        fallbackTitle={activePassage.title}
                      />
                    )}

                    {/* Active incoming scene layer with rotating Ken Burns motion */}
                    <ResilientImage
                      key={`active-${activeScene.id}`}
                      src={activeScene.src}
                      alt={`Cảnh thực tế: ${activePassage.title}`}
                      className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700 ${
                        incomingFadeReady ? "opacity-100" : "opacity-0"
                      } ${activeScene.motionClass} ${isPlaying ? "" : "video-kb-paused"}`}
                      fallbackTitle={activePassage.title}
                    />

                    {/* Cinematic top & lower-third dark gradient scrims */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-950/10 to-slate-950/90 pointer-events-none"
                    />

                    {/* Top Video HUD */}
                    <div className="absolute top-2 inset-x-2 sm:top-4 sm:inset-x-4 flex items-center justify-between gap-1.5 sm:gap-2 z-10">
                      <div className="inline-flex items-center gap-1 sm:gap-2 text-[10px] sm:text-[11px] text-white/95 bg-slate-950/65 backdrop-blur-sm px-2 sm:px-2.5 py-1 rounded-lg border border-white/15 min-w-0 shrink">
                        <Film className="w-3.5 h-3.5 text-red-400 shrink-0" />
                        <span className="font-semibold text-amber-300 shrink-0">
                          {activeScene.shotLabel}
                        </span>
                        <span className="hidden sm:inline" aria-hidden="true">
                          ·
                        </span>
                        <span className="hidden sm:inline text-white/85 truncate max-w-[240px]">
                          {activeScene.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {spotlightVocab && (
                          <button
                            type="button"
                            disabled={activeLocked}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (activeLocked) return;
                              stopPlaybackEngine();
                              speakChinese(spotlightVocab.hanzi, 0.85, voiceId);
                            }}
                            title={
                              activeLocked
                                ? "Cần mở khóa HSK để nghe"
                                : "Bấm để nghe phát âm từ trọng tâm"
                            }
                            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 text-[10px] sm:text-[11px] bg-slate-950/75 hover:bg-red-800/90 text-white backdrop-blur-sm rounded-lg border border-white/20 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed max-w-[175px] sm:max-w-[230px] min-w-0 shrink-0"
                          >
                            <Volume2 className="w-3 h-3 text-amber-300 shrink-0" />
                            <span className="font-hanzi font-bold shrink-0">
                              {spotlightVocab.hanzi}
                            </span>
                            <span className="text-amber-200 truncate hidden xs:inline sm:inline">
                              {spotlightVocab.meaning}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsTheaterMode((v) => !v);
                          }}
                          aria-label={isTheaterMode ? "Thu nhỏ video" : "Mở rộng toàn màn hình"}
                          title={isTheaterMode ? "Thu nhỏ video" : "Xem lớn"}
                          className="min-w-[34px] min-h-[34px] flex items-center justify-center bg-slate-950/75 hover:bg-slate-800 text-white backdrop-blur-sm rounded-lg border border-white/20 transition-colors cursor-pointer"
                        >
                          {isTheaterMode ? (
                            <Minimize2 className="w-3.5 h-3.5" />
                          ) : (
                            <Maximize2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Clickable Center Stage Overlay (Play / Pause) */}
                    <button
                      type="button"
                      disabled={activeLocked}
                      onClick={handleTogglePlay}
                      aria-label={
                        activeLocked
                          ? "Bài nghe đang khóa"
                          : isPlaying
                            ? "Tạm dừng video nghe"
                            : "Phát video minh họa"
                      }
                      className="absolute inset-0 w-full h-full flex flex-col items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed focus:outline-none"
                    >
                      <span
                        className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-all shadow-lg ${
                          activeLocked
                            ? "bg-slate-950/75 text-amber-300 border border-white/20"
                            : isPlaying
                              ? "bg-slate-950/45 text-white/90 opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100"
                              : "bg-red-700/90 hover:bg-red-700 text-white scale-100"
                        }`}
                      >
                        {activeLocked ? (
                          <Lock className="w-5 h-5 sm:w-6 sm:h-6" />
                        ) : isPlaying ? (
                          <Pause className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
                        ) : (
                          <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current ml-0.5" />
                        )}
                      </span>
                    </button>

                    {/* Lower-third Two-Speaker Focus HUD + Action Cue + Synchronized Subtitles */}
                    <div className="absolute bottom-2 inset-x-2.5 sm:bottom-3.5 sm:inset-x-4 space-y-1.5 sm:space-y-2 z-10 pointer-events-none">
                      {/* Dialogue Two-Speaker Focus Strip */}
                      {activePassage.format === "dialogue" &&
                        dialogueSpeakers.length >= 2 &&
                        activeSentence && (
                          <div className="flex items-center justify-between gap-2">
                            {dialogueSpeakers.map((sp, spIdx) => {
                              const isSpeaking = activeSentence.speaker === sp.name;
                              const initial = sp.name.slice(0, 1).toUpperCase();
                              return (
                                <div
                                  key={sp.name}
                                  className={`inline-flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 rounded-lg border backdrop-blur-sm transition-all ${
                                    isSpeaking
                                      ? "bg-slate-950/85 border-amber-400/80 text-white shadow-sm scale-[1.02]"
                                      : "bg-slate-950/45 border-white/10 text-white/55"
                                  }`}
                                >
                                  <span
                                    className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center text-[10px] sm:text-xs font-bold shrink-0 ${
                                      isSpeaking
                                        ? spIdx === 0
                                          ? "bg-red-600 text-white"
                                          : "bg-amber-500 text-slate-950"
                                        : "bg-white/15 text-white/70"
                                    }`}
                                  >
                                    {initial}
                                  </span>
                                  <span className="text-[10px] sm:text-xs font-semibold truncate max-w-[85px] sm:max-w-[140px]">
                                    {sp.name}
                                  </span>
                                  {isSpeaking && isPlaying && (
                                    <span
                                      className="inline-flex items-end gap-0.5 h-3 ml-0.5"
                                      aria-hidden="true"
                                    >
                                      <span
                                        className="w-0.5 h-2.5 bg-emerald-400 rounded-full video-cadence-bar"
                                        style={{ animationDelay: "0ms" }}
                                      />
                                      <span
                                        className="w-0.5 h-3 bg-emerald-400 rounded-full video-cadence-bar"
                                        style={{ animationDelay: "180ms" }}
                                      />
                                      <span
                                        className="w-0.5 h-2 bg-emerald-400 rounded-full video-cadence-bar"
                                        style={{ animationDelay: "340ms" }}
                                      />
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                      {activeSentence && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-md bg-slate-950/75 backdrop-blur-sm border border-white/15 text-[10px] sm:text-[11px] text-white max-w-[78%]">
                            <span className="font-semibold text-amber-300 shrink-0">
                              {activeSentence.speaker ||
                                (activePassage.format === "dialogue"
                                  ? "Hội thoại"
                                  : "Người đọc")}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-white/80 shrink-0">
                              Câu {currentSentenceIndex + 1}/{activePassage.sentences.length}
                            </span>
                            <span className="hidden sm:inline text-white/75 truncate">
                              — {activeScene.cueVi}
                            </span>
                          </div>

                          <span className="font-mono-tabular text-[10px] sm:text-[11px] text-white/90 bg-slate-950/70 px-2 py-0.5 rounded">
                            {formatDurationSeconds(totalElapsedSec)} /{" "}
                            {formatDurationSeconds(totalDurationSec)}
                          </span>
                        </div>
                      )}

                      {activeSentence && subtitleMode !== "hidden" ? (
                        <div className="bg-slate-950/80 backdrop-blur-sm rounded-lg px-3 sm:px-3.5 py-1.5 sm:py-2 border border-white/10 space-y-0.5 text-center">
                          <p className="font-hanzi text-sm sm:text-xl font-semibold text-white leading-snug line-clamp-2">
                            {activeSentence.hanzi}
                          </p>
                          {(subtitleMode === "hanzi_pinyin" ||
                            subtitleMode === "full") && (
                            <p className="text-[10px] sm:text-xs font-medium text-amber-300 line-clamp-1">
                              {activeSentence.pinyin}
                            </p>
                          )}
                          {subtitleMode === "full" && (
                            <p className="text-[10px] sm:text-xs text-slate-200 line-clamp-2">
                              {activeSentence.meaning}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="bg-slate-950/65 backdrop-blur-sm rounded-lg px-3 py-1.5 text-center text-[11px] text-white/80">
                          Đang ẩn phụ đề trong video (Nghe thuần)
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quick Theater Controls */}
                  {isTheaterMode && (
                    <div className="w-full max-w-5xl mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-white">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={activeLocked || currentSentenceIndex <= 0}
                          onClick={() =>
                            handleJumpToSentence(currentSentenceIndex - 1, isPlaying)
                          }
                          className="min-h-[42px] px-3 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-40 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <SkipBack className="w-4 h-4" />
                          <span>Câu trước</span>
                        </button>
                        <button
                          type="button"
                          disabled={activeLocked}
                          onClick={handleTogglePlay}
                          className="min-h-[42px] px-4 py-2 bg-red-700 hover:bg-red-800 disabled:opacity-40 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {isPlaying ? (
                            <>
                              <Pause className="w-4 h-4 fill-current" />
                              <span>Tạm dừng</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-4 h-4 fill-current" />
                              <span>Phát</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={
                            activeLocked ||
                            currentSentenceIndex >= activePassage.sentences.length - 1
                          }
                          onClick={() =>
                            handleJumpToSentence(currentSentenceIndex + 1, isPlaying)
                          }
                          className="min-h-[42px] px-3 py-2 bg-white/10 hover:bg-white/20 disabled:opacity-40 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Câu sau</span>
                          <SkipForward className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsTheaterMode(false)}
                        className="min-h-[42px] px-3.5 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Minimize2 className="w-4 h-4" />
                        <span>Đóng xem lớn</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Multi-Segment Storyboard Chapter Strip */}
                {storyboard.length > 1 && (
                  <div
                    className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1"
                    aria-label="Các phân cảnh video minh họa"
                  >
                    {storyboard.map((shot) => {
                      const isShotActive =
                        currentSentenceIndex >= shot.startIndex &&
                        currentSentenceIndex <= shot.endIndex;
                      const isShotDone = currentSentenceIndex > shot.endIndex;
                      return (
                        <button
                          key={shot.id}
                          type="button"
                          disabled={activeLocked}
                          onClick={() => handleJumpToSentence(shot.startIndex, true)}
                          className={`group/shot relative shrink-0 w-[138px] sm:w-auto sm:flex-1 sm:min-w-[110px] text-left rounded-lg overflow-hidden border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            isShotActive
                              ? "border-red-600 ring-1 ring-red-600/40 bg-red-50/70 dark:bg-red-950/30"
                              : isShotDone
                                ? "border-emerald-300/70 dark:border-emerald-800/70 bg-slate-50 dark:bg-slate-800/50"
                                : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-700"
                          }`}
                        >
                          <div className="flex items-center gap-2 p-1.5">
                            <div className="relative w-12 h-8 rounded overflow-hidden shrink-0 bg-slate-900">
                              <ResilientImage
                                src={shot.src}
                                alt={shot.shotLabel}
                                className="w-full h-full object-cover"
                                fallbackTitle={shot.shotLabel}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-[10px] font-semibold truncate ${
                                  isShotActive
                                    ? "text-red-700 dark:text-red-400"
                                    : "text-slate-700 dark:text-slate-200"
                                }`}
                              >
                                {shot.shotLabel}
                              </p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                                Câu {shot.startIndex + 1}–{shot.endIndex + 1}
                              </p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Interactive Timeline & Sentence Markers */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-600 dark:text-slate-400">
                <span>
                  Câu {currentSentenceIndex + 1}/{activePassage.sentences.length}
                </span>
                <span>
                  {formatDurationSeconds(totalElapsedSec)} /{" "}
                  {formatDurationSeconds(totalDurationSec)}
                </span>
              </div>

              {/* Progress bar / Interactive MP3 seek bar */}
              {hasNativeAudio ? (
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, totalDurationSec)}
                  step={1}
                  disabled={activeLocked}
                  value={Math.min(totalElapsedSec, Math.max(1, totalDurationSec))}
                  onChange={(e) => {
                    const relSec = Number(e.target.value);
                    seekAndPlayNative(nativeSliceStartSec + relSec, isPlaying, null);
                  }}
                  aria-label="Tua thời gian bài nghe MP3"
                  className="w-full h-2 accent-red-700 cursor-pointer disabled:opacity-50"
                />
              ) : (
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-700 transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}

              {/* Quick clickable sentence segments */}
              <div
                className="flex items-center gap-1 pt-0.5"
                aria-label="Thanh chuyển nhanh từng câu"
              >
                {activePassage.sentences.map((s, idx) => {
                  const isCurrent = idx === currentSentenceIndex;
                  const isPassed = idx < currentSentenceIndex;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={activeLocked}
                      onClick={() => handleJumpToSentence(idx, true)}
                      title={activeLocked ? "Cần mở khóa cấp độ để phát" : `Nhảy tới câu ${idx + 1}`}
                      className={`flex-1 h-2 rounded-sm transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                        isCurrent
                          ? "bg-red-700"
                          : isPassed
                            ? "bg-red-300 dark:bg-red-800 hover:bg-red-400"
                            : "bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600"
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Main Transport Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3 sm:px-4 py-2.5 sm:py-3">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleJumpToSentence(currentSentenceIndex - 1, isPlaying)
                  }
                  disabled={activeLocked || currentSentenceIndex <= 0}
                  aria-label="Câu trước"
                  title="Câu trước"
                  className="min-w-[42px] min-h-[42px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={activeLocked}
                  onClick={handleTogglePlay}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  {activeLocked ? (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Đang khóa</span>
                    </>
                  ) : isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      <span>Tạm dừng</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>
                        {currentSentenceIndex > 0 ? "Nghe tiếp" : "Phát bài nghe"}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleJumpToSentence(currentSentenceIndex + 1, isPlaying)
                  }
                  disabled={
                    activeLocked ||
                    currentSentenceIndex >= activePassage.sentences.length - 1
                  }
                  aria-label="Câu tiếp theo"
                  title="Câu tiếp theo"
                  className="min-w-[42px] min-h-[42px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  disabled={activeLocked}
                  onClick={() => {
                    stopPlaybackEngine();
                    setCurrentSentenceIndex(0);
                    if (hasNativeAudio) {
                      setNativeCurrentTimeSec(0);
                      if (nativeAudioRef.current) {
                        nativeAudioRef.current.currentTime = 0;
                      }
                    }
                  }}
                  aria-label="Phát lại từ đầu"
                  title="Đưa về đầu bài"
                  className="min-w-[42px] min-h-[42px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>

              {/* Speed & Loop controls */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg">
                  {[0.75, 0.9, 1.0, 1.15].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      disabled={activeLocked}
                      onClick={() => handleChangeSpeed(spd)}
                      className={`min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-mono-tabular font-medium rounded-md border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                        playbackRate === spd
                          ? theme.activeSolidClass
                          : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={activeLocked}
                  onClick={() => setLoopSentence((v) => !v)}
                  aria-pressed={loopSentence}
                  className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                    loopSentence
                      ? theme.activeTabClass
                      : `bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 ${theme.hoverBorderClass}`
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>Lặp câu này</span>
                </button>
              </div>
            </div>

            {/* Live Subtitle / Now Playing Stage */}
            {activeSentence && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 space-y-3 bg-white dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Headphones className="w-4 h-4 text-red-700 dark:text-red-400" />
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Câu đang phát ({currentSentenceIndex + 1}/
                      {activePassage.sentences.length})
                    </span>
                    {activeSentence.speaker && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-red-700 dark:text-red-400">
                          {activeSentence.speaker}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Subtitle display toggle */}
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg max-w-full overflow-x-auto no-scrollbar">
                    {(
                      [
                        { id: "hidden", label: "Ẩn chữ" },
                        { id: "hanzi", label: "Chữ Hán" },
                        { id: "hanzi_pinyin", label: "Hán + Pinyin" },
                        { id: "full", label: "Đầy đủ" },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setSubtitleMode(mode.id)}
                        className={`min-h-[36px] sm:min-h-0 px-2.5 sm:px-2 py-1 text-[11px] font-medium rounded-md border cursor-pointer whitespace-nowrap ${
                          subtitleMode === mode.id
                            ? theme.activeTabClass
                            : `border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white ${theme.hoverBorderClass}`
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                {subtitleMode === "hidden" ? (
                  <div className="py-5 text-center space-y-2 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-dashed border-slate-200 dark:border-slate-700">
                    <EyeOff className="w-5 h-5 text-slate-400 mx-auto" />
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Đang bật chế độ nghe thuần không nhìn chữ để luyện phản xạ tai nghe.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubtitleMode("hanzi_pinyin")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Hiện phụ đề câu này
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    <p className="font-hanzi text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white leading-relaxed">
                      {activeSentence.hanzi}
                    </p>
                    {(subtitleMode === "hanzi_pinyin" ||
                      subtitleMode === "full") && (
                      <p className="text-sm font-medium text-red-700 dark:text-red-400 leading-relaxed">
                        {activeSentence.pinyin}
                      </p>
                    )}
                    {subtitleMode === "full" && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 pt-0.5">
                        {activeSentence.meaning}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Workspace Tabs Below Player */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar">
              {(
                [
                  {
                    id: "quiz",
                    label: `Bài tập nghe hiểu (${activePassage.questions.length} câu) & Chính tả`,
                  },
                  {
                    id: "transcript",
                    label: `Nội dung chi tiết (${activePassage.sentences.length} câu)`,
                  },
                  {
                    id: "vocab",
                    label: `Từ vựng trọng tâm (${activePassage.keyVocabulary.length})`,
                  },
                ] as const
              ).map((tab) => {
                const isActive = studioTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStudioTab(tab.id)}
                    className={`relative pb-3 px-2.5 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isActive
                        ? `${theme.accentTextClass} font-semibold`
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {tab.label}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 bottom-0 h-0.5 ${theme.progressBarClass}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: COMPREHENSION QUIZ + DICTATION */}
            {studioTab === "quiz" && (
              <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Phần 1: Trắc nghiệm nghe hiểu
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Nghe toàn bộ đoạn hội thoại/bài đọc và chọn đáp án đúng cho 5 câu hỏi.
                      </p>
                    </div>
                    {isQuizSubmitted && (
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold font-mono-tabular text-red-700 dark:text-red-400">
                          Kết quả: {quizCorrectCount}/
                          {activePassage.questions.length} câu
                        </span>
                        <button
                          type="button"
                          onClick={handleResetQuiz}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Làm lại
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3.5 sm:space-y-4">
                    {activePassage.questions.map((q, qIdx) => {
                      const picked = activeAnswers[q.id];
                      const isCorrect = picked === q.correctIndex;

                      return (
                        <div
                          key={q.id}
                          className="p-3.5 sm:p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3"
                        >
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            <span className="font-mono-tabular text-red-700 dark:text-red-400 mr-1.5">
                              Câu {qIdx + 1}.
                            </span>
                            {q.questionVi}
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, optIdx) => {
                              const selected = picked === optIdx;
                              const isRightOpt = q.correctIndex === optIdx;

                              let btnStyle =
                                `bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 ${theme.hoverBorderClass}`;
                              if (isQuizSubmitted) {
                                if (isRightOpt) {
                                  btnStyle =
                                    "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-900 dark:text-emerald-200 font-semibold";
                                } else if (selected && !isRightOpt) {
                                  btnStyle =
                                    "bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700 text-red-900 dark:text-red-200";
                                }
                              } else if (selected) {
                                btnStyle = `${theme.activeSoftClass} font-semibold`;
                              }

                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  disabled={activeLocked || isQuizSubmitted}
                                  onClick={() =>
                                    handleSelectOption(q.id, optIdx)
                                  }
                                  className={`min-h-[44px] sm:min-h-0 text-left px-3.5 py-3 sm:py-2.5 text-xs sm:text-sm border rounded-lg transition-colors cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed flex items-start gap-2 ${btnStyle}`}
                                >
                                  <span className="font-mono-tabular font-semibold shrink-0">
                                    {String.fromCharCode(65 + optIdx)}.
                                  </span>
                                  <span className="flex-1">{opt}</span>
                                </button>
                              );
                            })}
                          </div>

                          {isQuizSubmitted && (
                            <div
                              className={`p-3 rounded-lg border text-xs space-y-2 ${
                                isCorrect
                                  ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                                  : "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-200"
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                {isCorrect ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                                ) : (
                                  <XCircle className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                                )}
                                <p className="leading-relaxed">
                                  {q.explanationVi}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleJumpToSentence(
                                    q.relatedSentenceIndex,
                                    true
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                              >
                                <Volume2 className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                                Nghe lại câu {q.relatedSentenceIndex + 1} (chứa đáp án)
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {!isQuizSubmitted && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={
                          activeLocked ||
                          Object.keys(activeAnswers).length <
                            activePassage.questions.length
                        }
                        onClick={handleSubmitQuiz}
                        className="w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-slate-900 dark:bg-red-700 hover:bg-slate-800 dark:hover:bg-red-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        {activeLocked && <Lock className="w-3.5 h-3.5" />}
                        <span>
                          {activeLocked
                            ? `Cần mở khóa HSK ${activePassage.level} để làm bài`
                            : `Nộp bài & Chấm điểm (${Object.keys(activeAnswers).length}/${activePassage.questions.length})`}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Section 2: Sentence Dictation Drill */}
                {dictationSentence && (
                  <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          Phần 2: Luyện nghe chép chính tả từng câu
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Bấm nghe câu số {dictationIndex + 1}, sau đó gõ lại chữ Hán hoặc Pinyin có dấu/số thanh điệu.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={dictationIndex <= 0}
                          onClick={() => {
                            setDictationIndex((i) => Math.max(0, i - 1));
                            setDictationInput("");
                            setDictationResult(null);
                          }}
                          className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 rounded-lg cursor-pointer text-slate-700 dark:text-slate-200"
                          aria-label="Câu chính tả trước"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-mono-tabular font-semibold px-2 text-slate-800 dark:text-slate-200">
                          {dictationIndex + 1}/{activePassage.sentences.length}
                        </span>
                        <button
                          type="button"
                          disabled={
                            dictationIndex >= activePassage.sentences.length - 1
                          }
                          onClick={() => {
                            setDictationIndex((i) =>
                              Math.min(activePassage.sentences.length - 1, i + 1)
                            );
                            setDictationInput("");
                            setDictationResult(null);
                          }}
                          className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-2 sm:p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 rounded-lg cursor-pointer text-slate-700 dark:text-slate-200"
                          aria-label="Câu chính tả tiếp"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <form
                      onSubmit={handleCheckDictation}
                      className="flex flex-col sm:flex-row gap-2"
                    >
                      <button
                        type="button"
                        disabled={activeLocked}
                        onClick={() => {
                          if (activeLocked) return;
                          if (
                            hasNativeAudio &&
                            dictationSentence.startSec !== undefined
                          ) {
                            setCurrentSentenceIndex(dictationIndex);
                            seekAndPlayNative(
                              dictationSentence.startSec,
                              true,
                              dictationSentence.endSec ?? null
                            );
                            return;
                          }
                          stopPlaybackEngine();
                          speakChinese(
                            dictationSentence.hanzi,
                            playbackRate,
                            resolveVoiceForSentence(activePassage, dictationIndex)
                          );
                        }}
                        className="min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                        Nghe câu {dictationIndex + 1}
                      </button>

                      <input
                        type="text"
                        disabled={activeLocked}
                        value={dictationInput}
                        onChange={(e) => {
                          setDictationInput(e.target.value);
                          if (dictationResult) setDictationResult(null);
                        }}
                        placeholder={
                          activeLocked
                            ? `Cần qua HSK ${Math.max(1, activePassage.level - 1)} để luyện chép chính tả`
                            : "Gõ lại chữ Hán hoặc Pinyin bạn nghe được..."
                        }
                        className="flex-1 min-w-0 min-h-[42px] sm:min-h-0 px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
                      />

                      <button
                        type="submit"
                        disabled={activeLocked || !dictationInput.trim()}
                        className="min-h-[42px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Kiểm tra
                      </button>
                    </form>

                    {dictationResult && (
                      <div
                        className={`p-3 rounded-lg border text-xs space-y-1 ${
                          dictationResult.isCorrect
                            ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                            : "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200"
                        }`}
                      >
                        <p className="font-medium">{dictationResult.message}</p>
                        <p className="text-slate-600 dark:text-slate-400">
                          Nghĩa: {dictationSentence.meaning}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: INTERACTIVE SYNCED TRANSCRIPT */}
            {studioTab === "transcript" && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[480px] sm:max-h-[560px] overflow-y-auto">
                {activePassage.sentences.map((sentence, idx) => {
                  const isCurrent = idx === currentSentenceIndex;
                  const timestamp = sentenceOffsets[idx] || 0;

                  return (
                    <div
                      key={sentence.id}
                      onClick={() => {
                        if (!activeLocked) handleJumpToSentence(idx, true);
                      }}
                      role="button"
                      tabIndex={activeLocked ? -1 : 0}
                      onKeyDown={(e) => {
                        if (!activeLocked && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          handleJumpToSentence(idx, true);
                        }
                      }}
                      className={`px-4 sm:px-5 py-3.5 sm:py-4 transition-colors flex items-start gap-3 ${
                        activeLocked ? "cursor-default" : "cursor-pointer"
                      } ${
                        isCurrent
                          ? "bg-red-50/70 dark:bg-red-950/35"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <div className="pt-0.5 shrink-0 flex flex-col items-center gap-1 w-10 sm:w-12">
                        <span
                          className={`text-xs font-mono-tabular font-semibold ${
                            isCurrent
                              ? "text-red-700 dark:text-red-400"
                              : "text-slate-400 dark:text-slate-500"
                          }`}
                        >
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span className="text-[11px] font-mono-tabular text-slate-400 dark:text-slate-500">
                          {formatDurationSeconds(timestamp)}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        {sentence.speaker && (
                          <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                            {sentence.speaker}
                          </p>
                        )}
                        <p className="font-hanzi text-base sm:text-lg font-medium text-slate-900 dark:text-white leading-relaxed">
                          {sentence.hanzi}
                        </p>
                        {subtitleMode !== "hidden" &&
                          subtitleMode !== "hanzi" && (
                            <p className="text-xs sm:text-sm text-red-700/90 dark:text-red-400 leading-relaxed">
                              {sentence.pinyin}
                            </p>
                          )}
                        {subtitleMode === "full" && (
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                            {sentence.meaning}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={activeLocked}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!activeLocked) handleJumpToSentence(idx, true);
                        }}
                        aria-label={`Phát từ câu ${idx + 1}`}
                        className={`p-2 rounded-lg shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${
                          isCurrent && isPlaying
                            ? "bg-red-700 text-white"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-red-100 dark:hover:bg-red-950/40 hover:text-red-700 dark:hover:text-red-400"
                        }`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 3: KEY VOCABULARY */}
            {studioTab === "vocab" && (
              <div className="p-4 sm:p-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activePassage.keyVocabulary.map((vocab, idx) => (
                    <div
                      key={`${vocab.hanzi}-${idx}`}
                      className="p-3.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-hanzi text-lg font-bold text-slate-900 dark:text-white">
                            {vocab.hanzi}
                          </span>
                          <span className="text-xs font-medium text-red-700 dark:text-red-400">
                            {vocab.pinyin}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Hán Việt:{" "}
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {vocab.sinoVietnamese}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>{vocab.hskLevel}</span>
                        </p>
                        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 font-medium">
                          {vocab.meaning}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={activeLocked}
                        onClick={() => {
                          if (activeLocked) return;
                          stopPlaybackEngine();
                          speakChinese(vocab.hanzi, 0.85, voiceId);
                        }}
                        aria-label={`Nghe từ ${vocab.hanzi}`}
                        className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-700 rounded-lg cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
