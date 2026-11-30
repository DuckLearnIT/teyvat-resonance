import type {
  AudioFeatures,
  InteractionEvent,
  InteractionType,
  MoodId,
  TimeSlot,
  Track,
  UserTasteProfile,
  VocalType,
} from '../types/music';
import { MOODS, MOOD_MAP } from './moods';
import { clamp01, cloneFeatures, createNeutralFeatures, FEATURE_KEYS } from './vectorMath';

export const SIGNAL_WEIGHTS: Record<InteractionType, number> = {
  LIKE: 2.5,
  REPLAY: 1.8,
  ADD_TO_PLAYLIST: 1.6,
  LISTEN_COMPLETE: 1.35,
  LISTEN_PARTIAL: 0.65,
  SKIP_MID: -0.35,
  SKIP_EARLY: -1.2,
  DISLIKE: -3.0,
};

export const SIGNAL_LABELS_VI: Record<InteractionType, string> = {
  LIKE: 'Thả tim yêu thích',
  REPLAY: 'Nghe lại bài',
  ADD_TO_PLAYLIST: 'Lưu vào playlist',
  LISTEN_COMPLETE: 'Nghe trọn bài',
  LISTEN_PARTIAL: 'Nghe phần lớn bài',
  SKIP_MID: 'Chuyển bài giữa chừng',
  SKIP_EARLY: 'Skip sớm (<15s)',
  DISLIKE: 'Không hợp mood',
};

const TIME_DECAY_TAU_MS = 14 * 24 * 60 * 60 * 1000; // 14-day exponential decay

export function computeTimeDecay(timestamp: number, now = Date.now()): number {
  const dt = Math.max(0, now - timestamp);
  return Math.exp(-dt / TIME_DECAY_TAU_MS);
}

function createInitialMoodVectors(): Record<MoodId, AudioFeatures> {
  const out = {} as Record<MoodId, AudioFeatures>;
  for (const m of MOODS) {
    out[m.id] = cloneFeatures(m.centroid);
  }
  return out;
}

function createInitialMoodWeights(): Record<MoodId, number> {
  const out = {} as Record<MoodId, number>;
  for (const m of MOODS) {
    out[m.id] = 0;
  }
  return out;
}

export function createDefaultTasteProfile(): UserTasteProfile {
  return {
    version: 1,
    updatedAt: Date.now(),
    totalEvents: 0,
    effectiveEventWeight: 0,
    confidence: 0,
    globalVector: createNeutralFeatures(0.5),
    moodVectors: createInitialMoodVectors(),
    moodWeights: createInitialMoodWeights(),
    regionAffinity: {},
    gameAffinity: {
      genshin: 0,
      hsr: 0,
      hi3: 0,
      minecraft: 0,
    },
    vocalTypeAffinity: {
      lyrical: 0,
      choral: 0,
      instrumental: 0,
    },
    composerAffinity: {},
    albumAffinity: {},
    timeSlotMoodPriors: {
      morning: {},
      afternoon: {},
      evening: {},
      late_night: {},
    },
    trackStats: {},
  };
}

function updateFeatureVector(
  vec: AudioFeatures,
  target: AudioFeatures,
  signedWeight: number,
  effectiveCount: number
): AudioFeatures {
  const baseRate = 0.24 / (1 + 0.04 * Math.max(0, effectiveCount));
  const out = cloneFeatures(vec);

  if (signedWeight >= 0) {
    const lr = Math.min(0.45, signedWeight * baseRate);
    for (const k of FEATURE_KEYS) {
      out[k] = clamp01(out[k] + lr * (target[k] - out[k]));
    }
  } else {
    const lr = Math.min(0.32, Math.abs(signedWeight) * baseRate * 0.75);
    for (const k of FEATURE_KEYS) {
      out[k] = clamp01(out[k] + lr * (out[k] - target[k]));
    }
  }
  return out;
}

function addAffinity(
  map: Record<string, number>,
  key: string,
  delta: number
): void {
  if (!key) return;
  const prev = map[key] ?? 0;
  // Softly bound affinities so no single entity saturates infinitely
  map[key] = Math.max(-10, Math.min(20, prev + delta));
}

function applySingleEventToDraft(
  profile: UserTasteProfile,
  event: InteractionEvent,
  track: Track,
  decay: number
): void {
  const rawWeight = SIGNAL_WEIGHTS[event.type];
  const decayedWeight = rawWeight * decay;
  const absDecayed = Math.abs(decayedWeight);

  profile.totalEvents += 1;
  profile.effectiveEventWeight += absDecayed;
  profile.confidence = Math.min(1, profile.effectiveEventWeight / 20);
  profile.updatedAt = Math.max(profile.updatedAt, event.timestamp);

  // Update 8D Global Taste Vector
  profile.globalVector = updateFeatureVector(
    profile.globalVector,
    track.features,
    decayedWeight,
    profile.effectiveEventWeight
  );

  // Update per-Mood 8D Vector
  const moodId = event.moodId in MOOD_MAP ? event.moodId : track.primaryMood;
  const moodWeightBefore = profile.moodWeights[moodId] ?? 0;
  profile.moodVectors[moodId] = updateFeatureVector(
    profile.moodVectors[moodId] ?? cloneFeatures(MOOD_MAP[moodId].centroid),
    track.features,
    decayedWeight,
    moodWeightBefore
  );
  profile.moodWeights[moodId] = moodWeightBefore + absDecayed;

  // Update categorical affinities
  addAffinity(profile.regionAffinity, track.region, decayedWeight * 0.85);
  const gId = track.game ?? 'genshin';
  const gMap = profile.gameAffinity ?? { genshin: 0, hsr: 0, hi3: 0, minecraft: 0 };
  gMap[gId] = Math.max(-10, Math.min(20, (gMap[gId] ?? 0) + decayedWeight * 0.7));
  profile.gameAffinity = gMap;
  profile.vocalTypeAffinity[track.vocalType] = Math.max(
    -10,
    Math.min(20, (profile.vocalTypeAffinity[track.vocalType] ?? 0) + decayedWeight * 0.9)
  );
  for (const composer of track.composers) {
    addAffinity(profile.composerAffinity, composer, decayedWeight * 0.65);
  }
  addAffinity(profile.albumAffinity, track.albumId, decayedWeight * 0.55);

  // Update time-of-day mood preference
  const slotPriors = profile.timeSlotMoodPriors[event.timeSlot] ?? {};
  const prevSlotScore = slotPriors[moodId] ?? 0;
  slotPriors[moodId] = Math.max(-5, Math.min(15, prevSlotScore + decayedWeight * 0.5));
  profile.timeSlotMoodPriors[event.timeSlot] = slotPriors;

  // Update per-track stats (non-decayed exact behavioral counts)
  const existing = profile.trackStats[track.id] ?? {
    playCount: 0,
    completeCount: 0,
    skipCount: 0,
    liked: false,
    disliked: false,
    lastPlayedAt: 0,
  };

  if (
    event.type === 'LISTEN_COMPLETE' ||
    event.type === 'LISTEN_PARTIAL' ||
    event.type === 'SKIP_EARLY' ||
    event.type === 'SKIP_MID' ||
    event.type === 'REPLAY'
  ) {
    existing.playCount += 1;
    existing.lastPlayedAt = Math.max(existing.lastPlayedAt, event.timestamp);
  }
  if (event.type === 'LISTEN_COMPLETE') {
    existing.completeCount += 1;
  }
  if (event.type === 'SKIP_EARLY' || event.type === 'SKIP_MID') {
    existing.skipCount += 1;
  }
  if (event.type === 'LIKE') {
    existing.liked = true;
    existing.disliked = false;
  }
  if (event.type === 'DISLIKE') {
    existing.disliked = true;
    existing.liked = false;
  }

  profile.trackStats[track.id] = existing;
}

export function rebuildTasteProfile(
  events: InteractionEvent[],
  tracksById: Record<string, Track>,
  now = Date.now()
): UserTasteProfile {
  const profile = createDefaultTasteProfile();
  const sorted = [...events].sort((a, b) => a.timestamp - b.timestamp);

  for (const ev of sorted) {
    const track = tracksById[ev.trackId];
    if (!track) continue;
    const decay = computeTimeDecay(ev.timestamp, now);
    applySingleEventToDraft(profile, ev, track, decay);
  }
  return profile;
}

export function applyEventIncremental(
  prevProfile: UserTasteProfile,
  event: InteractionEvent,
  track: Track,
  now = Date.now()
): UserTasteProfile {
  const next: UserTasteProfile = {
    ...prevProfile,
    globalVector: cloneFeatures(prevProfile.globalVector),
    moodVectors: { ...prevProfile.moodVectors },
    moodWeights: { ...prevProfile.moodWeights },
    regionAffinity: { ...prevProfile.regionAffinity },
    gameAffinity: {
      genshin: 0,
      hsr: 0,
      hi3: 0,
      minecraft: 0,
      ...(prevProfile.gameAffinity ?? {}),
    },
    vocalTypeAffinity: { ...prevProfile.vocalTypeAffinity },
    composerAffinity: { ...prevProfile.composerAffinity },
    albumAffinity: { ...prevProfile.albumAffinity },
    timeSlotMoodPriors: {
      morning: { ...prevProfile.timeSlotMoodPriors.morning },
      afternoon: { ...prevProfile.timeSlotMoodPriors.afternoon },
      evening: { ...prevProfile.timeSlotMoodPriors.evening },
      late_night: { ...prevProfile.timeSlotMoodPriors.late_night },
    },
    trackStats: { ...prevProfile.trackStats },
  };
  for (const m of MOODS) {
    next.moodVectors[m.id] = cloneFeatures(prevProfile.moodVectors[m.id] ?? m.centroid);
  }

  const decay = computeTimeDecay(event.timestamp, now);
  applySingleEventToDraft(next, event, track, decay);
  return next;
}

export function toggleTrackLikeInProfile(
  prevProfile: UserTasteProfile,
  track: Track,
  moodId: MoodId,
  timeSlot: TimeSlot,
  liked: boolean
): { nextProfile: UserTasteProfile; event: InteractionEvent | null } {
  const existing = prevProfile.trackStats[track.id] ?? {
    playCount: 0,
    completeCount: 0,
    skipCount: 0,
    liked: false,
    disliked: false,
    lastPlayedAt: 0,
  };

  if (!liked) {
    // Un-like without adding a negative event
    return {
      nextProfile: {
        ...prevProfile,
        trackStats: {
          ...prevProfile.trackStats,
          [track.id]: { ...existing, liked: false },
        },
      },
      event: null,
    };
  }

  const event: InteractionEvent = {
    id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    trackId: track.id,
    type: 'LIKE',
    moodId,
    timestamp: Date.now(),
    listenRatio: 1,
    timeSlot,
  };
  return {
    nextProfile: applyEventIncremental(prevProfile, event, track),
    event,
  };
}

export function getVocalPreferenceDistribution(
  profile: UserTasteProfile
): Record<VocalType, number> {
  const raw: Record<VocalType, number> = {
    lyrical: Math.max(0.2, 1 + profile.vocalTypeAffinity.lyrical),
    choral: Math.max(0.2, 1 + profile.vocalTypeAffinity.choral),
    instrumental: Math.max(0.2, 1 + profile.vocalTypeAffinity.instrumental),
  };
  const sum = raw.lyrical + raw.choral + raw.instrumental;
  return {
    lyrical: raw.lyrical / sum,
    choral: raw.choral / sum,
    instrumental: raw.instrumental / sum,
  };
}
