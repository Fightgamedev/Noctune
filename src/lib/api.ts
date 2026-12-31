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

interface CapacitorHttpRequestOptions {
  url: string;
  method: 'GET' | 'POST';
  headers?: Record<string, string>;
  data?: unknown;
  responseType?: 'text' | 'json';
  connectTimeout?: number;
  readTimeout?: number;
}

interface CapacitorHttpResponse {
  status: number;
  data: unknown;
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  Plugins?: {
    CapacitorHttp?: {
      request?: (options: CapacitorHttpRequestOptions) => Promise<CapacitorHttpResponse>;
    };
  };
  nativePromise?: (
    pluginName: string,
    methodName: string,
    options: Record<string, unknown>
  ) => Promise<unknown>;
}

function getCapacitorBridge(): CapacitorBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as {Capacitor?: CapacitorBridge}).Capacitor;
  return bridge ?? null;
}

function getNativeHttpRequester():
  | ((options: CapacitorHttpRequestOptions) => Promise<CapacitorHttpResponse>)
  | null {
  const cap = getCapacitorBridge();
  if (!cap) return null;
  const pluginRequest = cap.Plugins?.CapacitorHttp?.request;
  if (typeof pluginRequest === 'function') {
    return (options) => pluginRequest.call(cap.Plugins!.CapacitorHttp, options);
  }
  if (
    typeof cap.isNativePlatform === 'function' &&
    cap.isNativePlatform() &&
    typeof cap.nativePromise === 'function'
  ) {
    return (options) =>
      cap.nativePromise!(
        'CapacitorHttp',
        'request',
        options as unknown as Record<string, unknown>
      ) as Promise<CapacitorHttpResponse>;
  }
  return null;
}

/**
 * Returns true when Capacitor's built-in native HTTP bridge is available
 * (bundled in @capacitor/core on Android/iOS, zero extra packages or global fetch patching).
 */
export function hasNativeYouTubeSearch(): boolean {
  return Boolean(getNativeHttpRequester());
}

interface YouTubeTextRun {
  text?: string;
}

interface YouTubeVideoRenderer {
  videoId?: string;
  title?: {runs?: YouTubeTextRun[]; simpleText?: string};
  ownerText?: {runs?: YouTubeTextRun[]};
  longBylineText?: {runs?: YouTubeTextRun[]};
  shortBylineText?: {runs?: YouTubeTextRun[]};
  lengthText?: {simpleText?: string; runs?: YouTubeTextRun[]};
  thumbnail?: {thumbnails?: Array<{url?: string}>};
}

function parseYouTubeDurationSeconds(text?: string): number {
  if (!text || typeof text !== 'string') return 0;
  const parts = text
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function readYouTubeText(field?: {runs?: YouTubeTextRun[]; simpleText?: string}): string {
  if (!field) return '';
  if (typeof field.simpleText === 'string' && field.simpleText.trim()) {
    return field.simpleText.trim();
  }
  if (Array.isArray(field.runs)) {
    return field.runs
      .map((r) => (typeof r.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function collectYouTubeRenderers(node: unknown, out: YouTubeVideoRenderer[], depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 12) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectYouTubeRenderers(item, out, depth + 1);
    }
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
    out.push(obj.videoRenderer as YouTubeVideoRenderer);
  }
  if (obj.compactVideoRenderer && typeof obj.compactVideoRenderer === 'object') {
    out.push(obj.compactVideoRenderer as YouTubeVideoRenderer);
  }
  if (obj.contents && Array.isArray(obj.contents)) {
    collectYouTubeRenderers(obj.contents, out, depth + 1);
  }
  if (obj.itemSectionRenderer && typeof obj.itemSectionRenderer === 'object') {
    collectYouTubeRenderers(obj.itemSectionRenderer, out, depth + 1);
  }
  if (obj.sectionListRenderer && typeof obj.sectionListRenderer === 'object') {
    collectYouTubeRenderers(obj.sectionListRenderer, out, depth + 1);
  }
  if (obj.primaryContents && typeof obj.primaryContents === 'object') {
    collectYouTubeRenderers(obj.primaryContents, out, depth + 1);
  }
  if (obj.twoColumnSearchResultsRenderer && typeof obj.twoColumnSearchResultsRenderer === 'object') {
    collectYouTubeRenderers(obj.twoColumnSearchResultsRenderer, out, depth + 1);
  }
  if (
    obj.singleColumnSearchResultsRenderer &&
    typeof obj.singleColumnSearchResultsRenderer === 'object'
  ) {
    collectYouTubeRenderers(obj.singleColumnSearchResultsRenderer, out, depth + 1);
  }
  if (obj.tabs && Array.isArray(obj.tabs)) {
    collectYouTubeRenderers(obj.tabs, out, depth + 1);
  }
  if (obj.tabRenderer && typeof obj.tabRenderer === 'object') {
    const tab = obj.tabRenderer as Record<string, unknown>;
    if (tab.content) collectYouTubeRenderers(tab.content, out, depth + 1);
  }
}

export function extractYouTubeTracksFromData(data: unknown, limit = 20): Track[] {
  const maxItems = Math.max(1, Math.min(30, Math.floor(limit)));
  const root =
    data && typeof data === 'object' ? (data as {contents?: unknown}).contents : undefined;
  const renderers: YouTubeVideoRenderer[] = [];
  collectYouTubeRenderers(root ?? data, renderers);

  const seen = new Set<string>();
  const tracks: Track[] = [];
  const now = Date.now();

  for (const v of renderers) {
    if (!v.videoId || !YOUTUBE_ID_PATTERN.test(v.videoId)) continue;
    if (seen.has(v.videoId)) continue;
    const duration = parseYouTubeDurationSeconds(readYouTubeText(v.lengthText));
    if (duration <= 0) continue;

    seen.add(v.videoId);
    const title = readYouTubeText(v.title) || 'YouTube Track';
    const artist =
      readYouTubeText(v.ownerText) ||
      readYouTubeText(v.longBylineText) ||
      readYouTubeText(v.shortBylineText) ||
      'YouTube';
    const thumbs = Array.isArray(v.thumbnail?.thumbnails) ? v.thumbnail!.thumbnails! : [];
    const lastThumb = thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : undefined;
    const artworkUrl =
      typeof lastThumb === 'string' && /^https?:\/\//i.test(lastThumb)
        ? lastThumb
        : `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;

    tracks.push({
      id: `yt_${v.videoId}`,
      source: 'youtube',
      youtubeId: v.videoId,
      title,
      artist,
      genre: 'YouTube Music',
      duration,
      artworkUrl,
      isDownloadable: false,
      isOfflineCached: false,
      addedAt: now,
    });

    if (tracks.length >= maxItems) break;
  }

  return tracks;
}

/**
 * Performs YouTube keyword search directly from the Android/iOS APK using
 * Capacitor's built-in native HTTP bridge (no backend server URL required).
 * Primary: InnerTube JSON API. Fallback: ytInitialData HTML page parsing.
 */
export async function searchYouTubeDirectNative(query: string, limit = 20): Promise<Track[]> {
  const trimmed = query.trim().slice(0, 120);
  if (!trimmed) return [];
  const request = getNativeHttpRequester();
  if (!request) {
    throw new BackendUnavailableError(
      'YouTube keyword search needs a Noctune server URL in this browser. Tap below to browse free Open Catalog music, paste a direct YouTube link, or add your server URL.'
    );
  }

  // Primary: fast, compact InnerTube JSON search
  try {
    const res = await request({
      url: 'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      data: {
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20241201.00.00',
            hl: 'en',
            gl: 'US',
          },
        },
        query: trimmed,
      },
      responseType: 'json',
      connectTimeout: 12000,
      readTimeout: 12000,
    });

    if (res.status >= 200 && res.status < 300) {
      const payload = typeof res.data === 'string' ? (JSON.parse(res.data) as unknown) : res.data;
      const tracks = extractYouTubeTracksFromData(payload, limit);
      if (tracks.length > 0) return tracks;
    }
  } catch {
    // Fall through to HTML results fallback
  }

  // Fallback: standard YouTube search HTML page with embedded ytInitialData
  try {
    const htmlRes = await request({
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(trimmed)}&hl=en`,
      method: 'GET',
      headers: {
        'Accept-Language': 'en-US,en;q=0.9',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
      responseType: 'text',
      connectTimeout: 12000,
      readTimeout: 12000,
    });

    if (htmlRes.status >= 200 && htmlRes.status < 300 && typeof htmlRes.data === 'string') {
      const match =
        htmlRes.data.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/) ||
        htmlRes.data.match(/window\["ytInitialData"\]\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
      if (match) {
        const parsed = JSON.parse(match[1]) as unknown;
        return extractYouTubeTracksFromData(parsed, limit);
      }
    }
  } catch {
    // Handled below
  }

  throw new Error('Could not reach YouTube right now. Check your internet connection and try again.');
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
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
  let data: {
    title?: string;
    author_name?: string;
    thumbnail_url?: string;
  };
  try {
    const res = await fetch(oembedUrl);
    if (!res.ok) {
      throw new Error('Could not find that YouTube video or embedding is disabled.');
    }
    data = (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
  } catch (err) {
    const nativeReq = getNativeHttpRequester();
    if (!nativeReq) throw err;
    const nativeRes = await nativeReq({
      url: oembedUrl,
      method: 'GET',
      headers: {Accept: 'application/json'},
      responseType: 'json',
      connectTimeout: 10000,
      readTimeout: 10000,
    });
    if (nativeRes.status < 200 || nativeRes.status >= 300) {
      throw new Error('Could not find that YouTube video or embedding is disabled.');
    }
    data = (
      typeof nativeRes.data === 'string' ? JSON.parse(nativeRes.data) : nativeRes.data
    ) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
  }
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
