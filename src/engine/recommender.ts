import type {
  AudioFeatures,
  GameFilter,
  MoodId,
  ScoreBreakdown,
  ScoredTrack,
  SessionSignal,
  TimeSlot,
  Track,
  UserTasteProfile,
  VocalFilter,
} from '../types/music';
import { GAME_META } from '../utils/format';
import { getCurrentTimeSlot, MOOD_MAP } from './moods';
import { SIGNAL_WEIGHTS } from './tasteProfile';
import {
  blendFeatures,
  clamp01,
  cloneFeatures,
  cosineSimilarity,
  FEATURE_KEYS,
  rbfSimilarity,
} from './vectorMath';

export interface ScoringContext {
  moodId: MoodId;
  gameFilter?: GameFilter;
  vocalFilter?: VocalFilter;
  energyOffset?: number; // -0.35 to +0.35
  discoveryDial?: number; // 0 to 1
  timeSlot?: TimeSlot;
  sessionSignals?: SessionSignal[];
  seedFeatures?: AudioFeatures;
  now?: number;
}

export function matchesGameFilter(track: Track, gameFilter: GameFilter = 'all'): boolean {
  if (!gameFilter || gameFilter === 'all') return true;
  return (track.game ?? 'genshin') === gameFilter;
}

export function matchesVocalFilter(track: Track, filter: VocalFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'vocal':
      return track.hasVocals;
    case 'lyrical':
      return track.vocalType === 'lyrical';
    case 'choral':
      return track.vocalType === 'choral';
    case 'instrumental':
      return track.vocalType === 'instrumental';
  }
}

function buildAdjustedMoodTarget(moodId: MoodId, energyOffset = 0): AudioFeatures {
  const base = cloneFeatures(MOOD_MAP[moodId].centroid);
  if (Math.abs(energyOffset) < 0.01) return base;
  base.energy = clamp01(base.energy + energyOffset);
  base.tempo = clamp01(base.tempo + energyOffset * 0.8);
  base.calmness = clamp01(base.calmness - energyOffset * 0.75);
  return base;
}

function normalizeAffinity(val: number, scale = 4): number {
  return Math.tanh(val / scale); // maps (-inf, +inf) -> (-1, 1)
}

function computeSessionMomentum(
  track: Track,
  signals: SessionSignal[]
): number {
  if (!signals.length) return 0;
  const recent = signals.slice(-5);
  let total = 0;
  let weightSum = 0;

  for (let i = 0; i < recent.length; i++) {
    const sig = recent[i];
    const recencyWeight = (i + 1) / recent.length; // newest matters most
    const baseSignalW = SIGNAL_WEIGHTS[sig.type] ?? 0;
    const sim = rbfSimilarity(track.features, sig.features, 0.45);
    if (baseSignalW >= 0) {
      total += recencyWeight * (baseSignalW / 2.5) * sim;
    } else {
      // Negative signal pushes away from similar tracks in the current session
      total -= recencyWeight * (Math.abs(baseSignalW) / 2.0) * sim;
    }
    weightSum += recencyWeight;
  }

  return weightSum > 0 ? Math.max(-1, Math.min(1, total / weightSum)) : 0;
}

export function scoreTrack(
  track: Track,
  context: ScoringContext,
  profile: UserTasteProfile
): ScoredTrack {
  const now = context.now ?? Date.now();
  const timeSlot = context.timeSlot ?? getCurrentTimeSlot(new Date(now));
  const energyOffset = context.energyOffset ?? 0;
  const discoveryDial = context.discoveryDial ?? 0.35;
  const moodTarget = context.seedFeatures ?? buildAdjustedMoodTarget(context.moodId, energyOffset);

  // 1. Mood Fit (0..1)
  const moodCos = cosineSimilarity(track.features, moodTarget);
  const moodRbf = rbfSimilarity(track.features, moodTarget, 0.56);
  const moodFit = 0.45 * moodCos + 0.55 * moodRbf;

  // 2. Personalized Taste Similarity (0..1, gated by confidence)
  const moodPersonalVec = profile.moodVectors[context.moodId] ?? moodTarget;
  const effectiveUserVec = blendFeatures(profile.globalVector, moodPersonalVec, 0.65);
  const userTasteRaw =
    0.45 * cosineSimilarity(track.features, effectiveUserVec) +
    0.55 * rbfSimilarity(track.features, effectiveUserVec, 0.6);
  const tasteSim = userTasteRaw * profile.confidence;

  // 3. Categorical Metadata Affinity (-1..1 mapped toward 0..1 contribution)
  const gameId = track.game ?? 'genshin';
  const gameAff = normalizeAffinity(profile.gameAffinity?.[gameId] ?? 0, 5);
  const regAff = normalizeAffinity(profile.regionAffinity[track.region] ?? 0, 5);
  const vocAff = normalizeAffinity(profile.vocalTypeAffinity[track.vocalType] ?? 0, 5);
  const compMax =
    track.composers.length > 0
      ? Math.max(...track.composers.map((c) => profile.composerAffinity[c] ?? 0))
      : 0;
  const compAff = normalizeAffinity(compMax, 4);
  const albAff = normalizeAffinity(profile.albumAffinity[track.albumId] ?? 0, 4);
  const slotPrior = normalizeAffinity(
    profile.timeSlotMoodPriors[timeSlot]?.[track.primaryMood] ?? 0,
    4
  );
  const metaRaw =
    0.28 * regAff +
    0.27 * vocAff +
    0.15 * gameAff +
    0.12 * compAff +
    0.09 * albAff +
    0.09 * slotPrior;
  const metaAffinity = ((metaRaw + 1) / 2) * profile.confidence;

  // 4. Real-time Session Momentum (-1..1)
  const sessionMomentum = computeSessionMomentum(track, context.sessionSignals ?? []);

  // 5. UCB Discovery Novelty (0..1)
  const stats = profile.trackStats[track.id];
  const playCount = stats?.playCount ?? 0;
  const baseNovelty = 1 / Math.sqrt(1 + playCount);
  const unplayedBoost = playCount === 0 ? 0.2 : 0;
  // Keep discovery aligned with moodFit so unplayed jarring tracks don't dominate
  const discoveryBonus = Math.min(1, (baseNovelty + unplayedBoost) * (0.45 + 0.55 * moodFit)) * discoveryDial;

  // 6. Fatigue & Dislike Penalty (>= 0)
  let fatiguePenalty = 0;
  if (stats) {
    if (stats.disliked) {
      fatiguePenalty += 1.5;
    }
    if (stats.lastPlayedAt > 0) {
      const minutesSince = Math.max(0, (now - stats.lastPlayedAt) / 60_000);
      if (minutesSince < 120) {
        fatiguePenalty += 0.42 * Math.exp(-minutesSince / 45);
      } else if (minutesSince < 720) {
        fatiguePenalty += 0.12 * Math.exp(-(minutesSince - 120) / 300);
      }
    }
    if (stats.skipCount > stats.completeCount + 1) {
      fatiguePenalty += 0.25 * Math.min(1, (stats.skipCount - stats.completeCount) / 4);
    }
  }

  // Quality bonus for tracks with playable YouTube source
  const playableBonus = track.youtubeId ? 0.04 : -0.4;

  // Final hybrid score
  const score =
    0.38 * moodFit +
    0.26 * tasteSim +
    0.16 * metaAffinity +
    0.12 * ((sessionMomentum + 1) / 2) +
    0.10 * discoveryBonus +
    playableBonus -
    fatiguePenalty;

  // Intuitive 60-99% match badge for UI
  const rawMatch =
    0.62 * moodFit +
    0.25 * (profile.confidence > 0.05 ? userTasteRaw : moodFit) +
    0.13 * Math.max(0, 0.5 + metaRaw * 0.5);
  const matchPercent = Math.max(58, Math.min(99, Math.round(rawMatch * 100)));

  // Human-readable Vietnamese explanations
  const reasons: string[] = [];
  if (moodFit >= 0.72) {
    reasons.push(`Hợp mood ${MOOD_MAP[context.moodId].name}`);
  }
  if (profile.confidence >= 0.15) {
    if (regAff >= 0.25) {
      reasons.push(`Gu nhạc ${track.region} bạn hay nghe`);
    }
    if (vocAff >= 0.25) {
      const vLabel =
        track.vocalType === 'lyrical'
          ? 'Ca khúc có lời'
          : track.vocalType === 'choral'
            ? 'Hợp xướng / Opera'
            : 'Nhạc không lời';
      reasons.push(`Đúng chất ${vLabel} ưa thích`);
    }
    if (compAff >= 0.25 && track.composers[0]) {
      reasons.push(`Phong cách ${track.composers[0]}`);
    }
    if (userTasteRaw >= 0.78 && reasons.length < 3) {
      reasons.push('Khớp hồ sơ Taste DNA của bạn');
    }
  }
  if (playCount === 0 && discoveryDial >= 0.25 && reasons.length < 3) {
    reasons.push(`Khám phá mới từ ${GAME_META[gameId].shortLabel}`);
  }
  if (sessionMomentum >= 0.35 && reasons.length < 3) {
    reasons.push('Nối tiếp mạch cảm xúc vừa nghe');
  }
  if (reasons.length === 0) {
    reasons.push(`${track.region} • ${MOOD_MAP[track.primaryMood].name}`);
  }

  const breakdown: ScoreBreakdown = {
    moodFit,
    tasteSim,
    metaAffinity,
    sessionMomentum,
    discoveryBonus,
    fatiguePenalty,
  };

  return {
    track,
    score,
    matchPercent,
    breakdown,
    reasons: reasons.slice(0, 3),
  };
}

export function rankTracks(
  tracks: Track[],
  context: ScoringContext,
  profile: UserTasteProfile
): ScoredTrack[] {
  const filter = context.vocalFilter ?? 'all';
  const gFilter = context.gameFilter ?? 'all';
  const filtered = tracks.filter(
    (t) => matchesGameFilter(t, gFilter) && matchesVocalFilter(t, filter)
  );
  const scored = filtered.map((t) => scoreTrack(t, context, profile));
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export function trackSimilarity(a: Track, b: Track): number {
  let distSq = 0;
  for (const k of FEATURE_KEYS) {
    const d = a.features[k] - b.features[k];
    distSq += d * d;
  }
  const featSim = Math.exp(-distSq / 0.45);
  const albumBonus = a.albumId === b.albumId ? 0.25 : 0;
  const regionBonus = a.region === b.region ? 0.1 : 0;
  return Math.min(1, featSim * 0.65 + albumBonus + regionBonus);
}
