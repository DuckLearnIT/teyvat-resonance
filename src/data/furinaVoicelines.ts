export type FurinaVoiceCategory =
  | "greet"
  | "song_vaguelette"
  | "song_fontaine"
  | "song_energetic"
  | "song_calm"
  | "like_track"
  | "welcome_back"
  | "tv_power_off"
  | "hat_off"
  | "hat_on"
  | "posture_chat"
  | "posture_sleep"
  | "pat"
  | "pat_milestone"
  | "caress"
  | "wink"
  | "ahoge"
  | "pout"
  | "forgive"
  | "ambient";

export interface FurinaVoiceline {
  id: string;
  category: FurinaVoiceCategory;
  /** Japanese script spoken by Furina's voice clone */
  ja: string;
  /** Compact Vietnamese subtitle ("thiếp – chàng") shown on screen */
  vi: string;
  /** Relative filename inside public/audio/furina/ */
  fileName: string;
}

export const FURINA_VOICELINES: FurinaVoiceline[] = [
  // 1. Time-of-Day Session Greetings (Once per session)
  {
    id: "greet_morning",
    category: "greet",
    ja: "ふふっ、おはよう！今日も僕の隣で、素敵な音楽から一日を始めようか？",
    vi: "Hì hì, chào buổi sáng chàng! Hôm nay lại ngồi cạnh thiếp, mở đầu ngày mới bằng một bản nhạc thật hay nhé?",
    fileName: "greet_morning.mp3",
  },
  {
    id: "greet_evening",
    category: "greet",
    ja: "おかえりなさい！今日もお疲れさま。ほら、僕をぎゅって抱きしめて、ゆっくり休んでいいんだよ？",
    vi: "Mừng chàng đã về! Hôm nay chàng vất vả nhiều rồi, lại đây ôm thiếp thật chặt rồi thong thả nghỉ ngơi đi nào.",
    fileName: "greet_evening.mp3",
  },
  {
    id: "greet_night",
    category: "greet",
    ja: "こんな夜更けまで起きてるなんて…ふふ、いいよ。今夜は眠くなるまで、僕がずっと君の腕の中にいてあげる。",
    vi: "Khuya thế này mà chàng vẫn còn thức sao... Không sao đâu, đêm nay thiếp sẽ ở gọn trong vòng tay chàng tới khi chàng buồn ngủ mới thôi.",
    fileName: "greet_night.mp3",
  },

  // 2. Music & Room Context Triggers
  {
    id: "song_vaguelette",
    category: "song_vaguelette",
    ja: "あっ…『ラ・ヴァグレット』だね…。ふふっ、この歌だけはね、今夜は他の誰でもない…君ひとりのために口ずさませて？",
    vi: "A... Là 'La vaguelette' kìa... Riêng khúc ca này thôi, đêm nay hãy để thiếp khẽ ngân nga dành tặng một mình chàng nhé?",
    fileName: "song_vaguelette.mp3",
  },
  {
    id: "song_fontaine",
    category: "song_fontaine",
    ja: "わぁ…フォンテーヌの旋律だ！なんだか懐かしいな…君と一緒に聴くと、もっと綺麗だね。",
    vi: "Oa... giai điệu của Fontaine đây mà! Thân thương quá đỗi... được ngồi nghe cùng chàng lại càng thấy dịu êm hơn.",
    fileName: "song_fontaine.mp3",
  },
  {
    id: "song_energetic",
    category: "song_energetic",
    ja: "おぉっ、すごくドラマチックな曲だね！ふふん、僕の胸までドキドキしてきたよ！",
    vi: "Ồ~ bản nhạc này kịch tính thật đấy! Làm lồng ngực thiếp cũng rộn ràng theo từng nhịp trống luôn rồi nè!",
    fileName: "song_energetic.mp3",
  },
  {
    id: "song_calm",
    category: "song_calm",
    ja: "なんて優しい音色だろうね…。こうして君に寄りかかって聴いていると、心がすーっと溶けていくみたい…。",
    vi: "Âm sắc mới dịu dàng làm sao... Cứ thế này tựa lưng vào lòng chàng mà lắng nghe, trái tim thiếp như tan chảy mất thôi...",
    fileName: "song_calm.mp3",
  },
  {
    id: "like_track",
    category: "like_track",
    ja: "えへへ、この曲がお気に入りなんだね！君の好きなもの、僕がぜーんぶ覚えておくからね！",
    vi: "Ehehe, chàng ưng bản nhạc này lắm phải không! Mọi thứ chàng yêu thích, thiếp đều sẽ ghi nhớ hết trong lòng đó nha!",
    fileName: "like_track.mp3",
  },
  {
    id: "welcome_back",
    category: "welcome_back",
    ja: "あ、やっと戻ってきた！もう、ずっと良い子で待ってたんだからね？ご褒美に頭なでてよ！",
    vi: "A, cuối cùng chàng cũng quay lại rồi! Hứ, thiếp đã ngồi ngoan đợi chàng suốt nãy giờ đó, mau xoa đầu thưởng cho thiếp đi!",
    fileName: "welcome_back.mp3",
  },
  {
    id: "tv_power_off",
    category: "tv_power_off",
    ja: "テレビ、消しちゃうの？…ふふ、暗くなったら、君の鼓動がもっと近くで聴こえるね…。",
    vi: "Chàng tắt TV đi sao?... Hì, phòng tối thế này lại càng nghe rõ nhịp tim ấm áp của chàng hơn đó...",
    fileName: "tv_power_off.mp3",
  },

  // 3. Outfit & Posture Transitions
  {
    id: "hat_off",
    category: "hat_off",
    ja: "ふぅ…君と二人きりの時は、帽子を外したほうがずっと楽だな。…ねぇ、髪の毛、変になってない？",
    vi: "Phù... Khi chỉ có hai đứa mình ở nhà, tháo chiếc mũ này ra dễ chịu hơn hẳn... Này chàng, tóc thiếp không bị rối chứ?",
    fileName: "hat_off.mp3",
  },
  {
    id: "hat_on",
    category: "hat_on",
    ja: "ふっふーん！どうだい？レディ・フリーナ、いつでも完璧に決まってるでしょ？",
    vi: "Hừm hừm~ Chàng thấy sao nào? Quý cô Furina lúc nào chẳng rạng rỡ hoàn hảo hết chỗ chê chứ?",
    fileName: "hat_on.mp3",
  },
  {
    id: "posture_chat",
    category: "posture_chat",
    ja: "えへへ…テレビもいいけど、やっぱり君の顔を見つめているほうが、ずっと幸せだな…。",
    vi: "Ehehe... Xem TV cũng vui đấy, nhưng quả nhiên được quay lại ngắm gương mặt chàng thế này mới là hạnh phúc nhất...",
    fileName: "posture_chat.mp3",
  },
  {
    id: "posture_sleep",
    category: "posture_sleep",
    ja: "んぅ…君の胸、すごくあったかいね…。少しだけ、このまま目を閉じて甘えてもいい…？",
    vi: "Ưm... Lồng ngực chàng ấm quá đi mất... Cho thiếp nhắm mắt làm nũng trong lòng chàng một lát thôi nhé...?",
    fileName: "posture_sleep.mp3",
  },

  // 4. Affectionate Touch Interactions (Throttled, Non-Spammy)
  {
    id: "pat_1",
    category: "pat",
    ja: "えへへ…君の手、すごく優しくて温かいね。もっと撫でてくれてもいいんだよ？",
    vi: "Ehehe... Bàn tay chàng vừa dịu dàng lại vừa ấm nữa. Chàng cứ xoa đầu thiếp thêm chút nữa đi mà~",
    fileName: "pat_1.mp3",
  },
  {
    id: "pat_2",
    category: "pat",
    ja: "んーっ…そんなに優しくされたら、僕、君の腕の中から一生動けなくなっちゃうよ…？",
    vi: "Ưm~ Chàng cứ chiều chuộng dịu dàng thế này, thiếp sẽ chẳng muốn rời khỏi vòng tay chàng cả đời mất thôi...",
    fileName: "pat_2.mp3",
  },
  {
    id: "pat_milestone",
    category: "pat_milestone",
    ja: "あのね…昔はずっと一人で強がってたけど、今は君に甘えられる毎日が、宝物なんだ。…大好きだよ。",
    vi: "Chàng biết không... Ngày xưa thiếp cứ mãi gồng mình cô độc, còn giờ đây mỗi ngày được làm nũng bên chàng đều là báu vật. Thiếp thương chàng nhất...",
    fileName: "pat_milestone.mp3",
  },
  {
    id: "caress_1",
    category: "caress",
    ja: "ひゃっ…！ほ、頬っぺたにそんなふうに触れられたら…顔が熱くなっちゃうじゃないか…もう…！",
    vi: "Á...! Chàng... chàng cứ áp tay lên má thiếp dịu dàng như thế... mặt thiếp nóng bừng lên hết rồi đây này, kỳ ghê...!",
    fileName: "caress_1.mp3",
  },
  {
    id: "caress_2",
    category: "caress",
    ja: "ん…君の手のひら、本当に心地いいな…。ずっとこのまま、離さないでいてね…。",
    vi: "Ưm... Lòng bàn tay chàng dễ chịu thật đấy... Cứ giữ yên thế này nhé, đừng buông tay thiếp ra nha...",
    fileName: "caress_2.mp3",
  },
  {
    id: "wink_1",
    category: "wink",
    ja: "きらーん！ふふっ、僕の特等席はいつだって、君の膝の上だけだからね！",
    vi: "Ting~★ Hì hì, hàng ghế VIP độc quyền của thiếp lúc nào cũng chỉ là ở ngay trong lòng chàng thôi đó!",
    fileName: "wink_1.mp3",
  },
  {
    id: "ahoge_1",
    category: "ahoge",
    ja: "ひゃぅっ！？ちょ、ちょっと！僕のアホ毛をツンツンしないでよ！もう、いたずらっ子なんだから！",
    vi: "Á uây!? N-Này nhé! Đừng có chọc vào chỏm tóc xoăn của thiếp mà! Thiệt tình, chàng hư quá đi mất!",
    fileName: "ahoge_1.mp3",
  },
  {
    id: "ahoge_2",
    category: "ahoge",
    ja: "むぅ〜、またそこ触ったでしょ！そんなにぴょこぴょこ揺れるのが面白いのさ！？",
    vi: "Mư~ Chàng lại chạm vào chỗ đó nữa rồi! Bộ nhìn chỏm tóc thiếp nảy tưng tưng vui mắt lắm hay sao hả!?",
    fileName: "ahoge_2.mp3",
  },
  {
    id: "pout_1",
    category: "pout",
    ja: "むぅーっ…さっきから画面ばっかり見て！目の前にこんなにかわいい僕がいるのにさ！",
    vi: "Mưư~ Nãy giờ chàng cứ dán mắt vào màn hình suốt thôi! Trong khi người vợ đáng yêu nhường này đang ngồi ngay trước mắt chàng cơ mà!",
    fileName: "pout_1.mp3",
  },
  {
    id: "forgive_1",
    category: "forgive",
    ja: "ふ、ふんだ…！そんなにすぐヨシヨシしてくれたら…怒ってあげられないじゃないか…えへへ、許してあげる！",
    vi: "H-Hứ...! Chàng dỗ ngọt nhanh như thế thì làm sao thiếp giận tiếp cho nổi chứ... Ehehe, lần này thiếp tha cho chàng đó!",
    fileName: "forgive_1.mp3",
  },

  // 5. Rare Quiet Companionship Whispers (Long idle music listening)
  {
    id: "ambient_1",
    category: "ambient",
    ja: "ねぇ…時間がこのまま、ゆっくり止まっちゃえばいいのにね…。君と聴く音楽が、世界で一番好きだよ。",
    vi: "Chàng ơi... Giá mà thời gian cứ chầm chậm ngừng trôi ngay khoảnh khắc này nhỉ... Nhạc được nghe cùng chàng là thứ thiếp yêu nhất thế gian.",
    fileName: "ambient_1.mp3",
  },
  {
    id: "ambient_2",
    category: "ambient",
    ja: "ふふっ…エピクレシス歌劇場のどんな舞台より、君の膝の上のほうが、ずっと居心地がいいな…。",
    vi: "Hì hì... So với bất kỳ sân khấu lộng lẫy nào ở Viện Ca Kịch Epiclese, ngồi gọn trong lòng chàng thế này vẫn là êm ái nhất...",
    fileName: "ambient_2.mp3",
  },
];

export const FURINA_VOICELINES_BY_ID: Record<string, FurinaVoiceline> = Object.fromEntries(
  FURINA_VOICELINES.map((v) => [v.id, v]),
);

export function getFurinaAudioUrl(fileName: string): string {
  const base = import.meta.env.BASE_URL || "/";
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return `${normalizedBase}audio/furina/${fileName}`;
}
