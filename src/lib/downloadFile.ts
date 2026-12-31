import type {Track} from '../types/music';
import {getAudioBlob} from './db';

export function inferAudioExtension(mimeType: string | undefined): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('x-m4a')) return 'm4a';
  if (lower.includes('aac')) return 'aac';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('flac')) return 'flac';
  return 'webm';
}

export function formatCodecLabel(mimeType: string | undefined): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('mp4') && lower.includes('mp4a')) return 'AAC (M4A)';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'M4A Audio';
  if (lower.includes('ogg') && lower.includes('opus')) return 'Opus (Ogg)';
  if (lower.includes('webm') && lower.includes('opus')) return 'Opus (WebM)';
  if (lower.includes('aac')) return 'AAC Audio';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'MP3 Audio';
  if (lower.includes('flac')) return 'FLAC Lossless';
  if (lower.includes('wav')) return 'WAV PCM';
  if (lower.includes('webm')) return 'WebM Audio';
  return 'Stereo Audio';
}

export function buildSafeAudioFilename(
  title: string,
  artist: string | undefined,
  mimeType: string | undefined
): string {
  const cleanPart = (val: string) =>
    val
      .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const safeTitle = cleanPart(title) || 'Nocturne Recording';
  const safeArtist = artist ? cleanPart(artist) : '';
  const skipArtist =
    !safeArtist ||
    safeArtist.toLowerCase() === 'tab capture' ||
    safeArtist.toLowerCase() === 'microphone' ||
    safeArtist.toLowerCase() === 'unknown artist' ||
    safeTitle.toLowerCase().includes(safeArtist.toLowerCase());

  const base = skipArtist ? safeTitle : `${safeArtist} - ${safeTitle}`;
  const trimmed = base.slice(0, 120).replace(/[. ]+$/, '') || 'Nocturne Recording';
  const ext = inferAudioExtension(mimeType);
  return `${trimmed}.${ext}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 15_000);
}

export async function downloadTrackFile(track: Track): Promise<string> {
  const blob = await getAudioBlob(track.id);
  if (!blob || blob.size === 0) {
    throw new Error('Audio file is not stored offline on this device yet.');
  }
  const mime = blob.type || track.mimeType || 'audio/webm';
  const filename = buildSafeAudioFilename(track.title, track.artist, mime);
  triggerBlobDownload(blob, filename);
  return filename;
}
