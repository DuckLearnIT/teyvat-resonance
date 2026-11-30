import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { createDefaultTasteProfile } from '../engine/tasteProfile';
import type {
  AppSettings,
  InteractionEvent,
  SavedPlaylist,
  UserTasteProfile,
} from '../types/music';

interface TeyvatResonanceDB extends DBSchema {
  events: {
    key: string;
    value: InteractionEvent;
    indexes: { 'by-timestamp': number };
  };
  profile: {
    key: string;
    value: UserTasteProfile;
  };
  playlists: {
    key: string;
    value: SavedPlaylist;
    indexes: { 'by-updated': number };
  };
  settings: {
    key: string;
    value: AppSettings;
  };
}

const DB_NAME = 'teyvat-resonance-db';
const DB_VERSION = 1;
const PROFILE_KEY = 'user-taste-profile';
const SETTINGS_KEY = 'app-settings';

export const DEFAULT_SETTINGS: AppSettings = {
  gameFilter: 'all',
  activeMood: 'chill',
  vocalFilter: 'all',
  energyOffset: 0,
  discoveryDial: 0.35,
  volume: 80,
  muted: false,
  shuffle: false,
  repeatMode: 'all',
  unplayableYoutubeIds: [],
  companionId: 'furina',
  companionSeat: 'center',
  companionPosture: 'tv',
  companionOffsetX: 0,
  companionOffsetY: 0,
  companionScale: 1,
  companionBrightness: 1,
  companionHatOff: false,
  companionVoiceEnabled: true,
  companionVoiceVolume: 0.9,
};

let dbPromise: Promise<IDBPDatabase<TeyvatResonanceDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<TeyvatResonanceDB>> {
  if (!dbPromise) {
    dbPromise = openDB<TeyvatResonanceDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('events')) {
          const evStore = db.createObjectStore('events', { keyPath: 'id' });
          evStore.createIndex('by-timestamp', 'timestamp');
        }
        if (!db.objectStoreNames.contains('profile')) {
          db.createObjectStore('profile');
        }
        if (!db.objectStoreNames.contains('playlists')) {
          const plStore = db.createObjectStore('playlists', { keyPath: 'id' });
          plStore.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
      },
    });
  }
  return dbPromise;
}

export function closeDbForTests(): void {
  if (dbPromise) {
    dbPromise.then((db) => db.close()).catch(() => {});
    dbPromise = null;
  }
}

export interface PersistedSnapshot {
  events: InteractionEvent[];
  profile: UserTasteProfile;
  playlists: SavedPlaylist[];
  settings: AppSettings;
}

export async function loadInitialPersistedState(): Promise<PersistedSnapshot> {
  const db = await getDb();
  const [eventsRaw, profileRaw, playlistsRaw, settingsRaw] = await Promise.all([
    db.getAllFromIndex('events', 'by-timestamp'),
    db.get('profile', PROFILE_KEY),
    db.getAllFromIndex('playlists', 'by-updated'),
    db.get('settings', SETTINGS_KEY),
  ]);

  const events = eventsRaw.sort((a, b) => b.timestamp - a.timestamp);
  const playlists = playlistsRaw.sort((a, b) => b.updatedAt - a.updatedAt);

  return {
    events,
    profile: profileRaw ?? createDefaultTasteProfile(),
    playlists,
    settings: { ...DEFAULT_SETTINGS, ...(settingsRaw ?? {}) },
  };
}

export async function appendEvent(event: InteractionEvent): Promise<void> {
  const db = await getDb();
  await db.put('events', event);
}

export async function saveTasteProfile(profile: UserTasteProfile): Promise<void> {
  const db = await getDb();
  await db.put('profile', profile, PROFILE_KEY);
}

export async function savePlaylist(playlist: SavedPlaylist): Promise<void> {
  const db = await getDb();
  await db.put('playlists', playlist);
}

export async function deletePlaylist(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('playlists', id);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('settings', settings, SETTINGS_KEY);
}

export interface ExportedUserBackup {
  app: 'teyvat-resonance';
  schemaVersion: number;
  exportedAt: number;
  events: InteractionEvent[];
  profile: UserTasteProfile;
  playlists: SavedPlaylist[];
  settings: AppSettings;
}

export async function exportAllUserData(): Promise<ExportedUserBackup> {
  const snap = await loadInitialPersistedState();
  return {
    app: 'teyvat-resonance',
    schemaVersion: 1,
    exportedAt: Date.now(),
    events: snap.events,
    profile: snap.profile,
    playlists: snap.playlists,
    settings: snap.settings,
  };
}

function isValidObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export async function importAllUserData(rawJson: string): Promise<PersistedSnapshot> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('File JSON không hợp lệ hoặc bị hỏng.');
  }

  if (!isValidObject(parsed) || parsed.app !== 'teyvat-resonance') {
    throw new Error('File không đúng định dạng sao lưu của Teyvat Resonance.');
  }

  const events = Array.isArray(parsed.events)
    ? (parsed.events as InteractionEvent[]).filter(
        (e) =>
          isValidObject(e) &&
          typeof e.id === 'string' &&
          typeof e.trackId === 'string' &&
          typeof e.type === 'string' &&
          typeof e.timestamp === 'number'
      )
    : [];

  const playlists = Array.isArray(parsed.playlists)
    ? (parsed.playlists as SavedPlaylist[]).filter(
        (p) =>
          isValidObject(p) &&
          typeof p.id === 'string' &&
          typeof p.title === 'string' &&
          Array.isArray(p.trackIds)
      )
    : [];

  const profile = isValidObject(parsed.profile)
    ? ({ ...createDefaultTasteProfile(), ...parsed.profile } as UserTasteProfile)
    : createDefaultTasteProfile();

  const settings = isValidObject(parsed.settings)
    ? ({ ...DEFAULT_SETTINGS, ...parsed.settings } as AppSettings)
    : { ...DEFAULT_SETTINGS };

  const db = await getDb();
  const tx = db.transaction(['events', 'profile', 'playlists', 'settings'], 'readwrite');
  await Promise.all([
    tx.objectStore('events').clear(),
    tx.objectStore('profile').clear(),
    tx.objectStore('playlists').clear(),
    tx.objectStore('settings').clear(),
  ]);

  for (const ev of events) {
    await tx.objectStore('events').put(ev);
  }
  await tx.objectStore('profile').put(profile, PROFILE_KEY);
  for (const pl of playlists) {
    await tx.objectStore('playlists').put(pl);
  }
  await tx.objectStore('settings').put(settings, SETTINGS_KEY);
  await tx.done;

  return {
    events: events.sort((a, b) => b.timestamp - a.timestamp),
    profile,
    playlists: playlists.sort((a, b) => b.updatedAt - a.updatedAt),
    settings,
  };
}

export async function resetAllLearningData(): Promise<PersistedSnapshot> {
  const db = await getDb();
  const freshProfile = createDefaultTasteProfile();
  const tx = db.transaction(['events', 'profile'], 'readwrite');
  await tx.objectStore('events').clear();
  await tx.objectStore('profile').put(freshProfile, PROFILE_KEY);
  await tx.done;

  const snap = await loadInitialPersistedState();
  return snap;
}
