import type { CompanionId } from '../types/music';

export interface CompanionSpec {
  id: Exclude<CompanionId, 'none'>;
  name: string;
  shortName: string;
  game: 'genshin' | 'hsr';
  faction: string;
  accentHex: string;
  pmxDir: string;
  pmxFile: string;
  avatarPath: string;
  patLines: string[];
  caressLines?: string[];
  ahogeLines?: string[];
  poutLines?: string[];
  favoriteRegions?: string[];
}

export const MMD_CDN_BASE = 'https://phoshco.github.io';

export function encodeCdnPath(relPath: string): string {
  const segments = relPath
    .replace(/\\/g, '/')
    .split('/')
    .filter((s) => s.length > 0 && s !== '.');
  return `${MMD_CDN_BASE}/${segments.map((s) => encodeURIComponent(s)).join('/')}`;
}

export const COMPANION_ROSTER: CompanionSpec[] = [
  // ── Genshin Impact (10 iconic characters) ──
  {
    id: 'furina',
    name: 'Furina',
    shortName: 'Furina',
    game: 'genshin',
    faction: 'Fontaine',
    accentHex: '#5AB8FF',
    pmxDir: 'gi/chars/Furina/Furina',
    pmxFile: '【芙宁娜】.pmx',
    avatarPath: 'gi/Genshin/Furina.png',
    favoriteRegions: ['Fontaine'],
    patLines: [
      'Furina: "Ehehe... Tay chàng vừa dịu dàng lại vừa ấm nữa, cứ xoa đầu thiếp thêm chút nữa đi mà~"',
      'Furina: "Ở ngoài diễn vai đại minh tinh cả ngày... về ngồi gọn trong vòng tay chàng thế này là êm nhất~"',
      'Furina: "Ưm~ Chàng cứ chiều chuộng thế này, thiếp sẽ chẳng muốn rời khỏi lòng chàng cả đời mất thôi..."',
      'Furina: "Suỵt~ đoạn giai điệu này dịu êm lắm, chàng ôm thiếp chặt thêm chút nữa đi!"',
      'Furina: "Hì hì, hàng ghế VIP độc quyền của thiếp lúc nào cũng là ở ngay trong lòng chàng đó!"',
    ],
    caressLines: [
      'Furina: "Á...! Chàng áp tay lên má thiếp dịu dàng thế này... mặt thiếp nóng bừng lên hết rồi đây này!"',
      'Furina: "Ưm... Lòng bàn tay chàng dễ chịu thật đấy... Cứ giữ yên thế này nhé, đừng buông tay thiếp ra nha..."',
      'Furina: "Tim chàng đang đập nhanh hơn cả nhịp bài hát rồi kìa... Thiếp nghe thấy hết đó nha~♥"',
      'Furina: "Cứ chiều thiếp thế này là thiếp quen thói làm nũng với chàng suốt ngày luôn cho xem~"',
    ],
    ahogeLines: [
      'Furina: "Á uây!? Đừng có chọc vào chỏm tóc xoăn của thiếp mà! Chàng hư quá đi mất~!"',
      'Furina: "Mư~ Chỏm tóc này cứ thấy chàng là tự động nảy tít lên, chẳng giấu nổi cảm xúc gì hết!"',
      'Furina: "Này nhé~ chỉ một mình chàng mới được phép chạm vào chỏm tóc của quý cô Furina thôi đấy!"',
    ],
    poutLines: [
      'Furina: "Mưư~ Nãy giờ chàng cứ dán mắt vào màn hình suốt! Trong khi thiếp đang ngồi ngay trước mắt chàng cơ mà!"',
      'Furina: "Ơ kìa~ ngồi trong lòng chàng nãy giờ mà chưa được xoa đầu cái nào, thiếp dỗi 5 phút luôn!"',
      'Furina: "Hừm! Muốn thiếp hết dỗi thì mau dỗ thiếp rồi bật ngay một bản nhạc Fontaine đền đi~"',
    ],
  },
  {
    id: 'columbina',
    name: 'Columbina',
    shortName: 'Columbina',
    game: 'genshin',
    faction: 'Nod-Krai',
    accentHex: '#F5B7D2',
    pmxDir: 'gi/chars/Columbina',
    pmxFile: 'Columbina.pmx',
    avatarPath: 'gi/Genshin/Columbina.png',
    favoriteRegions: ['Snezhnaya', 'Nod-Krai'],
    patLines: [
      'Columbina: "Giai điệu này... dịu dàng như một giấc mộng đêm trăng vậy~♪"',
      'Columbina: "Tay bạn ấm thật đấy... cho mình tựa thêm một lát nhé."',
      'Columbina: "Hưm~ mình cũng muốn ngân nga theo tiếng băng từ này..."',
    ],
  },
  {
    id: 'hutao',
    name: 'Hu Tao',
    shortName: 'Hu Tao',
    game: 'genshin',
    faction: 'Liyue',
    accentHex: '#FF7058',
    pmxDir: 'gi/chars/Hu Tao/Hu Tao',
    pmxFile: '胡桃.pmx',
    avatarPath: 'gi/Genshin/Hu Tao.png',
    favoriteRegions: ['Liyue'],
    patLines: [
      'Hu Tao: "Hì hì~ ngồi ké trong lòng bạn nghe nhạc đêm hợp gu quá trời luôn!"',
      'Hu Tao: "Ê nè, xoa rối mũ của bổn đường chủ bây giờ~ Nhưng mà thích lắm đó!"',
      'Hu Tao: "Đêm khuya bật băng VHS lofi thế này mới đúng chất chứ~♪"',
    ],
  },
  {
    id: 'raiden',
    name: 'Raiden Shogun',
    shortName: 'Raiden',
    game: 'genshin',
    faction: 'Inazuma',
    accentHex: '#B482FF',
    pmxDir: 'gi/chars/Raiden Shogun/Raiden Shogun',
    pmxFile: '雷电将军.pmx',
    avatarPath: 'gi/Genshin/Raiden Shogun.png',
    favoriteRegions: ['Inazuma'],
    patLines: [
      'Ei: "Khoảnh khắc tĩnh lặng nghe nhạc bên ngươi... cũng là một dạng Vĩnh Hằng."',
      'Ei: "Chiếc hộp phát hình nhỏ này thú vị thật đấy. Cứ tiếp tục phát đi."',
      'Ei: "Cảm giác yên bình này... lâu lắm rồi ta mới được tận hưởng."',
    ],
  },
  {
    id: 'nahida',
    name: 'Nahida',
    shortName: 'Nahida',
    game: 'genshin',
    faction: 'Sumeru',
    accentHex: '#8EE369',
    pmxDir: 'gi/chars/Nahida',
    pmxFile: '纳西妲.pmx',
    avatarPath: 'gi/Genshin/Nahida.png',
    favoriteRegions: ['Sumeru'],
    patLines: [
      'Nahida: "Mỗi cuộn băng giống như một giấc mơ nhỏ được cất giữ cẩn thận vậy~"',
      'Nahida: "Hì, ngồi đây vừa ấm vừa nghe rõ từng nốt nhạc luôn!"',
      'Nahida: "Cảm ơn bạn nhé, hôm nay mình học thêm được thật nhiều giai điệu đẹp."',
    ],
  },
  {
    id: 'citlali',
    name: 'Citlali',
    shortName: 'Citlali',
    game: 'genshin',
    faction: 'Natlan',
    accentHex: '#A8D8FF',
    pmxDir: 'gi/chars/Citlali/Citlali',
    pmxFile: '茜特拉莉.pmx',
    avatarPath: 'gi/Genshin/Citlali.png',
    favoriteRegions: ['Natlan'],
    patLines: [
      'Citlali: "N-Này! Ai cho xoa đầu bà Citlali hả... Mà thôi, ngồi thêm chút nữa cũng được!"',
      'Citlali: "Phòng tối bật TV cũ nghe nhạc thế này... hợp đọc tiểu thuyết phết nhỉ."',
      'Citlali: "Hừm, gu chọn băng của ngươi hôm nay khá khen đấy~"',
    ],
  },
  {
    id: 'navia',
    name: 'Navia',
    shortName: 'Navia',
    game: 'genshin',
    faction: 'Fontaine',
    accentHex: '#F2C56B',
    pmxDir: 'gi/chars/Navia',
    pmxFile: '娜维娅.pmx',
    avatarPath: 'gi/Genshin/Navia.png',
    favoriteRegions: ['Fontaine'],
    patLines: [
      'Navia: "Cộng sự ơi~ vừa nghe nhạc vừa nhâm nhi macaron cùng mình nhé!"',
      'Navia: "Hehe, chỗ ngồi VIP ngay trước màn hình của Cộng sự êm số một luôn!"',
      'Navia: "Bài này làm mình muốn khiêu vũ nhẹ theo nhịp quá đi~♪"',
    ],
  },
  {
    id: 'yaemiko',
    name: 'Yae Miko',
    shortName: 'Yae Miko',
    game: 'genshin',
    faction: 'Inazuma',
    accentHex: '#FFB0D6',
    pmxDir: 'gi/chars/Yae Miko/Yae Miko',
    pmxFile: '八重神子.pmx',
    avatarPath: 'gi/Genshin/Yae Miko.png',
    favoriteRegions: ['Inazuma'],
    patLines: [
      'Yae Miko: "Fufu~ gan lớn lắm mới dám chạm vào tai hồ ly của ta đấy nhóc con~"',
      'Yae Miko: "Không gian riêng tư thế này... rất hợp để nghe những bản nhạc đêm."',
      'Yae Miko: "Cứ chọn cuộn băng ngươi thích đi, ta đang rất tận hưởng đấy."',
    ],
  },
  {
    id: 'arlecchino',
    name: 'Arlecchino',
    shortName: 'Arlecchino',
    game: 'genshin',
    faction: 'Fatui',
    accentHex: '#E64856',
    pmxDir: 'gi/chars/Arlecchino/Arlecchino',
    pmxFile: '仆人.pmx',
    avatarPath: 'gi/Genshin/Arlecchino.png',
    favoriteRegions: ['Fontaine', 'Snezhnaya'],
    patLines: [
      'Arlecchino: "Hiếm khi có một buổi tối yên ả không công vụ thế này. Khá dễ chịu đấy."',
      'Arlecchino: "Ngươi to gan thật... nhưng hôm nay ta sẽ cho phép sự thân mật này."',
      'Arlecchino: "Âm thanh mộc của băng từ cũ có chiều sâu rất riêng."',
    ],
  },
  {
    id: 'ganyu',
    name: 'Ganyu',
    shortName: 'Ganyu',
    game: 'genshin',
    faction: 'Liyue',
    accentHex: '#7CC4FF',
    pmxDir: 'gi/chars/Ganyu/Ganyu',
    pmxFile: '甘雨.pmx',
    avatarPath: 'gi/Genshin/Ganyu.png',
    favoriteRegions: ['Liyue'],
    patLines: [
      'Ganyu: "Ưm... cẩn thận chạm trúng sừng của mình... Nh-nhưng ngồi tựa thế này ấm lắm..."',
      'Ganyu: "Nghe nhạc êm quá... mắt mình cứ díu lại lúc nào không hay..."',
      'Ganyu: "Cho mình nghỉ ngơi nghe hết cuộn băng này cùng bạn nhé..."',
    ],
  },

  // ── Honkai: Star Rail (8 iconic characters) ──
  {
    id: 'firefly',
    name: 'Firefly',
    shortName: 'Firefly',
    game: 'hsr',
    faction: 'Penacony',
    accentHex: '#7CE8C8',
    pmxDir: 'hsr/chars/Firefly/Firefly',
    pmxFile: '流萤3.0.pmx',
    avatarPath: 'hsr/HSR/Firefly.png',
    favoriteRegions: ['Penacony'],
    patLines: [
      'Firefly: "Ngồi gọn trong lòng bạn nghe nhạc thế này... mình ước thời gian trôi chậm lại."',
      'Firefly: "Hì~ ánh đèn TV hắt lên ấm áp y như căn cứ bí mật của tụi mình vậy!"',
      'Firefly: "Dù là trong mơ hay thực tại, được nghe nhạc cùng bạn vẫn là tuyệt nhất."',
    ],
  },
  {
    id: 'robin',
    name: 'Robin',
    shortName: 'Robin',
    game: 'hsr',
    faction: 'Penacony',
    accentHex: '#D5B5FF',
    pmxDir: 'hsr/chars/Robin/Robin',
    pmxFile: '星穹铁道—知更鸟（改）.pmx',
    avatarPath: 'hsr/HSR/Robin.png',
    favoriteRegions: ['Penacony'],
    patLines: [
      'Robin: "Để mình khẽ ngân nga theo giai điệu này cho riêng mình bạn nghe nhé~♪"',
      'Robin: "Hì, cẩn thận vướng đôi cánh nhỏ sau tai mình nè~ Ấm áp thật đấy."',
      'Robin: "Âm nhạc luôn kết nối hai trái tim gần nhau hơn, đúng không?"',
    ],
  },
  {
    id: 'kafka',
    name: 'Kafka',
    shortName: 'Kafka',
    game: 'hsr',
    faction: 'Stellaron Hunters',
    accentHex: '#C4699B',
    pmxDir: 'hsr/chars/Kafka',
    pmxFile: '卡芙卡.pmx',
    avatarPath: 'hsr/HSR/Kafka.png',
    favoriteRegions: ['Herta & Astral Express', 'Penacony'],
    patLines: [
      'Kafka: "Suỵt... cứ thả lỏng người ra nào, nghe hết bản nhạc này cùng tôi nhé~"',
      'Kafka: "Fufu, cảm giác này không tệ chút nào... đúng như kịch bản của Elio."',
      'Kafka: "Tôi rất thích tiếng violon và tiếng băng từ lạo xạo dịu êm này."',
    ],
  },
  {
    id: 'castorice',
    name: 'Castorice',
    shortName: 'Castorice',
    game: 'hsr',
    faction: 'Amphoreus',
    accentHex: '#B98EFF',
    pmxDir: 'hsr/chars/Castorice/Castorice',
    pmxFile: '星穹铁道—遐蝶2.pmx',
    avatarPath: 'hsr/HSR/Castorice.png',
    favoriteRegions: ['Amphoreus'],
    patLines: [
      'Castorice: "Được ở gần bạn mà không sợ làm tổn thương bạn... mình hạnh phúc lắm..."',
      'Castorice: "Hơi ấm từ bàn tay bạn... dịu dàng như nắng sớm Amphoreus vậy."',
      'Castorice: "Chúng mình cùng lắng nghe thêm vài cuộn băng nữa nhé?"',
    ],
  },
  {
    id: 'march7th',
    name: 'March 7th',
    shortName: 'March 7th',
    game: 'hsr',
    faction: 'Astral Express',
    accentHex: '#FF9EC8',
    pmxDir: 'hsr/chars/March 7th/March 7th (Preservation)',
    pmxFile: '三月七 1.0.pmx',
    avatarPath: 'hsr/HSR/March 7th.png',
    favoriteRegions: ['Herta & Astral Express', 'Jarilo-VI'],
    patLines: [
      'March 7th: "Oa~ chiếc TV cổ điển này lên hình retro xinh xỉu, chụp tấm ảnh kỷ niệm đi!"',
      'March 7th: "Hehe, ngồi đây vừa êm vừa xem MV rõ nét nhất luôn á!"',
      'March 7th: "Bài tiếp theo bật bài nào vui tươi nhún nhảy cùng mình nha~♪"',
    ],
  },
  {
    id: 'acheron',
    name: 'Acheron',
    shortName: 'Acheron',
    game: 'hsr',
    faction: 'Self-Annihilator',
    accentHex: '#A36BFF',
    pmxDir: 'hsr/chars/Acheron/Acheron',
    pmxFile: '星穹铁道—黄泉（轴修复）.pmx',
    avatarPath: 'hsr/HSR/Acheron.png',
    favoriteRegions: ['Penacony'],
    patLines: [
      'Acheron: "Ký ức có thể phai mờ... nhưng giai điệu ấm áp lúc này, tôi sẽ nhớ mãi."',
      'Acheron: "Tôi đi lạc vào căn phòng này... nhưng xem ra đây là một nơi rất bình yên."',
      'Acheron: "Cứ tựa như cơn mưa ngoài kia đã tạnh hẳn vậy. Cảm ơn ngươi."',
    ],
  },
  {
    id: 'silverwolf',
    name: 'Silver Wolf',
    shortName: 'Silver Wolf',
    game: 'hsr',
    faction: 'Stellaron Hunters',
    accentHex: '#7BA0FF',
    pmxDir: 'hsr/chars/Silver Wolf',
    pmxFile: '银狼.pmx',
    avatarPath: 'hsr/HSR/Silver Wolf.png',
    favoriteRegions: ['Herta & Astral Express', 'Punklorde'],
    patLines: [
      'Silver Wolf: "Chậc, đừng làm rối tóc lúc tôi đang chill nghe BGM game chứ~"',
      'Silver Wolf: "CRT TV + đầu băng VHS à? Đồ cổ hệ xịn đấy, duyệt 10 điểm!"',
      'Silver Wolf: "Bật list nhạc đêm đi, ngồi tựa thế này cày game là hết nước chấm."',
    ],
  },
  {
    id: 'blackswan',
    name: 'Black Swan',
    shortName: 'Black Swan',
    game: 'hsr',
    faction: 'Garden of Recollection',
    accentHex: '#9C84F5',
    pmxDir: 'hsr/chars/Black Swan',
    pmxFile: '星穹铁道—黑天鹅（优化）.pmx',
    avatarPath: 'hsr/HSR/Black Swan.png',
    favoriteRegions: ['Penacony'],
    patLines: [
      'Black Swan: "Khoảnh khắc dịu dàng này sẽ trở thành mảnh ký ức lấp lánh nhất đêm nay~"',
      'Black Swan: "Fufu~ nhịp tim của cưng đang hòa cùng nhịp bản nhạc rồi kìa."',
      'Black Swan: "Hãy cứ chọn cuộn băng theo trực giác... tôi luôn ở ngay đây lắng nghe."',
    ],
  },
];

export const COMPANION_MAP: Record<Exclude<CompanionId, 'none'>, CompanionSpec> =
  Object.fromEntries(COMPANION_ROSTER.map((c) => [c.id, c])) as Record<
    Exclude<CompanionId, 'none'>,
    CompanionSpec
  >;
