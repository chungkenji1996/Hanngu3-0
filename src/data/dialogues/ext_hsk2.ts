import { parseContinuationBlock } from "./parser";

const RAW_EXT_HSK2 = `
@dlg-h2-shopping
A|Nhân viên (店员)|好呀，扫这里就行。两百五十二块我已经收到了，给您装袋子吗？|Hǎo ya, sǎo zhè lǐ jiù xíng. Liǎng bǎi wǔ shí èr kuài wǒ yǐ jīng shōu dào le, gěi nín zhuāng dài zi ma?|Vâng, quét ở đây là được. Tôi nhận đủ 252 tệ rồi, có cần bỏ túi cho bạn không?
B|Bạn (Học viên)|不用袋子了，我自己带了环保包。请问如果大小不合适能换吗？|Bú yòng dài zi le, wǒ zì jǐ dài le huán bǎo bāo. Qǐng wèn rú guǒ dà xiǎo bù hé shì néng huàn ma?|Không cần túi đâu, tôi tự mang túi vải rồi. Xin hỏi nếu không vừa cỡ có đổi được không?|Từ chối lấy túi nilon và hỏi quy định đổi cỡ.
A|Nhân viên (店员)|七天之内只要吊牌没剪，带好小票过来随时可以免费换一次尺码。|Qī tiān zhī nèi zhǐ yào diào pái méi jiǎn, dài hǎo xiǎo piào guò lái suí shí kě yǐ miǎn fèi huàn yí cì chǐ mǎ.|Trong 7 ngày chỉ cần còn nguyên mác, mang hóa đơn qua đây đổi cỡ miễn phí bất cứ lúc nào.
B|Bạn (Học viên)|太好了，请把小票给我，谢谢你！|Tài hǎo le, qǐng bǎ xiǎo piào gěi wǒ, xiè xie nǐ!|Tuyệt quá, cho tôi xin tờ hóa đơn nhé, cảm ơn bạn!|Xin hóa đơn và cảm ơn nhân viên.

@dlg-h2-2
B|Bạn (Học viên)|请问这款手机保修多长时间？有没有送保护壳？|Qǐng wèn zhè kuǎn shǒu jī bǎo xiū duō cháng shí jiān? Yǒu méi yǒu sòng bǎo hù ké?|Xin hỏi mẫu điện thoại này bảo hành bao lâu? Có tặng ốp lưng không ạ?|Hỏi thời gian bảo hành và phụ kiện tặng kèm.
A|Nhân viên (店员)|官方免费保修一年，今天买我们还送您一个透明保护壳和贴膜服务！|Guān fāng miǎn fèi bǎo xiū yì nián, jīn tiān mǎi wǒ men hái sòng nín yí gè tòu míng bǎo hù ké hé tiē mó fú wù!|Bảo hành chính hãng miễn phí 1 năm, hôm nay mua còn tặng ốp lưng trong suốt và dán màn hình ạ!
B|Bạn (Học viên)|真不错！请问能帮我把旧手机里的照片导过去吗？|Zhēn bú cuò! Qǐng wèn néng bāng wǒ bǎ jiù shǒu jī lǐ de zhào piàn dǎo guò qù ma?|Hay quá! Nhờ bạn chuyển giúp ảnh từ máy cũ sang được không?|Nhờ nhân viên chuyển ảnh từ điện thoại cũ sang máy mới.
A|Nhân viên (店员)|没问题，用无线传输大约十分钟就能全部传完，您先坐着喝杯水！|Méi wèn tí, yòng wú xiàn chuán shū dà yuē shí fēn zhōng jiù néng quán bù chuán wán, nín xiān zuò zhe hē bēi shuǐ!|Không vấn đề, truyền không dây khoảng 10 phút là xong hết, anh ngồi uống cốc nước đợi chút nhé!
B|Bạn (Học viên)|好的，我已经付完款了，真谢谢你的帮忙！|Hǎo de, wǒ yǐ jīng fù wán kuǎn le, zhēn xiè xie nǐ de bāng máng!|Vâng, tôi thanh toán xong rồi, cảm ơn sự giúp đỡ của bạn nhé!|Xác nhận đã thanh toán và cảm ơn.

@dlg-h2-3
B|Tiểu Mỹ (小美)|对了，我记得你特别喜欢吃甜点，蛋糕已经订好了吗？|Duì le, wǒ jì de nǐ tè bié xǐ huan chī tián diǎn, dàn gāo yǐ jīng dìng hǎo le ma?|À, mình nhớ cậu thích đồ ngọt lắm, bánh kem đặt sẵn chưa?
A|Bạn (Học viên)|订好了！我订了一个草莓奶油大蛋糕，大家肯定喜欢吃。|Dìng hǎo le! Wǒ dìng le yí gè cǎo méi nǎi yóu dà dàn gāo, dà jiā kěn dìng xǐ huan chī.|Đặt rồi! Mình đặt chiếc bánh kem dâu tây to, mọi người chắc chắn thích.|Trả lời đã đặt bánh kem vị dâu tây.
B|Tiểu Mỹ (小美)|哇，我最爱草莓蛋糕了！从地铁站出来怎么走去你家？|Wa, wǒ zuì ài cǎo méi dàn gāo le! Cóng dì tiě zhàn chū lái zěn me zǒu qù nǐ jiā?|Oa, mình mê bánh dâu nhất đấy! Ra khỏi ga tàu điện đi bộ thế nào tới nhà cậu?
A|Bạn (Học viên)|从C口出来往右拐，直走两百米就是我们小区的大门了。|Cóng C kǒu chū lái wǎng yòu guǎi, zhí zǒu liǎng bǎi mǐ jiù shì wǒ men xiǎo qū de dà mén le.|Ra cửa C rẽ phải, đi thẳng 200 mét là tới cổng khu chung cư nhà mình rồi.|Chỉ đường từ ga tàu điện về nhà.
B|Tiểu Mỹ (小美)|记住了！周六晚上我们不见不散，提前祝你快乐！|Jì zhù le! Zhōu liù wǎn shang wǒ men bú jiàn bú sàn, tí qián zhù nǐ kuài lè!|Nhớ rồi! Tối thứ Bảy không gặp không về, chúc mừng sinh nhật sớm nhé!

@dlg-h2-4
B|Bạn (Học viên)|请问大概多少天能送到河内？我可以用手机查物流吗？|Qǐng wèn dà gài duō shao tiān néng sòng dào Hé nèi? Wǒ kě yǐ yòng shǒu jī chá wù liú ma?|Xin hỏi khoảng mấy ngày tới Hà Nội ạ? Tôi có tra cứu hành trình trên điện thoại được không?|Hỏi thời gian giao tới Hà Nội và cách tra mã vận đơn.
A|Nhân viên (营业员)|一般七到十天能到，扫描收据上的二维码就能实时查物流状态。|Yì bān qī dào shí tiān néng dào, sǎo miáo shōu jù shàng de èr wéi mǎ jiù néng shí shí chá wù liú zhuàng tài.|Thường 7 đến 10 ngày là tới, quét mã QR trên biên lai là xem được hành trình tức thời.
B|Bạn (Học viên)|如果家人收件的时候不在家，快递员会联系吗？|Rú guǒ jiā rén shōu jiàn de shí hou bú zài jiā, kuài dì yuán huì lián xì ma?|Nếu lúc giao người nhà tôi không có ở nhà thì bưu tá có gọi điện không?|Hỏi cách xử lý nếu người nhận vắng mặt khi giao hàng.
A|Nhân viên (营业员)|会的，当地快递员派送前一定会按您填的电话先联系收件人。|Huì de, dāng dì kuài dì yuán pài sòng qián yí dìng huì àn nín tián de diàn huà xiān lián xì shōu jiàn rén.|Có ạ, nhân viên giao hàng bên đó trước khi phát chắc chắn gọi theo số điện thoại anh ghi.
B|Bạn (Học viên)|这就放心了，收据我收好了，谢谢你！|Zhè jiù fàng xīn le, shōu jù wǒ shōu hǎo le, xiè xie nǐ!|Thế thì yên tâm rồi, tôi giữ kỹ biên lai đây, cảm ơn bạn!|Yên tâm nhận biên lai và cảm ơn.

@dlg-h2-5
B|Bạn (Học viên)|你刚开始跑步的时候，会不会觉得很累或者腿疼？|Nǐ gāng kāi shǐ pǎo bù de shí hou, huì bu huì jué de hěn lèi huò zhě tuǐ téng?|Hồi mới bắt đầu chạy bộ, bạn có thấy mệt hay đau chân không?|Hỏi kinh nghiệm lúc mới tập chạy bộ.
A|Lão Lưu (老刘)|头几天肯定有点儿酸痛，但千万别跑太快，先慢跑十分钟再走走就行。|Tóu jǐ tiān kěn dìng yǒu diǎnr suān tòng, dàn qiān wàn bié pǎo tài kuài, xiān màn pǎo shí fēn zhōng zài zǒu zou jiù xíng.|Mấy hôm đầu chắc chắn hơi mỏi, nhưng đừng chạy nhanh quá, chạy chậm 10 phút rồi đi bộ xen kẽ là ổn.
B|Bạn (Học viên)|好的，跑完以后我们去吃一点儿清淡的早饭吧？|Hǎo de, pǎo wán yǐ hòu wǒ men qù chī yì diǎnr qīng dàn de zǎo fàn ba?|Ok, chạy xong tụi mình qua ăn chút bữa sáng thanh đạm nhé?|Rủ đồng nghiệp đi ăn sáng nhẹ sau khi chạy bộ.
A|Lão Lưu (老刘)|太同意了！运动后喝一碗热小米粥、吃个水煮蛋最有营养。|Tài tóng yì le! Yùn dòng hòu hē yì wǎn rè xiǎo mǐ zhōu, chī gè shuǐ zhǔ dàn zuì yǒu yíng yǎng.|Nhất trí! Tập xong húp bát cháo kê nóng với quả trứng luộc là đủ chất nhất.
B|Bạn (Học viên)|明早六点半我在东门树下等你，今天早点儿休息！|Míng zǎo liù diǎn bàn wǒ zài dōng mén shù xià děng nǐ, jīn tiān zǎo diǎnr xiū xi!|6 rưỡi sáng mai tôi đợi bạn dưới gốc cây cổng đông nhé, hôm nay nghỉ sớm đi!|Chốt giờ gặp và dặn nghỉ ngơi sớm.

@dlg-h2-6
B|Bạn (Học viên)|咱们买的座位离球场近吗？看球清楚吗？|Zán men mǎi de zuò wèi lí qiú chǎng jìn ma? Kàn qiú qīng chu ma?|Chỗ ngồi tụi mình mua có gần sân bóng không? Xem rõ không bạn?|Hỏi vị trí chỗ ngồi ở sân vận động.
A|Tiểu Cường (小强)|在第五排中间，视野特别好，连球员的表情都能看清！|Zài dì wǔ pái zhōng jiān, shì yě tè bié hǎo, lián qiú yuán de biǎo qíng dōu néng kàn qīng!|Ở hàng thứ năm chính giữa, tầm nhìn đẹp lắm, nhìn rõ cả biểu cảm cầu thủ luôn!
B|Bạn (Học viên)|太赞了！八十块钱我已经微信转给你了，你收一下。|Tài zàn le! Bā shí kuài qián wǒ yǐ jīng Wēi xìn zhuǎn gěi nǐ le, nǐ shōu yí xià.|Tuyệt quá! 80 tệ mình vừa chuyển WeChat cho cậu rồi đấy, nhận nhé.|Báo đã chuyển tiền vé qua WeChat.
A|Tiểu Cường (小强)|收到了！明天天气有点儿凉，记得多穿一件外套。|Shōu dào le! Míng tiān tiān qì yǒu diǎnr liáng, jì de duō chuān yí jiàn wài tào.|Nhận được rồi! Mai trời hơi se lạnh đấy, nhớ mặc thêm chiếc áo khoác nhé.
B|Bạn (Học viên)|知道啦，我还会带两瓶水和零食，明天球场见！|Zhī dào la, wǒ hái huì dài liǎng píng shuǐ hé líng shí, míng tiān qiú chǎng jiàn!|Biết rồi, mình mang thêm hai chai nước với đồ ăn vặt nữa, mai gặp ở sân nhé!|Cảm ơn lời nhắc và hẹn gặp ở sân vận động.

@dlg-h2-7
B|Lễ tân (前台)|对了，那家超市一层卖食物和日用品，二层还有服装和文具呢！|Duì le, nà jiā chāo shì yì céng mài shí wù hé rì yòng pǐn, èr céng hái yǒu fú zhuāng hé wén jù ne!|À, tầng 1 siêu thị đó bán đồ ăn và nhu yếu phẩm, tầng 2 còn bán quần áo và văn phòng phẩm nữa ạ!
A|Bạn (Học viên)|太好了，我正好想买笔记本和一双新拖鞋。请问回酒店也是坐五路吗？|Tài hǎo le, wǒ zhèng hǎo xiǎng mǎi bǐ jì běn hé yì shuāng xīn tuō xié. Qǐng wèn huí jiǔ diàn yě shì zuò wǔ lù ma?|Hay quá, tôi đang định mua sổ tay và đôi dép mới. Lúc về khách sạn cũng bắt xe số 5 à?|Hỏi tuyến xe buýt lượt về khách sạn.
B|Lễ tân (前台)|是的，在超市马路对面的站台坐五路车，三站就回到酒店门口了。|Shì de, zài chāo shì mǎ lù duì miàn de zhàn tái zuò wǔ lù chē, sān zhàn jiù huí dào jiǔ diàn mén kǒu le.|Đúng rồi ạ, sang trạm phía đối diện siêu thị bắt xe số 5, ngồi 3 bến là về ngay cổng khách sạn.
A|Bạn (Học viên)|好的，我已经拍下酒店名片了，待会儿见！|Hǎo de, wǒ yǐ jīng pāi xià jiǔ diàn míng piàn le, dài huìr jiàn!|Ok, tôi chụp lại danh thiếp khách sạn rồi, lát nữa gặp!|Nói đã lưu thông tin khách sạn phòng lạc đường.
B|Lễ tân (前台)|没问题，祝您购物愉快，有需要随时联系前台！|Méi wèn tí, zhù nín gòu wù yú kuài, yǒu xū yào suí shí lián xì qián tái!|Vâng ạ, chúc quý khách mua sắm vui vẻ, cần gì cứ gọi quầy lễ tân nhé!

@dlg-h2-8
B|Cô giáo (林老师)|不过明天十点半我还有个会议，我们大概能谈二十分钟，可以吗？|Bú guò míng tiān shí diǎn bàn wǒ hái yǒu gè huì yì, wǒ men dà gài néng tán èr shí fēn zhōng, kě yǐ ma?|Nhưng 10 giờ rưỡi mai cô có cuộc họp, mình trao đổi khoảng 20 phút được không?
A|Bạn (Học viên)|二十分钟足够了！我今晚先发电子版作文给您看，省点儿时间。|Èr shí fēn zhōng zú gòu le! Wǒ jīn wǎn xiān fā diàn zǐ bǎn zuò wén gěi nín kàn, shěng diǎnr shí jiān.|20 phút đủ rồi ạ! Tối nay em gửi bản điện tử bài văn cho cô xem trước để tiết kiệm thời gian nhé.|Đề xuất gửi trước bản mềm để buổi gặp hiệu quả hơn.
B|Cô giáo (林老师)|你想得真周到！那我先看一遍，明天直接帮你改最重要的地方。|Nǐ xiǎng de zhēn zhōu dào! Nà wǒ xiān kàn yí biàn, míng tiān zhí jiē bāng nǐ gǎi zuì zhòng yào de dì fang.|Em nghĩ chu đáo quá! Vậy cô đọc trước một lượt, mai sửa thẳng chỗ trọng tâm cho em.
A|Bạn (Học viên)|麻烦林老师了，请问需要给您带杯咖啡过去吗？|Má fan Lín lǎo shī le, qǐng wèn xū yào gěi nín dài bēi kā fēi guò qù ma?|Làm phiền cô Lâm quá, mai em mua mời cô ly cà phê nhé ạ?|Lễ phép hỏi có cần mang nước/cà phê giúp cô không.
B|Cô giáo (林老师)|不用客气啦，老师办公室有热茶，你把精力放在学习上就好！|Bú yòng kè qi la, lǎo shī bàn gōng shì yǒu rè chá, nǐ bǎ jīng lì fàng zài xué xí shàng jiù hǎo!|Không cần khách sáo đâu, văn phòng cô có trà nóng rồi, em cứ tập trung vào việc học là tốt!

@dlg-h2-9
B|Bạn (Học viên)|如果我不小心把书弄丢了，应该怎么办？|Rú guǒ wǒ bù xiǎo xīn bǎ shū nòng diū le, yīng gāi zěn me bàn?|Nếu tôi lỡ làm mất sách thì phải giải quyết thế nào ạ?|Hỏi quy định xử lý nếu lỡ làm mất sách thư viện.
A|Thủ thư (管理员)|如果真的找不到，可以买一本同版本的新书来赔，或者按原价赔偿。|Rú guǒ zhēn de zhǎo bu dào, kě yǐ mǎi yì běn tóng bǎn běn de xīn shū lái péi, huò zhě àn yuán jià péi cháng.|Nếu thật sự không tìm được thì mua một quyển mới cùng phiên bản đền hoặc bồi thường theo giá bìa.
B|Bạn (Học viên)|明白了，我会好好爱护这两本书的。请问三楼可以自习吗？|Míng bai le, wǒ huì hǎo hǎo ài hù zhè liǎng běn shū de. Qǐng wèn sān lóu kě yǐ zì xí ma?|Tôi hiểu rồi, tôi sẽ giữ gìn hai quyển này cẩn thận. Cho hỏi tầng 3 có tự học được không ạ?|Cam kết giữ gìn sách và hỏi khu vực tự học.
A|Thủ thư (管理员)|可以的，三楼和四楼都是安静自习区，插座和空调都很充足。|Kě yǐ de, sān lóu hé sì lóu dōu shì ān jìng zì xí qū, chā zuò hé kōng tiáo dōu hěn chōng zú.|Được chứ, tầng 3 và tầng 4 đều là khu tự học yên tĩnh, đầy đủ ổ điện và điều hòa.
B|Bạn (Học viên)|太好了，那我现在拿着书上去看一会儿！|Tài hǎo le, nà wǒ xiàn zài ná zhe shū shàng qù kàn yí huìr!|Tuyệt quá, vậy tôi mang sách lên đó đọc một lát đây!|Cảm ơn thủ thư và lên phòng tự học.

@dlg-h2-10
B|Bạn (Học viên)|请问你们最拿手的招牌菜是什么？能先提前点两个吗？|Qǐng wèn nǐ men zuì ná shǒu de zhāo pái cài shì shén me? Néng xiān tí qián diǎn liǎng gè ma?|Xin hỏi món tủ nổi tiếng nhất bên mình là gì? Tôi đặt trước hai món được không?|Hỏi món đặc sản nổi tiếng và đặt trước món ăn.
A|Lễ tân nhà hàng (服务员)|京味烤鸭和老北京炸酱面最受欢迎，烤鸭需要提前烤四十分钟，我先给您备好吧？|Jīng wèi kǎo yā hé lǎo Běi jīng zhá jiàng miàn zuì shòu huān yíng, kǎo yā xū yào tí qián kǎo sì shí fēn zhōng, wǒ xiān gěi nín bèi hǎo ba?|Vịt quay Kinh Vị và mì tương đen Bắc Kinh được ưa chuộng nhất; vịt quay cần quay trước 40 phút, để em đặt sẵn cho anh nhé?
B|Bạn (Học viên)|好啊，帮我留一只烤鸭，别的菜等明天朋友到了再点。|Hǎo a, bāng wǒ liú yì zhī kǎo yā, bié de cài děng míng tiān péng you dào le zài diǎn.|Được đấy, giữ giúp tôi một con vịt quay, các món khác đợi mai bạn tới rồi gọi sau.|Đặt trước một con vịt quay và hẹn các món còn lại gọi tại bàn.
A|Lễ tân nhà hàng (服务员)|好的阮先生，已备注六点半上烤鸭！餐厅地下车库可以免费停车两小时。|Hǎo de Ruǎn xiān sheng, yǐ bèi zhù liù diǎn bàn shàng kǎo yā! Cān tīng dì xià chē kù kě yǐ miǎn fèi tíng chē liǎng xiǎo shí.|Vâng anh Nguyễn, em ghi chú 6 rưỡi lên món vịt quay! Hầm xe nhà hàng miễn phí đỗ 2 tiếng ạ.
B|Bạn (Học viên)|服务真周到，明天晚上见！|Fú wù zhēn zhōu dào, míng tiān wǎn shang jiàn!|Dịch vụ chu đáo quá, hẹn tối mai nhé!|Khen dịch vụ và hẹn tối mai.

@dlg-h2-11
B|Tiểu Lệ (小丽)|对了，老师早上说今天要收练习册，你写完了吗？|Duì le, lǎo shī zǎo shang shuō jīn tiān yào shōu liàn xí cè, nǐ xiě wán le ma?|À, sáng nay thầy bảo thu vở bài tập đấy, cậu làm xong chưa?
A|Bạn (Học viên)|写完了！正好把那本蓝词典和练习册一起放进包里。|Xiě wán le! Zhèng hǎo bǎ nà běn lán cí diǎn hé liàn xí cè yì qǐ fàng jìn bāo lǐ.|Xong rồi! Tiện thể lấy từ điển xanh xong bỏ chung vở bài tập vào cặp luôn.|Nói đã làm xong bài tập và sẽ cất gọn chung đồ.
B|Tiểu Lệ (小丽)|太棒了！那我去一楼教室占两个前排座位等你回来哈。|Tài bàng le! Nà wǒ qù yī lóu jiào shì zhàn liǎng gè qián pái zuò wèi děng nǐ huí lái ha.|Tuyệt! Thế mình xuống lớp tầng 1 giữ hai chỗ bàn đầu đợi cậu quay lại nhé.
A|Bạn (Học viên)|谢谢小丽！拿完词典我顺便买两瓶水带给你。|Xiè xie Xiǎo Lì! Ná wán cí diǎn wǒ shùn biàn mǎi liǎng píng shuǐ dài gěi nǐ.|Cảm ơn Tiểu Lệ! Lấy xong từ điển mình tiện mua hai chai nước mang xuống cho cậu.|Cảm ơn bạn và đề nghị mua nước cho bạn.
B|Tiểu Lệ (小丽)|真够意思，那待会儿教室见！|Zhēn gòu yì si, nà dài huìr jiào shì jiàn!|Tốt bụng quá, lát nữa gặp ở lớp nhé!

@dlg-ext-4
B|Bạn (Học viên)|水温刚刚好！请问剪短一点儿加上洗吹一共多少钱？|Shuǐ wēn gāng gāng hǎo! Qǐng wèn jiǎn duǎn yì diǎnr jiā shàng xǐ chuī yí gòng duō shao qián?|Nước ấm vừa đẹp rồi! Xin hỏi cắt ngắn chút kèm gội sấy tổng hết bao nhiêu ạ?|Khen nước vừa ấm và hỏi giá trọn gói cắt gội sấy.
A|Thợ cắt tóc (理发师)|我们学生洗剪吹套餐一共四十五元，还免费修剪刘海和鬓角！|Wǒ men xué sheng xǐ jiǎn chuī tào cān yí gòng sì shí wǔ yuán, hái miǎn fèi xiū jiǎn liú hǎi hé bìn jiǎo!|Combo sinh viên gội cắt sấy bên em 45 tệ ạ, còn tỉa miễn phí tóc mái với mai nữa!
B|Bạn (Học viên)|价格挺实惠的！前面刘海不要剪太短，留到眉毛上面一点就行。|Jià gé tǐng shí huì de! Qián miàn liú hǎi bú yào jiǎn tài duǎn, liú dào méi mao shàng miàn yì diǎn jiù xíng.|Giá phải chăng quá! Phần mái phía trước đừng cắt ngắn quá, để ngang trên lông mày chút là được.|Nhận xét giá hợp lý và dặn độ dài tóc mái mong muốn.
A|Thợ cắt tóc (理发师)|明白！保证剪得精神又自然，您看这样满意吗？|Míng bai! Bǎo zhèng jiǎn de jīng shén yòu zì rán, nín kàn zhè yàng mǎn yì ma?|Em hiểu rồi! Bảo đảm cắt trông gọn gàng tự nhiên, bạn nhìn thế này ưng ý chưa ạ?
B|Bạn (Học viên)|很整齐很凉快，我扫码付四十五块啦，谢谢师傅！|Hěn zhěng qí hěn liáng kuai, wǒ sǎo mǎ fù sì shí wǔ kuài la, xiè xie shī fu!|Gọn gàng và mát mẻ lắm, tôi quét mã trả 45 tệ rồi nhé, cảm ơn anh thợ!|Khen kiểu tóc mới, báo đã thanh toán và cảm ơn.

@dlg-ext-5
B|Bạn (Học viên)|在手机上怎么续借？用扫书背后的条形码吗？|Zài shǒu jī shàng zěn me xù jiè? Yòng sǎo shū bèi hòu de tiáo xíng mǎ ma?|Gia hạn trên điện thoại thế nào ạ? Có cần quét mã vạch sau gáy sách không?|Hỏi thao tác gia hạn sách trên điện thoại.
A|Thủ thư (管理员)|不用扫码，打开学校图书馆微信公众号点“我的借阅”，点一下续借按钮就行！|Bú yòng sǎo mǎ, dǎ kāi xué xiào tú shū guǎn Wēi xìn gōng zhòng hào diǎn wǒ de jiè yuè, diǎn yí xià xù jiè àn niǔ jiù xíng!|Không cần quét đâu, mở tài khoản WeChat thư viện trường bấm vào "Sách đang mượn" rồi chọn nút gia hạn là xong!
B|Bạn (Học viên)|真方便！对了，周末图书馆几点开门？|Zhēn fāng biàn! Duì le, zhōu mò tú shū guǎn jǐ diǎn kāi mén?|Tiện thật! À, cuối tuần thư viện mở cửa từ mấy giờ ạ?|Hỏi giờ mở cửa thư viện vào cuối tuần.
A|Thủ thư (管理员)|周末上午八点半开门，一直开到晚上十点。|Zhōu mò shàng wǔ bā diǎn bàn kāi mén, yì zhí kāi dào wǎn shang shí diǎn.|Cuối tuần 8 giờ rưỡi sáng mở cửa, mở liên tục tới 10 giờ tối ạ.
B|Bạn (Học viên)|记住了，周末我再来上自习，谢谢您！|Jì zhù le, zhōu mò wǒ zài lái shàng zì xí, xiè xie nín!|Em nhớ rồi, cuối tuần em lại qua tự học, cảm ơn cô ạ!|Cảm ơn thủ thư.

@dlg-ext-6
B|Bạn (Học viên)|谢谢大家！来，一人一块蛋糕，今天别客气！|Xiè xie dà jiā! Lái, yì rén yí kuài dàn gāo, jīn tiān bié kè qi!|Cảm ơn mọi người! Nào, mỗi người một miếng bánh kem, hôm nay đừng khách sáo nhé!|Cảm ơn bạn bè và chia bánh kem cho mọi người.
A|Bạn cùng phòng (小强)|哇，这草莓蛋糕太香了！我们今天还买了一箱水果和果汁庆祝呢。|Wa, zhè cǎo méi dàn gāo tài xiāng le! Wǒ men jīn tiān hái mǎi le yì xiāng shuǐ guǒ hé guǒ zhī qìng zhù ne.|Oa, bánh kem dâu thơm quá! Hôm nay bọn mình còn mua cả thùng hoa quả với nước ép ăn mừng nữa đấy.
B|Bạn (Học viên)|大家买这么多东西干嘛，太破费了！|Dà jiā mǎi zhème duō dōng xi gàn ma, tài pò fèi le!|Mọi người mua nhiều đồ thế làm gì, tốn kém quá!|Trách yêu bạn bè tốn kém mua quà.
A|Bạn cùng phòng (小强)|一年才一次生日嘛！快把礼物拆开看看喜不喜欢？|Yì nián cái yí cì shēng rì ma! Kuài bǎ lǐ wù chāi kāi kàn kan xǐ bu xǐ huan?|Cả năm mới có một ngày sinh nhật mà! Mau mở quà xem có thích không đi?
B|Bạn (Học viên)|是我找了很久的那本汉语词典！太感谢大家了！|Shì wǒ zhǎo le hěn jiǔ de nà běn Hàn yǔ cí diǎn! Tài gǎn xiè dà jiā le!|Đúng quyển từ điển tiếng Trung mình tìm mãi! Cảm ơn mọi người nhiều lắm!|Bày tỏ xúc động khi nhận đúng món quà mình thích.

@dlg-h2-15
B|Bạn (Học viên)|那双运动鞋好看吗？我刚好缺一双跑步鞋！|Nà shuāng yùn dòng xié hǎo kàn ma? Wǒ gāng hǎo quē yì shuāng pǎo bù xié!|Đôi giày thể thao đó đẹp không? Mình đang thiếu đôi giày chạy bộ!|Hỏi thăm mẫu giày giảm giá và nói đang cần mua giày chạy bộ.
A|Bạn cùng phòng (小强)|款式特别清爽，而且店里写着满三百还能再减五十块！|Kuǎn shì tè bié qīng shuǎng, ér qiě diàn lǐ xiě zhe mǎn sān bǎi hái néng zài jiǎn wǔ shí kuài!|Kiểu dáng mát mẻ trẻ trung lắm, cửa hàng còn ghi hóa đơn từ 300 tệ giảm tiếp 50 tệ!
B|Bạn (Học viên)|太划算了！你买外套加上我买鞋子，刚好能凑满三百。|Tài huá suàn le! Nǐ mǎi wài tào jiā shàng wǒ mǎi xié zi, gāng hǎo néng còu mǎn sān bǎi.|Hời quá! Cậu mua áo khoác gộp với mình mua giày vừa khéo đủ 300 tệ.|Đề xuất ghép đơn cùng bạn để được giảm thêm 50 tệ.
A|Bạn cùng phòng (小强)|聪明！我们各自试好尺码以后就拿去收银台一起结账。|Cōng ming! Wǒ men gè zì shì hǎo chǐ mǎ yǐ hòu jiù ná qù shōu yín tái yì qǐ jié zhàng.|Thông minh đấy! Mình thử xong cỡ rồi mang ra quầy thanh toán chung nhé.
B|Bạn (Học viên)|走吧，买完正好去楼下吃拉面！|Zǒu ba, mǎi wán zhèng hǎo qù lóu xià chī lā miàn!|Đi thôi, mua xong tiện xuống tầng dưới ăn mì kéo sợi luôn!|Đồng ý và rủ đi ăn mì sau khi mua xong.

@dlg-h2-16
B|Bạn (Học viên)|其实刚开始我也很害怕摔倒，不过教练教得特别耐心！|Qí shí gāng kāi shǐ wǒ yě hěn hài pà shuāi dǎo, bú guò jiào liàn jiāo de tè bié nài xīn!|Thật ra lúc đầu mình cũng sợ ngã lắm, nhưng huấn luyện viên dạy kiên nhẫn cực kỳ!|Chia sẻ cảm giác ban đầu và khen huấn luyện viên tận tâm.
A|Bạn học (丽莎)|你租雪具和请教练一共花了多少钱？贵不贵？|Nǐ zū xuě jù hé qǐng jiào liàn yí gòng huā le duō shao qián? Guì bu guì?|Cậu thuê đồ trượt tuyết với thuê thầy hết tổng bao nhiêu? Có đắt không?
B|Bạn (Học viên)|平时去比周末便宜很多，两个人分摊教练费一共才三百多块。|Píng shí qù bǐ zhōu mò pián yi hěn duō, liǎng gè rén fēn tān jiào liàn fèi yí gòng cái sān bǎi duō kuài.|Đi ngày thường rẻ hơn cuối tuần nhiều, hai người chia tiền thuê thầy hết hơn 300 tệ thôi.|So sánh giá ngày thường với cuối tuần và báo chi phí.
A|Bạn học (丽莎)|比我想象中便宜多了！滑完雪你们还去泡温泉了吗？|Bǐ wǒ xiǎng xiàng zhōng pián yi duō le! Huá wán xuě nǐ men hái qù pào wēn quán le ma?|Rẻ hơn mình tưởng nhiều! Trượt tuyết xong tụi cậu có đi tắm suối nước nóng không?
B|Bạn (Học viên)|去了！外面冰天雪地，泡在温泉里别提多舒服了，明年一起去！|Qù le! Wài miàn bīng tiān xuě dì, pào zài wēn quán lǐ bié tí duō shū fu le, míng nián yì qǐ qù!|Có chứ! Ngoài trời tuyết phủ mà ngâm mình trong suối nóng sướng không tả nổi, năm sau đi cùng nhé!|Kể trải nghiệm tắm suối nóng và hẹn năm sau đi chung.

@dlg-h2-17
B|Bạn thân (小伟)|放心，我坐地铁过去很快，二十分钟后就能在餐厅门口见！|Fàng xīn, wǒ zuò dì tiě guò qù hěn kuài, èr shí fēn zhōng hòu jiù néng zài cān tīng mén kǒu jiàn!|Yên tâm, mình đi tàu điện qua nhanh lắm, 20 phút nữa gặp ở cửa quán!|Trấn an bạn và hẹn 20 phút nữa có mặt.
A|Bạn thân (小伟)|没关系，我已经先找了个安静的包间坐下了，顺便帮我们要了一壶热菊花茶。|Méi guān xi, wǒ yǐ jīng xiān zhǎo le gè ān jìng de bāo jiān zuò xià le, shùn biàn bāng wǒ men yào le yì hú rè jú huā chá.|Không sao đâu, mình kiếm được chỗ ngồi yên tĩnh rồi, gọi sẵn ấm trà hoa cúc nóng.
B|Bạn (Học viên)|还是你想得周到！最近我加班太忙了，好久没好好聊天了。|Hái shi nǐ xiǎng de zhōu dào! Zuì jìn wǒ jiā bān tài máng le, hǎo jiǔ méi hǎo hǎo liáo tiān le.|Cậu lúc nào cũng chu đáo thế! Dạo này mình tăng ca bận quá, lâu rồi chưa hàn huyên tử tế.|Khen bạn chu đáo và tâm sự dạo này bận tăng ca.
A|Bạn thân (小伟)|今天菜我请客，就当作庆祝你项目顺利上线，放开点菜别客气！|Jīn tiān cài wǒ qǐng kè, jiù dàng zuò qìng zhù nǐ xiàng mù shùn lì shàng xiàn, fàng kāi diǎn cài bié kè qi!|Hôm nay mình mời, coi như ăn mừng dự án của cậu chạy ổn định, cứ gọi thoải mái nhé!
B|Bạn (Học viên)|那我就不客气了，我刚出地铁口，马上到！|Nà wǒ jiù bú kè qi le, wǒ gāng chū dì tiě kǒu, mǎ shàng dào!|Thế thì mình không khách sáo đâu, mình vừa ra khỏi ga tàu điện, tới ngay đây!|Báo đã ra khỏi ga tàu điện và sắp tới.

@dlg-h2-18
B|Bạn (Học viên)|太好了！请问办一张三个月的季度卡多少钱？需要带证件吗？|Tài hǎo le! Qǐng wèn bàn yì zhāng sān gè yuè de jì dù kǎ duō shao qián? Xū yào dài zhèng jiàn ma?|Hay quá! Xin hỏi làm thẻ quý 3 tháng bao nhiêu tiền? Có cần mang giấy tờ gì không?|Hỏi giá thẻ tập 3 tháng và giấy tờ cần thiết.
A|Nhân viên tư vấn (顾问)|季度卡九百块钱，只要带上护照或学生证就能办理，今天还可以送两条毛巾。|Jì dù kǎ jiǔ bǎi kuài qián, zhǐ yào dài shàng hù zhào huò xué sheng zhèng jiù néng bàn lǐ, jīn tiān hái kě yǐ sòng liǎng tiáo máo jīn.|Thẻ quý 900 tệ ạ, chỉ cần mang hộ chiếu hoặc thẻ sinh viên là đăng ký được, hôm nay còn tặng hai khăn tập nữa.
B|Bạn (Học viên)|健身房里有洗澡的地方和储物柜吗？|Jiàn shēn fáng lǐ yǒu xǐ zǎo de dì fang hé chǔ wù guì ma?|Trong phòng gym có chỗ tắm và tủ đựng đồ không ạ?|Hỏi về tiện ích phòng tắm và tủ đồ.
A|Nhân viên tư vấn (顾问)|都有的，二十四小时供应热水，储物柜也是免费刷手环使用。|Dōu yǒu de, èr shí sì xiǎo shí gōng yìng rè shuǐ, chǔ wù guì yě shì miǎn fèi shuā shǒu huán shǐ yòng.|Có đủ hết ạ, nước nóng 24/24, tủ đồ quẹt vòng tay miễn phí ạ.
B|Bạn (Học viên)|真方便！我明天带学生证来办季度卡，先谢谢你！|Zhēn fāng biàn! Wǒ míng tiān dài xué sheng zhèng lái bàn jì dù kǎ, xiān xiè xie nǐ!|Tiện quá! Mai tôi mang thẻ sinh viên qua làm thẻ quý nhé, cảm ơn bạn trước!|Hẹn ngày mai mang giấy tờ qua đăng ký.

@dlg-h2-19
B|Bạn (Học viên)|纸放好了！李姐，我想打印双面的文件，在电脑上点哪里？|Zhǐ fàng hǎo le! Lǐ jiě, wǒ xiǎng dǎ yìn shuāng miàn de wén jiàn, zài diàn nǎo shàng diǎn nǎ lǐ?|Xếp giấy xong rồi ạ! Chị Lý ơi, em muốn in hai mặt thì trên máy tính bấm chỗ nào ạ?|Hỏi cách chọn chế độ in hai mặt trên máy tính.
A|Đồng nghiệp (李姐)|点“打印设置”里面的“双面打印”，记得选长边翻转，这样页码顺序才不会倒！|Diǎn dǎ yìn shè zhì lǐ miàn de shuāng miàn dǎ yìn, jì de xuǎn cháng biān fān zhuǎn, zhè yàng yè mǎ shùn xù cái bú huì dào!|Bấm vào "in hai mặt" trong cài đặt in, nhớ chọn lật cạnh dài thì thứ tự trang mới không bị ngược nhé!
B|Bạn (Học viên)|打出来了！好清楚啊，刚才要是没问您我肯定出错。|Dǎ chū lái le! Hǎo qīng chu a, gāng cái yào shi méi wèn nín wǒ kěn dìng chū cuò.|In ra rồi ạ! Rõ nét quá, nãy không hỏi chị chắc em bấm nhầm mất.|Báo đã in thành công và cảm ơn chị đồng nghiệp.
A|Đồng nghiệp (李姐)|别客气，这机器偶尔会卡纸，如果屏幕亮红灯直接叫我一声就好。|Bié kè qi, zhè jī qì ǒu ěr huì kǎ zhǐ, rú guǒ píng mù liàng hóng dēng zhí jiē jiào wǒ yì shēng jiù hǎo.|Đừng ngại, máy này thi thoảng kẹt giấy, thấy đèn đỏ cứ gọi chị một tiếng nhé.
B|Bạn (Học viên)|记住了李姐！下午茶我请您喝杯冰奶茶！|Jì zhù le Lǐ jiě! Xià wǔ chá wǒ qǐng nín hē bēi bīng nǎi chá!|Em nhớ rồi chị Lý! Chiều nay em mời chị ly trà sữa mát nhé!|Vui vẻ mời chị đồng nghiệp trà sữa cảm ơn.

@dlg-h2-20
B|Bạn (Học viên)|谢谢提醒！请问这副新眼镜如果戴着有点儿松，以后能免费调整吗？|Xiè xie tí xǐng! Qǐng wèn zhè fù xīn yǎn jìng rú guǒ dài zhe yǒu diǎnr sōng, yǐ hòu néng miǎn fèi tiáo zhěng ma?|Cảm ơn lời nhắc! Cho hỏi kính mới nếu đeo hơi lỏng thì sau này chỉnh miễn phí được không ạ?|Hỏi dịch vụ chỉnh gọng kính và bảo dưỡng sau mua.
A|Nhân viên tiệm kính (店员)|当然可以，我们全国所有分店都可以终身免费清洗和调整镜架！|Dāng rán kě yǐ, wǒ men quán guó suǒ yǒu fēn diàn dōu kě yǐ zhōng shēn miǎn fèi qīng xǐ hé tiáo zhěng jìng jià!|Tất nhiên được ạ, mọi chi nhánh toàn quốc đều vệ sinh và nắn gọng miễn phí trọn đời!
B|Bạn (Học viên)|服务真好！那我先去对面吃个午饭，两点半过来取眼镜。|Fú wù zhēn hǎo! Nà wǒ xiān qù duì miàn chī gè wǔ fàn, liǎng diǎn bàn guò lái qǔ yǎn jìng.|Dịch vụ tốt quá! Vậy tôi sang đối diện ăn trưa trước, 2 rưỡi quay lại lấy kính nhé.|Báo thời gian quay lại nhận kính.
A|Nhân viên tiệm kính (店员)|好的，配好后我还会先给您发一条短信提醒，您慢走！|Hǎo de, pèi hǎo hòu wǒ hái huì xiān gěi nín fā yì tiáo duǎn xìn tí xǐng, nín màn zǒu!|Vâng ạ, làm xong em sẽ nhắn tin SMS báo trước, bạn đi cẩn thận nhé!
B|Bạn (Học viên)|好，麻烦你们仔细帮我检查一下度数，一会儿见！|Hǎo, má fan nǐ men zǐ xì bāng wǒ jiǎn chá yí xià dù shù, yì huìr jiàn!|Vâng, phiền bên mình kiểm tra kỹ độ cận giúp tôi nhé, lát nữa gặp!|Nhờ kiểm tra kỹ độ kính và chào tạm biệt.

@dlg-h2-21
B|Bạn (Học viên)|阿哲，蛋糕上的蜡烛和打火机你买好了吗？|Ā Zhé, dàn gāo shàng de là zhú hé dǎ huǒ jī nǐ mǎi hǎo le ma?|A Triết, nến trên bánh kem với bật lửa cậu mua sẵn chưa?|Kiểm tra lại nến và bật lửa chuẩn bị tiệc bất ngờ.
A|Bạn (阿哲)|买好啦！我还准备了一束她最喜欢的黄色向日葵放在桌子中间。|Mǎi hǎo la! Wǒ hái zhǔn bèi le yí shù tā zuì xǐ huan de huáng sè xiàng rì kuí fàng zài zhuō zi zhōng jiān.|Mua rồi! Mình còn chuẩn bị bó hoa hướng dương vàng cô ấy thích nhất đặt giữa bàn rồi.
B|Bạn (Học viên)|你考虑得真细心！谁负责去校门口接她过来？|Nǐ kǎo lǜ de zhēn xì xīn! Shéi fù zé qù xiào mén kǒu jiē tā guò lái?|Cậu nghĩ chu đáo thật! Ai phụ trách ra cổng trường đón cô ấy qua đây?|Hỏi người phụ trách đón nhân vật chính tới điểm hẹn.
A|Bạn (阿哲)|小丽已经去接她了，刚才发消息说还有五分钟就上电梯！|Xiǎo Lì yǐ jīng qù jiē tā le, gāng cái fā xiāo xi shuō hái yǒu wǔ fēn zhōng jiù shàng diàn tī!|Tiểu Lệ đi đón rồi, vừa nhắn tin bảo 5 phút nữa lên thang máy đấy!
B|Bạn (Học viên)|快把灯关掉，大家站好准备拍照！|Kuài bǎ dēng guān diào, dà jiā zhàn hǎo zhǔn bèi pāi zhào!|Mau tắt đèn đi, mọi người đứng vào vị trí chuẩn bị chụp ảnh nào!|Nhắc mọi người tắt đèn chuẩn bị tạo bất ngờ.

@dlg-h2-22
B|Bạn (Học viên)|请问那家派出所下午有人上班吗？需要带护照吗？|Qǐng wèn nà jiā pài chū suǒ xià wǔ yǒu rén shàng bān ma? Xū yào dài hù zhào ma?|Xin hỏi đồn công an đó buổi chiều có người trực không? Có cần mang hộ chiếu không ạ?|Hỏi giờ trực và giấy tờ cần mang để nhận lại ví.
A|Bảo vệ công viên (保安)|派出所二十四小时都有民警值班！你把护照或者学生证带在身上核对一下就行。|Pài chū suǒ èr shí sì xiǎo shí dōu yǒu mín jǐng zhí bān! Nǐ bǎ hù zhào huò zhě xué sheng zhèng dài zài shēn shàng hé duì yí xià jiù xíng.|Đồn công an có cán bộ trực 24/24! Bạn mang hộ chiếu hoặc thẻ sinh viên đối chiếu là được.
B|Bạn (Học viên)|太好了，幸好刚才手机里的证件照片也能先用。|Tài hǎo le, xìng hǎo gāng cái shǒu jī lǐ de zhèng jiàn zhào piàn yě néng xiān yòng.|May quá, may mà ảnh giấy tờ trong điện thoại cũng dùng đối chiếu tạm được.|Thở phào nhẹ nhõm và chuẩn bị đi nhận ví.
A|Bảo vệ công viên (保安)|快去吧，刚才那位捡到钱包的好心大姐还在里面等失主呢！|Kuài qù ba, gāng cái nà wèi jiǎn dào qián bāo de hǎo xīn dà jiě hái zài lǐ miàn děng shī zhǔ ne!|Mau đi đi, chị tốt bụng nhặt được ví lúc nãy vẫn đang chờ chủ nhân ở trong đấy!
B|Bạn (Học viên)|我一定好好谢谢那位大姐，也谢谢叔叔帮忙！|Wǒ yí dìng hǎo hǎo xiè xie nà wèi dà jiě, yě xiè xie shū shu bāng máng!|Cháu nhất định cảm ơn chị ấy thật nhiều, cũng cảm ơn chú bảo vệ đã giúp đỡ!|Cảm ơn bác bảo vệ và chạy đi nhận ví.

@dlg-h2-23
B|Bạn (Học viên)|谢谢你的理解！不用送酸奶了，只要菜赶紧做好就行。|Xiè xie nǐ de lǐ jiě! Bú yòng sòng suān nǎi le, zhǐ yào cài gǎn jǐn zuò hǎo jiù xíng.|Cảm ơn bạn đã thông cảm! Không cần tặng sữa chua đâu, chỉ cần món làm nhanh giúp mình là được.|Từ chối khéo quà tặng kèm và mong món sớm lên.
A|Nhân viên (服务员)|您太客气了，那道错上的青菜我们也免费送给您吃，算店里的一点儿心意。|Nín tài kè qi le, nà dào cuò shàng de qīng cài wǒ men yě miǎn fèi sòng gěi nín chī, suàn diàn lǐ de yì diǎnr xīn yì.|Anh khách sáo quá, đĩa rau mang nhầm kia quán cũng biếu anh dùng luôn, chút tấm lòng bên em ạ.
B|Bạn (Học viên)|谢谢！顺便帮我们加两双筷子和几张纸巾吧。|Xiè xie! Shùn biàn bāng wǒ men jiā liǎng shuāng kuài zi hé jǐ zhāng zhǐ jīn ba.|Cảm ơn! Tiện thể cho tụi mình thêm hai đôi đũa và mấy tờ giấy ăn nhé.|Cảm ơn và xin thêm đũa, giấy ăn.
A|Nhân viên (服务员)|马上拿过来！还有五分钟您的西红柿鸡蛋面就出锅了。|Mǎ shàng ná guò lái! Hái yǒu wǔ fēn zhōng nín de xī hóng shì jī dàn miàn jiù chū guō le.|Mang ra ngay đây ạ! 5 phút nữa bát mì trứng cà chua của anh ra lò rồi.
B|Bạn (Học viên)|好的，辛苦你啦，吃完我们直接在桌上扫码结账！|Hǎo de, xīn kǔ nǐ la, chī wán wǒ men zhí jiē zài zhuō shàng sǎo mǎ jié zhàng!|Ok, vất vả cho bạn rồi, ăn xong tụi mình quét mã tại bàn luôn!|Cảm ơn phục vụ.

@dlg-h2-24
B|Bạn (Học viên)|陈明，这三年你还是住老房子吗？工作变动大不大？|Chén Míng, zhè sān nián nǐ hái shi zhù lǎo fáng zi ma? Gōng zuò biàn dòng dà bu dà?|Trần Minh, ba năm nay cậu vẫn ở nhà cũ à? Công việc thay đổi nhiều không?|Hỏi thăm chỗ ở và công việc của bạn cũ trong ba năm qua.
A|Bạn cũ (陈明)|我去年搬到地铁五号线旁边的新小区了，工作也换到了离家更近的公司。|Wǒ qù nián bān dào dì tiě wǔ hào xiàn páng biān de xīn xiǎo qū le, gōng zuò yě huàn dào le lí jiā gèng jìn de gōng sī.|Năm ngoái mình chuyển sang khu mới cạnh tuyến tàu số 5 rồi, công việc cũng đổi sang công ty gần nhà hơn.
B|Bạn (Học viên)|难怪！路修宽了，房子也更漂亮，城市真的越来越现代了。|Nán guài! Lù xiū kuān le, fáng zi yě gèng piào liang, chéng shì zhēn de yuè lái yuè xiàn dài le.|Thảo nào! Đường mở rộng ra, nhà cửa cũng khang trang hơn, thành phố ngày càng hiện đại thật.|Cảm thán sự phát triển hiện đại của thành phố.
A|Bạn cũ (陈明)|是啊！不过那家我们大学时最爱去吃的小面馆居然还在老街角！|Shì a! Bú guò nà jiā wǒ men dà xué shí zuì ài qù chī de xiǎo miàn guǎn jū rán hái zài lǎo jiē jiǎo!|Đúng thế! Nhưng quán mì nhỏ tụi mình mê nhất hồi đại học lại vẫn mở ngay góc phố cũ đấy!
B|Bạn (Học viên)|太惊喜了！那今天晚上咱们一定要去那家面馆再吃一碗！|Tài jīng xǐ le! Nà jīn tiān wǎn shang zán men yí dìng yào qù nà jiā miàn guǎn zài chī yì wǎn!|Bất ngờ quá! Vậy tối nay tụi mình nhất định ghé quán mì đó ăn lại một bát mới được!|Hào hứng hẹn tối nay đi thăm lại quán cũ.

@dlg-h2-25
B|Bạn (Học viên)|太好了！学校旁边那个室内羽毛球馆条件不错，晚上也开着灯。|Tài hǎo le! Xué xiào páng biān nà gè shì nèi yǔ máo qiú guǎn tiáo jiàn bú cuò, wǎn shang yě kāi zhe dēng.|Hay quá! Nhà thi đấu cầu lông trong nhà cạnh trường tốt lắm, buổi tối vẫn bật đèn.|Giới thiệu sân cầu lông gần trường cho bạn.
A|Bạn học (芳芳)|需要提前在手机上订场地吗？我有两支旧球拍，但好像没有羽毛球了。|Xū yào tí qián zài shǒu jī shàng dìng chǎng dì ma? Wǒ yǒu liǎng zhī jiù qiú pāi, dàn hǎo xiàng méi yǒu yǔ máo qiú le.|Có cần đặt sân trước trên điện thoại không? Mình có hai cây vợt cũ nhưng hình như hết cầu rồi.
B|Bạn (Học viên)|我今晚用手机订晚上七点到八点的场地，再去买一筒新球带来。|Wǒ jīn wǎn yòng shǒu jī dìng wǎn shang qī diǎn dào bā diǎn de chǎng dì, zài qù mǎi yì tǒng xīn qiú dài lái.|Tối nay mình đặt sân từ 7 đến 8 giờ tối, rồi mua thêm một ống cầu mới mang tới.|Nhận đặt sân và mua cầu lông mới.
A|Bạn học (芳芳)|真靠谱！对了，打完球别立刻喝冰水，我们带两瓶温水去吧。|Zhēn kào pǔ! Duì le, dǎ wán qiú bié lì kè hē bīng shuǐ, wǒ men dài liǎng píng wēn shuǐ qù ba.|Chuẩn quá! À, đánh cầu xong đừng uống nước đá ngay, tụi mình mang hai chai nước ấm đi nhé.
B|Bạn (Học viên)|好主意，明天傍晚六点五十在球馆门口见！|Hǎo zhǔ yì, míng tiān bàng wǎn liù diǎn wǔ shí zài qiú guǎn mén kǒu jiàn!|Ý hay, 6 giờ 50 chiều mai gặp ở cổng nhà thi đấu nhé!|Hẹn giờ tập trung ngày mai.

@dlg-h2-26
B|Bạn (Học viên)|谢谢阿姨！进门后桌子上就有我的学生证和护照，我马上拿出来给您看！|Xiè xie ā yí! Jìn mén hòu zhuō zi shàng jiù yǒu wǒ de xué sheng zhèng hé hù zhào, wǒ mǎ shàng ná chū lái gěi nín kàn!|Cảm ơn cô ạ! Vào phòng ngay trên bàn có thẻ sinh viên và hộ chiếu của cháu, cháu lấy ra đưa cô xem ngay!|Cảm ơn và hứa lấy giấy tờ trên bàn ra đối chiếu.
A|Bác quản lý tòa nhà (宿管阿姨)|好孩子，门开了！以后出门记得先用手机把门锁拍照或者把钥匙挂在书包上。|Hǎo hái zi, mén kāi le! Yǐ hòu chū mén jì de xiān yòng shǒu jī bǎ mén suǒ pāi zhào huò zhě bǎ yào shi guà zài shū bāo shàng.|Ngoan lắm, cửa mở rồi đây! Sau ra ngoài nhớ móc chìa khóa vào cặp sách kẻo lại quên nhé.
B|Bạn (Học viên)|您的办法真好！您看这是我的学生证，名字和照片都对吗？|Nín de bàn fǎ zhēn hǎo! Nín kàn zhè shì wǒ de xué sheng zhèng, míng zi hé zhào piàn dōu duì ma?|Cách của cô hay quá! Cô xem đây là thẻ sinh viên của cháu, tên và ảnh khớp đúng không ạ?|Đưa thẻ sinh viên cho bác quản lý kiểm tra.
A|Bác quản lý tòa nhà (宿管阿姨)|完全对得上，你在这张登记表上签个字就可以回屋休息啦。|Wán quán duì de shàng, nǐ zài zhè zhāng dēng jì biǎo shàng qiān gè zì jiù kě yǐ huí wū xiū xi la.|Khớp hết rồi, cháu ký tên vào bảng ghi chép này là vào phòng nghỉ được rồi.
B|Bạn (Học viên)|签好了！再次谢谢阿姨帮忙，祝您工作顺利！|Qiān hǎo le! Zài cì xiè xie ā yí bāng máng, zhù nín gōng zuò shùn lì!|Cháu ký xong rồi ạ! Một lần nữa cảm ơn cô nhiều lắm!|Ký nhận và cảm ơn bác quản lý.

@dlg-h2-27
B|Bạn (Học viên)|请问坐缆车上山大概需要几分钟？山顶上面冷不冷？|Qǐng wèn zuò lǎn chē shàng shān dà gài xū yào jǐ fēn zhōng? Shān dǐng shàng miàn lěng bu lěng?|Xin hỏi đi cáp treo lên đỉnh mất khoảng mấy phút? Trên đỉnh núi có lạnh không ạ?|Hỏi thời gian đi cáp treo và thời tiết trên đỉnh núi.
A|Nhân viên khu du lịch (工作人员)|坐缆车大约十五分钟就到山顶，今天风有点儿大，最好把长袖外套穿上。|Zuò lǎn chē dà yuē shí wǔ fēn zhōng jiù dào shān dǐng, jīn tiān fēng yǒu diǎnr dà, zuì hǎo bǎ cháng xiù wài tào chuān shàng.|Đi cáp treo chừng 15 phút là tới đỉnh, hôm nay gió hơi to, mặc áo khoác dài tay vào thì tốt hơn ạ.
B|Bạn (Học viên)|明白了！山顶上有卖热茶或者洗手间吗？|Míng bai le! Shān dǐng shàng yǒu mài rè chá huò zhě xǐ shǒu jiān ma?|Hiểu rồi ạ! Trên đỉnh núi có chỗ bán trà nóng và nhà vệ sinh không?|Hỏi tiện ích trên đỉnh núi.
A|Nhân viên khu du lịch (工作人员)|都有的，茶馆旁边就是观景台，在那里拍照特别漂亮！|Dōu yǒu de, chá guǎn páng biān jiù shì guān jǐng tái, zài nà lǐ pāi zhào tè bié piào liang!|Có đủ hết ạ, cạnh quán trà là đài ngắm cảnh, chụp ảnh ở đó đẹp tuyệt luôn!
B|Bạn (Học viên)|太好了，我们四点半左右就会坐缆车下来，谢谢您！|Tài hǎo le, wǒ men sì diǎn bàn zuǒ yòu jiù huì zuò lǎn chē xià lái, xiè xie nín!|Tuyệt quá, khoảng 4 rưỡi tụi mình đi cáp treo xuống nhé, cảm ơn anh!|Chốt giờ xuống núi trước giờ đóng cửa và cảm ơn.

@dlg-h2-28
B|Bạn (Học viên)|张阿姨，万一快递员把箱子放错了地方，我就直接打您电话好吗？|Zhāng ā yí, wàn yī kuài dì yuán bǎ xiāng zi fàng cuò le dì fang, wǒ jiù zhí jiē dǎ nín diàn huà hǎo ma?|Cô Trương ơi, nhỡ shipper đặt nhầm chỗ thì cháu gọi điện cho cô nhé?|Hỏi xin phép gọi cô hàng xóm nếu cần xác nhận vị trí kiện hàng.
A|Hàng xóm (张阿姨)|没问题，我把箱子放进我家阳台上，保证不会晒到太阳也不会淋雨！|Méi wèn tí, wǒ bǎ xiāng zi fàng jìn wǒ jiā yáng tái shàng, bǎo zhèng bú huì shài dào tài yáng yě bú huì lín yǔ!|Không sao đâu, cô cất thùng hàng vào ban công nhà cô, bảo đảm không nắng không mưa gì cả!
B|Bạn (Học viên)|太贴心了！我周日晚上九点回来，到时候来敲您家门拿。|Tài tiē xīn le! Wǒ zhōu rì wǎn shang jiǔ diǎn huí lái, dào shí hou lái qiāo nín jiā mén ná.|Cô chu đáo quá! 9 giờ tối Chủ nhật cháu về, lúc đó cháu qua gõ cửa lấy ạ.|Báo thời gian về lấy đồ.
A|Hàng xóm (张阿姨)|如果回来太晚就周一早上再来拿，不着急的，阿姨都在家！|Rú guǒ huí lái tài wǎn jiù zhōu yī zǎo shang zài lái ná, bù zháo jí de, ā yí dōu zài jiā!|Về muộn quá thì sáng thứ Hai sang lấy cũng được, đừng vội nhé!
B|Bạn (Học viên)|好嘞，出差回来我给您带点儿地方特产点心！|Hǎo lei, chū chāi huí lái wǒ gěi nín dài diǎnr dì fang tè chǎn diǎn xīn!|Vâng ạ, đi công tác về cháu biếu cô chút bánh đặc sản địa phương nhé!|Hẹn mang quà đặc sản về cảm ơn cô hàng xóm.

@dlg-h2-29
B|Bạn (Học viên)|海伦，你现在听力部分练习得怎么样了？我觉得有时还是太快了。|Hǎi lún, nǐ xiàn zài tīng lì bù fen liàn xí de zěn me yàng le? Wǒ jué de yǒu shí hái shi tài kuài le.|Helen, phần nghe cậu luyện sao rồi? Mình thấy thi thoảng băng đọc vẫn hơi nhanh.|Hỏi thăm tiến độ luyện nghe của bạn và chia sẻ khó khăn.
A|Bạn học (海伦)|确实有点儿快，但我每天早上刷牙吃早饭的时候都戴耳机听十五分钟真题录音。|Què shí yǒu diǎnr kuài, dàn wǒ měi tiān zǎo shang shuā yá chī zǎo fàn de shí hou dōu dài ěr jī tīng shí wǔ fēn zhōng zhēn tí lù yīn.|Đúng là hơi nhanh thật, nhưng sáng nào đánh răng ăn sáng mình cũng đeo tai nghe đề thi thật 15 phút đấy.
B|Bạn (Học viên)|这个办法真不错！那周末咱们约在图书馆做两套模拟题吧？|Zhè ge bàn fǎ zhēn bú cuò! Nà zhōu mò zán men yuē zài tú shū guǎn zuò liǎng tào mó nǐ tí ba?|Cách này hay đấy! Vậy cuối tuần tụi mình hẹn ở thư viện làm hai bộ đề thi thử nhé?|Rủ bạn cuối tuần cùng làm đề thi thử HSK 2.
A|Bạn học (海伦)|太好了！做完题咱们还可以互相考生词听写，看看谁记得牢。|Tài hǎo le! Zuò wán tí zán men hái kě yǐ hù xiāng kǎo shēng cí tīng xiě, kàn kan shéi jì de láo.|Tuyệt! Làm xong còn đố nhau viết chính tả từ mới nữa xem ai nhớ chắc hơn.
B|Bạn (Học viên)|说定了，周六上午九点图书馆一楼见，共同进步！|Shuō dìng le, zhōu liù shàng wǔ jiǔ diǎn tú shū guǎn yī lóu jiàn, gòng tóng jìn bù!|Chốt thế nhé, 9 giờ sáng thứ Bảy gặp ở tầng 1 thư viện, cùng nhau tiến bộ!|Chốt lịch học nhóm cuối tuần.

@dlg-h2-30
B|Bạn (Học viên)|谢谢你！这件L号的袖子刚好，肩膀也不紧，挺合身的！|Xiè xie nǐ! Zhè jiàn L hào de xiù zi gāng hǎo, jiān bǎng yě bù jǐn, tǐng hé shēn de!|Cảm ơn bạn! Chiếc cỡ L này tay áo vừa khít, vai không bị chật, vừa vặn lắm!|Thử xong và khen chiếc cỡ L vừa vặn.
A|Nhân viên (店员)|真好看！因为两件原价是一样的，所以您不用补差价，直接帮您办换货手续。|Zhēn hǎo kàn! Yīn wèi liǎng jiàn yuán jià shì yí yàng de, suǒ yǐ nín bù yòng bǔ chā jià, zhí jiē bāng nín bàn huàn huò shǒu xù.|Đẹp lắm ạ! Hai chiếc đồng giá nên anh không phải bù tiền, em làm thủ tục đổi thẳng nhé.
B|Bạn (Học viên)|太省事了！请问换完以后还能再保留七天小票吗？|Tài shěng shì le! Qǐng wèn huàn wán yǐ hòu hái néng zài bǎo liú qī tiān xiǎo piào ma?|Tiện quá! Đổi xong hóa đơn mới còn bảo lưu được 7 ngày nữa không ạ?|Hỏi xác nhận chính sách sau khi đổi cỡ.
A|Nhân viên (店员)|当然可以，这张新换货小票同样享受七天内免费售后服务。|Dāng rán kě yǐ, zhè zhāng xīn huàn huò xiǎo piào tóng yàng xiǎng shòu qī tiān nèi miǎn fèi shòu hòu fú wù.|Tất nhiên ạ, hóa đơn đổi hàng mới này vẫn được hưởng bảo hành đổi trong 7 ngày.
B|Bạn (Học viên)|非常感谢你帮忙，衣服我已经拿好了，再见！|Fēi cháng gǎn xiè nǐ bāng máng, yī fu wǒ yǐ jīng ná hǎo le, zài jiàn!|Cảm ơn bạn rất nhiều, tôi nhận áo rồi, tạm biệt nhé!|Cảm ơn nhân viên cửa hàng.

@dlg-h2-31
B|Bạn (Học viên)|周芳，过几天放假的时候，我们去厨房一起学包春卷怎么样？|Zhōu Fāng, guò jǐ tiān fàng jià de shí hou, wǒ men qù chú fáng yì qǐ xué bāo chūn juǎn zěn me yàng?|Châu Phương, mấy hôm nữa nghỉ lễ tụi mình vào bếp cùng học gói nem rán nhé?|Rủ bạn vào bếp cùng học làm món nem cuốn/nem rán.
A|Bạn (周芳)|太棒了！那我去买新鲜蔬菜、肉馅和粉丝，你负责教大家调沾汁！|Tài bàng le! Nà wǒ qù mǎi xīn xiān shū cài, ròu xiàn hé fěn sī, nǐ fù zé jiāo dà jiā tiáo zhān zhī!|Tuyệt! Vậy mình đi mua rau tươi, thịt băm và miến, cậu phụ trách dạy mọi người pha nước chấm nhé!
B|Bạn (Học viên)|没问题，做越南春卷最重要的就是酸甜辣适中的鱼露沾汁！|Méi wèn tí, zuò Yuè nán chūn juǎn zuì zhòng yào de jiù shì suān tián là shì zhōng de yú lù zhān zhī!|Không vấn đề, làm nem Việt Nam quan trọng nhất là bát nước mắm pha chua ngọt cay vừa miệng!|Chia sẻ bí quyết nước chấm nem Việt Nam.
A|Bạn (周芳)|听得我口水都要流出来了，我还顺便做一锅中国炒饭配着吃！|Tīng de wǒ kǒu shuǐ dōu yào liú chū lái le, wǒ hái shùn biàn zuò yì guō Zhōng guó chǎo fàn pèi zhe chī!|Nghe thôi đã chảy nước miếng rồi, mình tiện làm thêm nồi cơm rang Trung Quốc ăn kèm nữa!
B|Bạn (Học viên)|中越美食大餐，想想就热闹！星期六上午见！|Zhōng Yuè měi shí dà cān, xiǎng xiang jiù rè nao! Xīng qī liù shàng wǔ jiàn!|Đại tiệc ẩm thực Trung-Việt, nghĩ thôi đã thấy vui rồi! Hẹn sáng thứ Bảy nhé!|Hào hứng hẹn ngày nấu ăn chung.

@dlg-h2-32
B|Bạn (Học viên)|谢谢！请问五号车厢和六号车厢之间有接热水的地方吗？|Xiè xie! Qǐng wèn wǔ hào chē xiāng hé liù hào chē xiāng zhī jiān yǒu jiē rè shuǐ de dì fang ma?|Cảm ơn! Xin hỏi giữa toa 5 và toa 6 có chỗ lấy nước nóng không ạ?|Hỏi vị trí vòi nước nóng trên tàu cao tốc.
A|Tiếp viên tàu (乘务员)|有的，每个车厢连接处都有电茶炉，接水的时候注意别烫到手。|Yǒu de, měi gè chē xiāng lián jiē chù dōu yǒu diàn chá lú, jiē shuǐ de shí hou zhù yì bié tàng dào shǒu.|Có ạ, chỗ nối mỗi toa đều có bình nước nóng, lúc lấy nước chú ý kẻo bỏng tay nhé.
B|Bạn (Học viên)|好的，请问餐车是在几号车厢？我想去买盒饭。|Hǎo de, qǐng wèn cān chē shì zài jǐ hào chē xiāng? Wǒ xiǎng qù mǎi hé fàn.|Vâng, xin hỏi toa ăn uống ở toa số mấy ạ? Tôi muốn mua cơm hộp.|Hỏi vị trí toa ăn uống trên tàu.
A|Tiếp viên tàu (乘务员)|餐车就在七号车厢，如果您不想走动，用微信扫座位扶手上的二维码也能下单送过来！|Cān chē jiù zài qī hào chē xiāng, rú guǒ nín bù xiǎng zǒu dòng, yòng Wēi xìn sǎo zuò wèi fú shǒu shàng de èr wéi mǎ yě néng xià dān sòng guò lái!|Toa ăn ở toa số 7 ạ, nếu không muốn đi lại anh quét mã QR trên tay vịn ghế cũng đặt mang tới chỗ được!
B|Bạn (Học viên)|高铁上的服务真贴心，非常感谢你！|Gāo tiě shàng de fú wù zhēn tiē xīn, fēi cháng gǎn xiè nǐ!|Dịch vụ trên tàu cao tốc chu đáo thật, cảm ơn bạn nhiều!|Khen dịch vụ trên tàu và cảm ơn tiếp viên.

@dlg-h2-33
B|Bạn (Học viên)|完全可以！不过我没做过这个模板，第一页该放什么数据？|Wán quán kě yǐ! Bú guò wǒ méi zuò guo zhè ge mú bǎn, dì yī yè gāi fàng shén me shù jù?|Hoàn toàn được ạ! Nhưng mình chưa làm mẫu này bao giờ, trang đầu nên đưa số liệu gì?|Nhận nhiệm vụ và hỏi yêu cầu nội dung trang đầu tiên.
A|Nhóm trưởng (林宇)|把上个月的销售增长图表放上去就行，我待会儿把去年的旧模板发到你邮箱。|Bǎ shàng gè yuè de xiāo shòu zēng zhǎng tú biǎo fàng shàng qù jiù xíng, wǒ dài huìr bǎ qù nián de jiù mú bǎn fā dào nǐ yóu xiāng.|Đưa biểu đồ tăng trưởng doanh số tháng trước lên là được, lát nữa mình gửi mẫu cũ năm ngoái vào email cậu.
B|Bạn (Học viên)|收到！我们最晚什么时候要全部合并检查一遍？|Shōu dào! Wǒ men zuì wǎn shén me shí hou yào quán bù hé bìng jiǎn chá yí biàn?|Đã rõ! Muộn nhất khi nào nhóm mình cần gộp lại kiểm tra một lượt?|Hỏi hạn chót tổng hợp bài thuyết trình của cả nhóm.
A|Nhóm trưởng (林宇)|星期四下午五点前发进群里，星期五早上咱们一起试讲一次。|Xīng qī sì xià wǔ wǔ diǎn qián fā jìn qún lǐ, xīng qī wǔ zǎo shang zán men yì qǐ shì jiǎng yí cì.|Trước 5 giờ chiều thứ Năm gửi vào nhóm nhé, sáng thứ Sáu tụi mình tổng duyệt một lượt.
B|Bạn (Học viên)|放心吧，这次我一定提前准备好，绝不再拖后腿！|Fàng xīn ba, zhè cì wǒ yí dìng tí qián zhǔn bèi hǎo, jué bú zài tuō hòu tuǐ!|Yên tâm đi, lần này mình nhất định chuẩn bị sớm, tuyệt đối không làm chậm nhóm nữa!|Cam kết hoàn thành sớm và đúng hạn.

@dlg-h2-34
B|Bạn (Học viên)|对了大勇，新小区附近买菜和逛超市方便吗？离地铁站远不远？|Duì le Dà Yǒng, xīn xiǎo qū fù jìn mǎi cài hé guàng chāo shì fāng biàn ma? Lí dì tiě zhàn yuǎn bu yuǎn?|À Đại Dũng, quanh khu mới mua đồ ăn và đi siêu thị tiện không? Có xa ga tàu điện không?|Hỏi thăm tiện ích sinh hoạt và giao thông quanh khu nhà mới của bạn.
A|Bạn (大勇)|出门过条街就是大生鲜超市，走五分钟就到地铁站，太方便了！|Chū mén guò tiáo jiē jiù shì dà shēng xiān chāo shì, zǒu wǔ fēn zhōng jiù dào dì tiě zhàn, tài fāng biàn le!|Bước ra qua đường là siêu thị tươi sống lớn, đi bộ 5 phút tới ga tàu điện, tiện cực!
B|Bạn (Học viên)|那什么时候请朋友们去你的新家做客呀？|Nà shén me shí hou qǐng péng you men qù nǐ de xīn jiā zuò kè ya?|Thế bao giờ mời bạn bè qua tân gia nhà mới đây?|Đùa hỏi khi nào bạn mời tân gia.
A|Bạn (大勇)|这周日中午我请大家来吃火锅！你一定带水果或者饮料过来玩！|Zhè zhōu rì zhōng wǔ wǒ qǐng dà jiā lái chī huǒ guō! Nǐ yí dìng dài shuǐ guǒ huò zhě yǐn liào guò lái wán!|Trưa Chủ nhật tuần này mình mời cả hội ăn lẩu! Nhớ qua chơi nhé!
B|Bạn (Học viên)|好呀！我带一箱橙汁和蛋糕来，提前祝贺你乔迁新居！|Hǎo ya! Wǒ dài yì xiāng chéng zhī hé dàn gāo lái, tí qián zhù hè nǐ qiáo qiān xīn jū!|Nhất trí! Mình mang thùng nước cam với bánh qua chúc mừng tân gia sớm nhé!|Nhiệt tình nhận lời mời tân gia Chủ nhật.

@dlg-h2-35
B|Bạn (Học viên)|思思，展览馆里允许用手机或者相机拍照吗？|Sī sī, zhǎn lǎn guǎn lǐ yǔn xǔ yòng shǒu jī huò zhě xiàng jī pāi zhào ma?|Tư Tư ơi, trong nhà triển lãm có cho phép chụp ảnh bằng điện thoại hoặc máy ảnh không?|Hỏi quy định chụp ảnh tại triển lãm tranh.
A|Bạn (思思)|大部分画作可以拍照，但千万不要开闪光灯，保护古画很重要！|Dà bù fen huà zuò kě yǐ pāi zhào, dàn qiān wàn bú yào kāi shǎn guāng dēng, bǎo hù gǔ huà hěn zhòng yào!|Đa phần tranh chụp được, nhưng tuyệt đối không bật đèn flash nhé, bảo vệ tranh cổ quan trọng lắm!
B|Bạn (Học viên)|记住了！展览门票需要提前在网上买好吗？|Jì zhù le! Zhǎn lǎn mén piào xū yào tí qián zài wǎng shàng mǎi hǎo ma?|Nhớ rồi! Vé vào cửa triển lãm có cần đặt mua trước trên mạng không?|Hỏi xem có phải mua vé trực tuyến trước không.
A|Bạn (思思)|对，用微信关注美术馆公众号就能免费预约上午十点的名额。|Duì, yòng Wēi xìn guān zhù měi shù guǎn gōng zhòng hào jiù néng miǎn fèi yù yuē shàng wǔ shí diǎn de míng é.|Đúng rồi, theo dõi trang WeChat bảo tàng mỹ thuật là đặt chỗ miễn phí suất 10 giờ sáng được ngay.
B|Bạn (Học viên)|我马上预约好两张票！周六上午九点半门口见！|Wǒ mǎ shàng yù yuē hǎo liǎng zhāng piào! Zhōu liù shàng wǔ jiǔ diǎn bàn mén kǒu jiàn!|Để mình đặt ngay hai vé! 9 giờ rưỡi sáng thứ Bảy gặp ở cổng nhé!|Đặt vé miễn phí cho hai người và hẹn giờ gặp.

@dlg-h2-36
B|Bạn (Học viên)|好的，我已经封箱了！请问寄国际包裹怎么写英文和中文地址？|Hǎo de, wǒ yǐ jīng fēng xiāng le! Qǐng wèn jì guó jì bāo guǒ zěn me xiě Yīng wén hé Zhōng wén dì zhǐ?|Vâng, tôi dán hộp xong rồi! Gửi bưu kiện quốc tế viết địa chỉ tiếng Anh và tiếng Trung thế nào ạ?|Hỏi cách ghi địa chỉ trên bưu kiện gửi ra nước ngoài.
A|Nhân viên bưu điện (工作人员)|收件人地址用英文大写清楚地写在箱子正面，寄件人地址和手机号写在左上角就行。|Shōu jiàn rén dì zhǐ yòng Yīng wén dà xiě qīng chu de xiě zài xiāng zi zhèng miàn, jì jiàn rén dì zhǐ hé shǒu jī hào xiě zài zuǒ shàng jiǎo jiù xíng.|Địa chỉ người nhận viết in hoa tiếng Anh rõ ràng ở mặt trước thùng, địa chỉ và số điện thoại người gửi ghi ở góc trên bên trái là được.
B|Bạn (Học viên)|请问需要填报关单吗？里面主要是几件冬天衣服。|Qǐng wèn xū yào tián bào guān dān ma? Lǐ miàn zhǔ yào shì jǐ jiàn dōng tiān yī fu.|Có cần điền tờ khai hải quan không ạ? Bên trong chủ yếu là mấy chiếc áo mùa đông.|Hỏi xem có cần khai báo hải quan cho kiện quần áo không.
A|Nhân viên bưu điện (工作人员)|要的，您在这张小表格上勾选“个人衣物”，写清楚件数和大概价值就可以。|Yào de, nín zài zhè zhāng xiǎo biǎo gé shàng gōu xuǎn gè rén yī wù, xiě qīng chu jiàn shù hé dà gài jià zhí jiù kě yǐ.|Có ạ, bạn đánh dấu ô "quần áo cá nhân" trên tờ mẫu nhỏ này rồi ghi rõ số lượng và giá trị ước tính là xong.
B|Bạn (Học viên)|全部写好了！请问一共多少钱邮费？|Quán bù xiě hǎo le! Qǐng wèn yí gòng duō shao qián yóu fèi?|Viết xong hết rồi ạ! Xin hỏi tổng cộng cước gửi hết bao nhiêu ạ?|Nộp tờ khai và hỏi tổng cước phí.

@dlg-h2-37
B|Bạn (Học viên)|太感谢了！蛋糕上面帮我写“祝妈妈生日快乐”这七个字可以吗？|Tài gǎn xiè le! Dàn gāo shàng miàn bāng wǒ xiě zhù mā ma shēng rì kuài lè zhè qī gè zì kě yǐ ma?|Cảm ơn nhiều ạ! Trên bánh viết giúp em 7 chữ "Chúc mẹ sinh nhật vui vẻ" được không ạ?|Yêu cầu dòng chữ chúc mừng viết trên bánh kem.
A|Nhân viên tiệm bánh (店员)|没问题！用红色巧克力酱写，旁边再画两朵小花，既喜庆又好看！|Méi wèn tí! Yòng hóng sè qiǎo kè lì jiàng xiě, páng biān zài huà liǎng duǒ xiǎo huā, jì xǐ qìng yòu hǎo kàn!|Được ngay! Viết bằng sốt sô-cô-la đỏ, vẽ thêm hai bông hoa nhỏ bên cạnh vừa đẹp vừa may mắn!
B|Bạn (Học viên)|请问现在需要先付定金，还是明天拿蛋糕再付？|Qǐng wèn xiàn zài xū yào xiān fù dìng jīn, hái shi míng tiān ná dàn gāo zài fù?|Xin hỏi giờ cần đặt cọc trước hay mai qua lấy bánh mới thanh toán ạ?|Hỏi cách thanh toán tiền bánh kem đặt trước.
A|Nhân viên tiệm bánh (店员)|先付五十块钱定金就行，取蛋糕时付剩下的尾款一百三。|Xiān fù wǔ shí kuài qián dìng jīn jiù xíng, qǔ dàn gāo shí fù shèng xià de wěi kuǎn yì bǎi sān.|Đặt cọc trước 50 tệ thôi ạ, lúc lấy bánh thanh toán nốt 130 tệ còn lại.
B|Bạn (Học viên)|扫好五十块钱定金了，明天下午四点半我一定准时来取！|Sǎo hǎo wǔ shí kuài qián dìng jīn le, míng tiān xià wǔ sì diǎn bàn wǒ yí dìng zhǔn shí lái qǔ!|Đã quét chuyển 50 tệ tiền cọc rồi ạ, 4 rưỡi chiều mai em qua lấy đúng hẹn!|Báo đã đặt cọc và hẹn giờ nhận bánh.

@dlg-h2-38
B|Bạn (Học viên)|能帮忙调大字体真是太好了，爸爸年纪大了，看小字吃力。|Néng bāng máng tiáo dà zì tǐ zhēn shi tài hǎo le, bà ba nián jì dà le, kàn xiǎo zì chī lì.|Chỉnh cỡ chữ to giúp thì tốt quá, bố em lớn tuổi rồi, đọc chữ nhỏ mỏi mắt lắm.|Cảm ơn sự chu đáo vì bố lớn tuổi mắt kém.
A|Nhân viên tư vấn (销售员)|理解的！我顺便帮您把屏幕亮度也调柔和一点，并开启防误触模式。|Lǐ jiě de! Wǒ shùn biàn bāng nín bǎ píng mù liàng dù yě tiáo róu hé yì diǎn, bìng kāi qǐ fáng wù chù mó shì.|Em hiểu mà! Tiện tay em chỉnh ánh sáng màn hình dịu hơn và bật chế độ chống chạm nhầm cho bác luôn.
B|Bạn (Học viên)|另外请问这款手机声音够不够响？我怕爸爸听不见电话铃声。|Lìng wài qǐng wèn zhè kuǎn shǒu jī shēng yīn gòu bu gòu xiǎng? Wǒ pà bà ba tīng bu jiàn diàn huà líng shēng.|Ngoài ra hỏi thêm loa máy này kêu có to không ạ? Em sợ bố không nghe thấy chuông điện thoại.|Hỏi về độ lớn âm lượng chuông điện thoại.
A|Nhân viên tư vấn (销售员)|双扬声器设计，铃声特别洪亮！您可以现场拨个电话试试听一下音量。|Shuāng yáng shēng qì shè jì, líng shēng tè bié hóng liàng! Nín kě yǐ xiàn chǎng bō gè diàn huà shì shi tīng yí xià yīn liàng.|Thiết kế loa kép nên chuông to rõ lắm ạ! Bạn thử gọi qua nghe thử âm lượng ngay đi.
B|Bạn (Học viên)|声音果然很清楚！我就买这台，刷卡还是扫码付款？|Shēng yīn guǒ rán hěn qīng chu! Wǒ jiù mǎi zhè tái, shuā kǎ hái shi sǎo mǎ fù kuǎn?|Âm thanh rõ thật đấy! Tôi lấy máy này, quẹt thẻ hay quét mã ạ?|Khen loa rõ, chốt mua máy và hỏi cách thanh toán.

@dlg-h2-39
B|Bạn (Học viên)|小刚，除了准考证和护照，考场还允许带水瓶吗？|Xiǎo Gāng, chú le zhǔn kǎo zhèng hé hù zhào, kǎo chǎng hái yǔn xǔ dài shuǐ píng ma?|Tiểu Cương ơi, ngoài thẻ dự thi và hộ chiếu, phòng thi có cho mang bình nước không?|Hỏi quy định vật dụng mang vào phòng thi.
A|Bạn (小刚)|可以带没有标签的透明水瓶，还要记得多带两支2B铅笔和橡皮！|Kě yǐ dài méi yǒu biāo qiān de tòu míng shuǐ píng, hái yào jì de duō dài liǎng zhī èr B qiān bǐ hé xiàng pí!|Mang bình nước trong suốt không nhãn được đấy, nhớ mang thêm hai chiếc bút chì 2B và tẩy nữa!
B|Bạn (Học viên)|差点把2B铅笔忘了！你准备好了几支？|Chà diǎn bǎ èr B qiān bǐ wàng le! Nǐ zhǔn bèi hǎo le jǐ zhī?|Suýt nữa quên bút chì 2B! Cậu chuẩn bị mấy chiếc rồi?|Giật mình suýt quên bút chì và hỏi bạn.
A|Bạn (小刚)|我削好四支放在笔袋里了，明天早上去考场分你两支也行！|Wǒ xiāo hǎo sì zhī fàng zài bǐ dài lǐ le, míng tiān zǎo shang qù kǎo chǎng fēn nǐ liǎng zhī yě xíng!|Mình gọt sẵn 4 cây trong hộp bút rồi, sáng mai tới điểm thi chia cậu hai cây cũng được!
B|Bạn (Học viên)|太够意思了！明早八点我们在教学楼门口汇合，祝大家都顺利通过！|Tài gòu yì si le! Míng zǎo bā diǎn wǒ men zài jiào xué lóu mén kǒu huì hé, zhù dà jiā dōu shùn lì tōng guò!|Tốt bụng quá! 8 giờ sáng mai gặp trước cổng giảng đường nhé, chúc cả hai đều thi đỗ thuận lợi!|Hẹn giờ gặp mặt tại điểm thi sáng mai.

@dlg-h2-40
B|Bạn (Học viên)|听起来好简单啊！做西红柿之前需要先把皮剥掉吗？|Tīng qǐ lái hǎo jiǎn dān a! Zuò xī hóng shì zhī qián xū yào xiān bǎ pí bō diào ma?|Nghe dễ làm ghê! Trước khi nấu cà chua có cần bóc vỏ không cậu?|Hỏi chi tiết cách sơ chế cà chua cho món canh ngon hơn.
A|Bạn cùng lớp (晓晓)|把西红柿用开水烫三十秒就能轻松剥皮，那样煮出来的汤特别浓郁顺滑！|Bǎ xī hóng shì yòng kāi shuǐ tàng sān shí miǎo jiù néng qīng sōng bō pí, nà yàng zhǔ chū lái de tāng tè bié nóng yù shùn huá!|Trụng cà chua nước sôi 30 giây là bóc vỏ dễ ợt, nấu lên nước canh sánh mượt đậm đà lắm!
B|Bạn (Học viên)|鸡蛋液什么时候倒进锅里才嫩？|Jī dàn yè shén me shí hou dào jìn guō lǐ cái nèn?|Trứng đánh tan đổ vào nồi lúc nào thì mới mềm tơi?|Hỏi thời điểm đổ trứng vào nồi canh.
A|Bạn cùng lớp (晓晓)|等水沸腾以后关小火，再沿着锅边慢慢绕圈倒下去，一分钟就好。|Děng shuǐ fèi téng yǐ hòu guān xiǎo huǒ, zài yán zhe guō biān màn màn rào quān dào xià qù, yì fēn zhōng jiù hǎo.|Đợi nước sôi thì hạ nhỏ lửa, đổ vòng tròn từ từ quanh thành nồi một phút là xong.
B|Bạn (Học viên)|学会了！今天晚上回宿舍我就做一碗尝尝，到时候拍照给你看！|Xué huì le! Jīn tiān wǎn shang huí sù shè wǒ jiù zuò yì wǎn cháng chang, dào shí hou pāi zhào gěi nǐ kàn!|Học được rồi! Tối nay về ký túc mình nấu thử một bát, xong chụp ảnh gửi cậu chấm điểm!|Hào hứng hẹn tối về nấu thử món canh trứng cà chua.

@dlg-h2-41
B|Bạn (Học viên)|谢谢医生！请问小猫以后几个月需要再打一次加强针？|Xiè xie yī shēng! Qǐng wèn xiǎo māo yǐ hòu jǐ gè yuè xū yào zài dǎ yí cì jiā qiáng zhēn?|Cảm ơn bác sĩ! Xin hỏi mấy tháng nữa mèo con cần tiêm mũi nhắc lại ạ?|Hỏi lịch tiêm nhắc lại cho mèo.
A|Bác sĩ thú y (医生)|今年打完这针，以后每年带它来做一次年度体检和疫苗加强就行。|Jīn nián dǎ wán zhè zhēn, yǐ hòu měi nián dài tā lái zuò yí cì nián dù tǐ jiǎn hé yì miáo jiā qiáng jiù xíng.|Năm nay xong mũi này, sau cứ mỗi năm đưa bé tới khám tổng quát và tiêm nhắc một lần là được.
B|Bạn (Học viên)|明白了。它最近掉毛有点儿多，吃什么能改善？|Míng bai le. Tā zuì jìn diào máo yǒu diǎnr duō, chī shén me néng gǎi shàn?|Em hiểu rồi. Dạo này bé rụng lông hơi nhiều, ăn gì để cải thiện ạ?|Hỏi bác sĩ cách chăm sóc giảm rụng lông cho mèo.
A|Bác sĩ thú y (医生)|平时多帮它梳毛，饮食里加一点儿熟蛋黄或者鱼油会改善很多。|Píng shí duō bāng tā shū máo, yǐn shí lǐ jiā yì diǎnr shú dàn huáng huò zhě yú yóu huì gǎi shàn hěn duō.|Chịu khó chải lông hàng ngày, thêm chút lòng đỏ trứng chín hoặc dầu cá vào khẩu phần sẽ đỡ hẳn.
B|Bạn (Học viên)|全部记在手机里了，我们这就回家，谢谢医生！|Quán bù jì zài shǒu jī lǐ le, wǒ men zhè jiù huí jiā, xiè xie yī shēng!|Em ghi hết vào điện thoại rồi ạ, giờ em bế bé về đây, cảm ơn bác sĩ!|Cảm ơn bác sĩ thú y và đưa mèo về.

@dlg-h2-42
B|Bạn (Học viên)|咱们唱《朋友》还是《月亮代表我的心》？这两首歌大家都很熟！|Zán men chàng Péng you hái shi Yuè liang dài biǎo wǒ de xīn? Zhè liǎng shǒu gē dà jiā dōu hěn shú!|Tụi mình hát "Bằng Hữu" hay "Ánh Trăng Nói Hộ Lòng Tôi"? Hai bài này ai cũng quen!|Đề xuất hai bài hát tiếng Trung quen thuộc để cả lớp dễ hòa giọng.
A|Bạn (娜娜)|两首都特别经典！我觉得《朋友》节奏更明快，适合大合唱把气氛带动起来！|Liǎng shǒu dōu tè bié jīng diǎn! Wǒ jué de Péng you jié zòu gèng míng kuài, shì hé dà hé chàng bǎ qì fēn dài dòng qǐ lái!|Cả hai bài đều kinh điển! Mình thấy bài "Bằng Hữu" nhịp tươi vui hơn, hợp hát tốp ca khuấy động không khí!
B|Bạn (Học viên)|好主意！有同学会弹吉他或者吹笛子帮忙伴奏吗？|Hǎo zhǔ yì! Yǒu tóng xué huì dàn jí tā huò zhě chuī dí zi bāng máng bàn zòu ma?|Ý hay đấy! Lớp mình có ai biết chơi guitar hay thổi sáo đệm nhạc không?|Hỏi xem có bạn nào biết đệm nhạc cụ cho tiết mục văn nghệ.
A|Bạn (娜娜)|小李吉他弹得特别好，我刚才问过他了，他说非常乐意帮忙伴奏！|Xiǎo Lǐ jí tā dàn de tè bié hǎo, wǒ gāng cái wèn guo tā le, tā shuō fēi cháng lè yì bāng máng bàn zòu!|Tiểu Lý đánh guitar hay lắm, nãy mình hỏi rồi, cậu ấy sẵn lòng đệm nhạc ngay!
B|Bạn (Học viên)|太完美了！那我今晚先把歌词打印发给大家一起背！|Tài wán měi le! Nà wǒ jīn wǎn xiān bǎ gē cí dǎ yìn fā gěi dà jiā yì qǐ bèi!|Quá hoàn hảo! Vậy tối nay mình in lời bài hát phát cho mọi người cùng học thuộc trước nhé!|Nhận in lời bài hát cho cả nhóm tập hát.

@dlg-h2-43
B|Bạn (Học viên)|太好了！请问这里每小时停车费是多少钱？|Tài hǎo le! Qǐng wèn zhè lǐ měi xiǎo shí tíng chē fèi shì duō shao qián?|Hay quá! Xin hỏi ở đây phí gửi xe mỗi giờ bao nhiêu tiền ạ?|Hỏi đơn giá gửi xe theo giờ.
A|Bảo vệ bãi xe (管理员)|每小时六块钱，晚上十点到早上七点按夜场算，封顶十块钱。|Měi xiǎo shí liù kuài qián, wǎn shang shí diǎn dào zǎo shang qī diǎn àn yè chǎng suàn, fēng dǐng shí kuài qián.|6 tệ một giờ ạ, từ 10 giờ tối đến 7 giờ sáng tính giá qua đêm tối đa 10 tệ thôi.
B|Bạn (Học viên)|我刚才停在负二层C区08号，出口往哪个方向开？|Wǒ gāng cái tíng zài fù èr céng C qū líng bā hào, chū kǒu wǎng nǎ gè fāng xiàng kāi?|Lúc nãy tôi đỗ ở tầng hầm B2 khu C ô 08, lối ra lái theo hướng nào ạ?|Báo vị trí xe và hỏi hướng đi ra khỏi hầm.
A|Bảo vệ bãi xe (管理员)|开车顺着地上的绿色箭头一直往前，拐个弯就能看见北门收费亭。|Kāi chē shùn zhe dì shàng de lǜ sè jiàn tóu yì zhí wǎng qián, guǎi gè wān jiù néng kàn jiàn běi mén shōu fèi tíng.|Lái thẳng theo mũi tên xanh dưới sàn, vòng một cua là thấy trạm thu phí cổng bắc ngay.
B|Bạn (Học viên)|谢谢师傅指路，已经用手机扫码交完费了！|Xiè xie shī fu zhǐ lù, yǐ jīng yòng shǒu jī sǎo mǎ jiāo wán fèi le!|Cảm ơn bác chỉ đường, tôi quét mã thanh toán xong phí gửi xe rồi ạ!|Cảm ơn bảo vệ và báo đã thanh toán.

@dlg-h2-44
B|Bạn (Học viên)|没问题，我五分钟就回来！顺便帮你带两个三明治吗？|Méi wèn tí, wǒ wǔ fēn zhōng jiù huí lái! Shùn biàn bāng nǐ dài liǎng gè sān míng zhì ma?|Không vấn đề, 5 phút nữa mình quay lại! Tiện tay mua giúp cậu hai chiếc sandwich nhé?|Nhận mua nước giúp bạn và hỏi có muốn ăn sandwich không.
A|Bạn đồng hành (小赵)|不用啦，我刚吃过早饭，不过麻烦看看附近有没有卖纸巾的商店。|Bú yòng la, wǒ gāng chī guo zǎo fàn, bú guò má fan kàn kan fù jìn yǒu méi yǒu mài zhǐ jīn de shāng diàn.|Không cần đâu, mình vừa ăn sáng rồi, nhưng nhờ cậu ngó xem gần đó có bán khăn giấy không nhé.
B|Bạn (Học viên)|好，我回来啦！这是你的冰绿茶和两包纸巾。|Hǎo, wǒ huí lái la! Zhè shì nǐ de bīng lǜ chá hé liǎng bāo zhǐ jīn.|Đây, mình quay lại rồi! Trà xanh lạnh với hai gói khăn giấy của cậu đây.|Quay lại đưa đồ cho bạn đồng hành.
A|Bạn đồng hành (小赵)|真快啊！刚才广播通知咱们那班飞机二十分钟后在12号登机口开始登机。|Zhēn kuài a! Gāng cái guǎng bō tōng zhī zán men nà bān fēi jī èr shí fēn zhōng hòu zài shí èr hào dēng jī kǒu kāi shǐ dēng jī.|Nhanh thật! Loa vừa thông báo chuyến bay tụi mình 20 phút nữa bắt đầu lên máy bay ở cửa số 12 đấy.
B|Bạn (Học viên)|时间正好！我们整理一下背包慢慢走过去吧。|Shí jiān zhèng hǎo! Wǒ men zhěng lǐ yí xià bèi bāo màn màn zǒu guò qù ba.|Vừa đẹp giờ! Tụi mình thu xếp ba lô rồi thong thả đi bộ qua cửa 12 nhé.|Xếp đồ cùng bạn ra cửa lên máy bay.

@dlg-h2-45
B|Bạn (Học viên)|医生，请问饮食上还有什么东西绝对不能吃吗？比如咖啡或辣菜？|Yī shēng, qǐng wèn yǐn shí shàng hái yǒu shén me dōng xi jué duì bù néng chī ma? Bǐ rú kā fēi huò là cài?|Bác sĩ ơi, về ăn uống còn món gì tuyệt đối phải kiêng không ạ, ví dụ cà phê hay đồ cay?|Hỏi kỹ những món cần kiêng tuyệt đối khi đau dạ dày.
A|Bác sĩ (李医生)|这几天冰饮料、浓茶、咖啡和太辣的菜都不要碰，也别空腹吃酸水果。|Zhè jǐ tiān bīng yǐn liào, nóng chá, kā fēi hé tài là de cài dōu bú yào pèng, yě bié kōng fù chī suān shuǐ guǒ.|Mấy hôm nay đồ uống đá, trà đặc, cà phê và món quá cay đều tránh đụng vào, cũng đừng ăn hoa quả chua lúc đói nhé.
B|Bạn (Học viên)|我每天早上都习惯喝黑咖啡，那这两周先改成喝热牛奶好吗？|Wǒ měi tiān zǎo shang dōu xí guàn hē hēi kā fēi, nà zhè liǎng zhōu xiān gǎi chéng hē rè niú nǎi hǎo ma?|Sáng nào em cũng quen uống cà phê đen, vậy hai tuần này đổi sang uống sữa nóng được không ạ?|Hỏi thay thế cà phê sáng bằng sữa ấm.
A|Bác sĩ (李医生)|热牛奶和热小米粥养胃最好了！如果半夜胃还疼再来复查一次。|Rè niú nǎi hé rè xiǎo mǐ zhōu yǎng wèi zuì hǎo le! Rú guǒ bàn yè wèi hái téng zài lái fù chá yí cì.|Sữa nóng và cháo kê nóng dưỡng dạ dày tốt nhất đấy! Nếu nửa đêm vẫn đau bụng thì qua tái khám lại nhé.
B|Bạn (Học viên)|谢谢李医生耐心交代，我这就去一楼药房拿药！|Xiè xie Lǐ yī shēng nài xīn jiāo dài, wǒ zhè jiù qù yī lóu yào fáng ná yào!|Em cảm ơn bác sĩ Lý dặn dò tận tình, em xuống quầy thuốc tầng 1 lấy thuốc ngay đây ạ!|Cảm ơn bác sĩ và đi lấy thuốc.

@dlg-h2-46
B|Bạn (Học viên)|谢谢王叔叔！请问水电费每个月另外算，是按表缴费吗？|Xiè xie Wáng shū shu! Qǐng wèn shuǐ diàn fèi měi gè yuè lìng wài suàn, shì àn biǎo jiǎo fèi ma?|Cảm ơn chú Vương ạ! Cho cháu hỏi tiền điện nước tính riêng mỗi tháng đóng theo đồng hồ đúng không ạ?|Hỏi rõ cách tính tiền điện nước hàng tháng.
A|Chủ nhà (王叔叔)|对，水电费都是国家标准价格，每月一号拍照发给你，绝不多收一分钱。|Duì, shuǐ diàn fèi dōu shì guó jiā biāo zhǔn jià gé, měi yuè yī hào pāi zhào fā gěi nǐ, jué bù duō shōu yì fēn qián.|Đúng rồi, điện nước tính đúng giá nhà nước, mùng 1 hàng tháng chú chụp ảnh công tơ gửi cháu, không thu thừa một xu.
B|Bạn (Học viên)|房间里的空调和洗衣机如果有问题，是谁负责修理呢？|Fáng jiān lǐ de kōng tiáo hé xǐ yī jī rú guǒ yǒu wèn tí, shì shéi fù zé xiū lǐ ne?|Điều hòa và máy giặt trong phòng nếu hỏng thì ai chịu trách nhiệm sửa ạ?|Hỏi trách nhiệm sửa chữa thiết bị trong phòng thuê.
A|Chủ nhà (王叔叔)|正常老化坏了都由我负责找人修和付钱，合同上写得清清楚楚。|Zhèng cháng lǎo huà huài le dōu yóu wǒ fù zé zhǎo rén xiū hé fù qián, hé tong shàng xiě de qīng qīng chu chu.|Hao mòn tự nhiên chú lo gọi thợ sửa và trả tiền hết, hợp đồng ghi rành mạch cả.
B|Bạn (Học viên)|太让人放心了！明天上午十点我带护照过来签合同，再见！|Tài ràng rén fàng xīn le! Míng tiān shàng wǔ shí diǎn wǒ dài hù zhào guò lái qiān hé tong, zài jiàn!|Yên tâm quá ạ! 10 giờ sáng mai cháu mang hộ chiếu qua ký hợp đồng nhé, chào chú!|Hẹn giờ ký hợp đồng ngày mai.

@dlg-h2-47
B|Bạn (Học viên)|太棒了！要不要叫上技术部的小李和小周一起去庆祝？|Tài bàng le! Yào bu yào jiào shàng jì shù bù de Xiǎo Lǐ hé Xiǎo Zhōu yì qǐ qù qìng zhù?|Tuyệt quá! Có rủ thêm Tiểu Lý với Tiểu Châu bên kỹ thuật đi ăn mừng cùng không chị?|Hỏi có rủ thêm đồng nghiệp bộ phận khác đi chung không.
A|Đồng nghiệp (张敏)|叫上了！这次项目多亏了大家跨部门配合，今天晚上我特意准备了几份小礼物。|Jiào shàng le! Zhè cì xiàng mù duō kuī le dà jiā kuà bù mén pèi hé, jīn tiān wǎn shang wǒ tè yì zhǔn bèi le jǐ fèn xiǎo lǐ wù.|Rủ hết rồi! Dự án vừa rồi nhờ cả nhà phối hợp liên phòng ban nên tối nay chị chuẩn bị vài món quà nhỏ cảm ơn nữa.
B|Bạn (Học viên)|那我下班前先去买束鲜花送给张敏主管！|Nà wǒ xià bān qián xiān qù mǎi shù xiān huā sòng gěi Zhāng Mǐn zhǔ guǎn!|Vậy trước giờ tan làm em chạy đi mua bó hoa tươi tặng trưởng phòng Trương Mẫn nhé!|Bày tỏ ý định mua hoa chúc mừng trưởng phòng mới.
A|Đồng nghiệp (张敏)|哈哈别破费啦，人来热闹吃顿饭我就开心得不得了！|Hā hā bié pò fèi la, rén lái rè nao chī dùn fàn wǒ jiù kāi xīn de bù dé liǎo!|Haha đừng bày vẽ tốn kém, mọi người tới ăn tối đông vui là chị mừng lắm rồi!
B|Bạn (Học viên)|我们六点在公司门口集合一起打车去餐厅！|Wǒ men liù diǎn zài gōng sī mén kǒu jí hé yì qǐ dǎ chē qù cān tīng!|6 giờ tụi mình tập trung ở cổng công ty rồi bắt xe cùng tới quán nhé!|Chốt giờ và cách di chuyển tới nhà hàng.

@dlg-h2-48
B|Bạn (Học viên)|好，我已经上车了！请问怎么在软件里把这笔车费付掉？|Hǎo, wǒ yǐ jīng shàng chē le! Qǐng wèn zěn me zài ruǎn jiàn lǐ bǎ zhè bǐ chē fèi fù diào?|Ok, mình lên xe rồi! Trong phần mềm bấm đâu để trả tiền cuốc xe này thế?|Hỏi cách thanh toán cước xe qua ứng dụng gọi xe.
A|Bạn học (阿飞)|到达目的地后，页面会跳出“确认支付”按钮，点一下微信就自动扣款了。|Dào dá mù dì dì hòu, yè miàn huì tiào chū què rèn zhī fù àn niǔ, diǎn yí xià Wēi xìn jiù zì dòng kòu kuǎn le.|Tới nơi màn hình sẽ hiện nút "Xác nhận thanh toán", bấm một cái là WeChat tự trừ tiền luôn.
B|Bạn (Học viên)|真简单！以后下雨天出门再也不用站在路边等好久了。|Zhēn jiǎn dān! Yǐ hòu xià yǔ tiān chū mén zài yě bú yòng zhàn zài lù biān děng hǎo jiǔ le.|Đơn giản thật! Sau này trời mưa ra ngoài không phải đứng vỉa hè đợi taxi mỏi chân nữa rồi.|Cảm thấy tiện lợi và chia sẻ niềm vui.
A|Bạn học (阿飞)|是呀，而且上面还能看到司机车牌号和行程路线，夜里打车也挺安心的。|Shì ya, ér qiě shàng miàn hái néng kàn dào sī jī chē pái hào hé xíng chéng lù xiàn, yè lǐ dǎ chē yě tǐng ān xīn de.|Đúng rồi, còn hiện cả biển số xe và lộ trình nữa, đi tối cũng yên tâm hơn hẳn.
B|Bạn (Học viên)|我安全回到宿舍楼下了，谢谢阿飞教我！|Wǒ ān quán huí dào sù shè lóu xià le, xiè xie Ā Fēi jiāo wǒ!|Mình về tới dưới sảnh ký túc xá an toàn rồi, cảm ơn A Phi chỉ cho nhé!|Nhắn báo đã về tới nơi an toàn.

@dlg-h2-49
B|Bạn (Học viên)|两张往返高铁票一共五百六十块钱，一人两百八。你核对一下时间。|Liǎng zhāng wǎng fǎn gāo tiě piào yí gòng wǔ bǎi liù shí kuài qián, yì rén liǎng bǎi bā. Nǐ hé duì yí xià shí jiān.|Hai cặp vé khứ hồi tàu cao tốc tổng 560 tệ, mỗi người 280 tệ. Cậu kiểm tra lại giờ đi nhé.|Báo giá vé khứ hồi và nhờ bạn kiểm tra lại giờ tàu.
A|Bạn (美琪)|我把二百八十块转给你啦！出发那天咱们提前一个小时到火车站吧。|Wǒ bǎ èr bǎi bā shí kuài zhuǎn gěi nǐ la! Chū fā nà tiān zán men tí qián yì gè xiǎo shí dào huǒ chē zhàn ba.|Mình chuyển 280 tệ cho cậu rồi đấy! Hôm đi tụi mình ra ga tàu sớm một tiếng nhé.
B|Bạn (Học viên)|没问题，节假日安检排队人多，早点儿到稳妥。酒店也订了吗？|Méi wèn tí, jié jià rì ān jiǎn pái duì rén duō, zǎo diǎnr dào wěn tuǒ. Jiǔ diàn yě dìng le ma?|Chuẩn luôn, dịp lễ xếp hàng an ninh đông, ra sớm cho chắc. Khách sạn đặt chưa cậu?|Đồng ý ra ga sớm và hỏi việc đặt phòng khách sạn.
A|Bạn (美琪)|订好了离西湖很近的两间标间，还能免费吃早饭呢！|Dìng hǎo le lí Xī hú hěn jìn de liǎng jiān biāo jiān, hái néng miǎn fèi chī zǎo fàn ne!|Đặt xong hai phòng tiêu chuẩn ngay gần Tây Hồ rồi, còn được miễn phí bữa sáng nữa!
B|Bạn (Học viên)|太期待这次旅行了，我明天就开始收拾行李箱！|Tài qī dài zhè cì lǚ xíng le, wǒ míng tiān jiù kāi shǐ shōu shi xíng li xiāng!|Mong chuyến đi này quá, mai mình bắt đầu soạn vali đây!|Hào hứng chờ chuyến du lịch sắp tới.

@dlg-h2-50
B|Bạn (Học viên)|一言为定！到了十一点半我就先把闹钟调好提醒你。|Yì yán wéi dìng! Dào le shí yī diǎn bàn wǒ jiù xiān bǎ nào zhōng tiáo hǎo tí xǐng nǐ.|Chốt thế nhé! Tới 11 giờ rưỡi mình đặt sẵn báo thức nhắc cậu trước.|Đồng ý giao kèo nhắc nhau ngủ đúng giờ.
A|Bạn cùng phòng (小丁)|对了，你睡前如果睡不着怎么办？我看手机就是因为大脑还太兴奋。|Duì le, nǐ shuì qián rú guǒ shuì bu zháo zěn me bàn? Wǒ kàn shǒu jī jiù shì yīn wèi dà nǎo hái tài xīng fèn.|À, trước khi ngủ nếu trằn trọc thì làm sao? Mình lướt điện thoại tại đầu óc vẫn tỉnh táo quá.
B|Bạn (Học viên)|你可以喝一小杯热牛奶，或者看十页轻松的纸质书，眼睛很快就会困了。|Nǐ kě yǐ hē yì xiǎo bēi rè niú nǎi, huò zhě kàn shí yè qīng sōng de zhǐ zhì shū, yǎn jing hěn kuài jiù huì kùn le.|Cậu có thể uống cốc sữa ấm nhỏ hoặc đọc mười trang sách giấy nhẹ nhàng, mắt sẽ nhanh buồn ngủ lắm.|Gợi ý thói quen thư giãn dễ ngủ thay cho điện thoại.
A|Bạn cùng phòng (小丁)|好主意！我书桌上刚好有一本一直没看完的散文集。|Hǎo zhǔ yì! Wǒ shū zhuō shàng gāng hǎo yǒu yì běn yì zhí méi kàn wán de sàn wén jí.|Ý hay đấy! Trên bàn mình vừa hay có quyển tản văn đọc mãi chưa xong.
B|Bạn (Học viên)|那咱们今天十一点半准时关灯睡觉，晚安！|Nà zán men jīn tiān shí yī diǎn bàn zhǔn shí guān dēng shuì jiào, wǎn ān!|Vậy hôm nay 11 rưỡi đúng giờ tắt đèn đi ngủ nhé, chúc ngủ ngon!|Chúc bạn cùng phòng ngủ ngon đúng giờ.
`;

export const EXT_HSK2 = parseContinuationBlock(RAW_EXT_HSK2);
