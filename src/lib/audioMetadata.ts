import type {Track} from '../types/music';
import {getFallbackArtwork} from './constants';

const ACCEPTED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.aac', '.webm', '.opus'];

export function isAudioFile(file: File): boolean {
  if (file.type && file.type.startsWith('audio/')) {
    return true;
  }
  const lower = file.name.toLowerCase();
  return ACCEPTED_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function parseFilename(filename: string): {title: string; artist: string} {
  const withoutExt = filename.replace(/\.[^/.]+$/, '').replace(/[_]+/g, ' ').trim();
  const dashSplit = withoutExt.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    return {
      artist: dashSplit[0].trim(),
      title: dashSplit.slice(1).join(' - ').trim(),
    };
  }
  return {
    title: withoutExt || 'Untitled Track',
    artist: 'Local Library',
  };
}

function probeAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    const url = URL.createObjectURL(file);
    let settled = false;

    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      audio.src = '';
      resolve(Number.isFinite(dur) && dur > 0 ? dur : 0);
    };

    const timer = window.setTimeout(() => finish(0), 5000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      finish(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      finish(0);
    };
    audio.src = url;
  });
}

export async function buildLocalTrackFromFile(file: File): Promise<Track> {
  const {title, artist} = parseFilename(file.name);
  const duration = await probeAudioDuration(file);
  const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    source: 'local',
    title,
    artist,
    album: 'Offline Imports',
    genre: 'Local Audio',
    duration,
    artworkUrl: getFallbackArtwork(title + artist),
    isDownloadable: true,
    isOfflineCached: true,
    fileSizeBytes: file.size,
    mimeType: file.type || 'audio/mpeg',
    addedAt: Date.now(),
  };
}
