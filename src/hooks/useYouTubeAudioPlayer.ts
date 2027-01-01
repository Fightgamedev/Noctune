import {useCallback, useEffect, useRef} from 'react';
import {logNativeDebugEvent} from '../lib/nativeAudio';

interface YTPlayerInstance {
  loadVideoById: (options: {videoId: string; startSeconds?: number}) => void;
  cueVideoById: (options: {videoId: string; startSeconds?: number}) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  setPlaybackQuality?: (suggestedQuality: string) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    el: HTMLElement | string,
    config: {
      height?: string | number;
      width?: string | number;
      host?: string;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: {target: YTPlayerInstance}) => void;
        onStateChange?: (event: {data: number; target: YTPlayerInstance}) => void;
        onError?: (event: {data: number}) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const RESUME_RETRY_DELAYS_MS = [150, 400, 900, 1800, 3000];

function applyIframeAttributes(container: HTMLDivElement | null): void {
  try {
    const iframe = container?.querySelector('iframe');
    if (!iframe) return;
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.setAttribute(
      'allow',
      'autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write; accelerometer; gyroscope'
    );
  } catch {
    // Ignore attribute assignment failures
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve(window.YT);
      } else {
        ytApiPromise = null;
        reject(new Error('YouTube Player API failed to initialize.'));
      }
    };

    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Could not load YouTube playback engine.'));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

interface UseYouTubeAudioPlayerOptions {
  volume: number;
  muted: boolean;
  onStateChange: (playing: boolean) => void;
  onProgress: (currentTime: number, duration: number) => void;
  onEnded: () => void;
  onError: (message: string) => void;
}

export function useYouTubeAudioPlayer({
  volume,
  muted,
  onStateChange,
  onProgress,
  onEnded,
  onError,
}: UseYouTubeAudioPlayerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const creatingRef = useRef(false);
  const pendingVideoRef = useRef<string | null>(null);
  const activeRef = useRef(false);
  const userPausedRef = useRef(false);
  const resumeRetryTimerRef = useRef<number | null>(null);
  const resumeAttemptsRef = useRef(0);
  const callbacksRef = useRef({onStateChange, onProgress, onEnded, onError});
  callbacksRef.current = {onStateChange, onProgress, onEnded, onError};

  const clearResumeRetry = useCallback(() => {
    if (resumeRetryTimerRef.current !== null) {
      window.clearTimeout(resumeRetryTimerRef.current);
      resumeRetryTimerRef.current = null;
    }
  }, []);

  const volumeRef = useRef({volume, muted});
  volumeRef.current = {volume, muted};

  // Sync volume & mute updates to active player
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    try {
      p.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
      if (muted) p.mute();
      else p.unMute();
    } catch {
      // Ignore if player not yet initialized
    }
  }, [volume, muted]);

  // Poll playback progress smoothly for dock & NowPlaying scrubber
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!activeRef.current || !playerRef.current || !readyRef.current) return;
      try {
        const state = playerRef.current.getPlayerState();
        if (state === 1 || state === 2 || state === 3) {
          const cur = playerRef.current.getCurrentTime();
          const dur = playerRef.current.getDuration();
          if (Number.isFinite(cur) && Number.isFinite(dur)) {
            callbacksRef.current.onProgress(cur, dur > 0 ? dur : 0);
          }
        }
      } catch {
        // Ignore transient iframe read failures
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      activeRef.current = false;
      clearResumeRetry();
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
      readyRef.current = false;
    };
  }, [clearResumeRetry]);

  const ensurePlayer = useCallback(async (initialVideoId: string) => {
    if (playerRef.current && readyRef.current) {
      return playerRef.current;
    }
    if (creatingRef.current) {
      pendingVideoRef.current = initialVideoId;
      return null;
    }
    if (!containerRef.current) {
      pendingVideoRef.current = initialVideoId;
      return null;
    }

    creatingRef.current = true;
    try {
      const YT = await loadYouTubeIframeAPI();
      if (!containerRef.current) return null;

      // Clear container before creating new iframe player
      containerRef.current.innerHTML = '';
      const mountEl = document.createElement('div');
      containerRef.current.appendChild(mountEl);

      playerRef.current = new YT.Player(mountEl, {
        width: '480',
        height: '270',
        host: 'https://www.youtube-nocookie.com',
        videoId: initialVideoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            readyRef.current = true;
            creatingRef.current = false;
            applyIframeAttributes(containerRef.current);
            const {volume: v, muted: m} = volumeRef.current;
            try {
              event.target.setVolume(Math.round(Math.max(0, Math.min(1, v)) * 100));
              if (m) event.target.mute();
              else event.target.unMute();
              event.target.setPlaybackQuality?.('hd720');
            } catch {
              // Ignore
            }
            const nextId = pendingVideoRef.current;
            pendingVideoRef.current = null;
            if (activeRef.current) {
              if (nextId && nextId !== initialVideoId) {
                event.target.loadVideoById({videoId: nextId, startSeconds: 0});
              } else {
                event.target.playVideo();
              }
            }
          },
          onStateChange: (event) => {
            if (!activeRef.current) return;
            if (event.data === 1) {
              clearResumeRetry();
              resumeAttemptsRef.current = 0;
              try {
                event.target.setPlaybackQuality?.('hd720');
              } catch {
                // Ignore
              }
              callbacksRef.current.onStateChange(true);
            } else if (event.data === 2) {
              // If playback paused without the user tapping Pause (e.g., PiP resize
              // or switching apps on Android), retry playVideo automatically so the
              // track recovers without killing the foreground service or auto-PiP.
              if (!userPausedRef.current && resumeAttemptsRef.current < RESUME_RETRY_DELAYS_MS.length) {
                const attempt = resumeAttemptsRef.current;
                resumeAttemptsRef.current = attempt + 1;
                clearResumeRetry();
                const delay = RESUME_RETRY_DELAYS_MS[attempt];
                logNativeDebugEvent(`YT auto-resume retry ${attempt + 1}/${RESUME_RETRY_DELAYS_MS.length}`);
                resumeRetryTimerRef.current = window.setTimeout(() => {
                  resumeRetryTimerRef.current = null;
                  if (activeRef.current && !userPausedRef.current) {
                    try {
                      event.target.playVideo();
                    } catch {
                      callbacksRef.current.onStateChange(false);
                    }
                  }
                }, delay);
                return;
              }
              if (!userPausedRef.current) {
                logNativeDebugEvent('YT paused after retries');
              }
              callbacksRef.current.onStateChange(false);
            } else if (event.data === 0) {
              clearResumeRetry();
              resumeAttemptsRef.current = 0;
              callbacksRef.current.onStateChange(false);
              callbacksRef.current.onEnded();
            }
          },
          onError: (event) => {
            if (!activeRef.current) return;
            const code = event.data;
            logNativeDebugEvent(`YT error ${code}`);
            let msg = 'Could not play this YouTube track.';
            if (code === 101 || code === 150) {
              msg = 'Uploader disabled embedded playback for this track. Try another result.';
            } else if (code === 153) {
              msg = 'YouTube blocked embedded playback in this WebView. Try another track.';
            } else if (code === 100) {
              msg = 'This YouTube track is unavailable or removed.';
            }
            callbacksRef.current.onStateChange(false);
            callbacksRef.current.onError(msg);
          },
        },
      });
      applyIframeAttributes(containerRef.current);
      return playerRef.current;
    } catch (err) {
      creatingRef.current = false;
      callbacksRef.current.onError(
        err instanceof Error ? err.message : 'Unable to start YouTube audio player.'
      );
      return null;
    }
  }, []);

  const loadAndPlay = useCallback(
    async (videoId: string) => {
      activeRef.current = true;
      userPausedRef.current = false;
      resumeAttemptsRef.current = 0;
      clearResumeRetry();
      if (playerRef.current && readyRef.current) {
        try {
          playerRef.current.loadVideoById({videoId, startSeconds: 0});
          playerRef.current.playVideo();
          return;
        } catch {
          // Fall through to recreate
        }
      }
      pendingVideoRef.current = videoId;
      await ensurePlayer(videoId);
    },
    [clearResumeRetry, ensurePlayer]
  );

  const play = useCallback(() => {
    activeRef.current = true;
    userPausedRef.current = false;
    resumeAttemptsRef.current = 0;
    clearResumeRetry();
    try {
      playerRef.current?.playVideo();
    } catch {
      // Ignore
    }
  }, [clearResumeRetry]);

  const pause = useCallback(() => {
    userPausedRef.current = true;
    clearResumeRetry();
    try {
      playerRef.current?.pauseVideo();
    } catch {
      // Ignore
    }
  }, [clearResumeRetry]);

  const stop = useCallback(() => {
    activeRef.current = false;
    userPausedRef.current = true;
    clearResumeRetry();
    try {
      playerRef.current?.pauseVideo();
    } catch {
      // Ignore
    }
  }, [clearResumeRetry]);

  const seekTo = useCallback((seconds: number) => {
    try {
      playerRef.current?.seekTo(Math.max(0, seconds), true);
    } catch {
      // Ignore
    }
  }, []);

  const getCurrentTime = useCallback((): number => {
    try {
      return playerRef.current?.getCurrentTime() || 0;
    } catch {
      return 0;
    }
  }, []);

  const setVolume = useCallback((percent: number) => {
    try {
      playerRef.current?.setVolume(Math.round(Math.max(0, Math.min(100, percent))));
    } catch {
      // Ignore
    }
  }, []);

  const ensurePlaying = useCallback(() => {
    if (!activeRef.current || userPausedRef.current || !playerRef.current || !readyRef.current) {
      return;
    }
    try {
      const state = playerRef.current.getPlayerState();
      if (state !== 1 && state !== 3) {
        playerRef.current.playVideo();
      }
    } catch {
      // Ignore transient iframe errors
    }
  }, []);

  return {
    containerRef,
    loadAndPlay,
    play,
    pause,
    stop,
    ensurePlaying,
    seekTo,
    getCurrentTime,
    setVolume,
  };
}
