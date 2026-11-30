import { create } from 'zustand';
import {
  appendEvent,
  DEFAULT_SETTINGS,
  deletePlaylist,
  exportAllUserData,
  importAllUserData,
  loadInitialPersistedState,
  resetAllLearningData,
  savePlaylist,
  saveSettings,
  saveTasteProfile,
} from '../db/storage';
import { getCurrentTimeSlot, MOOD_MAP, REGION_ACCENT_COLORS } from '../engine/moods';
import {
  adaptUpcomingQueue,
  generateAutoMixes,
  generateMoodPlaylist,
  generateTrackRadio,
} from '../engine/playlistGenerator';
import { scoreTrack } from '../engine/recommender';
import {
  applyEventIncremental,
  createDefaultTasteProfile,
  toggleTrackLikeInProfile,
} from '../engine/tasteProfile';
import type {
  Album,
  AppSettings,
  CompanionId,
  CompanionPosture,
  CompanionSeat,
  GameFilter,
  GeneratedPlaylist,
  InsertingTapeMeta,
  InteractionEvent,
  InteractionType,
  MoodId,
  NavTab,
  SavedPlaylist,
  ScoredTrack,
  SessionSignal,
  ShelfMode,
  Track,
  TvChannel,
  UserTasteProfile,
  VocalFilter,
} from '../types/music';
import { COMPANION_MAP } from '../data/companions';
import { VOCAL_TYPE_META } from '../utils/format';
import {
  playButtonPress,
  playKnobClick,
  playTapeEject,
  playTapeInsert,
} from '../utils/vhsSfx';

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'gold' | 'warn';
}

interface AppState {
  // Catalog
  isLoading: boolean;
  loadError: string | null;
  tracks: Track[];
  albums: Album[];
  tracksById: Record<string, Track>;
  regions: string[];

  // Navigation & Diegetic CRT / VHS UI
  activeTab: NavTab;
  tvBooted: boolean;
  tvChannel: TvChannel;
  tvPower: boolean;
  crtScanlines: boolean;
  sfxEnabled: boolean;
  playerVisualMode: 'video' | 'deck';
  shelfMode: ShelfMode;
  shelfPage: number;
  libraryQuery: string;
  searchInputOpen: boolean;
  companionConfigOpen: boolean;
  insertingTape: InsertingTapeMeta | null;
  staticFlash: boolean;
  osdBanner: string | null;
  queueDrawerOpen: boolean;
  videoPeekOpen: boolean;
  toasts: ToastItem[];
  lastAdaptationNotice: string | null;

  // Player
  queue: ScoredTrack[];
  queueIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  seekTargetSec: number | null;

  // Settings & Mood controls
  settings: AppSettings;

  // Recommendation & Learning
  tasteProfile: UserTasteProfile;
  recentEvents: InteractionEvent[];
  sessionSignals: SessionSignal[];
  previewMoodPlaylist: GeneratedPlaylist | null;
  autoMixes: GeneratedPlaylist[];
  savedPlaylists: SavedPlaylist[];

  // Lifecycle & Actions
  initApp: () => Promise<void>;
  bootTvToMood: () => void;
  setActiveTab: (tab: NavTab) => void;
  setTvChannel: (channel: TvChannel) => void;
  cycleTvChannel: () => void;
  cycleVocalFilter: () => void;
  toggleTvPower: () => void;
  toggleCrtScanlines: () => void;
  toggleSfxEnabled: () => void;
  setPlayerVisualMode: (mode: 'video' | 'deck') => void;
  setShelfMode: (mode: ShelfMode) => void;
  setShelfPage: (page: number) => void;
  setLibraryQuery: (q: string) => void;
  setSearchInputOpen: (open: boolean) => void;
  setCompanionConfigOpen: (open: boolean) => void;
  setQueueDrawerOpen: (open: boolean) => void;
  setVideoPeekOpen: (open: boolean) => void;
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  showOsd: (label: string) => void;

  // Mood / Filter / Companion Controls
  setGameFilter: (gameFilter: GameFilter) => void;
  cycleGameFilter: () => void;
  setActiveMood: (moodId: MoodId) => void;
  setVocalFilter: (filter: VocalFilter) => void;
  setEnergyOffset: (offset: number) => void;
  setDiscoveryDial: (dial: number) => void;
  setCompanionId: (companionId: CompanionId) => void;
  setCompanionSeat: (companionSeat: CompanionSeat) => void;
  setCompanionPosture: (posture: CompanionPosture) => void;
  updateCompanionTuning: (
    patch: Partial<
      Pick<
        AppSettings,
        | 'companionOffsetX'
        | 'companionOffsetY'
        | 'companionScale'
        | 'companionBrightness'
        | 'companionHatOff'
        | 'companionVoiceEnabled'
        | 'companionVoiceVolume'
      >
    >
  ) => void;
  resetCompanionTuning: () => void;
  refreshMoodPreview: () => void;
  refreshAutoMixes: () => void;

  // Playback & Tape Controls
  generateAndPlayMood: (moodOverride?: MoodId) => void;
  insertTapeAndPlayTrack: (track: Track) => void;
  insertTapeAndPlayList: (items: ScoredTrack[], startIndex?: number, label?: string) => void;
  ejectTape: () => void;
  playScoredList: (items: ScoredTrack[], startIndex?: number, label?: string) => void;
  playTrackList: (tracks: Track[], startIndex?: number) => void;
  playSingleTrack: (track: Track) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  jumpToQueueIndex: (index: number) => void;
  startTrackRadio: (seedTrack: Track) => void;

  setIsPlaying: (playing: boolean) => void;
  togglePlayPause: () => void;
  setProgress: (currentTime: number, duration: number) => void;
  requestSeek: (sec: number) => void;
  clearSeekTarget: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;

  nextTrack: (reason?: 'auto_end' | 'manual') => void;
  prevTrack: () => void;
  handleYoutubeError: (youtubeId: string) => void;

  // Learning Signals
  recordInteraction: (track: Track, type: InteractionType, listenRatio?: number) => void;
  toggleLike: (track: Track) => void;
  dislikeTrack: (track: Track) => void;

  // Saved Playlists & Data Backup
  savePlaylistFromTracks: (title: string, tracks: Track[], moodId?: MoodId, vocalFilter?: VocalFilter) => Promise<void>;
  deleteSavedPlaylist: (id: string) => Promise<void>;
  exportUserData: () => Promise<string>;
  importUserData: (rawJson: string) => Promise<void>;
  resetLearning: () => Promise<void>;
}

function persistSettingsDebounced(settings: AppSettings): void {
  saveSettings(settings).catch(() => {});
}

let osdTimer: number | undefined;
let insertTimer: number | undefined;
let staticTimer: number | undefined;

const CHANNEL_ORDER: TvChannel[] = ['mood', 'player', 'library', 'dna', 'companion'];
const CHANNEL_OSD: Record<TvChannel, string> = {
  mood: 'CH-01 • CHỌN MOOD',
  player: 'CH-02 • ĐANG PHÁT',
  library: 'CH-03 • KHO BĂNG',
  dna: 'CH-04 • TASTE DNA',
  companion: 'CH-05 • BẠN ĐỒNG HÀNH POV',
};
const VOCAL_ORDER: VocalFilter[] = ['all', 'vocal', 'lyrical', 'choral', 'instrumental'];
const VOCAL_OSD: Record<VocalFilter, string> = {
  all: 'LỌC: TẤT CẢ NHẠC',
  vocal: 'LỌC: NHẠC CÓ LỜI',
  lyrical: 'LỌC: CA KHÚC HÁT LỜI',
  choral: 'LỌC: HỢP XƯỚNG / OPERA',
  instrumental: 'LỌC: NHẠC KHÔNG LỜI',
};

function makeEventId(): string {
  return `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useAppStore = create<AppState>((set, get) => ({
  isLoading: true,
  loadError: null,
  tracks: [],
  albums: [],
  tracksById: {},
  regions: [],

  activeTab: 'mood',
  tvBooted: false,
  tvChannel: 'mood',
  tvPower: true,
  crtScanlines: true,
  sfxEnabled: true,
  playerVisualMode: 'video',
  shelfMode: 'queue',
  shelfPage: 0,
  libraryQuery: '',
  searchInputOpen: false,
  companionConfigOpen: false,
  insertingTape: null,
  staticFlash: false,
  osdBanner: null,
  queueDrawerOpen: false,
  videoPeekOpen: false,
  toasts: [],
  lastAdaptationNotice: null,

  queue: [],
  queueIndex: -1,
  currentTrack: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  seekTargetSec: null,

  settings: DEFAULT_SETTINGS,

  tasteProfile: createDefaultTasteProfile(),
  recentEvents: [],
  sessionSignals: [],
  previewMoodPlaylist: null,
  autoMixes: [],
  savedPlaylists: [],

  pushToast: (message, tone = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, tone }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 3600);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  initApp: async () => {
    try {
      const baseUrl = import.meta.env.BASE_URL;
      const [catRes, albRes, persisted] = await Promise.all([
        fetch(`${baseUrl}data/catalog.json`),
        fetch(`${baseUrl}data/albums.json`),
        loadInitialPersistedState(),
      ]);
      if (!catRes.ok || !albRes.ok) {
        throw new Error('Không thể tải dữ liệu thư viện nhạc Genshin Impact.');
      }
      const tracks = (await catRes.json()) as Track[];
      const albums = (await albRes.json()) as Album[];
      const tracksById: Record<string, Track> = {};
      const regionCount: Record<string, number> = {};
      for (const t of tracks) {
        tracksById[t.id] = t;
        regionCount[t.region] = (regionCount[t.region] ?? 0) + 1;
      }
      const regions = Object.entries(regionCount)
        .sort((a, b) => b[1] - a[1])
        .map(([r]) => r);

      const unplayable = new Set(persisted.settings.unplayableYoutubeIds);
      const gFilter = persisted.settings.gameFilter ?? 'all';
      const preview = generateMoodPlaylist(
        tracks,
        {
          moodId: persisted.settings.activeMood,
          gameFilter: gFilter,
          vocalFilter: persisted.settings.vocalFilter,
          energyOffset: persisted.settings.energyOffset,
          discoveryDial: persisted.settings.discoveryDial,
          unplayableYoutubeIds: unplayable,
        },
        persisted.profile
      );
      const mixes = generateAutoMixes(
        tracks,
        persisted.profile,
        persisted.settings.activeMood,
        persisted.settings.vocalFilter,
        unplayable,
        gFilter
      );

      // Start with an empty VCR deck on fresh boot unless user previously inserted a tape
      const restoredTrack =
        (persisted.settings.lastTrackId && tracksById[persisted.settings.lastTrackId]) ||
        null;

      set({
        isLoading: false,
        tracks,
        albums,
        tracksById,
        regions,
        settings: persisted.settings,
        tasteProfile: persisted.profile,
        recentEvents: persisted.events.slice(0, 80),
        savedPlaylists: persisted.playlists,
        previewMoodPlaylist: preview,
        autoMixes: mixes,
        queue: preview.tracks,
        queueIndex: restoredTrack
          ? Math.max(
              0,
              preview.tracks.findIndex((x) => x.track.id === restoredTrack.id)
            )
          : 0,
        currentTrack: restoredTrack,
        duration: restoredTrack?.durationSec ?? 0,
      });
    } catch (err) {
      set({
        isLoading: false,
        loadError: err instanceof Error ? err.message : 'Lỗi khởi tạo ứng dụng.',
      });
    }
  },

  showOsd: (label) => {
    window.clearTimeout(osdTimer);
    set({ osdBanner: label });
    const holdMs = label.startsWith('♥') ? 3600 : 2200;
    osdTimer = window.setTimeout(() => {
      set({ osdBanner: null });
    }, holdMs);
  },

  bootTvToMood: () => {
    playButtonPress(get().sfxEnabled);
    set({
      tvBooted: true,
      tvChannel: 'mood',
      activeTab: 'mood',
      tvPower: true,
      staticFlash: true,
    });
    window.clearTimeout(staticTimer);
    staticTimer = window.setTimeout(() => set({ staticFlash: false }), 240);
    get().showOsd('CH-01 • CHỌN MOOD');
  },

  setActiveTab: (tab) => get().setTvChannel(tab),

  setTvChannel: (channel) => {
    playKnobClick(get().sfxEnabled);
    set({
      tvBooted: true,
      tvChannel: channel,
      activeTab: channel,
      tvPower: true,
      staticFlash: true,
      searchInputOpen: channel === 'library' ? get().searchInputOpen : false,
    });
    window.clearTimeout(staticTimer);
    staticTimer = window.setTimeout(() => set({ staticFlash: false }), 240);
    get().showOsd(CHANNEL_OSD[channel]);
  },

  cycleTvChannel: () => {
    const cur = get().tvChannel;
    const next = CHANNEL_ORDER[(CHANNEL_ORDER.indexOf(cur) + 1) % CHANNEL_ORDER.length];
    get().setTvChannel(next);
  },

  cycleVocalFilter: () => {
    const cur = get().settings.vocalFilter;
    const next = VOCAL_ORDER[(VOCAL_ORDER.indexOf(cur) + 1) % VOCAL_ORDER.length];
    playKnobClick(get().sfxEnabled);
    get().setVocalFilter(next);
    get().showOsd(VOCAL_OSD[next]);
  },

  toggleTvPower: () => {
    const next = !get().tvPower;
    playButtonPress(get().sfxEnabled);
    set({
      tvPower: next,
      isPlaying: next ? get().isPlaying : false,
      staticFlash: next,
    });
    if (next) {
      window.clearTimeout(staticTimer);
      staticTimer = window.setTimeout(() => set({ staticFlash: false }), 260);
      get().showOsd(CHANNEL_OSD[get().tvChannel]);
    }
  },

  toggleCrtScanlines: () => {
    const next = !get().crtScanlines;
    playButtonPress(get().sfxEnabled);
    set({ crtScanlines: next });
    get().showOsd(next ? 'CRT SCANLINES: ON' : 'CRT SCANLINES: OFF');
  },

  toggleSfxEnabled: () => {
    const next = !get().sfxEnabled;
    if (next) playButtonPress(true);
    set({ sfxEnabled: next });
    get().showOsd(next ? 'ÂM THANH CƠ HỌC: BẬT' : 'ÂM THANH CƠ HỌC: TẮT');
  },

  setPlayerVisualMode: (mode) => {
    playButtonPress(get().sfxEnabled);
    set({ playerVisualMode: mode });
    get().showOsd(mode === 'video' ? 'CHẾ ĐỘ: MV YOUTUBE' : 'CHẾ ĐỘ: BÌA BĂNG & THÔNG TIN');
  },

  setShelfMode: (shelfMode) => {
    playButtonPress(get().sfxEnabled);
    set({ shelfMode, shelfPage: 0 });
  },

  setShelfPage: (shelfPage) => set({ shelfPage: Math.max(0, shelfPage) }),
  setLibraryQuery: (libraryQuery) => set({ libraryQuery }),
  setSearchInputOpen: (searchInputOpen) => set({ searchInputOpen }),
  setCompanionConfigOpen: (companionConfigOpen) => set({ companionConfigOpen }),

  setQueueDrawerOpen: (open) => set({ queueDrawerOpen: open }),
  setVideoPeekOpen: (open) => set({ videoPeekOpen: open }),

  setGameFilter: (gameFilter) => {
    playKnobClick(get().sfxEnabled);
    const nextSettings = { ...get().settings, gameFilter };
    set({ settings: nextSettings, shelfPage: 0 });
    persistSettingsDebounced(nextSettings);
    get().refreshMoodPreview();
    get().refreshAutoMixes();
    const osdMap: Record<GameFilter, string> = {
      all: 'VŨ TRỤ: TẤT CẢ (GENSHIN • HSR • HI3 • MINECRAFT)',
      genshin: 'VŨ TRỤ: GENSHIN IMPACT',
      hsr: 'VŨ TRỤ: HONKAI: STAR RAIL',
      hi3: 'VŨ TRỤ: HONKAI IMPACT 3RD',
      minecraft: 'VŨ TRỤ: MINECRAFT',
    };
    get().showOsd(osdMap[gameFilter]);
  },

  cycleGameFilter: () => {
    const order: GameFilter[] = ['all', 'genshin', 'hsr', 'hi3', 'minecraft'];
    const cur = get().settings.gameFilter ?? 'all';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    get().setGameFilter(next);
  },

  setActiveMood: (moodId) => {
    const nextSettings = { ...get().settings, activeMood: moodId };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
    get().refreshMoodPreview();
  },

  setVocalFilter: (vocalFilter) => {
    const nextSettings = { ...get().settings, vocalFilter };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
    get().refreshMoodPreview();
  },

  setEnergyOffset: (energyOffset) => {
    const nextSettings = { ...get().settings, energyOffset };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
    get().refreshMoodPreview();
  },

  setDiscoveryDial: (discoveryDial) => {
    const nextSettings = { ...get().settings, discoveryDial };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
    get().refreshMoodPreview();
  },

  setCompanionId: (companionId) => {
    playKnobClick(get().sfxEnabled);
    const nextSettings = { ...get().settings, companionId };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
    if (companionId === 'none') {
      get().showOsd('CHẾ ĐỘ: NGỒI NGHE NHẠC MỘT MÌNH');
    } else {
      const spec = COMPANION_MAP[companionId];
      if (spec) {
        get().showOsd(`♥ ${spec.name.toUpperCase()} ĐANG NGỒI CÙNG BẠN`);
      }
    }
  },

  setCompanionSeat: (companionSeat) => {
    playButtonPress(get().sfxEnabled);
    const nextSettings = { ...get().settings, companionSeat };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
    const seatNames: Record<CompanionSeat, string> = {
      center: 'VỊ TRÍ NGỒI: GIỮA LÒNG',
      left: 'VỊ TRÍ NGỒI: NÉP BÊN TRÁI',
      right: 'VỊ TRÍ NGỒI: NÉP BÊN PHẢI',
    };
    get().showOsd(seatNames[companionSeat]);
  },

  setCompanionPosture: (companionPosture) => {
    playButtonPress(get().sfxEnabled);
    const nextSettings = { ...get().settings, companionPosture };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
    const compId = nextSettings.companionId ?? 'furina';
    const furinaVoiceActive =
      compId === 'furina' && (nextSettings.companionVoiceEnabled ?? true);
    if (!furinaVoiceActive) {
      const spec = compId !== 'none' ? COMPANION_MAP[compId] : null;
      const name = spec?.shortName ?? 'Bạn đồng hành';
      if (companionPosture === 'chat') {
        get().showOsd(
          compId === 'furina'
            ? '♥ Furina: "Quay lại ngắm gương mặt chàng thế này hạnh phúc hơn nhiều~"'
            : `♥ ${name}: "Quay lại nhìn bạn nghe nhạc thích hơn nè~"`
        );
      } else if (companionPosture === 'sleep') {
        get().showOsd(`☾ ${name} đang lim dim tựa vào ngực nghe nhạc đêm...`);
      } else {
        get().showOsd(`▶ ${name} tựa lưng cùng xem màn hình TV`);
      }
    }
  },

  updateCompanionTuning: (patch) => {
    const nextSettings = { ...get().settings, ...patch };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
  },

  resetCompanionTuning: () => {
    playButtonPress(get().sfxEnabled);
    const nextSettings = {
      ...get().settings,
      companionOffsetX: 0,
      companionOffsetY: 0,
      companionScale: 1,
      companionBrightness: 1,
      companionHatOff: false,
    };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
    get().showOsd('↺ ĐÃ ĐẶT LẠI VỊ TRÍ, ĐỘ SÁNG & MŨ MẶC ĐỊNH');
  },

  refreshMoodPreview: () => {
    const { tracks, settings, tasteProfile, sessionSignals } = get();
    if (!tracks.length) return;
    const preview = generateMoodPlaylist(
      tracks,
      {
        moodId: settings.activeMood,
        gameFilter: settings.gameFilter ?? 'all',
        vocalFilter: settings.vocalFilter,
        energyOffset: settings.energyOffset,
        discoveryDial: settings.discoveryDial,
        sessionSignals,
        unplayableYoutubeIds: new Set(settings.unplayableYoutubeIds),
      },
      tasteProfile
    );
    set({ previewMoodPlaylist: preview });
  },

  refreshAutoMixes: () => {
    const { tracks, tasteProfile, settings } = get();
    if (!tracks.length) return;
    const mixes = generateAutoMixes(
      tracks,
      tasteProfile,
      settings.activeMood,
      settings.vocalFilter,
      new Set(settings.unplayableYoutubeIds),
      settings.gameFilter ?? 'all'
    );
    set({ autoMixes: mixes });
  },

  generateAndPlayMood: (moodOverride) => {
    const state = get();
    const moodId = moodOverride ?? state.settings.activeMood;
    const nextSettings =
      moodOverride && moodOverride !== state.settings.activeMood
        ? { ...state.settings, activeMood: moodOverride }
        : state.settings;

    const generated = generateMoodPlaylist(
      state.tracks,
      {
        moodId,
        gameFilter: nextSettings.gameFilter ?? 'all',
        vocalFilter: nextSettings.vocalFilter,
        energyOffset: nextSettings.energyOffset,
        discoveryDial: nextSettings.discoveryDial,
        sessionSignals: state.sessionSignals,
        unplayableYoutubeIds: new Set(nextSettings.unplayableYoutubeIds),
      },
      state.tasteProfile
    );

    if (generated.tracks.length === 0) {
      state.pushToast('Không có bản nhạc phù hợp với bộ lọc hiện tại.', 'warn');
      return;
    }

    const first = generated.tracks[0].track;
    const finalSettings = { ...nextSettings, lastTrackId: first.id };
    persistSettingsDebounced(finalSettings);

    playTapeInsert(state.sfxEnabled);
    window.clearTimeout(insertTimer);
    window.clearTimeout(staticTimer);

    set({
      settings: finalSettings,
      previewMoodPlaylist: generated,
      queue: generated.tracks,
      queueIndex: 0,
      currentTrack: first,
      isPlaying: true,
      currentTime: 0,
      duration: first.durationSec,
      lastAdaptationNotice: null,
      tvBooted: true,
      tvPower: true,
      tvChannel: 'player',
      activeTab: 'player',
      playerVisualMode: 'video',
      staticFlash: true,
      insertingTape: {
        title: generated.title,
        subtitle: first.title,
        color: MOOD_MAP[moodId].accentHex,
        vocalLabel: VOCAL_TYPE_META[first.vocalType].shortLabel,
      },
    });
    insertTimer = window.setTimeout(() => set({ insertingTape: null }), 540);
    staticTimer = window.setTimeout(() => set({ staticFlash: false }), 420);
    state.showOsd(`ĐÚT BĂNG • ${generated.title.toUpperCase()}`);
    state.pushToast(`Đang phát "${generated.title}" (${generated.tracks.length} bài)`, 'gold');
  },

  insertTapeAndPlayTrack: (track) => {
    if (!track.youtubeId) {
      get().pushToast('Băng này chỉ lưu thông tin (chưa có nguồn phát YouTube).', 'warn');
      return;
    }
    const state = get();
    playTapeInsert(state.sfxEnabled);
    window.clearTimeout(insertTimer);
    window.clearTimeout(staticTimer);

    set({
      tvBooted: true,
      tvPower: true,
      tvChannel: 'player',
      activeTab: 'player',
      playerVisualMode: 'video',
      staticFlash: true,
      insertingTape: {
        title: track.title,
        subtitle: track.album,
        color: REGION_ACCENT_COLORS[track.region] ?? '#49A5E8',
        vocalLabel: VOCAL_TYPE_META[track.vocalType].shortLabel,
      },
    });
    insertTimer = window.setTimeout(() => set({ insertingTape: null }), 540);
    staticTimer = window.setTimeout(() => set({ staticFlash: false }), 420);
    state.showOsd(`TAPE IN • ${track.title.toUpperCase()}`);

    const existingIdx = state.queue.findIndex((q) => q.track.id === track.id);
    if (existingIdx >= 0) {
      get().jumpToQueueIndex(existingIdx);
      return;
    }
    get().startTrackRadio(track);
  },

  insertTapeAndPlayList: (items, startIndex = 0, label) => {
    if (!items.length) return;
    const idx = Math.max(0, Math.min(items.length - 1, startIndex));
    const target = items[idx].track;
    const state = get();
    playTapeInsert(state.sfxEnabled);
    window.clearTimeout(insertTimer);
    window.clearTimeout(staticTimer);

    set({
      tvBooted: true,
      tvPower: true,
      tvChannel: 'player',
      activeTab: 'player',
      playerVisualMode: 'video',
      staticFlash: true,
      insertingTape: {
        title: label || target.title,
        subtitle: target.album,
        color: REGION_ACCENT_COLORS[target.region] ?? '#49A5E8',
        vocalLabel: VOCAL_TYPE_META[target.vocalType].shortLabel,
      },
    });
    insertTimer = window.setTimeout(() => set({ insertingTape: null }), 540);
    staticTimer = window.setTimeout(() => set({ staticFlash: false }), 420);
    state.showOsd(`TAPE IN • ${(label || target.title).toUpperCase()}`);
    state.playScoredList(items, idx, label);
  },

  ejectTape: () => {
    const state = get();
    playTapeEject(state.sfxEnabled);
    set({
      isPlaying: false,
      currentTrack: null,
      currentTime: 0,
      tvChannel: 'mood',
      activeTab: 'mood',
      staticFlash: true,
    });
    window.clearTimeout(staticTimer);
    staticTimer = window.setTimeout(() => set({ staticFlash: false }), 260);
    state.showOsd('EJECT • CH-01 CHỌN MOOD');
    state.pushToast('Đã nhả băng khỏi đầu VCR.', 'info');
  },

  playScoredList: (items, startIndex = 0, label) => {
    if (!items.length) return;
    const idx = Math.max(0, Math.min(items.length - 1, startIndex));
    const target = items[idx].track;
    const nextSettings = { ...get().settings, lastTrackId: target.id };
    persistSettingsDebounced(nextSettings);

    set({
      settings: nextSettings,
      queue: items,
      queueIndex: idx,
      currentTrack: target,
      isPlaying: true,
      currentTime: 0,
      duration: target.durationSec,
      lastAdaptationNotice: null,
    });
    if (label) {
      get().pushToast(`Đang phát ${label}`, 'gold');
    }
  },

  playTrackList: (tracks, startIndex = 0) => {
    const playable = tracks.filter((t) => Boolean(t.youtubeId));
    if (!playable.length) {
      get().pushToast('Chưa có nguồn phát YouTube cho danh sách này.', 'warn');
      return;
    }
    const { settings, tasteProfile } = get();
    const scored = playable.map((t) =>
      scoreTrack(t, { moodId: settings.activeMood, discoveryDial: settings.discoveryDial }, tasteProfile)
    );
    const chosenId = tracks[startIndex]?.id;
    const idx = Math.max(0, scored.findIndex((s) => s.track.id === chosenId));
    get().insertTapeAndPlayList(scored, idx, tracks[idx]?.album);
  },

  playSingleTrack: (track) => {
    if (!track.youtubeId) {
      get().pushToast('Bài này chỉ lưu siêu dữ liệu (không có YouTube Official).', 'warn');
      return;
    }
    const state = get();
    // If already in queue, jump to it
    const existingIdx = state.queue.findIndex((q) => q.track.id === track.id);
    if (existingIdx >= 0) {
      get().jumpToQueueIndex(existingIdx);
      return;
    }
    // Otherwise create radio seamlessly starting from this track
    get().startTrackRadio(track);
  },

  addToQueue: (track) => {
    if (!track.youtubeId) {
      get().pushToast('Bài này không có nguồn phát YouTube Official.', 'warn');
      return;
    }
    const { settings, tasteProfile, queue, queueIndex } = get();
    const scored = scoreTrack(
      track,
      { moodId: settings.activeMood, discoveryDial: settings.discoveryDial },
      tasteProfile
    );
    scored.reasons = ['Bạn tự thêm vào hàng đợi'];
    const insertAt = queueIndex >= 0 ? queueIndex + 1 : queue.length;
    const nextQueue = [...queue.slice(0, insertAt), scored, ...queue.slice(insertAt)];
    set({ queue: nextQueue });
    get().recordInteraction(track, 'ADD_TO_PLAYLIST', 1);
    get().pushToast(`Đã thêm "${track.title}" phát tiếp theo`, 'info');
  },

  removeFromQueue: (index) => {
    const { queue, queueIndex } = get();
    if (index === queueIndex || index < 0 || index >= queue.length) return;
    const nextQueue = queue.filter((_, i) => i !== index);
    const nextIdx = index < queueIndex ? queueIndex - 1 : queueIndex;
    set({ queue: nextQueue, queueIndex: nextIdx });
  },

  jumpToQueueIndex: (index) => {
    const state = get();
    if (index < 0 || index >= state.queue.length) return;
    const prev = state.currentTrack;
    if (prev && state.currentTime > 1) {
      const ratio = state.duration > 0 ? state.currentTime / state.duration : 0;
      const sigType: InteractionType =
        ratio >= 0.85
          ? 'LISTEN_COMPLETE'
          : ratio >= 0.55
            ? 'LISTEN_PARTIAL'
            : ratio < 0.15 || state.currentTime < 15
              ? 'SKIP_EARLY'
              : 'SKIP_MID';
      state.recordInteraction(prev, sigType, ratio);
    }

    const nextTrack = state.queue[index].track;
    const nextSettings = { ...state.settings, lastTrackId: nextTrack.id };
    persistSettingsDebounced(nextSettings);

    set({
      settings: nextSettings,
      queueIndex: index,
      currentTrack: nextTrack,
      isPlaying: true,
      currentTime: 0,
      duration: nextTrack.durationSec,
    });
  },

  startTrackRadio: (seedTrack) => {
    const state = get();
    const radio = generateTrackRadio(
      seedTrack,
      state.tracks,
      state.tasteProfile,
      state.settings.vocalFilter,
      new Set(state.settings.unplayableYoutubeIds),
      25
    );
    if (!radio.tracks.length) {
      state.pushToast('Không tìm thấy bài tương đồng có nguồn phát.', 'warn');
      return;
    }
    state.insertTapeAndPlayList(radio.tracks, 0, radio.title);
  },

  setIsPlaying: (isPlaying) => set({ isPlaying }),
  togglePlayPause: () => {
    const state = get();
    playButtonPress(state.sfxEnabled);
    if (!state.currentTrack) {
      state.generateAndPlayMood();
      return;
    }
    const next = !state.isPlaying;
    set({ isPlaying: next, tvPower: next ? true : state.tvPower });
    state.showOsd(next ? '▶ PLAY' : '❚❚ PAUSE');
  },
  setProgress: (currentTime, duration) =>
    set((s) => ({
      currentTime,
      duration: duration > 0 ? duration : s.duration,
    })),
  requestSeek: (sec) => set({ seekTargetSec: sec, currentTime: sec }),
  clearSeekTarget: () => set({ seekTargetSec: null }),

  setVolume: (volume) => {
    const nextSettings = { ...get().settings, volume, muted: volume === 0 };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
  },

  toggleMute: () => {
    const nextSettings = { ...get().settings, muted: !get().settings.muted };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
  },

  toggleShuffle: () => {
    const nextSettings = { ...get().settings, shuffle: !get().settings.shuffle };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
  },

  cycleRepeatMode: () => {
    const order: Array<'off' | 'all' | 'one'> = ['off', 'all', 'one'];
    const cur = get().settings.repeatMode;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    const nextSettings = { ...get().settings, repeatMode: next };
    set({ settings: nextSettings });
    persistSettingsDebounced(nextSettings);
  },

  nextTrack: (reason = 'manual') => {
    const state = get();
    const { queue, queueIndex, currentTrack, currentTime, duration, settings } = state;
    if (!queue.length) return;

    if (currentTrack) {
      const ratio = duration > 0 ? currentTime / duration : 0;
      if (reason === 'auto_end') {
        state.recordInteraction(currentTrack, 'LISTEN_COMPLETE', 1);
      } else if (currentTime > 1) {
        const sigType: InteractionType =
          ratio >= 0.85
            ? 'LISTEN_COMPLETE'
            : ratio >= 0.55
              ? 'LISTEN_PARTIAL'
              : ratio < 0.15 || currentTime < 15
                ? 'SKIP_EARLY'
                : 'SKIP_MID';
        state.recordInteraction(currentTrack, sigType, ratio);
      }
    }

    if (reason === 'auto_end' && settings.repeatMode === 'one' && currentTrack) {
      state.recordInteraction(currentTrack, 'REPLAY', 1);
      set({ currentTime: 0, seekTargetSec: 0, isPlaying: true });
      return;
    }

    // Re-read potentially re-ranked queue after recordInteraction!
    const freshQueue = get().queue;
    let nextIdx = queueIndex + 1;
    if (settings.shuffle && freshQueue.length > 2) {
      do {
        nextIdx = Math.floor(Math.random() * freshQueue.length);
      } while (nextIdx === queueIndex);
    } else if (nextIdx >= freshQueue.length) {
      if (settings.repeatMode === 'all') {
        nextIdx = 0;
      } else {
        set({ isPlaying: false });
        return;
      }
    }

    const nextItem = freshQueue[nextIdx]?.track;
    if (!nextItem) return;
    const nextSettings = { ...get().settings, lastTrackId: nextItem.id };
    persistSettingsDebounced(nextSettings);

    set({
      settings: nextSettings,
      queueIndex: nextIdx,
      currentTrack: nextItem,
      isPlaying: true,
      currentTime: 0,
      duration: nextItem.durationSec,
    });
  },

  prevTrack: () => {
    const state = get();
    if (state.currentTime > 4) {
      if (state.currentTrack) {
        state.recordInteraction(state.currentTrack, 'REPLAY', 0.5);
      }
      set({ currentTime: 0, seekTargetSec: 0, isPlaying: true });
      return;
    }
    const { queue, queueIndex } = state;
    if (!queue.length) return;
    const prevIdx = queueIndex - 1 < 0 ? queue.length - 1 : queueIndex - 1;
    const prevTrack = queue[prevIdx]?.track;
    if (!prevTrack) return;
    const nextSettings = { ...state.settings, lastTrackId: prevTrack.id };
    persistSettingsDebounced(nextSettings);

    set({
      settings: nextSettings,
      queueIndex: prevIdx,
      currentTrack: prevTrack,
      isPlaying: true,
      currentTime: 0,
      duration: prevTrack.durationSec,
    });
  },

  handleYoutubeError: (youtubeId) => {
    const state = get();
    const existing = new Set(state.settings.unplayableYoutubeIds);
    if (!existing.has(youtubeId)) {
      existing.add(youtubeId);
      const nextSettings = {
        ...state.settings,
        unplayableYoutubeIds: Array.from(existing),
      };
      set({ settings: nextSettings });
      persistSettingsDebounced(nextSettings);
    }
    state.pushToast('Video YouTube này bị hạn chế nhúng — đang chuyển sang bài tiếp theo.', 'warn');
    // Move forward cleanly without counting as an early skip against user's taste
    const { queue, queueIndex } = get();
    const nextIdx = queueIndex + 1 < queue.length ? queueIndex + 1 : 0;
    const nextItem = queue[nextIdx]?.track;
    if (nextItem && nextItem.youtubeId !== youtubeId) {
      set({
        queueIndex: nextIdx,
        currentTrack: nextItem,
        isPlaying: true,
        currentTime: 0,
        duration: nextItem.durationSec,
      });
    } else {
      set({ isPlaying: false });
    }
  },

  recordInteraction: (track, type, listenRatio = 1) => {
    const state = get();
    const ev: InteractionEvent = {
      id: makeEventId(),
      trackId: track.id,
      type,
      moodId: state.settings.activeMood,
      timestamp: Date.now(),
      listenRatio,
      timeSlot: getCurrentTimeSlot(),
    };

    const nextProfile = applyEventIncremental(state.tasteProfile, ev, track);
    const nextEvents = [ev, ...state.recentEvents].slice(0, 120);
    const nextSignals: SessionSignal[] = [
      ...state.sessionSignals,
      {
        trackId: track.id,
        type,
        features: track.features,
        timestamp: ev.timestamp,
      },
    ].slice(-12);

    // Live mid-session adaptation when user skips early or dislikes
    let nextQueue = state.queue;
    let notice = state.lastAdaptationNotice;
    const recentNegCount = nextSignals
      .slice(-3)
      .filter((s) => s.type === 'SKIP_EARLY' || s.type === 'DISLIKE').length;

    if ((type === 'SKIP_EARLY' && recentNegCount >= 2) || type === 'DISLIKE') {
      const idx = state.queueIndex;
      if (idx >= 0 && idx < state.queue.length - 2) {
        const head = state.queue.slice(0, idx + 1);
        const tail = state.queue.slice(idx + 1);
        const adaptedTail = adaptUpcomingQueue(
          tail,
          state.settings.activeMood,
          nextSignals,
          nextProfile,
          state.settings.discoveryDial
        );
        nextQueue = [...head, ...adaptedTail];
        notice = 'Thuật toán vừa tự điều chỉnh hàng đợi theo phản hồi của bạn';
      }
    }

    set({
      tasteProfile: nextProfile,
      recentEvents: nextEvents,
      sessionSignals: nextSignals,
      queue: nextQueue,
      lastAdaptationNotice: notice,
    });

    appendEvent(ev).catch(() => {});
    saveTasteProfile(nextProfile).catch(() => {});
  },

  toggleLike: (track) => {
    const state = get();
    const currentlyLiked = Boolean(state.tasteProfile.trackStats[track.id]?.liked);
    const { nextProfile, event } = toggleTrackLikeInProfile(
      state.tasteProfile,
      track,
      state.settings.activeMood,
      getCurrentTimeSlot(),
      !currentlyLiked
    );

    const nextEvents = event ? [event, ...state.recentEvents].slice(0, 120) : state.recentEvents;
    const nextSignals = event
      ? [
          ...state.sessionSignals,
          {
            trackId: track.id,
            type: 'LIKE' as const,
            features: track.features,
            timestamp: event.timestamp,
          },
        ].slice(-12)
      : state.sessionSignals;

    set({
      tasteProfile: nextProfile,
      recentEvents: nextEvents,
      sessionSignals: nextSignals,
    });
    if (event) {
      appendEvent(event).catch(() => {});
      state.pushToast(`Đã thích "${track.title}" • Thuật toán đã cập nhật gu của bạn`, 'gold');
    } else {
      state.pushToast(`Đã bỏ thích "${track.title}"`, 'info');
    }
    saveTasteProfile(nextProfile).catch(() => {});
  },

  dislikeTrack: (track) => {
    const state = get();
    state.recordInteraction(track, 'DISLIKE', 0.1);
    state.pushToast(`Đã ẩn "${track.title}" khỏi các gợi ý mood này`, 'info');
    // If it's the active track, skip immediately to next
    if (state.currentTrack?.id === track.id) {
      const { queue, queueIndex } = get();
      const nextIdx = queueIndex + 1 < queue.length ? queueIndex + 1 : 0;
      const nextTrack = queue[nextIdx]?.track;
      if (nextTrack && nextTrack.id !== track.id) {
        set({
          queueIndex: nextIdx,
          currentTrack: nextTrack,
          isPlaying: true,
          currentTime: 0,
          duration: nextTrack.durationSec,
        });
      }
    }
  },

  savePlaylistFromTracks: async (title, tracks, moodId, vocalFilter) => {
    const state = get();
    const now = Date.now();
    const mood = moodId ?? state.settings.activeMood;
    const vf = vocalFilter ?? state.settings.vocalFilter;
    const pl: SavedPlaylist = {
      id: `saved-${now}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim() || `${MOOD_MAP[mood].name} (${new Date(now).toLocaleDateString('vi-VN')})`,
      description: `${tracks.length} bản nhạc • Mood ${MOOD_MAP[mood].name}`,
      moodId: mood,
      vocalFilter: vf,
      trackIds: tracks.map((t) => t.id),
      createdAt: now,
      updatedAt: now,
    };
    await savePlaylist(pl);
    set((s) => ({ savedPlaylists: [pl, ...s.savedPlaylists] }));
    state.pushToast(`Đã lưu playlist "${pl.title}"`, 'gold');
  },

  deleteSavedPlaylist: async (id) => {
    await deletePlaylist(id);
    set((s) => ({
      savedPlaylists: s.savedPlaylists.filter((p) => p.id !== id),
    }));
    get().pushToast('Đã xóa playlist đã lưu.', 'info');
  },

  exportUserData: async () => {
    const backup = await exportAllUserData();
    return JSON.stringify(backup, null, 2);
  },

  importUserData: async (rawJson) => {
    const snap = await importAllUserData(rawJson);
    const { tracks } = get();
    const unplayable = new Set(snap.settings.unplayableYoutubeIds);
    const preview = generateMoodPlaylist(
      tracks,
      {
        moodId: snap.settings.activeMood,
        vocalFilter: snap.settings.vocalFilter,
        energyOffset: snap.settings.energyOffset,
        discoveryDial: snap.settings.discoveryDial,
        unplayableYoutubeIds: unplayable,
      },
      snap.profile
    );
    const mixes = generateAutoMixes(
      tracks,
      snap.profile,
      snap.settings.activeMood,
      snap.settings.vocalFilter,
      unplayable
    );
    set({
      recentEvents: snap.events.slice(0, 120),
      tasteProfile: snap.profile,
      savedPlaylists: snap.playlists,
      settings: snap.settings,
      previewMoodPlaylist: preview,
      autoMixes: mixes,
    });
    get().pushToast('Đã khôi phục toàn bộ hồ sơ gu nhạc & playlist thành công!', 'gold');
  },

  resetLearning: async () => {
    const snap = await resetAllLearningData();
    const { tracks } = get();
    const unplayable = new Set(snap.settings.unplayableYoutubeIds);
    const preview = generateMoodPlaylist(
      tracks,
      {
        moodId: snap.settings.activeMood,
        vocalFilter: snap.settings.vocalFilter,
        energyOffset: snap.settings.energyOffset,
        discoveryDial: snap.settings.discoveryDial,
        unplayableYoutubeIds: unplayable,
      },
      snap.profile
    );
    const mixes = generateAutoMixes(
      tracks,
      snap.profile,
      snap.settings.activeMood,
      snap.settings.vocalFilter,
      unplayable
    );
    set({
      tasteProfile: snap.profile,
      recentEvents: [],
      sessionSignals: [],
      previewMoodPlaylist: preview,
      autoMixes: mixes,
      lastAdaptationNotice: null,
    });
    get().pushToast('Đã đặt lại dữ liệu học gu nhạc về trạng thái ban đầu.', 'info');
  },
}));
