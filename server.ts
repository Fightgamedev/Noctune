import 'dotenv/config';
import crypto from 'crypto';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {Readable} from 'stream';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const AUDIUS_HOSTS = [
  'https://api.audius.co',
  'https://discoveryprovider.audius.co',
];
const APP_NAME = 'NoctuneMusicPlayer';
const TRACK_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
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
const ALLOWED_TIMES = new Set(['week', 'month', 'year', 'allTime']);

function isPrivateHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::' ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

function validateSafeExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (isPrivateHostname(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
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
  mood?: string;
  play_count?: number;
  favorite_count?: number;
  is_downloadable?: boolean;
  downloadable?: boolean;
  is_streamable?: boolean;
  artwork?: AudiusRawArtwork | null;
  user?: {
    name?: string;
    handle?: string;
  };
  release_date?: string;
}

function sanitizeArtworkUrl(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const parsed = validateSafeExternalUrl(url);
  return parsed ? parsed.toString() : null;
}

function mapAudiusTrack(raw: AudiusRawTrack) {
  if (!raw.id || !TRACK_ID_PATTERN.test(raw.id) || !raw.title) {
    return null;
  }
  const artworkUrl =
    sanitizeArtworkUrl(raw.artwork?.['480x480']) ||
    sanitizeArtworkUrl(raw.artwork?.['1000x1000']) ||
    sanitizeArtworkUrl(raw.artwork?.['150x150']);

  return {
    id: `audius_${raw.id}`,
    audiusId: raw.id,
    source: 'audius' as const,
    title: raw.title.trim(),
    artist: raw.user?.name?.trim() || raw.user?.handle?.trim() || 'Independent Artist',
    genre: raw.genre?.trim() || 'Electronic',
    duration: typeof raw.duration === 'number' && Number.isFinite(raw.duration) ? raw.duration : 0,
    playCount: typeof raw.play_count === 'number' ? raw.play_count : 0,
    artworkUrl,
    streamUrl: `/api/audius/stream/${encodeURIComponent(raw.id)}`,
    isDownloadable: Boolean(raw.is_downloadable ?? raw.downloadable),
    isOfflineCached: false,
    addedAt: Date.now(),
  };
}

async function fetchAudiusJson(apiPath: string): Promise<{data?: unknown}> {
  let lastError: Error | null = null;
  for (const host of AUDIUS_HOSTS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const url = `${host}${apiPath}`;
      const res = await fetch(url, {
        headers: {Accept: 'application/json', 'User-Agent': APP_NAME},
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) {
        lastError = new Error(`Audius responded ${res.status}`);
        continue;
      }
      return (await res.json()) as {data?: unknown};
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Audius request failed');
    }
  }
  throw lastError ?? new Error('Unable to reach music catalog');
}

async function fetchAudiusStreamWithRedirects(
  trackId: string,
  rangeHeader?: string
): Promise<globalThis.Response> {
  let lastError: Error | null = null;
  for (const host of AUDIUS_HOSTS) {
    try {
      let currentUrl = `${host}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
      const headers: Record<string, string> = {'User-Agent': APP_NAME};
      if (rangeHeader) {
        headers.Range = rangeHeader;
      }
      // Manually validate redirect hops to block private network destinations
      let hops = 0;
      while (hops < 5) {
        const parsed = validateSafeExternalUrl(currentUrl);
        if (!parsed) {
          throw new Error('Blocked unsafe stream destination');
        }
        const upstream = await fetch(parsed.toString(), {
          headers,
          redirect: 'manual',
        });
        if (
          upstream.status === 301 ||
          upstream.status === 302 ||
          upstream.status === 303 ||
          upstream.status === 307 ||
          upstream.status === 308
        ) {
          const location = upstream.headers.get('location');
          if (!location) {
            throw new Error('Missing redirect location');
          }
          currentUrl = new URL(location, parsed.toString()).toString();
          hops += 1;
          continue;
        }
        return upstream;
      }
      throw new Error('Too many redirects');
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Stream request failed');
    }
  }
  throw lastError ?? new Error('Stream unavailable');
}

function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (YOUTUBE_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }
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
    if (vParam && YOUTUBE_ID_PATTERN.test(vParam)) {
      return vParam;
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
      return YOUTUBE_ID_PATTERN.test(parts[1]) ? parts[1] : null;
    }
  }
  return null;
}

const TRANSFER_CODE_PATTERN = /^\d{6}$/;
const TRANSFER_ITEM_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;
const TRANSFER_TTL_MS = 15 * 60 * 1000;
const TRANSFER_MAX_FILE_BYTES = 80 * 1024 * 1024;
const TRANSFER_MAX_TOTAL_BYTES = 300 * 1024 * 1024;
const ALLOWED_TRANSFER_MIME = /^(audio\/[a-z0-9.+-]+|video\/webm|application\/ogg|application\/octet-stream)$/i;

interface TransferItem {
  id: string;
  title: string;
  artist: string;
  duration: number;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
  uploadedAt: number;
}

interface TransferRoom {
  code: string;
  createdAt: number;
  expiresAt: number;
  items: TransferItem[];
}

const transferRooms = new Map<string, TransferRoom>();

function pruneTransferRooms() {
  const now = Date.now();
  for (const [code, room] of transferRooms.entries()) {
    if (room.expiresAt <= now) {
      transferRooms.delete(code);
    }
  }
}

function getTotalTransferBytes(): number {
  let total = 0;
  for (const room of transferRooms.values()) {
    for (const item of room.items) {
      total += item.sizeBytes;
    }
  }
  return total;
}

function sanitizeHeaderText(raw: string | undefined, fallback: string, maxLen: number): string {
  if (!raw) return fallback;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const cleaned = decoded.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || fallback).slice(0, maxLen);
}

function sanitizeDownloadFilename(raw: string): string {
  const cleaned = raw.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim();
  return (cleaned || 'noctune-audio.ogg').slice(0, 140);
}

function createTransferCode(): string {
  for (let i = 0; i < 20; i++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!transferRooms.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

async function createServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.use('/api', (req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    if (
      origin === 'https://localhost' ||
      origin === 'http://localhost' ||
      origin === 'capacitor://localhost'
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Range, x-track-title, x-track-artist, x-track-duration, x-file-name'
      );
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  const cleanupInterval = setInterval(pruneTransferRooms, 60_000);
  if (typeof cleanupInterval.unref === 'function') cleanupInterval.unref();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  // Temporary in-memory phone <-> desktop transfer relay (auto-expires after 15 min)
  app.post('/api/transfer/room', (_req: Request, res: Response) => {
    pruneTransferRooms();
    const code = createTransferCode();
    const now = Date.now();
    const room: TransferRoom = {
      code,
      createdAt: now,
      expiresAt: now + TRANSFER_TTL_MS,
      items: [],
    };
    transferRooms.set(code, room);
    res.json({code: room.code, expiresAt: room.expiresAt});
  });

  app.get('/api/transfer/room/:code', (req: Request, res: Response) => {
    pruneTransferRooms();
    const code = String(req.params.code || '');
    if (!TRANSFER_CODE_PATTERN.test(code)) {
      res.status(400).json({error: 'Enter a valid 6-digit transfer code.'});
      return;
    }
    const room = transferRooms.get(code);
    if (!room) {
      res.status(404).json({error: 'Transfer room not found or expired.'});
      return;
    }
    res.json({
      code: room.code,
      expiresAt: room.expiresAt,
      items: room.items.map(({buffer: _buf, ...meta}) => meta),
    });
  });

  app.post(
    '/api/transfer/room/:code/upload',
    express.raw({
      type: ['audio/*', 'video/webm', 'application/ogg', 'application/octet-stream'],
      limit: TRANSFER_MAX_FILE_BYTES,
    }),
    (req: Request, res: Response) => {
      pruneTransferRooms();
      const code = String(req.params.code || '');
      if (!TRANSFER_CODE_PATTERN.test(code)) {
        res.status(400).json({error: 'Invalid transfer code.'});
        return;
      }
      const room = transferRooms.get(code);
      if (!room) {
        res.status(404).json({error: 'Transfer room expired. Generate a new code.'});
        return;
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({error: 'No audio file received.'});
        return;
      }
      const rawMime = String(req.headers['content-type'] || 'application/octet-stream')
        .split(';')[0]
        .trim()
        .toLowerCase();
      if (!ALLOWED_TRANSFER_MIME.test(rawMime)) {
        res.status(415).json({error: 'Only audio files can be transferred.'});
        return;
      }
      if (room.items.length >= 20) {
        res.status(429).json({error: 'This transfer room already has 20 tracks.'});
        return;
      }
      if (getTotalTransferBytes() + req.body.length > TRANSFER_MAX_TOTAL_BYTES) {
        res.status(507).json({error: 'Transfer buffer is full right now. Try again shortly.'});
        return;
      }

      const title = sanitizeHeaderText(
        typeof req.headers['x-track-title'] === 'string' ? req.headers['x-track-title'] : undefined,
        'Transferred Audio',
        140
      );
      const artist = sanitizeHeaderText(
        typeof req.headers['x-track-artist'] === 'string' ? req.headers['x-track-artist'] : undefined,
        'Noctune Transfer',
        100
      );
      const filename = sanitizeDownloadFilename(
        sanitizeHeaderText(
          typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined,
          'noctune-track.ogg',
          140
        )
      );
      const rawDur = Number(req.headers['x-track-duration']);
      const duration = Number.isFinite(rawDur) && rawDur > 0 && rawDur < 86400 ? rawDur : 0;

      const item: TransferItem = {
        id: crypto.randomUUID(),
        title,
        artist,
        duration,
        filename,
        mimeType: rawMime === 'application/octet-stream' ? 'audio/mpeg' : rawMime,
        sizeBytes: req.body.length,
        buffer: req.body,
        uploadedAt: Date.now(),
      };
      room.items.push(item);
      room.expiresAt = Date.now() + TRANSFER_TTL_MS;

      res.json({
        item: {
          id: item.id,
          title: item.title,
          artist: item.artist,
          duration: item.duration,
          filename: item.filename,
          mimeType: item.mimeType,
          sizeBytes: item.sizeBytes,
          uploadedAt: item.uploadedAt,
        },
        expiresAt: room.expiresAt,
      });
    }
  );

  app.get('/api/transfer/room/:code/file/:itemId', (req: Request, res: Response) => {
    pruneTransferRooms();
    const code = String(req.params.code || '');
    const itemId = String(req.params.itemId || '');
    if (!TRANSFER_CODE_PATTERN.test(code) || !TRANSFER_ITEM_ID_PATTERN.test(itemId)) {
      res.status(400).json({error: 'Invalid transfer reference.'});
      return;
    }
    const room = transferRooms.get(code);
    const item = room?.items.find((i) => i.id === itemId);
    if (!item) {
      res.status(404).json({error: 'Transferred file not found or expired.'});
      return;
    }
    res.setHeader('Content-Type', item.mimeType);
    res.setHeader('Content-Length', String(item.sizeBytes));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${item.filename.replace(/"/g, '')}"`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(item.buffer);
  });

  app.delete('/api/transfer/room/:code/file/:itemId', (req: Request, res: Response) => {
    pruneTransferRooms();
    const code = String(req.params.code || '');
    const itemId = String(req.params.itemId || '');
    if (!TRANSFER_CODE_PATTERN.test(code) || !TRANSFER_ITEM_ID_PATTERN.test(itemId)) {
      res.status(400).json({error: 'Invalid transfer reference.'});
      return;
    }
    const room = transferRooms.get(code);
    if (room) {
      room.items = room.items.filter((i) => i.id !== itemId);
    }
    res.json({ok: true});
  });

  app.get('/api/audius/trending', async (req: Request, res: Response) => {
    try {
      const rawGenre = typeof req.query.genre === 'string' ? req.query.genre.trim() : '';
      const rawTime = typeof req.query.time === 'string' ? req.query.time.trim() : 'week';
      const rawLimit = Number(req.query.limit) || 24;
      const limit = Math.max(1, Math.min(50, Math.floor(rawLimit)));

      const params = new URLSearchParams({
        app_name: APP_NAME,
        time: ALLOWED_TIMES.has(rawTime) ? rawTime : 'week',
      });
      if (rawGenre && rawGenre !== 'All' && ALLOWED_GENRES.has(rawGenre)) {
        params.set('genre', rawGenre);
      }

      const json = await fetchAudiusJson(`/v1/tracks/trending?${params.toString()}`);
      const items = Array.isArray(json.data) ? (json.data as AudiusRawTrack[]) : [];
      const tracks = items
        .map(mapAudiusTrack)
        .filter((t): t is NonNullable<typeof t> => t !== null)
        .slice(0, limit);

      res.json({tracks});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not load trending catalog';
      res.status(502).json({error: message});
    }
  });

  app.get('/api/audius/search', async (req: Request, res: Response) => {
    try {
      const query = typeof req.query.query === 'string' ? req.query.query.trim().slice(0, 100) : '';
      if (!query) {
        res.json({tracks: []});
        return;
      }
      const rawLimit = Number(req.query.limit) || 24;
      const limit = Math.max(1, Math.min(50, Math.floor(rawLimit)));

      const params = new URLSearchParams({
        query,
        app_name: APP_NAME,
      });

      const json = await fetchAudiusJson(`/v1/tracks/search?${params.toString()}`);
      const items = Array.isArray(json.data) ? (json.data as AudiusRawTrack[]) : [];
      const tracks = items
        .map(mapAudiusTrack)
        .filter((t): t is NonNullable<typeof t> => t !== null)
        .slice(0, limit);

      res.json({tracks});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Search failed';
      res.status(502).json({error: message});
    }
  });

  app.get('/api/audius/stream/:trackId', async (req: Request, res: Response) => {
    const trackId = String(req.params.trackId || '');
    if (!TRACK_ID_PATTERN.test(trackId)) {
      res.status(400).json({error: 'Invalid track ID'});
      return;
    }
    try {
      const range = typeof req.headers.range === 'string' ? req.headers.range : undefined;
      const upstream = await fetchAudiusStreamWithRedirects(trackId, range);

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status === 404 ? 404 : 502).json({
          error: 'Audio stream is currently unavailable.',
        });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.setHeader('Cache-Control', 'public, max-age=3600');

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(
          upstream.body as unknown as import('stream/web').ReadableStream<Uint8Array>
        );
        nodeStream.on('error', () => {
          if (!res.headersSent) {
            res.status(502).end();
          } else {
            res.end();
          }
        });
        req.on('close', () => {
          nodeStream.destroy();
        });
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch {
      if (!res.headersSent) {
        res.status(502).json({error: 'Unable to stream audio right now.'});
      }
    }
  });

  app.get('/api/audius/download/:trackId', async (req: Request, res: Response) => {
    const trackId = String(req.params.trackId || '');
    if (!TRACK_ID_PATTERN.test(trackId)) {
      res.status(400).json({error: 'Invalid track ID'});
      return;
    }
    try {
      // Check artist download permission first
      const metaJson = await fetchAudiusJson(
        `/v1/tracks/${encodeURIComponent(trackId)}?app_name=${APP_NAME}`
      );
      const meta = (metaJson.data ?? {}) as AudiusRawTrack;
      const canDownload = Boolean(meta.is_downloadable ?? meta.downloadable);
      if (!canDownload) {
        res.status(403).json({
          error: 'The artist has disabled direct offline downloads for this track.',
        });
        return;
      }

      const upstream = await fetchAudiusStreamWithRedirects(trackId);
      if (!upstream.ok) {
        res.status(502).json({error: 'Could not download audio file.'});
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      const contentLength = upstream.headers.get('content-length');
      res.setHeader('Content-Type', contentType);
      if (contentLength) res.setHeader('Content-Length', contentLength);
      res.setHeader('Cache-Control', 'no-store');

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(
          upstream.body as unknown as import('stream/web').ReadableStream<Uint8Array>
        );
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        req.on('close', () => nodeStream.destroy());
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch {
      if (!res.headersSent) {
        res.status(502).json({error: 'Download failed. Please try again.'});
      }
    }
  });

  app.get('/api/youtube/oembed', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId) {
      res.status(400).json({error: 'Please enter a valid YouTube video URL or 11-character video ID.'});
      return;
    }

    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
        {signal: controller.signal}
      );
      clearTimeout(timeout);

      if (!oembedRes.ok) {
        res.status(404).json({error: 'Could not find that YouTube video or embedding is disabled.'});
        return;
      }

      const data = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };

      res.json({
        videoId,
        title: typeof data.title === 'string' ? data.title.trim() : 'YouTube Audio',
        artist: typeof data.author_name === 'string' ? data.author_name.trim() : 'YouTube',
        thumbnailUrl:
          sanitizeArtworkUrl(data.thumbnail_url) ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        canonicalUrl,
      });
    } catch {
      res.status(502).json({error: 'Could not fetch video details from YouTube right now.'});
    }
  });

  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const query = typeof req.query.query === 'string' ? req.query.query.trim().slice(0, 120) : '';
    if (!query) {
      res.json({tracks: []});
      return;
    }
    const rawLimit = Number(req.query.limit) || 20;
    const limit = Math.max(1, Math.min(30, Math.floor(rawLimit)));

    const parseDurationSeconds = (text?: string): number => {
      if (!text || typeof text !== 'string') return 0;
      const parts = text.trim().split(':').map((p) => Number(p));
      if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      return 0;
    };

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
        query
      )}&hl=en`;
      const ytRes = await fetch(searchUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!ytRes.ok) {
        res.status(502).json({error: 'YouTube search is temporarily unavailable.'});
        return;
      }

      const html = await ytRes.text();
      const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
      if (!match) {
        res.status(502).json({error: 'Could not read YouTube search results.'});
        return;
      }

      const data = JSON.parse(match[1]) as {
        contents?: {
          twoColumnSearchResultsRenderer?: {
            primaryContents?: {
              sectionListRenderer?: {
                contents?: Array<{
                  itemSectionRenderer?: {
                    contents?: Array<{
                      videoRenderer?: {
                        videoId?: string;
                        title?: {runs?: Array<{text?: string}>; simpleText?: string};
                        ownerText?: {runs?: Array<{text?: string}>};
                        longBylineText?: {runs?: Array<{text?: string}>};
                        lengthText?: {simpleText?: string};
                        thumbnail?: {thumbnails?: Array<{url?: string}>};
                      };
                    }>;
                  };
                }>;
              };
            };
          };
        };
      };

      const sections =
        data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
          ?.contents || [];
      const seen = new Set<string>();
      const tracks: Array<{
        id: string;
        source: 'youtube';
        youtubeId: string;
        title: string;
        artist: string;
        genre: string;
        duration: number;
        artworkUrl: string;
        isDownloadable: false;
        isOfflineCached: false;
        addedAt: number;
      }> = [];

      for (const section of sections) {
        const items = section.itemSectionRenderer?.contents || [];
        for (const item of items) {
          const v = item.videoRenderer;
          if (!v || !v.videoId || !YOUTUBE_ID_PATTERN.test(v.videoId)) continue;
          if (seen.has(v.videoId)) continue;
          // Skip live streams without duration text unless we want them
          const duration = parseDurationSeconds(v.lengthText?.simpleText);
          if (duration <= 0) continue;

          seen.add(v.videoId);
          const title =
            v.title?.runs?.map((r) => r.text || '').join('').trim() ||
            v.title?.simpleText?.trim() ||
            'YouTube Track';
          const artist =
            v.ownerText?.runs?.map((r) => r.text || '').join('').trim() ||
            v.longBylineText?.runs?.map((r) => r.text || '').join('').trim() ||
            'YouTube';
          const bestThumb = v.thumbnail?.thumbnails?.slice(-1)?.[0]?.url;
          const artworkUrl =
            sanitizeArtworkUrl(bestThumb) ||
            `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;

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
            addedAt: Date.now(),
          });

          if (tracks.length >= limit) break;
        }
        if (tracks.length >= limit) break;
      }

      res.json({tracks});
    } catch {
      res.status(502).json({error: 'Unable to search YouTube right now. Please try again.'});
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Noctune server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
