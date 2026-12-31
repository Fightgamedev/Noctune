import type {Track} from '../types/music';

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export function buildDesktopCaptureUrl(track: Track): string {
  const url = new URL(window.location.origin + '/');
  if (track.youtubeId && YOUTUBE_ID_REGEX.test(track.youtubeId)) {
    url.searchParams.set('capture', track.youtubeId);
  }
  if (track.title) url.searchParams.set('title', track.title.slice(0, 140));
  if (track.artist) url.searchParams.set('artist', track.artist.slice(0, 80));
  return url.toString();
}

export function parseDesktopCaptureParams(): Track | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const videoId = params.get('capture')?.trim() || '';
    if (!YOUTUBE_ID_REGEX.test(videoId)) return null;

    const rawTitle = params.get('title')?.trim() || 'YouTube Audio';
    const rawArtist = params.get('artist')?.trim() || 'YouTube';
    const safeTitle = rawTitle.slice(0, 140);
    const safeArtist = rawArtist.slice(0, 80);

    return {
      id: `yt_${videoId}`,
      source: 'youtube',
      youtubeId: videoId,
      title: safeTitle,
      artist: safeArtist,
      genre: 'YouTube Music',
      duration: 0,
      artworkUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      isDownloadable: false,
      isOfflineCached: false,
      addedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearDesktopCaptureParams(): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('capture');
    url.searchParams.delete('title');
    url.searchParams.delete('artist');
    const next = url.pathname + (url.search ? url.search : '') + url.hash;
    window.history.replaceState({}, '', next);
  } catch {
    // Ignore history restrictions
  }
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
