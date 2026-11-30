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

export interface SubtitleCue {
  /** Start time in seconds aligned to Furina's exact Japanese speech waveform */
  start: number;
  /** End time in seconds aligned to Furina's exact Japanese speech waveform */
  end: number;
  /** Short 1-line Vietnamese anime subtitle phrase ("thiếp – chàng") */
  text: string;
}

export interface FurinaVoiceline {
  id: string;
  category: FurinaVoiceCategory;
  ja: string;
  vi: string;
  fileName: string;
  durationSec: number;
  cues: SubtitleCue[];
}

export const FURINA_VOICELINES: FurinaVoiceline[] = [
  // 1. Time-of-Day Session Greetings
  {
    id: "greet_morning",
    category: "greet",
    ja: "ふふっ、おはよう！今日も僕の隣で、素敵な音楽から一日を始めようか？",
    vi: "Hì hì, chào buổi sáng chàng! Hôm nay lại ngồi cạnh thiếp, mở đầu ngày mới bằng một bản nhạc thật hay nhé?",
    fileName: "greet_morning.mp3",
    durationSec: 6.32,
    cues: [
      { start: 0.02, end: 1.58, text: "Hì hì, chào buổi sáng chàng!" },
      {
        start: 1.96,
        end: 6.18,
        text: "Hôm nay lại ngồi cạnh thiếp, mở đầu ngày mới bằng một bản nhạc thật hay nhé?",
      },
    ],
  },
  {
    id: "greet_evening",
    category: "greet",
    ja: "おかえりなさい！今日もお疲れさま。ほら、僕をぎゅって抱きしめて、ゆっくり休んでいいんだよ？",
    vi: "Mừng chàng đã về! Hôm nay chàng vất vả nhiều rồi. Lại đây ôm thiếp thật chặt rồi thong thả nghỉ ngơi đi nào.",
    fileName: "greet_evening.mp3",
    durationSec: 7.68,
    cues: [
      { start: 0.04, end: 2.82, text: "Mừng chàng đã về! Hôm nay chàng vất vả nhiều rồi." },
      { start: 3.22, end: 5.74, text: "Nào, lại đây ôm thiếp thật chặt..." },
      { start: 5.92, end: 7.52, text: "rồi thong thả nghỉ ngơi đi nhé?" },
    ],
  },
  {
    id: "greet_night",
    category: "greet",
    ja: "こんな夜更けまで起きてるなんて…ふふ、いいよ。今夜は眠くなるまで、僕がずっと君の腕の中にいてあげる。",
    vi: "Khuya thế này mà chàng vẫn còn thức sao... Hì, không sao đâu. Đêm nay tới lúc chàng buồn ngủ, thiếp sẽ ở gọn trong vòng tay chàng mãi thôi.",
    fileName: "greet_night.mp3",
    durationSec: 9.36,
    cues: [
      { start: 0.0, end: 2.3, text: "Khuya thế này rồi mà chàng vẫn còn thức sao..." },
      { start: 2.6, end: 4.16, text: "Hì, không sao đâu." },
      {
        start: 4.56,
        end: 9.16,
        text: "Đêm nay tới lúc chàng buồn ngủ, thiếp sẽ ở gọn trong vòng tay chàng mãi thôi.",
      },
    ],
  },

  // 2. Music & Room Context Triggers
  {
    id: "song_vaguelette",
    category: "song_vaguelette",
    ja: "あっ…『ラ・ヴァグレット』だね…。ふふっ、この歌だけはね、今夜は他の誰でもない…君ひとりのために口ずさませて？",
    vi: "A... Là 'La vaguelette' kìa... Hì hì, riêng khúc ca này thôi, đêm nay chẳng vì ai khác... hãy để thiếp khẽ ngân nga dành tặng riêng mình chàng nhé?",
    fileName: "song_vaguelette.mp3",
    durationSec: 10.16,
    cues: [
      { start: 0.04, end: 2.28, text: "A... Là “La vaguelette” kìa..." },
      { start: 2.54, end: 4.88, text: "Hì hì, riêng khúc ca này thôi nhé," },
      { start: 5.32, end: 7.3, text: "đêm nay chẳng vì một ai khác..." },
      {
        start: 7.7,
        end: 10.02,
        text: "hãy để thiếp khẽ ngân nga dành tặng riêng mình chàng nhé?",
      },
    ],
  },
  {
    id: "song_fontaine",
    category: "song_fontaine",
    ja: "わぁ…フォンテーヌの旋律だ！なんだか懐かしいな…君と一緒に聴くと、もっと綺麗だね。",
    vi: "Oa... giai điệu của Fontaine đây mà! Nghe thân thương quá đỗi... được ngồi nghe cùng chàng lại càng thấy đẹp hơn.",
    fileName: "song_fontaine.mp3",
    durationSec: 8.08,
    cues: [
      { start: 0.06, end: 2.74, text: "Oa... giai điệu của Fontaine đây mà!" },
      { start: 3.02, end: 4.8, text: "Nghe thân thương quá đỗi..." },
      { start: 5.3, end: 7.94, text: "Được ngồi nghe cùng chàng lại càng thấy đẹp hơn." },
    ],
  },
  {
    id: "song_energetic",
    category: "song_energetic",
    ja: "おぉっ、すごくドラマチックな曲だね！ふふん、僕の胸までドキドキしてきたよ！",
    vi: "Ồ~ bản nhạc này kịch tính thật đấy! Hừm hừm, làm lồng ngực thiếp cũng rộn ràng theo luôn rồi nè!",
    fileName: "song_energetic.mp3",
    durationSec: 6.8,
    cues: [
      { start: 0.04, end: 3.14, text: "Ồ, bản nhạc này kịch tính thật đấy!" },
      {
        start: 3.46,
        end: 6.66,
        text: "Hừm hừm, làm lồng ngực thiếp cũng rộn ràng theo luôn rồi nè!",
      },
    ],
  },
  {
    id: "song_calm",
    category: "song_calm",
    ja: "なんて優しい音色だろうね…。こうして君に寄りかかって聴いていると、心がすーっと溶けていくみたい…。",
    vi: "Âm sắc mới dịu dàng làm sao... Cứ thế này tựa lưng vào lòng chàng mà lắng nghe, trái tim thiếp như tan chảy mất thôi...",
    fileName: "song_calm.mp3",
    durationSec: 8.4,
    cues: [
      { start: 0.06, end: 2.32, text: "Âm sắc mới dịu dàng làm sao..." },
      { start: 2.92, end: 5.44, text: "Cứ thế này tựa lưng vào lòng chàng mà lắng nghe," },
      { start: 5.74, end: 8.22, text: "trái tim thiếp như tan chảy mất thôi..." },
    ],
  },
  {
    id: "like_track",
    category: "like_track",
    ja: "えへへ、この曲がお気に入りなんだね！君の好きなもの、僕がぜーんぶ覚えておくからね！",
    vi: "Ehehe, chàng ưng bản nhạc này lắm phải không! Mọi thứ chàng yêu thích, thiếp đều sẽ ghi nhớ hết đó nha!",
    fileName: "like_track.mp3",
    durationSec: 7.04,
    cues: [
      { start: 0.02, end: 2.86, text: "Ehehe, chàng ưng bản nhạc này lắm phải không!" },
      {
        start: 3.38,
        end: 6.84,
        text: "Mọi thứ chàng yêu thích, thiếp đều sẽ ghi nhớ hết đó nha!",
      },
    ],
  },
  {
    id: "welcome_back",
    category: "welcome_back",
    ja: "あ、やっと戻ってきた！もう、ずっと良い子で待ってたんだからね？ご褒美に頭なでてよ！",
    vi: "A, cuối cùng chàng cũng quay lại rồi! Thiếp đã ngồi ngoan đợi chàng suốt nãy giờ đó, mau xoa đầu thưởng cho thiếp đi!",
    fileName: "welcome_back.mp3",
    durationSec: 7.12,
    cues: [
      { start: 0.04, end: 2.2, text: "A, cuối cùng chàng cũng quay lại rồi!" },
      { start: 2.34, end: 4.92, text: "Thiếp đã ngồi ngoan đợi chàng suốt nãy giờ đó nha?" },
      { start: 5.24, end: 7.0, text: "Mau xoa đầu thưởng cho thiếp đi!" },
    ],
  },
  {
    id: "tv_power_off",
    category: "tv_power_off",
    ja: "テレビ、消しちゃうの？…ふふ、暗くなったら、君の鼓動がもっと近くで聴こえるね…。",
    vi: "Chàng tắt TV đi sao?... Hì, phòng tối thế này lại càng nghe rõ nhịp tim ấm áp của chàng hơn đó...",
    fileName: "tv_power_off.mp3",
    durationSec: 7.2,
    cues: [
      { start: 0.04, end: 1.54, text: "Chàng tắt TV đi sao...?" },
      { start: 2.16, end: 4.3, text: "Hì, lúc căn phòng tối lại thế này," },
      { start: 4.44, end: 7.06, text: "nhịp tim của chàng lại càng nghe rõ hơn đó..." },
    ],
  },

  // 3. Outfit & Posture Transitions
  {
    id: "hat_off",
    category: "hat_off",
    ja: "ふぅ…君と二人きりの時は、帽子を外したほうがずっと楽だな。…ねぇ、髪の毛、変になってない？",
    vi: "Phù... Khi chỉ có hai đứa mình, tháo mũ ra dễ chịu hơn hẳn... Này chàng, tóc thiếp không bị rối chứ?",
    fileName: "hat_off.mp3",
    durationSec: 9.12,
    cues: [
      {
        start: 0.06,
        end: 5.78,
        text: "Phù... Khi chỉ có hai đứa mình, tháo mũ ra dễ chịu hơn hẳn.",
      },
      { start: 6.52, end: 8.92, text: "Này chàng... tóc thiếp không bị rối chứ?" },
    ],
  },
  {
    id: "hat_on",
    category: "hat_on",
    ja: "ふっふーん！どうだい？レディ・フリーナ、いつでも完璧に決まってるでしょ？",
    vi: "Hừm hừm~ Chàng thấy sao nào? Quý cô Furina lúc nào chẳng rạng rỡ hoàn hảo hết chỗ chê chứ?",
    fileName: "hat_on.mp3",
    durationSec: 5.6,
    cues: [
      { start: 0.02, end: 3.08, text: "Hừm hừm! Chàng thấy sao nào?" },
      {
        start: 3.3,
        end: 5.46,
        text: "Quý cô Furina lúc nào chẳng rạng rỡ hoàn hảo chứ?",
      },
    ],
  },
  {
    id: "posture_chat",
    category: "posture_chat",
    ja: "えへへ…テレビもいいけど、やっぱり君の顔を見つめているほうが、ずっと幸せだな…。",
    vi: "Ehehe... Xem TV cũng vui đấy, nhưng quả nhiên được ngắm gương mặt chàng thế này mới là hạnh phúc nhất...",
    fileName: "posture_chat.mp3",
    durationSec: 7.44,
    cues: [
      { start: 0.06, end: 2.76, text: "Ehehe... Xem TV cũng vui đấy," },
      {
        start: 3.02,
        end: 7.32,
        text: "nhưng được ngắm gương mặt chàng thế này mới là hạnh phúc nhất...",
      },
    ],
  },
  {
    id: "posture_sleep",
    category: "posture_sleep",
    ja: "んぅ…君の胸、すごくあったかいね…。少しだけ、このまま目を閉じて甘えてもいい…？",
    vi: "Ưm... Lồng ngực chàng ấm quá đi mất... Cho thiếp nhắm mắt làm nũng trong lòng chàng một lát thôi nhé...?",
    fileName: "posture_sleep.mp3",
    durationSec: 8.56,
    cues: [
      { start: 0.06, end: 4.2, text: "Ưm... Lồng ngực chàng ấm quá đi mất..." },
      {
        start: 5.0,
        end: 8.44,
        text: "Cho thiếp nhắm mắt làm nũng trong lòng chàng một lát thôi nhé...?",
      },
    ],
  },

  // 4. Affectionate Touch Interactions
  {
    id: "pat_1",
    category: "pat",
    ja: "えへへ…君の手、すごく優しくて温かいね。もっと撫でてくれてもいいんだよ？",
    vi: "Ehehe... Bàn tay chàng vừa dịu dàng lại vừa ấm nữa. Chàng cứ xoa đầu thiếp thêm chút nữa đi mà~",
    fileName: "pat_1.mp3",
    durationSec: 7.2,
    cues: [
      { start: 0.06, end: 4.86, text: "Ehehe... Bàn tay chàng vừa dịu dàng lại vừa ấm nữa." },
      { start: 5.26, end: 7.06, text: "Chàng cứ xoa đầu thiếp thêm chút nữa đi mà~" },
    ],
  },
  {
    id: "pat_2",
    category: "pat",
    ja: "んーっ…そんなに優しくされたら、僕、君の腕の中から一生動けなくなっちゃうよ…？",
    vi: "Ưm~ Chàng cứ chiều chuộng thiếp thế này, thiếp sẽ chẳng thể rời khỏi vòng tay chàng cả đời mất thôi...",
    fileName: "pat_2.mp3",
    durationSec: 8.08,
    cues: [
      { start: 0.08, end: 3.06, text: "Ưm... Chàng cứ chiều chuộng thiếp thế này," },
      {
        start: 3.64,
        end: 7.88,
        text: "thiếp sẽ chẳng thể rời khỏi vòng tay chàng cả đời mất thôi...",
      },
    ],
  },
  {
    id: "pat_milestone",
    category: "pat_milestone",
    ja: "あのね…昔はずっと一人で強がってたけど、今は君に甘えられる毎日が、宝物なんだ。…大好きだよ。",
    vi: "Chàng biết không... Ngày xưa thiếp cứ mãi một mình gồng gánh, còn giờ đây mỗi ngày được làm nũng bên chàng đều là báu vật. Thiếp thương chàng nhất...",
    fileName: "pat_milestone.mp3",
    durationSec: 9.76,
    cues: [
      {
        start: 0.02,
        end: 4.12,
        text: "Chàng biết không... Ngày xưa thiếp cứ mãi một mình gồng gánh,",
      },
      {
        start: 4.5,
        end: 8.06,
        text: "còn giờ đây mỗi ngày được làm nũng bên chàng đều là báu vật.",
      },
      { start: 8.76, end: 9.66, text: "Thiếp thương chàng nhất..." },
    ],
  },
  {
    id: "caress_1",
    category: "caress",
    ja: "ひゃっ…！ほ、頬っぺたにそんなふうに触れられたら…顔が熱くなっちゃうじゃないか…もう…！",
    vi: "Á...! Chàng cứ chạm lên má thiếp dịu dàng như thế... mặt thiếp nóng bừng lên hết rồi đây này, kỳ ghê...!",
    fileName: "caress_1.mp3",
    durationSec: 7.92,
    cues: [
      { start: 0.04, end: 1.18, text: "Á...!" },
      { start: 1.54, end: 4.28, text: "Chàng cứ chạm lên má thiếp dịu dàng như thế..." },
      { start: 4.44, end: 7.66, text: "mặt thiếp nóng bừng lên hết rồi đây này, kỳ ghê...!" },
    ],
  },
  {
    id: "caress_2",
    category: "caress",
    ja: "ん…君の手のひら、本当に心地いいな…。ずっとこのまま、離さないでいてね…。",
    vi: "Ưm... Lòng bàn tay chàng thật sự dễ chịu quá... Cứ giữ yên thế này nhé, đừng buông thiếp ra nha...",
    fileName: "caress_2.mp3",
    durationSec: 7.84,
    cues: [
      { start: 0.06, end: 4.48, text: "Ưm... Lòng bàn tay chàng thật sự dễ chịu quá..." },
      { start: 4.98, end: 7.68, text: "Cứ giữ yên thế này nhé, đừng buông thiếp ra nha..." },
    ],
  },
  {
    id: "wink_1",
    category: "wink",
    ja: "きらーん！ふふっ、僕の特等席はいつだって、君の膝の上だけだからね！",
    vi: "Ting~★ Hì hì, ghế VIP độc quyền của thiếp lúc nào cũng là ở ngay trong lòng chàng đó!",
    fileName: "wink_1.mp3",
    durationSec: 6.32,
    cues: [
      { start: 0.02, end: 0.84, text: "Ting~★" },
      {
        start: 1.1,
        end: 6.24,
        text: "Hì hì, ghế VIP độc quyền của thiếp lúc nào cũng là ở trong lòng chàng đó!",
      },
    ],
  },
  {
    id: "ahoge_1",
    category: "ahoge",
    ja: "ひゃぅっ！？ちょ、ちょっと！僕のアホ毛をツンツンしないでよ！もう、いたずらっ子なんだから！",
    vi: "Á uây!? N-Này nhé! Đừng có chọc vào chỏm tóc xoăn của thiếp mà! Thiệt tình, chàng hư quá đi mất!",
    fileName: "ahoge_1.mp3",
    durationSec: 7.36,
    cues: [
      { start: 0.04, end: 1.84, text: "Á uây!? N-Này nhé!" },
      { start: 2.02, end: 4.6, text: "Đừng có chọc vào chỏm tóc xoăn của thiếp mà!" },
      { start: 4.86, end: 7.18, text: "Thiệt tình, chàng hư quá đi mất!" },
    ],
  },
  {
    id: "ahoge_2",
    category: "ahoge",
    ja: "むぅ〜、またそこ触ったでしょ！そんなにぴょこぴょこ揺れるのが面白いのさ！？",
    vi: "Mư~ Chàng lại chạm vào chỗ đó nữa rồi! Bộ nhìn chỏm tóc thiếp nảy tưng tưng vui mắt lắm hả!?",
    fileName: "ahoge_2.mp3",
    durationSec: 6.24,
    cues: [
      { start: 0.02, end: 2.88, text: "Mư~ Chàng lại chạm vào chỗ đó nữa rồi!" },
      { start: 3.24, end: 6.06, text: "Bộ nhìn chỏm tóc thiếp nảy tưng tưng vui mắt lắm hả!?" },
    ],
  },
  {
    id: "pout_1",
    category: "pout",
    ja: "むぅーっ…さっきから画面ばっかり見て！目の前にこんなにかわいい僕がいるのにさ！",
    vi: "Mưư~ Nãy giờ chàng cứ dán mắt vào màn hình suốt! Trong khi thiếp đáng yêu thế này đang ngồi ngay trước mắt chàng cơ mà!",
    fileName: "pout_1.mp3",
    durationSec: 7.04,
    cues: [
      { start: 0.04, end: 3.62, text: "Mưư~ Nãy giờ chàng cứ dán mắt vào màn hình suốt!" },
      {
        start: 3.9,
        end: 6.92,
        text: "Trong khi thiếp đáng yêu thế này đang ngồi ngay trước mắt chàng cơ mà!",
      },
    ],
  },
  {
    id: "forgive_1",
    category: "forgive",
    ja: "ふ、ふんだ…！そんなにすぐヨシヨシしてくれたら…怒ってあげられないじゃないか…えへへ、許してあげる！",
    vi: "H-Hứ...! Chàng dỗ ngọt nhanh thế thì làm sao thiếp giận tiếp cho nổi chứ... Ehehe, lần này thiếp tha cho chàng đó!",
    fileName: "forgive_1.mp3",
    durationSec: 8.32,
    cues: [
      { start: 0.06, end: 1.26, text: "H-Hứ...!" },
      {
        start: 1.56,
        end: 5.68,
        text: "Chàng dỗ ngọt nhanh thế thì làm sao thiếp giận tiếp cho nổi chứ...",
      },
      { start: 6.12, end: 8.18, text: "Ehehe, lần này thiếp tha cho chàng đó!" },
    ],
  },

  // 5. Rare Quiet Companionship Whispers
  {
    id: "ambient_1",
    category: "ambient",
    ja: "ねぇ…時間がこのまま、ゆっくり止まっちゃえばいいのにね…。君と聴く音楽が、世界で一番好きだよ。",
    vi: "Chàng ơi... Giá mà thời gian cứ chầm chậm ngừng trôi ngay lúc này nhỉ... Nhạc được nghe cùng chàng là thứ thiếp yêu nhất thế gian.",
    fileName: "ambient_1.mp3",
    durationSec: 9.04,
    cues: [
      {
        start: 0.02,
        end: 4.82,
        text: "Chàng ơi... Giá mà thời gian cứ chầm chậm ngừng trôi ngay lúc này nhỉ...",
      },
      {
        start: 5.46,
        end: 8.9,
        text: "Nhạc được nghe cùng chàng là thứ thiếp yêu nhất thế gian.",
      },
    ],
  },
  {
    id: "ambient_2",
    category: "ambient",
    ja: "ふふっ…エピクレシス歌劇場のどんな舞台より、君の膝の上のほうが、ずっと居心地がいいな…。",
    vi: "Hì hì... Hơn bất kỳ sân khấu nào ở Viện Ca Kịch Epiclese, ngồi gọn trong lòng chàng thế này vẫn là êm ái nhất...",
    fileName: "ambient_2.mp3",
    durationSec: 8.08,
    cues: [
      {
        start: 0.04,
        end: 3.94,
        text: "Hì hì... Hơn bất kỳ sân khấu nào ở Viện Ca Kịch Epiclese,",
      },
      {
        start: 4.18,
        end: 7.9,
        text: "ngồi gọn trong lòng chàng thế này vẫn là êm ái nhất...",
      },
    ],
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
