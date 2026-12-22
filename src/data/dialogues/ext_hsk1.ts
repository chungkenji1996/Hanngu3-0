import { parseContinuationBlock } from "./parser";

const RAW_EXT_HSK1 = `
@dlg-h1-greeting
A|Tiểu Minh (小明)|对了，你明天上午几点上课？我们班八点半开始。|Duì le, nǐ míng tiān shàng wǔ jǐ diǎn shàng kè? Wǒ men bān bā diǎn bàn kāi shǐ.|À, sáng mai mấy giờ bạn vào học? Lớp mình bắt đầu lúc 8 rưỡi.
B|Bạn (Học viên)|我也是八点半上课。你每天怎么来学校？|Wǒ yě shì bā diǎn bàn shàng kè. Nǐ měi tiān zěn me lái xué xiào?|Mình cũng học lúc 8 rưỡi. Hàng ngày bạn đến trường bằng gì?|Nói giờ vào học và hỏi bạn phương tiện đi học hàng ngày.
A|Tiểu Minh (小明)|我坐公共汽车来学校，大概二十分钟。你呢？|Wǒ zuò gōng gòng qì chē lái xué xiào, dà gài èr shí fēn zhōng. Nǐ ne?|Mình đi xe buýt tới trường, khoảng 20 phút. Còn bạn?
B|Bạn (Học viên)|我家离学校很近，所以我每天走路上学，十分钟就到了。|Wǒ jiā lí xué xiào hěn jìn, suǒ yǐ wǒ měi tiān zǒu lù shàng xué, shí fēn zhōng jiù dào le.|Nhà mình rất gần trường nên ngày nào mình cũng đi bộ, 10 phút là tới.|Nói nhà gần trường và hàng ngày đi bộ đi học.

@dlg-h1-restaurant
A|Phục vụ (服务员)|好的，我帮您记下来了，不辣的牛肉面和炒青菜。还要米饭吗？|Hǎo de, wǒ bāng nín jì xià lái le, bú là de niú ròu miàn hé chǎo qīng cài. Hái yào mǐ fàn ma?|Vâng ạ, em ghi lại rồi, mì bò không cay và rau xào. Có gọi thêm cơm trắng không ạ?
B|Bạn (Học viên)|再要两碗米饭吧。请问这里可以刷手机付款吗？|Zài yào liǎng wǎn mǐ fàn ba. Qǐng wèn zhè lǐ kě yǐ shuā shǒu jī fù kuǎn ma?|Cho thêm hai bát cơm trắng nhé. Xin hỏi ở đây quét điện thoại thanh toán được không?|Gọi thêm cơm trắng và hỏi cách thanh toán bằng điện thoại.
A|Phục vụ (服务员)|可以的，微信和支付宝都行。菜很快就好，请慢用！|Kě yǐ de, Wēi xìn hé Zhī fù bǎo dōu xíng. Cài hěn kuài jiù hǎo, qǐng màn yòng!|Được ạ, WeChat và Alipay đều được. Món lên ngay đây ạ, mời quý khách dùng bữa!
B|Bạn (Học viên)|好的，谢谢你！你们的菜看起来很好吃。|Hǎo de, xiè xie nǐ! Nǐ men de cài kàn qǐ lái hěn hǎo chī.|Vâng, cảm ơn bạn! Món ăn bên bạn trông rất ngon.|Cảm ơn nhân viên phục vụ và khen đồ ăn trông ngon.

@dlg-h1-3
B|Bạn (Học viên)|你家有几口人？你姐姐也在北京学习吗？|Nǐ jiā yǒu jǐ kǒu rén? Nǐ jiě jie yě zài Běi jīng xué xí ma?|Nhà bạn có mấy người? Chị gái bạn cũng học ở Bắc Kinh à?|Hỏi lại số người trong gia đình Lý Lan và hỏi về anh chị em.
A|Lý Lan (李兰)|我家有三口人，爸爸、妈妈和我。我没有哥哥和姐姐。|Wǒ jiā yǒu sān kǒu rén, bà ba, mā ma hé wǒ. Wǒ méi yǒu gē ge hé jiě jie.|Nhà mình có ba người: bố, mẹ và mình. Mình không có anh chị.
B|Bạn (Học viên)|你爸爸妈妈现在在哪里工作？他们身体好吗？|Nǐ bà ba mā ma xiàn zài zài nǎ lǐ gōng zuò? Tā men shēn tǐ hǎo ma?|Bố mẹ bạn hiện đang làm việc ở đâu? Sức khỏe hai bác thế nào?|Hỏi nơi làm việc và sức khỏe của bố mẹ bạn.
A|Lý Lan (李兰)|他们在上海工作，身体都很好，谢谢关心！|Tā men zài Shàng hǎi gōng zuò, shēn tǐ dōu hěn hǎo, xiè xie guān xīn!|Bố mẹ mình làm việc ở Thượng Hải, sức khỏe đều rất tốt, cảm ơn bạn hỏi thăm!
B|Bạn (Học viên)|太好了！有时间我想认识一下你的家人。|Tài hǎo le! Yǒu shí jiān wǒ xiǎng rèn shi yí xià nǐ de jiā rén.|Tuyệt quá! Có dịp mình muốn làm quen với gia đình bạn.|Bày tỏ niềm vui và mong có dịp gặp gia đình bạn.

@dlg-h1-4
B|Bạn (Học viên)|你下午几点下课？我两点半有空。|Nǐ xià wǔ jǐ diǎn xià kè? Wǒ liǎng diǎn bàn yǒu kòng.|Chiều nay mấy giờ bạn tan học? 2 rưỡi mình rảnh rồi.|Hỏi giờ tan học của bạn và báo giờ bạn rảnh.
A|Tiểu Vương (小王)|我两点四十下课，走到咖啡店只要五分钟。|Wǒ liǎng diǎn sì shí xià kè, zǒu dào kā fēi diàn zhǐ yào wǔ fēn zhōng.|Mình 2 giờ 40 tan học, đi bộ tới quán cà phê chỉ mất 5 phút.
B|Bạn (Học viên)|那我先去点两杯冰美式还是热拿铁？你喜欢喝什么？|Nà wǒ xiān qù diǎn liǎng bēi bīng Měi shì hái shi rè ná tiě? Nǐ xǐ huan hē shén me?|Vậy mình tới trước gọi đồ nhé? Bạn thích uống cà phê gì?|Hỏi sở thích đồ uống của bạn để gọi trước.
A|Tiểu Vương (小王)|我要一杯热茶或者热咖啡都可以，谢谢你！|Wǒ yào yì bēi rè chá huò zhě rè kā fēi dōu kě yǐ, xiè xie nǐ!|Mình uống trà nóng hay cà phê nóng đều được, cảm ơn bạn!
B|Bạn (Học viên)|不客气，那我在里面靠窗的桌子等你。|Bú kè qi, nà wǒ zài lǐ miàn kào chuāng de zhuō zi děng nǐ.|Không có gì, vậy mình ngồi bàn cạnh cửa sổ đợi bạn nhé.|Hẹn vị trí ngồi đợi trong quán.

@dlg-h1-5
B|Bạn (Học viên)|请问今天西瓜怎么卖？大不大？|Qǐng wèn jīn tiān xī guā zěn me mài? Dà bu dà?|Xin hỏi hôm nay dưa hấu bán thế nào ạ? Quả có to không?|Hỏi giá dưa hấu và độ lớn của quả.
A|Người bán (老板)|三块钱一斤，都很甜，您要一个小的还是大的？|Sān kuài qián yì jīn, dōu hěn tián, nín yào yí gè xiǎo de hái shi dà de?|Ba tệ một cân, quả nào cũng ngọt, bạn lấy quả nhỏ hay quả to?
B|Bạn (Học viên)|我要一个小一点儿的西瓜，大概五斤就行。|Wǒ yào yí gè xiǎo yì diǎnr de xī guā, dà gài wǔ jīn jiù xíng.|Tôi lấy một quả nhỏ hơn chút, khoảng năm cân là được.|Chọn quả nhỏ và nêu cân nặng mong muốn.
A|Người bán (老板)|这个正好五斤，十五块钱！帮您装在另一个袋子里吗？|Zhè gè zhèng hǎo wǔ jīn, shí wǔ kuài qián! Bāng nín zhuāng zài lìng yí gè dài zi lǐ ma?|Quả này đúng năm cân, 15 tệ! Em bỏ sang túi riêng cho bạn nhé?
B|Bạn (Học viên)|好的，麻烦帮我切开一半好吗？谢谢老板！|Hǎo de, má fan bāng wǒ qiē kāi yí bàn hǎo ma? Xiè xie lǎo bǎn!|Vâng, phiền anh bổ giúp làm đôi được không ạ? Cảm ơn ông chủ!|Đồng ý và nhờ người bán bổ dưa giúp.

@dlg-h1-6
B|Bạn (Học viên)|明天上午公园里人多吗？我们可以做什么？|Míng tiān shàng wǔ gōng yuán lǐ rén duō ma? Wǒ men kě yǐ zuò shén me?|Sáng mai ở công viên có đông người không? Chúng ta có thể làm gì?|Hỏi xem công viên có đông không và bàn hoạt động.
A|Tiểu Minh (小明)|早上人不多，空气很好。我们可以散步、拍照和聊天。|Zǎo shang rén bù duō, kōng qì hěn hǎo. Wǒ men kě yǐ sàn bù, pāi zhào hé liáo tiān.|Buổi sáng không đông lắm, không khí trong lành. Chúng ta có thể đi dạo, chụp ảnh và trò chuyện.
B|Bạn (Học viên)|听说公园旁边有卖早饭的，我们先吃早饭好吗？|Tīng shuō gōng yuán páng biān yǒu mài zǎo fàn de, wǒ men xiān chī zǎo fàn hǎo ma?|Nghe nói cạnh công viên có bán đồ ăn sáng, tụi mình ăn sáng trước nhé?|Rủ bạn đi ăn sáng trước khi vào công viên.
A|Tiểu Minh (小明)|好主意！那里的豆浆和油条很有名，我也想吃！|Hǎo zhǔ yì! Nà lǐ de dòu jiāng hé yóu tiáo hěn yǒu míng, wǒ yě xiǎng chī!|Ý hay! Sữa đậu nành và quẩy ở đó nổi tiếng lắm, mình cũng muốn ăn!
B|Bạn (Học viên)|太好了！明天见，我不会迟到的。|Tài hǎo le! Míng tiān jiàn, wǒ bú huì chí dào de.|Tuyệt quá! Mai gặp nhé, mình sẽ không đến muộn đâu.|Chào hẹn gặp ngày mai và hứa không trễ giờ.

@dlg-h1-7
B|Người qua đường (路人)|对了，现在快五点了，路上车很多，你几点的火车？|Duì le, xiàn zài kuài wǔ diǎn le, lù shàng chē hěn duō, nǐ jǐ diǎn de huǒ chē?|À, giờ sắp 5 giờ rồi, đường đông xe lắm, mấy giờ tàu bạn chạy?
A|Bạn (Học viên)|我的火车晚上六点开，所以我现在要走快一点儿。|Wǒ de huǒ chē wǎn shang liù diǎn kāi, suǒ yǐ wǒ xiàn zài yào zǒu kuài yì diǎnr.|Tàu của tôi 6 giờ tối chạy nên giờ tôi phải đi nhanh chút ạ.|Báo giờ tàu chạy và nói cần đi nhanh hơn.
B|Người qua đường (路人)|那时间够用！进站口在一楼左边，需要看护照取票。|Nà shí jiān gòu yòng! Jìn zhàn kǒu zài yī lóu zuǒ biān, xū yào kàn hù zhào qǔ piào.|Thế thì đủ giờ đấy! Cổng vào ga ở bên trái tầng 1, cần xuất trình hộ chiếu lấy vé.
A|Bạn (Học viên)|太谢谢您了！请问里面有卖水和面包的小店吗？|Tài xiè xie nín le! Qǐng wèn lǐ miàn yǒu mài shuǐ hé miàn bāo de xiǎo diàn ma?|Cảm ơn bác nhiều! Xin hỏi bên trong ga có tiệm bán nước và bánh mì không ạ?|Cảm ơn và hỏi xem trong ga có chỗ mua nước và đồ ăn nhẹ không.
B|Người qua đường (路人)|有的，过了安检就有很多商店，祝你旅行快乐！|Yǒu de, guò le ān jiǎn jiù yǒu hěn duō shāng diàn, zhù nǐ lǚ xíng kuài lè!|Có đấy, qua cửa kiểm tra an ninh là có rất nhiều cửa hàng, chúc bạn đi vui vẻ!

@dlg-h1-8
B|Bạn (Học viên)|你在北京工作几年了？平时忙不忙？|Nǐ zài Běi jīng gōng zuò jǐ nián le? Píng shí máng bu máng?|Bạn làm việc ở Bắc Kinh mấy năm rồi? Bình thường có bận không?|Hỏi bạn thời gian làm việc ở Bắc Kinh và công việc có bận không.
A|Trương Vĩ (张伟)|我工作三年了，星期一到星期五有点儿忙，周末一般休息。|Wǒ gōng zuò sān nián le, xīng qī yī dào xīng qī wǔ yǒu diǎnr máng, zhōu mò yì bān xiū xi.|Mình làm ba năm rồi, thứ Hai tới thứ Sáu hơi bận, cuối tuần thường nghỉ.
B|Bạn (Học viên)|太好了，那周六下午我们去学校旁边的茶馆坐坐吧。|Tài hǎo le, nà zhōu liù xià wǔ wǒ men qù xué xiào páng biān de chá guǎn zuò zuo ba.|Tuyệt quá, vậy chiều thứ Bảy tụi mình qua quán trà cạnh trường ngồi nhé.|Đề xuất lịch hẹn uống trà vào chiều thứ Bảy.
A|Trương Vĩ (张伟)|没问题，周六下午两点见！到时候我把地址发你微信。|Méi wèn tí, zhōu liù xià wǔ liǎng diǎn jiàn! Dào shí hou wǒ bǎ dì zhǐ fā nǐ Wēi xìn.|Không vấn đề, 2 giờ chiều thứ Bảy gặp! Lúc đó mình gửi địa chỉ qua WeChat cho bạn.
B|Bạn (Học viên)|好的，我在微信上等你消息！|Hǎo de, wǒ zài Wēi xìn shàng děng nǐ xiāo xi!|Ok, mình đợi tin nhắn của bạn trên WeChat nhé!|Đồng ý và hẹn liên lạc qua WeChat.

@dlg-h1-9
B|Bạn (Học viên)|医生，请问这个药一天吃几次？每次吃几片？|Yī shēng, qǐng wèn zhè ge yào yì tiān chī jǐ cì? Měi cì chī jǐ piàn?|Thưa bác sĩ, thuốc này ngày uống mấy lần, mỗi lần mấy viên ạ?|Hỏi bác sĩ liều lượng và số lần uống thuốc mỗi ngày.
A|Bác sĩ (医生)|一天吃三次，每次两片，饭后用温水吃。|Yì tiān chī sān cì, měi cì liǎng piàn, fàn hòu yòng wēn shuǐ chī.|Ngày uống ba lần, mỗi lần hai viên, uống bằng nước ấm sau bữa ăn.
B|Bạn (Học viên)|我明天可以去上课吗？还是应该在宿舍休息？|Wǒ míng tiān kě yǐ qù shàng kè ma? Hái shi yīng gāi zài sù shè xiū xi?|Ngày mai tôi đi học được không, hay nên nghỉ ngơi ở ký túc xá?|Hỏi bác sĩ xem ngày mai có thể đi học hay nên nghỉ.
A|Bác sĩ (医生)|如果明天不头疼了就可以去，今天晚上一定早点儿睡觉。|Rú guǒ míng tiān bù tóu téng le jiù kě yǐ qù, jīn tiān wǎn shang yí dìng zǎo diǎnr shuì jiào.|Nếu mai hết đau đầu thì đi được, tối nay nhất định phải ngủ sớm nhé.
B|Bạn (Học viên)|明白了，我会好好休息的，谢谢医生！|Míng bai le, wǒ huì hǎo hǎo xiū xi de, xiè xie yī shēng!|Tôi hiểu rồi, tôi sẽ nghỉ ngơi cẩn thận, cảm ơn bác sĩ!|Xác nhận đã hiểu lời dặn và cảm ơn bác sĩ.

@dlg-h1-10
B|Bạn (Học viên)|老师，请问明天几点交作业？要写多少个字？|Lǎo shī, qǐng wèn míng tiān jǐ diǎn jiāo zuò yè? Yào xiě duō shao gè zì?|Thưa thầy, mai mấy giờ nộp bài tập và cần viết bao nhiêu chữ ạ?|Hỏi thầy thời gian nộp bài tập và số lượng chữ cần viết.
A|Thầy giáo (王老师)|明天早上上课前交给我，每个生词写十遍就可以了。|Míng tiān zǎo shang shàng kè qián jiāo gěi wǒ, měi gè shēng cí xiě shí biàn jiù kě yǐ le.|Nộp cho thầy trước giờ học sáng mai, mỗi từ mới viết mười lần là được.
B|Bạn (Học viên)|好的。对了，下星期我们有听写吗？|Hǎo de. Duì le, xià xīng qī wǒ men yǒu tīng xiě ma?|Vâng ạ. À thầy ơi, tuần sau lớp mình có bài nghe viết không ạ?|Hỏi thêm xem tuần tới có kiểm tra nghe viết không.
A|Thầy giáo (王老师)|星期五有一次小听写，大家提前复习第一课到第三课的汉字。|Xīng qī wǔ yǒu yí cì xiǎo tīng xiě, dà jiā tí qián fù xí dì yī kè dào dì sān kè de Hàn zì.|Thứ Sáu có bài nghe viết nhỏ, cả lớp ôn trước chữ Hán từ bài 1 đến bài 3 nhé.
B|Bạn (Học viên)|谢谢老师提醒，我回去马上复习！|Xiè xie lǎo shī tí xǐng, wǒ huí qù mǎ shàng fù xí!|Em cảm ơn thầy đã nhắc, về nhà em ôn ngay ạ!|Cảm ơn thầy và hứa sẽ ôn tập ngay.

@dlg-h1-11
B|Bạn (Học viên)|师傅，车里有点儿热，可以开一下空调吗？|Shī fu, chē lǐ yǒu diǎnr rè, kě yǐ kāi yí xià kōng tiáo ma?|Bác tài ơi, trong xe hơi nóng, bác bật điều hòa một chút được không ạ?|Nhờ tài xế bật điều hòa vì trong xe hơi nóng.
A|Tài xế (司机)|没问题，我马上打开。您去机场接朋友还是坐飞机？|Méi wèn tí, wǒ mǎ shàng dǎ kāi. Nín qù jī chǎng jiē péng you hái shi zuò fēi jī?|Không vấn đề, tôi mở ngay đây. Bạn ra sân bay đón bạn hay đi máy bay?
B|Bạn (Học viên)|我去接一位从河内来的好朋友，他的飞机八点到。|Wǒ qù jiē yí wèi cóng Hé nèi lái de hǎo péng you, tā de fēi jī bā diǎn dào.|Tôi đi đón một người bạn thân từ Hà Nội sang, máy bay bạn ấy 8 giờ hạ cánh.|Nói mục đích ra sân bay đón bạn từ Hà Nội.
A|Tài xế (司机)|那时间很充裕，车费一共八十五块，您扫码还是付现金？|Nà shí jiān hěn chōng yù, chē fèi yí gòng bā shí wǔ kuài, nín sǎo mǎ hái shi fù xiàn jīn?|Thế thì dư thời gian đấy, cước xe hết 85 tệ, bạn quét mã hay trả tiền mặt?
B|Bạn (Học viên)|我用手机微信扫码付给您，谢谢师傅！|Wǒ yòng shǒu jī Wēi xìn sǎo mǎ fù gěi nín, xiè xie shī fu!|Tôi quét mã WeChat trả bác nhé, cảm ơn bác tài!|Chọn thanh toán qua WeChat và cảm ơn tài xế.

@dlg-h1-12
B|Bạn (Học viên)|你想看什么电影？我听说有一部中国新电影很不错。|Nǐ xiǎng kàn shén me diàn yǐng? Wǒ tīng shuō yǒu yí bù Zhōng guó xīn diàn yǐng hěn bú cuò.|Bạn muốn xem phim gì? Mình nghe nói có phim Trung Quốc mới hay lắm.|Hỏi bạn muốn xem phim gì và gợi ý phim Trung Quốc mới.
A|Tiểu Hoa (小华)|好啊！电影院就在学校对面，我们可以看下午三点的那场。|Hǎo a! Diàn yǐng yuàn jiù zài xué xiào duì miàn, wǒ men kě yǐ kàn xià wǔ sān diǎn de nà chǎng.|Được đấy! Rạp ngay đối diện trường, mình xem suất 3 giờ chiều nhé.
B|Bạn (Học viên)|看电影的时候能买一点儿爆米花和可乐吗？|Kàn diàn yǐng de shí hou néng mǎi yì diǎnr bào mǐ huā hé kě lè ma?|Lúc xem phim mua chút bỏng ngô và nước ngọt được không?|Đề xuất mua bỏng ngô và đồ uống khi xem phim.
A|Tiểu Hoa (小华)|当然可以！我在手机上先买两张电影票吧。|Dāng rán kě yǐ! Wǒ zài shǒu jī shàng xiān mǎi liǎng zhāng diàn yǐng piào ba.|Tất nhiên rồi! Để mình đặt hai vé trên điện thoại trước nhé.
B|Bạn (Học viên)|谢谢你！票钱到时候我微信转给你。|Xiè xie nǐ! Piào qián dào shí hou wǒ Wēi xìn zhuǎn gěi nǐ.|Cảm ơn bạn! Tiền vé lát nữa mình chuyển khoản WeChat cho bạn nhé.|Cảm ơn bạn và hẹn gửi lại tiền vé qua WeChat.

@dlg-ext-1
B|Bạn (Học viên)|王阿姨，今天早上菜市场人多吗？水果新鲜吗？|Wáng ā yí, jīn tiān zǎo shang cài shì chǎng rén duō ma? Shuǐ guǒ xīn xiān ma?|Cô Vương ơi, sáng nay chợ có đông người không? Hoa quả có tươi không ạ?|Hỏi thăm hàng xóm về tình hình chợ sáng nay.
A|Hàng xóm (王阿姨)|人不多，西瓜和苹果都很甜，我刚买了一大袋！|Rén bù duō, xī guā hé píng guǒ dōu hěn tián, wǒ gāng mǎi le yí dà dài!|Không đông lắm, dưa hấu và táo đều ngọt, cô vừa mua hẳn một túi to!
B|Bạn (Học viên)|太好了，下午下班回来我也去买一点儿水果吃。|Tài hǎo le, xià wǔ xià bān huí lái wǒ yě qù mǎi yì diǎnr shuǐ guǒ chī.|Hay quá, chiều tan làm về cháu cũng ra mua chút hoa quả ăn.|Nói chiều tan làm về sẽ ghé chợ mua hoa quả.
A|Hàng xóm (王阿姨)|对了，晚上小区门口有跳舞的，你下班有空可以来看看！|Duì le, wǎn shang xiǎo qū mén kǒu yǒu tiào wǔ de, nǐ xià bān yǒu kòng kě yǐ lái kàn kan!|À, tối ở cổng khu dân cư có mọi người nhảy múa, tan làm rảnh cháu xuống xem nhé!
B|Bạn (Học viên)|好的阿姨，晚上吃完饭我一定下去看看，再见！|Hǎo de ā yí, wǎn shang chī wán fàn wǒ yí dìng xià qù kàn kan, zài jiàn!|Vâng thưa cô, tối ăn cơm xong cháu nhất định xuống xem ạ, chào cô!|Đồng ý và chào tạm biệt hàng xóm.

@dlg-ext-2
B|Bạn (Học viên)|请问，你们这里有小面包或者三明治吗？我有点儿饿了。|Qǐng wèn, nǐ men zhè lǐ yǒu xiǎo miàn bāo huò zhě sān míng zhì ma? Wǒ yǒu diǎnr è le.|Xin hỏi ở đây có bánh mì nhỏ hay sandwich không ạ? Tôi hơi đói.|Hỏi mua thêm bánh mì hoặc đồ ăn nhẹ vì hơi đói.
A|Thu ngân (店员)|有的，面包在右边第二个架子上，热豆浆也在那边。|Yǒu de, miàn bāo zài yòu biān dì èr gè jià zi shàng, rè dòu jiāng yě zài nà biān.|Có ạ, bánh mì ở kệ thứ hai bên phải, sữa đậu nành nóng cũng ở bên đó ạ.
B|Bạn (Học viên)|那我再拿一个面包，一共多少钱？|Nà wǒ zài ná yí gè miàn bāo, yí gòng duō shao qián?|Vậy tôi lấy thêm một cái bánh mì, tổng cộng bao nhiêu tiền ạ?|Lấy thêm bánh mì và hỏi tổng tiền.
A|Thu ngân (店员)|矿泉水加面包一共八块五毛，请在这里扫二维码。|Kuàng quán shuǐ jiā miàn bāo yí gòng bā kuài wǔ máo, qǐng zài zhè lǐ sǎo èr wéi mǎ.|Nước suối với bánh mì tổng 8 tệ rưỡi ạ, mời bạn quét mã QR ở đây.
B|Bạn (Học viên)|已经付好了，不用袋子了，谢谢再见！|Yǐ jīng fù hǎo le, bú yòng dài zi le, xiè xie zài jiàn!|Đã thanh toán rồi ạ, không cần túi đâu, cảm ơn tạm biệt!|Báo đã thanh toán và không lấy túi nilon.

@dlg-ext-3
B|Bạn (Học viên)|大卫，学校对面那家电影院大不大？怎么去？|Dà wèi, xué xiào duì miàn nà jiā diàn yǐng yuàn dà bu dà? Zěn me qù?|David ơi, rạp chiếu phim đối diện trường có to không? Đi thế nào?|Hỏi quy mô và đường đi tới rạp chiếu phim.
A|Bạn học (大卫)|很大很漂亮！从学校南门出去过马路就到了，非常近。|Hěn dà hěn piào liang! Cóng xué xiào nán mén chū qù guò mǎ lù jiù dào le, fēi cháng jìn.|To và đẹp lắm! Đi từ cổng nam ra qua đường là tới, rất gần.
B|Bạn (Học viên)|看电影以前，我们去旁边的面馆吃晚饭怎么样？|Kàn diàn yǐng yǐ qián, wǒ men qù páng biān de miàn guǎn chī wǎn fàn zěn me yàng?|Trước lúc xem phim chúng mình ghé quán mì bên cạnh ăn tối nhé?|Rủ bạn đi ăn tối trước giờ chiếu phim.
A|Bạn học (大卫)|太好了！那我们六点在校门口见面，先吃饭再看电影。|Tài hǎo le! Nà wǒ men liù diǎn zài xiào mén kǒu jiàn miàn, xiān chī fàn zài kàn diàn yǐng.|Tuyệt! Vậy 6 giờ gặp ở cổng trường, ăn tối xong rồi xem phim.
B|Bạn (Học viên)|好啊，我已经把学生证放进包里了，周六见！|Hǎo a, wǒ yǐ jīng bǎ xué sheng zhèng fàng jìn bāo lǐ le, zhōu liù jiàn!|Ok, mình bỏ thẻ sinh viên vào túi sẵn rồi, thứ Bảy gặp nhé!|Xác nhận đã chuẩn bị thẻ sinh viên và hẹn thứ Bảy.

@dlg-h1-16
B|Bạn (Học viên)|阿姨，包子还是热的吗？有没有豆浆？|Ā yí, bāo zi hái shì rè de ma? Yǒu méi yǒu dòu jiāng?|Cô ơi, bánh bao còn nóng không ạ? Có sữa đậu nành không cô?|Hỏi bánh bao còn nóng không và hỏi mua sữa đậu nành.
A|Cô bán hàng (阿姨)|刚出锅的，可热乎了！热豆浆两块钱一杯。|Gāng chū guō de, kě rè hu le! Rè dòu jiāng liǎng kuài qián yì bēi.|Vừa ra lò luôn, nóng hổi! Sữa đậu nành nóng hai tệ một cốc cháu nhé.
B|Bạn (Học viên)|那给我一杯热豆浆吧，请问一共多少钱？|Nà gěi wǒ yì bēi rè dòu jiāng ba, qǐng wèn yí gòng duō shao qián?|Thế cho cháu thêm một cốc sữa đậu nành nóng nhé, tất cả hết bao nhiêu ạ?|Gọi thêm sữa đậu nành nóng và hỏi tổng tiền.
A|Cô bán hàng (阿姨)|八块加两块，一共十块钱！拿好慢走别烫着。|Bā kuài jiā liǎng kuài, yí gòng shí kuài qián! Ná hǎo màn zǒu bié tàng zhe.|8 tệ cộng 2 tệ là tròn 10 tệ! Cầm cẩn thận kẻo bỏng nhé.
B|Bạn (Học viên)|给你十块钱，谢谢阿姨！我先去教室了。|Gěi nǐ shí kuài qián, xiè xie ā yí! Wǒ xiān qù jiào shì le.|Gửi cô 10 tệ, cháu cảm ơn cô! Cháu lên lớp đây ạ.|Trả tiền, cảm ơn và chào tạm biệt.

@dlg-h1-17
B|Bạn (Học viên)|你喜欢什么生日礼物？你喜欢喝茶还是看书？|Nǐ xǐ huan shén me shēng rì lǐ wù? Nǐ xǐ huan hē chá hái shi kàn shū?|Bạn thích quà sinh nhật gì? Bạn thích uống trà hay đọc sách?|Hỏi sở thích quà tặng của Lý Lan.
A|Lý Lan (李兰)|什么礼物都可以，你能来我就很开心啦！|Shén me lǐ wù dōu kě yǐ, nǐ néng lái wǒ jiù hěn kāi xīn la!|Quà gì cũng được, bạn đến dự được là mình vui lắm rồi!
B|Bạn (Học viên)|星期六几点吃饭？还有别的朋友去吗？|Xīng qī liù jǐ diǎn chī fàn? Hái yǒu bié de péng you qù ma?|Thứ Bảy mấy giờ ăn cơm? Còn bạn nào khác tới nữa không?|Hỏi giờ ăn tiệc và xem có những ai tham dự.
A|Lý Lan (李兰)|六点半吃饭，大卫和小丽也一起去，人很多很热闹。|Liù diǎn bàn chī fàn, Dà wèi hé Xiǎo Lì yě yì qǐ qù, rén hěn duō hěn rè nao.|6 rưỡi ăn cơm, David và Tiểu Lệ cũng đi nữa, đông vui lắm.
B|Bạn (Học viên)|太好了！星期六晚上我一定准时到。|Tài hǎo le! Xīng qī liù wǎn shang wǒ yí dìng zhǔn shí dào.|Tuyệt quá! Tối thứ Bảy mình nhất định đến đúng giờ.|Hẹn chắc chắn đến đúng giờ vào tối thứ Bảy.

@dlg-h1-18
B|Bạn (Học viên)|请问，一楼那个咖啡店旁边有没有卖衣服的商店？|Qǐng wèn, yī lóu nà gè kā fēi diàn páng biān yǒu méi yǒu mài yī fu de shāng diàn?|Xin hỏi cạnh quán cà phê tầng 1 có cửa hàng bán quần áo không ạ?|Hỏi thêm vị trí cửa hàng bán quần áo ở tầng 1.
A|Nhân viên bảo vệ (保安)|买衣服的店大多在二楼和三楼，电梯就在您右边。|Mǎi yī fu de diàn dà duō zài èr lóu hé sān lóu, diàn tī jiù zài nín yòu biān.|Các tiệm quần áo đa số ở tầng 2 và tầng 3, thang máy ngay bên phải bạn đấy.
B|Bạn (Học viên)|明白了。请问这家商场晚上几点关门？|Míng bai le. Qǐng wèn zhè jiā shāng chǎng wǎn shang jǐ diǎn guān mén?|Tôi hiểu rồi. Xin hỏi trung tâm thương mại này tối mấy giờ đóng cửa?|Hỏi giờ đóng cửa của trung tâm thương mại.
A|Nhân viên bảo vệ (保安)|我们每天晚上十点关门，您还可以逛很久。|Wǒ men měi tiān wǎn shang shí diǎn guān mén, nín hái kě yǐ guàng hěn jiǔ.|Bên mình 10 giờ tối mới đóng cửa, bạn vẫn còn dạo được lâu lắm.
B|Bạn (Học viên)|太谢谢您了！祝您工作愉快！|Tài xiè xie nín le! Zhù nín gōng zuò yú kuài!|Cảm ơn anh nhiều! Chúc anh làm việc vui vẻ!|Cảm ơn chú bảo vệ.

@dlg-h1-19
B|Bạn (Học viên)|你哥哥和妹妹今年多大了？他们都在上学吗？|Nǐ gē ge hé mèi mei jīn nián duō dà le? Tā men dōu zài shàng xué ma?|Anh trai và em gái bạn năm nay bao nhiêu tuổi? Hai người đều đang đi học à?|Hỏi tuổi và tình hình học tập/làm việc của anh chị em bạn.
A|Tiểu Minh (小明)|我哥哥二十五岁了，在医院工作；我妹妹才十岁，在上小学。|Wǒ gē ge èr shí wǔ suì le, zài yī yuàn gōng zuò; wǒ mèi mei cái shí suì, zài shàng xiǎo xué.|Anh mình 25 tuổi, làm ở bệnh viện; em gái mới 10 tuổi, đang học tiểu học.
B|Bạn (Học viên)|你哥哥是医生吗？你妈妈也是医生吗？|Nǐ gē ge shì yī shēng ma? Nǐ mā ma yě shì yī shēng ma?|Anh trai bạn là bác sĩ à? Mẹ bạn cũng làm bác sĩ sao?|Hỏi nghề nghiệp của anh trai và mẹ.
A|Tiểu Minh (小明)|对，我哥哥是医生，我妈妈在中学教英文。|Duì, wǒ gē ge shì yī shēng, wǒ mā ma zài zhōng xué jiāo Yīng wén.|Đúng rồi, anh mình là bác sĩ, mẹ mình dạy tiếng Anh ở trường trung học.
B|Bạn (Học viên)|你爸爸妈妈的工作都真棒，以后有机会介绍给我认识吧！|Nǐ bà ba mā ma de gōng zuò dōu zhēn bàng, yǐ hòu yǒu jī huì jiè shào gěi wǒ rèn shi ba!|Công việc của cả nhà bạn tuyệt thật, sau này có dịp giới thiệu cho mình quen nhé!|Khen gia đình bạn và mong có dịp gặp mặt.

@dlg-h1-20
B|Bạn (Học viên)|请问公园里面大不大？走路要多长时间？|Qǐng wèn gōng yuán lǐ miàn dà bu dà? Zǒu lù yào duō cháng shí jiān?|Xin hỏi bên trong công viên có rộng không? Đi bộ hết khoảng bao lâu ạ?|Hỏi độ rộng của công viên và thời gian đi dạo.
A|Nhân viên bán vé (售票员)|公园挺大的，里面还有个小湖，慢慢逛大概一两个小时。|Gōng yuán tǐng dà de, lǐ miàn hái yǒu gè xiǎo hú, màn màn guàng dà gài yī liǎng gè xiǎo shí.|Công viên khá rộng, bên trong có hồ nhỏ, đi dạo từ từ khoảng 1–2 tiếng.
B|Bạn (Học viên)|谢谢！请问里面可以坐船吗？|Xiè xie! Qǐng wèn lǐ miàn kě yǐ zuò chuán ma?|Cảm ơn! Xin hỏi bên trong có đi thuyền được không ạ?|Hỏi xem có dịch vụ đi thuyền trong hồ không.
A|Nhân viên bán vé (售票员)|湖边就可以租小船，一小时三十块钱。|Hú biān jiù kě yǐ zū xiǎo chuán, yì xiǎo shí sān shí kuài qián.|Bên bờ hồ có cho thuê thuyền nhỏ đấy, một tiếng 30 tệ.
B|Bạn (Học viên)|太棒了，我们进去看看花再坐船！|Tài bàng le, wǒ men jìn qù kàn kan huā zài zuò chuán!|Tuyệt quá, tụi mình vào ngắm hoa rồi đi thuyền nhé!|Hào hứng vào tham quan công viên.

@dlg-h1-21
B|Bạn (Học viên)|老师，请问您教我们汉语说话还是写汉字？|Lǎo shī, qǐng wèn nín jiāo wǒ men Hàn yǔ shuō huà hái shi xiě Hàn zì?|Thưa thầy, thầy dạy bọn em nói tiếng Trung hay viết chữ Hán ạ?|Hỏi thầy về nội dung môn học sắp tới.
A|Thầy giáo (刘老师)|这学期我教大家听和说，写汉字是王老师的课。|Zhè xué qī wǒ jiāo dà jiā tīng hé shuō, xiě Hàn zì shì Wáng lǎo shī de kè.|Học kỳ này thầy dạy lớp mình nghe và nói, còn viết chữ Hán là tiết của cô Vương.
B|Bạn (Học viên)|明白了！老师，我汉语说得还不太好，请多帮助我。|Míng bai le! Lǎo shī, wǒ Hàn yǔ shuō de hái bú tài hǎo, qǐng duō bāng zhù wǒ.|Em hiểu rồi! Thầy ơi, tiếng Trung em nói vẫn chưa tốt, xin thầy giúp đỡ nhiều ạ.|Khiêm tốn xin thầy hỗ trợ luyện nói.
A|Thầy giáo (刘老师)|没问题！只要天天勇敢开口说，你很快就能说得很流利。|Méi wèn tí! Zhǐ yào tiān tiān yǒng gǎn kāi kǒu shuō, nǐ hěn kuài jiù néng shuō de hěn liú lì.|Không vấn đề! Chỉ cần ngày nào cũng mạnh dạn mở miệng nói, em sẽ sớm nói lưu loát thôi.
B|Bạn (Học viên)|谢谢刘老师！我现在去教室了。|Xiè xie Liú lǎo shī! Wǒ xiàn zài qù jiào shì le.|Em cảm ơn thầy Lưu! Giờ em vào lớp học đây ạ.|Cảm ơn thầy và vào lớp.

@dlg-h1-22
B|Bạn (Học viên)|小李，你桌子上面那个新本子是谁的？很漂亮。|Xiǎo Lǐ, nǐ zhuō zi shàng miàn nà gè xīn běn zi shì shéi de? Hěn piào liang.|Tiểu Lý ơi, quyển vở mới trên bàn cậu là của ai thế? Đẹp quá.|Hỏi xem quyển vở mới trên bàn là của ai.
A|Bạn cùng phòng (小李)|那是我昨天在学校商店买的新本子，用来记汉语生词的。|Nà shì wǒ zuó tiān zài xué xiào shāng diàn mǎi de xīn běn zi, yòng lái jì Hàn yǔ shēng cí de.|Đó là vở mới mình mua ở tiệm trường hôm qua, dùng để chép từ mới tiếng Trung đấy.
B|Bạn (Học viên)|多少钱一本？下午下课我也想去买两本。|Duō shao qián yì běn? Xià wǔ xià kè wǒ yě xiǎng qù mǎi liǎng běn.|Bao nhiêu tiền một quyển thế? Chiều tan học mình cũng muốn ra mua hai quyển.|Hỏi giá quyển vở và nói muốn mua giống vậy.
A|Bạn cùng phòng (小李)|只要五块钱一本，走吧，再不走就上课迟到了！|Zhǐ yào wǔ kuài qián yì běn, zǒu ba, zài bù zǒu jiù shàng kè chí dào le!|Chỉ 5 tệ một quyển thôi, đi thôi, không đi ngay là trễ giờ học đấy!
B|Bạn (Học viên)|好，我们快走！今天老师要讲第四课。|Hǎo, wǒ men kuài zǒu! Jīn tiān lǎo shī yào jiǎng dì sì kè.|Ừ, mình đi nhanh thôi! Hôm nay thầy giảng bài 4 đấy.|Giục nhau cùng nhanh chân tới lớp.

@dlg-h1-23
B|Bạn (Học viên)|它的毛真软！你每天给小猫吃什么？|Tā de máo zhēn ruǎn! Nǐ měi tiān gěi xiǎo māo chī shén me?|Lông nó mềm quá! Hàng ngày bạn cho mèo con ăn gì thế?|Khen lông mèo mềm và hỏi món ăn của mèo.
A|Bạn (小丽)|我每天给它吃猫粮，有时候也吃一点儿鱼肉。|Wǒ měi tiān gěi tā chī māo liáng, yǒu shí hou yě chī yì diǎnr yú ròu.|Mình cho nó ăn hạt cho mèo mỗi ngày, thỉnh thoảng cho thêm chút thịt cá.
B|Bạn (Học viên)|太可爱了！我也想在家养一只小猫或者小狗。|Tài kě ài le! Wǒ yě xiǎng zài jiā yǎng yì zhī xiǎo māo huò zhě xiǎo gǒu.|Dễ thương quá! Mình cũng muốn nuôi một chú mèo hoặc chó con ở nhà.|Bày tỏ mong muốn nuôi thú cưng ở nhà.
A|Bạn (小丽)|好呀，等以后周末有空，我带你去我朋友开的宠物店看看！|Hǎo ya, děng yǐ hòu zhōu mò yǒu kòng, wǒ dài nǐ qù wǒ péng you kāi de chǒng wù diàn kàn kan!|Được đấy, cuối tuần sau rảnh mình dẫn bạn qua tiệm thú cưng của bạn mình xem!
B|Bạn (Học viên)|好，一言为定！那我周末去找你。|Hǎo, yì yán wéi dìng! Nà wǒ zhōu mò qù zhǎo nǐ.|Ok, chốt thế nhé! Cuối tuần mình sang tìm bạn.|Đồng ý hẹn cuối tuần.

@dlg-h1-24
B|Bạn (Học viên)|大卫，除了北京烤鸭以外，你还喜欢吃什么中国菜？|Dà wèi, chú le Běi jīng kǎo yā yǐ wài, nǐ hái xǐ huan chī shén me Zhōng guó cài?|David, ngoài vịt quay Bắc Kinh ra bạn còn thích món Trung Quốc nào nữa?|Hỏi thêm món ăn Trung Quốc mà bạn học thích.
A|Bạn học (大卫)|我还特别喜欢吃饺子和番茄炒蛋，又香又好吃！你呢？|Wǒ hái tè bié xǐ huan chī jiǎo zi hé fān qié chǎo dàn, yòu xiāng yòu hǎo chī! Nǐ ne?|Mình còn đặc biệt thích sủi cảo và trứng xào cà chua, vừa thơm vừa ngon! Còn bạn?
B|Bạn (Học viên)|我也喜欢吃饺子！今天中午食堂有肉馅饺子吗？|Wǒ yě xǐ huan chī jiǎo zi! Jīn tiān zhōng wǔ shí táng yǒu ròu xiàn jiǎo zi ma?|Mình cũng thích ăn sủi cảo! Trưa nay nhà ăn có sủi cảo nhân thịt không?|Nói cũng thích sủi cảo và hỏi thực đơn nhà ăn trưa nay.
A|Bạn học (大卫)|有的，二楼窗口就有卖，我去帮你多买两份拿过来！|Yǒu de, èr lóu chuāng kǒu jiù yǒu mài, wǒ qù bāng nǐ duō mǎi liǎng fèn ná guò lái!|Có đấy, quầy tầng 2 có bán, mình đi mua thêm hai suất mang sang cho!
B|Bạn (Học viên)|太感谢了，大卫！我坐在这里帮你看书包。|Tài gǎn xiè le, Dà wèi! Wǒ zuò zài zhè lǐ bāng nǐ kān shū bāo.|Cảm ơn nhiều nhé David! Mình ngồi đây trông cặp giúp bạn.|Cảm ơn bạn và nhận trông đồ giúp.

@dlg-h1-25
B|Bạn (Học viên)|请问，这路公共汽车晚上几点是最后一班车？|Qǐng wèn, zhè lù gōng gòng qì chē wǎn shang jǐ diǎn shì zuì hòu yì bān chē?|Xin hỏi tuyến xe buýt này buổi tối mấy giờ là chuyến cuối cùng ạ?|Hỏi giờ chuyến xe buýt cuối cùng buổi tối.
A|Người qua đường (路人)|晚上十点半是最后一班车，你从这边过马路去对面等车。|Wǎn shang shí diǎn bàn shì zuì hòu yì bān chē, nǐ cóng zhè biān guò mǎ lù qù duì miàn děng chē.|Chuyến cuối 10 giờ rưỡi tối, bạn qua đường sang phía đối diện đợi xe nhé.
B|Bạn (Học viên)|请问车票是多少钱？我可以用手机扫码吗？|Qǐng wèn chē piào shì duō shao qián? Wǒ kě yǐ yòng shǒu jī sǎo mǎ ma?|Xin hỏi giá vé bao nhiêu ạ? Tôi quét mã trên điện thoại được không?|Hỏi giá vé xe buýt và cách thanh toán.
A|Người qua đường (路人)|两块钱，用手机刷公交码就可以，很方便！|Liǎng kuài qián, yòng shǒu jī shuā gōng jiāo mǎ jiù kě yǐ, hěn fāng biàn!|2 tệ thôi, quét mã xe buýt trên điện thoại là được, tiện lắm!
B|Bạn (Học viên)|非常感谢您！您真是太热心了！|Fēi cháng gǎn xiè nín! Nín zhēn shi tài rè xīn le!|Vô cùng cảm ơn bác! Bác thật là nhiệt tình quá!|Cảm ơn người qua đường nhiệt tình.

@dlg-h1-26
B|Bạn (Học viên)|谢谢你小华！今天上午老师教了新的生词吗？|Xiè xie nǐ Xiǎo Huá! Jīn tiān shàng wǔ lǎo shī jiāo le xīn de shēng cí ma?|Cảm ơn Tiểu Hoa! Sáng nay thầy có dạy từ mới nào không?|Cảm ơn bạn và hỏi tình hình bài học sáng nay.
A|Bạn (小华)|教了十五个生词，都很简单，我写得很清楚。|Jiāo le shí wǔ gè shēng cí, dōu hěn jiǎn dān, wǒ xiě de hěn qīng chu.|Dạy 15 từ mới, đều dễ lắm, mình chép rất rõ ràng.
B|Bạn (Học viên)|太好了！我想明天去医院再看一次医生。|Tài hǎo le! Wǒ xiǎng míng tiān qù yī yuàn zài kàn yí cì yī shēng.|May quá! Mai mình định ra bệnh viện khám bác sĩ lại lần nữa.|Nói kế hoạch đi khám lại vào ngày mai.
A|Bạn (小华)|要不要我明天上午陪你去医院？我有时间。|Yào bu yào wǒ míng tiān shàng wǔ péi nǐ qù yī yuàn? Wǒ yǒu shí jiān.|Sáng mai cần mình đi bệnh viện cùng bạn không? Mình có thời gian đấy.
B|Bạn (Học viên)|不用麻烦了，我好多了，星期三我就回学校上课！|Bú yòng má fan le, wǒ hǎo duō le, xīng qī sān wǒ jiù huí xué xiào shàng kè!|Không cần phiền đâu, mình đỡ nhiều rồi, thứ Tư mình quay lại lớp học nhé!|Từ chối khéo vì đã đỡ và hẹn thứ Tư đi học lại.

@dlg-h1-27
B|Bạn (Học viên)|一百二十块钱很便宜！请问这件衣服有没有别的颜色？|Yì bǎi èr shí kuài qián hěn pián yi! Qǐng wèn zhè jiàn yī fu yǒu méi yǒu bié de yán sè?|120 tệ rẻ quá! Xin hỏi chiếc áo này có màu khác không ạ?|Khen giá rẻ và hỏi xem có màu khác không.
A|Nhân viên bán hàng (店员)|还有白色和蓝色的，大中小号都有，您想看哪一种？|Hái yǒu bái sè hé lán sè de, dà zhōng xiǎo hào dōu yǒu, nín xiǎng kàn nǎ yì zhǒng?|Còn màu trắng và xanh lam nữa, cỡ L, M, S đều có, bạn muốn xem mẫu nào?
B|Bạn (Học viên)|我想试一下那件蓝色的中号衣服，可以吗？|Wǒ xiǎng shì yí xià nà jiàn lán sè de zhōng hào yī fu, kě yǐ ma?|Tôi muốn thử chiếc màu xanh cỡ vừa kia được không ạ?|Xin thử chiếc áo màu xanh cỡ M.
A|Nhân viên bán hàng (店员)|当然可以，试衣间在最里面，您去试试看合不合适。|Dāng rán kě yǐ, shì yī jiān zài zuì lǐ miàn, nín qù shì shi kàn hé bu hé shì.|Tất nhiên được ạ, phòng thử đồ ở trong cùng, bạn vào mặc thử xem có vừa không.
B|Bạn (Học viên)|这件大小很合适，我就要这件蓝色的！|Zhè jiàn dà xiǎo hěn hé shì, wǒ jiù yào zhè jiàn lán sè de!|Chiếc này cỡ vừa vặn lắm, tôi lấy chiếc màu xanh này nhé!|Khen vừa vặn và chốt mua chiếc áo màu xanh.

@dlg-h1-28
B|Bạn (Học viên)|桌子旁边那个杯子是用汉语怎么说？是水杯吗？|Zhuō zi páng biān nà gè bēi zi shì yòng Hàn yǔ zěn me shuō? Shì shuǐ bēi ma?|Cái cốc cạnh bàn kia tiếng Trung nói sao? Có phải là "shui bei" không?|Hỏi tên gọi tiếng Trung của chiếc cốc cạnh bàn.
A|Tiểu Văn (小文)|对！就是水杯（shuǐ bēi）。那桌子上的书怎么读？|Duì! Jiù shì shuǐ bēi. Nà zhuō zi shàng de shū zěn me dú?|Đúng rồi! Là thủy bôi (cốc nước). Vậy cuốn sách trên bàn đọc thế nào?
B|Bạn (Học viên)|这个我知道，读作“shū”，是汉语书！|Zhè gè wǒ zhī dào, dú zuò shū, shì Hàn yǔ shū!|Cái này mình biết, đọc là "shū", là sách tiếng Trung!|Trả lời tên gọi cuốn sách tiếng Trung.
A|Tiểu Văn (小文)|完全正确！你每天都在记新的名词，真努力！|Wán quán zhèng què! Nǐ měi tiān dōu zài jì xīn de míng cí, zhēn nǔ lì!|Hoàn toàn chính xác! Ngày nào bạn cũng ghi nhớ danh từ mới, chăm chỉ thật đấy!
B|Bạn (Học viên)|谢谢你小文，以后不懂的字我再问你！|Xiè xie nǐ Xiǎo Wén, yǐ hòu bù dǒng de zì wǒ zài wèn nǐ!|Cảm ơn Tiểu Văn, sau này chữ nào không biết mình lại hỏi bạn nhé!|Cảm ơn bạn và hẹn nhờ giải đáp thêm sau này.

@dlg-h1-29
B|Bạn (Học viên)|太好了！坐地铁不堵车，还可以看书或者听音乐。|Tài hǎo le! Zuò dì tiě bù dǔ chē, hái kě yǐ kàn shū huò zhě tīng yīn yuè.|Tuyệt quá! Đi tàu điện không bị tắc đường, lại đọc được sách hoặc nghe nhạc.|Nêu ưu điểm của việc đi tàu điện ngầm.
A|Đồng nghiệp (小高)|对呀，我以前天天堵在路上，心情都不好了。坐几号线方便？|Duì ya, wǒ yǐ qián tiān tiān dǔ zài lù shàng, xīn qíng dōu bù hǎo le. Zuò jǐ hào xiàn fāng biàn?|Đúng thế, trước đây ngày nào tôi cũng kẹt xe trên đường, tâm trạng chán hẳn. Đi tuyến mấy tiện nhất?
B|Bạn (Học viên)|前面路口就是二号线，坐四站就到你家附近了。|Qián miàn lù kǒu jiù shì èr hào xiàn, zuò sì zhàn jiù dào nǐ jiā fù jìn le.|Ngay ngã tư phía trước là tuyến số 2, đi bốn bến là tới gần nhà anh rồi.|Chỉ tuyến tàu điện số 2 và số trạm cho đồng nghiệp.
A|Đồng nghiệp (小高)|太方便了！下班我们一起走到地铁站吧。|Tài fāng biàn le! Xià bān wǒ men yì qǐ zǒu dào dì tiě zhàn ba.|Tiện quá! Tan làm chúng ta cùng đi bộ ra ga tàu điện nhé.
B|Bạn (Học viên)|好啊，五点半我在公司一楼门口等你！|Hǎo a, wǔ diǎn bàn wǒ zài gōng sī yī lóu mén kǒu děng nǐ!|Được ạ, 5 rưỡi em đợi anh ở cửa tầng 1 công ty nhé!|Hẹn giờ và địa điểm gặp nhau khi tan làm.

@dlg-h1-30
B|Bạn (Học viên)|不好意思，刚才我忘了说，请少放一点儿冰和糖！|Bù hǎo yì si, gāng cái wǒ wàng le shuō, qǐng shǎo fàng yì diǎnr bīng hé táng!|Xin lỗi, lúc nãy tôi quên dặn, cho ít đá và ít đường một chút ạ!|Bổ sung yêu cầu ít đá và ít đường cho ly trà sữa.
A|Nhân viên quầy (店员)|没关系，还没开始做，我马上帮您改成少冰半糖的。|Méi guān xi, hái méi kāi shǐ zuò, wǒ mǎ shàng bāng nín gǎi chéng shǎo bīng bàn táng de.|Không sao ạ, em chưa bắt đầu pha, em đổi ngay thành ít đá 50% đường nhé.
B|Bạn (Học viên)|谢谢你！请问这里可以用微信付款吗？|Xiè xie nǐ! Qǐng wèn zhè lǐ kě yǐ yòng Wēi xìn fù kuǎn ma?|Cảm ơn bạn! Ở đây thanh toán bằng WeChat được chứ?|Hỏi xem có thanh toán bằng WeChat được không.
A|Nhân viên quầy (店员)|可以的，一共十五块钱，扫这个牌子上的码就行。|Kě yǐ de, yí gòng shí wǔ kuài qián, sǎo zhè ge pái zi shàng de mǎ jiù xíng.|Được ạ, tổng 15 tệ, quét mã trên tấm biển này là xong ạ.
B|Bạn (Học viên)|我扫好了，谢谢，再见！|Wǒ sǎo hǎo le, xiè xie, zài jiàn!|Tôi quét rồi ạ, cảm ơn, tạm biệt!|Xác nhận đã quét mã thanh toán và cảm ơn.

@dlg-h1-31
B|Bạn (Học viên)|小周，超市里卖不卖新鲜牛奶和面包？|Xiǎo Zhōu, chāo shì lǐ mài bu mài xīn xiān niú nǎi hé miàn bāo?|Tiểu Châu ơi, trong siêu thị có bán sữa tươi và bánh mì không?|Hỏi hàng xóm xem siêu thị có bán sữa và bánh mì không.
A|Hàng xóm (小周)|卖的，每天都有，晚上七点以后面包还会打折呢！|Mài de, měi tiān dōu yǒu, wǎn shang qī diǎn yǐ hòu miàn bāo hái huì dǎ zhé ne!|Có bán đấy, ngày nào cũng có, sau 7 giờ tối bánh mì còn giảm giá nữa!
B|Bạn (Học viên)|真的吗？那我们现在下去买明天早上的早饭吧。|Zhēn de ma? Nà wǒ men xiàn zài xià qù mǎi míng tiān zǎo shang de zǎo fàn ba.|Thật sao? Vậy giờ tụi mình xuống mua đồ ăn sáng cho ngày mai nhé.|Rủ hàng xóm cùng đi mua đồ ăn sáng ngay bây giờ.
A|Hàng xóm (小周)|好啊，我也正好想买几瓶苹果汁，一分钟后我就下来！|Hǎo a, wǒ yě zhèng hǎo xiǎng mǎi jǐ píng píng guǒ zhī, yì fēn zhōng hòu wǒ jiù xià lái!|Được đấy, mình cũng định mua mấy chai nước táo, một phút nữa mình xuống ngay!
B|Bạn (Học viên)|没问题，我把钥匙和手机拿上就下去。|Méi wèn tí, wǒ bǎ yào shi hé shǒu jī ná shàng jiù xià qù.|Ok, mình cầm chìa khóa với điện thoại rồi xuống ngay đây.|Chuẩn bị đồ và xuống gặp hàng xóm.

@dlg-h1-32
B|Bạn (Học viên)|学校的包子很好吃，特别是白菜猪肉包！|Xué xiào de bāo zi hěn hǎo chī, tè bié shì bái cài zhū ròu bāo!|Bánh bao của trường ngon lắm, nhất là bánh bao nhân thịt cải thảo!|Giới thiệu loại bánh bao ngon ở căng-tin cho bạn.
A|Tiểu Mỹ (小美)|我也最喜欢猪肉包了！那你中午一般在学校食堂吃吗？|Wǒ yě zuì xǐ huan zhū ròu bāo le! Nà nǐ zhōng wǔ yì bān zài xué xiào shí táng chī ma?|Mình cũng thích bánh bao thịt nhất! Thế buổi trưa bạn thường ăn ở nhà ăn trường à?
B|Bạn (Học viên)|对，我十二点吃午饭，经常点米饭、牛肉和一点儿青菜。|Duì, wǒ shí èr diǎn chī wǔ fàn, jīng cháng diǎn mǐ fàn, niú ròu hé yì diǎnr qīng cài.|Đúng rồi, 12 giờ mình ăn trưa, hay gọi cơm, thịt bò và chút rau xanh.|Kể giờ ăn trưa và món hay gọi ở căng-tin.
A|Tiểu Mỹ (小美)|晚上你几点吃晚饭？要不要我晚上一起去图书馆看书？|Wǎn shang nǐ jǐ diǎn chī wǎn fàn? Yào bu yào wǒ wǎn shang yì qǐ qù tú shū guǎn kàn shū?|Tối mấy giờ bạn ăn tối? Tối nay tụi mình cùng qua thư viện đọc sách không?
B|Bạn (Học viên)|我六点吃晚饭，七点我们在图书馆门口见面吧！|Wǒ liù diǎn chī wǎn fàn, qī diǎn wǒ men zài tú shū guǎn mén kǒu jiàn miàn ba!|6 giờ mình ăn tối, 7 giờ tụi mình gặp ở cửa thư viện nhé!|Báo giờ ăn tối và hẹn 7 giờ gặp ở thư viện.

@dlg-h1-33
B|Bạn (Học viên)|欢迎你来我们班！李老师讲课非常清楚。|Huān yíng nǐ lái wǒ men bān! Lǐ lǎo shī jiǎng kè fēi cháng qīng chu.|Hoan nghênh bạn sang lớp mình! Cô Lý giảng bài dễ hiểu lắm.|Chào đón bạn mới và khen thầy/cô Lý giảng bài hay.
A|Bạn mới (安娜)|谢谢！你们班有几个男同学，几个女同学？|Xiè xie! Nǐ men bān yǒu jǐ gè nán tóng xué, jǐ gè nǚ tóng xué?|Cảm ơn! Lớp bạn có mấy bạn nam và mấy bạn nữ vậy?
B|Bạn (Học viên)|我们班有七个男同学和八个女同学，一共十五个人。|Wǒ men bān yǒu qī gè nán tóng xué hé bā gè nǚ tóng xué, yí gòng shí wǔ gè rén.|Lớp mình có 7 bạn nam và 8 bạn nữ, tổng 15 người.|Trả lời số bạn nam và nữ trong lớp.
A|Bạn mới (安娜)|太好了，大家都很友好吗？星期一我有汉语课吗？|Tài hǎo le, dà jiā dōu hěn yǒu hǎo ma? Xīng qī yī wǒ yǒu Hàn yǔ kè ma?|Tuyệt quá, mọi người đều thân thiện chứ? Thứ Hai có tiết tiếng Trung không?
B|Bạn (Học viên)|大家都很热情，星期一上午我们都有汉语课！|Dà jiā dōu hěn rè qíng, xīng qī yī shàng wǔ wǒ men dōu yǒu Hàn yǔ kè!|Mọi người đều rất nhiệt tình, sáng thứ Hai tụi mình đều có tiết tiếng Trung đấy!|Khẳng định lớp thân thiện và báo lịch học sáng thứ Hai.

@dlg-h1-34
B|Bạn (Học viên)|张伟，你去上海旅游的时候打算玩几天？|Zhāng Wěi, nǐ qù Shàng hǎi lǚ yóu de shí hou dǎ suàn wán jǐ tiān?|Trương Vĩ, lúc đi du lịch Thượng Hải bạn định chơi mấy ngày?|Hỏi bạn định đi du lịch Thượng Hải mấy ngày.
A|Trương Vĩ (张伟)|我打算玩五天，从星期三到星期天。你想不想一起去？|Wǒ dǎ suàn wán wǔ tiān, cóng xīng qī sān dào xīng qī tiān. Nǐ xiǎng bu xiǎng yì qǐ qù?|Mình định chơi 5 ngày, từ thứ Tư tới Chủ nhật. Bạn có muốn đi cùng không?
B|Bạn (Học viên)|我也想去！上海下个月天气怎么样？热不热？|Wǒ yě xiǎng qù! Shàng hǎi xià gè yuè tiān qì zěn me yàng? Rè bu rè?|Mình cũng muốn đi! Tháng sau thời tiết Thượng Hải thế nào? Có nóng không?|Bày tỏ muốn đi cùng và hỏi thời tiết Thượng Hải tháng sau.
A|Trương Vĩ (张伟)|不热也不冷，二十度左右，非常舒服，正适合去外滩玩！|Bú rè yě bù lěng, èr shí dù zuǒ yòu, fēi cháng shū fu, zhèng shì hé qù Wài tān wán!|Không nóng không lạnh, khoảng 20 độ, dễ chịu lắm, rất hợp đi chơi Bến Thượng Hải!
B|Bạn (Học viên)|那我们明天晚上一起在网上订火车票和酒店吧！|Nà wǒ men míng tiān wǎn shang yì qǐ zài wǎng shàng dìng huǒ chē piào hé jiǔ diàn ba!|Vậy tối mai tụi mình cùng lên mạng đặt vé tàu và khách sạn nhé!|Đề xuất cùng đặt vé và khách sạn vào tối mai.

@dlg-h1-35
B|Bạn (Học viên)|小兰，你先帮我点一杯热茶好吗？我二十分钟以后就到。|Xiǎo Lán, nǐ xiān bāng wǒ diǎn yì bēi rè chá hǎo ma? Wǒ èr shí fēn zhōng yǐ hòu jiù dào.|Tiểu Lan, bạn gọi giúp mình một ly trà nóng trước nhé? 20 phút nữa mình tới.|Nhờ bạn gọi đồ uống trước và báo giờ mình tới.
A|Bạn (小兰)|好的，我已经点好了！外面雨大不大？用不用我去接你？|Hǎo de, wǒ yǐ jīng diǎn hǎo le! Wài miàn yǔ dà bu dà? Yòng bu yòng wǒ qù jiē nǐ?|Ok mình gọi rồi! Ngoài trời mưa to không? Có cần mình ra đón không?
B|Bạn (Học viên)|不用了，我有雨伞。现在车开得快一点儿了。|Bú yòng le, wǒ yǒu yǔ sǎn. Xiàn zài chē kāi de kuài yì diǎnr le.|Không cần đâu, mình có ô rồi. Giờ xe chạy nhanh hơn chút rồi.|Cảm ơn bạn, nói đã có ô và xe đang đi nhanh hơn.
A|Bạn (小兰)|太好了！那我们坐二楼靠左边的位置，你进来就能看到我。|Tài hǎo le! Nà wǒ men zuò èr lóu kào zuǒ biān de wèi zhi, nǐ jìn lái jiù néng kàn dào wǒ.|May quá! Tụi mình ngồi tầng 2 phía bên trái nhé, bạn bước vào là thấy mình ngay.
B|Bạn (Học viên)|好的，不好意思让你等这么久，一会儿见！|Hǎo de, bù hǎo yì si ràng nǐ děng zhème jiǔ, yì huìr jiàn!|Ok, ngại quá để bạn đợi lâu thế, lát nữa gặp nhé!|Xin lỗi bạn vì để đợi lâu và hẹn lát gặp.

@dlg-h1-36
B|Bạn (Học viên)|阿强，这个词典软件可以听汉语读音吗？|Ā Qiáng, zhè ge cí diǎn ruǎn jiàn kě yǐ tīng Hàn yǔ dú yīn ma?|A Cường ơi, ứng dụng từ điển này có nghe được phát âm tiếng Trung không?|Hỏi xem ứng dụng từ điển có tính năng nghe phát âm không.
A|Bạn học (阿强)|可以！而且上面还有每个汉字怎么写的动画，特别好看懂！|Kě yǐ! Ér qiě shàng miàn hái yǒu měi gè Hàn zì zěn me xiě de dòng huà, tè bié hǎo kàn dǒng!|Có chứ! Hơn nữa trên đó còn có hình động hướng dẫn cách viết từng chữ Hán, dễ hiểu cực kỳ!
B|Bạn (Học viên)|需要用钱买吗？还是免费下载？|Xū yào yòng qián mǎi ma? Hái shi miǎn fèi xià zǎi?|Có cần tốn tiền mua không, hay tải miễn phí?|Hỏi phần mềm có mất phí không.
A|Bạn học (阿强)|基本功能都是免费的，只要连上无线网就能用。|Jī běn gōng néng dōu shì miǎn fèi de, zhǐ yào lián shàng wú xiàn wǎng jiù néng yòng.|Các tính năng cơ bản đều miễn phí, chỉ cần nối wifi là dùng được thôi.
B|Bạn (Học viên)|我下载好了！谢谢你，阿强！|Wǒ xià zǎi hǎo le! Xiè xie nǐ, Ā Qiáng!|Mình tải xong rồi! Cảm ơn bạn, A Cường!|Báo đã tải xong và cảm ơn bạn.

@dlg-h1-37
B|Bạn (Học viên)|谢谢老板！请问去火车站的公交车站是在这里右边吗？|Xiè xie lǎo bǎn! Qǐng wèn qù huǒ chē zhàn de gōng jiāo chē zhàn shì zài zhè lǐ yòu biān ma?|Cảm ơn ông chủ! Cho hỏi trạm xe buýt đi ga tàu là ở bên phải chỗ này đúng không ạ?|Cảm ơn và hỏi lại vị trí trạm xe buýt.
A|Chủ tiệm (老板)|是的，出小店往右走三十米就是站牌，很近！|Shì de, chū xiǎo diàn wǎng yòu zǒu sān shí mǐ jiù shì zhàn pái, hěn jìn!|Đúng rồi, ra khỏi tiệm rẽ phải đi 30 mét là biển trạm xe, gần lắm!
B|Bạn (Học viên)|坐几路车能到火车站？人多不多？|Zuò jǐ lù chē néng dào huǒ chē zhàn? Rén duō bu duō?|Đi xe tuyến số mấy thì tới ga tàu ạ? Có đông người không?|Hỏi số tuyến xe buýt tới ga tàu.
A|Chủ tiệm (老板)|坐十路车就能到，现在是中午，车上人不多，肯定有座位！|Zuò shí lù chē jiù néng dào, xiàn zài shì zhōng wǔ, chē shàng rén bù duō, kěn dìng yǒu zuò wèi!|Đi xe số 10 là tới, giờ đang buổi trưa trên xe vắng lắm, chắc chắn có chỗ ngồi!
B|Bạn (Học viên)|太好了！我也顺便买一瓶矿泉水带着，谢谢您！|Tài hǎo le! Wǒ yě shùn biàn mǎi yì píng kuàng quán shuǐ dài zhe, xiè xie nín!|Hay quá! Cháu tiện mua luôn chai nước suối mang theo, cảm ơn bác ạ!|Mua thêm nước và cảm ơn chủ tiệm.

@dlg-h1-38
B|Bạn (Học viên)|张爷爷，早上太极拳一般练多长时间？|Zhāng yé ye, zǎo shang tài jí quán yì bān liàn duō cháng shí jiān?|Ông Trương ơi, buổi sáng thái cực quyền thường tập bao lâu ạ?|Hỏi ông hàng xóm thời lượng tập thái cực quyền buổi sáng.
A|Bác hàng xóm (张爷爷)|大概四十五分钟，练完以后全身都很舒服，一点儿也不累。|Dà gài sì shí wǔ fēn zhōng, liàn wán yǐ hòu quán shēn dōu hěn shū fu, yì diǎnr yě bú lèi.|Khoảng 45 phút cháu ạ, tập xong người nhẹ nhõm thoải mái lắm, chẳng mệt chút nào.
B|Bạn (Học viên)|我每天早上坐着看电脑，以后也想跟您学打太极拳。|Wǒ měi tiān zǎo shang zuò zhe kàn diàn nǎo, yǐ hòu yě xiǎng gēn nín xué dǎ tài jí quán.|Cháu suốt ngày ngồi nhìn máy tính, sau này cũng muốn học tập thái cực quyền cùng ông.|Bày tỏ lý do và mong muốn học tập cùng ông.
A|Bác hàng xóm (张爷爷)|好呀！年轻人多出来活动活动对眼睛和身体都好！|Hǎo ya! Nián qīng rén duō chū lái huó dòng huó dòng duì yǎn jing hé shēn tǐ dōu hǎo!|Tốt quá! Thanh niên ra ngoài vận động nhiều tốt cho cả mắt lẫn sức khỏe!
B|Bạn (Học viên)|那明天早上六点半我穿运动鞋来找您，爷爷再见！|Nà míng tiān zǎo shang liù diǎn bàn wǒ chuān yùn dòng xié lái zhǎo nín, yé ye zài jiàn!|Vậy 6 rưỡi sáng mai cháu đi giày thể thao xuống gặp ông nhé, chào ông ạ!|Hẹn sáng mai gặp lại và chào tạm biệt.

@dlg-h1-39
B|Bạn (Học viên)|请问这里能买到明信片吗？我想写几张一起寄过去。|Qǐng wèn zhè lǐ néng mǎi dào míng xìn piàn ma? Wǒ xiǎng xiě jǐ zhāng yì qǐ jì guò qù.|Xin hỏi ở đây có bán bưu thiếp không ạ? Tôi muốn viết mấy tấm gửi cùng luôn.|Hỏi mua bưu thiếp để gửi kèm bưu kiện.
A|Nhân viên bưu cục (工作人员)|可以呀，桌上有好看的北京风景明信片，三块钱一张。|Kě yǐ ya, zhuō shàng yǒu hǎo kàn de Běi jīng fēng jǐng míng xìn piàn, sān kuài qián yì zhāng.|Có chứ, trên bàn có bưu thiếp cảnh Bắc Kinh đẹp lắm, 3 tệ một tấm.
B|Bạn (Học viên)|那我买两张！请问这里有笔吗？我想写几句祝福的话。|Nà wǒ mǎi liǎng zhāng! Qǐng wèn zhè lǐ yǒu bǐ ma? Wǒ xiǎng xiě jǐ jù zhù fú de huà.|Vậy cho tôi mua hai tấm! Xin hỏi ở đây có bút không ạ? Tôi muốn viết vài câu chúc.|Mua hai bưu thiếp và hỏi mượn bút.
A|Nhân viên bưu cục (工作人员)|这支黑笔给您用，写完放进箱子里我帮您封好。|Zhè zhī hēi bǐ gěi nín yòng, xiě wán fàng jìn xiāng zi lǐ wǒ bāng nín fēng hǎo.|Cây bút đen này bạn dùng nhé, viết xong bỏ vào hộp mình dán kín giúp bạn.
B|Bạn (Học viên)|写好了！谢谢你帮我打包，一共十八块钱对吗？|Xiě hǎo le! Xiè xie nǐ bāng wǒ dǎ bāo, yí gòng shí bā kuài qián duì ma?|Viết xong rồi ạ! Cảm ơn bạn đóng gói giúp, tổng 18 tệ đúng không ạ?|Xác nhận tổng tiền cả bưu thiếp và cảm ơn nhân viên.

@dlg-h1-40
B|Bạn (Học viên)|你觉得电影里的男主角演得怎么样？|Nǐ jué de diàn yǐng lǐ de nán zhǔ jué yǎn de zěn me yàng?|Bạn thấy nam chính trong phim diễn thế nào?|Hỏi cảm nhận của bạn về diễn viên chính trong phim.
A|Bạn (小美)|他演得非常认真，也很搞笑，看得我一直笑！|Tā yǎn de fēi cháng rèn zhēn, yě hěn gǎo xiào, kàn de wǒ yì zhí xiào!|Anh ấy diễn nghiêm túc lắm mà cũng hài hước, làm mình cười suốt!
B|Bạn (Học viên)|电影里的中文对话你听懂多少？|Diàn yǐng lǐ de Zhōng wén duì huà nǐ tīng dǒng duō shao?|Lời thoại tiếng Trung trong phim bạn nghe hiểu được bao nhiêu?|Hỏi bạn nghe hiểu bao nhiêu phần trăm lời thoại tiếng Trung.
A|Bạn (小美)|我能听懂一半多吧，不明白的地方看看中文字幕就懂了。|Wǒ néng tīng dǒng yí bàn duō ba, bù míng bai de dì fang kàn kan Zhōng wén zì mù jiù dǒng le.|Mình nghe hiểu hơn một nửa, chỗ nào chưa rõ nhìn phụ đề tiếng Trung là hiểu.
B|Bạn (Học viên)|看中国电影学汉语真有意思，下次新电影上映我们再来看！|Kàn Zhōng guó diàn yǐng xué Hàn yǔ zhēn yǒu yì si, xià cì xīn diàn yǐng shàng yìng wǒ men zài lái kàn!|Xem phim Trung Quốc học tiếng Trung thú vị thật, lần sau có phim mới chiếu tụi mình lại đi xem nhé!|Rủ bạn lần sau có phim mới tiếp tục đi xem.

@dlg-h1-41
B|Bạn (Học viên)|大伟，手机上显示外卖员已经到学校东门了，大概还有五分钟！|Dà wěi, shǒu jī shàng xiǎn shì wài mài yuán yǐ jīng dào xué xiào dōng mén le, dà gài hái yǒu wǔ fēn zhōng!|Đại Vĩ ơi, trên điện thoại báo shipper tới cổng đông trường rồi, khoảng 5 phút nữa!|Báo cho bạn cùng phòng shipper sắp tới nơi.
A|Bạn cùng phòng (大伟)|这么快！用不用我下去拿外卖，还是送到宿舍楼下？|Zhème kuài! Yòng bu yòng wǒ xià qù ná wài mài, hái shi sòng dào sù shè lóu xià?|Nhanh thế! Có cần mình xuống lấy không hay giao tới dưới tòa ký túc?
B|Bạn (Học viên)|放到一楼外卖柜子里就行，一会儿他打电话我下去拿。|Fàng dào yī lóu wài mài guì zi lǐ jiù xíng, yì huìr tā dǎ diàn huà wǒ xià qù ná.|Để ở tủ giao đồ tầng 1 là được, lát anh ấy gọi thì mình xuống lấy.|Bảo bạn đợi shipper gọi điện rồi mình xuống lấy.
A|Bạn cùng phòng (大伟)|好，你买的两份菜多少钱？我转一半给你。|Hǎo, nǐ mǎi de liǎng fèn cài duō shao qián? Wǒ zhuǎn yí bàn gěi nǐ.|Ừ, hai phần ăn hết bao nhiêu tiền? Để mình chuyển nửa cho bạn.
B|Bạn (Học viên)|一共三十六块，一人十八块钱就行，等我拿上来一起吃！|Yí gòng sān shí liù kuài, yì rén shí bā kuài qián jiù xíng, děng wǒ ná shàng lái yì qǐ chī!|Tổng 36 tệ, mỗi người 18 tệ là được, đợi mình mang lên cùng ăn nhé!|Báo tiền chia đôi cho bạn cùng phòng.

@dlg-h1-42
B|Bạn (Học viên)|我的护照带来了，请问二楼牙科往左边走还是右边走？|Wǒ de hù zhào dài lái le, qǐng wèn èr lóu yá kē wǎng zuǒ biān zǒu hái shi yòu biān zǒu?|Tôi có mang hộ chiếu theo đây, xin hỏi lên tầng 2 khoa răng rẽ trái hay rẽ phải ạ?|Nói đã mang hộ chiếu và hỏi hướng đi trên tầng 2.
A|Điều dưỡng hướng dẫn (导医)|您先在一楼窗口挂号拿卡片，再坐电梯上二楼往右拐就是。|Nín xiān zài yī lóu chuāng kǒu guà hào ná kǎ piàn, zài zuò diàn tī shàng èr lóu wǎng yòu guǎi jiù shì.|Bạn đăng ký lấy thẻ khám ở quầy tầng 1 trước, rồi đi thang máy lên tầng 2 rẽ phải là tới ngay.
B|Bạn (Học viên)|明白了。请问挂号费可以用微信支付吗？|Míng bai le. Qǐng wèn guà hào fèi kě yǐ yòng Wēi xìn zhī fù ma?|Tôi hiểu rồi. Xin hỏi phí đăng ký khám trả bằng WeChat được không ạ?|Hỏi cách thanh toán phí đăng ký khám.
A|Điều dưỡng hướng dẫn (导医)|可以的，现金、微信、支付宝都可以用，前面那个三号窗口人少。|Kě yǐ de, xiàn jīn, Wēi xìn, Zhī fù bǎo dōu kě yǐ yòng, qián miàn nà gè sān hào chuāng kǒu rén shǎo.|Được ạ, tiền mặt, WeChat hay Alipay đều dùng được, quầy số 3 phía trước vắng người đấy ạ.
B|Bạn (Học viên)|谢谢护士姐姐，我现在就去三号窗口！|Xiè xie hù shi jiě jie, wǒ xiàn zài jiù qù sān hào chuāng kǒu!|Cảm ơn chị y tá, em ra quầy số 3 ngay đây ạ!|Cảm ơn điều dưỡng hướng dẫn.

@dlg-h1-43
B|Bạn (Học viên)|好的！我爷爷奶奶自己种了很多菜和果树，农村风景美极了！|Hǎo de! Wǒ yé ye nǎi nai zì jǐ zhòng le hěn duō cài hé guǒ shù, nóng cūn fēng jǐng měi jí le!|Ok! Ông bà mình tự trồng nhiều rau và cây ăn quả lắm, cảnh ở quê đẹp cực kỳ!|Kể thêm về vườn rau cây ăn quả của ông bà ở quê.
A|Bạn (Lý Lan - 李兰)|真羡慕你！那乡下的空气一定比城市里面好得多。|Zhēn xiàn mù nǐ! Nà xiāng xià de kōng qì yí dìng bǐ chéng shì lǐ miàn hǎo de duō.|Ghen tị với bạn quá! Không khí ở quê chắc chắn trong lành hơn thành phố nhiều.
B|Bạn (Học viên)|是的，而且晚上特别安静，还能看见好多星星。|Shì de, ér qiě wǎn shang tè bié ān jìng, hái néng kàn jiàn hǎo duō xīng xing.|Đúng thế, hơn nữa ban đêm rất yên tĩnh, còn ngắm được bao nhiêu sao trời.|Mô tả không gian yên tĩnh và bầu trời sao ở quê.
A|Bạn (Lý Lan - 李兰)|下次放长假你回老家的时候，我也好想跟你去体验两天！|Xià cì fàng cháng jià nǐ huí lǎo jiā de shí hou, wǒ yě hǎo xiǎng gēn nǐ qù tǐ yàn liǎng tiān!|Lần sau nghỉ dài bạn về quê, mình cũng muốn theo bạn về trải nghiệm hai ngày quá!
B|Bạn (Học viên)|非常欢迎！我爷爷奶奶看见朋友来玩一定很高兴。|Fēi cháng huān yíng! Wǒ yé ye nǎi nai kàn jiàn péng you lái wán yí dìng hěn gāo xìng.|Hoan nghênh hết mình! Ông bà mình thấy bạn về chơi chắc chắn vui lắm.|Nhiệt tình mời bạn về quê chơi dịp nghỉ tới.

@dlg-h1-44
B|Bạn (Học viên)|外面的雨越下越大了，我们去学校食堂吃点儿热面条再走吧？|Wài miàn de yǔ yuè xià yuè dà le, wǒ men qù xué xiào shí táng chī diǎnr rè miàn tiáo zài zǒu ba?|Ngoài trời mưa càng lúc càng to, tụi mình sang nhà ăn trường ăn bát mì nóng rồi hãy về nhé?|Rủ bạn đi ăn bát mì nóng trú mưa trước khi về.
A|Bạn học (小明)|好啊！下雨天吃一碗热腾腾的牛肉面最舒服了。|Hǎo a! Xià yǔ tiān chī yì wǎn rè téng téng de niú ròu miàn zuì shū fu le.|Hay đấy! Trời mưa ăn bát mì bò nóng hổi là sướng nhất rồi.
B|Bạn (Học viên)|今天我请客，谢谢你借给我伞，还送我回宿舍！|Jīn tiān wǒ qǐng kè, xiè xie nǐ jiè gěi wǒ sǎn, hái sòng wǒ huí sù shè!|Hôm nay mình mời nhé, cảm ơn bạn cho mượn ô lại còn đưa về ký túc xá!|Đề nghị mời bạn bữa mì để cảm ơn việc cho mượn ô.
A|Bạn học (小明)|太客气了，那我们就在食堂一楼点面吧！|Tài kè qi le, nà wǒ men jiù zài shí táng yī lóu diǎn miàn ba!|Khách sáo quá, vậy tụi mình gọi mì ở tầng 1 nhà ăn nhé!
B|Bạn (Học viên)|走吧，小心别滑倒了！|Zǒu ba, xiǎo xīn bié huá dǎo le!|Đi thôi, cẩn thận kẻo trượt chân nhé!|Nhắc bạn đi đứng cẩn thận vì đường trơn.

@dlg-h1-45
B|Bạn (Học viên)|好的，请问有写汉字的方格本子吗？我要买两本。|Hǎo de, qǐng wèn yǒu xiě Hàn zì de fāng gé běn zi ma? Wǒ yào mǎi liǎng běn.|Vâng ạ, xin hỏi có vở ô vuông luyện viết chữ Hán không? Tôi muốn mua hai quyển.|Hỏi mua thêm vở ô vuông luyện viết chữ Hán.
A|Nhân viên hiệu sách (店员)|有的，田字格本子四块钱一本，两本一共八块。|Yǒu de, tián zì gé běn zi sì kuài qián yì běn, liǎng běn yí gòng bā kuài.|Có ạ, vở điền tự cách 4 tệ một quyển, hai quyển 8 tệ ạ.
B|Bạn (Học viên)|太好了，连刚才的书和词典，一共六十二块钱对吧？|Tài hǎo le, lián gāng cái de shū hé cí diǎn, yí gòng liù shí èr kuài qián duì ba?|Hay quá, tính cả sách và từ điển lúc nãy thì tổng 62 tệ đúng không ạ?|Tính tổng tiền và xác nhận với nhân viên.
A|Nhân viên hiệu sách (店员)|对的，六十二块！请问需要给您开学校发票还是普通收据？|Duì de, liù shí èr kuài! Qǐng wèn xū yào gěi nín kāi xué xiào fā piào hái shi pǔ tōng shōu jù?|Đúng rồi ạ, 62 tệ! Bạn có cần xuất hóa đơn trường hay biên lai thường không?
B|Bạn (Học viên)|不用开票了，我扫微信付完钱啦，谢谢你！|Bú yòng kāi piào le, wǒ sǎo Wēi xìn fù wán qián la, xiè xie nǐ!|Không cần hóa đơn đâu ạ, tôi quét WeChat trả xong rồi, cảm ơn bạn!|Báo đã thanh toán và cảm ơn nhân viên hiệu sách.

@dlg-h1-46
B|Bạn (Học viên)|那你坐地铁上班大概需要多少分钟？|Nà nǐ zuò dì tiě shàng bān dà gài xū yào duō shao fēn zhōng?|Vậy bạn đi tàu điện ngầm đi làm mất khoảng bao nhiêu phút?|Hỏi đồng nghiệp thời gian đi làm bằng tàu điện.
A|Đồng nghiệp (王华)|坐地铁只需要二十五分钟，下车走三分钟就到公司门口，很准时！|Zuò dì tiě zhǐ xū yào èr shí wǔ fēn zhōng, xià chē zǒu sān fēn zhōng jiù dào gōng sī mén kǒu, hěn zhǔn shí!|Đi tàu điện chỉ mất 25 phút, xuống tàu đi bộ 3 phút tới cửa công ty, đúng giờ lắm!
B|Bạn (Học viên)|我也是坐地铁来的。早高峰的时候车里人多吗？|Wǒ yě shì zuò dì tiě lái de. Zǎo gāo fēng de shí hou chē lǐ rén duō ma?|Mình cũng đi tàu điện tới. Giờ cao điểm buổi sáng trên tàu có đông không?|Nói cũng đi tàu điện và hỏi tàu có đông vào buổi sáng không.
A|Đồng nghiệp (王华)|八点左右人比较多，七点半以前还好，常常能有空座位。|Bā diǎn zuǒ yòu rén bǐ jiào duō, qī diǎn bàn yǐ qián hái hǎo, cháng cháng néng yǒu kōng zuò wèi.|Tầm 8 giờ khá đông, trước 7 rưỡi thì đỡ hơn, hay có chỗ trống lắm.
B|Bạn (Học viên)|那我们明天早上一起在七点二十的地铁站碰面怎么样？|Nà wǒ men míng tiān zǎo shang yì qǐ zài qī diǎn èr shí de dì tiě zhàn pèng miàn zěn me yàng?|Vậy sáng mai 7 giờ 20 tụi mình gặp nhau ở ga tàu điện nhé?|Rủ đồng nghiệp mai cùng đi làm chung chuyến tàu sớm.

@dlg-h1-47
B|Bạn (Học viên)|对了张敏，你明天早上把雨伞忘在教室不要紧吗？我什么时候还给你？|Duì le Zhāng Mǐn, nǐ míng tiān zǎo shang bǎ yǔ sǎn wàng zài jiào shì bú yào jǐn ma? Wǒ shén me shí hou huán gěi nǐ?|À Trương Mẫn, sáng mai mình mang trả ô cho bạn ở lớp lúc mấy giờ thì tiện?|Hỏi thời gian trả lại ô cho bạn.
A|Bạn học (张敏)|不急的，明天上午八点十五分在教学楼门口还给我就行。|Bù jí de, míng tiān shàng wǔ bā diǎn shí wǔ fēn zài jiào xué lóu mén kǒu huán gěi wǒ jiù xíng.|Không vội đâu, sáng mai 8 giờ 15 trước cửa tòa giảng đường trả mình là được.
B|Bạn (Học viên)|幸亏有你的伞，不然我今天肯定淋成落汤鸡了！|Xìng kuī yǒu nǐ de sǎn, bù rán wǒ jīn tiān kěn dìng lín chéng luò tāng jī le!|May mà có ô của bạn, không thì hôm nay mình ướt như chuột lột rồi!|Cảm ơn bạn vì nếu không có ô sẽ bị ướt sũng.
A|Bạn học (张敏)|呵呵，明天天气预报说还是晴天呢！快进宿舍换件干爽衣服吧。|Hē hē, míng tiān tiān qì yù bào shuō hái shì qíng tiān ne! Kuài jìn sù shè huàn jiàn gān shuǎng yī fu ba.|Hehe, dự báo thời tiết mai trời nắng đẹp đấy! Mau vào ký túc thay đồ khô đi.
B|Bạn (Học viên)|好的，明天上午教室见，拜拜！|Hǎo de, míng tiān shàng wǔ jiào shì jiàn, bài bài!|Ok, sáng mai gặp ở lớp nhé, bye bye!|Chào tạm biệt bạn.

@dlg-h1-48
B|Bạn (Học viên)|麻烦再问一下，你们餐厅旁边有没有地方可以停汽车？|Má fan zài wèn yí xià, nǐ men cān tīng páng biān yǒu méi yǒu dì fang kě yǐ tíng qì chē?|Phiền hỏi thêm chút, cạnh nhà hàng mình có chỗ đỗ ô tô không ạ?|Hỏi nhà hàng xem có bãi đỗ xe cho khách không.
A|Nhân viên nhà hàng (服务员)|有的陈先生！餐厅后面就有免费停车场，吃饭可以免费停两个小时。|Yǒu de Chén xiān sheng! Cān tīng hòu miàn jiù yǒu miǎn fèi tíng chē chǎng, chī fàn kě yǐ miǎn fèi tíng liǎng gè xiǎo shí.|Có chứ anh Trần! Phía sau nhà hàng có bãi đỗ xe miễn phí 2 tiếng cho khách ăn tối ạ.
B|Bạn (Học viên)|太方便了！如果晚上客人临时多一位，可以加椅子吗？|Tài fāng biàn le! Rú guǒ wǎn shang kè rén lín shí duō yí wèi, kě yǐ jiā yǐ zi ma?|Tiện quá! Nếu tối nay khách đến thêm một người có kê thêm ghế được không?|Hỏi xem có thể thêm ghế nếu phát sinh thêm một khách.
A|Nhân viên nhà hàng (服务员)|完全没问题，三号桌原本就是四人桌，您带五位朋友过来也坐得下！|Wán quán méi wèn tí, sān hào zhuō yuán běn jiù shì sì rén zhuō, nín dài wǔ wèi péng you guò lái yě zuò de xià!|Hoàn toàn được ạ, bàn số 3 là bàn bốn người rộng rãi, anh đi 5 người vẫn ngồi thoải mái!
B|Bạn (Học viên)|好的，那就这么定了，谢谢您！|Hǎo de, nà jiù zhème dìng le, xiè xie nín!|Vâng, vậy chốt thế nhé, cảm ơn bạn!|Xác nhận đặt bàn và cảm ơn.

@dlg-h1-49
B|Bạn (Học viên)|大叔，医院下午几点开始上班？现在去有人看病吗？|Dà shū, yī yuàn xià wǔ jǐ diǎn kāi shǐ shàng bān? Xiàn zài qù yǒu rén kàn bìng ma?|Chú ơi, buổi chiều bệnh viện mấy giờ làm việc? Giờ cháu qua có bác sĩ khám không ạ?|Hỏi giờ làm việc buổi chiều của bệnh viện.
A|Người qua đường (大叔)|两点就开始上班了，现在两点二十，医院里医生都在，人还不多。|Liǎng diǎn jiù kāi shǐ shàng bān le, xiàn zài liǎng diǎn èr shí, yī yuàn lǐ yī shēng dōu zài, rén hái bù duō.|2 giờ bắt đầu làm việc rồi, giờ là 2 giờ 20, bác sĩ đều có mặt mà chưa đông đâu.
B|Bạn (Học viên)|我先去超市买一瓶水，再去对面的医院对吗？|Wǒ xiān qù chāo shì mǎi yì píng shuǐ, zài qù duì miàn de yī yuàn duì ma?|Cháu ghé siêu thị mua chai nước trước rồi sang bệnh viện đối diện đúng không ạ?|Xác nhận lại vị trí siêu thị đối diện bệnh viện.
A|Người qua đường (大叔)|对！过了红绿灯右边就是超市，对面白色大楼就是医院大门。|Duì! Guò le hóng lǜ dēng yòu biān jiù shì chāo shì, duì miàn bái sè dà lóu jiù shì yī yuàn dà mén.|Đúng rồi! Qua đèn đỏ bên phải là siêu thị, tòa nhà trắng đối diện là cổng lớn bệnh viện đấy.
B|Bạn (Học viên)|我听清楚了，真是太谢谢大叔了！|Wǒ tīng qīng chu le, zhēn shi tài xiè xie dà shū le!|Cháu nghe rõ rồi ạ, cháu cảm ơn chú nhiều lắm!|Cảm ơn người chỉ đường.

@dlg-h1-50
B|Bạn (Học viên)|这两百块的价格真好！请问还有适合我妹妹穿的小号吗？|Zhè liǎng bǎi kuài de jià gé zhēn hǎo! Qǐng wèn hái yǒu shì hé wǒ mèi mei chuān de xiǎo hào ma?|Giá 200 tệ hợp lý quá! Xin hỏi còn cỡ nhỏ cho em gái tôi mặc không ạ?|Hỏi mua thêm một chiếc cỡ nhỏ cho em gái.
A|Nhân viên bán hàng (店员)|有的，还有一件米白色的S号，今天两件一起买还能再减二十块！|Yǒu de, hái yǒu yì jiàn mǐ bái sè de S hào, jīn tiān liǎng jiàn yì qǐ mǎi hái néng zài jiǎn èr shí kuài!|Còn ạ, có chiếc màu trắng kem cỡ S, hôm nay mua hai chiếc được giảm thêm 20 tệ nữa!
B|Bạn (Học viên)|太棒了，那两件我都买，请帮我放进一个大袋子里。|Tài bàng le, nà liǎng jiàn wǒ dōu mǎi, qǐng bāng wǒ fàng jìn yí gè dà dài zi lǐ.|Tuyệt quá, vậy tôi lấy cả hai chiếc, bỏ giúp tôi vào một túi to nhé.|Chốt mua cả hai chiếc áo len và nhờ đóng túi.
A|Nhân viên bán hàng (店员)|好的，两件一共三百八十块，请扫这边的二维码付款！|Hǎo de, liǎng jiàn yí gòng sān bǎi bā shí kuài, qǐng sǎo zhè biān de èr wéi mǎ fù kuǎn!|Vâng ạ, hai chiếc tổng 380 tệ, mời bạn quét mã QR bên này thanh toán nhé!
B|Bạn (Học viên)|付款成功了，谢谢您，祝生意兴隆！|Fù kuǎn chéng gōng le, xiè xie nín, zhù shēng yì xīng lóng!|Thanh toán xong rồi ạ, cảm ơn chị, chúc cửa hàng đắt khách!|Báo thanh toán xong và chúc cửa hàng buôn may bán đắt.
`;

export const EXT_HSK1 = parseContinuationBlock(RAW_EXT_HSK1);
