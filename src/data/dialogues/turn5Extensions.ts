/**
 * Authentic 5th closing/follow-up turn ([hanzi, pinyin, meaning]) for all 120 existing 4-turn scenarios.
 * Applied dynamically in scenarios.ts and hskCurriculum.ts so every dialogue reaches >= 5 turns.
 */
export const TURN5_BY_SCENARIO_ID: Record<string, [string, string, string]> = {
  // Base 8 scenarios
  "dlg-h1-greeting": [
    "哈哈，只要每天多听多写，你会觉得越来越简单！以后我们一起练习吧！",
    "Hā hā, zhǐ yào měi tiān duō tīng duō xiě, nǐ huì jué de yuè lái yuè jiǎn dān! Yǐ hòu wǒ men yì qǐ liàn xí ba!",
    "Haha, chỉ cần mỗi ngày nghe nhiều viết nhiều, bạn sẽ thấy ngày càng dễ! Sau này chúng ta cùng luyện tập nhé!",
  ],
  "dlg-h1-restaurant": [
    "好的，牛肉面和炒青菜马上就做，大概等十分钟。请慢用热茶！",
    "Hǎo de, niú ròu miàn hé chǎo qīng cài mǎ shàng jiù zuò, dà gài děng shí fēn zhōng. Qǐng màn yòng rè chá!",
    "Vâng ạ, mì bò và rau xào làm ngay đây, đợi khoảng mười phút ạ. Mời quý khách dùng trà nóng từ từ!",
  ],
  "dlg-h2-shopping": [
    "看您这么喜欢，给您打九折吧，两百五十二块！扫这里付款就行。",
    "Kàn nín zhè me xǐ huan, gěi nín dǎ jiǔ zhé ba, liǎng bǎi wǔ shí èr kuài! Sǎo zhè lǐ fù kuǎn jiù xíng.",
    "Thấy bạn thích vậy, mình giảm 10% nhé, còn 252 tệ! Quét mã ở đây thanh toán là được.",
  ],
  "dlg-h3-travel": [
    "出门左转走两百米就能看到地铁一号线B口，非常方便。祝您入住愉快！",
    "Chū mén zuǒ zhuǎn zǒu liǎng bǎi mǐ jiù néng kàn dào dì tiě yī hào xiàn B kǒu, fēi cháng fāng biàn. Zhù nín rù zhù yú kuài!",
    "Ra cửa rẽ trái đi bộ hai trăm mét là thấy cửa B tuyến tàu điện số 1, rất tiện ạ. Chúc quý khách lưu trú vui vẻ!",
  ],
  "dlg-h4-work": [
    "好，收到邮件后我第一时间过目并回复意见，辛苦你再细致核对一遍！",
    "Hǎo, shōu dào yóu jiàn hòu wǒ dì yī shí jiān guò mù bìng huí fù yì jiàn, xīn kǔ nǐ zài xì zhì hé duì yí biàn!",
    "Được, nhận được email anh sẽ xem ngay và phản hồi góp ý, vất vả cho em rà soát kỹ thêm lượt nữa!",
  ],
  "dlg-h5-opinion": [
    "“以结果为导向”确实直击职场效率痛点！非常感谢您今天极具启发的分享！",
    "Yǐ jié guǒ wéi dǎo xiàng què shí zhí jī zhí chǎng xiào lǜ tòng diǎn! Fēi cháng gǎn xiè nín jīn tiān jí jù qǐ fā de fēn xiǎng!",
    "\"Lấy kết quả làm định hướng\" thực sự đánh trúng điểm nghẽn hiệu suất công sở! Xin cảm ơn chia sẻ đầy gợi mở hôm nay của bạn!",
  ],
  "dlg-h6-business": [
    "贵司积极担责的态度和每日同步机制令人钦佩！期待下周准时收到首批货物！",
    "Guì sī jī jí dān zé de tài dù hé měi rì tóng bù jī zhì lìng rén qīn pèi! Qī dài xià zhōu zhǔn shí shōu dào shǒu pī huò wù!",
    "Thái độ nhận trách nhiệm tích cực và cơ chế cập nhật hàng ngày của quý công ty thật đáng trân trọng! Mong tuần tới nhận đủ lô hàng đầu đúng hẹn!",
  ],
  "dlg-h7-academic": [
    "把评价重心由静态文本转向动态思辨与实证能力，确实切中当下高教改革要害！",
    "Bǎ píng jià zhòng xīn yóu jìng tài wén běn zhuǎn xiàng dòng tài sī biàn yǔ shí zhèng néng lì, què shí qiè zhòng dāng xià gāo jiào gǎi gé yào hài!",
    "Chuyển trọng tâm đánh giá từ văn bản tĩnh sang năng lực tư duy phản biện và thực nghiệm động quả thực đánh trúng cốt lõi cải cách đại học hiện nay!",
  ],

  // HSK 1 scenarios (10)
  "dlg-h1-3": [
    "医生和老师都很了不起！以后我们一起多用中文聊聊天。",
    "Yī shēng hé lǎo shī dōu hěn liǎo bu qǐ! Yǐ hòu wǒ men yì qǐ duō yòng Zhōng wén liáo liao tiān.",
    "Bác sĩ và giáo viên đều rất tuyệt vời! Sau này chúng mình cùng nói chuyện bằng tiếng Trung nhiều nhé.",
  ],
  "dlg-h1-4": [
    "放心吧，我一定提前五分钟到！下午三点不见不散。",
    "Fàng xīn ba, wǒ yí dìng tí qián wǔ fēn zhōng dào! Xià wǔ sān diǎn bú jiàn bú sàn.",
    "Yên tâm đi, mình nhất định đến sớm 5 phút! Chiều 3 giờ không gặp không về.",
  ],
  "dlg-h1-5": [
    "好嘞，水果给您装好了！欢迎下次再来买。",
    "Hǎo lei, shuǐ guǒ gěi nín zhuāng hǎo le! Huān yíng xià cì zài lái mǎi.",
    "Vâng ạ, hoa quả đóng túi xong cho bạn rồi đây! Lần sau lại ghé mua nhé.",
  ],
  "dlg-h1-6": [
    "说定了！明天上午九点公园门口见，记得带一瓶水！",
    "Shuō dìng le! Míng tiān shàng wǔ jiǔ diǎn gōng yuán mén kǒu jiàn, jì de dài yì píng shuǐ!",
    "Chốt thế nhé! 9 giờ sáng mai gặp ở cổng công viên, nhớ mang theo chai nước nhé!",
  ],
  "dlg-h1-7": [
    "不客气！祝你一路平安，到北京玩儿得开心！",
    "Bú kè qi! Zhù nǐ yí lù píng ān, dào Běi jīng wánr de kāi xīn!",
    "Không có gì! Chúc bạn thượng lộ bình an, đến Bắc Kinh chơi thật vui nhé!",
  ],
  "dlg-h1-8": [
    "好啊，周末有空我们一起喝杯茶，用中文练习说话！",
    "Hǎo a, zhōu mò yǒu kòng wǒ men yì qǐ hē bēi chá, yòng Zhōng wén liàn xí shuō huà!",
    "Được đấy, cuối tuần rảnh tụi mình uống trà cùng luyện nói tiếng Trung nhé!",
  ],
  "dlg-h1-9": [
    "不客气，按时吃药多休息，两天后就会好起来的！",
    "Bú kè qi, àn shí chī yào duō xiū xi, liǎng tiān hòu jiù huì hǎo qǐ lái de!",
    "Không có gì, uống thuốc đúng giờ và nghỉ ngơi nhiều nhé, hai hôm nữa là khỏe ngay thôi!",
  ],
  "dlg-h1-10": [
    "不用谢，明天上课我再检查你的本子，加油！",
    "Bú yòng xiè, míng tiān shàng kè wǒ zài jiǎn chá nǐ de běn zi, jiā yóu!",
    "Không cần cảm ơn đâu, mai lên lớp thầy kiểm tra vở em tiếp, cố lên nhé!",
  ],
  "dlg-h1-11": [
    "没问题，坐稳了，走高速大约三十分钟就到三号航站楼！",
    "Méi wèn tí, zuò wěn le, zǒu gāo sù dà yuē sān shí fēn zhōng jiù dào sān hào háng zhàn lóu!",
    "Không vấn đề gì, ngồi chắc nhé, đi cao tốc khoảng 30 phút là tới nhà ga số 3!",
  ],
  "dlg-h1-12": [
    "太好了！那我们明天晚上六点去那家火锅店大吃一顿！",
    "Tài hǎo le! Nà wǒ men míng tiān wǎn shang liù diǎn qù nà jiā huǒ guō diàn dà chī yí dùn!",
    "Tuyệt quá! Thế 6 giờ tối mai chúng ta qua quán lẩu đó ăn một bữa thật ngon nhé!",
  ],

  // HSK 2 scenarios (10)
  "dlg-h2-2": [
    "当然可以，微信和支付宝都支持！我帮您拿一台全新未拆封的。",
    "Dāng rán kě yǐ, Wēi xìn hé Zhī fù bǎo dōu zhī chí! Wǒ bāng nín ná yì tái quán xīn wèi chāi fēng de.",
    "Tất nhiên được ạ, WeChat hay Alipay đều hỗ trợ! Em lấy cho anh một chiếc mới nguyên hộp nhé.",
  ],
  "dlg-h2-3": [
    "人多才热闹呢！周六晚上六点半在我家楼下等你们！",
    "Rén duō cái rè nao ne! Zhōu liù wǎn shang liù diǎn bàn zài wǒ jiā lóu xià děng nǐ men!",
    "Đông người mới vui chứ! 6 rưỡi tối thứ Bảy mình đợi hai bạn dưới sảnh nhà nhé!",
  ],
  "dlg-h2-4": [
    "国际平邮一共四十五块钱，这是您的发票和快递单号，请收好！",
    "Guó jì píng yóu yí gòng sì shí wǔ kuài qián, zhè shì nín de fā piào hé kuài dì dān hào, qǐng shōu hǎo!",
    "Gửi thường quốc tế tổng cộng 45 tệ ạ, đây là biên lai và mã vận đơn, bạn giữ cẩn thận nhé!",
  ],
  "dlg-h2-5": [
    "好嘞！明天早上六点半公园东门口集合，记得穿轻便运动鞋！",
    "Hǎo lei! Míng tiān zǎo shang liù diǎn bàn gōng yuán dōng mén kǒu jí hé, jì de chuān qīng biàn yùn dòng xié!",
    "Ok! 6 giờ rưỡi sáng mai tập trung cổng đông công viên, nhớ đi giày thể thao nhẹ nhé!",
  ],
  "dlg-h2-6": [
    "两张票一共一百六十块，周日晚上七点我们在体育馆北门汇合！",
    "Liǎng zhāng piào yí gòng yì bǎi liù shí kuài, zhōu rì wǎn shang qī diǎn wǒ men zài tǐ yù guǎn běi mén huì hé!",
    "Hai vé tổng 160 tệ nhé, 7 giờ tối Chủ nhật tụi mình hẹn ở cổng bắc sân vận động!",
  ],
  "dlg-h2-7": [
    "真是太谢谢你了，说得这么清楚！我这就去公交站等车。",
    "Zhēn shi tài xiè xie nǐ le, shuō de zhè me qīng chu! Wǒ zhè jiù qù gōng jiāo zhàn děng chē.",
    "Cảm ơn bạn nhiều lắm, chỉ đường rõ ràng quá! Mình ra trạm xe buýt đợi ngay đây.",
  ],
  "dlg-h2-8": [
    "好的老师，我一定准时到，还会把修改后的作文一并带过去！",
    "Hǎo de lǎo shī, wǒ yí dìng zhǔn shí dào, hái huì bǎ xiū gǎi hòu de zuò wén yí bìng dài guò qù!",
    "Vâng thưa thầy, em nhất định đến đúng giờ và mang theo bài văn đã sửa ạ!",
  ],
  "dlg-h2-9": [
    "如果快到期还没看完，可以在图书馆网站自己续借一次，特别方便！",
    "Rú guǒ kuài dào qī hái méi kàn wán, kě yǐ zài tú shū guǎn wǎng zhàn zì jǐ xù jiè yí cì, tè bié fāng biàn!",
    "Nếu gần hết hạn mà chưa đọc xong, bạn có thể tự gia hạn thêm một lần trên web thư viện, tiện lắm!",
  ],
  "dlg-h2-10": [
    "没问题阮先生！靠窗位置已帮您留好，周六晚上六点半见！",
    "Méi wèn tí Ruǎn xiān sheng! Kào chuāng wèi zhi yǐ bāng nín liú hǎo, zhōu liù wǎn shang liù diǎn bàn jiàn!",
    "Không vấn đề gì anh Nguyễn! Bàn cạnh cửa sổ đã giữ cho anh rồi, hẹn 6 rưỡi tối thứ Bảy ạ!",
  ],
  "dlg-h2-11": [
    "太感谢了，这下我放心多了！我马上跑去三楼办公室找他！",
    "Tài gǎn xiè le, zhè xià wǒ fàng xīn duō le! Wǒ mǎ shàng pǎo qù sān lóu bàn gōng shì zhǎo tā!",
    "Cảm ơn cậu nhiều, thế là yên tâm hẳn! Mình chạy ngay lên văn phòng tầng 3 tìm thầy!",
  ],

  // HSK 3 scenarios (10)
  "dlg-h3-2": [
    "今天下午四点我有空，我们在地铁口汇合后我带您过去实地看看吧！",
    "Jīn tiān xià wǔ sì diǎn wǒ yǒu kòng, wǒ men zài dì tiě kǒu huì hé hòu wǒ dài nín guò qù shí dì kàn kan ba!",
    "4 giờ chiều nay tôi rảnh, mình gặp ở cửa tàu điện rồi tôi dẫn bạn qua xem nhà trực tiếp nhé!",
  ],
  "dlg-h3-3": [
    "可以的！只要在手机上输入卡号和预留手机号收验证码就能顺利绑定。",
    "Kě yǐ de! Zhǐ yào zài shǒu jī shàng shū rù kǎ hào hé yù liú shǒu jī hào shōu yàn zhèng mǎ jiù néng shùn lì bǎng dìng.",
    "Được ạ! Chỉ cần nhập số thẻ và số điện thoại đăng ký nhận mã xác nhận là liên kết xong ngay.",
  ],
  "dlg-h3-4": [
    "开车前四十八小时以上改签免收手续费！新票已经出好了，祝您旅途顺利！",
    "Kāi chē qián sì shí bā xiǎo shí yǐ shàng gǎi qiān miǎn shōu shǒu xù fèi! Xīn piào yǐ jīng chū hǎo le, zhù nín lǚ tú shùn lì!",
    "Đổi trước giờ tàu chạy trên 48 tiếng được miễn phí ạ! Vé mới in xong rồi, chúc anh đi đường thuận lợi!",
  ],
  "dlg-h3-5": [
    "温水马上给您送来，您点的清淡菜品十五分钟左右就能上齐！",
    "Wēn shuǐ mǎ shàng gěi nín sòng lái, nín diǎn de qīng dàn cài pǐn shí wǔ fēn zhōng zuǒ yòu jiù néng shàng qí!",
    "Nước ấm mang ra ngay đây ạ, các món thanh đạm anh gọi khoảng 15 phút nữa lên đủ!",
  ],
  "dlg-h3-6": [
    "“先猜大意再记生词”真是个好方法，我从今晚开始也试试看！",
    "Xiān cāi dà yì zài jì shēng cí zhēn shì gè hǎo fāng fǎ, wǒ cóng jīn wǎn kāi shǐ yě shì shi kàn!",
    "\"Đoán ý chính trước rồi mới ghi từ mới\" đúng là cách hay, từ tối nay mình cũng thử theo cậu!",
  ],
  "dlg-h3-7": [
    "没关系，现在安检口人还不多，整理好随身包就可以轻松过关登机啦！",
    "Méi guān xi, xiàn zài ān jiǎn kǒu rén hái bù duō, zhěng lǐ hǎo suí shēn bāo jiù kě yǐ qīng sōng guò guān dēng jī la!",
    "Không sao đâu, giờ cửa an ninh chưa đông lắm, xếp gọn túi xách tay là qua cổng lên máy bay nhẹ nhàng rồi!",
  ],
  "dlg-h3-8": [
    "谢谢主管关心！我先休息一下，要是身体好转了明天按时到岗！",
    "Xiè xie zhǔ guǎn guān xīn! Wǒ xiān xiū xi yí xià, yào shì shēn tǐ hǎo zhuǎn le míng tiān àn shí dào gǎng!",
    "Em cảm ơn anh quản lý quan tâm! Em nghỉ ngơi trước, nếu khỏe hơn mai em đi làm đúng giờ ạ!",
  ],
  "dlg-h3-9": [
    "好嘞，我已经帮您登记好了，叮嘱维修师傅快到之前先给您去电话！",
    "Hǎo lei, wǒ yǐ jīng bāng nín dēng jì hǎo le, dīng zhǔ wéi xiū shī fu kuài dào zhī qián xiān gěi nín qù diàn huà!",
    "Vâng, bác ghi sổ giúp cháu rồi, sẽ dặn chú thợ sửa trước khi tới gọi điện cho cháu trước!",
  ],
  "dlg-h3-10": [
    "太有条理啦！那明天早上七点我们在学校大门口准时集合出发！",
    "Tài yǒu tiáo lǐ la! Nà míng tiān zǎo shang qī diǎn wǒ men zài xué xiào dà mén kǒu zhǔn shí jí hé chū fā!",
    "Chu đáo gọn gàng quá! Vậy 7 giờ sáng mai tụi mình tập trung đúng giờ ở cổng chính trường nhé!",
  ],
  "dlg-h3-11": [
    "太期待了！我对越南春卷和滴漏咖啡垂涎好久了，周末一定要去尝正宗的味道！",
    "Tài qī dài le! Wǒ duì Yuè nán chūn juǎn hé dī lòu kā fēi chuí xián hǎo jiǔ le, zhōu mò yí dìng yào qù cháng zhèng zōng de wèi dao!",
    "Mong quá đi! Mình thèm nem cuốn Việt Nam và cà phê phin lâu lắm rồi, cuối tuần nhất định đi ăn chuẩn vị!",
  ],

  // HSK 4 scenarios (10)
  "dlg-h4-2": [
    "能在突发状况下迅速协调备选方案保住交付节点，正是我们最看重的抗压执行力！",
    "Néng zài tū fā zhuàng kuàng xià xùn sù xié tiáo bèi xuǎn fāng àn bǎo zhù jiāo fù jié diǎn, zhèng shì wǒ men zuì kàn zhòng de kàng yā zhí xíng lì!",
    "Biết nhanh chóng điều phối phương án dự phòng giữ đúng tiến độ khi có biến cố chính là năng lực chịu áp lực mà chúng tôi coi trọng nhất!",
  ],
  "dlg-h4-3": [
    "照片我已核对确认属实！加急重发的新包裹今晚寄出，大约后天就能送到您手中！",
    "Zhào piàn wǒ yǐ hé duì què rèn shǔ shí! Jiā jí chóng fā de xīn bāo guǒ jīn wǎn jì chū, dà yuē hòu tiān jiù néng sòng dào nín shǒu zhōng!",
    "Em kiểm tra ảnh đúng thực tế rồi ạ! Kiện hàng gửi bù hỏa tốc xuất đi tối nay, khoảng ngày kia sẽ tới tay anh!",
  ],
  "dlg-h4-4": [
    "设立消费限额加每周记账复盘，既享受扫码便捷又管住了钱包，这习惯值得学！",
    "Shè lì xiāo fèi xiàn é jiā měi zhōu jì zhàng fù pán, jì xiǎng shòu sǎo mǎ biàn jié yòu guǎn zhù le qián bāo, zhè xí guàn zhí de xué!",
    "Đặt hạn mức chi tiêu kèm tổng kết sổ sách mỗi tuần vừa tiện lợi vừa giữ chặt ví tiền, thói quen này đáng học hỏi lắm!",
  ],
  "dlg-h4-5": [
    "“先跑通核心功能，再逐步打磨细节”最有说服力！那就按方案A全员全力推进！",
    "Xiān pǎo tōng hé xīn gōng néng, zài zhú bù dǎ mó xì jié zuì yǒu shuō fú lì! Nà jiù àn fāng àn A quán yuán quán lì tuī jìn!",
    "\"Làm thông luồng tính năng lõi trước rồi trau chuốt chi tiết sau\" nghe thuyết phục nhất! Vậy cả nhóm dồn toàn lực theo phương án A nhé!",
  ],
  "dlg-h4-6": [
    "好，下周初材料交齐后我第一时间帮你递交审核，有问题随时来办公室找我。",
    "Hǎo, xià zhōu chū cái liào jiāo qí hòu wǒ dì yī shí jiān bāng nǐ dì jiāo shěn hé, yǒu wèn tí suí shí lái bàn gōng shì zhǎo wǒ.",
    "Được rồi, đầu tuần tới nộp đủ hồ sơ cô chuyển đi duyệt ngay cho em, có gì cứ qua văn phòng tìm cô.",
  ],
  "dlg-h4-7": [
    "把明天的事安顿好再放空睡觉！今晚我就试着花十分钟列好计划表早点躺下！",
    "Bǎ míng tiān de shì ān dùn hǎo zài fàng kōng shuì jiào! Jīn wǎn wǒ jiù shì zhe huā shí fēn zhōng liè hǎo jì huà biǎo zǎo diǎn tǎng xià!",
    "Xếp xong việc ngày mai rồi mới thả lỏng đi ngủ! Tối nay mình thử viết bảng kế hoạch 10 phút rồi đi ngủ sớm xem!",
  ],
  "dlg-h4-8": [
    "说得太对了，载体不重要，能够每天静心阅读半小时才是真正稀缺的能力！",
    "Shuō de tài duì le, zài tǐ bú zhòng yào, néng gòu měi tiān jìng xīn yuè dú bàn xiǎo shí cái shì zhēn zhèng xī quē de néng lì!",
    "Đúng quá, phương tiện không quan trọng, rèn được thói quen tĩnh tâm đọc sách nửa tiếng mỗi ngày mới là thứ đáng quý!",
  ],
  "dlg-h4-9": [
    "好呀，那周六晚上聚餐见，到时候咱俩好好喝一杯把误会彻底聊开！",
    "Hǎo ya, nà zhōu liù wǎn shang jù cān jiàn, dào shí hou zán liǎ hǎo hǎo hē yì bēi bǎ wù huì chè dǐ liáo kāi!",
    "Nhất trí, hẹn tối thứ Bảy ăn tối nhé, hôm đó hai đứa làm ly giải tỏa hết hiểu lầm!",
  ],
  "dlg-h4-10": [
    "效率真高！今晚发我链接，明天午休我挑好民宿就一起把车票订下来！",
    "Xiào lǜ zhēn gāo! Jīn wǎn fā wǒ liàn jiē, míng tiān wǔ xiū wǒ tiāo hǎo mín sù jiù yì qǐ bǎ chē piào dìng xià lái!",
    "Nhanh nhẹn ghê! Tối nay gửi link cho mình nhé, trưa mai chọn xong homestay rồi đặt vé luôn!",
  ],
  "dlg-h4-11": [
    "放心吧！我会多绕两层气泡膜并贴上防潮标签，保证完好无损送到国外！",
    "Fàng xīn ba! Wǒ huì duō rào liǎng céng qì pào mó bìng tiē shàng fáng cháo biāo qiān, bǎo zhèng wán hǎo wú sǔn sòng dào guó wài!",
    "Yên tâm đi bạn! Tôi quấn thêm hai lớp xốp hơi và dán tem chống ẩm, bảo đảm nguyên vẹn tới nơi!",
  ],

  // HSK 5 scenarios (10)
  "dlg-h5-2": [
    "既能当断则断稳住执行力，又懂得私下凝聚共识，这正是成熟团队负责人最可贵的格局！",
    "Jì néng dāng duàn zé duàn wěn zhù zhí xíng lì, yòu dǒng de sī xià níng jù gòng shí, zhè zhèng shì chéng shú tuán duì fù zé rén zuì kě guì de gé jú!",
    "Vừa quyết đoán giữ vững kỷ luật thực thi vừa biết khéo léo gắn kết đồng thuận phía sau, đây chính là tầm vóc đáng quý nhất của trưởng nhóm trưởng thành!",
  ],
  "dlg-h5-3": [
    "平台流量倾斜加上消费者积分正向激励，确实比单纯发倡议书更能形成商业闭环！",
    "Píng tái liú liàng qīng xié jiā shàng xiāo fèi zhě jī fēn zhèng xiàng jī lì, què shí bǐ dān chún fā chàng yì shū gèng néng xíng chéng shāng yè bì huán!",
    "Ưu tiên hiển thị cho cửa hàng xanh kèm tích điểm thưởng cho khách hàng đúng là tạo vòng tuần hoàn thực chất hơn hẳn chỉ kêu gọi suông!",
  ],
  "dlg-h5-4": [
    "从“盯出勤时间”迈向“结果契约与透明日程”，只要规则建立起来，团队自由度与产出都能双赢！",
    "Cóng dīng chū qín shí jiān mài xiàng jié guǒ qì yuē yǔ tòu míng rì chéng, zhǐ yào guī zé jiàn lì qǐ lái, tuán duì zì yóu dù yǔ chǎn chū dōu néng shuāng yíng!",
    "Chuyển từ \"canh giờ điểm danh\" sang \"khoán kết quả và lịch trình minh bạch\", một khi quy chuẩn vững thì cả tự chủ lẫn hiệu suất đều thắng!",
  ],
  "dlg-h5-5": [
    "确实，用高互动课堂自然吸引学生注意力，远比生硬没收手机更有教育生命力！",
    "Què shí, yòng gāo hù dòng kè táng zì rán xī yǐn xué shēng zhù yì lì, yuǎn bǐ shēng yìng mò shōu shǒu jī gèng yǒu jiào yù shēng mìng lì!",
    "Đúng thế, dùng tiết học tương tác sôi nổi tự nhiên thu hút học sinh hiệu quả và giàu sức sống giáo dục hơn nhiều việc tịch thu điện thoại máy móc!",
  ],
  "dlg-h5-6": [
    "既体面守住了自己手头项目底线，又替我想好了无缝衔接的人选，我这就联系小陈！",
    "Jì tǐ miàn shǒu zhù le zì jǐ shǒu tóu xiàng mù dǐ xiàn, yòu tì wǒ xiǎng hǎo le wú fèng xián jiē de rén xuǎn, wǒ zhè jiù lián xì Xiǎo Chén!",
    "Vừa khéo léo bảo vệ tiến độ việc đang ôm vừa giới thiệu giúp người thay thế ăn ý, chị liên hệ Tiểu Trần ngay đây!",
  ],
  "dlg-h5-7": [
    "把流量预算往真实评测与短转化链路倾斜，建议非常切中要害！下午咱们立刻按新方案调优！",
    "Bǎ liú liàng yù suàn wǎng zhēn shí píng cè yǔ duǎn zhuǎn huà liàn lù qīng xié, jiàn yì fēi cháng qiè zhòng yào hài! Xià wǔ zán men lì kè àn xīn fāng àn tiáo yōu!",
    "Dồn ngân sách sang bài đánh giá chân thực và rút ngắn luồng đặt mua, góp ý cực kỳ trúng đích! Chiều nay ta điều chỉnh ngay!",
  ],
  "dlg-h5-8": [
    "只有让年轻人靠传统手艺体面致富并创造出审美共鸣，非遗传承才会有源源不断的新血！",
    "Zhǐ yǒu ràng nián qīng rén kào chuán tǒng shǒu yì tǐ miàn zhì fù bìng chuàng zào chū shěn měi gòng míng, fēi yí chuán chéng cái huì yǒu yuán yuán bú duàn de xīn xuè!",
    "Chỉ khi người trẻ sống khỏe bằng nghề truyền thống và tạo được đồng cảm thẩm mỹ đương đại thì di sản mới có dòng máu mới kế thừa bền bỉ!",
  ],
  "dlg-h5-9": [
    "关注现金流与团队真实壁垒，不被口号泡沫冲昏头脑，您这番忠告让我踏实多了！",
    "Guān zhù xiàn jīn liú yǔ tuán duì zhēn shí bì lěi, bú bèi kǒu hào pào mò chōng hūn tóu nǎo, nín zhè fān zhōng gào ràng wǒ tā shi duō le!",
    "Soi kỹ dòng tiền và năng lực lõi thay vì say men khẩu hiệu hào nhoáng, lời khuyên này giúp em tỉnh táo hơn nhiều rồi ạ!",
  ],
  "dlg-h5-10": [
    "务必遵照医嘱吃满整个五天疗程才算彻底清除隐患，平时多喝温水注意避开辛辣油腻！",
    "Wù bì zūn zhào yī zhǔ chī mǎn zhěng gè wǔ tiān liáo chéng cái suàn chè dǐ qīng chú yǐn huàn, píng shí duō hē wēn shuǐ zhù yì bì kāi xīn là yóu nì!",
    "Nhất định uống đủ trọn liệu trình năm ngày theo đơn mới dứt điểm hẳn nhé, uống nhiều nước ấm và kiêng cay dầu mỡ!",
  ],
  "dlg-h5-11": [
    "克制的镜头留白比直白说教更有穿透力，好作品果然经得起时间反复回味！",
    "Kè zhì de jìng tóu liú bái bǐ zhí bái shuō jiào gèng yǒu chuān tòu lì, hǎo zuò pǐn guǒ rán jīng de qǐ shí jiān fǎn fù huí wèi!",
    "Khoảng lặng tiết chế giàu sức lay động hơn hẳn lời rao giảng trực diện, tác phẩm hay đúng là càng ngẫm càng thấm!",
  ],

  // HSK 6 scenarios (10)
  "dlg-h6-2": [
    "两年免费质保与明晰赔付细则打消了我方最后的运维顾虑，请法务明天上午落实最终文本签署！",
    "Liǎng nián miǎn fèi zhì bǎo yǔ míng xī péi fù xì zé dǎ xiāo le wǒ fāng zuì hòu de yùn wéi gù lǜ, qǐng fǎ wù míng tiān shàng wǔ luò shí zuì zhōng wén běn qiān shǔ!",
    "Bảo hành miễn phí hai năm kèm điều khoản bồi thường minh bạch đã gỡ bỏ mọi băn khoăn vận hành, sáng mai bộ phận pháp chế chốt ký văn bản cuối cùng nhé!",
  ],
  "dlg-h6-3": [
    "坦诚公布方案并引入独立监督确实是扭转舆论的唯一正途！我们这就按此口径起草公关声明！",
    "Tǎn chéng gōng bù fāng àn bìng yǐn rù dú lì jiān dū què shí shì niǔ zhuǎn yú lùn de wéi yī zhèng tú! Wǒ men zhè jiù àn cǐ kǒu jìng qǐ cǎo gōng guān shēng míng!",
    "Công khai thẳng thắn phương án khắc phục và mời bên thứ ba giám sát đúng là con đường duy nhất xoay chuyển dư luận! Ta soạn ngay thông cáo theo hướng này!",
  ],
  "dlg-h6-4": [
    "短期靠法规划出底线，长期靠品牌公信力胜出！非常精辟的行业洞见！",
    "Duǎn qī kào fǎ guī huà chū dǐ xiàn, cháng qī kào pǐn pái gōng xìn lì shèng chū! Fēi cháng jīng pì de háng yè dòng jiàn!",
    "Ngắn hạn dựa pháp quy giữ ranh giới, dài hạn thắng bằng uy tín thương hiệu! Nhận định ngành sắc sảo thật!",
  ],
  "dlg-h6-5": [
    "原材料敏感性测算表和三条优先级举措正是高管会最急需的决策依据，辛苦你今早补充完善！",
    "Yuán cái liào mǐn gǎn xìng cè suàn biǎo hé sān tiáo yōu xiān jí jǔ cuò zhèng shì gāo guǎn huì zuì jí xū de jué cè yī jù, xīn kǔ nǐ jīn zǎo bǔ chōng wán shàn!",
    "Bảng tính độ nhạy giá nguyên liệu và ba giải pháp ưu tiên đúng là thứ ban lãnh đạo cần nhất để ra quyết định, phiền bạn bổ sung hoàn thiện sáng nay nhé!",
  ],
  "dlg-h6-6": [
    "高耗能技改配合屋顶光伏与绿色低息信贷，兼顾了生态转型与现金流稳健，感谢专家精准指导！",
    "Gāo hào néng jì gǎi pèi hé wū dǐng guāng fú yǔ lǜ sè dī xī xìn dài, jiān gù le shēng tài zhuǎn xíng yǔ xiàn jīn liú wěn jiàn, gǎn xiè zhuān jiā jīng zhǔn zhǐ dǎo!",
    "Cải tạo khâu tiêu hao cao kết hợp điện mặt trời áp mái và tín dụng xanh lãi ưu đãi vừa bảo đảm chuyển đổi xanh vừa giữ dòng tiền vững vàng!",
  ],
  "dlg-h6-7": [
    "各美其美、美美与共的文化交融解读得太传神了！期待两国青年在更多领域展开文化共创！",
    "Gè měi qí měi, měi měi yǔ gòng de wén huà jiāo róng jiě dú de tài chuán shén le! Qī dài liǎng guó qīng nián zài gèng duō lǐng yù zhǎn kāi wén huà gòng chuàng!",
    "Sự giao thoa \"mỗi nền văn hóa một vẻ đẹp riêng cùng tỏa sáng\" được diễn giải thật tinh tế! Mong thanh niên hai nước đồng sáng tạo thêm nhiều dự án văn hóa!",
  ],
  "dlg-h6-8": [
    "既不放过时效又严守核实底线，这才是全媒体时代严肃新闻人的专业操守！",
    "Jì bú fàng guò shí xiào yòu yán shǒu hé shí dǐ xiàn, zhè cái shì quán méi tǐ shí dài yán sù xīn wén rén de zhuān yè cāo shǒu!",
    "Vừa không bỏ lỡ tính thời sự vừa giữ chặt lằn ranh kiểm chứng, đó mới là khí chất nhà báo chuyên nghiệp thời đa phương tiện!",
  ],
  "dlg-h6-9": [
    "研发占六成筑高技术护城河、运营储备金保稳健，资金分配逻辑非常清晰！请下周参加终审路演！",
    "Yán fā zhàn liù chéng zhù gāo jì shù hù chéng hé, yùn yíng chǔ bèi jīn bǎo wěn jiàn, zī jīn fēn pèi luó ji fēi cháng qīng xī! Qǐng xià zhōu cān jiā zhōng shěn lù yǎn!",
    "Sáu mươi phần trăm cho R&D xây hào lũy công nghệ kèm quỹ dự phòng vững chắc, logic phân bổ vốn rất sắc nét! Mời anh dự vòng thẩm định cuối tuần sau!",
  ],
  "dlg-h6-10": [
    "“脚踏实地深耕，敢于仰望星空”，这番寄语送得真挚又有力量，祝所有毕业生前程似锦！",
    "Jiǎo tā shí dì shēn gēng, gǎn yú yǎng wàng xīng kōng, zhè fān jì yǔ sòng de zhēn zhì yòu yǒu lì liàng, zhù suǒ yǒu bì yè shēng qián chéng sì jǐn!",
    "\"Vững bước thực tế đào sâu chuyên môn, dám ngước nhìn bầu trời sao\", lời nhắn nhủ chân thành và đầy nội lực quá, chúc các tân cử nhân tiền đồ rạng rỡ!",
  ],
  "dlg-h6-11": [
    "共建联合实验室与实战基地，打通“产学研用”最后一公里，这份建言极具可操作性！",
    "Gòng jiàn lián hé shí yàn shì yǔ shí zhàn jī dì, dǎ tōng chǎn xué yán yòng zuì hòu yì gōng lǐ, zhè fèn jiàn yán jí jù kě cāo zuò xìng!",
    "Cùng xây dựng phòng thí nghiệm liên kết và cơ sở thực hành giúp thông suốt chặng cuối từ nghiên cứu đến sản xuất, kiến nghị này cực kỳ khả thi!",
  ],

  // HSK 7 scenarios (10)
  "dlg-h7-2": [
    "以历时语料断代校准防范时代错置，体现出难得的语文学严谨意识，方法论证据充分！",
    "Yǐ lì shí yǔ liào duàn dài jiào zhǔn fáng fàn shí dài cuò zhì, tǐ xiàn chū nán dé de yǔ wén xué yán jǐn yì shí, fāng fǎ lùn zhèng jù chōng fèn!",
    "Dùng kho ngữ liệu lịch đại hiệu chuẩn phân kỳ nhằm ngừa sai lệch thời đại thể hiện sự cẩn trọng ngữ văn đáng quý, phương pháp luận hoàn toàn thuyết phục!",
  ],
  "dlg-h7-3": [
    "引入中立评估机构按公允价值差额结算确实最能消弭主观估价分歧，我方同意按此框架起草协议！",
    "Yǐn rù zhōng lì píng gū jī gòu àn gōng yǔn jià zhí chā é jié suàn què shí zuì néng xiāo mǐ zhǔ guān gū jià fēn qí, wǒ fāng tóng yì àn cǐ kuàng jià qǐ cǎo xié yì!",
    "Mời tổ chức định giá trung lập tính phần chênh lệch theo giá trị hợp lý đúng là cách hóa giải bất đồng tốt nhất, bên tôi đồng ý soạn thảo thỏa thuận theo khung này!",
  ],
  "dlg-h7-4": [
    "强化预期管理并在汇率弹性与防套利间动态走钢丝，切中当前开放宏观调控核心难点！",
    "Qiáng huà yù qī guǎn lǐ bìng zài huì lǜ dàn xìng yǔ fáng tào lì jiān dòng tài zǒu gāng sī, qiè zhòng dāng qián kāi fàng hóng guān tiáo kòng hé xīn nán diǎn!",
    "Tăng cường điều tiết kỳ vọng và giữ cân bằng động giữa linh hoạt tỷ giá với chống đầu cơ chênh lệch lãi suất, trúng phóc nút thắt điều hành vĩ mô hiện nay!",
  ],
  "dlg-h7-5": [
    "算法拼概率，译者传神韵！这正是人文审美跨文化摆渡人永远不可被替代的高光所在！",
    "Suàn fǎ pīn gài lǜ, yì zhě chuán shén yùn! Zhè zhèng shì rén wén shěn měi kuà wén huà bǎi dù rén yǒng yuǎn bù kě bèi tì dài de gāo guāng suǒ zài!",
    "Thuật toán dò xác suất, dịch giả truyền thần thái! Đó chính là giá trị bất khả thay thế của người chuyển tải mỹ học liên văn hóa!",
  ],
  "dlg-h7-6": [
    "最小权限周期清理加上全链路审计日志留痕，技术与合规双轮驱动，信息安全组立即立项落实！",
    "Zuì xiǎo quán xiàn zhōu qī qīng lǐ jiā shàng quán liàn lù shěn jì rì zhì liú hén, jì shù yǔ hé guī shuāng lún qū dòng, xìn xī ān quán zǔ lì kè lì xiàng luò shí!",
    "Rà soát thu hồi quyền tối thiểu định kỳ kèm nhật ký kiểm toán toàn chuỗi, song hành kỹ thuật và tuân thủ, nhóm an ninh thông tin triển khai ngay!",
  ],
  "dlg-h7-7": [
    "从冰冷硬件参数回归无障碍适老交互与社区救急联动，这才是银发科技最应走的人本正道！",
    "Cóng bīng lěng yìng jiàn cān shù huí guī wú zhàng ài shì lǎo jiāo hù yǔ shè qū jiù jí lián dòng, zhè cái shì yín fà kē jì zuì yīng zǒu de rén běn zhèng dào!",
    "Rời bỏ cuộc đua thông số khô khan để quay về tương tác thân thiện người cao tuổi và kết nối cấp cứu cộng đồng, đó mới là con đường nhân bản của công nghệ tuổi bạc!",
  ],
  "dlg-h7-8": [
    "抓大放小先锁定前二十高耗能上游并以模板辅导赋能，路线图务实而不流于形式，审计部高度认可！",
    "Zhuā dà fàng xiǎo xiān suǒ dìng qián èr shí gāo hào néng shàng yóu bìng yǐ mó bǎn fǔ dǎo fù néng, lù xiàn tú wù shí ér bù liú yú xíng shì, shěn jì bù gāo dù rèn kě!",
    "Tập trung vào hai mươi nhà cung ứng tiêu hao năng lượng lớn nhất kèm mẫu biểu hỗ trợ chuyển đổi, lộ trình rất thực chất chứ không hình thức!",
  ],
  "dlg-h7-9": [
    "激活消极桥下边角地与推行潮汐共享停车，向存量空间要城市温度，非常高明的微更新思路！",
    "Jī huó xiāo jí qiáo xià biān jiǎo dì yǔ tuī xíng cháo xī gòng xiǎng tíng chē, xiàng cún liàng kōng jiān yào chéng shì wēn dù, fēi cháng gāo míng de wēi gēng xīn sī lù!",
    "Đánh thức không gian chết dưới gầm cầu và tổ chức đỗ xe luân phiên theo khung giờ để khơi dậy hơi ấm đô thị từ quỹ đất hiện hữu, tư duy chỉnh trang rất cao tay!",
  ],
  "dlg-h7-10": [
    "专利强制许可与公共医保共担机制正是防止基因疗法沦为富人特权的制度堤坝，极具人文关怀！",
    "Zhuān lì qiáng zhì xǔ kě yǔ gōng gòng yī bǎo gòng dān jī zhì zhèng shì fáng zhǐ jī yīn liáo fǎ lún wéi fù rén tè quán de zhì dù dī bà, jí jù rén wén guān huái!",
    "Cơ chế cấp phép bắt buộc và đồng chi trả bảo hiểm công chính là con đê thể chế ngăn liệu pháp gen biến thành đặc quyền giới giàu, rất giàu tính nhân văn!",
  ],
  "dlg-h7-11": [
    "将冗余备货重估为预防天价断供的“必要商业保险”，账算通了，董事会在资本配置上自然全力支持！",
    "Jiāng rǒng yú bèi huò chóng gū wéi yù fáng tiān jià duàn gōng de bì yào shāng yè bǎo xiǎn, zhàng suàn tōng le, dǒng shì huì zài zī běn pèi zhì shàng zì rán quán lì zhī chí!",
    "Định vị lại lượng tồn kho dự phòng thành \"khoản bảo hiểm kinh doanh thiết yếu\" ngừa đứt gãy chuỗi, tính thông bài toán này thì hội đồng quản trị ủng hộ hết mình!",
  ],

  // HSK 8 scenarios (11)
  "dlg-h8-1": [
    "以制度经济学嵌入社会网络微结构解析历史兴衰，逻辑自洽且史料扎实，答辩委员会全票通过！",
    "Yǐ zhì dù jīng jì xué qiàn rù shè huì wǎng luò wēi jié gòu jiě xī lì shǐ xīng shuāi, luó ji zì qià qiě shǐ liào zhā shi, dá biàn wěi yuán huì quán piào tōng guò!",
    "Lồng ghép kinh tế học thể chế vào vi cấu trúc mạng lưới xã hội để giải mã hưng suy lịch sử, lập luận chặt chẽ sử liệu vững chắc, hội đồng nhất trí thông qua!",
  ],
  "dlg-h8-2": [
    "先诉诸行业技术仲裁以护住商誉，极端情形再保留司法救济，兼顾效率与终局保障，合议通过！",
    "Xiān sù zhū háng yè jì shù zhòng cái yǐ hù zhù shāng yù, jí duān qíng xíng zài bǎo liú sī fǎ jiù jì, jiān gù xiào lǜ yǔ zhōng jú bǎo zhàng, hé yì tōng guò!",
    "Ưu tiên trọng tài kỹ thuật ngành giữ thể diện hợp tác và bảo lưu tố tụng tư pháp cho trường hợp cực đoan, vừa nhanh vừa an toàn pháp lý!",
  ],
  "dlg-h8-3": [
    "从“寓言即认识论破壁之槌”重释庄子虚实边界，可谓深得先秦哲学神髓，令人击节赞叹！",
    "Cóng yù yán jí rèn shi lùn pò bì zhī chuí chóng shì Zhuāng zǐ xū shí biān jiè, kě wèi shēn dé xiān Qín zhé xué shén suǐ, lìng rén jī jié zàn tàn!",
    "Diễn giải lại ranh giới hư thực của Trang Tử như \"nhát búa phá vỡ thành kiến nhận thức luận\", thật thấu suốt tinh hoa triết học Tiên Tần!",
  ],
  "dlg-h8-4": [
    "以实时可审计链上准备金制度遏制循环抵押螺旋，确实是防范系统性去杠杆踩踏的核心药方！",
    "Yǐ shí shí kě shěn jì liàn shàng zhǔn bèi jīn zhì dù è zhì xún huán dǐ yā luó xuán, què shí shì fáng fàn xì tǒng xìng qù gàng gǎn cǎi tà de hé xīn yào fāng!",
    "Dùng cơ chế dự trữ trên chuỗi kiểm toán theo thời gian thực để chặn vòng xoáy thế chấp chồng chéo đúng là liều thuốc gốc ngừa sụp đổ dây chuyền!",
  ],
  "dlg-h8-5": [
    "“修旧如旧保持时间纵深感，以可逆数字影像补足历史场景”，这正是当代国际宪章推崇的修复伦理！",
    "Xiū jiù rú jiù bǎo chí shí jiān zòng shēn gǎn, yǐ kě nì shù zì yǐng xiàng bǔ zú lì shǐ chǎng jǐng, zhè zhèng shì dāng dài guó jì xiàn zhāng tuī chóng de xiū fù lún lǐ!",
    "\"Tu bổ giữ nguyên dấu vết thời gian và dùng trình chiếu số khả nghịch tái hiện bối cảnh xưa\", đây chính là chuẩn mực đạo đức bảo tồn quốc tế!",
  ],
  "dlg-h8-6": [
    "以“足够好即可推进迭代”消解瘫痪型完美主义，把自我价值从苛刻标准中解绑，极有疗愈价值！",
    "Yǐ zú gòu hǎo jí kě tuī jìn dié dài xiāo jiě tān huàn xíng wán měi zhǔ yì, bǎ zì wǒ jià zhí cóng kē kè biāo zhǔn zhōng jiě bǎng, jí yǒu liáo yù jià zhí!",
    "Lấy tinh thần \"đủ tốt để bước tiếp hoàn thiện dần\" hóa giải chứng trì trệ vì cầu toàn và giải phóng giá trị bản thân khỏi tiêu chuẩn khắc nghiệt!",
  ],
  "dlg-h8-7": [
    "依人类创作指令介入与实质性二次编排深度划分权利归属，界线清晰务实，为数字版权立法提供了绝佳范本！",
    "Yī rén lèi chuàng zuò zhǐ lìng jiè rù yǔ shí zhì xìng èr cì biān pái shēn dù huà fēn quán lì guī shǔ, jiè xiàn qīng xī wù shí, wèi shù zì bǎn quán lì fǎ tí gōng le jué jiā fàn běn!",
    "Phân định quyền sở hữu dựa trên mức độ can thiệp sáng tạo và biên tập thực chất của con người, ranh giới sắc nét rất thực tiễn cho luật bản quyền số!",
  ],
  "dlg-h8-8": [
    "构建“中国技术底座研发+东盟多点柔性加工组装”的协同走廊而非零和迁移，战略视野宏阔老辣！",
    "Gòu jiàn Zhōng guó jì shù dǐ zuò yán fā jiā Dōng méng duō diǎn róu xìng jiā gōng zǔ zhuāng de xié tóng zǒu láng ér fēi líng hé qiān yí, zhàn lüè shì yě hóng kuò lǎo là!",
    "Kiến tạo hành lang cộng hưởng \"nền tảng R&D công nghệ Trung Quốc + lắp ráp linh hoạt đa điểm tại ASEAN\" thay vì dịch chuyển triệt tiêu, tầm nhìn chiến lược quá sắc!",
  ],
  "dlg-h8-9": [
    "“留白不等于贫瘠，材质诚实自带光影呼吸”，您的策展阐释令在场建筑学者深感共鸣！",
    "Liú bái bù děng yú pín jí, cái zhì chéng shí zì dài guāng yǐng hū xī, nín de cè zhǎn chǎn shì lìng zài chǎng jiàn zhù xué zhě shēn gǎn gòng míng!",
    "\"Khoảng trống không phải nghèo nàn mà là để vật liệu mộc thở cùng ánh sáng\", lời dẫn giám tuyển khiến giới kiến trúc đồng cảm sâu sắc!",
  ],
  "dlg-h8-10": [
    "将一票否决权下沉质检并引入每季第三方盲测公示，用硬约束回应公众质询，展现出应有的行业担当！",
    "Jiāng yí piào fǒu jué quán xià chén zhì jiǎn bìng yǐn rù měi jì dì sān fāng máng cè gōng shì, yòng yìng yuē shù huí yìng gōng zhòng zhì xún, zhǎn xiàn chū yīng yǒu de háng yè dān dāng!",
    "Trao quyền phủ quyết tuyệt đối cho kiểm định chất lượng kèm kiểm thử mù độc lập hàng quý, trả lời dư luận bằng cam kết cứng rắn!",
  ],
  "dlg-h8-11": [
    "以通识涵养精神视野，以微专业锻造产业抓手，使博雅之风与经世致用相得益彰，这才是未来大学图景！",
    "Yǐ tōng shí hán yǎng jīng shén shì yě, yǐ wēi zhuān yè duàn zào chǎn yè zhuā shǒu, shǐ bó yǎ zhī fēng yǔ jīng shì zhì yòng xiāng dé yì zhāng, zhè cái shì wèi lái dà xué tú jǐng!",
    "Dùng giáo dục khai phóng nuôi dưỡng tầm nhìn và vi chuyên ngành rèn giũa năng lực thực tiễn, kết hợp uyên bác với ứng dụng thật xuất sắc!",
  ],

  // HSK 9 scenarios (11)
  "dlg-h9-1": [
    "以跨境电网互联与绿色贸易便利化为“早期收获”立柱架梁，既避意识形态之争又厚植共赢互信，外交智慧可见一斑！",
    "Yǐ kuà jìng diàn wǎng hù lián yǔ lǜ sè mào yì biàn lì huà wéi zǎo qī shōu huò lì zhù jià liáng, jì bì yì shí xíng tài zhī zhēng yòu hòu zhí gòng yíng hù xìn, wài jiāo zhì huì kě jiàn yì bān!",
    "Chọn liên thông lưới điện và thương mại xanh làm thành quả sớm để dựng trụ niềm tin thay vì sa vào tranh cãi ý thức hệ, trí tuệ ngoại giao thật đáng nể!",
  ],
  "dlg-h9-2": [
    "以定向绿色税收豁免引导算力向离网绿电与余热利用集聚，藉价格机制破解杰文斯悖论，诚为高明策论！",
    "Yǐ dìng xiàng lǜ sè shuì shōu huò miǎn yǐn dǎo suàn lì xiàng lí wǎng lǜ diàn yǔ yú rè lì yòng jí jù, jiè jià gé jī zhì pò jiě Jié wén sī bèi lùn, chéng wéi gāo míng cè lùn!",
    "Dùng miễn giảm thuế có chọn lọc điều hướng trung tâm dữ liệu về vùng điện sạch và tận thu nhiệt thừa, hóa giải nghịch lý Jevons bằng tín hiệu giá thật cao minh!",
  ],
  "dlg-h9-3": [
    "严立禁止固定回报兜底之铁律，辅以弹性特许年限平滑周期风险，确实切中大型PPP治理千亿隐患要津！",
    "Yán lì jìn zhǐ gù dìng huí bào dōu dǐ zhī tiě lǜ, fǔ yǐ dàn xìng tè xǔ nián xiàn píng huá zhōu qī fēng xiǎn, què shí qiè zhòng dà xíng PPP zhì lǐ qiān yì yǐn huàn yào jīn!",
    "Lập giới hạn cấm bảo lãnh lợi nhuận cứng và dùng thời hạn nhượng quyền co giãn cân bằng rủi ro chu kỳ, trúng huyệt tử của dự án hạ tầng tỷ đô!",
  ],
  "dlg-h9-4": [
    "由印泥沉浊、篆法风貌及历代著录递藏三证互印，考据法度精严如老吏断狱，真乃鉴藏大家风范！",
    "Yóu yìn ní chén zhuó, zhuàn fǎ fēng mào jí lì dài zhù lù dì cáng sān zhèng hù yìn, kǎo jù fǎ dù jīng yán rú lǎo lì duàn yù, zhēn nǎi jiàn cáng dà jiā fēng fàn!",
    "Đối chiếu sắc mực triện, bút pháp triện thư và phả hệ lưu truyền ba lớp chặt chẽ tựa thẩm án lão luyện, đúng phong thái bậc thầy giám định cổ vật!",
  ],
  "dlg-h9-5": [
    "依托中立国大科学装置平台维系异质思想交锋的源头活水，超越零和壁垒而谋人类求真之大局，敬佩！",
    "Yī tuō zhōng lì guó dà kē xué zhuāng zhì píng tái wéi xì yì zhì sī xiǎng jiāo fēng de yuán tóu huó shuǐ, chāo yuè líng hé bì lěi ér móu rén lèi qiú zhēn zhī dà jú, jìng pèi!",
    "Dựa vào nền tảng đại khoa học ở nước trung lập giữ dòng chảy va chạm tư tưởng đa nguyên, vượt lên rào cản cục bộ vì chân lý khoa học nhân loại!",
  ],
  "dlg-h9-6": [
    "舍弃伤及无辜的盲目猛加息，改用逆周期保证金与资本充足率微调温控泡沫，审慎精准，深谙危机史教训！",
    "Shě qì shāng jí wú gū de máng mù měng jiā xī, gǎi yòng nì zhōu qī bǎo zhèng jīn yǔ zī běn chōng zú lǜ wēi tiáo wēn kòng pào mò, shěn shèn jīng zhǔn, shēn ān wēi jī shǐ jiào xùn!",
    "Tránh nâng lãi suất sốc gây vạ kinh tế thực, chuyển sang siết dần tỷ lệ ký quỹ và an toàn vốn nghịch chu kỳ để hạ nhiệt bong bóng—thật thấm nhuần lịch sử tài chính!",
  ],
  "dlg-h9-7": [
    "确立“算法解释权”与“人类终局裁量权”，守住机器效率边界而捍卫人类价值尊严，法哲思辨力透纸背！",
    "Què lì suàn fǎ jiě shì quán yǔ rén lèi zhōng jú cái liàng quán, shǒu zhù jī qì xiào lǜ biān jiè ér hàn wèi rén lèi jià zhí zūn yán, fǎ zhé sī biàn lì tòu zhǐ bèi!",
    "Xác lập quyền giải thích thuật toán và quyền phán quyết tối hậu của con người để bảo vệ phẩm giá đạo đức trước hiệu suất máy móc, tư duy pháp triết sắc bén!",
  ],
  "dlg-h9-8": [
    "教学科研分轨晋升而把经典课改置于学术同等地位，直击学术锦标赛异化顽疾，高校改革正当其时！",
    "Jiào xué kē yán fēn guǐ jìn shēng ér bǎ jīng diǎn kè gǎi zhì yú xué shù tóng děng dì wèi, zhí jī xué shù jǐn biāo sài yì huà wán jí, gāo xiào gǎi gé zhèng dāng qí shí!",
    "Phân luồng thăng tiến giảng dạy - nghiên cứu và coi trọng đổi mới giáo trình ngang hàng công trình công bố, đánh trúng căn bệnh sính chỉ số đại học!",
  ],
  "dlg-h9-9": [
    "多边信托共管配合数字溯源及遥感验收分期拨付，打破空头支票困局而让气候资金直达脆弱社区末梢！",
    "Duō biān xìn tuō gòng guǎn pèi hé shù zì sù yuán jí yáo gǎn yàn shōu fēn qī bō fù, dǎ pò kōng tóu zhī piào kùn jú ér ràng qì hòu zī jīn zhí dá cuì ruò shè qū mò shāo!",
    "Quỹ ủy thác đa phương kèm truy xuất số và nghiệm thu viễn thám giải ngân theo kỳ, phá thế hứa suông để dòng vốn khí hậu đến tận cộng đồng dễ tổn thương!",
  ],
  "dlg-h9-10": [
    "不兜售廉价安慰而把道德追问归还合卷沉思之读者，斯论极契当代批评美学至境！",
    "Bù dōu shòu lián jià ān wèi ér bǎ dào dé zhuī wèn guī huán hé juàn chén sī zhī dú zhě, sī lùn jí qì dāng dài pī píng měi xué zhì jìng!",
    "Không rao bán an ủi dễ dãi mà trao lại câu hỏi đạo đức cho độc giả lặng mình suy tư sau trang sách cuối, kiến giải đạt tới đỉnh cao mỹ học phê bình!",
  ],
  "dlg-h9-11": [
    "使命凝魂而章程治事，家族守精神灯塔而职业经理人依宪治理，诚乃百年基业长青之不二法门！",
    "Shǐ mìng níng hún ér zhāng chéng zhì shì, jiā zú shǒu jīng shén dēng tǎ ér zhí yè jīng lǐ rén yī xiàn zhì lǐ, chéng nǎi bǎi nián jī yè cháng qīng zhī bú èr fǎ mén!",
    "Sứ mệnh kết tụ linh hồn, hiến chương điều hành sự vụ; gia tộc giữ ngọn hải đăng giá trị còn đội ngũ chuyên nghiệp trị lý minh bạch—chân lý trường tồn trăm năm!",
  ],

  // dlg-ext-1..20 (20)
  "dlg-ext-1": [
    "好，路上骑车小心点儿，下班回来阿姨再跟你聊！",
    "Hǎo, lù shang qí chē xiǎo xīn diǎnr, xià bān huí lái ā yí zài gēn nǐ liáo!",
    "Ừ, đi đường cẩn thận nhé, chiều đi làm về cô lại nói chuyện với cháu!",
  ],
  "dlg-ext-2": [
    "好嘞，您拿好慢走！欢迎下次再来光顾！",
    "Hǎo lei, nín ná hǎo màn zǒu! Huān yíng xià cì zài lái guāng gù!",
    "Vâng ạ, bạn cầm kỹ đi thong thả! Lần sau lại ghé ủng hộ nhé!",
  ],
  "dlg-ext-3": [
    "没问题！周六晚上六点半校门口不见不散，记得带学生证可以打折！",
    "Méi wèn tí! Zhōu liù wǎn shang liù diǎn bàn xiào mén kǒu bú jiàn bú sàn, jì de dài xué sheng zhèng kě yǐ dǎ zhé!",
    "Ok! 6 rưỡi tối thứ Bảy ở cổng trường không gặp không về, nhớ mang thẻ sinh viên được giảm giá nhé!",
  ],
  "dlg-ext-4": [
    "好嘞，您往这边洗头床坐，水温和力度不合适随时跟我说！",
    "Hǎo lei, nín wǎng zhè biān xǐ tóu chuáng zuò, shuǐ wēn hé lì dù bù hé shì suí shí gēn wǒ shuō!",
    "Vâng ạ, mời anh qua ghế gội bên này, nước nóng lạnh hay lực tay chưa vừa cứ bảo em ngay nhé!",
  ],
  "dlg-ext-5": [
    "过期每天只收五毛钱滞纳金，不过最好按时在手机上先续借或者及时归还哦！",
    "Guò qī měi tiān zhǐ shōu wǔ máo qián zhì nà jīn, bú guò zuì hǎo àn shí zài shǒu jī shàng xiān xù jiè huò zhě jí shí guī huán o!",
    "Quá hạn mỗi ngày chỉ thu 5 hào tiền phạt thôi, nhưng tốt nhất bạn gia hạn trên điện thoại hoặc trả đúng hạn nhé!",
  ],
  "dlg-ext-6": [
    "祝你二十岁生日快乐！大家一起吹蜡烛，希望你今年顺顺利利！",
    "Zhù nǐ èr shí suì shēng rì kuài lè! Dà jiā yì qǐ chuī là zhú, xī wàng nǐ jīn nián shùn shun lì lì!",
    "Chúc mừng sinh nhật tuổi hai mươi! Cùng thổi nến nào, chúc cậu năm nay mọi điều suôn sẻ!",
  ],
  "dlg-ext-7": [
    "可以的！提前一天在会员小程序请假，本季度内任意周末班都可以免费补课一次！",
    "Kě yǐ de! Tí qián yì tiān zài huì yuán xiǎo chéng xù qǐng jià, běn jì dù nèi rèn yì zhōu mò bān dōu kě yǐ miǎn fèi bǔ kè yí cì!",
    "Được ạ! Báo nghỉ trước một ngày trên mini-app hội viên là được học bù miễn phí ở bất kỳ lớp cuối tuần nào trong quý!",
  ],
  "dlg-ext-8": [
    "太客气啦，我就喜欢喝少冰七分糖的乌龙奶茶！那下午三点茶水间见！",
    "Tài kè qi la, wǒ jiù xǐ huan hē shǎo bīng qī fēn táng de wū lóng nǎi chá! Nà xià wǔ sān diǎn chá shuǐ jiān jiàn!",
    "Khách sáo quá, mình thích trà sữa ô long ít đá 70% đường nhé! Hẹn 3 giờ chiều ở phòng trà!",
  ],
  "dlg-ext-9": [
    "说定了，先把体检和疫苗做好再把窝搭起来，咱们一起把它养得白白胖胖的！",
    "Shuō dìng le, xiān bǎ tǐ jiǎn hé yì miáo zuò hǎo zài bǎ wō dā qǐ lái, zán men yì qǐ bǎ tā yǎng de bái bai pàng pàng de!",
    "Chốt nhé, khám tổng quát tiêm phòng xong rồi dựng ổ cho bé, tụi mình cùng nuôi bé béo mập khỏe mạnh!",
  ],
  "dlg-ext-10": [
    "截图已收到核实！财务通道刚刚受理您的全额退款，预计三个工作日内原路退回您微信零钱！",
    "Jié tú yǐ shōu dào hé shí! Cái wù tōng dào gāng gang shòu lǐ nín de quán é tuì kuǎn, yù jì sān gè gōng zuò rì nèi yuán lù tuì huí nín Wēi xìn líng qián!",
    "Đã nhận ảnh chụp đối chiếu! Bộ phận tài chính vừa duyệt hoàn 100% rồi, dự kiến trong ba ngày làm việc tiền về ví WeChat của anh ạ!",
  ],
  "dlg-ext-11": [
    "“AI初稿+专属双语术语表+人工终审把关”确实最稳妥，下周咱们组就按这套译法规范执行！",
    "AI chū gǎo jiā zhuān shǔ shuāng yǔ shù yǔ biǎo jiā rén gōng zhōng shěn bǎ guān què shí zuì wěn tuǒ, xià zhōu zán men zǔ jiù àn zhè tào yì fǎ guī fàn zhí xíng!",
    "\"AI nháp đầu + bảng thuật ngữ song ngữ riêng + người duyệt cuối\" đúng là chắc ăn nhất, tuần sau nhóm mình chuẩn hóa theo quy trình này luôn!",
  ],
  "dlg-ext-12": [
    "能从痛苦延期中提炼出每日站会与提前联调机制并连续六次保质交付，这种复盘迭代能力难能可贵！",
    "Néng cóng tòng kǔ yán qī zhōng tí liàn chū měi rì zhàn huì yǔ tí qián lián tiáo jī zhì bìng lián xù liù cì bǎo zhì jiāo fù, zhè zhǒng fù pán dié dài néng lì nán néng kě guì!",
    "Biết đúc rút cơ chế họp đứng hàng ngày và kiểm thử sớm từ cú vấp trễ hạn để giao đúng hạn sáu dự án liền, năng lực tự hoàn thiện này quá đáng quý!",
  ],
  "dlg-ext-13": [
    "潮汐共享单车停放区结合AI动态调控信号灯配时，软硬兼施标本兼治，这方案市政调研会必采纳！",
    "Cháo xī gòng xiǎng dān chē tíng fàng qū jié hé AI dòng tài tiáo kòng xìn hào dēng pèi shí, ruǎn yìng jiān shī biāo běn jiān zhì, zhè fāng àn shì zhèng diào yán huì bì cǎi nà!",
    "Kết hợp bãi xe đạp theo thủy triều giờ cao điểm và điều phối đèn tín hiệu động bằng AI, xử lý cả ngọn lẫn gốc rất thuyết phục!",
  ],
  "dlg-ext-14": [
    "把真实追评权重拉高并对刷单降权严惩，既保护良心商家又净化学术评论生态，风控技术组立刻排期开发！",
    "Bǎ zhēn shí zhuī píng quán zhòng lā gāo bìng duì shuā dān jiàng quán yán chéng, jì bǎo hù liáng xīn shāng jiā yòu jìng huà píng lùn shēng tài, fēng kòng jì shù zǔ lì kè pái qī kāi fā!",
    "Đẩy trọng số đánh giá bổ sung chân thực lên cao và phạt tụt hạng shop cày đơn ảo, vừa bảo vệ người bán tử tế vừa làm sạch hệ sinh thái!",
  ],
  "dlg-ext-15": [
    "先依托园区“绿电制氢就近工业直供消纳”跑通经济性闭环，再图管网扩张，确实比空中楼阁式跨区运氢务实得多！",
    "Xiān yī tuō yuán qū lǜ diàn zhì qīng jiù jìn gōng yè zhí gōng xiāo nà pǎo tōng jīng jì xìng bì huán, zài tú guǎn wǎng kuò zhāng, què shí bǐ kōng zhōng lóu gé shì kuà qū yùn qīng wù shí de duō!",
    "Chạy mô hình \"điện xanh sản xuất hydro dùng tại chỗ trong khu công nghiệp\" thông hiệu quả kinh tế trước rồi mới mở rộng đường ống, thực tế hơn hẳn!",
  ],
  "dlg-ext-16": [
    "先断网隔离保留内存取证，再经洁净室快照验证恢复业务，整套应急剧本专业密不透风，按演练时间表严密推进！",
    "Xiān duàn wǎng gé lí bǎo liú nèi cún qǔ zhèng, zài jīng jié jìng shì kuài zhào yàn zhèng huī fù yè wù, zhěng tào yìng jí jù běn zhuān yè mì bú tòu fēng, àn yǎn liàn shí jiān biǎo yán mì tuī jìn!",
    "Ngắt mạng cô lập giữ bộ nhớ điều tra chứng cứ trước rồi mới khôi phục từ bản sao lưu phòng sạch, kịch bản ứng phó kín kẽ quá!",
  ],
  "dlg-ext-17": [
    "从撮合抽佣跃迁为供给侧数字化SaaS赋能基础设施，正是双边平台突破增长天花板构筑终极护城河的法宝！",
    "Cóng cuō hé chōu yōng yuè qiān wéi gōng jǐ cè shù zì huà SaaS fù néng jī chǔ shè shī, zhèng shì shuāng biān píng tái tū pò zēng zhǎng tiān huā bǎn gòu zhù zhōng jí hù chéng hé de fǎ bǎo!",
    "Chuyển từ thu hoa hồng môi giới sang cung cấp hạ tầng SaaS số hóa cho phía cung chính là chìa khóa giúp nền tảng hai mặt xây hào lũy bền vững!",
  ],
  "dlg-ext-18": [
    "把受损渔民转为护海专员并让生态旅游收益直接反哺村社，以保护生计实现长效护海，堪称生态治理典范！",
    "Bǎ shòu sǔn yú mín zhuǎn wéi hù hǎi zhuān yuán bìng ràng shēng tài lǚ yóu shōu yì zhí jiē fǎn bǔ cūn shè, yǐ bǎo hù shēng jì shí xiàn cháng xiào hù hǎi, kān chēng shēng tài zhì lǐ diǎn fàn!",
    "Chuyển đổi ngư dân thành kiểm lâm biển và đưa doanh thu du lịch sinh thái quay về nuôi sống làng chài, mẫu mực cho bảo tồn gắn liền dân sinh!",
  ],
  "dlg-ext-19": [
    "以意象保留存东方陌生化余韵，借语境烘托渡化审美隔阂，堪称古典诗学译介“信达雅”之化境阐释！",
    "Yǐ yì xiàng bǎo liú cún Dōng fāng mò shēng huà yú yùn, jiè yǔ jìng hōng tuō dù huà shěn měi gé hé, kān chēng gǔ diǎn shī xué yì jiè xìn dá yǎ zhī huà jìng chǎn shì!",
    "Giữ nguyên ý tượng để lưu dư vị lạ hóa phương Đông và mượn ngữ cảnh dẫn đường vượt rào cản thẩm mỹ, thật đạt tới cảnh giới Tín-Đạt-Nhã!",
  ],
  "dlg-ext-20": [
    "既筑牢独立公共事实核查基石，又以教育培植公民辨伪与容异之理性素养，方为消弭当代对话裂痕的治本之道！",
    "Jì zhù láo dú lì gōng gòng shì shí hé chá jī shí, yòu yǐ jiào yù péi zhí gōng mín biàn wěi yǔ róng yì zhī lǐ xìng sù yǎng, fāng wéi xiāo mǐ dāng dài duì huà liè hén de zhì běn zhī dào!",
    "Vừa xây nền tảng kiểm chứng sự thật độc lập vừa bồi dưỡng năng lực tư duy phản biện và bao dung dị biệt qua giáo dục, mới là gốc rễ hàn gắn đối thoại xã hội!",
  ],
};
