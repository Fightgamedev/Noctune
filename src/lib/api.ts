import type {Track} from '../types/music';

const SERVER_URL_STORAGE_KEY = 'noctune_server_url_v1';
const AUDIUS_HOSTS = ['https://api.audius.co', 'https://discoveryprovider.audius.co'];
const AUDIUS_APP_NAME = 'NoctuneMusicPlayer';
const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const TRACK_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

const ALLOWED_GENRES = new Set([
  'Electronic',
  'Lo-Fi',
  'Hip-Hop/Rap',
  'Ambient',
  'Indie',
  'House',
  'Experimental',
  'R&B/Soul',
  'Jazz',
  'Acoustic',
]);

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  } catch {
    return '';
  }
}

export function getSavedServerUrl(): string {
  try {
    const stored = window.localStorage.getItem(SERVER_URL_STORAGE_KEY) || '';
    if (stored) return normalizeServerUrl(stored);
  } catch {
    // Ignore storage errors
  }
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL)
      : '';
  return normalizeServerUrl(envUrl);
}

export function setSavedServerUrl(raw: string): string {
  const clean = normalizeServerUrl(raw);
  try {
    if (clean) {
      window.localStorage.setItem(SERVER_URL_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return clean;
}

/**
 * Returns true when running inside a packaged native shell (e.g. Capacitor APK)
 * where relative "/api/*" routes resolve to local index.html instead of Express.
 */
export function isStandaloneNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const {protocol, hostname} = window.location;
  const hasCapacitor =
    typeof (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor
      ?.isNativePlatform === 'function' &&
    Boolean(
      (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
    );
  if (hasCapacitor) return true;
  if (protocol === 'capacitor:' || protocol === 'file:') return true;
  // Capacitor Android serves bundled assets at https://localhost (no port)
  if (protocol === 'https:' && hostname === 'localhost' && !window.location.port) return true;
  return false;
}

export function buildApiUrl(apiPath: string): string {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const base = getSavedServerUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function isHtmlResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('text/html');
}

export class BackendUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackendUnavailableError';
  }
}

export async function safeFetchJson<T>(
  input: string,
  init?: RequestInit,
  missingBackendMessage?: string
): Promise<{res: Response; data: T}> {
  const res = await fetch(input, init);
  if (isHtmlResponse(res)) {
    throw new BackendUnavailableError(
      missingBackendMessage ||
        'This standalone app needs a Noctune server URL for this feature. Use Open Catalog for built-in free music, or add your server URL below.'
    );
  }
  const text = await res.text();
  if (text.trimStart().startsWith('<!doctype') || text.trimStart().startsWith('<html')) {
    throw new BackendUnavailableError(
      missingBackendMessage ||
        'This standalone app needs a Noctune server URL for this feature. Use Open Catalog for built-in free music, or add your server URL below.'
    );
  }
  let data: T;
  try {
    data = (text ? JSON.parse(text) : {}) as T;
  } catch {
    throw new Error('Received an unexpected response. Please try again.');
  }
  return {res, data};
}

interface AudiusRawArtwork {
  '150x150'?: string;
  '480x480'?: string;
  '1000x1000'?: string;
}

interface AudiusRawTrack {
  id?: string;
  title?: string;
  duration?: number;
  genre?: string;
  play_count?: number;
  is_downloadable?: boolean;
  downloadable?: boolean;
  artwork?: AudiusRawArtwork | null;
  user?: {
    name?: string;
    handle?: string;
  };
}

function mapDirectAudiusTrack(raw: AudiusRawTrack): Track | null {
  if (!raw.id || !TRACK_ID_PATTERN.test(raw.id) || !raw.title) return null;
  const artworkUrl =
    raw.artwork?.['480x480'] || raw.artwork?.['1000x1000'] || raw.artwork?.['150x150'] || null;
  const safeArt =
    artworkUrl && /^https?:\/\//i.test(artworkUrl) ? artworkUrl : null;
  return {
    id: `audius_${raw.id}`,
    audiusId: raw.id,
    source: 'audius',
    title: raw.title.trim(),
    artist: raw.user?.name?.trim() || raw.user?.handle?.trim() || 'Independent Artist',
    genre: raw.genre?.trim() || 'Electronic',
    duration: typeof raw.duration === 'number' && Number.isFinite(raw.duration) ? raw.duration : 0,
    playCount: typeof raw.play_count === 'number' ? raw.play_count : 0,
    artworkUrl: safeArt,
    streamUrl: `${AUDIUS_HOSTS[0]}/v1/tracks/${encodeURIComponent(raw.id)}/stream?app_name=${AUDIUS_APP_NAME}`,
    isDownloadable: Boolean(raw.is_downloadable ?? raw.downloadable),
    isOfflineCached: false,
    addedAt: Date.now(),
  };
}

export async function fetchAudiusDirect(params: {
  query?: string;
  genre?: string;
  limit?: number;
}): Promise<Track[]> {
  const limit = Math.max(1, Math.min(50, Math.floor(params.limit || 50)));
  const q = params.query?.trim();
  let apiPath: string;
  if (q) {
    const sp = new URLSearchParams({query: q.slice(0, 100), app_name: AUDIUS_APP_NAME});
    apiPath = `/v1/tracks/search?${sp.toString()}`;
  } else {
    const sp = new URLSearchParams({app_name: AUDIUS_APP_NAME, time: 'week'});
    if (params.genre && params.genre !== 'All' && ALLOWED_GENRES.has(params.genre)) {
      sp.set('genre', params.genre);
    }
    apiPath = `/v1/tracks/trending?${sp.toString()}`;
  }

  let lastError: Error | null = null;
  for (const host of AUDIUS_HOSTS) {
    try {
      const res = await fetch(`${host}${apiPath}`, {headers: {Accept: 'application/json'}});
      if (!res.ok) {
        lastError = new Error(`Catalog responded ${res.status}`);
        continue;
      }
      const json = (await res.json()) as {data?: unknown};
      const items = Array.isArray(json.data) ? (json.data as AudiusRawTrack[]) : [];
      return items
        .map(mapDirectAudiusTrack)
        .filter((t): t is Track => t !== null)
        .slice(0, limit);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Could not reach Open Catalog.');
    }
  }
  throw lastError ?? new Error('Unable to reach Open Catalog right now.');
}

export async function fetchAudiusAudioDirect(trackId: string): Promise<Response> {
  let lastError: Error | null = null;
  for (const host of AUDIUS_HOSTS) {
    try {
      const url = `${host}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=${AUDIUS_APP_NAME}`;
      const res = await fetch(url);
      if (res.ok) return res;
      lastError = new Error(`Audio download responded ${res.status}`);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Download failed.');
    }
  }
  throw lastError ?? new Error('Could not download audio file.');
}

export function extractYouTubeIdClient(input: string): string | null {
  const trimmed = input.trim();
  if (YOUTUBE_ID_PATTERN.test(trimmed)) return trimmed;
  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return YOUTUBE_ID_PATTERN.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const vParam = parsed.searchParams.get('v');
    if (vParam && YOUTUBE_ID_PATTERN.test(vParam)) return vParam;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
      return YOUTUBE_ID_PATTERN.test(parts[1]) ? parts[1] : null;
    }
  }
  return null;
}

export async function fetchYouTubeOEmbedDirect(rawUrl: string): Promise<{
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string;
}> {
  const videoId = extractYouTubeIdClient(rawUrl);
  if (!videoId) {
    throw new Error('Please enter a valid YouTube video URL or 11-character video ID.');
  }
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const res = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`
  );
  if (!res.ok) {
    throw new Error('Could not find that YouTube video or embedding is disabled.');
  }
  const data = (await res.json()) as {
    title?: string;
    author_name?: string;
    thumbnail_url?: string;
  };
  return {
    videoId,
    title: typeof data.title === 'string' ? data.title.trim() : 'YouTube Audio',
    artist: typeof data.author_name === 'string' ? data.author_name.trim() : 'YouTube',
    thumbnailUrl:
      typeof data.thumbnail_url === 'string' && /^https?:\/\//i.test(data.thumbnail_url)
        ? data.thumbnail_url
        : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  };
}
