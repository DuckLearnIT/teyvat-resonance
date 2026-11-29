import { beforeEach, describe, expect, it } from 'vitest';
import {
  appendEvent,
  closeDbForTests,
  deletePlaylist,
  exportAllUserData,
  importAllUserData,
  loadInitialPersistedState,
  resetAllLearningData,
  savePlaylist,
  saveTasteProfile,
} from '../../db/storage';
import { createDefaultTasteProfile } from '../../engine/tasteProfile';
import type { InteractionEvent, SavedPlaylist } from '../../types/music';

describe('IndexedDB persistence & backup round-trip', () => {
  beforeEach(async () => {
    closeDbForTests();
    await resetAllLearningData();
  });

  it('persists events, profile, and playlists and restores identically via Export/Import JSON', async () => {
    const ev: InteractionEvent = {
      id: 'ev-idb-1',
      trackId: 'la-vaguelette',
      type: 'LIKE',
      moodId: 'melancholy',
      timestamp: 1_750_000_000_000,
      listenRatio: 1,
      timeSlot: 'evening',
    };
    await appendEvent(ev);

    const profile = createDefaultTasteProfile();
    profile.totalEvents = 1;
    profile.confidence = 0.125;
    profile.regionAffinity['Fontaine'] = 2.1;
    await saveTasteProfile(profile);

    const playlist: SavedPlaylist = {
      id: 'pl-idb-1',
      title: 'Đêm Fontaine',
      description: 'Test playlist',
      moodId: 'melancholy',
      vocalFilter: 'lyrical',
      trackIds: ['la-vaguelette'],
      createdAt: 1_750_000_000_000,
      updatedAt: 1_750_000_000_000,
    };
    await savePlaylist(playlist);

    const loaded = await loadInitialPersistedState();
    expect(loaded.events).toHaveLength(1);
    expect(loaded.profile.regionAffinity['Fontaine']).toBeCloseTo(2.1);
    expect(loaded.playlists).toHaveLength(1);

    const backup = await exportAllUserData();
    const rawJson = JSON.stringify(backup);

    await resetAllLearningData();
    await deletePlaylist('pl-idb-1');
    const wiped = await loadInitialPersistedState();
    expect(wiped.events).toHaveLength(0);
    expect(wiped.playlists).toHaveLength(0);
    expect(wiped.profile.totalEvents).toBe(0);

    const restored = await importAllUserData(rawJson);
    expect(restored.events).toHaveLength(1);
    expect(restored.profile.regionAffinity['Fontaine']).toBeCloseTo(2.1);
    expect(restored.playlists[0].title).toBe('Đêm Fontaine');
  });

  it('rejects malformed backup JSON safely', async () => {
    await expect(importAllUserData('{bad json')).rejects.toThrow();
    await expect(importAllUserData('{"app":"other"}')).rejects.toThrow();
  });
});
