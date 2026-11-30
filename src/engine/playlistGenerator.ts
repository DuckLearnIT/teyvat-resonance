import type {
  GameFilter,
  GeneratedPlaylist,
  MoodId,
  ScoredTrack,
  SessionSignal,
  TimeSlot,
  Track,
  UserTasteProfile,
  VocalFilter,
} from '../types/music';
import { getCurrentTimeSlot, MOOD_MAP, TIME_SLOT_CONFIG } from './moods';
import {
  matchesGameFilter,
  matchesVocalFilter,
  rankTracks,
  scoreTrack,
  trackSimilarity,
} from './recommender';
import { getVocalPreferenceDistribution } from './tasteProfile';

export interface PlaylistGenerationOptions {
  moodId: MoodId;
  gameFilter?: GameFilter;
  vocalFilter: VocalFilter;
  energyOffset?: number;
  discoveryDial?: number;
  regionFilter?: string | null;
  count?: number;
  sessionSignals?: SessionSignal[];
  excludeTrackIds?: Set<string>;
  unplayableYoutubeIds?: Set<string>;
  onlyPlayable?: boolean;
}

/**
 * Maximal Marginal Relevance (MMR) re-ranking to avoid consecutive same-album fatigue
 * and promote balanced variety across Teyvat regions.
 */
export function selectDiverseWithMMR(
  candidates: ScoredTrack[],
  count: number,
  lambda = 0.78
): ScoredTrack[] {
  if (candidates.length <= 1) return candidates.slice(0, count);

  const pool = candidates.slice(0, Math.max(count * 4, 90));
  const maxScore = Math.max(...pool.map((c) => c.score));
  const minScore = Math.min(...pool.map((c) => c.score));
  const span = Math.max(0.001, maxScore - minScore);

  const selected: ScoredTrack[] = [];
  const remaining = [...pool];
  const albumCounts: Record<string, number> = {};

  while (selected.length < count && remaining.length > 0) {
    let bestIdx = 0;
    let bestVal = -Infinity;
    const prevAlbum = selected[selected.length - 1]?.track.albumId;
    const prev2Album = selected[selected.length - 2]?.track.albumId;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const normRel = (cand.score - minScore) / span;

      let maxSim = 0;
      // Compare against up to last 6 selected tracks for fast, sharp local diversity
      const lookback = selected.slice(-6);
      for (const s of lookback) {
        const sim = trackSimilarity(cand.track, s.track);
        if (sim > maxSim) maxSim = sim;
      }

      let albumPenalty = 0;
      const alb = cand.track.albumId;
      if (alb === prevAlbum) albumPenalty += 0.35;
      if (alb === prevAlbum && alb === prev2Album) albumPenalty += 0.65;
      albumPenalty += (albumCounts[alb] ?? 0) * 0.08;

      const mmrVal = lambda * normRel - (1 - lambda) * maxSim - albumPenalty;
      if (mmrVal > bestVal) {
        bestVal = mmrVal;
        bestIdx = i;
      }
    }

    const picked = remaining.splice(bestIdx, 1)[0];
    selected.push(picked);
    albumCounts[picked.track.albumId] = (albumCounts[picked.track.albumId] ?? 0) + 1;
  }

  return selected;
}

/**
 * Sequences a playlist into a smooth emotional arc:
 * Gentle intro -> Core mood -> Peak intensity -> Soft landing.
 */
export function sequenceEnergyArc(items: ScoredTrack[]): ScoredTrack[] {
  if (items.length <= 4) return items;

  const sortedByEnergy = [...items].sort(
    (a, b) => a.track.features.energy - b.track.features.energy
  );
  const n = sortedByEnergy.length;
  const introCount = Math.max(1, Math.floor(n * 0.16));
  const outroCount = Math.max(1, Math.floor(n * 0.2));

  // Take mild-energy tracks for intro & outro, keep highest-score peak for middle-late
  const mildPool = sortedByEnergy.slice(0, introCount + outroCount);
  const corePool = sortedByEnergy.slice(introCount + outroCount);

  const intro = mildPool.filter((_, idx) => idx % 2 === 0).slice(0, introCount);
  const outro = mildPool.filter((_, idx) => idx % 2 === 1).slice(0, outroCount).reverse();

  // Order core so energy rises gently toward ~70% mark then eases down
  const midSplit = Math.ceil(corePool.length * 0.7);
  const rising = corePool.slice(0, midSplit);
  const easing = corePool.slice(midSplit).reverse();

  const merged = [...intro, ...rising, ...easing, ...outro];
  // Deduplicate safety guard while preserving all items
  const seen = new Set<string>();
  const finalSeq: ScoredTrack[] = [];
  for (const item of merged) {
    if (!seen.has(item.track.id)) {
      seen.add(item.track.id);
      finalSeq.push(item);
    }
  }
  for (const item of items) {
    if (!seen.has(item.track.id)) {
      seen.add(item.track.id);
      finalSeq.push(item);
    }
  }
  return finalSeq;
}

function filterPlayablePool(
  tracks: Track[],
  options: PlaylistGenerationOptions,
  profile: UserTasteProfile
): Track[] {
  const onlyPlayable = options.onlyPlayable ?? true;
  const gFilter = options.gameFilter ?? 'all';
  return tracks.filter((t) => {
    if (onlyPlayable && !t.youtubeId) return false;
    if (t.youtubeId && options.unplayableYoutubeIds?.has(t.youtubeId)) return false;
    if (options.excludeTrackIds?.has(t.id)) return false;
    if (!matchesGameFilter(t, gFilter)) return false;
    if (options.regionFilter && t.region !== options.regionFilter) return false;
    if (!matchesVocalFilter(t, options.vocalFilter)) return false;
    const stat = profile.trackStats[t.id];
    if (stat?.disliked) return false;
    return true;
  });
}

export function generateMoodPlaylist(
  tracks: Track[],
  options: PlaylistGenerationOptions,
  profile: UserTasteProfile
): GeneratedPlaylist {
  const count = options.count ?? 25;
  const gFilter = options.gameFilter ?? 'all';
  let effectiveVocalFilter = options.vocalFilter;
  let pool = filterPlayablePool(tracks, options, profile);

  if (pool.length === 0) {
    // Fallback within same game (e.g., Minecraft has 0 vocal tracks -> fall back to instrumental in Minecraft!)
    pool = tracks.filter(
      (t) =>
        (!options.onlyPlayable || Boolean(t.youtubeId)) &&
        matchesGameFilter(t, gFilter) &&
        matchesVocalFilter(t, options.vocalFilter)
    );
    if (pool.length === 0 && gFilter !== 'all') {
      effectiveVocalFilter = 'all';
      pool = tracks.filter(
        (t) => (!options.onlyPlayable || Boolean(t.youtubeId)) && matchesGameFilter(t, gFilter)
      );
    }
  }

  const ranked = rankTracks(
    pool,
    {
      moodId: options.moodId,
      gameFilter: gFilter,
      vocalFilter: effectiveVocalFilter,
      energyOffset: options.energyOffset,
      discoveryDial: options.discoveryDial,
      sessionSignals: options.sessionSignals,
    },
    profile
  );

  const diverse = selectDiverseWithMMR(ranked, count);
  const sequenced = sequenceEnergyArc(diverse);
  const moodDef = MOOD_MAP[options.moodId];

  return {
    id: `pl-mood-${gFilter}-${options.moodId}-${options.vocalFilter}`,
    title: `${moodDef.name} Mix`,
    subtitle: `${moodDef.tagline} • ${sequenced.length} bản nhạc tuyển chọn theo gu của bạn`,
    kind: 'daily_mood',
    moodId: options.moodId,
    vocalFilter: options.vocalFilter,
    tracks: sequenced,
    createdAt: Date.now(),
  };
}

export function generateTrackRadio(
  seedTrack: Track,
  tracks: Track[],
  profile: UserTasteProfile,
  vocalFilter: VocalFilter = 'all',
  unplayableYoutubeIds?: Set<string>,
  count = 25
): GeneratedPlaylist {
  const pool = tracks.filter((t) => {
    if (t.id === seedTrack.id) return false;
    if (!t.youtubeId || unplayableYoutubeIds?.has(t.youtubeId)) return false;
    if (!matchesVocalFilter(t, vocalFilter)) return false;
    if (profile.trackStats[t.id]?.disliked) return false;
    return true;
  });

  const ranked = pool
    .map((t) =>
      scoreTrack(
        t,
        {
          moodId: seedTrack.primaryMood,
          seedFeatures: seedTrack.features,
          discoveryDial: 0.35,
        },
        profile
      )
    )
    .sort((a, b) => b.score - a.score);

  const diverse = selectDiverseWithMMR(ranked, count - 1, 0.8);
  const seedScored = scoreTrack(
    seedTrack,
    { moodId: seedTrack.primaryMood, seedFeatures: seedTrack.features },
    profile
  );
  seedScored.reasons = ['Bài gốc khởi tạo Radio'];

  return {
    id: `pl-radio-${seedTrack.id}`,
    title: `Radio: ${seedTrack.title}`,
    subtitle: `Phát liên tục các giai điệu đồng điệu từ ${seedTrack.region}`,
    kind: 'radio',
    moodId: seedTrack.primaryMood,
    vocalFilter,
    tracks: [seedScored, ...diverse],
    createdAt: Date.now(),
  };
}

export function generateAutoMixes(
  tracks: Track[],
  profile: UserTasteProfile,
  activeMood: MoodId,
  vocalFilter: VocalFilter,
  unplayableYoutubeIds?: Set<string>,
  gameFilter: GameFilter = 'all'
): GeneratedPlaylist[] {
  const scopedTracks =
    gameFilter === 'all' ? tracks : tracks.filter((t) => matchesGameFilter(t, gameFilter));
  const baseTracks = scopedTracks.length > 0 ? scopedTracks : tracks;
  const timeSlot: TimeSlot = getCurrentTimeSlot();
  const slotInfo = TIME_SLOT_CONFIG[timeSlot];

  // 1. Daily Mood Mix (using active mood & vocalFilter)
  const dailyMood = generateMoodPlaylist(
    baseTracks,
    {
      moodId: activeMood,
      gameFilter,
      vocalFilter,
      discoveryDial: 0.32,
      count: 25,
      unplayableYoutubeIds,
    },
    profile
  );

  // 2. Discover Weekly ("Khám Phá Đa Vũ Trụ")
  const discoverPool = baseTracks.filter(
    (t) =>
      Boolean(t.youtubeId) &&
      !unplayableYoutubeIds?.has(t.youtubeId!) &&
      !profile.trackStats[t.id]?.disliked &&
      (profile.trackStats[t.id]?.playCount ?? 0) === 0
  );
  const discoverSource =
    discoverPool.length >= 20 ? discoverPool : baseTracks.filter((t) => Boolean(t.youtubeId));
  const discoverRanked = rankTracks(
    discoverSource,
    { moodId: activeMood, gameFilter, discoveryDial: 0.95 },
    profile
  );
  const discoverMix: GeneratedPlaylist = {
    id: 'pl-auto-discover',
    title: 'Khám Phá Đa Vũ Trụ (Discover Mix)',
    subtitle: 'Những viên ngọc ẩn bạn chưa từng nghe nhưng khớp với Taste DNA',
    kind: 'discover',
    moodId: activeMood,
    vocalFilter: 'all',
    tracks: sequenceEnergyArc(selectDiverseWithMMR(discoverRanked, 24, 0.72)),
    createdAt: Date.now(),
  };

  // 3. Vocal Showcase ("Tuyển Tập Có Lời Cho Bạn")
  const vocalDist = getVocalPreferenceDistribution(profile);
  const vocalTotal = vocalDist.lyrical + vocalDist.choral;
  const lyricalTarget = Math.max(5, Math.min(18, Math.round(22 * (vocalDist.lyrical / vocalTotal))));
  const choralTarget = 22 - lyricalTarget;

  const vocalSource = baseTracks.some((t) => t.hasVocals) ? baseTracks : tracks;
  const lyricalMix = generateMoodPlaylist(
    vocalSource,
    { moodId: activeMood, vocalFilter: 'lyrical', discoveryDial: 0.4, count: lyricalTarget, unplayableYoutubeIds },
    profile
  );
  const choralMix = generateMoodPlaylist(
    vocalSource,
    { moodId: 'dramatic', vocalFilter: 'choral', discoveryDial: 0.4, count: choralTarget, unplayableYoutubeIds },
    profile
  );
  const interleavedVocals: ScoredTrack[] = [];
  const maxLen = Math.max(lyricalMix.tracks.length, choralMix.tracks.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < lyricalMix.tracks.length) interleavedVocals.push(lyricalMix.tracks[i]);
    if (i < choralMix.tracks.length) interleavedVocals.push(choralMix.tracks[i]);
  }
  const vocalShowcase: GeneratedPlaylist = {
    id: 'pl-auto-vocal',
    title: 'Tuyển Tập Có Lời Cho Bạn',
    subtitle: 'Cân bằng giữa Ca khúc hát lời & Hợp xướng Opera theo gu của bạn',
    kind: 'vocal_showcase',
    moodId: activeMood,
    vocalFilter: 'vocal',
    tracks: interleavedVocals.slice(0, 22),
    createdAt: Date.now(),
  };

  // 4. Instrumental Focus Mix ("Không Lời Chuyên Sâu")
  const instMixRaw = generateMoodPlaylist(
    baseTracks,
    { moodId: 'focus', gameFilter, vocalFilter: 'instrumental', discoveryDial: 0.35, count: 25, unplayableYoutubeIds },
    profile
  );
  const instMix: GeneratedPlaylist = {
    ...instMixRaw,
    id: 'pl-auto-instrumental',
    title: 'Không Lời Chuyên Sâu (Genshin • HSR • HI3 • Minecraft)',
    subtitle: 'Nhạc giao hưởng HOYO-MiX, piano C418 & nhạc cụ mộc giúp tập trung sâu',
    kind: 'instrumental_focus',
  };

  // 5. Time-of-Day Adaptive Mix
  const slotPriorMap = profile.timeSlotMoodPriors[timeSlot];
  let bestSlotMood: MoodId = slotInfo.defaultMood;
  let bestSlotVal = 0;
  for (const [mid, val] of Object.entries(slotPriorMap)) {
    if (typeof val === 'number' && val > bestSlotVal) {
      bestSlotVal = val;
      bestSlotMood = mid as MoodId;
    }
  }
  const timeMixRaw = generateMoodPlaylist(
    baseTracks,
    { moodId: bestSlotMood, gameFilter, vocalFilter: 'all', discoveryDial: 0.4, count: 22, unplayableYoutubeIds },
    profile
  );
  const timeMix: GeneratedPlaylist = {
    ...timeMixRaw,
    id: `pl-auto-timeslot-${timeSlot}`,
    title: `${slotInfo.label}: ${slotInfo.title}`,
    subtitle: slotInfo.subtitle,
    kind: 'time_slot',
  };

  return [dailyMood, discoverMix, vocalShowcase, instMix, timeMix];
}

/**
 * Re-ranks remaining upcoming items in the live playback queue based on
 * mid-session feedback (e.g., consecutive early skips shift away from skipped style).
 */
export function adaptUpcomingQueue(
  upcoming: ScoredTrack[],
  moodId: MoodId,
  sessionSignals: SessionSignal[],
  profile: UserTasteProfile,
  discoveryDial: number
): ScoredTrack[] {
  if (upcoming.length <= 1) return upcoming;
  const reScored = upcoming.map((item) =>
    scoreTrack(
      item.track,
      {
        moodId,
        sessionSignals,
        discoveryDial,
      },
      profile
    )
  );
  reScored.sort((a, b) => b.score - a.score);
  return selectDiverseWithMMR(reScored, reScored.length, 0.82);
}
