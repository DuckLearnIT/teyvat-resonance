import { describe, expect, it } from 'vitest';
import type { InteractionEvent, SessionSignal, Track } from '../../types/music';
import {
  adaptUpcomingQueue,
  generateMoodPlaylist,
  selectDiverseWithMMR,
} from '../playlistGenerator';
import { matchesVocalFilter, rankTracks } from '../recommender';
import { applyEventIncremental, createDefaultTasteProfile } from '../tasteProfile';

function createTrack(
  id: string,
  opts: Partial<Track> & { energy?: number; calmness?: number; melancholy?: number }
): Track {
  return {
    id,
    title: opts.title ?? id,
    albumId: opts.albumId ?? `alb-${id}`,
    album: opts.album ?? `Album ${id}`,
    disc: 1,
    trackNumber: 1,
    durationSec: 180,
    region: opts.region ?? 'Mondstadt',
    context: opts.context ?? 'overworld',
    vocalType: opts.vocalType ?? 'instrumental',
    hasVocals: opts.vocalType ? opts.vocalType !== 'instrumental' : false,
    vocalists: opts.vocalists ?? [],
    composers: opts.composers ?? ['Yu-Peng Chen'],
    instruments: opts.instruments ?? ['Piano'],
    youtubeId: opts.youtubeId ?? `yt-${id}-1234`,
    coverUrl: '',
    features: opts.features ?? {
      energy: opts.energy ?? 0.3,
      valence: 0.55,
      calmness: opts.calmness ?? 0.85,
      epicness: 0.2,
      acousticness: 0.85,
      melancholy: opts.melancholy ?? 0.25,
      tempo: opts.energy ?? 0.3,
      vocalPresence: opts.vocalType && opts.vocalType !== 'instrumental' ? 0.9 : 0.04,
    },
    moods: opts.moods ?? ['chill'],
    primaryMood: opts.primaryMood ?? 'chill',
  };
}

describe('recommender & playlistGenerator', () => {
  const tracks: Track[] = [
    createTrack('lyrical-fontaine', {
      title: 'La vaguelette',
      region: 'Fontaine',
      vocalType: 'lyrical',
      albumId: 'alb-lv',
      energy: 0.42,
      calmness: 0.65,
      melancholy: 0.84,
      primaryMood: 'melancholy',
    }),
    createTrack('choral-boss', {
      title: 'Polumnia Omnia',
      region: 'Sumeru',
      vocalType: 'choral',
      context: 'boss',
      albumId: 'alb-sumeru',
      energy: 0.92,
      calmness: 0.1,
      melancholy: 0.6,
      primaryMood: 'dramatic',
    }),
    createTrack('inst-calm-fontaine', {
      title: 'Ballad of Many Waters',
      region: 'Fontaine',
      vocalType: 'instrumental',
      albumId: 'alb-fontaine',
      energy: 0.24,
      calmness: 0.9,
      melancholy: 0.35,
      primaryMood: 'chill',
    }),
    createTrack('inst-calm-liyue', {
      title: "Moon in One's Cup",
      region: 'Liyue',
      vocalType: 'instrumental',
      albumId: 'alb-liyue',
      energy: 0.2,
      calmness: 0.92,
      melancholy: 0.3,
      primaryMood: 'chill',
    }),
    createTrack('inst-battle-natlan', {
      title: 'Rapid Fire',
      region: 'Natlan',
      vocalType: 'instrumental',
      context: 'combat',
      albumId: 'alb-natlan',
      energy: 0.94,
      calmness: 0.08,
      melancholy: 0.12,
      primaryMood: 'epic',
    }),
  ];

  it('strictly respects 2-tier vocal filters (all, vocal, lyrical, choral, instrumental)', () => {
    expect(tracks.filter((t) => matchesVocalFilter(t, 'all'))).toHaveLength(5);
    expect(tracks.filter((t) => matchesVocalFilter(t, 'vocal')).map((t) => t.id)).toEqual([
      'lyrical-fontaine',
      'choral-boss',
    ]);
    expect(tracks.filter((t) => matchesVocalFilter(t, 'lyrical')).map((t) => t.id)).toEqual([
      'lyrical-fontaine',
    ]);
    expect(tracks.filter((t) => matchesVocalFilter(t, 'choral')).map((t) => t.id)).toEqual([
      'choral-boss',
    ]);
    expect(tracks.filter((t) => matchesVocalFilter(t, 'instrumental'))).toHaveLength(3);
  });

  it('adapts rankings after user learns preference for Fontaine lyrical over Liyue instrumental', () => {
    let profile = createDefaultTasteProfile();
    const now = Date.now();
    // Simulate repeated likes & completes for Fontaine & lyrical songs
    for (let i = 0; i < 8; i++) {
      const ev: InteractionEvent = {
        id: `like-${i}`,
        trackId: tracks[0].id,
        type: 'LIKE',
        moodId: 'chill',
        timestamp: now + i * 1000,
        listenRatio: 1,
        timeSlot: 'evening',
      };
      profile = applyEventIncremental(profile, ev, tracks[0], now + 10000);
    }

    const ranked = rankTracks(tracks, { moodId: 'chill', now: now + 20000 }, profile);
    const fontaineIdx = ranked.findIndex((s) => s.track.id === 'inst-calm-fontaine');
    const liyueIdx = ranked.findIndex((s) => s.track.id === 'inst-calm-liyue');
    expect(fontaineIdx).toBeLessThan(liyueIdx);
    expect(ranked[0].reasons.length).toBeGreaterThan(0);
  });

  it('re-ranks upcoming queue away from high-energy tracks when user skips early repeatedly', () => {
    const profile = createDefaultTasteProfile();
    const upcoming = rankTracks(
      [tracks[4], tracks[1], tracks[2], tracks[3]],
      { moodId: 'epic' },
      profile
    );

    const skipSignals: SessionSignal[] = [
      { trackId: 'inst-battle-natlan', type: 'SKIP_EARLY', features: tracks[4].features, timestamp: 1 },
      { trackId: 'choral-boss', type: 'SKIP_EARLY', features: tracks[1].features, timestamp: 2 },
    ];

    const adapted = adaptUpcomingQueue(upcoming, 'chill', skipSignals, profile, 0.3);
    expect(adapted[0].track.features.calmness).toBeGreaterThan(0.7);
  });

  it('enforces MMR album diversity so same-album tracks are spread apart', () => {
    const profile = createDefaultTasteProfile();
    const sameAlbumPool: Track[] = [
      ...Array.from({ length: 6 }, (_, i) =>
        createTrack(`same-${i}`, { albumId: 'same-alb', energy: 0.25 + i * 0.01 })
      ),
      createTrack('other-1', { albumId: 'other-alb-1', energy: 0.27 }),
      createTrack('other-2', { albumId: 'other-alb-2', energy: 0.28 }),
    ];

    const ranked = rankTracks(sameAlbumPool, { moodId: 'chill' }, profile);
    const diverse = selectDiverseWithMMR(ranked, 5, 0.72);
    // Ensure non-same-album tracks get surfaced early rather than 5 consecutive from same-alb
    const uniqueAlbums = new Set(diverse.map((x) => x.track.albumId));
    expect(uniqueAlbums.size).toBe(3);

    const pl = generateMoodPlaylist(
      sameAlbumPool,
      { moodId: 'chill', vocalFilter: 'all', count: 5 },
      profile
    );
    expect(pl.tracks).toHaveLength(5);
  });
});
