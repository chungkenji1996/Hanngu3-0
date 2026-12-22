import { HSKLevel } from "../../types/hsk";

export interface CommunicationPhrase {
  id: string;
  level: HSKLevel;
  topic: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
}

const RAW_PHRASES = `
1|Chào hỏi & Lịch sự|早上好，今天您精神真好！|Zǎo shang hǎo, jīn tiān nín jīng shén zhēn hǎo!|Chào buổi sáng, hôm nay trông bác/anh thật khỏe khoắn!
1|Chào hỏi & Lịch sự|好久不见，最近身体怎么样？|Hǎo jiǔ bú jiàn, zuì jìn shēn tǐ zěn me yàng?|Lâu rồi không gặp, dạo này sức khỏe thế nào?
1|Chào hỏi & Lịch sự|不好意思，让您久等了。|Bù hǎo yì si, ràng nín jiǔ děng le.|Ngại quá, để bạn/anh đợi lâu rồi.
1|Chào hỏi & Lịch sự|没关系，我也是刚到。|Méi guān xi, wǒ yě shì gāng dào.|Không sao đâu, mình cũng vừa mới tới.
1|Chào hỏi & Lịch sự|请问，您贵姓？|Qǐng wèn, nín guì xìng?|Xin hỏi quý danh (họ) của ngài là gì?
1|Chào hỏi & Lịch sự|请问，洗手间在哪里？|Qǐng wèn, xǐ shǒu jiān zài nǎ lǐ?|Xin hỏi nhà vệ sinh ở đâu ạ?
1|Mua sắm & Ăn uống|服务员，请给我看一下菜单。|Fú wù yuán, qǐng gěi wǒ kàn yí xià cài dān.|Phục vụ ơi, làm ơn cho tôi xem thực đơn.
1|Mua sắm & Ăn uống|我要一杯冰水，不要放糖。|Wǒ yào yì bēi bīng shuǐ, bú yào fàng táng.|Tôi lấy một cốc nước đá, không bỏ đường.
1|Mua sắm & Ăn uống|买单！一共多少钱？|Mǎi dān! Yí gòng duō shao qián?|Tính tiền! Tổng cộng bao nhiêu tiền ạ?
1|Mua sắm & Ăn uống|这个太贵了，能便宜一点儿吗？|Zhè gè tài guì le, néng pián yi yì diǎnr ma?|Cái này đắt quá, có thể bớt một chút không?
1|Di chuyển & Thời gian|请问去地铁站怎么走？|Qǐng wèn qù dì tiě zhàn zěn me zǒu?|Xin hỏi đi đến ga tàu điện ngầm đi thế nào ạ?
1|Di chuyển & Thời gian|请在这里停车，谢谢师傅！|Qǐng zài zhè lǐ tíng chē, xiè xie shī fu!|Làm ơn dừng xe ở đây, cảm ơn bác tài!
1|Học tập & Giao tiếp|请再说一遍，我没听清楚。|Qǐng zài shuō yí biàn, wǒ méi tīng qīng chu.|Xin nói lại một lần nữa, tôi nghe chưa rõ.
1|Học tập & Giao tiếp|请问这句话用汉语怎么说？|Qǐng wèn zhè jù huà yòng Hàn yǔ zěn me shuō?|Xin hỏi câu này nói bằng tiếng Trung thế nào?
1|Học tập & Giao tiếp|你可以说慢一点儿吗？|Nǐ kě yǐ shuō màn yì diǎnr ma?|Bạn có thể nói chậm một chút được không?
1|Học tập & Giao tiếp|祝你周末愉快，一路平安！|Zhù nǐ zhōu mò yú kuài, yí lù píng ān!|Chúc bạn cuối tuần vui vẻ, thượng lộ bình an!
2|Sinh hoạt & Cuộc hẹn|明天上午九点你有空吗？|Míng tiān shàng wǔ jiǔ diǎn nǐ yǒu kòng ma?|9 giờ sáng mai bạn có rảnh không?
2|Sinh hoạt & Cuộc hẹn|我们约在咖啡店门口见面吧。|Wǒ men yuē zài kā fēi diàn mén kǒu jiàn miàn ba.|Chúng ta hẹn gặp ở cổng quán cà phê nhé.
2|Sinh hoạt & Cuộc hẹn|我先去买单，你在这里等我。|Wǒ xiān qù mǎi dān, nǐ zài zhè lǐ děng wǒ.|Tôi đi thanh toán trước, bạn đợi tôi ở đây nhé.
2|Sinh hoạt & Cuộc hẹn|别着急，我们还有二十分钟。|Bié zháo jí, wǒ men hái yǒu èr shí fēn zhōng.|Đừng vội, chúng ta vẫn còn 20 phút nữa.
2|Mua sắm & Dịch vụ|这件衣服有大一号的吗？|Zhè jiàn yī fu yǒu dà yí hào de ma?|Chiếc áo này có cỡ lớn hơn một số không?
2|Mua sắm & Dịch vụ|可以帮我打包带走吗？|Kě yǐ bāng wǒ dǎ bāo dài zǒu ma?|Có thể gói giúp tôi mang về không?
2|Mua sắm & Dịch vụ|我想换一张一百块的零钱。|Wǒ xiǎng huàn yì zhāng yì bǎi kuài de líng qián.|Tôi muốn đổi một tờ 100 tệ ra tiền lẻ.
2|Mua sắm & Dịch vụ|这里可以刷卡还是只收现金？|Zhè lǐ kě yǐ shuā kǎ hái shi zhǐ shōu xiàn jīn?|Ở đây quẹt thẻ được không hay chỉ nhận tiền mặt?
2|Sức khỏe & Thời tiết|今天比昨天暖和多了。|Jīn tiān bǐ zuó tiān nuǎn huo duō le.|Hôm nay ấm áp hơn hôm qua nhiều rồi.
2|Sức khỏe & Thời tiết|外面刮风了，多穿一件衣服吧。|Wài miàn guā fēng le, duō chuān yí jiàn yī fu ba.|Ngoài trời nổi gió rồi, mặc thêm một chiếc áo nhé.
2|Sức khỏe & Thời tiết|我有点儿咳嗽，想买点儿药。|Wǒ yǒu diǎnr ké sou, xiǎng mǎi diǎnr yào.|Tôi hơi bị ho, muốn mua ít thuốc.
2|Sức khỏe & Thời tiết|祝你早日康复，好好休息！|Zhù nǐ zǎo rì kāng fù, hǎo hǎo xiū xi!|Chúc bạn mau chóng bình phục, nghỉ ngơi cho tốt nhé!
2|Công việc & Học tập|我已经把作业发给你了。|Wǒ yǐ jīng bǎ zuò yè fā gěi nǐ le.|Mình đã gửi bài tập cho bạn rồi đấy.
2|Công việc & Học tập|你觉得这个主意怎么样？|Nǐ jué de zhè gè zhǔ yì zěn me yàng?|Bạn thấy ý kiến này thế nào?
2|Công việc & Học tập|别忘了明天早上的会议！|Bié wàng le míng tiān zǎo shang de huì yì!|Đừng quên cuộc họp sáng mai nhé!
2|Công việc & Học tập|没问题，交给我来办吧！|Méi wèn tí, jiāo gěi wǒ lái bàn ba!|Không vấn đề gì, cứ giao cho tôi làm nhé!
3|Công việc & Văn phòng|麻烦您帮我查一下这份文件。|Má fan nín bāng wǒ chá yí xià zhè fèn wén jiàn.|Phiền anh kiểm tra giúp tôi tài liệu này một chút.
3|Công việc & Văn phòng|请稍等，我马上帮您转接。|Qǐng shāo děng, wǒ mǎ shàng bāng nín zhuǎn jiē.|Xin đợi một lát, tôi chuyển máy cho ngài ngay.
3|Công việc & Văn phòng|我对这个计划非常感兴趣。|Wǒ duì zhè gè jì huà fēi cháng gǎn xìng qù.|Tôi rất có hứng thú với kế hoạch này.
3|Công việc & Văn phòng|这次活动多亏了大家的帮忙。|Zhè cì huó dòng duō kuī le dà jiā de bāng máng.|Hoạt động lần này may nhờ có sự giúp đỡ của mọi người.
3|Du lịch & Khách sạn|请问房间包含免费早餐吗？|Qǐng wèn fáng jiān bāo hán miǎn fèi zǎo cān ma?|Xin hỏi tiền phòng đã bao gồm bữa sáng miễn phí chưa?
3|Du lịch & Khách sạn|我想办理退房手续，这是房卡。|Wǒ xiǎng bàn lǐ tuì fáng shǒu xù, zhè shì fáng kǎ.|Tôi muốn làm thủ tục trả phòng, đây là thẻ phòng.
3|Du lịch & Khách sạn|请帮我把行李寄存在前台。|Qǐng bāng wǒ bǎ xíng li jì cún zài qián tái.|Làm ơn gửi giữ hành lý giúp tôi ở quầy lễ tân.
3|Du lịch & Khách sạn|从这里打车到机场大概要多久？|Cóng zhè lǐ dǎ chē dào jī chǎng dà gài yào duō jiǔ?|Từ đây bắt taxi ra sân bay mất khoảng bao lâu?
3|Giao tiếp xã giao|不好意思，我临时有急事要处理。|Bù hǎo yì si, wǒ lín shí yǒu jí shì yào chǔ lǐ.|Ngại quá, tôi đột xuất có việc gấp cần xử lý.
3|Giao tiếp xã giao|好不容易来一次，多玩几天吧！|Hǎo bù róng yì lái yí cì, duō wán jǐ tiān ba!|Khó khăn lắm mới tới một lần, ở chơi thêm mấy ngày đi!
3|Giao tiếp xã giao|不管结果如何，我们都尽力了。|Bù guǎn jié guǒ rú hé, wǒ men dōu jìn lì le.|Bất kể kết quả ra sao, chúng ta đều đã cố hết sức rồi.
3|Giao tiếp xã giao|你不仅汉语说得好，字也写得漂亮。|Nǐ bù jǐn Hàn yǔ shuō de hǎo, zì yě xiě de piào liang.|Bạn không chỉ nói tiếng Trung giỏi mà viết chữ cũng đẹp nữa.
3|Giao tiếp xã giao|我把他的微信号发到你手机上了。|Wǒ bǎ tā de Wēi xìn hào fā dào nǐ shǒu jī shàng le.|Mình đã gửi tài khoản WeChat của anh ấy vào điện thoại bạn rồi.
3|Giao tiếp xã giao|其实事情没有你想的那么复杂。|Qí shí shì qing méi yǒu nǐ xiǎng de nà me fù zá.|Thực ra mọi chuyện không phức tạp như bạn nghĩ đâu.
3|Giao tiếp xã giao|请放心，我一定会准时完成的。|Qǐng fàng xīn, wǒ yí dìng huì zhǔn shí wán chéng de.|Xin yên tâm, tôi nhất định sẽ hoàn thành đúng hạn.
3|Giao tiếp xã giao|如果有什么需要，请随时联系我。|Rú guǒ yǒu shén me xū yào, qǐng suí shí lián xì wǒ.|Nếu có nhu cầu gì, xin hãy liên hệ với tôi bất cứ lúc nào.
4|Thảo luận & Ý kiến|依我看，这个方案还需要再考虑一下。|Yī wǒ kàn, zhè gè fāng àn hái xū yào zài kǎo lǜ yí xià.|Theo tôi thấy, phương án này vẫn cần cân nhắc thêm chút nữa.
4|Thảo luận & Ý kiến|说实话，我对这个结果有点儿意外。|Shuō shí huà, wǒ duì zhè gè jié guǒ yǒu diǎnr yì wài.|Nói thật lòng, tôi hơi bất ngờ trước kết quả này.
4|Thảo luận & Ý kiến|既然大家都同意，那就按计划执行吧。|Jì rán dà jiā dōu tóng yì, nà jiù àn jì huà zhí xíng ba.|Đã vậy mọi người đều đồng ý, thì cứ triển khai theo kế hoạch nhé.
4|Thảo luận & Ý kiến|虽然条件艰苦，但他从来没有放弃过。|Suī rán tiáo jiàn jiān kǔ, dàn tā cóng lái méi yǒu fàng qì guo.|Tuy điều kiện gian khổ nhưng anh ấy chưa từng bỏ cuộc.
4|Thảo luận & Ý kiến|与其盲目跟风，不如先做好充分准备。|Yǔ qí máng mù gēn fēng, bù rú xiān zuò hǎo chōng fèn zhǔn bèi.|Thay vì chạy theo phong trào mù quáng, chi bằng chuẩn bị thật kỹ trước.
4|Thảo luận & Ý kiến|千万别因为一点小挫折就灰心。|Qiān wàn bié yīn wèi yì diǎn xiǎo cuò zhé jiù huī xīn.|Tuyệt đối đừng vì chút trắc trở nhỏ mà nản lòng.
4|Công sở & Giao dịch|请确认一下合同上的所有细节。|Qǐng què rèn yí xià hé tong shàng de suǒ yǒu xì jié.|Vui lòng xác nhận lại toàn bộ chi tiết trên hợp đồng.
4|Công sở & Giao dịch|我们会尽快把发票寄到您的公司。|Wǒ men huì jǐn kuài bǎ fā piào jì dào nín de gōng sī.|Chúng tôi sẽ sớm gửi hóa đơn tới công ty của quý khách.
4|Công sở & Giao dịch|不好意思，这批货的库存暂时不够。|Bù hǎo yì si, zhè pī huò de kù cún zàn shí bú gòu.|Xin lỗi, lượng tồn kho của lô hàng này tạm thời không đủ.
4|Công sở & Giao dịch|希望今后我们还有更多合作的机会。|Xī wàng jīn hòu wǒ men hái yǒu gèng duō hé zuò de jī huì.|Hy vọng sau này chúng ta còn nhiều cơ hội hợp tác hơn nữa.
4|Đời sống & Công nghệ|保护个人隐私和安全越来越重要。|Bǎo hù gè rén yǐn sī hé ān quán yuè lái yuè zhòng yào.|Bảo vệ quyền riêng tư và an toàn cá nhân ngày càng quan trọng.
4|Đời sống & Công nghệ|养成良好的作息习惯令人受益无穷。|Yǎng chéng liáng hǎo de zuò xī xí guàn lìng rén shòu yì wú qióng.|Hình thành thói quen sinh hoạt tốt mang lại lợi ích vô cùng lớn.
4|Đời sống & Công nghệ|只有不断学习，才不会被时代淘汰。|Zhǐ yǒu bú duàn xué xí, cái bú huì bèi shí dài táo tài.|Chỉ có không ngừng học hỏi mới không bị thời đại đào thải.
4|Đời sống & Công nghệ|多亏你及时提醒，才避免了这次失误。|Duō kuī nǐ jí shí tí xǐng, cái bì miǎn le zhè cì shī wù.|May nhờ bạn nhắc nhở kịp thời mới tránh được sai sót lần này.
5|Nghị luận & Giao tiếp công sở|归根结底，还是要靠过硬的实力说话。|Guī gēn jié dǐ, hái shi yào kào guò yìng de shí lì shuō huà.|Suy cho cùng vẫn phải dùng thực lực vững vàng để chứng minh.
5|Nghị luận & Giao tiếp công sở|我们应当站在对方的角度换位思考。|Wǒ men yīng dāng zhàn zài duì fāng de jiǎo dù huàn wèi sī kǎo.|Chúng ta nên đứng ở góc độ của đối phương để đặt mình vào vị trí họ.
5|Nghị luận & Giao tiếp công sở|凡事预则立，事先规划能省去很多麻烦。|Fán shì yù zé lì, shì xiān guī huà néng shěng qù hěn duō má fan.|Mọi việc có dự tính trước ắt thành, lên kế hoạch trước sẽ giảm được nhiều phiền phức.
5|Nghị luận & Giao tiếp công sở|不可否认，这项改革确实存在一定争议。|Bù kě fǒu rèn, zhè xiàng gǎi gé què shí cún zài yí dìng zhēng yì.|Không thể phủ nhận, cải cách này thực sự tồn tại một số tranh cãi nhất định.
5|Nghị luận & Giao tiếp công sở|切忌急功近利，任何积累都需要时间。|Qiè jì jí gōng jìn lì, rèn hé jī lěi dōu xū yào shí jiān.|Cần tránh nóng vội hám lợi trước mắt, mọi sự tích lũy đều cần thời gian.
5|Nghị luận & Giao tiếp công sở|总而言之，利大于弊，值得稳步推进。|Zǒng ér yán zhī, lì dà yú bì, zhí de wěn bù tuī jìn.|Nói tóm lại, lợi nhiều hơn hại, đáng để từng bước thúc đẩy.
5|Nghị luận & Giao tiếp công sở|感谢各位的信任与鼎力支持！|Gǎn xiè gè wèi de xìn rèn yǔ dǐng lì zhī chí!|Cảm ơn sự tin tưởng và ủng hộ hết lòng của quý vị!
5|Nghị luận & Giao tiếp công sở|请允许我就这一问题补充几点看法。|Qǐng yǔn xǔ wǒ jiù zhè yì wèn tí bǔ chōng jǐ diǎn kàn fǎ.|Xin phép cho tôi bổ sung vài quan điểm về vấn đề này.
5|Xã hội & Văn hóa|保护生态环境需要全社会的共同参与。|Bǎo hù shēng tài huán jìng xū yào quán shè huì de gòng tóng cān yù.|Bảo vệ môi trường sinh thái cần sự chung tay của toàn xã hội.
5|Xã hội & Văn hóa|面对突发情况，保持冷静至关重要。|Miàn duì tū fā qíng kuàng, bǎo chí lěng jìng zhì guān zhòng yào.|Trước tình huống đột xuất, giữ bình tĩnh là yếu tố then chốt.
5|Xã hội & Văn hóa|无论走到哪里，都不要忘记自己的初心。|Wú lùn zǒu dào nǎ lǐ, dōu bú yào wàng jì zì jǐ de chū xīn.|Dù đi tới đâu cũng đừng quên tâm nguyện ban đầu của chính mình.
5|Xã hội & Văn hóa|实践证明，这个思路是完全行得通的。|Shí jiàn zhèng míng, zhè gè sī lù shì wán quán xíng de tōng de.|Thực tiễn chứng minh hướng đi này hoàn toàn khả thi.
6|Đàm phán & Trang trọng|承蒙贵方厚爱，我司深感荣幸并定当竭诚配合。|Chéng méng guì fāng hòu ài, wǒ sī shēn gǎn róng xìng bìng dìng dāng jié chéng pèi hé.|Được quý công ty tin yêu, công ty chúng tôi vô cùng vinh dự và chắc chắn dốc lòng phối hợp.
6|Đàm phán & Trang trọng|此事事关重大，尚需多方审慎斟酌后再行定夺。|Cǐ shì shì guān zhòng dà, shàng xū duō fāng shěn shèn zhēn zhuó hòu zài xíng dìng duó.|Việc này hệ trọng, vẫn cần các bên cân nhắc thận trọng rồi mới quyết định.
6|Đàm phán & Trang trọng|诚然存在挑战，但机遇与风险向来相伴而生。|Chéng rán cún zài tiǎo zhàn, dàn jī yù yǔ fēng xiǎn xiàng lái xiāng bàn ér shēng.|Đúng là có thách thức, song cơ hội và rủi ro vốn dĩ luôn song hành cùng nhau.
6|Đàm phán & Trang trọng|若蒙允许，请容我方阐明上述条款之核心考量。|Ruò méng yǔn xǔ, qǐng róng wǒ fāng chǎn míng shàng shù tiáo kuǎn zhī hé xīn kǎo liáng.|Nếu được phép, xin cho phía chúng tôi trình bày rõ cân nhắc cốt lõi của điều khoản trên.
6|Đàm phán & Trang trọng|唯有标本兼治，方能彻底根除长期积累的顽疾。|Wéi yǒu biāo běn jiān zhì, fāng néng chè dǐ gēn chú cháng qī jī lěi de wán jí.|Chỉ khi trị cả ngọn lẫn gốc mới có thể dứt điểm căn bệnh kinh niên tích tụ lâu ngày.
6|Đàm phán & Trang trọng|切不可因一时得失而动摇长远战略布局。|Qiè bù kě yīn yì shí dé shī ér dòng yáo cháng yuǎn zhàn lüè bù jú.|Tuyệt đối không thể vì được mất nhất thời mà lung lay bố cục chiến lược dài hạn.
6|Đàm phán & Trang trọng|双方的利益诉求并非非此即彼，完全可以互利共赢。|Shuāng fāng de lì yì sù qiú bìng fēi fēi cǐ jí bǐ, wán quán kě yǐ hù lì gòng yíng.|Lợi ích hai bên không phải một mất một còn, hoàn toàn có thể cùng có lợi.
6|Đàm phán & Trang trọng|当务之急是稳住大局，循序渐进地推进落实。|Dāng wù zhī jí shì wěn zhù dà jú, xún xù jiàn jìn dì tuī jìn luò shí.|Việc cấp bách trước mắt là ổn định đại cục, từng bước thúc đẩy triển khai thực tế.
6|Đàm phán & Trang trọng|谨代表我方对各位长期以来的精诚合作致以衷心谢意。|Jǐn dài biǎo wǒ fāng duì gè wèi cháng qī yǐ lái de jīng chéng hé zuò zhì yǐ zhōng xīn xiè yì.|Xin thay mặt phía chúng tôi gửi lời cảm ơn chân thành tới sự hợp tác tận tâm suốt thời gian qua.
6|Đàm phán & Trang trọng|我们愿以开放包容的姿态与业界同仁共谋发展。|Wǒ men yuàn yǐ kāi fàng bāo róng de zī tài yǔ yè jiè tóng rén gòng móu fā zhǎn.|Chúng tôi sẵn lòng với tâm thế cởi mở bao dung cùng đồng nghiệp trong ngành mưu cầu phát triển.
7|Học thuật & Chuyên môn|该论断虽新颖，但在实证数据支撑上尚显单薄。|Gāi lùn duàn suī xīn yǐng, dàn zài shí zhèng shù jù zhī chēng shàng shàng xiǎn dān bó.|Nhận định này tuy mới mẻ nhưng về dữ liệu thực nghiệm hỗ trợ vẫn còn mỏng.
7|Học thuật & Chuyên môn|相关研究必须立足原始文献，切忌断章取义。|Xiāng guān yán jiū bì xū lì zú yuán shǐ wén xiàn, qiè jì duàn zhāng qǔ yì.|Nghiên cứu liên quan phải bám sát tư liệu gốc, tối kỵ cắt câu lấy nghĩa phiến diện.
7|Học thuật & Chuyên môn|通过多维度交叉验证，这一假说得以充分印证。|Tōng guò duō wéi dù jiāo chā yàn zhèng, zhè yì jiǎ shuō dé yǐ chōng fèn yìn zhèng.|Thông qua kiểm chứng chéo đa chiều, giả thuyết này đã được chứng thực đầy đủ.
7|Học thuật & Chuyên môn|在技术赋能与伦理约束之间，必须划定清晰边界。|Zài jì shù fù néng yǔ lún lǐ yuē shù zhī jiān, bì xū huà dìng qīng xī biān jiè.|Giữa trao quyền công nghệ và ràng buộc đạo đức bắt buộc phải vạch ranh giới rõ ràng.
7|Học thuật & Chuyên môn|统筹兼顾短期纾困与长期结构性改革尤为关键。|Tǒng chóu jiān gù duǎn qī shū kùn yǔ cháng qī jié gòu xìng gǎi gé yóu wéi guān jiàn.|Điều phối hài hòa giữa tháo gỡ khó khăn ngắn hạn và cải cách cơ cấu dài hạn đặc biệt then chốt.
7|Học thuật & Chuyên môn|本议题涵盖面广，亟须跨领域专家协同攻关。|Běn yì tí hán gài miàn guǎng, jí xū kuà lǐng yù zhuān jiā xié tóng gōng guān.|Chủ đề này bao quát rộng, rất cần chuyên gia liên ngành phối hợp giải quyết.
8|Cao cấp & Phản biện|感谢先生不吝赐教，令晚辈茅塞顿开。|Gǎn xiè xiān sheng bú lìn cì jiào, lìng wǎn bèi máo sè dùn kāi.|Đa tạ tiên sinh không ngại chỉ giáo, khiến kẻ hậu bối bừng tỉnh ngộ.
8|Cao cấp & Phản biện|此说似有本末倒置之嫌，容我略陈愚见。|Cǐ shuō sì yǒu běn mò dào zhì zhī xián, róng wǒ lüè chén yú jiàn.|Thuyết này e có phần đảo lộn gốc ngọn, xin cho tôi trình bày đôi lời thiển ý.
8|Cao cấp & Phản biện|凡制度之设计，贵在防微杜渐而非亡羊补牢。|Fán zhì dù zhī shè jì, guì zài fáng wēi dù jiàn ér fēi wáng yáng bǔ láo.|Phàm thiết kế thể chế quý ở phòng từ lúc mầm mống chứ không đợi mất bò mới lo làm chuồng.
8|Cao cấp & Phản biện|二者相辅相成、相得益彰，缺一不可。|Èr zhě xiāng fǔ xiāng chéng, xiāng dé yì zhāng, quē yī bù kě.|Hai yếu tố bổ trợ lẫn nhau, tôn nhau lên rạng rỡ, thiếu một không được.
8|Cao cấp & Phản biện|倘若流于形式主义，再宏大的蓝图亦难落地生根。|Tǎng ruò liú yú xíng shì zhǔ yì, zài hóng dà de lán tú yì nán luò dì shēng gēn.|Nếu sa vào hình thức chủ nghĩa thì bản thiết kế vĩ đại mấy cũng khó bén rễ thành hình.
8|Cao cấp & Phản biện|面对百年未有之变局，唯变通者方能立于不败之地。|Miàn duì bǎi nián wèi yǒu zhī biàn jú, wéi biàn tōng zhě fāng néng lì yú bú bài zhī dì.|Trước biến cục trăm năm chưa từng có, chỉ người biết ứng biến linh hoạt mới đứng vững bất bại.
9|Tinh thông & Diễn văn|鉴往知来，唯有顺应时代潮流方能行稳致远。|Jiàn wǎng zhī lái, wéi yǒu shùn yìng shí dài cháo liú fāng néng xíng wěn zhì yuǎn.|Soi quá khứ biết tương lai, chỉ khi thuận theo dòng chảy thời đại mới đi vững tiến xa.
9|Tinh thông & Diễn văn|愿诸君秉持实事求是之精神，不负韶华、砥砺前行。|Yuàn zhū jūn bǐng chí shí shì qiú shì zhī jīng shén, bú fù sháo huá, dǐ lì qián xíng.|Chúc chư vị giữ vững tinh thần thực sự cầu thị, không phụ tuổi xuân, miệt mài tiến bước.
9|Tinh thông & Diễn văn|博观而约取，厚积而薄发，乃治学之根本要义。|Bó guān ér yuē qǔ, hòu jī ér bó fā, nǎi zhì xué zhī gēn běn yào yì.|Đọc rộng mà tinh lọc, tích sâu mà phát tiết gọn sắc, ấy là yếu nghĩa căn bản của việc học thuật.
9|Tinh thông & Diễn văn|和而不同、美美与共，实乃文明对话之最高境界。|Hé ér bù tóng, měi měi yǔ gòng, shí nǎi wén míng duì huà zhī zuì gāo jìng jiè.|Hòa hợp mà vẫn giữ nét riêng, cùng nhau tôn vinh cái đẹp, thực là cảnh giới cao nhất của đối thoại văn minh.
9|Tinh thông & Diễn văn|知行合一、精益求精，方能在纷繁变局中守正出奇。|Zhī xíng hé yī, jīng yì qiú jīng, fāng néng zài fēn fán biàn jú zhōng shǒu zhèng chū qí.|Tri hành hợp nhất, tinh tấn không ngừng mới có thể giữa biến động phức tạp mà giữ chính đạo xuất kỳ chiêu.
9|Tinh thông & Diễn văn|不畏浮云遮望眼，自缘身在最高层。|Bú wèi fú yún zhē wàng yǎn, zì yuán shēn zài zuì gāo céng.|Chẳng sợ mây trôi che tầm mắt, bởi lẽ tự thân đứng ở tầng cao.
1|Chào hỏi & Lịch sự|谢谢你的热情招待！|Xiè xie nǐ de rè qíng zhāo dài!|Cảm ơn sự đón tiếp nhiệt tình của bạn!
1|Chào hỏi & Lịch sự|不用谢，这是我应该做的。|Bú yòng xiè, zhè shì wǒ yīng gāi zuò de.|Không có gì, đây là việc mình nên làm.
1|Chào hỏi & Lịch sự|请问您怎么称呼？|Qǐng wèn nín zěn me chēng hu?|Xin hỏi ngài xưng hô thế nào ạ?
1|Chào hỏi & Lịch sự|认识您真的很高兴！|Rèn shi nín zhēn de hěn gāo xìng!|Được làm quen với ngài thật sự rất vui!
1|Mua sắm & Ăn uống|今天你想吃点儿什么？|Jīn tiān nǐ xiǎng chī diǎnr shén me?|Hôm nay bạn muốn ăn chút gì?
1|Mua sắm & Ăn uống|这道菜味道真不错！|Zhè dào cài wèi dao zhēn bú cuò!|Món này hương vị ngon thật đấy!
1|Mua sắm & Ăn uống|请给我一双筷子和一把勺子。|Qǐng gěi wǒ yì shuāng kuài zi hé yì bǎ sháo zi.|Làm ơn cho tôi một đôi đũa và một cái thìa.
1|Di chuyển & Thời gian|现在几点了？我快迟到了。|Xiàn zài jǐ diǎn le? Wǒ kuài chí dào le.|Bây giờ mấy giờ rồi? Tôi sắp muộn mất rồi.
1|Di chuyển & Thời gian|左转走五分钟就到了。|Zuǒ zhuǎn zǒu wǔ fēn zhōng jiù dào le.|Rẽ trái đi bộ năm phút là tới rồi.
2|Sinh hoạt & Cuộc hẹn|这个周末我打算去爬山。|Zhè gè zhōu mò wǒ dǎ suàn qù pá shān.|Cuối tuần này mình định đi leo núi.
2|Sinh hoạt & Cuộc hẹn|我家里来客人了，要先回去做饭。|Wǒ jiā lǐ lái kè rén le, yào xiān huí qù zuò fàn.|Nhà mình có khách tới, phải về nấu cơm trước đây.
2|Mua sắm & Dịch vụ|我可以试穿一下这双鞋吗？|Wǒ kě yǐ shì chuān yí xià zhè shuāng xié ma?|Tôi có thể đi thử đôi giày này một chút không?
2|Mua sắm & Dịch vụ|能用微信或者支付宝付款吗？|Néng yòng Wēi xìn huò zhě Zhī fù bǎo fù kuǎn ma?|Có thể thanh toán bằng WeChat hoặc Alipay không?
2|Sức khỏe & Thời tiết|天气预报说明天有大雨。|Tiān qì yù bào shuō míng tiān yǒu dà yǔ.|Dự báo thời tiết nói ngày mai có mưa to.
2|Sức khỏe & Thời tiết|你看起来有点儿累，快坐下休息吧。|Nǐ kàn qǐ lái yǒu diǎnr lèi, kuài zuò xià xiū xi ba.|Trông bạn hơi mệt rồi, mau ngồi xuống nghỉ đi.
2|Công việc & Học tập|今天的作业比昨天简单得多。|Jīn tiān de zuò yè bǐ zuó tiān jiǎn dān de duō.|Bài tập hôm nay dễ hơn hôm qua nhiều.
2|Công việc & Học tập|我们一起复习准备下周的考试吧。|Wǒ men yì qǐ fù xí zhǔn bèi xià zhōu de kǎo shì ba.|Chúng ta cùng ôn tập chuẩn bị cho kỳ thi tuần sau nhé.
3|Công việc & Văn phòng|这份表格需要经理签字才能生效。|Zhè fèn biǎo gé xū yào jīng lǐ qiān zì cái néng shēng xiào.|Bảng biểu này cần giám đốc ký tên mới có hiệu lực.
3|Công việc & Văn phòng|开会的时候请把手机调成静音。|Kāi huì de shí hou qǐng bǎ shǒu jī tiáo chéng jìng yīn.|Lúc họp xin hãy chỉnh điện thoại sang chế độ im lặng.
3|Du lịch & Khách sạn|请帮我叫一辆去火车站的出租车。|Qǐng bāng wǒ jiào yí liàng qù huǒ chē zhàn de chū zū chē.|Làm ơn gọi giúp tôi một chiếc taxi đi ga tàu hỏa.
3|Du lịch & Khách sạn|这家酒店不但环境优雅，而且服务周到。|Zhè jiā jiǔ diàn bú dàn huán jìng yōu yǎ, ér qiě fú wù zhōu dào.|Khách sạn này không những không gian thanh nhã mà phục vụ còn chu đáo.
3|Giao tiếp xã giao|好久没收到你的消息，一直很惦记你。|Hǎo jiǔ méi shōu dào nǐ de xiāo xi, yì zhí hěn diàn jì nǐ.|Lâu rồi không nhận được tin của bạn, vẫn luôn nhớ bạn đấy.
3|Giao tiếp xã giao|只要坚持练习，口语一定会越来越流利。|Zhǐ yào jiān chí liàn xí, kǒu yǔ yí dìng huì yuè lái yuè liú lì.|Chỉ cần kiên trì luyện tập, khẩu ngữ nhất định sẽ ngày càng lưu loát.
3|Giao tiếp xã giao|多谢你的鼓励，让我重新恢复了信心。|Duō xiè nǐ de gǔ lì, ràng wǒ chóng xīn huī fù le xìn xīn.|Cảm ơn lời động viên của bạn, giúp mình lấy lại sự tự tin.
3|Giao tiếp xã giao|既然遇到了困难，我们一起想办法解决吧。|Jì rán yù dào le kùn nan, wǒ men yì qǐ xiǎng bàn fǎ jiě jué ba.|Đã gặp khó khăn rồi thì chúng ta cùng nghĩ cách giải quyết nhé.
4|Thảo luận & Ý kiến|这件事看起来简单，做起来却很不容易。|Zhè jiàn shì kàn qǐ lái jiǎn dān, zuò qǐ lái què hěn bù róng yì.|Việc này nhìn thì đơn giản, nhưng làm mới thấy không hề dễ dàng.
4|Thảo luận & Ý kiến|从长远来看，这项投资非常划算。|Cóng cháng yuǎn lái kàn, zhè xiàng tóu zī fēi cháng huá suàn.|Xét về lâu dài, khoản đầu tư này rất đáng giá.
4|Thảo luận & Ý kiến|不管别人怎么评价，我都会走自己的路。|Bù guǎn bié rén zěn me píng jià, wǒ dōu huì zǒu zì jǐ de lù.|Mặc kệ người khác nhận xét ra sao, tôi vẫn sẽ đi con đường của mình.
4|Công sở & Giao dịch|请尽快把修改后的报价单发到我邮箱。|Qǐng jǐn kuài bǎ xiū gǎi hòu de bào jià dān fā dào wǒ yóu xiāng.|Vui lòng sớm gửi bảng báo giá đã chỉnh sửa vào email của tôi.
4|Công sở & Giao dịch|如果交货期能提前三天，我们就立刻签单。|Rú guǒ jiāo huò qī néng tí qián sān tiān, wǒ men jiù lì kè qiān dān.|Nếu thời hạn giao hàng sớm hơn được 3 ngày, chúng tôi sẽ ký đơn ngay.
4|Đời sống & Công nghệ|现代人越来越离不开智能手机带来的便利。|Xiàn dài rén yuè lái yuè lí bu kāi zhì néng shǒu jī dài lái de biàn lì.|Người hiện đại ngày càng khó rời xa sự tiện lợi do điện thoại thông minh mang lại.
4|Đời sống & Công nghệ|保持规律运动不仅能减压，还能提高免疫力。|Bǎo chí guī lǜ yùn dòng bù jǐn néng jiǎn yā, hái néng tí gāo miǎn yì lì.|Duy trì vận động điều độ không chỉ giảm căng thẳng mà còn tăng sức đề kháng.
4|Đời sống & Công nghệ|平时多攒点经验，关键时刻才能派上用场。|Píng shí duō zǎn diǎn jīng yàn, guān jiàn shí kè cái néng pài shàng yòng chǎng.|Bình thường tích lũy thêm kinh nghiệm thì lúc then chốt mới phát huy tác dụng được.
5|Nghị luận & Giao tiếp công sở|只有抓住主要矛盾，才能从根本上解决问题。|Zhǐ yǒu zhuā zhù zhǔ yào máo dùn, cái néng cóng gēn běn shàng jiě jué wèn tí.|Chỉ khi nắm bắt đúng mâu thuẫn chủ yếu mới giải quyết được vấn đề từ gốc rễ.
5|Nghị luận & Giao tiếp công sở|在没有充分证据之前，不要轻易下结论。|Zài méi yǒu chōng fèn zhèng jù zhī qián, bú yào qīng yì xià jié lùn.|Trước khi có bằng chứng đầy đủ, đừng vội vàng đưa ra kết luận.
5|Nghị luận & Giao tiếp công sở|这次失利给我们敲响了警钟，必须引以为戒。|Zhè cì shī lì gěi wǒ men qiāo xiǎng le jǐng zhōng, bì xū yǐn yǐ wéi jiè.|Thất bại lần này đã gióng hồi chuông cảnh tỉnh cho chúng ta, nhất thiết phải lấy làm bài học.
5|Nghị luận & Giao tiếp công sở|与其事后埋怨，不如事前做好风险预案。|Yǔ qí shì hòu mán yuàn, bù rú shì qián zuò hǎo fēng xiǎn yù àn.|Thay vì trách móc sau khi xảy ra chuyện, chi bằng lập sẵn phương án dự phòng rủi ro từ trước.
5|Xã hội & Văn hóa|传统习俗应在继承的同时顺应时代不断创新。|Chuán tǒng xí sú yīng zài jì chéng de tóng shí shùn yìng shí dài bú duàn chuàng xīn.|Phong tục truyền thống nên vừa kế thừa vừa thuận theo thời đại không ngừng đổi mới.
5|Xã hội & Văn hóa|真正让人敬佩的不是天赋，而是持之以恒的毅力。|Zhēn zhèng ràng rén jìng pèi de bú shì tiān fù, ér shì chí zhī yǐ héng de yì lì.|Điều thực sự khiến người ta kính phục không phải thiên phú mà là nghị lực bền bỉ.
5|Xã hội & Văn hóa|哪怕前路充满未知，我们也要保持乐观与勇气。|Nǎ pà qián lù chōng mǎn wèi zhī, wǒ men yě yào bǎo chí lè guān yǔ yǒng qì.|Dẫu phía trước đầy ẩn số, chúng ta vẫn phải giữ sự lạc quan và dũng khí.
5|Xã hội & Văn hóa|善于倾听不同声音，往往能使决策更加周全。|Shàn yú qīng tīng bù tóng shēng yīn, wǎng wǎng néng shǐ jué cè gèng jiā zhōu quán.|Khéo lắng nghe các ý kiến khác biệt thường giúp quyết sách chu toàn hơn.
6|Đàm phán & Trang trọng|双方在原则问题上立场一致，分歧主要集中在执行细节。|Shuāng fāng zài yuán zé wèn tí shàng lì chǎng yí zhì, fēn qí zhǔ yào jí zhōng zài zhí xíng xì jié.|Hai bên thống nhất lập trường về vấn đề nguyên tắc, bất đồng chủ yếu tập trung ở chi tiết thực thi.
6|Đàm phán & Trang trọng|对于贵方提出的建设性意见，我司高度重视并将认真采纳。|Duì yú guì fāng tí chū de jiàn shè xìng yì jiàn, wǒ sī gāo dù zhòng shì bìng jiāng rèn zhēn cǎi nà.|Đối với ý kiến mang tính xây dựng quý vị nêu ra, công ty chúng tôi hết sức coi trọng và sẽ nghiêm túc tiếp thu.
6|Đàm phán & Trang trọng|一味追求短期效益，难免牺牲品牌长期积淀的口碑。|Yí wèi zhuī qiú duǎn qī xiào yì, nán miǎn xī shēng pǐn pái cháng qī jī diàn de kǒu bēi.|Chạy theo lợi ích ngắn hạn một chiều khó tránh hy sinh danh tiếng thương hiệu tích lũy lâu dài.
6|Đàm phán & Trang trọng|与其被动应付危机，莫如居安思危、未雨绸缪。|Yǔ qí bèi dòng yìng fù wēi jī, mò rú jū ān sī wēi, wèi yǔ chóu móu.|Thay vì bị động ứng phó khủng hoảng, chi bằng lúc yên bình nghĩ tới nguy cơ, lo liệu trước khi mưa gió.
6|Đàm phán & Trang trọng|该项目凝聚了科研人员的心血，可谓来之不易。|Gāi xiàng mù níng jù le kē yán rén yuán de xīn xuè, kě wèi lái zhī bú yì.|Dự án này kết tinh tâm huyết của đội ngũ nghiên cứu, thực sự có được không hề dễ dàng.
6|Đàm phán & Trang trọng|既要立足当下解决燃眉之急，又要着眼未来谋篇布局。|Jì yào lì zú dāng xià jiě jué rán méi zhī jí, yòu yào zhuó yǎn wèi lái móu piān bù jú.|Vừa đứng ở hiện tại giải quyết việc cấp bách trước mắt, vừa hướng mắt tương lai hoạch định bố cục.
6|Đàm phán & Trang trọng|凡事贵在实事求是，切忌夸大其词或流于形式。|Fán shì guì zài shí shì qiú shì, qiè jì kuā dà qí cí huò liú yú xíng shì.|Mọi việc quý ở thực sự cầu thị, tối kỵ thổi phồng lời lẽ hay rơi vào hình thức.
6|Đàm phán & Trang trọng|我们愿同各界伙伴携手共进，共创合作共赢新局面。|Wǒ men yuàn tóng gè jiè huǒ bàn xié shǒu gòng jìn, gòng chuàng hé zuò gòng yíng xīn jú miàn.|Chúng tôi sẵn lòng đồng hành cùng đối tác các giới, chung tay kiến tạo cục diện hợp tác cùng thắng mới.
7|Học thuật & Chuyên môn|这一现象的深层动因仍有待进一步田野调查加以佐证。|Zhè yì xiàn xiàng de shēn céng dòng yīn réng yǒu dài jìn yí bù tián yě diào chá jiā yǐ zuǒ zhèng.|Động cơ sâu xa của hiện tượng này vẫn cần điều tra điền dã thêm để chứng minh bổ sung.
7|Học thuật & Chuyên môn|模型虽然在训练集上表现优异，但泛化能力尚需实战检验。|Mó xíng suī rán zài xùn liàn jí shàng biǎo xiàn yōu yì, dàn fàn huà néng lì shàng xū shí zhàn jiǎn yàn.|Mô hình tuy thể hiện xuất sắc trên tập huấn luyện nhưng năng lực tổng quát hóa vẫn cần thực chiến kiểm chứng.
7|Học thuật & Chuyên môn|制度改革应当循序渐进，切忌不顾客观条件的激进冒进。|Zhì dù gǎi gé yīng dāng xún xù jiàn jìn, qiè jì bú gù kè guān tiáo jiàn de jī jìn mào jìn.|Cải cách thể chế cần tuần tự từng bước, tối kỵ nóng vội cực đoan bất chấp điều kiện khách quan.
7|Học thuật & Chuyên môn|兼顾公平与效率，始终是公共政策制定面临的核心命题。|Jiān gù gōng píng yǔ xiào lǜ, shǐ zhōng shì gōng gòng zhèng cè zhì dìng miàn lín de hé xīn mìng tí.|Hài hòa công bằng và hiệu quả luôn là mệnh đề cốt lõi mà hoạch định chính sách công phải đối diện.
7|Học thuật & Chuyên môn|面对错综复杂的风险传导链条，亟须构建跨部门协同预警机制。|Miàn duì cuò zōng fù zá de fēng xiǎn chuán dǎo liàn tiáo, jí xū gòu jiàn kuà bù mén xié tóng yù jǐng jī zhì.|Trước chuỗi lan truyền rủi ro chằng chịt phức tạp, rất cần dựng cơ chế cảnh báo sớm liên ngành.
7|Học thuật & Chuyên môn|只有坚持问题导向与目标导向相统一，方能突破发展瓶颈。|Zhǐ yǒu jiān chí wèn tí dǎo xiàng yǔ mù biāo dǎo xiàng xiāng tǒng yī, fāng néng tū pò fā zhǎn píng jǐng.|Chỉ khi kiên trì thống nhất định hướng vấn đề với định hướng mục tiêu mới đột phá được điểm nghẽn phát triển.
7|Học thuật & Chuyên môn|学术探讨应当鼓励百家争鸣，但须建立在严谨论证的基础之上。|Xué shù tàn tǎo yīng dāng gǔ lì bǎi jiā zhēng míng, dàn xū jiàn lì zài yán jǐn lùn zhèng de jī chǔ zhī shàng.|Thảo luận học thuật nên khuyến khích trăm nhà đua tiếng nhưng phải đứng trên nền tảng lập luận chặt chẽ.
7|Học thuật & Chuyên môn|绿色转型非一日之功，需要资本、技术与监管规则协同演进。|Lǜ sè zhuǎn xíng fēi yí rì zhī gōng, xū yào zī běn, jì shù yǔ jiān guǎn guī zé xié tóng yǎn jìn.|Chuyển đổi xanh không phải việc một sớm một chiều mà cần vốn, công nghệ và quy tắc giám sát đồng tiến hóa.
8|Cao cấp & Phản biện|上述论据虽颇具启发，然其前提预设未免失之偏颇。|Shàng shù lùn jù suī pō jù qǐ fā, rán qí qián tí yù shè wèi miǎn shī zhī piān pō.|Luận cứ trên tuy giàu gợi mở nhưng tiền đề giả định của nó khó tránh khỏi thiên lệch.
8|Cao cấp & Phản biện|倘若只见树木不见森林，便难以把握宏观趋势的演进脉络。|Tǎng ruò zhǐ jiàn shù mù bú jiàn sēn lín, biàn nán yǐ bǎ wò hóng guān qū shì de yǎn jìn mài luò.|Nếu chỉ thấy cây mà chẳng thấy rừng thì khó lòng nắm bắt mạch tiến hóa của xu thế vĩ mô.
8|Cao cấp & Phản biện|良法善治贵在落地有声，而非停留在一纸空文之上。|Liáng fǎ shàn zhì guì zài luò dì yǒu shēng, ér fēi tíng liú zài yì zhǐ kōng wén zhī shàng.|Luật hay quản trị tốt quý ở thực thi vang dội hiệu quả chứ không nằm yên trên tờ giấy suông.
8|Cao cấp & Phản biện|文明因交流而多彩，因互鉴而丰富，切忌画地为牢、固步自封。|Wén míng yīn jiāo liú ér duō cǎi, yīn hù jiàn ér fēng fù, qiè jì huà dì wéi láo, gù bù zì fēng.|Văn minh nhờ giao lưu mà đa sắc, nhờ học hỏi lẫn nhau mà phong phú, tối kỵ tự giam mình bảo thủ trì trệ.
8|Cao cấp & Phản biện|在危机面前，推诿塞责不仅于事无补，更会加剧信任崩塌。|Zài wēi jī miàn qián, tuī wěi sè zé bù jǐn yú shì wú bǔ, gèng huì jiā jù xìn rèn bēng tā.|Trước khủng hoảng, đùn đẩy thoái thác không những vô ích cho công việc mà càng đẩy nhanh sự sụp đổ niềm tin.
8|Cao cấp & Phản biện|唯有去伪存真、由表及里，方能洞察复杂表象背后的历史规律。|Wéi yǒu qù wěi cún zhēn, yóu biǎo jí lǐ, fāng néng dòng chá fù zá biǎo xiàng bèi hòu de lì shǐ guī lǜ.|Chỉ khi bỏ giả giữ thật, đi từ bề mặt vào cốt lõi mới thấu suốt quy luật lịch sử sau muôn vàn biểu hiện phức tạp.
8|Cao cấp & Phản biện|任何颠覆性创新之初，往往伴随着既有利益格局的剧烈阵痛。|Rèn hé diān fù xìng chuàng xīn zhī chū, wǎng wǎng bàn suí zhe jì yǒu lì yì gé jú de jù liè zhèn tòng.|Bất kỳ đổi mới mang tính lật đổ nào thuở đầu cũng thường đi kèm cơn đau dữ dội của cục diện lợi ích sẵn có.
8|Cao cấp & Phản biện|君子慎独，越是无人监督之处，越能彰显个人的道德修养。|Jūn zǐ shèn dú, yuè shì wú rén jiān dū zhī chù, yuè néng zhāng xiǎn gè rén de dào dé xiū yǎng.|Quân tử thận trọng khi ở một mình; càng ở nơi không người giám sát càng tỏa sáng tu dưỡng đạo đức cá nhân.
9|Tinh thông & Diễn văn|时代出卷，人民阅卷，唯有务实笃行方能交出无愧于历史的答卷。|Shí dài chū juàn, rén mín yuè juàn, wéi yǒu wù shí dǔ xíng fāng néng jiāo chū wú kuì yú lì shǐ de dá juàn.|Thời đại ra đề, nhân dân chấm bài; chỉ có thực chất bền bỉ hành động mới nộp được bài thi không thẹn với lịch sử.
9|Tinh thông & Diễn văn|风物长宜放眼量，切勿因短期波动而迷失长远航向。|Fēng wù cháng yí fàng yǎn liáng, qiè wù yīn duǎn qī bō dòng ér mí shī cháng yuǎn háng xiàng.|Nhìn cảnh vật nên phóng tầm mắt ra xa, chớ vì dao động ngắn hạn mà lạc mất hải trình dài lâu.
9|Tinh thông & Diễn văn|以史为鉴可以知兴替，唯有用大历史观方能看清大变局之走向。|Yǐ shǐ wéi jiàn kě yǐ zhī xīng tì, wéi yǒu yòng dà lì shǐ guān fāng néng kàn qīng dà biàn jú zhī zǒu xiàng.|Lấy sử làm gương có thể biết hưng thịnh suy vong; chỉ có dùng nhãn quan đại lịch sử mới nhìn rõ chiều hướng biến cục lớn.
9|Tinh thông & Diễn văn|不谋万世者不足谋一时，不谋全局者不足谋一域。|Bù móu wàn shì zhě bù zú móu yì shí, bù móu quán jú zhě bù zú móu yí yù.|Không mưu tính vạn đời thì chẳng đủ mưu tính nhất thời; không tính toàn cục thì chẳng đủ tính một vùng.
9|Tinh thông & Diễn văn|大道至简，实干为要，愿同仁以时不我待之紧迫感共赴新程。|Dà dào zhì jiǎn, shí gàn wéi yào, yuàn tóng rén yǐ shí bù wǒ dài zhī jǐn pò gǎn gòng fù xīn chéng.|Đại đạo chí giản, thực làm làm gốc; chúc đồng nghiệp với tâm thế thời gian không đợi ta cùng bước vào hành trình mới.
9|Tinh thông & Diễn văn|穷则变，变则通，通则久，此乃中华传统智慧对发展规律之精辟概括。|Qióng zé biàn, biàn zé tōng, tōng zé jiǔ, cǐ nǎi Zhōng huá chuán tǒng zhì huì duì fā zhǎn guī lǜ zhī jīng pì gài kuò.|Cùng thì biến, biến thì thông, thông thì bền lâu; ấy là đúc kết tinh tế của trí tuệ truyền thống về quy luật phát triển.
9|Tinh thông & Diễn văn|海纳百川有容乃大，唯有兼容并蓄方能永葆创新生机。|Hǎi nà bǎi chuān yǒu róng nǎi dà, wéi yǒu jiān róng bìng xù fāng néng yǒng bǎo chuàng xīn shēng jī.|Biển dung trăm sông, có bao dung mới thành lớn; chỉ khi thu nạp tinh hoa muôn phương mới giữ mãi sức sống đổi mới.
9|Tinh thông & Diễn văn|路虽远行则将至，事虽难做则必成。|Lù suī yuǎn xíng zé jiāng zhì, shì suī nán zuò zé bì chéng.|Đường tuy xa cứ đi ắt tới, việc tuy khó cứ làm ắt thành.
`;

export const COMMUNICATION_PHRASES: CommunicationPhrase[] = RAW_PHRASES.split("\n")
  .map((l) => l.trim())
  .filter(Boolean)
  .map((line, idx) => {
    const [lvlStr, topic, hanzi, pinyin, meaning] = line.split("|");
    return {
      id: `phr-${idx + 1}`,
      level: Number(lvlStr) as HSKLevel,
      topic: topic.trim(),
      hanzi: hanzi.trim(),
      pinyin: pinyin.trim(),
      meaning: meaning.trim(),
    };
  });
