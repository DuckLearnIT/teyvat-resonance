import type { AudioFeatures, FeatureKey, MoodId, TimeSlot } from '../types/music';

export interface MoodDefinition {
  id: MoodId;
  name: string;
  tagline: string;
  description: string;
  accentHex: string;
  glowRgba: string;
  representativeRegions: string[];
  centroid: AudioFeatures;
}

export const MOODS: MoodDefinition[] = [
  {
    id: 'chill',
    name: 'Bình Yên & Thư Giãn',
    tagline: 'Gió thoảng qua đồng cỏ Mondstadt',
    description: 'Âm hưởng acoustic nhẹ nhàng, flute, đàn harp và piano dịu êm để thả lỏng tâm trí.',
    accentHex: '#5ED4B4',
    glowRgba: 'rgba(94, 212, 180, 0.22)',
    representativeRegions: ['Mondstadt', 'Liyue', 'Fontaine'],
    centroid: {
      energy: 0.25,
      valence: 0.58,
      calmness: 0.88,
      epicness: 0.14,
      acousticness: 0.86,
      melancholy: 0.22,
      tempo: 0.28,
      vocalPresence: 0.15,
    },
  },
  {
    id: 'focus',
    name: 'Tập Trung & Học Tập',
    tagline: 'Tĩnh lặng tại Giáo Viện Sumeru',
    description: 'Nhịp điệu đều đặn, ít lời gây xao nhãng, phù hợp làm việc, đọc sách và code sâu.',
    accentHex: '#56B4F5',
    glowRgba: 'rgba(86, 180, 245, 0.22)',
    representativeRegions: ['Fontaine', 'Sumeru', 'Liyue'],
    centroid: {
      energy: 0.34,
      valence: 0.48,
      calmness: 0.76,
      epicness: 0.22,
      acousticness: 0.82,
      melancholy: 0.26,
      tempo: 0.40,
      vocalPresence: 0.08,
    },
  },
  {
    id: 'melancholy',
    name: 'Sâu Lắng & Hoài Niệm',
    tagline: 'Ánh trăng rơi trên tàn tích cũ',
    description: 'Những giai điệu da diết, suy tư của Dragonspine, Enkanomiya và các khúc bi ca.',
    accentHex: '#8E9BFF',
    glowRgba: 'rgba(142, 155, 255, 0.24)',
    representativeRegions: ['Dragonspine', 'Enkanomiya', 'Fontaine'],
    centroid: {
      energy: 0.24,
      valence: 0.18,
      calmness: 0.72,
      epicness: 0.30,
      acousticness: 0.80,
      melancholy: 0.88,
      tempo: 0.25,
      vocalPresence: 0.35,
    },
  },
  {
    id: 'epic',
    name: 'Bùng Cháy & Chiến Đấu',
    tagline: 'Khí thế rực lửa nơi chiến trường',
    description: 'Nhịp trống dồn dập, giao hưởng điện tử & nhạc chiến đấu bứt phá năng lượng.',
    accentHex: '#F26B5B',
    glowRgba: 'rgba(242, 107, 91, 0.24)',
    representativeRegions: ['Natlan', 'Inazuma', 'Liyue'],
    centroid: {
      energy: 0.90,
      valence: 0.45,
      calmness: 0.10,
      epicness: 0.94,
      acousticness: 0.32,
      melancholy: 0.22,
      tempo: 0.88,
      vocalPresence: 0.40,
    },
  },
  {
    id: 'joyful',
    name: 'Tươi Vui & Phiêu Lưu',
    tagline: 'Nhộn nhịp bến cảng Port Ormos',
    description: 'Sáng sủa, rộn ràng lễ hội, âm sắc dân gian tràn đầy sức sống và cảm hứng.',
    accentHex: '#E8B858',
    glowRgba: 'rgba(232, 184, 88, 0.24)',
    representativeRegions: ['Sumeru', 'Natlan', 'Mondstadt'],
    centroid: {
      energy: 0.68,
      valence: 0.88,
      calmness: 0.42,
      epicness: 0.32,
      acousticness: 0.72,
      melancholy: 0.08,
      tempo: 0.68,
      vocalPresence: 0.22,
    },
  },
  {
    id: 'night',
    name: 'Đêm Khuya & Dễ Ngủ',
    tagline: 'Làng Khinh Sách chìm vào sương đêm',
    description: 'Tiết tấu cực chậm, âm lượng êm mượt, nhạc đêm khuya đưa bạn vào giấc ngủ sâu.',
    accentHex: '#9BE0F6',
    glowRgba: 'rgba(155, 224, 246, 0.20)',
    representativeRegions: ['Liyue', 'Mondstadt', 'Chenyu Vale'],
    centroid: {
      energy: 0.14,
      valence: 0.38,
      calmness: 0.95,
      epicness: 0.10,
      acousticness: 0.90,
      melancholy: 0.45,
      tempo: 0.16,
      vocalPresence: 0.12,
    },
  },
  {
    id: 'dramatic',
    name: 'Kịch Tính & Bi Tráng',
    tagline: 'Khúc ca định mệnh dưới ánh đèn sân khấu',
    description: 'Cao trào cảm xúc mạnh mẽ, opera hợp xướng và những bản nhạc cốt truyện nghẹt thở.',
    accentHex: '#A77BFF',
    glowRgba: 'rgba(167, 123, 255, 0.25)',
    representativeRegions: ['Fontaine', 'Inazuma', 'Nod-Krai'],
    centroid: {
      energy: 0.74,
      valence: 0.24,
      calmness: 0.22,
      epicness: 0.86,
      acousticness: 0.48,
      melancholy: 0.68,
      tempo: 0.65,
      vocalPresence: 0.60,
    },
  },
  {
    id: 'dreamy',
    name: 'Lãng Mạn & Mộng Mơ',
    tagline: 'Dạo bước giữa làn sương biển Fontaine',
    description: 'Êm ái bay bổng, hòa âm tinh tế và đầy chất thơ cho những buổi chiều mơ màng.',
    accentHex: '#E58BD8',
    glowRgba: 'rgba(229, 139, 216, 0.22)',
    representativeRegions: ['Fontaine', 'Event & Simulanka', 'Sumeru'],
    centroid: {
      energy: 0.36,
      valence: 0.65,
      calmness: 0.78,
      epicness: 0.34,
      acousticness: 0.78,
      melancholy: 0.38,
      tempo: 0.38,
      vocalPresence: 0.42,
    },
  },
];

export const MOOD_MAP: Record<MoodId, MoodDefinition> = MOODS.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<MoodId, MoodDefinition>
);

export const FEATURE_LABELS_VI: Record<FeatureKey, string> = {
  energy: 'Năng lượng',
  valence: 'Độ tươi sáng',
  calmness: 'Độ êm dịu',
  epicness: 'Tính sử thi',
  acousticness: 'Chất mộc (Acoustic)',
  melancholy: 'Chiều sâu buồn',
  tempo: 'Nhịp độ',
  vocalPresence: 'Độ nổi giọng hát',
};

export function getCurrentTimeSlot(date = new Date()): TimeSlot {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 22) return 'evening';
  return 'late_night';
}

export const TIME_SLOT_CONFIG: Record<
  TimeSlot,
  { label: string; title: string; subtitle: string; defaultMood: MoodId }
> = {
  morning: {
    label: 'Buổi sáng',
    title: 'Bình Minh Trên Thành Mondstadt',
    subtitle: 'Khởi đầu ngày mới trong trẻo, giàu cảm hứng và nhẹ nhàng.',
    defaultMood: 'joyful',
  },
  afternoon: {
    label: 'Buổi chiều',
    title: 'Nhịp Điệu Tập Trung Chiều Tà',
    subtitle: 'Giai điệu cân bằng giúp duy trì sự tập trung và sáng tạo.',
    defaultMood: 'focus',
  },
  evening: {
    label: 'Buổi tối',
    title: 'Hoàng Hôn Thư Thái Bên Cảng Ly Nguyệt',
    subtitle: 'Lắng dịu sau một ngày dài cùng âm hưởng sâu lắng và ấm áp.',
    defaultMood: 'chill',
  },
  late_night: {
    label: 'Đêm khuya',
    title: 'Đêm Tĩnh Lặng Giữa Rừng Khinh Sách',
    subtitle: 'Tiết tấu chậm rãi, êm ái đưa tâm trí vào trạng thái nghỉ ngơi.',
    defaultMood: 'night',
  },
};

export const REGION_ACCENT_COLORS: Record<string, string> = {
  Mondstadt: '#5ED4B4',
  Dragonspine: '#9BE0F6',
  Liyue: '#E8B858',
  'The Chasm': '#C9975B',
  'Chenyu Vale': '#6BD8A7',
  Inazuma: '#A77BFF',
  Enkanomiya: '#7B8EFF',
  Sumeru: '#7CD957',
  Fontaine: '#56B4F5',
  Natlan: '#F26B5B',
  'Nod-Krai': '#9BC7F6',
  'Event & Simulanka': '#E58BD8',
  'Character & Special': '#E8C97E',
  'Teyvat & Special': '#E8C97E',
  // Honkai: Star Rail Worlds
  'Astral Express': '#F0C76E',
  'Herta Space Station': '#68C4F8',
  'Jarilo-VI': '#92D3F5',
  'Xianzhou Luofu': '#58D6A8',
  Penacony: '#E38CE8',
  Amphoreus: '#F29B58',
  Planarcadia: '#A78BFF',
  'Star Rail Special': '#E8B858',
  // Honkai Impact 3rd Arcs
  'HI3 Animated Shorts': '#FF6B8B',
  'Elysian Realm': '#F299D4',
  'Moon & Finality': '#7BA7FF',
  'APHO (St. Fountain)': '#6BE0D6',
  'HI3 Part 2 (Mars)': '#FFB56B',
  'Hyperion & Schicksal': '#B088FF',
  // Minecraft Biomes & Dimensions
  'Minecraft Overworld': '#6BD867',
  'Minecraft Caves & Trial': '#52C4B8',
  'Minecraft Nether & End': '#E86A58',
  'Minecraft Aquatic & Special': '#58B4F5',
};
