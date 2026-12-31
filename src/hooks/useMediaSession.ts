import {useEffect} from 'react';
import {getFallbackArtwork} from '../lib/constants';
import type {Track} from '../types/music';

interface UseMediaSessionParams {
  track: Track | null;
  artworkSrc: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate?: number;
  onPlay: () => void;
  onPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekTo: (time: number) => void;
  onSeekBy: (delta: number) => void;
}

export function useMediaSession({
  track,
  artworkSrc,
  isPlaying,
  currentTime,
  duration,
  playbackRate = 1,
  onPlay,
  onPause,
  onPrev,
  onNext,
  onSeekTo,
  onSeekBy,
}: UseMediaSessionParams) {
  // Update metadata when active track changes
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    if (!track) {
      return;
    }

    const fallback = `${window.location.origin}${getFallbackArtwork(track.title)}`;
    const resolvedArt = artworkSrc
      ? artworkSrc.startsWith('/')
        ? `${window.location.origin}${artworkSrc}`
        : artworkSrc
      : fallback;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album:
          track.album ||
          (track.source === 'local'
            ? 'Nocturne Offline'
            : track.source === 'youtube'
              ? 'YouTube Audio'
              : 'Nocturne Studio'),
        artwork: [
          {src: resolvedArt, sizes: '192x192'},
          {src: resolvedArt, sizes: '512x512'},
        ],
      });
    } catch {
      // Ignore MediaMetadata errors on older browsers
    }
  }, [track, artworkSrc]);

  // Update playback state
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }, [isPlaying]);

  // Sync lock-screen position scrubber
  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    if (!track || !Number.isFinite(duration) || duration <= 0) {
      return;
    }
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: Math.max(0.25, Math.min(4, playbackRate || 1)),
        position: Math.max(0, Math.min(currentTime, duration)),
      });
    } catch {
      // Ignore out-of-bounds position sync
    }
  }, [track, currentTime, duration, playbackRate]);

  // Wire hardware, lock-screen, Bluetooth & headset action handlers
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    const actions: Array<[MediaSessionAction, MediaSessionActionHandler | null]> = [
      ['play', () => onPlay()],
      ['pause', () => onPause()],
      ['previoustrack', () => onPrev()],
      ['nexttrack', () => onNext()],
      ['seekbackward', (details) => onSeekBy(-(details.seekOffset || 10))],
      ['seekforward', (details) => onSeekBy(details.seekOffset || 10)],
      [
        'seekto',
        (details) => {
          if (typeof details.seekTime === 'number') {
            onSeekTo(details.seekTime);
          }
        },
      ],
      ['stop', () => onPause()],
    ];

    for (const [action, handler] of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Unsupported action in this browser
      }
    }

    return () => {
      for (const [action] of actions) {
        try {
          navigator.mediaSession.setActionHandler(action, null);
        } catch {
          // Ignore cleanup failure
        }
      }
    };
  }, [onPlay, onPause, onPrev, onNext, onSeekTo, onSeekBy]);
}
