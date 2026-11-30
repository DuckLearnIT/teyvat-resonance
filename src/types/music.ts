export type GameId = 'genshin' | 'hsr' | 'hi3' | 'minecraft';

export type GameFilter = 'all' | GameId;

export type VocalType = 'lyrical' | 'choral' | 'instrumental';

export type VocalFilter = 'all' | 'vocal' | 'lyrical' | 'choral' | 'instrumental';

export type MoodId =
  | 'chill'
  | 'focus'
  | 'melancholy'
  | 'epic'
  | 'joyful'
  | 'night'
  | 'dramatic'
  | 'dreamy';

export type TimeSlot = 'morning' | 'afternoon' | 'evening' | 'late_night';

export type TrackContext =
  | 'overworld'
  | 'town'
  | 'combat'
  | 'boss'
  | 'domain'
  | 'story'
  | 'character'
  | 'special';

export interface AudioFeatures {
  energy: number;
  valence: number;
  calmness: number;
  epicness: number;
  acousticness: number;
  melancholy: number;
  tempo: number;
  vocalPresence: number;
}

export type FeatureKey = keyof AudioFeatures;

export interface Track {
  id: string;
  game?: GameId;
  title: string;
  altTitle?: string;
  albumId: string;
  album: string;
  disc: number;
  trackNumber: number;
  releaseDate?: string;
  durationSec: number;
  region: string;
  context: TrackContext;
  dayNight?: 'day' | 'night' | 'dusk' | 'dawn';
  vocalType: VocalType;
  hasVocals: boolean;
  vocalLanguage?: string;
  vocalists: string[];
  composers: string[];
  instruments: string[];
  usageSummary?: string;
  youtubeId?: string;
  spotifyId?: string;
  previewUrl?: string;
  coverUrl: string;
  features: AudioFeatures;
  moods: MoodId[];
  primaryMood: MoodId;
}

export interface Album {
  id: string;
  game?: GameId;
  title: string;
  releaseDate?: string;
  group: string;
  type: string;
  coverUrl: string;
  trackCount: number;
  vocalCount: number;
  playableCount: number;
  primaryRegion: string;
  spotifyId?: string;
  youtubePlaylistId?: string;
}

export type InteractionType =
  | 'LIKE'
  | 'DISLIKE'
  | 'LISTEN_COMPLETE'
  | 'LISTEN_PARTIAL'
  | 'SKIP_EARLY'
  | 'SKIP_MID'
  | 'REPLAY'
  | 'ADD_TO_PLAYLIST';

export interface InteractionEvent {
  id: string;
  trackId: string;
  type: InteractionType;
  moodId: MoodId;
  timestamp: number;
  listenRatio: number;
  timeSlot: TimeSlot;
}

export interface TrackUserStats {
  playCount: number;
  completeCount: number;
  skipCount: number;
  liked: boolean;
  disliked: boolean;
  lastPlayedAt: number;
}

export interface UserTasteProfile {
  version: number;
  updatedAt: number;
  totalEvents: number;
  effectiveEventWeight: number;
  confidence: number;
  globalVector: AudioFeatures;
  moodVectors: Record<MoodId, AudioFeatures>;
  moodWeights: Record<MoodId, number>;
  regionAffinity: Record<string, number>;
  gameAffinity?: Record<GameId, number>;
  vocalTypeAffinity: Record<VocalType, number>;
  composerAffinity: Record<string, number>;
  albumAffinity: Record<string, number>;
  timeSlotMoodPriors: Record<TimeSlot, Partial<Record<MoodId, number>>>;
  trackStats: Record<string, TrackUserStats>;
}

export interface SessionSignal {
  trackId: string;
  type: InteractionType;
  features: AudioFeatures;
  timestamp: number;
}

export interface ScoreBreakdown {
  moodFit: number;
  tasteSim: number;
  metaAffinity: number;
  sessionMomentum: number;
  discoveryBonus: number;
  fatiguePenalty: number;
}

export interface ScoredTrack {
  track: Track;
  score: number;
  matchPercent: number;
  breakdown: ScoreBreakdown;
  reasons: string[];
}

export interface GeneratedPlaylist {
  id: string;
  title: string;
  subtitle: string;
  kind: 'daily_mood' | 'discover' | 'vocal_showcase' | 'instrumental_focus' | 'time_slot' | 'radio';
  moodId: MoodId;
  vocalFilter: VocalFilter;
  tracks: ScoredTrack[];
  createdAt: number;
}

export interface SavedPlaylist {
  id: string;
  title: string;
  description: string;
  moodId: MoodId;
  vocalFilter: VocalFilter;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export type CompanionId =
  | 'none'
  | 'furina'
  | 'hutao'
  | 'columbina'
  | 'raiden'
  | 'nahida'
  | 'yaemiko'
  | 'navia'
  | 'citlali'
  | 'arlecchino'
  | 'ganyu'
  | 'firefly'
  | 'robin'
  | 'kafka'
  | 'castorice'
  | 'march7th'
  | 'acheron'
  | 'silverwolf'
  | 'blackswan';

export type CompanionSeat = 'center' | 'left' | 'right';
export type CompanionPosture = 'tv' | 'chat' | 'sleep';

export interface AppSettings {
  gameFilter?: GameFilter;
  activeMood: MoodId;
  vocalFilter: VocalFilter;
  energyOffset: number;
  discoveryDial: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  unplayableYoutubeIds: string[];
  lastTrackId?: string;
  companionId?: CompanionId;
  companionSeat?: CompanionSeat;
  companionPosture?: CompanionPosture;
  companionOffsetX?: number;
  companionOffsetY?: number;
  companionScale?: number;
  companionBrightness?: number;
  companionHatOff?: boolean;
  companionVoiceEnabled?: boolean;
  companionVoiceVolume?: number;
}

export type TvChannel = 'mood' | 'player' | 'library' | 'dna' | 'companion';
export type NavTab = TvChannel;
export type ShelfMode = 'queue' | 'mixes' | 'vocal' | 'instrumental' | 'albums';

export interface InsertingTapeMeta {
  title: string;
  subtitle: string;
  color: string;
  vocalLabel: string;
}

