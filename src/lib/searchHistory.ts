import type {Track} from '../types/music';

export interface SearchHistoryItem {
  query: string;
  source: 'youtube' | 'catalog';
  timestamp: number;
}

interface LastYouTubeSearchSnapshot {
  query: string;
  results: Track[];
  savedAt: number;
}

const SEARCH_HISTORY_KEY = 'noctune_search_history_v1';
const RECENT_TRACKS_KEY = 'noctune_recent_tracks_v1';
const LAST_YT_SEARCH_KEY = 'noctune_last_yt_search_v1';
const MAX_HISTORY_ITEMS = 12;
const MAX_RECENT_TRACKS = 10;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function loadSearchHistory(): SearchHistoryItem[] {
  const raw = safeReadJson<unknown>(SEARCH_HISTORY_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is SearchHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SearchHistoryItem).query === 'string' &&
        ((item as SearchHistoryItem).source === 'youtube' ||
          (item as SearchHistoryItem).source === 'catalog')
    )
    .slice(0, MAX_HISTORY_ITEMS);
}

export function saveSearchQuery(
  existing: SearchHistoryItem[],
  query: string,
  source: 'youtube' | 'catalog'
): SearchHistoryItem[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return existing;
  const normalized = trimmed.toLowerCase();
  const next: SearchHistoryItem[] = [
    {query: trimmed, source, timestamp: Date.now()},
    ...existing.filter(
      (item) => !(item.query.trim().toLowerCase() === normalized && item.source === source)
    ),
  ].slice(0, MAX_HISTORY_ITEMS);
  safeWriteJson(SEARCH_HISTORY_KEY, next);
  return next;
}

export function removeSearchQuery(
  existing: SearchHistoryItem[],
  query: string,
  source: 'youtube' | 'catalog'
): SearchHistoryItem[] {
  const normalized = query.trim().toLowerCase();
  const next = existing.filter(
    (item) => !(item.query.trim().toLowerCase() === normalized && item.source === source)
  );
  safeWriteJson(SEARCH_HISTORY_KEY, next);
  return next;
}

export function clearSearchHistory(): SearchHistoryItem[] {
  safeWriteJson(SEARCH_HISTORY_KEY, []);
  return [];
}

export function loadRecentTracks(): Track[] {
  const raw = safeReadJson<unknown>(RECENT_TRACKS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (t): t is Track =>
        Boolean(t) &&
        typeof t === 'object' &&
        typeof (t as Track).id === 'string' &&
        typeof (t as Track).title === 'string'
    )
    .slice(0, MAX_RECENT_TRACKS);
}

export function saveRecentTrack(existing: Track[], track: Track): Track[] {
  if (track.source === 'local') return existing;
  const cleanTrack: Track = {
    ...track,
    // Keep lightweight metadata only for quick replay from history
    isOfflineCached: false,
  };
  const next = [cleanTrack, ...existing.filter((item) => item.id !== track.id)].slice(
    0,
    MAX_RECENT_TRACKS
  );
  safeWriteJson(RECENT_TRACKS_KEY, next);
  return next;
}

export function removeRecentTrack(existing: Track[], trackId: string): Track[] {
  const next = existing.filter((item) => item.id !== trackId);
  safeWriteJson(RECENT_TRACKS_KEY, next);
  return next;
}

export function clearRecentTracks(): Track[] {
  safeWriteJson(RECENT_TRACKS_KEY, []);
  return [];
}

export function loadLastYouTubeSearch(): LastYouTubeSearchSnapshot | null {
  const raw = safeReadJson<unknown>(LAST_YT_SEARCH_KEY, null);
  if (!raw || typeof raw !== 'object') return null;
  const snap = raw as Partial<LastYouTubeSearchSnapshot>;
  if (typeof snap.query !== 'string' || !Array.isArray(snap.results)) return null;
  return {
    query: snap.query,
    results: snap.results.slice(0, 20),
    savedAt: typeof snap.savedAt === 'number' ? snap.savedAt : Date.now(),
  };
}

export function saveLastYouTubeSearch(query: string, results: Track[]): void {
  const snapshot: LastYouTubeSearchSnapshot = {
    query: query.trim(),
    results: results.slice(0, 20),
    savedAt: Date.now(),
  };
  safeWriteJson(LAST_YT_SEARCH_KEY, snapshot);
}
