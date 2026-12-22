import type { VocabWord } from "../types/hsk";

export interface KangxiRadical {
  id: number;
  char: string;
  practiceChar?: string;
  displayForms: string[];
  nameVi: string;
  pinyin: string;
  strokes: number;
  meaning: string;
  variantNote?: string;
}

export interface CharRadicalInfo {
  char: string;
  radical: KangxiRadical;
  structNote: string;
}

export const KANGXI_RADICALS: KangxiRadical[] = [
  // 1 nét (1–6)
  { id: 1, char: "一", displayForms: ["一"], nameVi: "Nhất", pinyin: "yī", strokes: 1, meaning: "số một, nét ngang" },
  { id: 2, char: "丨", displayForms: ["丨"], nameVi: "Cổn", pinyin: "gǔn", strokes: 1, meaning: "nét sổ thẳng" },
  { id: 3, char: "丶", displayForms: ["丶"], nameVi: "Chủ", pinyin: "zhǔ", strokes: 1, meaning: "nét chấm" },
  { id: 4, char: "丿", displayForms: ["丿"], nameVi: "Phiệt", pinyin: "piě", strokes: 1, meaning: "nét phẩy" },
  { id: 5, char: "乙", displayForms: ["乙", "乚"], nameVi: "Ất", pinyin: "yǐ", strokes: 1, meaning: "thiên can Ất, nét cong" },
  { id: 6, char: "亅", displayForms: ["亅"], nameVi: "Quyết", pinyin: "jué", strokes: 1, meaning: "nét sổ móc" },

  // 2 nét (7–29)
  { id: 7, char: "二", displayForms: ["二"], nameVi: "Nhị", pinyin: "èr", strokes: 2, meaning: "số hai" },
  { id: 8, char: "亠", displayForms: ["亠"], nameVi: "Đầu", pinyin: "tóu", strokes: 2, meaning: "nóc, phần đầu trên" },
  { id: 9, char: "人", practiceChar: "人", displayForms: ["人", "亻"], nameVi: "Nhân", pinyin: "rén", strokes: 2, meaning: "người (dạng đứng 亻)", variantNote: "Thường viết dạng Nhân đứng 亻 ở bên trái chữ" },
  { id: 10, char: "儿", displayForms: ["儿"], nameVi: "Nhân đi", pinyin: "ér", strokes: 2, meaning: "trẻ em, đôi chân đi" },
  { id: 11, char: "入", displayForms: ["入"], nameVi: "Nhập", pinyin: "rù", strokes: 2, meaning: "vào" },
  { id: 12, char: "八", displayForms: ["八", "丷"], nameVi: "Bát", pinyin: "bā", strokes: 2, meaning: "số tám, chia tách" },
  { id: 13, char: "冂", displayForms: ["冂"], nameVi: "Quynh", pinyin: "jiōng", strokes: 2, meaning: "vùng biên xa, khung mở dưới" },
  { id: 14, char: "冖", displayForms: ["冖"], nameVi: "Mịch", pinyin: "mì", strokes: 2, meaning: "trùm lên, khăn phủ" },
  { id: 15, char: "冫", displayForms: ["冫"], nameVi: "Băng", pinyin: "bīng", strokes: 2, meaning: "nước đá, giá lạnh (2 chấm băng)" },
  { id: 16, char: "几", displayForms: ["几"], nameVi: "Kỷ", pinyin: "jǐ", strokes: 2, meaning: "ghế nhỏ, bàn trà" },
  { id: 17, char: "凵", displayForms: ["凵"], nameVi: "Khảm", pinyin: "kǎn", strokes: 2, meaning: "há miệng, hố lõm" },
  { id: 18, char: "刀", displayForms: ["刀", "刂"], nameVi: "Đao", pinyin: "dāo", strokes: 2, meaning: "con dao (dạng đứng 刂)", variantNote: "Thường viết dạng Đao đứng 刂 ở bên phải chữ" },
  { id: 19, char: "力", displayForms: ["力"], nameVi: "Lực", pinyin: "lì", strokes: 2, meaning: "sức mạnh" },
  { id: 20, char: "勹", displayForms: ["勹"], nameVi: "Bao", pinyin: "bāo", strokes: 2, meaning: "bao bọc" },
  { id: 21, char: "匕", displayForms: ["匕"], nameVi: "Chủy", pinyin: "bǐ", strokes: 2, meaning: "cái thìa, dao găm" },
  { id: 22, char: "匚", displayForms: ["匚"], nameVi: "Phương", pinyin: "fāng", strokes: 2, meaning: "cái hòm, khung mở phải" },
  { id: 23, char: "匸", displayForms: ["匸"], nameVi: "Hệ", pinyin: "xì", strokes: 2, meaning: "che giấu" },
  { id: 24, char: "十", displayForms: ["十"], nameVi: "Thập", pinyin: "shí", strokes: 2, meaning: "số mười" },
  { id: 25, char: "卜", displayForms: ["卜"], nameVi: "Bốc", pinyin: "bǔ", strokes: 2, meaning: "xem bói" },
  { id: 26, char: "卩", displayForms: ["卩"], nameVi: "Tiết", pinyin: "jié", strokes: 2, meaning: "đốt tre, ấn tín" },
  { id: 27, char: "厂", displayForms: ["厂"], nameVi: "Hán", pinyin: "hàn", strokes: 2, meaning: "sườn núi, vách đá" },
  { id: 28, char: "厶", displayForms: ["厶"], nameVi: "Tư", pinyin: "sī", strokes: 2, meaning: "riêng tư" },
  { id: 29, char: "又", displayForms: ["又"], nameVi: "Hựu", pinyin: "yòu", strokes: 2, meaning: "lại nữa, bàn tay phải" },

  // 3 nét (30–60)
  { id: 30, char: "口", displayForms: ["口"], nameVi: "Khẩu", pinyin: "kǒu", strokes: 3, meaning: "cái miệng, lời nói, ăn uống" },
  { id: 31, char: "囗", displayForms: ["囗"], nameVi: "Vi", pinyin: "wéi", strokes: 3, meaning: "vây quanh, ranh giới" },
  { id: 32, char: "土", displayForms: ["土"], nameVi: "Thổ", pinyin: "tǔ", strokes: 3, meaning: "đất đai" },
  { id: 33, char: "士", displayForms: ["士"], nameVi: "Sĩ", pinyin: "shì", strokes: 3, meaning: "kẻ sĩ, học giả" },
  { id: 34, char: "夂", displayForms: ["夂"], nameVi: "Trĩ", pinyin: "zhǐ", strokes: 3, meaning: "đi chậm phía sau" },
  { id: 35, char: "夊", displayForms: ["夊"], nameVi: "Tuy", pinyin: "suī", strokes: 3, meaning: "bước đi chậm rãi" },
  { id: 36, char: "夕", displayForms: ["夕"], nameVi: "Tịch", pinyin: "xī", strokes: 3, meaning: "buổi chiều tà, đêm" },
  { id: 37, char: "大", displayForms: ["大"], nameVi: "Đại", pinyin: "dà", strokes: 3, meaning: "to lớn" },
  { id: 38, char: "女", displayForms: ["女"], nameVi: "Nữ", pinyin: "nǚ", strokes: 3, meaning: "phụ nữ, con gái" },
  { id: 39, char: "子", displayForms: ["子"], nameVi: "Tử", pinyin: "zǐ", strokes: 3, meaning: "con cái, trẻ nhỏ" },
  { id: 40, char: "宀", displayForms: ["宀"], nameVi: "Miên", pinyin: "mián", strokes: 3, meaning: "mái nhà che chở" },
  { id: 41, char: "寸", displayForms: ["寸"], nameVi: "Thốn", pinyin: "cùn", strokes: 3, meaning: "tấc (đo lường), bàn tay" },
  { id: 42, char: "小", displayForms: ["小"], nameVi: "Tiểu", pinyin: "xiǎo", strokes: 3, meaning: "nhỏ bé" },
  { id: 43, char: "尢", displayForms: ["尢"], nameVi: "Uông", pinyin: "wāng", strokes: 3, meaning: "chân thọt, yếu đuối" },
  { id: 44, char: "尸", displayForms: ["尸"], nameVi: "Thi", pinyin: "shī", strokes: 3, meaning: "thân thể, mái che" },
  { id: 45, char: "屮", displayForms: ["屮"], nameVi: "Triệt", pinyin: "chè", strokes: 3, meaning: "mầm non mới mọc" },
  { id: 46, char: "山", displayForms: ["山"], nameVi: "Sơn", pinyin: "shān", strokes: 3, meaning: "núi non" },
  { id: 47, char: "川", displayForms: ["川", "巛"], nameVi: "Xuyên", pinyin: "chuān", strokes: 3, meaning: "dòng sông" },
  { id: 48, char: "工", displayForms: ["工"], nameVi: "Công", pinyin: "gōng", strokes: 3, meaning: "công việc, thợ thủ công" },
  { id: 49, char: "己", displayForms: ["己"], nameVi: "Kỷ", pinyin: "jǐ", strokes: 3, meaning: "bản thân mình" },
  { id: 50, char: "巾", displayForms: ["巾"], nameVi: "Cân", pinyin: "jīn", strokes: 3, meaning: "khăn, vải vóc" },
  { id: 51, char: "干", displayForms: ["干"], nameVi: "Can", pinyin: "gān", strokes: 3, meaning: "thiên can, cái khiên, khô" },
  { id: 52, char: "幺", displayForms: ["幺"], nameVi: "Yêu", pinyin: "yāo", strokes: 3, meaning: "nhỏ nhắn, sợi tơ nhỏ" },
  { id: 53, char: "广", displayForms: ["广"], nameVi: "Nghiễm", pinyin: "guǎng", strokes: 3, meaning: "mái nhà rộng" },
  { id: 54, char: "廴", displayForms: ["廴"], nameVi: "Dẫn", pinyin: "yǐn", strokes: 3, meaning: "bước dài" },
  { id: 55, char: "廾", displayForms: ["廾"], nameVi: "Củng", pinyin: "gǒng", strokes: 3, meaning: "chắp hai tay" },
  { id: 56, char: "弋", displayForms: ["弋"], nameVi: "Dặc", pinyin: "yì", strokes: 3, meaning: "bắn cung, cọc gỗ" },
  { id: 57, char: "弓", displayForms: ["弓"], nameVi: "Cung", pinyin: "gōng", strokes: 3, meaning: "cái cung" },
  { id: 58, char: "彐", displayForms: ["彐"], nameVi: "Kệ", pinyin: "jì", strokes: 3, meaning: "đầu con nhím/lợn" },
  { id: 59, char: "彡", displayForms: ["彡"], nameVi: "Sam", pinyin: "shān", strokes: 3, meaning: "lông tóc dài, hoa văn" },
  { id: 60, char: "彳", displayForms: ["彳"], nameVi: "Xích", pinyin: "chì", strokes: 3, meaning: "bước chân trái, đi lại" },

  // 4 nét (61–94)
  { id: 61, char: "心", displayForms: ["心", "忄"], nameVi: "Tâm", pinyin: "xīn", strokes: 4, meaning: "trái tim, tâm lý, cảm xúc", variantNote: "Thường viết dạng Tâm đứng 忄 ở bên trái hoặc 心 ở dưới" },
  { id: 62, char: "戈", displayForms: ["戈"], nameVi: "Qua", pinyin: "gē", strokes: 4, meaning: "cây qua, vũ khí cổ" },
  { id: 63, char: "户", displayForms: ["户", "戶"], nameVi: "Hộ", pinyin: "hù", strokes: 4, meaning: "cánh cửa một cánh, hộ gia đình" },
  { id: 64, char: "手", displayForms: ["手", "扌"], nameVi: "Thủ", pinyin: "shǒu", strokes: 4, meaning: "bàn tay, động tác bằng tay", variantNote: "Thường viết dạng Tài gẩy 扌 ở bên trái chữ" },
  { id: 65, char: "支", displayForms: ["支"], nameVi: "Chi", pinyin: "zhī", strokes: 4, meaning: "cành nhánh, chống đỡ" },
  { id: 66, char: "攴", practiceChar: "文", displayForms: ["攴", "攵"], nameVi: "Phộc", pinyin: "pū", strokes: 4, meaning: "đánh nhẹ, gõ (dạng 攵)", variantNote: "Trong chữ hiện đại thường viết dạng 攵 ở bên phải" },
  { id: 67, char: "文", displayForms: ["文"], nameVi: "Văn", pinyin: "wén", strokes: 4, meaning: "văn tự, chữ viết, văn hóa" },
  { id: 68, char: "斗", displayForms: ["斗"], nameVi: "Đẩu", pinyin: "dǒu", strokes: 4, meaning: "cái đấu đong thóc, sao Bắc Đẩu" },
  { id: 69, char: "斤", displayForms: ["斤"], nameVi: "Cân", pinyin: "jīn", strokes: 4, meaning: "cái rìu, đơn vị cân (0,5 kg)" },
  { id: 70, char: "方", displayForms: ["方"], nameVi: "Phương", pinyin: "fāng", strokes: 4, meaning: "hình vuông, phương hướng" },
  { id: 71, char: "无", displayForms: ["无", "無"], nameVi: "Vô", pinyin: "wú", strokes: 4, meaning: "không có" },
  { id: 72, char: "日", displayForms: ["日"], nameVi: "Nhật", pinyin: "rì", strokes: 4, meaning: "mặt trời, ngày, thời gian" },
  { id: 73, char: "曰", displayForms: ["曰"], nameVi: "Viết", pinyin: "yuē", strokes: 4, meaning: "nói rằng" },
  { id: 74, char: "月", displayForms: ["月"], nameVi: "Nguyệt", pinyin: "yuè", strokes: 4, meaning: "mặt trăng, tháng; hoặc Nhục (thịt, cơ thể)" },
  { id: 75, char: "木", displayForms: ["木"], nameVi: "Mộc", pinyin: "mù", strokes: 4, meaning: "cây cối, gỗ" },
  { id: 76, char: "欠", displayForms: ["欠"], nameVi: "Khiếm", pinyin: "qiàn", strokes: 4, meaning: "thiếu thốn, ngáp, thổi" },
  { id: 77, char: "止", displayForms: ["止"], nameVi: "Chỉ", pinyin: "zhǐ", strokes: 4, meaning: "dừng lại, bàn chân" },
  { id: 78, char: "歹", displayForms: ["歹"], nameVi: "Đãi", pinyin: "dǎi", strokes: 4, meaning: "xấu xa, xương tàn, chết" },
  { id: 79, char: "殳", displayForms: ["殳"], nameVi: "Thù", pinyin: "shū", strokes: 4, meaning: "gậy dài, binh khí" },
  { id: 80, char: "毋", displayForms: ["毋", "母"], nameVi: "Vô / Mẫu", pinyin: "wú", strokes: 4, meaning: "chớ, đừng" },
  { id: 81, char: "比", displayForms: ["比"], nameVi: "Tỷ", pinyin: "bǐ", strokes: 4, meaning: "so sánh, sánh đôi" },
  { id: 82, char: "毛", displayForms: ["毛"], nameVi: "Mao", pinyin: "máo", strokes: 4, meaning: "lông, tóc" },
  { id: 83, char: "氏", displayForms: ["氏"], nameVi: "Thị", pinyin: "shì", strokes: 4, meaning: "họ tộc" },
  { id: 84, char: "气", displayForms: ["气"], nameVi: "Khí", pinyin: "qì", strokes: 4, meaning: "hơi thở, không khí, khí tượng" },
  { id: 85, char: "水", displayForms: ["水", "氵"], nameVi: "Thủy", pinyin: "shuǐ", strokes: 4, meaning: "nước, chất lỏng", variantNote: "Thường viết dạng Ba chấm thủy 氵 ở bên trái chữ" },
  { id: 86, char: "火", displayForms: ["火", "灬"], nameVi: "Hỏa", pinyin: "huǒ", strokes: 4, meaning: "lửa, nhiệt độ", variantNote: "Dạng Bốn chấm hỏa 灬 thường đặt ở phía dưới chữ" },
  { id: 87, char: "爪", displayForms: ["爪", "爫"], nameVi: "Trảo", pinyin: "zhǎo", strokes: 4, meaning: "móng vuốt" },
  { id: 88, char: "父", displayForms: ["父"], nameVi: "Phụ", pinyin: "fù", strokes: 4, meaning: "người cha" },
  { id: 89, char: "爻", displayForms: ["爻"], nameVi: "Hào", pinyin: "yáo", strokes: 4, meaning: "hào quẻ Kinh Dịch" },
  { id: 90, char: "爿", displayForms: ["爿"], nameVi: "Tường", pinyin: "qiáng", strokes: 4, meaning: "mảnh gỗ bổ dọc" },
  { id: 91, char: "片", displayForms: ["片"], nameVi: "Phiến", pinyin: "piàn", strokes: 4, meaning: "mảnh, tấm, lát mỏng" },
  { id: 92, char: "牙", displayForms: ["牙"], nameVi: "Nha", pinyin: "yá", strokes: 4, meaning: "răng nanh" },
  { id: 93, char: "牛", displayForms: ["牛", "牜"], nameVi: "Ngưu", pinyin: "niú", strokes: 4, meaning: "con trâu, con bò" },
  { id: 94, char: "犬", displayForms: ["犬", "犭"], nameVi: "Khuyển", pinyin: "quǎn", strokes: 4, meaning: "con chó, thú bốn chân", variantNote: "Thường viết dạng Khuyển đứng 犭 ở bên trái chữ" },

  // 5 nét (95–117)
  { id: 95, char: "玄", displayForms: ["玄"], nameVi: "Huyền", pinyin: "xuán", strokes: 5, meaning: "màu đen thẫm, huyền bí" },
  { id: 96, char: "玉", displayForms: ["玉", "王"], nameVi: "Ngọc", pinyin: "yù", strokes: 5, meaning: "đá ngọc quý (bên trái viết 王)", variantNote: "Khi đứng làm bộ bên trái chữ (như 现, 球) viết giống 王" },
  { id: 97, char: "瓜", displayForms: ["瓜"], nameVi: "Qua", pinyin: "guā", strokes: 5, meaning: "quả dưa" },
  { id: 98, char: "瓦", displayForms: ["瓦"], nameVi: "Ngõa", pinyin: "wǎ", strokes: 5, meaning: "ngói, đồ gốm" },
  { id: 99, char: "甘", displayForms: ["甘"], nameVi: "Cam", pinyin: "gān", strokes: 5, meaning: "vị ngọt" },
  { id: 100, char: "生", displayForms: ["生"], nameVi: "Sinh", pinyin: "shēng", strokes: 5, meaning: "sinh sống, mọc lên" },
  { id: 101, char: "用", displayForms: ["用"], nameVi: "Dụng", pinyin: "yòng", strokes: 5, meaning: "sử dụng" },
  { id: 102, char: "田", displayForms: ["田"], nameVi: "Điền", pinyin: "tián", strokes: 5, meaning: "ruộng đồng" },
  { id: 103, char: "疋", displayForms: ["疋"], nameVi: "Thất", pinyin: "pǐ", strokes: 5, meaning: "tấm vải, chân" },
  { id: 104, char: "疒", displayForms: ["疒"], nameVi: "Nạch", pinyin: "nè", strokes: 5, meaning: "bệnh tật" },
  { id: 105, char: "癶", displayForms: ["癶"], nameVi: "Bát", pinyin: "bō", strokes: 5, meaning: "giạng hai chân, trèo lên" },
  { id: 106, char: "白", displayForms: ["白"], nameVi: "Bạch", pinyin: "bái", strokes: 5, meaning: "màu trắng, sáng rõ" },
  { id: 107, char: "皮", displayForms: ["皮"], nameVi: "Bì", pinyin: "pí", strokes: 5, meaning: "da, vỏ" },
  { id: 108, char: "皿", displayForms: ["皿"], nameVi: "Mãnh", pinyin: "mǐn", strokes: 5, meaning: "bát đĩa, đồ đựng" },
  { id: 109, char: "目", displayForms: ["目"], nameVi: "Mục", pinyin: "mù", strokes: 5, meaning: "con mắt, nhìn" },
  { id: 110, char: "矛", displayForms: ["矛"], nameVi: "Mâu", pinyin: "máo", strokes: 5, meaning: "ngọn giáo" },
  { id: 111, char: "矢", displayForms: ["矢"], nameVi: "Thỉ", pinyin: "shǐ", strokes: 5, meaning: "mũi tên" },
  { id: 112, char: "石", displayForms: ["石"], nameVi: "Thạch", pinyin: "shí", strokes: 5, meaning: "đá, sỏi" },
  { id: 113, char: "示", displayForms: ["示", "礻"], nameVi: "Thị", pinyin: "shì", strokes: 5, meaning: "bày tỏ, thần linh, lễ nghi", variantNote: "Thường viết dạng bộ Thị 礻 ở bên trái chữ" },
  { id: 114, char: "禸", displayForms: ["禸"], nameVi: "Nhựu", pinyin: "róu", strokes: 5, meaning: "vết chân thú" },
  { id: 115, char: "禾", displayForms: ["禾"], nameVi: "Hòa", pinyin: "hé", strokes: 5, meaning: "cây lúa, ngũ cốc" },
  { id: 116, char: "穴", displayForms: ["穴"], nameVi: "Huyệt", pinyin: "xué", strokes: 5, meaning: "hang động, chỗ trống" },
  { id: 117, char: "立", displayForms: ["立"], nameVi: "Lập", pinyin: "lì", strokes: 5, meaning: "đứng thẳng, dựng lên" },

  // 6 nét (118–146)
  { id: 118, char: "竹", displayForms: ["竹", "⺮"], nameVi: "Trúc", pinyin: "zhú", strokes: 6, meaning: "cây tre, trúc", variantNote: "Khi ở phía trên chữ thường viết dạng 竹 đầu (như 笑, 笔)" },
  { id: 119, char: "米", displayForms: ["米"], nameVi: "Mễ", pinyin: "mǐ", strokes: 6, meaning: "gạo, lương thực" },
  { id: 120, char: "糸", practiceChar: "纟", displayForms: ["纟", "糸"], nameVi: "Mịch", pinyin: "mì", strokes: 6, meaning: "sợi tơ, dây buộc", variantNote: "Trong chữ giản thể viết 纟 ở bên trái (như 红, 绿, 经)" },
  { id: 121, char: "缶", displayForms: ["缶"], nameVi: "Phẫu", pinyin: "fǒu", strokes: 6, meaning: "vò đất, bình gốm" },
  { id: 122, char: "网", displayForms: ["网", "罒"], nameVi: "Võng", pinyin: "wǎng", strokes: 6, meaning: "tấm lưới", variantNote: "Khi ở phía trên chữ thường viết dạng 罒" },
  { id: 123, char: "羊", displayForms: ["羊"], nameVi: "Dương", pinyin: "yáng", strokes: 6, meaning: "con dê, cừu" },
  { id: 124, char: "羽", displayForms: ["羽"], nameVi: "Vũ", pinyin: "yǔ", strokes: 6, meaning: "lông vũ, đôi cánh" },
  { id: 125, char: "老", displayForms: ["老", "耂"], nameVi: "Lão", pinyin: "lǎo", strokes: 6, meaning: "già cả, người lớn tuổi" },
  { id: 126, char: "而", displayForms: ["而"], nameVi: "Nhi", pinyin: "ér", strokes: 6, meaning: "mà, râu cằm" },
  { id: 127, char: "耒", displayForms: ["耒"], nameVi: "Lỗi", pinyin: "lěi", strokes: 6, meaning: "cái cày" },
  { id: 128, char: "耳", displayForms: ["耳"], nameVi: "Nhĩ", pinyin: "ěr", strokes: 6, meaning: "cái tai, lắng nghe" },
  { id: 129, char: "聿", displayForms: ["聿"], nameVi: "Duật", pinyin: "yù", strokes: 6, meaning: "cây bút viết" },
  { id: 130, char: "肉", displayForms: ["肉", "月"], nameVi: "Nhục", pinyin: "ròu", strokes: 6, meaning: "thịt, bộ phận cơ thể", variantNote: "Khi làm bộ hợp thể thường viết giống chữ 月" },
  { id: 131, char: "臣", displayForms: ["臣"], nameVi: "Thần", pinyin: "chén", strokes: 6, meaning: "bề tôi, quan lại" },
  { id: 132, char: "自", displayForms: ["自"], nameVi: "Tự", pinyin: "zì", strokes: 6, meaning: "tự mình, cái mũi" },
  { id: 133, char: "至", displayForms: ["至"], nameVi: "Chí", pinyin: "zhì", strokes: 6, meaning: "đến nơi, tột cùng" },
  { id: 134, char: "臼", displayForms: ["臼"], nameVi: "Cữu", pinyin: "jiù", strokes: 6, meaning: "cối giã gạo" },
  { id: 135, char: "舌", displayForms: ["舌"], nameVi: "Thiệt", pinyin: "shé", strokes: 6, meaning: "cái lưỡi" },
  { id: 136, char: "舛", displayForms: ["舛"], nameVi: "Suyễn", pinyin: "chuǎn", strokes: 6, meaning: "sai trái, trái ngược" },
  { id: 137, char: "舟", displayForms: ["舟"], nameVi: "Chu", pinyin: "zhōu", strokes: 6, meaning: "con thuyền" },
  { id: 138, char: "艮", displayForms: ["艮"], nameVi: "Cấn", pinyin: "gèn", strokes: 6, meaning: "quẻ Cấn, cứng rắn, dừng" },
  { id: 139, char: "色", displayForms: ["色"], nameVi: "Sắc", pinyin: "sè", strokes: 6, meaning: "màu sắc, vẻ mặt" },
  { id: 140, char: "艸", practiceChar: "艹", displayForms: ["艹", "艸"], nameVi: "Thảo", pinyin: "cǎo", strokes: 6, meaning: "cỏ cây, hoa lá", variantNote: "Thường viết bộ Thảo đầu 艹 (3 nét) ở phía trên chữ" },
  { id: 141, char: "虍", displayForms: ["虍"], nameVi: "Hô", pinyin: "hū", strokes: 6, meaning: "vằn con hổ" },
  { id: 142, char: "虫", displayForms: ["虫"], nameVi: "Trùng", pinyin: "chóng", strokes: 6, meaning: "côn trùng, sâu bọ" },
  { id: 143, char: "血", displayForms: ["血"], nameVi: "Huyết", pinyin: "xuè", strokes: 6, meaning: "máu" },
  { id: 144, char: "行", displayForms: ["行"], nameVi: "Hành", pinyin: "xíng", strokes: 6, meaning: "đi lại, đường phố, làm" },
  { id: 145, char: "衣", displayForms: ["衣", "衤"], nameVi: "Y", pinyin: "yī", strokes: 6, meaning: "áo quần, trang phục", variantNote: "Thường viết bộ Y 衤 (2 chấm) ở bên trái chữ" },
  { id: 146, char: "襾", practiceChar: "西", displayForms: ["襾", "西"], nameVi: "Á", pinyin: "yà", strokes: 6, meaning: "che đậy, phương Tây" },

  // 7 nét (147–166)
  { id: 147, char: "见", displayForms: ["见", "見"], nameVi: "Kiến", pinyin: "jiàn", strokes: 7, meaning: "nhìn thấy, gặp mặt" },
  { id: 148, char: "角", displayForms: ["角"], nameVi: "Giác", pinyin: "jiǎo", strokes: 7, meaning: "sừng thú, góc cạnh" },
  { id: 149, char: "言", practiceChar: "言", displayForms: ["言", "讠"], nameVi: "Ngôn", pinyin: "yán", strokes: 7, meaning: "lời nói, ngôn ngữ", variantNote: "Trong chữ giản thể thường viết bộ Ngôn 讠 (2 nét) ở bên trái" },
  { id: 150, char: "谷", displayForms: ["谷"], nameVi: "Cốc", pinyin: "gǔ", strokes: 7, meaning: "thung lũng, khe suối" },
  { id: 151, char: "豆", displayForms: ["豆"], nameVi: "Đậu", pinyin: "dòu", strokes: 7, meaning: "hạt đậu, chén lễ cổ" },
  { id: 152, char: "豕", displayForms: ["豕"], nameVi: "Thỉ", pinyin: "shǐ", strokes: 7, meaning: "con lợn" },
  { id: 153, char: "豸", displayForms: ["豸"], nameVi: "Trĩ", pinyin: "zhì", strokes: 7, meaning: "loài thú dữ không chân / chồn" },
  { id: 154, char: "贝", displayForms: ["贝", "貝"], nameVi: "Bối", pinyin: "bèi", strokes: 7, meaning: "vỏ sò, tiền bạc, của cải" },
  { id: 155, char: "赤", displayForms: ["赤"], nameVi: "Xích", pinyin: "chì", strokes: 7, meaning: "màu đỏ son" },
  { id: 156, char: "走", displayForms: ["走"], nameVi: "Tẩu", pinyin: "zǒu", strokes: 7, meaning: "đi bộ, chạy" },
  { id: 157, char: "足", displayForms: ["足", "⻊"], nameVi: "Túc", pinyin: "zú", strokes: 7, meaning: "bàn chân, đá, nhảy" },
  { id: 158, char: "身", displayForms: ["身"], nameVi: "Thân", pinyin: "shēn", strokes: 7, meaning: "thân mình, cơ thể" },
  { id: 159, char: "车", displayForms: ["车", "車"], nameVi: "Xa", pinyin: "chē", strokes: 7, meaning: "xe cộ" },
  { id: 160, char: "辛", displayForms: ["辛"], nameVi: "Tân", pinyin: "xīn", strokes: 7, meaning: "cay đắng, vất vả" },
  { id: 161, char: "辰", displayForms: ["辰"], nameVi: "Thần", pinyin: "chén", strokes: 7, meaning: "chi Thìn, tinh tú, thời gian" },
  { id: 162, char: "辶", practiceChar: "辶", displayForms: ["辶", "辵"], nameVi: "Sước", pinyin: "chuò", strokes: 7, meaning: "bước đi, di chuyển (Quai xước 辶)", variantNote: "Viết dạng Quai xước 辶 ôm bên trái và dưới chữ" },
  { id: 163, char: "邑", displayForms: ["邑", "阝"], nameVi: "Ấp", pinyin: "yì", strokes: 7, meaning: "vùng đất, thành ấp", variantNote: "Viết dạng 阝 khi đứng ở bên PHẢI chữ (như 那, 都, 邮)" },
  { id: 164, char: "酉", displayForms: ["酉"], nameVi: "Dậu", pinyin: "yǒu", strokes: 7, meaning: "bình rượu, chi Dậu" },
  { id: 165, char: "釆", displayForms: ["釆"], nameVi: "Biện", pinyin: "biàn", strokes: 7, meaning: "phân biệt rõ ràng" },
  { id: 166, char: "里", displayForms: ["里"], nameVi: "Lý", pinyin: "lǐ", strokes: 7, meaning: "làng xóm, dặm, bên trong" },

  // 8 nét (167–175)
  { id: 167, char: "金", practiceChar: "金", displayForms: ["金", "钅"], nameVi: "Kim", pinyin: "jīn", strokes: 8, meaning: "kim loại, vàng bạc", variantNote: "Trong chữ giản thể thường viết bộ Kim 钅 (5 nét) ở bên trái" },
  { id: 168, char: "长", displayForms: ["长", "長"], nameVi: "Trường / Trưởng", pinyin: "cháng", strokes: 8, meaning: "dài, trưởng thành" },
  { id: 169, char: "门", displayForms: ["门", "門"], nameVi: "Môn", pinyin: "mén", strokes: 8, meaning: "cổng, cửa hai cánh" },
  { id: 170, char: "阜", displayForms: ["阜", "阝"], nameVi: "Phụ", pinyin: "fù", strokes: 8, meaning: "gò đất, đồi núi", variantNote: "Viết dạng 阝 khi đứng ở bên TRÁI chữ (như 院, 阳, 除)" },
  { id: 171, char: "隶", displayForms: ["隶"], nameVi: "Đãi", pinyin: "lì", strokes: 8, meaning: "kịp, thuộc về" },
  { id: 172, char: "隹", displayForms: ["隹"], nameVi: "Chuy", pinyin: "zhuī", strokes: 8, meaning: "chim đuôi ngắn" },
  { id: 173, char: "雨", displayForms: ["雨"], nameVi: "Vũ", pinyin: "yǔ", strokes: 8, meaning: "mưa, hiện tượng thời tiết" },
  { id: 174, char: "青", displayForms: ["青"], nameVi: "Thanh", pinyin: "qīng", strokes: 8, meaning: "màu xanh lam/lục, trẻ trung" },
  { id: 175, char: "非", displayForms: ["非"], nameVi: "Phi", pinyin: "fēi", strokes: 8, meaning: "không phải, sai trái" },

  // 9 nét (176–186)
  { id: 176, char: "面", displayForms: ["面"], nameVi: "Diện", pinyin: "miàn", strokes: 9, meaning: "khuôn mặt, bề mặt, mì" },
  { id: 177, char: "革", displayForms: ["革"], nameVi: "Cách", pinyin: "gé", strokes: 9, meaning: "da thú thuộc, thay đổi" },
  { id: 178, char: "韦", displayForms: ["韦", "韋"], nameVi: "Vi", pinyin: "wéi", strokes: 9, meaning: "da thuộc mềm" },
  { id: 179, char: "韭", displayForms: ["韭"], nameVi: "Cửu", pinyin: "jiǔ", strokes: 9, meaning: "rau hẹ" },
  { id: 180, char: "音", displayForms: ["音"], nameVi: "Âm", pinyin: "yīn", strokes: 9, meaning: "âm thanh, giọng điệu" },
  { id: 181, char: "页", displayForms: ["页", "頁"], nameVi: "Hiệt", pinyin: "yè", strokes: 9, meaning: "trang sách, cái đầu" },
  { id: 182, char: "风", displayForms: ["风", "風"], nameVi: "Phong", pinyin: "fēng", strokes: 9, meaning: "ngọn gió, phong cách" },
  { id: 183, char: "飞", displayForms: ["飞", "飛"], nameVi: "Phi", pinyin: "fēi", strokes: 9, meaning: "bay lượn" },
  { id: 184, char: "食", practiceChar: "食", displayForms: ["食", "饣"], nameVi: "Thực", pinyin: "shí", strokes: 9, meaning: "ăn uống, lương thực", variantNote: "Trong chữ giản thể thường viết bộ Thực 饣 ở bên trái" },
  { id: 185, char: "首", displayForms: ["首"], nameVi: "Thủ", pinyin: "shǒu", strokes: 9, meaning: "cái đầu, đứng đầu" },
  { id: 186, char: "香", displayForms: ["香"], nameVi: "Hương", pinyin: "xiāng", strokes: 9, meaning: "mùi thơm" },

  // 10 nét (187–194)
  { id: 187, char: "马", displayForms: ["马", "馬"], nameVi: "Mã", pinyin: "mǎ", strokes: 10, meaning: "con ngựa" },
  { id: 188, char: "骨", displayForms: ["骨"], nameVi: "Cốt", pinyin: "gǔ", strokes: 10, meaning: "xương cốt" },
  { id: 189, char: "高", displayForms: ["高"], nameVi: "Cao", pinyin: "gāo", strokes: 10, meaning: "cao lớn" },
  { id: 190, char: "髟", displayForms: ["髟"], nameVi: "Tiêu", pinyin: "biāo", strokes: 10, meaning: "tóc dài" },
  { id: 191, char: "鬥", practiceChar: "门", displayForms: ["鬥"], nameVi: "Đấu", pinyin: "dòu", strokes: 10, meaning: "đấu tranh, giao chiến" },
  { id: 192, char: "鬯", displayForms: ["鬯"], nameVi: "Sưởng", pinyin: "chàng", strokes: 10, meaning: "rượu nếp thơm tế lễ" },
  { id: 193, char: "鬲", displayForms: ["鬲"], nameVi: "Cách / Lịch", pinyin: "lì", strokes: 10, meaning: "vạc ba chân cổ" },
  { id: 194, char: "鬼", displayForms: ["鬼"], nameVi: "Quỷ", pinyin: "guǐ", strokes: 10, meaning: "linh hồn, ma quỷ" },

  // 11–17 nét (195–214)
  { id: 195, char: "鱼", displayForms: ["鱼", "魚"], nameVi: "Ngư", pinyin: "yú", strokes: 11, meaning: "con cá" },
  { id: 196, char: "鸟", displayForms: ["鸟", "鳥"], nameVi: "Điểu", pinyin: "niǎo", strokes: 11, meaning: "loài chim" },
  { id: 197, char: "卤", displayForms: ["卤", "鹵"], nameVi: "Lỗ", pinyin: "lǔ", strokes: 11, meaning: "muối mỏ, nước muối" },
  { id: 198, char: "鹿", displayForms: ["鹿"], nameVi: "Lộc", pinyin: "lù", strokes: 11, meaning: "con hươu, nai" },
  { id: 199, char: "麦", displayForms: ["麦", "麥"], nameVi: "Mạch", pinyin: "mài", strokes: 11, meaning: "lúa mì" },
  { id: 200, char: "麻", displayForms: ["麻"], nameVi: "Ma", pinyin: "má", strokes: 11, meaning: "cây gai, tê dại" },
  { id: 201, char: "黄", displayForms: ["黄", "黃"], nameVi: "Hoàng", pinyin: "huáng", strokes: 12, meaning: "màu vàng" },
  { id: 202, char: "黍", displayForms: ["黍"], nameVi: "Thử", pinyin: "shǔ", strokes: 12, meaning: "cây kê nếp" },
  { id: 203, char: "黑", displayForms: ["黑"], nameVi: "Hắc", pinyin: "hēi", strokes: 12, meaning: "màu đen, tối" },
  { id: 204, char: "黹", displayForms: ["黹"], nameVi: "Chỉ", pinyin: "zhǐ", strokes: 12, meaning: "may vá, thêu thùa" },
  { id: 205, char: "黾", displayForms: ["黾", "黽"], nameVi: "Mãnh", pinyin: "mǐn", strokes: 13, meaning: "loài ếch, cố gắng" },
  { id: 206, char: "鼎", displayForms: ["鼎"], nameVi: "Đỉnh", pinyin: "dǐng", strokes: 13, meaning: "cái đỉnh đồng ba chân" },
  { id: 207, char: "鼓", displayForms: ["鼓"], nameVi: "Cổ", pinyin: "gǔ", strokes: 13, meaning: "cái trống" },
  { id: 208, char: "鼠", displayForms: ["鼠"], nameVi: "Thử", pinyin: "shǔ", strokes: 13, meaning: "con chuột" },
  { id: 209, char: "鼻", displayForms: ["鼻"], nameVi: "Tỵ", pinyin: "bí", strokes: 14, meaning: "cái mũi" },
  { id: 210, char: "齐", displayForms: ["齐", "齊"], nameVi: "Tề", pinyin: "qí", strokes: 14, meaning: "bằng phẳng, ngay ngắn" },
  { id: 211, char: "齿", displayForms: ["齿", "齒"], nameVi: "Xỉ", pinyin: "chǐ", strokes: 15, meaning: "hàm răng, tuổi tác" },
  { id: 212, char: "龙", displayForms: ["龙", "龍"], nameVi: "Long", pinyin: "lóng", strokes: 16, meaning: "con rồng" },
  { id: 213, char: "龟", displayForms: ["龟", "龜"], nameVi: "Quy", pinyin: "guī", strokes: 16, meaning: "con rùa" },
  { id: 214, char: "龠", displayForms: ["龠"], nameVi: "Dược", pinyin: "yuè", strokes: 17, meaning: "ống sáo cổ" },
];

/**
 * Ánh xạ các chữ Hán phổ biến HSK 1–9 theo ID bộ thủ Khang Hy (1–214)
 */
const RADICAL_GROUPS: Record<number, string> = {
  1: "一丁七万丈三上下不与丐丑专且世丘丙业丛东丝丢两严丧个丫中丰串临丸丹为主举久么义之乌乎乏乐乔乖乘",
  7: "二于亏云互五井况些亚亟",
  8: "亠亡交亥亦产亨享京亭亮亲毫",
  9: "人亻什仁仅仇今介仍从仔他付仙代令以仪们仰仲件任份仿企伊伍伏休众优伙会伟传伤伦伯估伴伸似但位低住体何余佛作你佩佳使例供依侠侦侧侨便促俄俊保信俩修俯俱倍倒候借倦值倾假偏做停健偶偷偿储催傲傻像僚僧僵儒",
  10: "儿兀允元兄充兆先光克免兑兔党兜",
  11: "入内全两",
  12: "八公六兮兰共关兴兵其具典兼兽冀",
  13: "冂内冈册再冒冕",
  14: "冖冗写军农冠冤冥",
  15: "冫冬冰冲决况冶冷冻净准凉凋凌减凑凛凝",
  16: "几凡凤凭凯凳",
  17: "凵凶凸凹出击函",
  18: "刀刂刁刃分切刊刑划列则刚创初删判利别刮到制刷券刹刺刻剂剃削前剔剖剥副剩剪割劈力办加务动助努劫励劲劳势勃勇勉勋勤",
  19: "力办加务动助努劫励劲劳势勃勇勉勋勒勤",
  20: "勹勺勾勿匀包匆匈",
  21: "匕化北匙",
  22: "匚匠匣匪汇",
  23: "匸匹区医匿",
  24: "十千升午半华协卑卒卓单卖南博",
  25: "卜占卡卢卤卦卧",
  26: "卩卫印危即却卵卷卸卿",
  27: "厂厅历厉压厌厕厘厚原厢厦厨",
  28: "厶去县参",
  29: "又叉及友反叔取受变叙叛叠",
  30: "口古句另只叫召叮可台史右叶号司叹吃各合吉吊同名后吐向吓吗君吝吞否吧含听启吵吸吹吻吼呀呆呈告呐呕员呗呢周味呵呼命和咖啡咱咳咸咽哀品哄哇哈响哑哎哟哪哭哲哺哼啊唱唾啃商问啥啦啪喂善喇喊喝喜喧喷喻嗅吗嘛嘴嘻嘿器噪喷吓严",
  31: "囗四回因团囤园困固国图圆圈",
  32: "土圣在圭地场圾址均坊坑块坚坛坝坡坤坦坪垂型垒城域培基堂堆塑塔填境增墨壁",
  33: "士壬壮声壳壶壹",
  36: "夕外多夜够梦",
  37: "大天太夫央失头夷夸夹夺奇奈奉奋奔套奥奖",
  38: "女奴奶她好如妇妈妖妙妥妨妹妻姆始姐姑姓委姿威娃娘娱娜娟婆婚娶媒嫁嫌嫩",
  39: "子孔孕字存孙孝孟季孤学孩",
  40: "宀宁它宅宇守安宋完宏宗官宙定宛宜宝实客宣室宫害宴宵家容宽宾宿寂寄密富寒察寡寝实",
  41: "寸对寺寻导寿封射将尊",
  42: "小少尔尘尖尚尝",
  44: "尸尺尼尽尾局层居屈屋屎屏展属屠",
  46: "山岁岂岛岩岭岳岸峡峰崇崩",
  47: "川州巡巢",
  48: "工左巧巨差",
  49: "己已巳巴巷",
  50: "巾币市布帅师希帐帕帖帝带席帮常帽幅幕",
  51: "干平年并幸干",
  52: "幺幻幼幽几",
  53: "广庄庆床序库应底店庙府庞废度座庭庶康庸廉廊",
  54: "廴延建",
  55: "廾弄弊",
  57: "弓引弟张弥弯弱弹强",
  59: "彡形彩雕影",
  60: "彳役彻彼往征径待很律徐徒得徘徙御微德",
  61: "心忄必忆忌忍志忘忙忠忧快念忽怀态怎怒怕思急怨怪总恋恐恒恨恩恭息恰恳恶恼悄悉悔悟悠患悦您悬悲情惊惑惜惠惧惨惯想惹愁愈愉意愚感愧慈慌慎慕慢慧慰憋懒懂",
  62: "戈戊戏成我戒或战截戴",
  63: "户房所扁扇",
  64: "手扌才扎打扑托扛扣执扩扫扬扰扶批找承技抄把抑抓投抗折抚抛抢护报披抬抱抵抹押抽拆拉拌拍拐拒拓拔拖拘招拜拟拥拨择括拳拾拿持指按挑挖挨挪挫振挺挽捂捕捧据掉推掩措掰描提插握揣换挥援损摇搜搞搬搭携摄摆摊摘摩摸撑撒撞撕擦攀",
  65: "支敲",
  66: "攵收改攻放政故效敌敏救教散敬数整",
  67: "文斋斑",
  68: "斗料斜",
  69: "斤斥斧斩断斯新",
  70: "方於施旁旅旋族旗",
  71: "无既",
  72: "日旦旧早旬时旺昂昆昌明昏易昔星映春昨昭是显晃晋晒晓晚晨普景晴晶智暂暑暖暗暮暴",
  73: "曰曲更书曾替最",
  74: "月有朋服朗望朝期木",
  75: "木未末本术朱朵机杀杂杆李材村杖杜束条来杨杯杰松板极构析林果枝枯架柏某染柔柜查柱柳校样核根格栽桂桃框案桌桑档桥桩梁梅梦梯械桶检棉棋棒棚森棵椅植椰楚楼概榜模樱橘橙橡树权",
  76: "欠次欢欣欧欲欺款歇歌歉",
  77: "止正此步武歪岁历归",
  78: "歹死殊残殖",
  79: "殳段杀殿毁毅",
  80: "毋母每毒",
  81: "比毕",
  82: "毛毫毯",
  83: "氏民",
  84: "气氢氧",
  85: "水氵永求汁汇汉汗江池汤汪汽汰汲决沉没冲沙沟没河油治沾沿泄泉泊法泡波泣泥注泪泳洋洗洛洞津洪洲活洽派流浅测济浑浓浙浩浪浮浴海浸涂消涉涌流润涨渐清渊渔渗渡渣温港渴游渺湖湘湾湿溃溅滑溪漫滴漂漏演漠漫激浓澳激",
  86: "火灬灭灯灰灵灶灿炉炎炒炕炫炮炸点烂烈烤烧烦热烹焦焰然煤照煮熊熟燃燕爆",
  87: "爪爬爱爵",
  88: "父爸爷",
  91: "片版牌",
  93: "牛牧物特牲牵牺",
  94: "犬犭犯状犹狂狐狗狠独狭狮狼猛猜猴献猫猪猴献",
  96: "玉王玩玫环现玲玻珊珍珠班球理琴瑞璃瓜",
  97: "瓜瓢",
  98: "瓦瓶瓷",
  99: "甘甜甚",
  100: "生产甥",
  101: "用甩",
  102: "田由甲申电男界留略番画异当",
  104: "疒疗疼疾病症痕痛痴瘦",
  105: "癶登发",
  106: "白的皇皆",
  107: "皮皱",
  108: "皿盆盈益监盒盖盘盛盟",
  109: "目盯盲直相盼盾省眉看真眠眼着睁睡督瞧",
  111: "矢知短矮",
  112: "石矿码研砖破砸硬碎碗碑磁磨",
  113: "示礻礼社祖神祝祥票禁禅福",
  115: "禾私秋科秒秘租称移稀程稍税稳稿稻",
  116: "穴究穷空穿突窗窝",
  117: "立站竞章童端",
  118: "竹笑笔笛符第笨等筋答策简算管箭箱篇篮筹籍签",
  119: "米类粉粒粗粘粮糕糖糊",
  120: "糸纟纠红纤约级纪纯纲纳纵纷纸纹纺纽线练组绅细织终经结绕绘给络绝统继绩绪续维绵综绿缓编缘紧繁",
  122: "网罗罚罢罪置署",
  123: "羊美羞群着义",
  124: "羽翁翅习翻翼",
  125: "老考者",
  126: "而耐耍",
  127: "耒耕耗",
  128: "耳耶耻职联聪闻声",
  130: "肉月肌肝肚股肥肩肯育肺胃背胡胖胞脉脊脚脱脸腐脾腊腔腰腿腹膝",
  131: "臣卧临",
  132: "自臭",
  133: "至致台",
  134: "臼舅与兴举旧",
  135: "舌乱辞舒",
  137: "舟般航船舰",
  138: "艮良艰",
  139: "色艳",
  140: "艹艺艾节花芳芽苍苏苗若苦英茂范茶草荒荣药荷莉莫莱莲获菜菠营萧萨落著葡萄葱董葵蓝藏艺术药",
  141: "虍虎虐虑虚",
  142: "虫虽虾蛋蛙蜂蜜蝶融蟹",
  143: "血众",
  144: "行街衡",
  145: "衣衤补表衬袋袍被袭装裁裂裕裤",
  146: "西要覆",
  147: "见观规视览觉",
  148: "角解触",
  149: "言讠计订认讨让训议讯记讲许论设访证评识诉词译试诗话该详语误说请诸读课谁调谈请谅诺谋谓谢谨谦谱",
  150: "谷欲",
  151: "豆岂丰",
  152: "豕象豪猪",
  154: "贝贞负贡财责败货质贩贪购贯贵费贴贺贷贸资赏赐赔赖赚赛赞赠赢",
  155: "赤赫",
  156: "走赴赶起趁超越趣趋",
  157: "足趴距跟跨路跳踏踢踩跃",
  158: "身射躲躺",
  159: "车轨转轮软轰轻载较辅辆辈辉输",
  160: "辛辣辞辟辨辩",
  161: "辰辱农",
  162: "辶辵边辽达迁迅过迈迎近返还这进远违连迟追退送适逃选透递途通逛速造逢逛遇遍道遗避邀",
  163: "邑阝那邦邪邮邻郎部郭都乡",
  164: "酉酒配酸醉醒酱",
  165: "釆释",
  166: "里重野量",
  167: "金钅针钉钙钟钢钱铁钻铃铅铜银链销锁锅错锦键镇镜",
  168: "长",
  169: "门闪闭问闲间闷闹闻阁阅阔",
  170: "阜阝队防阳阴阵阶阻阿附际陆陈降限院除险陪随隐隔障",
  172: "隹难雀集雄雅雇雌雕",
  173: "雨雪零雷雾需震露霜",
  174: "青静",
  175: "非靠",
  176: "面",
  177: "革鞋",
  179: "韭",
  180: "音韵",
  181: "页顶项顺须顽顾顿预领颇颈频颗题额颜愿类",
  182: "风飘",
  183: "飞",
  184: "食饣饥饭饮饰饱饼馆饿余餐",
  185: "首",
  186: "香",
  187: "马驱驳驻驾驶骂骄验骑骗骚",
  188: "骨",
  189: "高",
  194: "鬼魂魔",
  195: "鱼鲜鲁鲸",
  196: "鸟鸡鸣鸭鹅",
  197: "卤盐",
  198: "鹿",
  199: "麦",
  200: "麻磨",
  201: "黄",
  203: "黑默点",
  207: "鼓",
  208: "鼠",
  209: "鼻",
  210: "齐",
  211: "齿龄",
  212: "龙",
  213: "龟",
};

const CHAR_STRUCT_NOTES: Record<string, string> = {
  "你": "Trái Nhân đứng (亻) + Phải Nhĩ (尔)",
  "您": "Trên Nhĩ (你) + Dưới Tâm (心)",
  "好": "Trái Nữ (女) + Phải Tử (子)",
  "学": "Trên đầu 3 nét + Mịch (冖) + Dưới Tử (子)",
  "习": "Nét gập móc ngoài + Nét chấm, hất trong",
  "谢": "Trái Ngôn (讠) + Giữa Thân (身) + Phải Thốn (寸)",
  "明": "Trái Nhật (日) + Phải Nguyệt (月)",
  "天": "Hai nét ngang + Nhân (人) ở dưới",
  "中": "Khung Khẩu (口) + Nét sổ giữa (丨)",
  "国": "Ngoài Vi (囗) bao quanh chữ Ngọc (玉)",
  "家": "Trên Miên (宀 - mái nhà) + Dưới Thỉ (豕)",
  "爱": "Trên Trảo (爫) + Mịch (冖) + Dưới Hữu (又)",
  "想": "Trên Tương (相) + Dưới Tâm (心)",
  "听": "Trái Khẩu (口) + Phải Cân (斤)",
  "说": "Trái Ngôn (讠) + Phải Đoài (兑)",
  "读": "Trái Ngôn (讠) + Phải Mại (卖)",
  "写": "Trên Mịch (冖) + Dưới Dữ (与)",
  "看": "Trên Thủ (手) biến thể + Dưới Mục (目)",
  "见": "Khung Quynh (冂) + Đôi chân Nhân đi (儿)",
  "喝": "Trái Khẩu (口) + Phải Hạt (曷)",
  "吃": "Trái Khẩu (口) + Phải Khất (乞)",
  "饭": "Trái Thực (饣) + Phải Phản (反)",
  "茶": "Trên Thảo đầu (艹) + Nhân (人) + Mộc (木)",
  "水": "Nét sổ móc giữa + Nét trái và phải cân xứng",
  "火": "Hai chấm bên + Nhân (人) ở giữa",
  "人": "Nét Phẩy (丿) trước, Mác (㇏) sau",
  "心": "Nét chấm trái + Nét nằm móc + Hai chấm trên",
  "情": "Trái Tâm đứng (忄) + Phải Thanh (青)",
  "语": "Trái Ngôn (讠) + Phải Ngô (吾)",
  "文": "Đầu (亠) + Nét phẩy mác giao nhau",
  "话": "Trái Ngôn (讠) + Phải Thiệt (舌)",
  "朋": "Hai chữ Nguyệt (月) đứng song song",
  "友": "Nét Phẩy-Ngang + Dưới Hựu (又)",
  "汉": "Trái Ba chấm thủy (氵) + Phải Hựu (又)",
  "字": "Trên Miên (宀) + Dưới Tử (子)",
  "老": "Trên bộ Lão (耂) + Dưới Chủy (匕)",
  "师": "Trái 2 nét + Phải Nhất & Cân (巾)",
  "名": "Trên Tịch (夕) + Dưới Khẩu (口)",
  "高": "Đầu (亠) + Khẩu (口) + Quynh (冂) + Khẩu (口)",
  "兴": "Ba chấm trên + Nét ngang + Bát (八) dưới",
  "请": "Trái Ngôn (讠) + Phải Thanh (青)",
  "问": "Ngoài Môn (门) + Trong Khẩu (口)",
  "休": "Trái Nhân đứng (亻) + Phải Mộc (木) — người tựa gốc cây",
  "信": "Trái Nhân đứng (亻) + Phải Ngôn (言) — lời người đáng tin",
  "男": "Trên Điền (田) + Dưới Lực (力)",
  "安": "Trên Miên (宀 - mái nhà) + Dưới Nữ (女)",
  "早": "Trên Nhật (日) + Dưới Thập (十)",
  "花": "Trên Thảo đầu (艹) + Dưới Hóa (化)",
  "海": "Trái Ba chấm thủy (氵) + Phải Mỗi (每)",
  "河": "Trái Ba chấm thủy (氵) + Phải Khả (可)",
  "钱": "Trái Kim (钅) + Phải Tiên (戋)",
  "车": "Ngang + Phẩy gập + Ngang + Sổ giữa",
  "门": "Chấm + Sổ + Ngang gập móc (bao ngoài)",
  "间": "Ngoài Môn (门) + Trong Nhật (日)",
  "开": "Hai nét ngang + Phẩy trái + Sổ phải",
  "关": "Hai chấm trên + Hai ngang + Phẩy mác",
  "买": "Nét gập trên + Hai chấm + Đầu/Đại bên dưới",
  "卖": "Thập (十) trên + Mãi (买) dưới",
  "红": "Trái Mịch (纟) + Phải Công (工)",
  "绿": "Trái Mịch (纟) + Phải Lục (录)",
  "蓝": "Trên Thảo đầu (艹) + Giữa Giám (监)",
  "白": "Chấm trên + Nhật (日)",
  "黑": "Trên gần giống Lý (里) + Dưới Bốn chấm hỏa (灬)",
  "热": "Trên Chấp (执) + Dưới Bốn chấm hỏa (灬)",
  "冷": "Trái Hai chấm băng (冫) + Phải Lệnh (令)",
  "晴": "Trái Nhật (日) + Phải Thanh (青)",
  "雨": "Ngang trên + Khung ngoài + Bốn chấm mưa trong",
  "雪": "Trên Vũ (雨 - mưa) + Dưới Kệ (彐)",
  "电": "Nhật (日) + Nét sổ cong móc",
  "脑": "Trái Nhục/Nguyệt (月) + Phải 亠 & 凶",
  "校": "Trái Mộc (木) + Phải Giao (交)",
  "院": "Trái Phụ (阝 - trái) + Phải Hoàn (完)",
  "医": "Ngoài Phương (匚) + Trong Thỉ (矢)",
  "病": "Ngoài Nạch (疒) + Trong Bính (丙)",
  "药": "Trên Thảo đầu (艹) + Dưới Ước (约)",
  "跑": "Trái Túc (⻊) + Phải Bao (包)",
  "走": "Trên Thổ (土) + Dưới chân đi",
  "路": "Trái Túc (⻊) + Phải Các (各)",
  "远": "Khung Sước (辶) + Trong Nguyên (元)",
  "近": "Khung Sước (辶) + Trong Cân (斤)",
  "这": "Khung Sước (辶) + Trong Văn (文)",
  "那": "Trái nét + Phải Ấp (阝 - phải)",
  "都": "Trái Giả (者) + Phải Ấp (阝 - phải)",
  "谁": "Trái Ngôn (讠) + Phải Chuy (隹)",
  "什": "Trái Nhân đứng (亻) + Phải Thập (十)",
  "么": "Phẩy trên + Gập + Chấm",
  "很": "Trái Xích (彳) + Phải Cấn (艮)",
  "得": "Trái Xích (彳) + Phải Nhật (日) & Thốn (寸)",
  "时": "Trái Nhật (日) + Phải Thốn (寸)",
  "候": "Trái Nhân đứng (亻) + Phải nét & Thỉ (矢)",
  "欢": "Trái Hựu (又) + Phải Khiếm (欠)",
  "迎": "Khung Sước (辶) + Trong Ngang (卬)",
  "做": "Trái Nhân đứng (亻) + Giữa Cổ (古) + Phải Phộc (攵)",
  "作": "Trái Nhân đứng (亻) + Phải Tạ (乍)",
  "工": "Ngang trên + Sổ giữa + Ngang đáy",
  "帮": "Trên Bang (邦) + Dưới Cân (巾)",
  "助": "Trái Thả (且) + Phải Lực (力)",
  "知": "Trái Thỉ (矢) + Phải Khẩu (口)",
  "道": "Khung Sước (辶) + Trong Thủ (首)",
  "觉": "Trên 3 chấm + Mịch (冖) + Dưới Kiến (见)",
  "快": "Trái Tâm đứng (忄) + Phải Quái (夬)",
  "慢": "Trái Tâm đứng (忄) + Phải Mạn (曼)",
  "新": "Trái Thân/Thập + Phải Cân (斤)",
  "旧": "Trái Sổ (丨) + Phải Nhật (日)",
  "长": "Phẩy + Ngang + Sổ đề + Mác",
  "短": "Trái Thỉ (矢) + Phải Đậu (豆)",
  "笑": "Trên Trúc đầu (⺮) + Dưới Yêu (夭)",
  "哭": "Trên hai Khẩu (口口) + Dưới Khuyển (犬)",
  "唱": "Trái Khẩu (口) + Phải Xương (昌)",
  "歌": "Trái Ca (哥) + Phải Khiếm (欠)",
  "舞": "Phần trên nhiều nét + Dưới Tịch (夕) & Suyễn",
  "画": "Ngang trên + Điền (田) + Khung Khảm (凵)",
  "书": "Nét gập ngang + Gập móc + Sổ + Chấm",
  "笔": "Trên Trúc đầu (⺮) + Dưới Mao (毛)",
  "桌": "Trên Trực biến thể + Dưới Mộc (木)",
  "椅": "Trái Mộc (木) + Phải Kỳ (奇)",
  "床": "Ngoài Nghiễm (广) + Trong Mộc (木)",
  "灯": "Trái Hỏa (火) + Phải Đinh (丁)",
  "猫": "Trái Khuyển đứng (犭) + Phải Miêu (苗)",
  "狗": "Trái Khuyển đứng (犭) + Phải Câu (句)",
  "鱼": "Đầu Đao + Điền (田) + Nét ngang đáy",
  "鸟": "Phẩy + Gập móc + Chấm + Ngang gập + Ngang",
  "鸡": "Trái Hựu (又) + Phải Điểu (鸟)",
  "春": "Ba ngang + Phẩy mác + Dưới Nhật (日)",
  "夏": "Đầu (一) + Tự (自) + Tuy (夂)",
  "秋": "Trái Hòa (禾) + Phải Hỏa (火)",
  "冬": "Trên Trĩ (夂) + Dưới Hai chấm băng (冫)",
  "星": "Trên Nhật (日) + Dưới Sinh (生)",
  "月": "Khung Quynh (冂) + Hai nét ngang trong",
  "日": "Khung Vi + Ngang giữa + Đóng đáy",
  "山": "Sổ giữa trước + Nét trái + Sổ phải",
  "林": "Hai chữ Mộc (木) đứng song song",
  "森": "Ba chữ Mộc (木) xếp thành tam giác",
  "鲜": "Trái Ngư (鱼) + Phải Dương (羊)",
  "美": "Trên Dương (羊) + Dưới Đại (大)",
  "甜": "Trái Thiệt (舌) + Phải Cam (甘)",
  "苦": "Trên Thảo đầu (艹) + Dưới Cổ (古)",
  "辣": "Trái Tân (辛) + Phải Thúc (束)",
  "酸": "Trái Dậu (酉) + Phải Tuấn (夋)",
  "咸": "Ngoài Tuất + Trong Nhất & Khẩu (口)",
};

const RADICAL_BY_ID = new Map<number, KangxiRadical>(
  KANGXI_RADICALS.map((r) => [r.id, r])
);

const RADICAL_BY_FORM = new Map<string, KangxiRadical>();
for (const rad of KANGXI_RADICALS) {
  if (!RADICAL_BY_FORM.has(rad.char)) {
    RADICAL_BY_FORM.set(rad.char, rad);
  }
  for (const form of rad.displayForms) {
    if (!RADICAL_BY_FORM.has(form)) {
      RADICAL_BY_FORM.set(form, rad);
    }
  }
}

const CHAR_TO_RADICAL_ID = new Map<string, number>();
for (const [idStr, charsStr] of Object.entries(RADICAL_GROUPS)) {
  const radId = Number(idStr);
  for (const ch of Array.from(charsStr)) {
    if (!CHAR_TO_RADICAL_ID.has(ch)) {
      CHAR_TO_RADICAL_ID.set(ch, radId);
    }
  }
}
for (const rad of KANGXI_RADICALS) {
  if (!CHAR_TO_RADICAL_ID.has(rad.char)) {
    CHAR_TO_RADICAL_ID.set(rad.char, rad.id);
  }
  for (const form of rad.displayForms) {
    if (!CHAR_TO_RADICAL_ID.has(form)) {
      CHAR_TO_RADICAL_ID.set(form, rad.id);
    }
  }
}

export function getRadicalById(id: number): KangxiRadical | undefined {
  return RADICAL_BY_ID.get(id);
}

export function lookupCharacterRadical(
  char: string,
  vocabWords?: VocabWord[]
): CharRadicalInfo | null {
  const ch = Array.from(String(char || "").trim())[0];
  if (!ch) return null;

  // 1. Direct radical glyph or variant check
  const directRad = RADICAL_BY_FORM.get(ch);
  const mappedId = CHAR_TO_RADICAL_ID.get(ch);
  const resolvedRad =
    (mappedId ? RADICAL_BY_ID.get(mappedId) : undefined) || directRad;

  if (resolvedRad) {
    const structNote =
      CHAR_STRUCT_NOTES[ch] ||
      (resolvedRad.displayForms.includes(ch)
        ? `Chữ tự thân là bộ ${resolvedRad.nameVi} (${resolvedRad.char} · ${resolvedRad.meaning})`
        : `Chứa bộ ${resolvedRad.nameVi} (${resolvedRad.displayForms.join(" / ")}) · ${resolvedRad.meaning}`);
    return {
      char: ch,
      radical: resolvedRad,
      structNote,
    };
  }

  // 2. Fallback scan curated/custom VocabWord radicalNote for any single-char word or note mentioning this char
  if (vocabWords && vocabWords.length > 0) {
    const exactSingle = vocabWords.find(
      (w) => w.hanzi === ch && w.radicalNote && !w.radicalNote.startsWith("Từ gồm ")
    );
    const matchingWord =
      exactSingle ||
      vocabWords.find(
        (w) =>
          w.hanzi.includes(ch) &&
          w.radicalNote &&
          !w.radicalNote.startsWith("Từ gồm ")
      );
    if (matchingWord?.radicalNote) {
      for (const rad of KANGXI_RADICALS) {
        if (
          matchingWord.radicalNote.includes(`bộ ${rad.nameVi}`) ||
          matchingWord.radicalNote.includes(`(${rad.char})`) ||
          rad.displayForms.some((f) => matchingWord.radicalNote.includes(f))
        ) {
          return {
            char: ch,
            radical: rad,
            structNote: matchingWord.radicalNote,
          };
        }
      }
    }
  }

  return null;
}

export function findWordsWithRadical(
  radical: KangxiRadical,
  words: VocabWord[],
  limit = 18
): VocabWord[] {
  const targetForms = new Set<string>([radical.char, ...radical.displayForms]);
  const groupChars = RADICAL_GROUPS[radical.id] || "";
  for (const ch of Array.from(groupChars)) {
    targetForms.add(ch);
  }

  const matched: VocabWord[] = [];
  const seenIds = new Set<string>();
  const nameToken = `bộ ${radical.nameVi.toLowerCase()}`;

  for (const word of words) {
    if (seenIds.has(word.id)) continue;
    const hasChar = Array.from(word.hanzi).some((c) => targetForms.has(c));
    const hasNote =
      word.radicalNote &&
      !word.radicalNote.startsWith("Từ gồm ") &&
      word.radicalNote.toLowerCase().includes(nameToken);

    if (hasChar || hasNote) {
      seenIds.add(word.id);
      matched.push(word);
      if (matched.length >= limit) break;
    }
  }

  return matched;
}
