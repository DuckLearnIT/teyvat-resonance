import { describe, expect, it } from 'vitest';
import type { InteractionEvent, Track } from '../../types/music';
import {
  applyEventIncremental,
  computeTimeDecay,
  createDefaultTasteProfile,
  getVocalPreferenceDistribution,
  rebuildTasteProfile,
} from '../tasteProfile';

function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: overrides.id ?? 'track-1',
    title: overrides.title ?? 'Sample Track',
    albumId: overrides.albumId ?? 'album-1',
    album: overrides.album ?? 'Fountain of Belleau',
    disc: 1,
    trackNumber: 1,
    durationSec: 180,
    region: overrides.region ?? 'Fontaine',
    context: overrides.context ?? 'overworld',
    vocalType: overrides.vocalType ?? 'lyrical',
    hasVocals: overrides.hasVocals ?? true,
    vocalists: overrides.vocalists ?? ['Cécilia Cara'],
    composers: overrides.composers ?? ['Dimeng Yuan'],
    instruments: overrides.instruments ?? ['Piano', 'Strings'],
    youtubeId: 'lm3t3myPspk',
    coverUrl: '',
    features: overrides.features ?? {
      energy: 0.45,
      valence: 0.25,
      calmness: 0.6,
      epicness: 0.78,
      acousticness: 0.85,
      melancholy: 0.86,
      tempo: 0.4,
      vocalPresence: 0.95,
    },
    moods: overrides.moods ?? ['melancholy', 'dramatic'],
    primaryMood: overrides.primaryMood ?? 'melancholy',
  };
}

describe('tasteProfile engine', () => {
  it('pulls global and mood 8D vectors toward liked tracks and updates confidence', () => {
    const profile0 = createDefaultTasteProfile();
    expect(profile0.confidence).toBe(0);

    const softFontaine = makeTrack();
    let profile = profile0;
    const now = Date.now();
    for (let i = 0; i < 6; i++) {
      const ev: InteractionEvent = {
        id: `ev-${i}`,
        trackId: softFontaine.id,
        type: i % 2 === 0 ? 'LIKE' : 'LISTEN_COMPLETE',
        moodId: 'melancholy',
        timestamp: now + i * 1000,
        listenRatio: 1,
        timeSlot: 'evening',
      };
      profile = applyEventIncremental(profile, ev, softFontaine, now + 7000);
    }

    expect(profile.totalEvents).toBe(6);
    expect(profile.confidence).toBeGreaterThan(0.4);
    expect(profile.globalVector.melancholy).toBeGreaterThan(0.65);
    expect(profile.globalVector.vocalPresence).toBeGreaterThan(0.68);
    expect(profile.regionAffinity['Fontaine']).toBeGreaterThan(5);
    expect(profile.composerAffinity['Dimeng Yuan']).toBeGreaterThan(4);
    expect(profile.trackStats[softFontaine.id].liked).toBe(true);
    expect(profile.trackStats[softFontaine.id].completeCount).toBe(3);

    const vocalDist = getVocalPreferenceDistribution(profile);
    expect(vocalDist.lyrical).toBeGreaterThan(vocalDist.instrumental);
  });

  it('pushes away from early-skipped and disliked track characteristics', () => {
    const loudBoss = makeTrack({
      id: 'boss-1',
      region: 'Inazuma',
      vocalType: 'choral',
      context: 'boss',
      features: {
        energy: 0.96,
        valence: 0.2,
        calmness: 0.05,
        epicness: 0.98,
        acousticness: 0.25,
        melancholy: 0.4,
        tempo: 0.92,
        vocalPresence: 0.85,
      },
    });

    const initial = createDefaultTasteProfile();
    const ev: InteractionEvent = {
      id: 'ev-skip',
      trackId: loudBoss.id,
      type: 'DISLIKE',
      moodId: 'chill',
      timestamp: Date.now(),
      listenRatio: 0.05,
      timeSlot: 'late_night',
    };
    const updated = applyEventIncremental(initial, ev, loudBoss);

    expect(updated.globalVector.energy).toBeLessThan(initial.globalVector.energy);
    expect(updated.globalVector.calmness).toBeGreaterThan(initial.globalVector.calmness);
    expect(updated.trackStats[loudBoss.id].disliked).toBe(true);
    expect(updated.regionAffinity['Inazuma']).toBeLessThan(0);
  });

  it('applies 14-day exponential time decay so recent signals outweigh stale ones', () => {
    const now = 1_750_000_000_000;
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    expect(computeTimeDecay(now, now)).toBeCloseTo(1, 5);
    expect(computeTimeDecay(thirtyDaysAgo, now)).toBeLessThan(0.15);

    const oldRockTrack = makeTrack({
      id: 'old-rock',
      region: 'Natlan',
      vocalType: 'lyrical',
      features: {
        energy: 0.95,
        valence: 0.7,
        calmness: 0.1,
        epicness: 0.9,
        acousticness: 0.2,
        melancholy: 0.15,
        tempo: 0.9,
        vocalPresence: 0.95,
      },
    });
    const newCalmTrack = makeTrack({
      id: 'new-calm',
      region: 'Liyue',
      vocalType: 'instrumental',
      hasVocals: false,
      features: {
        energy: 0.18,
        valence: 0.55,
        calmness: 0.94,
        epicness: 0.14,
        acousticness: 0.92,
        melancholy: 0.3,
        tempo: 0.2,
        vocalPresence: 0.04,
      },
    });

    const tracksById = { [oldRockTrack.id]: oldRockTrack, [newCalmTrack.id]: newCalmTrack };
    const events: InteractionEvent[] = [
      {
        id: 'old-1',
        trackId: oldRockTrack.id,
        type: 'LIKE',
        moodId: 'epic',
        timestamp: thirtyDaysAgo,
        listenRatio: 1,
        timeSlot: 'afternoon',
      },
      {
        id: 'new-1',
        trackId: newCalmTrack.id,
        type: 'LIKE',
        moodId: 'chill',
        timestamp: now - 60_000,
        listenRatio: 1,
        timeSlot: 'evening',
      },
    ];

    const rebuilt = rebuildTasteProfile(events, tracksById, now);
    expect(rebuilt.regionAffinity['Liyue']).toBeGreaterThan(
      rebuilt.regionAffinity['Natlan']
    );
    expect(rebuilt.globalVector.calmness).toBeGreaterThan(0.5);
  });
});
