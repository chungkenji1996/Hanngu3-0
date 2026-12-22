import { ReadingPassage } from "../types/hsk";

export const READING_PASSAGES: ReadingPassage[] = [
  // ================= HSK 1 =================
  {
    id: "rp-h1-1",
    level: 1,
    title: "Một ngày học tập của Minh",
    topic: "Sinh hoạt hàng ngày",
    hanzi:
      "我叫小明，我是越南学生。我每天早上七点起床，八点去学校上课。中午我在学校食堂吃午饭，下午和朋友一起去图书馆学习汉语。我觉得汉语很有意思。",
    pinyin:
      "Wǒ jiào Xiǎo Míng, wǒ shì Yuè nán xué sheng. Wǒ měi tiān zǎo shang qī diǎn qǐ chuáng, bā diǎn qù xué xiào shàng kè. Zhōng wǔ wǒ zài xué xiào shí táng chī wǔ fàn, xià wǔ hé péng you yì qǐ qù tú shū guǎn xué xí Hàn yǔ. Wǒ jué de Hàn yǔ hěn yǒu yì si.",
    meaning:
      "Mình tên là Tiểu Minh, mình là sinh viên Việt Nam. Mỗi sáng mình thức dậy lúc 7 giờ, 8 giờ đến trường lên lớp. Buổi trưa mình ăn cơm trưa ở nhà ăn của trường, buổi chiều cùng bạn đi thư viện học tiếng Trung. Mình cảm thấy tiếng Trung rất thú vị.",
    sentences: [
      {
        hanzi: "我叫小明，我是越南学生。",
        pinyin: "Wǒ jiào Xiǎo Míng, wǒ shì Yuè nán xué sheng.",
        meaning: "Mình tên là Tiểu Minh, mình là sinh viên Việt Nam.",
      },
      {
        hanzi: "我每天早上七点起床，八点去学校上课。",
        pinyin: "Wǒ měi tiān zǎo shang qī diǎn qǐ chuáng, bā diǎn qù xué xiào shàng kè.",
        meaning: "Mỗi sáng mình thức dậy lúc 7 giờ, 8 giờ đến trường lên lớp.",
      },
      {
        hanzi: "中午我在学校食堂吃午饭，下午和朋友一起去图书馆学习汉语。",
        pinyin: "Zhōng wǔ wǒ zài xué xiào shí táng chī wǔ fàn, xià wǔ hé péng you yì qǐ qù tú shū guǎn xué xí Hàn yǔ.",
        meaning: "Buổi trưa mình ăn cơm trưa ở nhà ăn của trường, buổi chiều cùng bạn đi thư viện học tiếng Trung.",
      },
      {
        hanzi: "我觉得汉语很有意思。",
        pinyin: "Wǒ jué de Hàn yǔ hěn yǒu yì si.",
        meaning: "Mình cảm thấy tiếng Trung rất thú vị.",
      },
    ],
    keyVocabulary: [
      { hanzi: "起床", pinyin: "qǐ chuáng", sinoVietnamese: "khởi sàng", meaning: "thức dậy", hskLevel: "HSK 1" },
      { hanzi: "食堂", pinyin: "shí táng", sinoVietnamese: "thực đường", meaning: "nhà ăn tập thể", hskLevel: "HSK 1" },
      { hanzi: "图书馆", pinyin: "tú shū guǎn", sinoVietnamese: "đồ thư quán", meaning: "thư viện", hskLevel: "HSK 1" },
      { hanzi: "有意思", pinyin: "yǒu yì si", sinoVietnamese: "hữu ý tứ", meaning: "thú vị, hay", hskLevel: "HSK 1" },
    ],
  },
  {
    id: "rp-h1-2",
    level: 1,
    title: "Đi mua trái cây cùng mẹ",
    topic: "Mua sắm",
    hanzi:
      "今天天气很好，我和妈妈去商店买水果。这里的苹果很甜，十块钱一斤。妈妈买了三斤苹果和两个大西瓜。回家的路上，我们都很高兴。",
    pinyin:
      "Jīn tiān tiān qì hěn hǎo, wǒ hé mā ma qù shāng diàn mǎi shuǐ guǒ. Zhè lǐ de píng guǒ hěn tián, shí kuài qián yì jīn. Mā ma mǎi le sān jīn píng guǒ hé liǎng gè dà xī guā. Huí jiā de lù shàng, wǒ men dōu hěn gāo xìng.",
    meaning:
      "Hôm nay thời tiết rất đẹp, mình và mẹ đi cửa hàng mua trái cây. Táo ở đây rất ngọt, 10 tệ một cân (500g). Mẹ đã mua 3 cân táo và 2 quả dưa hấu lớn. Trên đường về nhà, cả hai mẹ con đều rất vui.",
    sentences: [
      {
        hanzi: "今天天气很好，我和妈妈去商店买水果。",
        pinyin: "Jīn tiān tiān qì hěn hǎo, wǒ hé mā ma qù shāng diàn mǎi shuǐ guǒ.",
        meaning: "Hôm nay thời tiết rất đẹp, mình và mẹ đi cửa hàng mua trái cây.",
      },
      {
        hanzi: "这里的苹果很甜，十块钱一斤。",
        pinyin: "Zhè lǐ de píng guǒ hěn tián, shí kuài qián yì jīn.",
        meaning: "Táo ở đây rất ngọt, 10 tệ một cân.",
      },
      {
        hanzi: "妈妈买了三斤苹果和两个大西瓜。",
        pinyin: "Mā ma mǎi le sān jīn píng guǒ hé liǎng gè dà xī guā.",
        meaning: "Mẹ đã mua 3 cân táo và 2 quả dưa hấu lớn.",
      },
      {
        hanzi: "回家的路上，我们都很高兴。",
        pinyin: "Huí jiā de lù shàng, wǒ men dōu hěn gāo xìng.",
        meaning: "Trên đường về nhà, chúng tôi đều rất vui.",
      },
    ],
    keyVocabulary: [
      { hanzi: "商店", pinyin: "shāng diàn", sinoVietnamese: "thương điếm", meaning: "cửa hàng", hskLevel: "HSK 1" },
      { hanzi: "水果", pinyin: "shuǐ guǒ", sinoVietnamese: "thủy quả", meaning: "hoa quả, trái cây", hskLevel: "HSK 1" },
      { hanzi: "西瓜", pinyin: "xī guā", sinoVietnamese: "tây qua", meaning: "dưa hấu", hskLevel: "HSK 1" },
    ],
  },
  {
    id: "rp-h1-3",
    level: 1,
    title: "Gia đình nhỏ của tôi",
    topic: "Gia đình",
    hanzi:
      "我家有四口人：爸爸、妈妈、妹妹和我。爸爸是医生，他每天在医院工作。妈妈是小学老师，她非常喜欢学生。周末我们常常在家里做饭，一起看电影。",
    pinyin:
      "Wǒ jiā yǒu sì kǒu rén: bà ba, mā ma, mèi mei hé wǒ. Bà ba shì yī shēng, tā měi tiān zài yī yuàn gōng zuò. Mā ma shì xiǎo xué lǎo shī, tā fēi cháng xǐ huan xué sheng. Zhōu mò wǒ men cháng cháng zài jiā lǐ zuò fàn, yì qǐ kàn diàn yǐng.",
    meaning:
      "Nhà mình có 4 người: bố, mẹ, em gái và mình. Bố là bác sĩ, mỗi ngày bố làm việc ở bệnh viện. Mẹ là giáo viên tiểu học, mẹ vô cùng yêu quý học sinh. Cuối tuần chúng mình thường nấu cơm ở nhà và cùng nhau xem phim.",
    sentences: [
      {
        hanzi: "我家有四口人：爸爸、妈妈、妹妹和我。",
        pinyin: "Wǒ jiā yǒu sì kǒu rén: bà ba, mā ma, mèi mei hé wǒ.",
        meaning: "Nhà mình có 4 người: bố, mẹ, em gái và mình.",
      },
      {
        hanzi: "爸爸是医生，他每天在医院工作。",
        pinyin: "Bà ba shì yī shēng, tā měi tiān zài yī yuàn gōng zuò.",
        meaning: "Bố là bác sĩ, mỗi ngày bố làm việc ở bệnh viện.",
      },
      {
        hanzi: "妈妈是小学老师，她非常喜欢学生。",
        pinyin: "Mā ma shì xiǎo xué lǎo shī, tā fēi cháng xǐ huan xué sheng.",
        meaning: "Mẹ là giáo viên tiểu học, mẹ rất yêu quý học sinh.",
      },
      {
        hanzi: "周末我们常常在家里做饭，一起看电影。",
        pinyin: "Zhōu mò wǒ men cháng cháng zài jiā lǐ zuò fàn, yì qǐ kàn diàn yǐng.",
        meaning: "Cuối tuần chúng mình thường nấu cơm ở nhà, cùng nhau xem phim.",
      },
    ],
    keyVocabulary: [
      { hanzi: "医院", pinyin: "yī yuàn", sinoVietnamese: "y viện", meaning: "bệnh viện", hskLevel: "HSK 1" },
      { hanzi: "小学", pinyin: "xiǎo xué", sinoVietnamese: "tiểu học", meaning: "trường tiểu học", hskLevel: "HSK 1" },
      { hanzi: "常常", pinyin: "cháng cháng", sinoVietnamese: "thường thường", meaning: "thường xuyên", hskLevel: "HSK 1" },
    ],
  },

  // ================= HSK 2 =================
  {
    id: "rp-h2-1",
    level: 2,
    title: "Thói quen chạy bộ buổi sáng",
    topic: "Sức khỏe",
    hanzi:
      "去年冬天我常常感冒，身体不太好。从今年春天开始，我每天早上六点半都去公园跑步。每次跑三十分钟左右，虽然有点儿累，但是现在我觉得比以前健康多了。",
    pinyin:
      "Qù nián dōng tiān wǒ cháng cháng gǎn mào, shēn tǐ bú tài hǎo. Cóng jīn nián chūn tiān kāi shǐ, wǒ měi tiān zǎo shang liù diǎn bàn dōu qù gōng yuán pǎo bù. Měi cì pǎo sān shí fēn zhōng zuǒ yòu, suī rán yǒu diǎnr lèi, dàn shì xiàn zài wǒ jué de bǐ yǐ qián jiàn kāng duō le.",
    meaning:
      "Mùa đông năm ngoái tôi thường xuyên bị cảm, sức khỏe không tốt lắm. Bắt đầu từ mùa xuân năm nay, sáng nào lúc 6 giờ rưỡi tôi cũng ra công viên chạy bộ. Mỗi lần chạy khoảng 30 phút, tuy hơi mệt một chút nhưng bây giờ tôi thấy khỏe mạnh hơn trước nhiều rồi.",
    sentences: [
      {
        hanzi: "去年冬天我常常感冒，身体不太好。",
        pinyin: "Qù nián dōng tiān wǒ cháng cháng gǎn mào, shēn tǐ bú tài hǎo.",
        meaning: "Mùa đông năm ngoái tôi thường bị cảm, sức khỏe không được tốt.",
      },
      {
        hanzi: "从今年春天开始，我每天早上六点半都去公园跑步。",
        pinyin: "Cóng jīn nián chūn tiān kāi shǐ, wǒ měi tiān zǎo shang liù diǎn bàn dōu qù gōng yuán pǎo bù.",
        meaning: "Bắt đầu từ mùa xuân năm nay, sáng nào lúc 6 giờ rưỡi tôi cũng ra công viên chạy bộ.",
      },
      {
        hanzi: "每次跑三十分钟左右，虽然有点儿累，但是现在我觉得比以前健康多了。",
        pinyin: "Měi cì pǎo sān shí fēn zhōng zuǒ yòu, suī rán yǒu diǎnr lèi, dàn shì xiàn zài wǒ jué de bǐ yǐ qián jiàn kāng duō le.",
        meaning: "Mỗi lần chạy khoảng 30 phút, tuy hơi mệt chút nhưng hiện tại tôi thấy khỏe hơn trước nhiều rồi.",
      },
    ],
    keyVocabulary: [
      { hanzi: "感冒", pinyin: "gǎn mào", sinoVietnamese: "cảm mạo", meaning: "bị cảm", hskLevel: "HSK 2" },
      { hanzi: "左右", pinyin: "zuǒ yòu", sinoVietnamese: "tả hữu", meaning: "khoảng chừng", hskLevel: "HSK 2" },
      { hanzi: "健康", pinyin: "jiàn kāng", sinoVietnamese: "kiện khang", meaning: "khỏe mạnh", hskLevel: "HSK 2" },
    ],
  },
  {
    id: "rp-h2-2",
    level: 2,
    title: "Chuyến du lịch đầu tiên tới Bắc Kinh",
    topic: "Du lịch",
    hanzi:
      "下个月我和好朋友打算坐飞机去北京旅游。我们准备在那里玩儿五天，参观长城和故宫，还要品尝正宗的北京烤鸭。我已经买好了机票，希望一切顺利！",
    pinyin:
      "Xià gè yuè wǒ hé hǎo péng you dǎ suàn zuò fēi jī qù Běi jīng lǚ yóu. Wǒ men zhǔn bèi zài nà lǐ wánr wǔ tiān, cān guān Cháng chéng hé Gù gōng, hái yào pǐn cháng zhèng zōng de Běi jīng kǎo yā. Wǒ yǐ jīng mǎi hǎo le jī piào, xī wàng yí qiè shùn lì!",
    meaning:
      "Tháng sau mình và bạn thân dự định đi máy bay tới Bắc Kinh du lịch. Chúng mình chuẩn bị chơi ở đó 5 ngày, tham quan Vạn Lý Trường Thành và Cố Cung, còn muốn thưởng thức vịt quay Bắc Kinh chính hiệu nữa. Mình đã mua xong vé máy bay rồi, hy vọng mọi việc thuận lợi!",
    sentences: [
      {
        hanzi: "下个月我和好朋友打算坐飞机去北京旅游。",
        pinyin: "Xià gè yuè wǒ hé hǎo péng you dǎ suàn zuò fēi jī qù Běi jīng lǚ yóu.",
        meaning: "Tháng sau mình và bạn thân dự định đi máy bay tới Bắc Kinh du lịch.",
      },
      {
        hanzi: "我们准备在那里玩儿五天，参观长城和故宫，还要品尝正宗的北京烤鸭。",
        pinyin: "Wǒ men zhǔn bèi zài nà lǐ wánr wǔ tiān, cān guān Cháng chéng hé Gù gōng, hái yào pǐn cháng zhèng zōng de Běi jīng kǎo yā.",
        meaning: "Chúng mình định chơi ở đó 5 ngày, tham quan Trường Thành và Cố Cung, còn thưởng thức vịt quay Bắc Kinh chính hiệu.",
      },
      {
        hanzi: "我已经买好了机票，希望一切顺利！",
        pinyin: "Wǒ yǐ jīng mǎi hǎo le jī piào, xī wàng yí qiè shùn lì!",
        meaning: "Mình đã mua xong vé máy bay rồi, hy vọng mọi thứ suôn sẻ!",
      },
    ],
    keyVocabulary: [
      { hanzi: "打算", pinyin: "dǎ suàn", sinoVietnamese: "đả toán", meaning: "dự định", hskLevel: "HSK 2" },
      { hanzi: "参观", pinyin: "cān guān", sinoVietnamese: "tham quan", meaning: "tham quan", hskLevel: "HSK 2" },
      { hanzi: "顺利", pinyin: "shùn lì", sinoVietnamese: "thuận lợi", meaning: "thuận lợi, suôn sẻ", hskLevel: "HSK 2" },
    ],
  },
  {
    id: "rp-h2-3",
    level: 2,
    title: "Chuẩn bị cho kỳ thi HSK",
    topic: "Học tập",
    hanzi:
      "下星期六我就要参加汉语考试了，所以我最近每天晚上都认真复习生词和语法。遇到不懂的问题，我就会发微信问王老师。老师总是耐心地帮我解答，让我越来越有信心。",
    pinyin:
      "Xià xīng qī liù wǒ jiù yào cān jiā Hàn yǔ kǎo shì le, suǒ yǐ wǒ zuì jìn měi tiān wǎn shang dōu rèn zhēn fù xí shēng cí hé yǔ fǎ. Yù dào bù dǒng de wèn tí, wǒ jiù huì fā Wēi xìn wèn Wáng lǎo shī. Lǎo shī zǒng shì nài xīn de bāng wǒ jiě dá, ràng wǒ yuè lái yuè yǒu xìn xīn.",
    meaning:
      "Thứ Bảy tuần sau mình sẽ thi tiếng Trung rồi, vì vậy dạo này tối nào mình cũng chăm chỉ ôn tập từ mới và ngữ pháp. Gặp câu hỏi chưa hiểu, mình liền nhắn WeChat hỏi thầy Vương. Thầy luôn kiên nhẫn giải đáp giúp mình, khiến mình ngày càng tự tin hơn.",
    sentences: [
      {
        hanzi: "下星期六我就要参加汉语考试了，所以我最近每天晚上都认真复习生词和语法。",
        pinyin: "Xià xīng qī liù wǒ jiù yào cān jiā Hàn yǔ kǎo shì le, suǒ yǐ wǒ zuì jìn měi tiān wǎn shang dōu rèn zhēn fù xí shēng cí hé yǔ fǎ.",
        meaning: "Thứ Bảy tuần sau mình sẽ thi tiếng Trung rồi, nên dạo này tối nào mình cũng nghiêm túc ôn từ mới và ngữ pháp.",
      },
      {
        hanzi: "遇到不懂的问题，我就会发微信问王老师。",
        pinyin: "Yù dào bù dǒng de wèn tí, wǒ jiù huì fā Wēi xìn wèn Wáng lǎo shī.",
        meaning: "Gặp vấn đề không hiểu, mình liền gửi tin WeChat hỏi thầy Vương.",
      },
      {
        hanzi: "老师总是耐心地帮我解答，让我越来越有信心。",
        pinyin: "Lǎo shī zǒng shì nài xīn de bāng wǒ jiě dá, ràng wǒ yuè lái yuè yǒu xìn xīn.",
        meaning: "Thầy luôn kiên nhẫn giải đáp giúp mình, giúp mình ngày càng có thêm tự tin.",
      },
    ],
    keyVocabulary: [
      { hanzi: "复习", pinyin: "fù xí", sinoVietnamese: "ôn tập", meaning: "ôn tập", hskLevel: "HSK 2" },
      { hanzi: "耐心", pinyin: "nài xīn", sinoVietnamese: "nại tâm", meaning: "kiên nhẫn", hskLevel: "HSK 2" },
      { hanzi: "信心", pinyin: "xìn xīn", sinoVietnamese: "tín tâm", meaning: "sự tự tin", hskLevel: "HSK 2" },
    ],
  },

  // ================= HSK 3 =================
  {
    id: "rp-h3-1",
    level: 3,
    title: "Bí quyết nhớ chữ Hán lâu hơn",
    topic: "Phương pháp học",
    hanzi:
      "刚开始学中文的时候，我觉得汉字很难记住，写完没几天就忘了。后来老师告诉我，可以先了解每个字的偏旁部首，再按照正确的笔顺练习。坚持了两个月以后，我不仅能认出很多字，而且写字的速度也提高了不少。",
    pinyin:
      "Gāng kāi shǐ xué Zhōng wén de shí hou, wǒ jué de Hàn zì hěn nán jì zhù, xiě wán méi jǐ tiān jiù wàng le. Hòu lái lǎo shī gào su wǒ, kě yǐ xiān liǎo jiě měi gè zì de piān páng bù shǒu, zài àn zhào zhèng què de bǐ shùn liàn xí. Jiān chí le liǎng gè yuè yǐ hòu, wǒ bù jǐn néng rèn chū hěn duō zì, ér qiě xiě zì de sù dù yě tí gāo le bù shǎo.",
    meaning:
      "Lúc mới bắt đầu học tiếng Trung, tôi thấy chữ Hán rất khó nhớ, viết xong chưa được mấy ngày đã quên. Sau đó thầy giáo nói với tôi có thể tìm hiểu bộ thủ của từng chữ trước, rồi luyện theo đúng thứ tự nét. Kiên trì được hai tháng, tôi không chỉ nhận mặt được rất nhiều chữ mà tốc độ viết chữ cũng tăng lên đáng kể.",
    sentences: [
      {
        hanzi: "刚开始学中文的时候，我觉得汉字很难记住，写完没几天就忘了。",
        pinyin: "Gāng kāi shǐ xué Zhōng wén de shí hou, wǒ jué de Hàn zì hěn nán jì zhù, xiě wán méi jǐ tiān jiù wàng le.",
        meaning: "Lúc mới bắt đầu học tiếng Trung, tôi thấy chữ Hán rất khó nhớ, viết xong mấy hôm đã quên mất.",
      },
      {
        hanzi: "后来老师告诉我，可以先了解每个字的偏旁部首，再按照正确的笔顺练习。",
        pinyin: "Hòu lái lǎo shī gào su wǒ, kě yǐ xiān liǎo jiě měi gè zì de piān páng bù shǒu, zài àn zhào zhèng què de bǐ shùn liàn xí.",
        meaning: "Sau đó thầy bảo tôi có thể hiểu rõ bộ thủ của mỗi chữ trước, rồi luyện tập theo đúng thứ tự nét.",
      },
      {
        hanzi: "坚持了两个月以后，我不仅能认出很多字，而且写字的速度也提高了不少。",
        pinyin: "Jiān chí le liǎng gè yuè yǐ hòu, wǒ bù jǐn néng rèn chū hěn duō zì, ér qiě xiě zì de sù dù yě tí gāo le bù shǎo.",
        meaning: "Sau khi kiên trì hai tháng, tôi không những nhận ra được nhiều chữ mà tốc độ viết chữ cũng nâng cao lên không ít.",
      },
    ],
    keyVocabulary: [
      { hanzi: "偏旁部首", pinyin: "piān páng bù shǒu", sinoVietnamese: "thiên bàng bộ thủ", meaning: "bộ thủ chữ Hán", hskLevel: "HSK 3" },
      { hanzi: "笔顺", pinyin: "bǐ shùn", sinoVietnamese: "bút thuận", meaning: "thứ tự nét viết", hskLevel: "HSK 3" },
      { hanzi: "提高", pinyin: "tí gāo", sinoVietnamese: "đề cao", meaning: "nâng cao, cải thiện", hskLevel: "HSK 3" },
    ],
  },
  {
    id: "rp-h3-2",
    level: 3,
    title: "Chuyển nhà gần ga tàu điện ngầm",
    topic: "Đời sống",
    hanzi:
      "为了上班更方便，我上周末刚搬到了地铁站附近的一套新房子。新房子虽然面积不算太大，但是房间既明亮又干净，阳台外面还能看到一个小公园。现在我每天早上可以多睡半个小时，再也不用担心路上堵车了。",
    pinyin:
      "Wèi le shàng bān gèng fāng biàn, wǒ shàng zhōu mò gāng bān dào le dì tiě zhàn fù jìn de yí tào xīn fáng zi. Xīn fáng zi suī rán miàn jī bú suàn tài dà, dàn shì fáng jiān jì míng liàng yòu gān jìng, yáng tái wài miàn hái néng kàn dào yí gè xiǎo gōng yuán. Xiàn zài wǒ měi tiān zǎo shang kě yǐ duō shuì bàn gè xiǎo shí, zài yě bú yòng dān xīn lù shàng dǔ chē le.",
    meaning:
      "Để đi làm thuận tiện hơn, cuối tuần trước tôi vừa chuyển tới một căn hộ mới gần ga tàu điện ngầm. Nhà mới tuy diện tích không tính là quá rộng nhưng phòng vừa sáng sủa vừa sạch sẽ, ngoài ban công còn nhìn thấy một công viên nhỏ. Giờ đây mỗi sáng tôi có thể ngủ thêm nửa tiếng, không bao giờ phải lo kẹt xe trên đường nữa.",
    sentences: [
      {
        hanzi: "为了上班更方便，我上周末刚搬到了地铁站附近的一套新房子。",
        pinyin: "Wèi le shàng bān gèng fāng biàn, wǒ shàng zhōu mò gāng bān dào le dì tiě zhàn fù jìn de yí tào xīn fáng zi.",
        meaning: "Để đi làm tiện hơn, cuối tuần trước tôi vừa chuyển tới căn hộ mới gần ga tàu điện ngầm.",
      },
      {
        hanzi: "新房子虽然面积不算太大，但是房间既明亮又干净，阳台外面还能看到一个小公园。",
        pinyin: "Xīn fáng zi suī rán miàn jī bú suàn tài dà, dàn shì fáng jiān jì míng liàng yòu gān jìng, yáng tái wài miàn hái néng kàn dào yí gè xiǎo gōng yuán.",
        meaning: "Nhà mới tuy diện tích không quá lớn, nhưng phòng vừa sáng vừa sạch, ngoài ban công còn ngắm được công viên nhỏ.",
      },
      {
        hanzi: "现在我每天早上可以多睡半个小时，再也不用担心路上堵车了。",
        pinyin: "Xiàn zài wǒ měi tiān zǎo shang kě yǐ duō shuì bàn gè xiǎo shí, zài yě bú yòng dān xīn lù shàng dǔ chē le.",
        meaning: "Giờ sáng nào tôi cũng ngủ thêm được nửa tiếng, không còn phải lo tắc đường nữa.",
      },
    ],
    keyVocabulary: [
      { hanzi: "面积", pinyin: "miàn jī", sinoVietnamese: "diện tích", meaning: "diện tích", hskLevel: "HSK 3" },
      { hanzi: "阳台", pinyin: "yáng tái", sinoVietnamese: "dương đài", meaning: "ban công", hskLevel: "HSK 3" },
      { hanzi: "堵车", pinyin: "dǔ chē", sinoVietnamese: "đổ xa", meaning: "tắc đường", hskLevel: "HSK 3" },
    ],
  },
  {
    id: "rp-h3-3",
    level: 3,
    title: "Văn hóa uống trà chiều",
    topic: "Văn hóa",
    hanzi:
      "中国人自古以来就非常喜欢喝茶，无论是待客还是休息，桌上常常少不了一壶热茶。不同的季节适合喝不同的茶，比如夏天喝绿茶比较解渴，冬天喝红茶更能暖身。对我来说，周末泡一壶好茶、静静地看书是最舒服的放松方式。",
    pinyin:
      "Zhōng guó rén zì gǔ yǐ lái jiù fēi cháng xǐ huan hē chá, wú lùn shì dài kè hái shi xiū xi, zhuō shàng cháng cháng shǎo bu liǎo yì hú rè chá. Bù tóng de jì jié shì hé hē bù tóng de chá, bǐ rú xià tiān hē lǜ chá bǐ jiào jiě kě, dōng tiān hē hóng chá gèng néng nuǎn shēn. Duì wǒ lái shuō, zhōu mò pào yì hú hǎo chá, jìng jìng de kàn shū shì zuì shū fu de fàng sōng fāng shì.",
    meaning:
      "Người Trung Quốc từ xưa tới nay đều rất thích uống trà, bất kể tiếp khách hay nghỉ ngơi, trên bàn thường không thể thiếu một ấm trà nóng. Các mùa khác nhau thích hợp uống loại trà khác nhau, ví dụ mùa hè uống trà xanh khá giải khát, mùa đông uống hồng trà càng giúp ấm người. Với tôi, cuối tuần pha một ấm trà ngon, lặng lẽ đọc sách là cách thư giãn dễ chịu nhất.",
    sentences: [
      {
        hanzi: "中国人自古以来就非常喜欢喝茶，无论是待客还是休息，桌上常常少不了一壶热茶。",
        pinyin: "Zhōng guó rén zì gǔ yǐ lái jiù fēi cháng xǐ huan hē chá, wú lùn shì dài kè hái shi xiū xi, zhuō shàng cháng cháng shǎo bu liǎo yì hú rè chá.",
        meaning: "Người Trung Quốc từ xưa đã rất thích uống trà, dù tiếp khách hay nghỉ ngơi trên bàn thường khó thiếu một ấm trà nóng.",
      },
      {
        hanzi: "不同的季节适合喝不同的茶，比如夏天喝绿茶比较解渴，冬天喝红茶更能暖身。",
        pinyin: "Bù tóng de jì jié shì hé hē bù tóng de chá, bǐ rú xià tiān hē lǜ chá bǐ jiào jiě kě, dōng tiān hē hóng chá gèng néng nuǎn shēn.",
        meaning: "Mùa khác nhau hợp uống loại trà khác nhau, chẳng hạn hè uống trà xanh giải khát hơn, đông uống hồng trà giữ ấm tốt hơn.",
      },
      {
        hanzi: "对我来说，周末泡一壶好茶、静静地看书是最舒服的放松方式。",
        pinyin: "Duì wǒ lái shuō, zhōu mò pào yì hú hǎo chá, jìng jìng de kàn shū shì zuì shū fu de fàng sōng fāng shì.",
        meaning: "Với tôi, cuối tuần pha ấm trà ngon rồi lặng lẽ đọc sách là cách thư giãn thoải mái nhất.",
      },
    ],
    keyVocabulary: [
      { hanzi: "无论", pinyin: "wú lùn", sinoVietnamese: "vô luận", meaning: "bất kể, dù là", hskLevel: "HSK 3" },
      { hanzi: "季节", pinyin: "jì jié", sinoVietnamese: "quý tiết", meaning: "mùa", hskLevel: "HSK 3" },
      { hanzi: "放松", pinyin: "fàng sōng", sinoVietnamese: "phóng tùng", meaning: "thư giãn", hskLevel: "HSK 3" },
    ],
  },

  // ================= HSK 4 =================
  {
    id: "rp-h4-1",
    level: 4,
    title: "Quản lý thời gian trong công việc",
    topic: "Công sở",
    hanzi:
      "在现代职场中，很多人每天都觉得时间不够用，其实问题往往不在于任务太多，而在于缺乏合理的时间管理。如果我们每天早上先列出最重要的三件事，把精力集中在核心目标上，工作效率就会大大提升。此外，工作之余也应该学会适当休息，只有保持良好的状态，才能走得更远。",
    pinyin:
      "Zài xiàn dài zhí chǎng zhōng, hěn duō rén měi tiān dōu jué de shí jiān bú gòu yòng, qí shí wèn tí wǎng wǎng bú zài yú rèn wu tài duō, ér zài yú quē fá hé lǐ de shí jiān guǎn lǐ. Rú guǒ wǒ men měi tiān zǎo shang xiān liè chū zuì zhòng yào de sān jiàn shì, bǎ jīng lì jí zhōng zài hé xīn mù biāo shàng, gōng zuò xiào lǜ jiù huì dà dà tí shēng. Cǐ wài, gōng zuò zhī yú yě yīng gāi xué huì shì dàng xiū xi, zhǐ yǒu bǎo chí liáng hǎo de zhuàng tài, cái néng zǒu de gèng yuǎn.",
    meaning:
      "Trong môi trường công sở hiện đại, nhiều người mỗi ngày đều cảm thấy không đủ thời gian, thực ra vấn đề thường không nằm ở việc quá nhiều nhiệm vụ, mà ở chỗ thiếu quản lý thời gian hợp lý. Nếu mỗi sáng chúng ta liệt kê ba việc quan trọng nhất trước rồi tập trung sức lực vào mục tiêu cốt lõi, hiệu suất làm việc sẽ tăng lên rất nhiều. Ngoài ra, ngoài giờ làm cũng nên học cách nghỉ ngơi thích hợp, chỉ khi giữ trạng thái tốt mới có thể đi xa hơn.",
    sentences: [
      {
        hanzi: "在现代职场中，很多人每天都觉得时间不够用，其实问题往往不在于任务太多，而在于缺乏合理的时间管理。",
        pinyin: "Zài xiàn dài zhí chǎng zhōng, hěn duō rén měi tiān dōu jué de shí jiān bú gòu yòng, qí shí wèn tí wǎng wǎng bú zài yú rèn wu tài duō, ér zài yú quē fá hé lǐ de shí jiān guǎn lǐ.",
        meaning: "Trong công sở hiện đại, nhiều người ngày nào cũng thấy thiếu thời gian, thực chất vấn đề thường không nằm ở quá nhiều việc mà do thiếu quản lý thời gian hợp lý.",
      },
      {
        hanzi: "如果我们每天早上先列出最重要的三件事，把精力集中在核心目标上，工作效率就会大大提升。",
        pinyin: "Rú guǒ wǒ men měi tiān zǎo shang xiān liè chū zuì zhòng yào de sān jiàn shì, bǎ jīng lì jí zhōng zài hé xīn mù biāo shàng, gōng zuò xiào lǜ jiù huì dà dà tí shēng.",
        meaning: "Nếu mỗi sáng liệt kê trước 3 việc quan trọng nhất, tập trung tâm sức vào mục tiêu cốt lõi, hiệu suất công việc sẽ nâng cao rõ rệt.",
      },
      {
        hanzi: "此外，工作之余也应该学会适当休息，只有保持良好的状态，才能走得更远。",
        pinyin: "Cǐ wài, gōng zuò zhī yú yě yīng gāi xué huì shì dàng xiū xi, zhǐ yǒu bǎo chí liáng hǎo de zhuàng tài, cái néng zǒu de gèng yuǎn.",
        meaning: "Hơn nữa, ngoài lúc làm việc cũng cần biết nghỉ ngơi hợp lý; chỉ khi giữ phong độ tốt mới tiến xa được.",
      },
    ],
    keyVocabulary: [
      { hanzi: "职场", pinyin: "zhí chǎng", sinoVietnamese: "chức trường", meaning: "môi trường công sở", hskLevel: "HSK 4" },
      { hanzi: "缺乏", pinyin: "quē fá", sinoVietnamese: "khuyết phạp", meaning: "thiếu thốn", hskLevel: "HSK 4" },
      { hanzi: "效率", pinyin: "xiào lǜ", sinoVietnamese: "hiệu suất", meaning: "hiệu suất", hskLevel: "HSK 5" },
    ],
  },
  {
    id: "rp-h4-2",
    level: 4,
    title: "Ngôn ngữ là cầu nối văn hóa",
    topic: "Giao lưu văn hóa",
    hanzi:
      "学习一门外语不仅仅是背诵单词和语法规则，更重要的是了解这门语言背后的文化与思维方式。通过和当地人交流，我们会发现许多看似微小的习惯，其实反映了一个民族的价值观。因此，保持开放与尊重的态度，能让我们在跨文化沟通中减少误解，收获真诚的友谊。",
    pinyin:
      "Xué xí yì mén wài yǔ bù jǐn jǐn shì bèi sòng dān cí hé yǔ fǎ guī zé, gèng zhòng yào de shì liǎo jiě zhè mén yǔ yán bèi hòu de wén huà yǔ sī wéi fāng shì. Tōng guò hé dāng dì rén jiāo liú, wǒ men huì fā xiàn xǔ duō kàn sì wēi xiǎo de xí guàn, qí shí fǎn yìng le yí gè mín zú de jià zhí guān. Yīn cǐ, bǎo chí kāi fàng yǔ zūn zhòng de tài dù, néng ràng wǒ men zài kuà wén huà gōu tōng zhōng jiǎn shǎo wù jiě, shōu huò zhēn chéng de yǒu yì.",
    meaning:
      "Học một ngoại ngữ không chỉ là học thuộc lòng từ vựng và quy tắc ngữ pháp, điều quan trọng hơn là hiểu nền văn hóa và lối tư duy phía sau ngôn ngữ đó. Thông qua giao lưu với người bản địa, chúng ta sẽ phát hiện nhiều thói quen tưởng chừng nhỏ bé kỳ thực phản ánh hệ giá trị của cả một dân tộc. Do đó, giữ thái độ cởi mở và tôn trọng sẽ giúp chúng ta giảm bớt hiểu lầm trong giao tiếp liên văn hóa và gặt hái tình bạn chân thành.",
    sentences: [
      {
        hanzi: "学习一门外语不仅仅是背诵单词和语法规则，更重要的是了解这门语言背后的文化与思维方式。",
        pinyin: "Xué xí yì mén wài yǔ bù jǐn jǐn shì bèi sòng dān cí hé yǔ fǎ guī zé, gèng zhòng yào de shì liǎo jiě zhè mén yǔ yán bèi hòu de wén huà yǔ sī wéi fāng shì.",
        meaning: "Học ngoại ngữ không chỉ là học thuộc từ vựng và quy tắc ngữ pháp, quan trọng hơn là hiểu văn hóa và cách tư duy sau ngôn ngữ ấy.",
      },
      {
        hanzi: "通过和当地人交流，我们会发现许多看似微小的习惯，其实反映了一个民族的价值观。",
        pinyin: "Tōng guò hé dāng dì rén jiāo liú, wǒ men huì fā xiàn xǔ duō kàn sì wēi xiǎo de xí guàn, qí shí fǎn yìng le yí gè mín zú de jià zhí guān.",
        meaning: "Qua giao tiếp với người bản xứ, ta sẽ thấy nhiều thói quen tưởng nhỏ bé thực ra phản ánh giá trị quan của một dân tộc.",
      },
      {
        hanzi: "因此，保持开放与尊重的态度，能让我们在跨文化沟通中减少误解，收获真诚的友谊。",
        pinyin: "Yīn cǐ, bǎo chí kāi fàng yǔ zūn zhòng de tài dù, néng ràng wǒ men zài kuà wén huà gōu tōng zhōng jiǎn shǎo wù jiě, shōu huò zhēn chéng de yǒu yì.",
        meaning: "Vì vậy, giữ thái độ cởi mở và tôn trọng giúp chúng ta giảm hiểu nhầm khi giao tiếp đa văn hóa và có được tình bạn chân thành.",
      },
    ],
    keyVocabulary: [
      { hanzi: "背诵", pinyin: "bèi sòng", sinoVietnamese: "bối tụng", meaning: "học thuộc lòng", hskLevel: "HSK 4" },
      { hanzi: "价值观", pinyin: "jià zhí guān", sinoVietnamese: "giá trị quan", meaning: "hệ giá trị", hskLevel: "HSK 5" },
      { hanzi: "误解", pinyin: "wù jiě", sinoVietnamese: "ngộ giải", meaning: "hiểu lầm", hskLevel: "HSK 4" },
    ],
  },
  {
    id: "rp-h4-3",
    level: 4,
    title: "Cân bằng giữa trực tuyến và đời thực",
    topic: "Đời sống & Công nghệ",
    hanzi:
      "智能手机让我们的日常联络和购物变得十分便利，但过度依赖屏幕也带来了一些困扰。不少人在聚会时习惯低头刷手机，反而忽略了身边亲友的感受。其实，试着在周末安排几个小时“离线时间”，陪家人聊聊天或到户外散步，会让心情平静许多。",
    pinyin:
      "Zhì néng shǒu jī ràng wǒ men de rì cháng lián luò hé gòu wù biàn de shí fēn biàn lì, dàn guò dù yī lài píng mù yě dài lái le yì xiē kùn rǎo. Bù shǎo rén zài jù huì shí xí guàn dī tóu shuā shǒu jī, fǎn ér hū lüè le shēn biān qīn yǒu de gǎn shòu. Qí shí, shì zhe zài zhōu mò ān pái jǐ gè xiǎo shí lí xiàn shí jiān, péi jiā rén liáo liao tiān huò dào hù wài sàn bù, huì ràng xīn qíng píng jìng xǔ duō.",
    meaning:
      "Điện thoại thông minh giúp việc liên lạc và mua sắm hàng ngày trở nên vô cùng tiện lợi, nhưng phụ thuộc quá mức vào màn hình cũng mang lại không ít phiền toái. Không ít người khi tụ họp có thói quen cúi đầu lướt điện thoại, vô tình bỏ quên cảm xúc của người thân bạn bè bên cạnh. Thật ra, thử sắp xếp vài tiếng 'ngoại tuyến' vào cuối tuần để trò chuyện cùng gia đình hoặc dạo bộ ngoài trời sẽ giúp tâm trạng bình yên hơn nhiều.",
    sentences: [
      {
        hanzi: "智能手机让我们的日常联络和购物变得十分便利，但过度依赖屏幕也带来了一些困扰。",
        pinyin: "Zhì néng shǒu jī ràng wǒ men de rì cháng lián luò hé gòu wù biàn de shí fēn biàn lì, dàn guò dù yī lài píng mù yě dài lái le yì xiē kùn rǎo.",
        meaning: "Smartphone giúp liên lạc và mua sắm hàng ngày rất tiện, nhưng quá lệ thuộc vào màn hình cũng gây ra nhiều phiền phức.",
      },
      {
        hanzi: "不少人在聚会时习惯低头刷手机，反而忽略了身边亲友的感受。",
        pinyin: "Bù shǎo rén zài jù huì shí xí guàn dī tóu shuā shǒu jī, fǎn ér hū lüè le shēn biān qīn yǒu de gǎn shòu.",
        meaning: "Nhiều người khi gặp mặt hay cúi đầu lướt điện thoại, lại bỏ qua cảm xúc của người thân bạn bè quanh mình.",
      },
      {
        hanzi: "其实，试着在周末安排几个小时“离线时间”，陪家人聊聊天或到户外散步，会让心情平静许多。",
        pinyin: "Qí shí, shì zhe zài zhōu mò ān pái jǐ gè xiǎo shí lí xiàn shí jiān, péi jiā rén liáo liao tiān huò dào hù wài sàn bù, huì ràng xīn qíng píng jìng xǔ duō.",
        meaning: "Thực ra thử dành vài giờ không kết nối mạng dịp cuối tuần để trò chuyện cùng gia đình hay đi dạo ngoài trời sẽ thấy lòng thư thái hơn nhiều.",
      },
    ],
    keyVocabulary: [
      { hanzi: "依赖", pinyin: "yī lài", sinoVietnamese: "y lại", meaning: "phụ thuộc, ỷ lại", hskLevel: "HSK 4" },
      { hanzi: "忽略", pinyin: "hū lüè", sinoVietnamese: "hốt lược", meaning: "xem nhẹ, bỏ qua", hskLevel: "HSK 4" },
      { hanzi: "平静", pinyin: "píng jìng", sinoVietnamese: "bình tĩnh", meaning: "yên bình, tĩnh lặng", hskLevel: "HSK 4" },
    ],
  },

  // ================= HSK 5 =================
  {
    id: "rp-h5-1",
    level: 5,
    title: "Giá trị của việc đọc sách sâu",
    topic: "Tri thức & Xã hội",
    hanzi:
      "在短视频和碎片化资讯盛行的今天，人们越来越习惯于快速浏览结论，却渐渐失去了耐心阅读长篇文章的能力。然而，真正具有系统性的思考往往诞生于安静而深入的阅读过程之中。当我们沉浸在一部经典著作里时，不仅是在获取信息，更是在与作者展开跨越时空的对话，从而不断拓展精神世界的边界。",
    pinyin:
      "Zài duǎn shì pín hé suì piàn huà zī xùn shèng xíng de jīn tiān, rén men yuè lái yuè xí guàn yú kuài sù liú lǎn jié lùn, què jiàn jiàn shī qù le nài xīn yuè dú cháng piān wén zhāng de néng lì. Rán ér, zhēn zhèng jù yǒu xì tǒng xìng de sī kǎo wǎng wǎng dàn shēng yú ān jìng ér shēn rù de yuè dú guò chéng zhī zhōng. Dāng wǒ men chén jìn zài yí bù jīng diǎn zhù zuò lǐ shí, bù jǐn shì zài huò qǔ xìn xī, gèng shì zài yǔ zuò zhě zhǎn kāi kuà yuè shí kōng de duì huà, cóng ér bú duàn tuò zhǎn jīng shén shì jiè de biān jiè.",
    meaning:
      "Trong thời đại video ngắn và tin tức phân mảnh thịnh hành ngày nay, con người ngày càng quen lướt nhanh qua kết luận, mà dần đánh mất sự kiên nhẫn đọc những bài viết dài. Tuy nhiên, tư duy có tính hệ thống thực sự thường nảy sinh trong quá trình đọc yên tĩnh và chuyên sâu. Khi đắm mình vào một tác phẩm kinh điển, ta không chỉ thu nhận thông tin mà còn đối thoại vượt không gian thời gian với tác giả, qua đó không ngừng mở rộng biên giới thế giới tinh thần.",
    sentences: [
      {
        hanzi: "在短视频和碎片化资讯盛行的今天，人们越来越习惯于快速浏览结论，却渐渐失去了耐心阅读长篇文章的能力。",
        pinyin: "Zài duǎn shì pín hé suì piàn huà zī xùn shèng xíng de jīn tiān, rén men yuè lái yuè xí guàn yú kuài sù liú lǎn jié lùn, què jiàn jiàn shī qù le nài xīn yuè dú cháng piān wén zhāng de néng lì.",
        meaning: "Ngày nay khi video ngắn và thông tin vụn vặt phổ biến, người ta quen xem lướt kết luận mà dần mất khả năng kiên nhẫn đọc bài dài.",
      },
      {
        hanzi: "然而，真正具有系统性的思考往往诞生于安静而深入的阅读过程之中。",
        pinyin: "Rán ér, zhēn zhèng jù yǒu xì tǒng xìng de sī kǎo wǎng wǎng dàn shēng yú ān jìng ér shēn rù de yuè dú guò chéng zhī zhōng.",
        meaning: "Song tư duy mang tính hệ thống thực thụ thường ra đời trong quá trình đọc tĩnh lặng và sâu sắc.",
      },
      {
        hanzi: "当我们沉浸在一部经典著作里时，不仅是在获取信息，更是在与作者展开跨越时空的对话，从而不断拓展精神世界的边界。",
        pinyin: "Dāng wǒ men chén jìn zài yí bù jīng diǎn zhù zuò lǐ shí, bù jǐn shì zài huò qǔ xìn xī, gèng shì zài yǔ zuò zhě zhǎn kāi kuà yuè shí kōng de duì huà, cóng ér bú duàn tuò zhǎn jīng shén shì jiè de biān jiè.",
        meaning: "Khi đắm mình trong tác phẩm kinh điển, ta không chỉ tiếp nhận thông tin mà còn đối thoại vượt thời gian với tác giả, mở rộng chân trời tinh thần.",
      },
    ],
    keyVocabulary: [
      { hanzi: "碎片化", pinyin: "suì piàn huà", sinoVietnamese: "toái phiến hóa", meaning: "phân mảnh, vụn vặt", hskLevel: "HSK 6" },
      { hanzi: "沉浸", pinyin: "chén jìn", sinoVietnamese: "trầm tẩm", meaning: "đắm chìm", hskLevel: "HSK 5" },
      { hanzi: "拓展", pinyin: "tuò zhǎn", sinoVietnamese: "thác triển", meaning: "mở rộng", hskLevel: "HSK 5" },
    ],
  },
  {
    id: "rp-h5-2",
    level: 5,
    title: "Đô thị xanh và lối sống bền vững",
    topic: "Môi trường",
    hanzi:
      "随着城市化进程不断加快，如何在经济增长与生态保护之间实现平衡，成为摆在各国面前的共同课题。近年来，越来越多城市通过扩大绿化面积、推广新能源公共交通以及鼓励垃圾分类，逐步改善了居民的生活品质。实践证明，绿色发展并非束缚创新的障碍，而是推动社会可持续进步的重要动力。",
    pinyin:
      "Suí zhe chéng shì huà jìn chéng bú duàn jiā kuài, rú hé zài jīng jì zēng zhǎng yǔ shēng tài bǎo hù zhī jiān shí xiàn píng héng, chéng wéi bǎi zài gè guó miàn qián de gòng tóng kè tí. Jìn nián lái, yuè lái yuè duō chéng shì tōng guò kuò dà lǜ huà miàn jī, tuī guǎng xīn néng yuán gōng gòng jiāo tōng yǐ jí gǔ lì lā jī fēn lèi, zhú bù gǎi shàn le jū mín de shēng huó pǐn zhì. Shí jiàn zhèng míng, lǜ sè fā zhǎn bìng fēi shù fù chuàng xīn de zhàng ài, ér shì tuī dòng shè huì kě chí xù jìn bù de zhòng yào dòng lì.",
    meaning:
      "Cùng với quá trình đô thị hóa không ngừng tăng tốc, làm thế nào đạt cân bằng giữa tăng trưởng kinh tế và bảo vệ sinh thái đã trở thành bài toán chung đặt ra trước các quốc gia. Những năm gần đây, ngày càng nhiều thành phố từng bước cải thiện chất lượng sống cho cư dân thông qua mở rộng diện tích cây xanh, phổ biến giao thông công cộng năng lượng mới và khuyến khích phân loại rác. Thực tiễn chứng minh phát triển xanh không phải rào cản trói buộc đổi mới mà là động lực quan trọng thúc đẩy tiến bộ bền vững.",
    sentences: [
      {
        hanzi: "随着城市化进程不断加快，如何在经济增长与生态保护之间实现平衡，成为摆在各国面前的共同课题。",
        pinyin: "Suí zhe chéng shì huà jìn chéng bú duàn jiā kuài, rú hé zài jīng jì zēng zhǎng yǔ shēng tài bǎo hù zhī jiān shí xiàn píng héng, chéng wéi bǎi zài gè guó miàn qián de gòng tóng kè tí.",
        meaning: "Khi đô thị hóa tăng tốc, cân bằng giữa tăng trưởng kinh tế và bảo vệ sinh thái trở thành bài toán chung của các nước.",
      },
      {
        hanzi: "近年来，越来越多城市通过扩大绿化面积、推广新能源公共交通以及鼓励垃圾分类，逐步改善了居民的生活品质。",
        pinyin: "Jìn nián lái, yuè lái yuè duō chéng shì tōng guò kuò dà lǜ huà miàn jī, tuī guǎng xīn néng yuán gōng gòng jiāo tōng yǐ jí gǔ lì lā jī fēn lèi, zhú bù gǎi shàn le jū mín de shēng huó pǐn zhì.",
        meaning: "Gần đây nhiều đô thị mở rộng mảng xanh, phổ biến xe công cộng năng lượng sạch và phân loại rác để dần cải thiện chất lượng sống.",
      },
      {
        hanzi: "实践证明，绿色发展并非束缚创新的障碍，而是推动社会可持续进步的重要动力。",
        pinyin: "Shí jiàn zhèng míng, lǜ sè fā zhǎn bìng fēi shù fù chuàng xīn de zhàng ài, ér shì tuī dòng shè huì kě chí xù jìn bù de zhòng yào dòng lì.",
        meaning: "Thực tế cho thấy phát triển xanh không cản trở sáng tạo mà là động lực quan trọng cho tiến bộ bền vững.",
      },
    ],
    keyVocabulary: [
      { hanzi: "平衡", pinyin: "píng héng", sinoVietnamese: "bình hành", meaning: "cân bằng", hskLevel: "HSK 5" },
      { hanzi: "推广", pinyin: "tuī guǎng", sinoVietnamese: "thôi quảng", meaning: "nhân rộng, phổ biến", hskLevel: "HSK 5" },
      { hanzi: "可持续", pinyin: "kě chí xù", sinoVietnamese: "khả trì tục", meaning: "bền vững", hskLevel: "HSK 5" },
    ],
  },
  {
    id: "rp-h5-3",
    level: 5,
    title: "Biến áp lực thành động lực trưởng thành",
    topic: "Tâm lý & Phát triển",
    hanzi:
      "人生旅途中难免会遭遇意料之外的挫折，有时我们付出了百分之百的努力，结果却未必尽如人意。面对落差时，与其一味自责或怨天尤人，不如客观复盘过程中的失误与盲点。每一次看似艰难的调整，其实都在悄然磨砺我们的心态，使人变得更加成熟而笃定。",
    pinyin:
      "Rén shēng lǚ tú zhōng nán miǎn huì zāo yù yì liào zhī wài de cuò zhé, yǒu shí wǒ men fù chū le bǎi fēn zhī bǎi de nǔ lì, jié guǒ què wèi bì jìn rú rén yì. Miàn duì luò chā shí, yǔ qí yí wèi zì zé huò yuàn tiān yóu rén, bù rú kè guān fù pán guò chéng zhōng de shī wù yǔ máng diǎn. Měi yí cì kàn sì jiān nán de tiáo zhěng, qí shí dōu zài qiǎo rán mó lì wǒ men de xīn tài, shǐ rén biàn de gèng jiā chéng shú ér dǔ dìng.",
    meaning:
      "Trên hành trình cuộc đời khó tránh khỏi những trắc trở ngoài dự liệu; có lúc ta bỏ ra 100% nỗ lực nhưng kết quả chưa hẳn như mong muốn. Khi đối diện với hụt hẫng, thay vì một mực tự trách hay oán trời trách người, chi bằng nhìn lại một cách khách quan sai sót và điểm mù trong quá trình làm. Mỗi lần điều chỉnh tưởng chừng gian nan thực chất đều âm thầm rèn giũa tâm thế, giúp ta trưởng thành và vững vàng hơn.",
    sentences: [
      {
        hanzi: "人生旅途中难免会遭遇意料之外的挫折，有时我们付出了百分之百的努力，结果却未必尽如人意。",
        pinyin: "Rén shēng lǚ tú zhōng nán miǎn huì zāo yù yì liào zhī wài de cuò zhé, yǒu shí wǒ men fù chū le bǎi fēn zhī bǎi de nǔ lì, jié guǒ què wèi bì jìn rú rén yì.",
        meaning: "Trên đường đời khó tránh vấp phải trắc trở bất ngờ; đôi khi ta nỗ lực 100% mà kết quả vẫn không như ý.",
      },
      {
        hanzi: "面对落差时，与其一味自责或怨天尤人，不如客观复盘过程中的失误与盲点。",
        pinyin: "Miàn duì luò chā shí, yǔ qí yí wèi zì zé huò yuàn tiān yóu rén, bù rú kè guān fù pán guò chéng zhōng de shī wù yǔ máng diǎn.",
        meaning: "Trước khoảng cách kỳ vọng, thay vì tự trách hay than thân trách phận, hãy khách quan rà soát lại sai sót và điểm mù.",
      },
      {
        hanzi: "每一次看似艰难的调整，其实都在悄然磨砺我们的心态，使人变得更加成熟而笃定。",
        pinyin: "Měi yí cì kàn sì jiān nán de tiáo zhěng, qí shí dōu zài qiǎo rán mó lì wǒ men de xīn tài, shǐ rén biàn de gèng jiā chéng shú ér dǔ dìng.",
        meaning: "Mỗi lần điều chỉnh khó khăn thực ra đều lặng lẽ tôi luyện tâm trí, giúp con người chín chắn và kiên định hơn.",
      },
    ],
    keyVocabulary: [
      { hanzi: "挫折", pinyin: "cuò zhé", sinoVietnamese: "tỏa chiết", meaning: "trắc trở, thất bại", hskLevel: "HSK 5" },
      { hanzi: "客观", pinyin: "kè guān", sinoVietnamese: "khách quan", meaning: "khách quan", hskLevel: "HSK 5" },
      { hanzi: "磨砺", pinyin: "mó lì", sinoVietnamese: "ma lệ", meaning: "tôi luyện, rèn giũa", hskLevel: "HSK 6" },
    ],
  },

  // ================= HSK 6 =================
  {
    id: "rp-h6-1",
    level: 6,
    title: "Chiến lược dài hạn và lợi ích trước mắt",
    topic: "Kinh tế & Quản trị",
    hanzi:
      "在竞争激烈的商业环境中，部分企业往往迫于短期业绩压力而削减研发投入，此举固然能在财报上粉饰一时之功，却无异于透支未来的核心竞争力。反观那些历经周期考验而屹立不倒的机构，无不具备未雨绸缪的战略定力：既立足当下稳步夯实基本盘，又着眼长远布局前沿赛道，方能在行业洗牌中占据主动。",
    pinyin:
      "Zài jìng zhēng jī liè de shāng yè huán jìng zhōng, bù fèn qǐ yè wǎng wǎng pò yú duǎn qī yè jì yā lì ér xuē jiǎn yán fā tóu rù, cǐ jǔ gù rán néng zài cái bào shàng fěn shì yì shí zhī gōng, què wú yì yú tòu zhī wèi lái de hé xīn jìng zhēng lì. Fǎn guān nà xiē lì jīng zhōu qī kǎo yàn ér yì lì bù dǎo de jī gòu, wú bù jù bèi wèi yǔ chóu móu de zhàn lüè dìng lì: jì lì zú dāng xià wěn bù hāng shí jī běn pán, yòu zhuó yǎn cháng yuǎn bù jú qián yán sài dào, fāng néng zài háng yè xǐ pái zhōng zhàn jù zhǔ dòng.",
    meaning:
      "Trong môi trường thương mại cạnh tranh khốc liệt, một số doanh nghiệp thường chịu áp lực doanh số ngắn hạn mà cắt giảm đầu tư R&D; động thái này tuy tô hồng được thành tích nhất thời trên báo cáo tài chính nhưng chẳng khác nào rút cạn năng lực cạnh tranh cốt lõi của tương lai. Ngược lại, những tổ chức trải qua thử thách chu kỳ mà vẫn đứng vững đều sở hữu bản lĩnh chiến lược lo xa trước khi mưa gió: vừa bám sát hiện tại củng cố nền tảng vững chắc, vừa hướng tầm nhìn dài hạn dàn trận ở đường đua tiên phong mới nắm thế chủ động khi ngành tái cơ cấu.",
    sentences: [
      {
        hanzi: "在竞争激烈的商业环境中，部分企业往往迫于短期业绩压力而削减研发投入，此举固然能在财报上粉饰一时之功，却无异于透支未来的核心竞争力。",
        pinyin: "Zài jìng zhēng jī liè de shāng yè huán jìng zhōng, bù fèn qǐ yè wǎng wǎng pò yú duǎn qī yè jì yā lì ér xuē jiǎn yán fā tóu rù, cǐ jǔ gù rán néng zài cái bào shàng fěn shì yì shí zhī gōng, què wú yì yú tòu zhī wèi lái de hé xīn jìng zhēng lì.",
        meaning: "Giữa thương trường cạnh tranh gay gắt, nhiều doanh nghiệp vì áp lực ngắn hạn mà cắt R&D; làm đẹp sổ sách nhất thời nhưng lại bào mòn sức cạnh tranh tương lai.",
      },
      {
        hanzi: "反观那些历经周期考验而屹立不倒的机构，无不具备未雨绸缪的战略定力：既立足当下稳步夯实基本盘，又着眼长远布局前沿赛道，方能在行业洗牌中占据主动。",
        pinyin: "Fǎn guān nà xiē lì jīng zhōu qī kǎo yàn ér yì lì bù dǎo de jī gòu, wú bù jù bèi wèi yǔ chóu móu de zhàn lüè dìng lì: jì lì zú dāng xià wěn bù hāng shí jī běn pán, yòu zhuó yǎn cháng yuǎn bù jú qián yán sài dào, fāng néng zài háng yè xǐ pái zhōng zhàn jù zhǔ dòng.",
        meaning: "Ngược lại, các tổ chức trụ vững qua chu kỳ đều biết lo xa: vừa củng cố nền tảng hiện tại vừa đầu tư dài hạn lĩnh vực tiên phong để nắm thế chủ động.",
      },
    ],
    keyVocabulary: [
      { hanzi: "削减", pinyin: "xuē jiǎn", sinoVietnamese: "tước giảm", meaning: "cắt giảm", hskLevel: "HSK 6" },
      { hanzi: "未雨绸缪", pinyin: "wèi yǔ chóu móu", sinoVietnamese: "vị vũ trù mưu", meaning: "lo liệu trước khi việc xảy ra", hskLevel: "HSK 6" },
      { hanzi: "屹立不倒", pinyin: "yì lì bù dǎo", sinoVietnamese: "ngật lập bất đảo", meaning: "sừng sững không ngã", hskLevel: "HSK 6" },
    ],
  },
  {
    id: "rp-h6-2",
    level: 6,
    title: "Bảo tồn di sản trong dòng chảy hiện đại",
    topic: "Di sản & Đô thị",
    hanzi:
      "保护历史街区从来不是将其变成一座与当代生活隔绝的静止博物馆。真正的活态传承，是在保留传统建筑风貌与人文肌理的前提下，注入适应当代需求的新功能。当古老的院落重新响起书声与茶香，年轻人也愿意走进其中感受匠心精神，历史记忆便自然融入了城市的呼吸。",
    pinyin:
      "Bǎo hù lì shǐ jiē qū cóng lái bú shì jiāng qí biàn chéng yí zuò yǔ dāng dài shēng huó gé jué de jìng zhǐ bó wù guǎn. Zhēn zhèng de huó tài chuán chéng, shì zài bǎo liú chuán tǒng jiàn zhù fēng mào yǔ rén wén jī lǐ de qián tí xià, zhù rù shì yìng dāng dài xū qiú de xīn gōng néng. Dāng gǔ lǎo de yuàn luò chóng xīn xiǎng qǐ shū shēng yǔ chá xiāng, nián qīng rén yě yuàn yì zǒu jìn qí zhōng gǎn shòu jiàng xīn jīng shén, lì shǐ jì yì biàn zì rán róng rù le chéng shì de hū xī.",
    meaning:
      "Bảo tồn khu phố lịch sử chưa bao giờ đồng nghĩa với việc biến nó thành bảo tàng tĩnh lặng tách biệt khỏi đời sống đương đại. Kế thừa sống động thực sự là trên tiền đề giữ nguyên diện mạo kiến trúc truyền thống và mạch nguồn nhân văn, thổi vào đó những công năng mới phù hợp nhu cầu thời đại. Khi những khoảng sân cổ lại vang tiếng đọc sách và tỏa hương trà, người trẻ cũng sẵn lòng bước vào cảm nhận tinh thần nghệ nhân, thì ký ức lịch sử tự khắc hòa vào hơi thở đô thị.",
    sentences: [
      {
        hanzi: "保护历史街区从来不是将其变成一座与当代生活隔绝的静止博物馆。",
        pinyin: "Bǎo hù lì shǐ jiē qū cóng lái bú shì jiāng qí biàn chéng yí zuò yǔ dāng dài shēng huó gé jué de jìng zhǐ bó wù guǎn.",
        meaning: "Bảo tồn phố cổ không phải là biến nó thành bảo tàng bất động tách rời đời sống hiện đại.",
      },
      {
        hanzi: "真正的活态传承，是在保留传统建筑风貌与人文肌理的前提下，注入适应当代需求的新功能。",
        pinyin: "Zhēn zhèng de huó tài chuán chéng, shì zài bǎo liú chuán tǒng jiàn zhù fēng mào yǔ rén wén jī lǐ de qián tí xià, zhù rù shì yìng dāng dài xū qiú de xīn gōng néng.",
        meaning: "Kế thừa sống động là giữ diện mạo kiến trúc và hồn nhân văn truyền thống đồng thời bổ sung công năng mới hợp thời đại.",
      },
      {
        hanzi: "当古老的院落重新响起书声与茶香，年轻人也愿意走进其中感受匠心精神，历史记忆便自然融入了城市的呼吸。",
        pinyin: "Dāng gǔ lǎo de yuàn luò chóng xīn xiǎng qǐ shū shēng yǔ chá xiāng, nián qīng rén yě yuàn yì zǒu jìn qí zhōng gǎn shòu jiàng xīn jīng shén, lì shǐ jì yì biàn zì rán róng rù le chéng shì de hū xī.",
        meaning: "Khi sân cổ vang tiếng sách và hương trà, người trẻ tìm đến cảm nhận tinh thần nghệ nhân, ký ức lịch sử sẽ hòa vào nhịp sống thành phố.",
      },
    ],
    keyVocabulary: [
      { hanzi: "隔绝", pinyin: "gé jué", sinoVietnamese: "cách tuyệt", meaning: "tách biệt, cô lập", hskLevel: "HSK 6" },
      { hanzi: "风貌", pinyin: "fēng mào", sinoVietnamese: "phong mạo", meaning: "diện mạo, phong thái", hskLevel: "HSK 6" },
      { hanzi: "匠心", pinyin: "jiàng xīn", sinoVietnamese: "tượng tâm", meaning: "tâm huyết người thợ", hskLevel: "HSK 6" },
    ],
  },
  {
    id: "rp-h6-3",
    level: 6,
    title: "Lắng nghe trước khi phản biện",
    topic: "Kỹ năng giao tiếp",
    hanzi:
      "在团队讨论中，分歧并不可怕，真正阻碍共识的往往是急于反驳的冲动。很多时候，双方看似针锋相对，实际上只是站立的角度和掌握的信息不同。倘若我们能够先耐心地把对方的完整逻辑听完，坦诚回应其中的合理之处，再补充自身的顾虑，往往就能把剑拔弩张的争执转化为彼此成全的协作。",
    pinyin:
      "Zài tuán duì tǎo lùn zhōng, fēn qí bìng bù kě pà, zhēn zhèng zǔ ài gòng shí de wǎng wǎng shì jí yú fǎn bó de chōng dòng. Hěn duō shí hou, shuāng fāng kàn sì zhēn fēng xiāng duì, shí jì shàng zhǐ shì zhàn lì de jiǎo dù hé zhǎng wò de xìn xī bù tóng. Tǎng ruò wǒ men néng gòu xiān nài xīn de bǎ duì fāng de wán zhěng luó ji tīng wán, tǎn chéng huí yìng qí zhōng de hé lǐ zhī chù, zài bǔ chōng zì shēn de gù lǜ, wǎng wǎng jiù néng bǎ jiàn bá nǔ zhāng de zhēng zhí zhuǎn huà wéi bǐ cǐ chéng quán de xié zuò.",
    meaning:
      "Trong thảo luận nhóm, bất đồng không hề đáng sợ; thứ thực sự cản trở đồng thuận thường là sự bốc đồng vội vã phản bác. Nhiều khi hai bên tưởng như đối đầu gay gắt, kỳ thực chỉ do góc đứng và thông tin nắm giữ khác nhau. Nếu ta kiên nhẫn nghe trọn vẹn mạch logic của đối phương trước, thẳng thắn ghi nhận điểm hợp lý trong đó rồi mới bổ sung băn khoăn của mình, thường sẽ chuyển hóa được tranh cãi căng thẳng thành hợp tác cùng bổ trợ.",
    sentences: [
      {
        hanzi: "在团队讨论中，分歧并不可怕，真正阻碍共识的往往是急于反驳的冲动。",
        pinyin: "Zài tuán duì tǎo lùn zhōng, fēn qí bìng bù kě pà, zhēn zhèng zǔ ài gòng shí de wǎng wǎng shì jí yú fǎn bó de chōng dòng.",
        meaning: "Trong thảo luận nhóm, bất đồng không đáng sợ; cản trở đồng thuận thực ra là thói vội vàng phản bác.",
      },
      {
        hanzi: "很多时候，双方看似针锋相对，实际上只是站立的角度和掌握的信息不同。",
        pinyin: "Hěn duō shí hou, shuāng fāng kàn sì zhēn fēng xiāng duì, shí jì shàng zhǐ shì zhàn lì de jiǎo dù hé zhǎng wò de xìn xī bù tóng.",
        meaning: "Nhiều lúc hai phía tưởng đối chọi gay gắt, kỳ thực chỉ do góc nhìn và thông tin khác nhau.",
      },
      {
        hanzi: "倘若我们能够先耐心地把对方的完整逻辑听完，坦诚回应其中的合理之处，再补充自身的顾虑，往往就能把剑拔弩张的争执转化为彼此成全的协作。",
        pinyin: "Tǎng ruò wǒ men néng gòu xiān nài xīn de bǎ duì fāng de wán zhěng luó ji tīng wán, tǎn chéng huí yìng qí zhōng de hé lǐ zhī chù, zài bǔ chōng zì shēn de gù lǜ, wǎng wǎng jiù néng bǎ jiàn bá nǔ zhāng de zhēng zhí zhuǎn huà wéi bǐ cǐ chéng quán de xié zuò.",
        meaning: "Nếu kiên nhẫn nghe hết lập luận đối phương, ghi nhận điểm hợp lý rồi nêu băn khoăn của mình, tranh cãi căng thẳng sẽ hóa thành hợp tác.",
      },
    ],
    keyVocabulary: [
      { hanzi: "共识", pinyin: "gòng shí", sinoVietnamese: "cộng thức", meaning: "sự đồng thuận", hskLevel: "HSK 6" },
      { hanzi: "针锋相对", pinyin: "zhēn fēng xiāng duì", sinoVietnamese: "châm phong tương đối", meaning: "đối đầu gay gắt", hskLevel: "HSK 6" },
      { hanzi: "剑拔弩张", pinyin: "jiàn bá nǔ zhāng", sinoVietnamese: "kiếm bạt nỗ trương", meaning: "căng thẳng sắp xung đột", hskLevel: "HSK 6" },
    ],
  },

  // ================= HSK 7 =================
  {
    id: "rp-h7-1",
    level: 7,
    title: "Trí tuệ nhân tạo và tái cấu trúc giáo dục đại học",
    topic: "Học thuật & Công nghệ",
    hanzi:
      "生成式人工智能的普及，正在从底层重塑知识生产与传播的格局。当检索事实与撰写常规文本的边际成本趋近于零，高等教育若仍停留在单向灌输与标准化背诵的旧范式，便难以为学生提供不可替代的价值。因此，高校亟须重构课程体系与考核机制，着重强化提出真问题、开展实证调研以及跨学科融会贯通的高阶思维训练。",
    pinyin:
      "Shēng chéng shì rén gōng zhì néng de pǔ jí, zhèng zài cóng dǐ céng chóng sù zhī shi shēng chǎn yǔ chuán bō de gé jú. Dāng jiǎn suǒ shì shí yǔ zhuàn xiě cháng guī wén běn de biān jì chéng běn qū jìn yú líng, gāo děng jiào yù ruò réng tíng liú zài dān xiàng guàn shū yǔ biāo zhǔn huà bèi sòng de jiù fàn shì, biàn nán yǐ wéi xué sheng tí gōng bù kě tì dài de jià zhí. Yīn cǐ, gāo xiào jí xū chóng gòu kè chéng tǐ xì yǔ kǎo hé jī zhì, zhuó zhòng qiáng huà tí chū zhēn wèn tí, kāi zhǎn shí zhèng diào yán yǐ jí kuà xué kē róng huì guàn tōng de gāo jiē sī wéi xùn liàn.",
    meaning:
      "Sự phổ cập của trí tuệ nhân tạo tạo sinh đang tái định hình từ tầng nền tảng cục diện sản xuất và truyền bá tri thức. Khi chi phí cận biên của việc tra cứu sự kiện và soạn thảo văn bản thông thường tiệm cận bằng không, nếu giáo dục đại học vẫn dừng lại ở mô thức cũ truyền thụ một chiều và học thuộc chuẩn hóa thì khó mang lại giá trị không thể thay thế cho sinh viên. Vì vậy, các trường đại học rất cần tái cấu trúc hệ thống môn học và cơ chế đánh giá, tập trung rèn luyện tư duy bậc cao: đặt câu hỏi thực chất, khảo sát thực nghiệm và liên thông đa ngành.",
    sentences: [
      {
        hanzi: "生成式人工智能的普及，正在从底层重塑知识生产与传播的格局。",
        pinyin: "Shēng chéng shì rén gōng zhì néng de pǔ jí, zhèng zài cóng dǐ céng chóng sù zhī shi shēng chǎn yǔ chuán bō de gé jú.",
        meaning: "AI tạo sinh phổ biến đang tái cấu trúc tận gốc cục diện sản xuất và lan truyền tri thức.",
      },
      {
        hanzi: "当检索事实与撰写常规文本的边际成本趋近于零，高等教育若仍停留在单向灌输与标准化背诵的旧范式，便难以为学生提供不可替代的价值。",
        pinyin: "Dāng jiǎn suǒ shì shí yǔ zhuàn xiě cháng guī wén běn de biān jì chéng běn qū jìn yú líng, gāo děng jiào yù ruò réng tíng liú zài dān xiàng guàn shū yǔ biāo zhǔn huà bèi sòng de jiù fàn shì, biàn nán yǐ wéi xué sheng tí gōng bù kě tì dài de jià zhí.",
        meaning: "Khi chi phí biên tra cứu dữ kiện và viết văn bản thông thường gần bằng 0, đại học nếu vẫn dạy nhồi nhét một chiều sẽ mất giá trị riêng.",
      },
      {
        hanzi: "因此，高校亟须重构课程体系与考核机制，着重强化提出真问题、开展实证调研以及跨学科融会贯通的高阶思维训练。",
        pinyin: "Yīn cǐ, gāo xiào jí xū chóng gòu kè chéng tǐ xì yǔ kǎo hé jī zhì, zhuó zhòng qiáng huà tí chū zhēn wèn tí, kāi zhǎn shí zhèng diào yán yǐ jí kuà xué kē róng huì guàn tōng de gāo jiē sī wéi xùn liàn.",
        meaning: "Do đó đại học cần tái thiết chương trình và đánh giá, chú trọng rèn tư duy bậc cao: đặt vấn đề thực, khảo sát thực chứng và liên ngành.",
      },
    ],
    keyVocabulary: [
      { hanzi: "重塑", pinyin: "chóng sù", sinoVietnamese: "trùng tố", meaning: "tái định hình", hskLevel: "HSK 7" },
      { hanzi: "边际成本", pinyin: "biān jì chéng běn", sinoVietnamese: "biên tế thành bản", meaning: "chi phí cận biên", hskLevel: "HSK 8" },
      { hanzi: "融会贯通", pinyin: "róng huì guàn tōng", sinoVietnamese: "dung hội quán thông", meaning: "học hiểu thấu đáo, liên thông", hskLevel: "HSK 7" },
    ],
  },
  {
    id: "rp-h7-2",
    level: 7,
    title: "Cân bằng công bằng và hiệu quả trong chính sách công",
    topic: "Chính sách công",
    hanzi:
      "制定公共政策往往面临着兼顾效率与公平的两难抉择。倘若一味向效率倾斜，固然能够激发市场活力、迅速做大经济蛋糕，却可能加剧区域鸿沟与阶层固化；反之，若脱离生产力发展水平而过度强调平均分配，又易滋生惰性并削弱制度可持续性。唯有立足实证数据动态校准激励与兜底的边界，方能实现长治久安。",
    pinyin:
      "Zhì dìng gōng gòng zhèng cè wǎng wǎng miàn lín zhe jiān gù xiào lǜ yǔ gōng píng de liǎng nán jué zé. Tǎng ruò yí wèi xiàng xiào lǜ qīng xié, gù rán néng gòu jī fā shì chǎng huó lì, xùn sù zuò dà jīng jì dàn gāo, què kě néng jiā jù qū yù hóng gōu yǔ jiē céng gù huà; fǎn zhī, ruò tuō lí shēng chǎn lì fā zhǎn shuǐ píng ér guò dù qiáng diào píng jūn fēn pèi, yòu yì zī shēng duò xìng bìng xuē ruò zhì dù kě chí xù xìng. Wéi yǒu lì zú shí zhèng shù jù dòng tài xiào zhǔn jī lì yǔ dōu dǐ de biān jiè, fāng néng shí xiàn cháng zhì jiǔ ān.",
    meaning:
      "Hoạch định chính sách công thường đối mặt lựa chọn lưỡng nan giữa hiệu quả và công bằng. Nếu nghiêng hẳn về hiệu quả, tuy kích thích được sức sống thị trường và nhanh chóng mở rộng chiếc bánh kinh tế, nhưng có thể khoét sâu khoảng cách vùng miền và sự xơ cứng tầng lớp; ngược lại, nếu tách rời trình độ lực lượng sản xuất mà nhấn mạnh quá mức chia đều, lại dễ sinh tâm lý ỷ lại và làm suy yếu tính bền vững của thể chế. Chỉ khi bám sát dữ liệu thực chứng để hiệu chỉnh linh hoạt ranh giới giữa khuyến khích và an sinh đáy mới đạt được ổn định lâu dài.",
    sentences: [
      {
        hanzi: "制定公共政策往往面临着兼顾效率与公平的两难抉择。",
        pinyin: "Zhì dìng gōng gòng zhèng cè wǎng wǎng miàn lín zhe jiān gù xiào lǜ yǔ gōng píng de liǎng nán jué zé.",
        meaning: "Hoạch định chính sách công thường đứng trước lựa chọn lưỡng nan giữa hiệu quả và công bằng.",
      },
      {
        hanzi: "倘若一味向效率倾斜，固然能够激发市场活力、迅速做大经济蛋糕，却可能加剧区域鸿沟与阶层固化；反之，若脱离生产力发展水平而过度强调平均分配，又易滋生惰性并削弱制度可持续性。",
        pinyin: "Tǎng ruò yí wèi xiàng xiào lǜ qīng xié, gù rán néng gòu jī fā shì chǎng huó lì, xùn sù zuò dà jīng jì dàn gāo, què kě néng jiā jù qū yù hóng gōu yǔ jiē céng gù huà; fǎn zhī, ruò tuō lí shēng chǎn lì fā zhǎn shuǐ píng ér guò dù qiáng diào píng jūn fēn pèi, yòu yì zī shēng duò xìng bìng xuē ruò zhì dù kě chí xù xìng.",
        meaning: "Nếu thiên hẳn về hiệu quả sẽ làm rộng khoảng cách vùng miền; ngược lại nếu cào bằng quá mức sẽ sinh sức ỳ và bào mòn thể chế.",
      },
      {
        hanzi: "唯有立足实证数据动态校准激励与兜底的边界，方能实现长治久安。",
        pinyin: "Wéi yǒu lì zú shí zhèng shù jù dòng tài xiào zhǔn jī lì yǔ dōu dǐ de biān jiè, fāng néng shí xiàn cháng zhì jiǔ ān.",
        meaning: "Chỉ khi dựa trên dữ liệu thực nghiệm điều chỉnh ranh giới khuyến khích và bảo đảm an sinh mới đạt ổn định dài lâu.",
      },
    ],
    keyVocabulary: [
      { hanzi: "两难抉择", pinyin: "liǎng nán jué zé", sinoVietnamese: "lưỡng nan quyết trạch", meaning: "lựa chọn tiến thoái lưỡng nan", hskLevel: "HSK 7" },
      { hanzi: "鸿沟", pinyin: "hóng gōu", sinoVietnamese: "hồng câu", meaning: "hố sâu ngăn cách", hskLevel: "HSK 7" },
      { hanzi: "长治久安", pinyin: "cháng zhì jiǔ ān", sinoVietnamese: "trường trị cửu an", meaning: "trị an vững bền lâu dài", hskLevel: "HSK 8" },
    ],
  },
  {
    id: "rp-h7-3",
    level: 7,
    title: "Chuyển đổi xanh của chuỗi cung ứng toàn cầu",
    topic: "Kinh tế xanh",
    hanzi:
      "在碳中和目标与国际绿色贸易规则的双重驱动下，跨国制造业正加速重构上游供应链的环保标准。对于出口型企业而言，绿色转型已不再是可以随意推迟的附加成本，而是关乎市场准入与长期生存的必修课。唯有尽早引入全生命周期碳足迹追踪并升级清洁工艺，方能在新格局中赢得议价权。",
    pinyin:
      "Zài tàn zhōng hé mù biāo yǔ guó jì lǜ sè mào yì guī zé de shuāng chóng qū dòng xià, kuà guó zhì zào yè zhèng jiā sù chóng gòu shàng yóu gōng yìng liàn de huán bǎo biāo zhǔn. Duì yú chū kǒu xíng qǐ yè ér yán, lǜ sè zhuǎn xíng yǐ bú zài shì kě yǐ suí yì tuī chí de fù jiā chéng běn, ér shì guān hū shì chǎng zhǔn rù yǔ cháng qī shēng cún de bì xiū kè. Wéi yǒu jìn zǎo yǐn rù quán shēng mìng zhōu qī tàn zú jì zhuī zōng bìng shēng jí qīng jié gōng yì, fāng néng zài xīn gé jú zhōng yíng dé yì jià quán.",
    meaning:
      "Dưới tác động kép của mục tiêu trung hòa carbon và các quy tắc thương mại xanh quốc tế, ngành sản xuất đa quốc gia đang tăng tốc tái lập tiêu chuẩn môi trường cho chuỗi cung ứng thượng nguồn. Đối với doanh nghiệp xuất khẩu, chuyển đổi xanh không còn là chi phí phụ trội có thể tùy tiện trì hoãn mà là môn học bắt buộc liên quan tới quyền tiếp cận thị trường và sự tồn tại dài hạn. Chỉ khi sớm áp dụng truy vết dấu chân carbon toàn vòng đời và nâng cấp quy trình sạch mới giành được quyền thương lượng giá trong cục diện mới.",
    sentences: [
      {
        hanzi: "在碳中和目标与国际绿色贸易规则的双重驱动下，跨国制造业正加速重构上游供应链的环保标准。",
        pinyin: "Zài tàn zhōng hé mù biāo yǔ guó jì lǜ sè mào yì guī zé de shuāng chóng qū dòng xià, kuà guó zhì zào yè zhèng jiā sù chóng gòu shàng yóu gōng yìng liàn de huán bǎo biāo zhǔn.",
        meaning: "Dưới sức đẩy của mục tiêu trung hòa carbon và luật thương mại xanh, sản xuất đa quốc gia đang tái chuẩn hóa chuỗi cung ứng thượng nguồn.",
      },
      {
        hanzi: "对于出口型企业而言，绿色转型已不再是可以随意推迟的附加成本，而是关乎市场准入与长期生存的必修课。",
        pinyin: "Duì yú chū kǒu xíng qǐ yè ér yán, lǜ sè zhuǎn xíng yǐ bú zài shì kě yǐ suí yì tuī chí de fù jiā chéng běn, ér shì guān hū shì chǎng zhǔn rù yǔ cháng qī shēng cún de bì xiū kè.",
        meaning: "Với doanh nghiệp xuất khẩu, chuyển đổi xanh không còn là chi phí phụ có thể trì hoãn mà quyết định cửa vào thị trường và sống còn.",
      },
      {
        hanzi: "唯有尽早引入全生命周期碳足迹追踪并升级清洁工艺，方能在新格局中赢得议价权。",
        pinyin: "Wéi yǒu jìn zǎo yǐn rù quán shēng mìng zhōu qī tàn zú jì zhuī zōng bìng shēng jí qīng jié gōng yì, fāng néng zài xīn gé jú zhōng yíng dé yì jià quán.",
        meaning: "Chỉ khi sớm theo dõi dấu chân carbon toàn vòng đời và nâng cấp công nghệ sạch mới giành được vị thế định giá.",
      },
    ],
    keyVocabulary: [
      { hanzi: "碳中和", pinyin: "tàn zhōng hé", sinoVietnamese: "thán trung hòa", meaning: "trung hòa carbon", hskLevel: "HSK 7" },
      { hanzi: "市场准入", pinyin: "shì chǎng zhǔn rù", sinoVietnamese: "thị trường chuẩn nhập", meaning: "tiếp cận / mở cửa thị trường", hskLevel: "HSK 8" },
      { hanzi: "议价权", pinyin: "yì jià quán", sinoVietnamese: "nghị giá quyền", meaning: "quyền thương lượng giá", hskLevel: "HSK 8" },
    ],
  },

  // ================= HSK 8 =================
  {
    id: "rp-h8-1",
    level: 8,
    title: "Văn minh giao lưu: Hòa nhi bất đồng",
    topic: "Triết học & Văn minh",
    hanzi:
      "纵观人类文明演进史，孤立与封闭从来只会招致停滞，而真正持久的繁荣往往孕育于异质文化的碰撞与互鉴之中。“和而不同”并非要求各方放弃自身独特的精神脉络去迎合单一模板，而是倡导在承认差异、守住底线的前提下寻求最大公约数。唯有摒弃居高临下的傲慢与狭隘排他之偏见，文明对话方能美美与共。",
    pinyin:
      "Zòng guān rén lèi wén míng yǎn jìn shǐ, gū lì yǔ fēng bì cóng lái zhǐ huì zhāo zhì tíng zhì, ér zhēn zhèng chí jiǔ de fán róng wǎng wǎng yùn yù yú yì zhì wén huà de pèng zhuàng yǔ hù jiàn zhī zhōng. 'Hé ér bù tóng' bìng fēi yāo qiú gè fāng fàng qì zì shēn dú tè de jīng shén mài luò qù yíng hé dān yī mú bǎn, ér shì chàng dǎo zài chéng rèn chā yì, shǒu zhù dǐ xiàn de qián tí xià xún qiú zuì dà gōng yuē shù. Wéi yǒu bìng qì jū gāo lín xià de ào màn yǔ xiá ài pái tā zhī piān jiàn, wén míng duì huà fāng néng měi měi yǔ gòng.",
    meaning:
      "Nhìn suốt lịch sử tiến hóa văn minh nhân loại, cô lập và khép kín xưa nay chỉ dẫn tới trì trệ, còn sự phồn vinh bền vững thực sự thường được ấp ủ từ sự va chạm và học hỏi lẫn nhau giữa các nền văn hóa dị biệt. 'Hòa nhi bất đồng' không hề đòi hỏi các bên từ bỏ mạch nguồn tinh thần độc đáo của mình để chiều theo một khuôn mẫu đơn nhất, mà đề xướng tìm kiếm mẫu số chung lớn nhất trên tiền đề thừa nhận khác biệt và giữ vững lằn ranh nền tảng. Chỉ khi gạt bỏ thái độ trịch thượng và định kiến bài ngoại hẹp hòi, đối thoại văn minh mới có thể cùng nhau tỏa sáng vẻ đẹp riêng.",
    sentences: [
      {
        hanzi: "纵观人类文明演进史，孤立与封闭从来只会招致停滞，而真正持久的繁荣往往孕育于异质文化的碰撞与互鉴之中。",
        pinyin: "Zòng guān rén lèi wén míng yǎn jìn shǐ, gū lì yǔ fēng bì cóng lái zhǐ huì zhāo zhì tíng zhì, ér zhēn zhèng chí jiǔ de fán róng wǎng wǎng yùn yù yú yì zhì wén huà de pèng zhuàng yǔ hù jiàn zhī zhōng.",
        meaning: "Nhìn suốt tiến trình văn minh, đóng cửa chỉ gây đình trệ, phồn vinh lâu dài nảy sinh từ giao thoa và học hỏi giữa các nền văn hóa khác biệt.",
      },
      {
        hanzi: "“和而不同”并非要求各方放弃自身独特的精神脉络去迎合单一模板，而是倡导在承认差异、守住底线的前提下寻求最大公约数。",
        pinyin: "Hé ér bù tóng bìng fēi yāo qiú gè fāng fàng qì zì shēn dú tè de jīng shén mài luò qù yíng hé dān yī mú bǎn, ér shì chàng dǎo zài chéng rèn chā yì, shǒu zhù dǐ xiàn de qián tí xià xún qiú zuì dà gōng yuē shù.",
        meaning: "Hòa nhi bất đồng không buộc ai từ bỏ bản sắc riêng theo một khuôn mẫu, mà tìm điểm chung lớn nhất trên nền tảng tôn trọng khác biệt.",
      },
      {
        hanzi: "唯有摒弃居高临下的傲慢与狭隘排他之偏见，文明对话方能美美与共。",
        pinyin: "Wéi yǒu bìng qì jū gāo lín xià de ào màn yǔ xiá ài pái tā zhī piān jiàn, wén míng duì huà fāng néng měi měi yǔ gòng.",
        meaning: "Chỉ khi bỏ sự ngạo mạn bề trên và thiên kiến hẹp hòi, đối thoại văn minh mới cùng nhau rạng rỡ.",
      },
    ],
    keyVocabulary: [
      { hanzi: "互鉴", pinyin: "hù jiàn", sinoVietnamese: "hỗ giám", meaning: "tham khảo, học hỏi lẫn nhau", hskLevel: "HSK 8" },
      { hanzi: "和而不同", pinyin: "hé ér bù tóng", sinoVietnamese: "hòa nhi bất đồng", meaning: "hòa hợp nhưng vẫn giữ nét riêng", hskLevel: "HSK 8" },
      { hanzi: "居高临下", pinyin: "jū gāo lín xià", sinoVietnamese: "cư cao lâm hạ", meaning: "bề trên trịch thượng", hskLevel: "HSK 8" },
    ],
  },
  {
    id: "rp-h8-2",
    level: 8,
    title: "Phòng ngừa rủi ro từ mầm mống: Phòng vi đỗ tiệm",
    topic: "Quản trị & Thể chế",
    hanzi:
      "凡重大系统性危机之爆发，表面观之似属突发黑天鹅事件，深究其理则多为微小隐患长期累积、积重难返所致。良善之治理机制，贵在防微杜渐而非亡羊补牢；既需赋予一线执行者及时吹哨纠偏之权责，更应警惕层层报喜不报忧的形式主义对预警信号的过滤与消解。",
    pinyin:
      "Fán zhòng dà xì tǒng xìng wēi jī zhī bào fā, biǎo miàn guān zhī sì shǔ tū fā hēi tiān é shì jiàn, shēn jiū qí lǐ zé duō wéi wēi xiǎo yǐn huàn cháng qī lěi jī, jī zhòng nán fǎn suǒ zhì. Liáng shàn zhī zhì lǐ jī zhì, guì zài fáng wēi dù jiàn ér fēi wáng yáng bǔ láo; jì xū fù yǔ yī xiàn zhí xíng zhě jí shí chuī shào jiū piān zhī quán zé, gèng yīng jǐng tì céng céng bào xǐ bú bào yōu de xíng shì zhǔ yì duì yù jǐng xìn hào de guò lǜ yǔ xiāo jiě.",
    meaning:
      "Phàm mọi cuộc khủng hoảng hệ thống nghiêm trọng bùng phát, nhìn bề ngoài tưởng như sự kiện thiên nga đen bất ngờ, nhưng xét sâu căn nguyên thì phần lớn do mầm mống rủi ro nhỏ tích tụ lâu ngày mà thành. Cơ chế quản trị tốt quý ở phòng ngừa từ lúc mới manh nha chứ không đợi mất bò mới lo làm chuồng; vừa cần trao quyền và trách nhiệm cho người tuyến đầu kịp thời cảnh báo uốn nắn, vừa phải cảnh giác thói hình thức chủ nghĩa chỉ báo tin vui giấu tin buồn qua từng tầng nấc làm nhiễu và triệt tiêu tín hiệu cảnh báo sớm.",
    sentences: [
      {
        hanzi: "凡重大系统性危机之爆发，表面观之似属突发黑天鹅事件，深究其理则多为微小隐患长期累积、积重难返所致。",
        pinyin: "Fán zhòng dà xì tǒng xìng wēi jī zhī bào fā, biǎo miàn guān zhī sì shǔ tū fā hēi tiān é shì jiàn, shēn jiū qí lǐ zé duō wéi wēi xiǎo yǐn huàn cháng qī lěi jī, jī zhòng nán fǎn suǒ zhì.",
        meaning: "Mọi khủng hoảng hệ thống lớn bề ngoài tưởng sự kiện bất ngờ, kỳ thực do hiểm họa nhỏ tích tụ lâu ngày khó cứu vãn.",
      },
      {
        hanzi: "良善之治理机制，贵在防微杜渐而非亡羊补牢；既需赋予一线执行者及时吹哨纠偏之权责，更应警惕层层报喜不报忧的形式主义对预警信号的过滤与消解。",
        pinyin: "Liáng shàn zhī zhì lǐ jī zhì, guì zài fáng wēi dù jiàn ér fēi wáng yáng bǔ láo; jì xū fù yǔ yī xiàn zhí xíng zhě jí shí chuī shào jiū piān zhī quán zé, gèng yīng jǐng tì céng céng bào xǐ bú bào yōu de xíng shì zhǔ yì duì yù jǐng xìn hào de guò lǜ yǔ xiāo jiě.",
        meaning: "Quản trị tốt quý ở phòng từ gốc chứ không đợi sự việc xảy ra mới sửa; cần bảo vệ cơ chế cảnh báo sớm khỏi bệnh thành tích giấu khuyết điểm.",
      },
    ],
    keyVocabulary: [
      { hanzi: "积重难返", pinyin: "jī zhòng nán fǎn", sinoVietnamese: "tích trọng nan phản", meaning: "tích tụ nặng nề khó xoay chuyển", hskLevel: "HSK 8" },
      { hanzi: "防微杜渐", pinyin: "fáng wēi dù jiàn", sinoVietnamese: "phòng vi đỗ tiệm", meaning: "ngăn chặn từ khi mới manh nha", hskLevel: "HSK 8" },
      { hanzi: "吹哨", pinyin: "chuī shào", sinoVietnamese: "xuy tiếu", meaning: "thổi còi cảnh báo (whistleblowing)", hskLevel: "HSK 8" },
    ],
  },
  {
    id: "rp-h8-3",
    level: 8,
    title: "Nghệ thuật tự sự đa thanh trong văn học đương đại",
    topic: "Văn học & Phê bình",
    hanzi:
      "卓越的文学作品从不满足于充当道德说教的传声筒，亦不急于为复杂的人性贴上非黑即白的标签。当代小说家愈发青睐复调叙事结构，借由多个立场迥异的人物视角相互折射，令文本呈现出微妙的张力与留白。恰是在这种克制而不加仲裁的叙事空间里，读者得以体察时代洪流下普通个体的幽微挣扎。",
    pinyin:
      "Zhuó yuè de wén xué zuò pǐn cóng bù mǎn zú yú chōng dāng dào dé shuō jiào de chuán shēng tǒng, yì bù jí yú wèi fù zá de rén xìng tiē shàng fēi hēi jí bái de biāo qiān. Dāng dài xiǎo shuō jiā yù fā qīng lài fù diào xù shì jié gòu, jiè yóu duō gè lì chǎng jiǒng yì de rén wù shì jiǎo xiāng hù zhé shè, lìng wén běn chéng xiàn chū wēi miào de zhāng lì yǔ liú bái. Qià shì zài zhè zhǒng kè zhì ér bù jiā zhòng cái de xù shì kōng jiān lǐ, dú zhě dé yǐ tǐ chá shí dài hóng liú xià pǔ tōng gè tǐ de yōu wēi zhēng zhá.",
    meaning:
      "Tác phẩm văn học xuất sắc không bao giờ bằng lòng làm cái loa thuyết giáo đạo đức, cũng chẳng vội dán nhãn trắng đen rạch ròi lên nhân tính phức tạp. Tiểu thuyết gia đương đại ngày càng ưa chuộng cấu trúc tự sự đa thanh, mượn góc nhìn của nhiều nhân vật có lập trường khác hẳn nhau để phản chiếu lẫn nhau, khiến văn bản hiện lên độ căng tinh tế và những khoảng lặng. Chính trong không gian tự sự tiết chế và không phán xét ấy, độc giả thấu cảm được nỗi giằng xé sâu kín của từng cá thể bình thường giữa dòng thác thời đại.",
    sentences: [
      {
        hanzi: "卓越的文学作品从不满足于充当道德说教的传声筒，亦不急于为复杂的人性贴上非黑即白的标签。",
        pinyin: "Zhuó yuè de wén xué zuò pǐn cóng bù mǎn zú yú chōng dāng dào dé shuō jiào de chuán shēng tǒng, yì bù jí yú wèi fù zá de rén xìng tiē shàng fēi hēi jí bái de biāo qiān.",
        meaning: "Văn chương kiệt xuất không làm loa rao giảng đạo đức hay gán nhãn trắng đen lên bản tính con người.",
      },
      {
        hanzi: "当代小说家愈发青睐复调叙事结构，借由多个立场迥异的人物视角相互折射，令文本呈现出微妙的张力与留白。",
        pinyin: "Dāng dài xiǎo shuō jiā yù fā qīng lài fù diào xù shì jié gòu, jiè yóu duō gè lì chǎng jiǒng yì de rén wù shì jiǎo xiāng hù zhé shè, lìng wén běn chéng xiàn chū wēi miào de zhāng lì yǔ liú bái.",
        meaning: "Nhà văn đương đại chuộng lối kể đa thanh qua nhiều góc nhìn trái ngược nhằm tạo sức căng và khoảng trống dư vị.",
      },
      {
        hanzi: "恰是在这种克制而不加仲裁的叙事空间里，读者得以体察时代洪流下普通个体的幽微挣扎。",
        pinyin: "Qià shì zài zhè zhǒng kè zhì ér bù jiā zhòng cái de xù shì kōng jiān lǐ, dú zhě dé yǐ tǐ chá shí dài hóng liú xià pǔ tōng gè tǐ de yōu wēi zhēng zhá.",
        meaning: "Chính trong không gian kể tiết chế không áp đặt phán xét đó, người đọc cảm được nỗi giằng xé thầm kín của cá nhân trước dòng thời cuộc.",
      },
    ],
    keyVocabulary: [
      { hanzi: "非黑即白", pinyin: "fēi hēi jí bái", sinoVietnamese: "phi hắc tức bạch", meaning: "phân định trắng đen cứng nhắc", hskLevel: "HSK 8" },
      { hanzi: "复调", pinyin: "fù diào", sinoVietnamese: "phức điệu", meaning: "đa thanh (polyphony)", hskLevel: "HSK 8" },
      { hanzi: "留白", pinyin: "liú bái", sinoVietnamese: "lưu bạch", meaning: "khoảng trống gợi mở", hskLevel: "HSK 8" },
    ],
  },

  // ================= HSK 9 =================
  {
    id: "rp-h9-1",
    level: 9,
    title: "Đạo trị học: Bác quan nhi ước thủ, hậu tích nhi bạc phát",
    topic: "Học thuật cổ điển",
    hanzi:
      "治学之道，首忌浮躁求速、浅尝辄止。古人云：“博观而约取，厚积而薄发。”意谓求学者当如海纳百川般广泛涉猎群书、吸纳各家精粹，继而历经反复咀嚼与去伪存真，凝练出独具洞见之核心观点。倘无坐穿“冷板凳”之沉潜定力，纵使涉猎再广，亦不过流于资料之堆砌，终难臻于融贯创新之境。",
    pinyin:
      "Zhì xué zhī dào, shǒu jì fú zào qiú sù, qiǎn cháng zhé zhǐ. Gǔ rén yún: 'Bó guān ér yuē qǔ, hòu jī ér bó fā.' Yì wèi qiú xué zhě dāng rú hǎi nà bǎi chuān bān guǎng fàn shè liè qún shū, xī nà gè jiā jīng cuì, jì ér lì jīng fǎn fù jǔ jué yǔ qù wěi cún zhēn, níng liàn chū dú jù dòng jiàn zhī hé xīn guān diǎn. Tǎng wú zuò chuān 'lěng bǎn dèng' zhī chén qián dìng lì, zòng shǐ shè liè zài guǎng, yì bú guò liú yú zī liào zhī duī qì, zhōng nán zhēn yú róng guàn chuàng xīn zhī jìng.",
    meaning:
      "Đạo lý của việc nghiên cứu học thuật, điều tối kỵ đầu tiên là nóng vội cầu nhanh, nếm qua loa rồi bỏ dở. Người xưa nói: 'Bác quan nhi ước thủ, hậu tích nhi bạc phát' (đọc rộng mà tinh lọc, tích sâu mà phát tiết gọn sắc). Ý nói người cầu học phải như biển dung trăm sông đọc rộng muôn sách, thu nạp tinh hoa các trường phái, tiếp đó trải qua nghiền ngẫm nhiều lần và gạn đục khơi trong để cô đọng nên quan điểm cốt lõi giàu tuệ nhãn. Nếu thiếu bản lĩnh tĩnh tâm ngồi bền trên 'ghế lạnh', thì dẫu đọc nhiều mấy cũng chỉ sa vào chất đống tư liệu, rút cuộc khó đạt cảnh giới dung thông sáng tạo.",
    sentences: [
      {
        hanzi: "治学之道，首忌浮躁求速、浅尝辄止。",
        pinyin: "Zhì xué zhī dào, shǒu jì fú zào qiú sù, qiǎn cháng zhé zhǐ.",
        meaning: "Đạo làm học thuật tối kỵ nóng vội ham nhanh, chạm nhẹ bề mặt rồi dừng.",
      },
      {
        hanzi: "古人云：“博观而约取，厚积而薄发。”意谓求学者当如海纳百川般广泛涉猎群书、吸纳各家精粹，继而历经反复咀嚼与去伪存真，凝练出独具洞见之核心观点。",
        pinyin: "Gǔ rén yún: Bó guān ér yuē qǔ, hòu jī ér bó fā. Yì wèi qiú xué zhě dāng rú hǎi nà bǎi chuān bān guǎng fàn shè liè qún shū, xī nà gè jiā jīng cuì, jì ér lì jīng fǎn fù jǔ jué yǔ qù wěi cún zhēn, níng liàn chū dú jù dòng jiàn zhī hé xīn guān diǎn.",
        meaning: "Người xưa dạy đọc rộng lọc tinh, tích dày phát gọn: người học cần đọc rộng thu nạp tinh hoa rồi nghiền ngẫm gạn lọc thành tư tưởng sâu sắc.",
      },
      {
        hanzi: "倘无坐穿“冷板凳”之沉潜定力，纵使涉猎再广，亦不过流于资料之堆砌，终难臻于融贯创新之境。",
        pinyin: "Tǎng wú zuò chuān lěng bǎn dèng zhī chén qián dìng lì, zòng shǐ shè liè zài guǎng, yì bú guò liú yú zī liào zhī duī qì, zhōng nán zhēn yú róng guàn chuàng xīn zhī jìng.",
        meaning: "Nếu không có định lực âm thầm nghiên cứu bền bỉ, dù đọc rộng đến đâu cũng chỉ là xếp chồng tư liệu khó chạm ngưỡng sáng tạo.",
      },
    ],
    keyVocabulary: [
      { hanzi: "浅尝辄止", pinyin: "qiǎn cháng zhé zhǐ", sinoVietnamese: "thiển thường triếp chỉ", meaning: "làm qua loa rồi bỏ", hskLevel: "HSK 9" },
      { hanzi: "博观约取", pinyin: "bó guān yuē qǔ", sinoVietnamese: "bác quan ước thủ", meaning: "xem rộng chọn tinh", hskLevel: "HSK 9" },
      { hanzi: "去伪存真", pinyin: "qù wěi cún zhēn", sinoVietnamese: "khứ ngụy tồn chân", meaning: "bỏ giả giữ thật", hskLevel: "HSK 9" },
    ],
  },
  {
    id: "rp-h9-2",
    level: 9,
    title: "Thủ chính xuất kỳ: Triết lý trường tồn qua biến cục",
    topic: "Chiến lược & Lịch sử",
    hanzi:
      "历史经验反复印证，任何组织在面对剧烈技术更迭与范式转移时，最易陷入两极摇摆之误区：或固步自封、抱残守缺而遭时代淘汰；或盲目追逐风口、弃根本如敝屣而迷失航向。真正卓越的驾驭者深谙“守正出奇”之辩证要义——既于根本原则与核心品质上恪守不渝、精益求精，又敢于在方法路径上推陈出新、以变应变，方能穿越周期、行稳致远。",
    pinyin:
      "Lì shǐ jīng yàn fǎn fù yìn zhèng, rèn hé zǔ zhī zài miàn duì jù liè jì shù gēng dié yǔ fàn shì zhuǎn yí shí, zuì yì xiàn rù liǎng jí yáo bǎi zhī wù qū: huò gù bù zì fēng, bào cán shǒu quē ér zāo shí dài táo tài; huò máng mù zhuī zhú fēng kǒu, qì gēn běn rú bì xǐ ér mí shī háng xiàng. Zhēn zhèng zhuó yuè de jià yù zhě shēn ān 'shǒu zhèng chū qí' zhī biàn zhèng yào yì—jì yú gēn běn yuán zé yǔ hé xīn pǐn zhì shàng kè shǒu bù yú, jīng yì qiú jīng, yòu gǎn yú zài fāng fǎ lù jìng shàng tuī chén chū xīn, yǐ biàn yìng biàn, fāng néng chuān yuè zhōu qī, xíng wěn zhì yuǎn.",
    meaning:
      "Kinh nghiệm lịch sử nhiều lần chứng thực, bất kỳ tổ chức nào khi đối diện với sự thay thế công nghệ dữ dội và dịch chuyển mô thức đều rất dễ rơi vào sai lầm chao đảo hai thái cực: hoặc bảo thủ khép kín ôm khư khư cái cũ rồi bị thời đại đào thải; hoặc chạy theo trào lưu mù quáng, vứt bỏ gốc rễ như đôi dép rách mà lạc mất phương hướng. Người chèo lái kiệt xuất thấu hiểu yếu nghĩa biện chứng của 'Thủ chính xuất kỳ' — vừa kiên trì giữ vững không đổi nguyên tắc gốc và phẩm chất cốt lõi để tinh tấn không ngừng, vừa dám đổi mới đột phá về phương pháp và lấy biến ứng vạn biến, mới có thể vượt qua chu kỳ và đi vững tiến xa.",
    sentences: [
      {
        hanzi: "历史经验反复印证，任何组织在面对剧烈技术更迭与范式转移时，最易陷入两极摇摆之误区：或固步自封、抱残守缺而遭时代淘汰；或盲目追逐风口、弃根本如敝屣而迷失航向。",
        pinyin: "Lì shǐ jīng yàn fǎn fù yìn zhèng, rèn hé zǔ zhī zài miàn duì jù liè jì shù gēng dié yǔ fàn shì zhuǎn yí shí, zuì yì xiàn rù liǎng jí yáo bǎi zhī wù qū: huò gù bù zì fēng, bào cán shǒu quē ér zāo shí dài táo tài; huò máng mù zhuī zhú fēng kǒu, qì gēn běn rú bì xǐ ér mí shī háng xiàng.",
        meaning: "Lịch sử chứng minh khi công nghệ chuyển đổi mạnh, tổ chức dễ sa vào hai cực: hoặc thủ cựu bị đào thải, hoặc chạy theo phong trào mà đánh mất gốc.",
      },
      {
        hanzi: "真正卓越的驾驭者深谙“守正出奇”之辩证要义——既于根本原则与核心品质上恪守不渝、精益求精，又敢于在方法路径上推陈出新、以变应变，方能穿越周期、行稳致远。",
        pinyin: "Zhēn zhèng zhuó yuè de jià yù zhě shēn ān shǒu zhèng chū qí zhī biàn zhèng yào yì—jì yú gēn běn yuán zé yǔ hé xīn pǐn zhì shàng kè shǒu bù yú, jīng yì qiú jīng, yòu gǎn yú zài fāng fǎ lù jìng shàng tuī chén chū xīn, yǐ biàn yìng biàn, fāng néng chuān yuè zhōu qī, xíng wěn zhì yuǎn.",
        meaning: "Người lãnh đạo xuất sắc hiểu rõ phép biện chứng 'Thủ chính xuất kỳ': giữ vững cốt lõi và tinh hoa, đồng thời sáng tạo đột phá để vượt chu kỳ.",
      },
    ],
    keyVocabulary: [
      { hanzi: "抱残守缺", pinyin: "bào cán shǒu quē", sinoVietnamese: "bão tàn thủ khuyết", meaning: "bảo thủ ôm giữ cái cũ kỹ", hskLevel: "HSK 9" },
      { hanzi: "守正出奇", pinyin: "shǒu zhèng chū qí", sinoVietnamese: "thủ chính xuất kỳ", meaning: "giữ chính đạo nhưng sáng tạo đột phá", hskLevel: "HSK 9" },
      { hanzi: "行稳致远", pinyin: "xíng wěn zhì yuǎn", sinoVietnamese: "hành ổn trí viễn", meaning: "đi vững chắc và tiến xa", hskLevel: "HSK 9" },
    ],
  },
  {
    id: "rp-h9-3",
    level: 9,
    title: "Phẩm giá chủ thể con người trong kỷ nguyên thuật toán",
    topic: "Triết học công nghệ",
    hanzi:
      "当预测模型得以凭借海量行为轨迹精准勾勒个体偏好乃至情绪波动时，人类引以为傲的自由意志正遭遇前所未有的哲学拷问。然而，统计意义上的高概率拟合，终究不等同于宿命论式的绝对决定。人之所以为人，恰在于我们在洞察自身局限与外在诱导之后，仍保有一份反思、悬置乃至自我否定的清醒自觉——此种超越工具理性的价值追问，正是文明尊严最后亦最坚固的防线。",
    pinyin:
      "Dāng yù cè mó xíng dé yǐ píng jiè hǎi liàng xíng wéi guǐ jì jīng zhǔn gōu lè gè tǐ piān hào nǎi zhì qíng xù bō dòng shí, rén lèi yǐn yǐ wéi ào de zì yóu yì zhì zhèng zāo yù qián suǒ wèi yǒu de zhé xué kǎo wèn. Rán ér, tǒng jì yì yì shàng de gāo gài lǜ nǐ hé, zhōng jiū bù děng tóng yú sù mìng lùn shì de jué duì jué dìng. Rén zhī suǒ yǐ wéi rén, qià zài yú wǒ men zài dòng chá zì shēn jú xiàn yǔ wài zài yòu dǎo zhī hòu, réng bǎo yǒu yí fèn fǎn sī, xuán zhì nǎi zhì zì wǒ fǒu dìng de qīng xǐng zì jué—cǐ zhǒng chāo yuè gōng jù lǐ xìng de jià zhí zhuī wèn, zhèng shì wén míng zūn yán zuì hòu yì zuì jiān gù de fáng xiàn.",
    meaning:
      "Khi các mô hình dự báo có thể dựa vào kho dấu vết hành vi khổng lồ để phác họa chuẩn xác sở thích cá nhân thậm chí dao động cảm xúc, ý chí tự do mà nhân loại từng tự hào đang đối mặt cuộc chất vấn triết học chưa từng có. Song sự khớp hàm xác suất cao về mặt thống kê rốt cuộc không đồng nghĩa với định đoạt tuyệt đối kiểu thuyết định mệnh. Con người sở dĩ là con người chính ở chỗ sau khi thấu rõ giới hạn bản thân và sự dẫn dụ từ ngoại cảnh, ta vẫn giữ được một phần tỉnh táo tự giác để phản tư, tạm gác lại thậm chí tự phủ định chính mình — sự truy vấn giá trị vượt lên lý tính công cụ ấy chính là phòng tuyến cuối cùng và kiên cố nhất của phẩm giá văn minh.",
    sentences: [
      {
        hanzi: "当预测模型得以凭借海量行为轨迹精准勾勒个体偏好乃至情绪波动时，人类引以为傲的自由意志正遭遇前所未有的哲学拷问。",
        pinyin: "Dāng yù cè mó xíng dé yǐ píng jiè hǎi liàng xíng wéi guǐ jì jīng zhǔn gōu lè gè tǐ piān hào nǎi zhì qíng xù bō dòng shí, rén lèi yǐn yǐ wéi ào de zì yóu yì zhì zhèng zāo yù qián suǒ wèi yǒu de zhé xué kǎo wèn.",
        meaning: "Khi mô hình dự báo phác họa chính xác sở thích và cảm xúc từ dữ liệu hành vi, ý chí tự do của con người đối mặt truy vấn triết học sâu sắc.",
      },
      {
        hanzi: "然而，统计意义上的高概率拟合，终究不等同于宿命论式的绝对决定。",
        pinyin: "Rán ér, tǒng jì yì yì shàng de gāo gài lǜ nǐ hé, zhōng jiū bù děng tóng yú sù mìng lùn shì de jué duì jué dìng.",
        meaning: "Tuy nhiên sự khớp hàm xác suất thống kê cao suy cho cùng không đồng nghĩa với định mệnh an bài tuyệt đối.",
      },
      {
        hanzi: "人之所以为人，恰在于我们在洞察自身局限与外在诱导之后，仍保有一份反思、悬置乃至自我否定的清醒自觉——此种超越工具理性的价值追问，正是文明尊严最后亦最坚固的防线。",
        pinyin: "Rén zhī suǒ yǐ wéi rén, qià zài yú wǒ men zài dòng chá zì shēn jú xiàn yǔ wài zài yòu dǎo zhī hòu, réng bǎo yǒu yí fèn fǎn sī, xuán zhì nǎi zhì zì wǒ fǒu dìng de qīng xǐng zì jué—cǐ zhǒng chāo yuè gōng jù lǐ xìng de jià zhí zhuī wèn, zhèng shì wén míng zūn yán zuì hòu yì zuì jiān gù de fáng xiàn.",
        meaning: "Con người là con người nhờ năng lực phản tư và tự giác vượt qua lý tính công cụ — phòng tuyến vững chắc nhất của phẩm giá văn minh.",
      },
    ],
    keyVocabulary: [
      { hanzi: "拷问", pinyin: "kǎo wèn", sinoVietnamese: "khảo vấn", meaning: "chất vấn sâu sắc", hskLevel: "HSK 9" },
      { hanzi: "宿命论", pinyin: "sù mìng lùn", sinoVietnamese: "túc mệnh luận", meaning: "thuyết định mệnh", hskLevel: "HSK 9" },
      { hanzi: "工具理性", pinyin: "gōng jù lǐ xìng", sinoVietnamese: "công cụ lý tính", meaning: "lý tính công cụ", hskLevel: "HSK 9" },
    ],
  },
];
