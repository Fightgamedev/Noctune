/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  HardDriveDownload,
  ListMusic,
  Mic,
  Moon,
  Pause,
  Play,
  Search,
  SkipForward,
  WifiOff,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {CoverArt} from './components/CoverArt';
import {DesktopCaptureBanner} from './components/DesktopCaptureBanner';
import {DownloadsView} from './components/DownloadsView';
import {ListenView} from './components/ListenView';
import {PlayerStage} from './components/PlayerStage';
import {PlaylistPickerModal} from './components/PlaylistPickerModal';
import {PlaylistsView} from './components/PlaylistsView';
import {PocketModeOverlay} from './components/PocketModeOverlay';
import {PWAInstallButton} from './components/PWAInstallButton';
import {RecordView} from './components/RecordView';
import {TrackEditModal} from './components/TrackEditModal';
import {TransferModal} from './components/TransferModal';
import {WaveformTrimModal, type TrimModalTarget} from './components/WaveformTrimModal';
import {YouTubeDownloadSheet} from './components/YouTubeDownloadSheet';
import {useAudioEffects} from './hooks/useAudioEffects';
import {
  useAudioRecorder,
  type RecordingMode,
  type RecordingTrackMeta,
} from './hooks/useAudioRecorder';
import {useMediaSession} from './hooks/useMediaSession';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {useYouTubeAudioPlayer} from './hooks/useYouTubeAudioPlayer';
import {buildLocalTrackFromFile, isAudioFile} from './lib/audioMetadata';
import {formatBytes, formatDuration, getFallbackArtwork} from './lib/constants';
import {
  buildDesktopCaptureUrl,
  clearDesktopCaptureParams,
  copyTextSafely,
  parseDesktopCaptureParams,
} from './lib/captureLink';
import {
  buildSafeAudioFilename,
  downloadTrackFile,
  triggerBlobDownload,
} from './lib/downloadFile';
import {
  deleteArtworkBlob,
  deleteOfflineAudio,
  deletePlaylist,
  deleteSavedTrack,
  getAllPlaylists,
  getAllSavedTracks,
  getArtworkBlob,
  getAudioBlob,
  getStorageEstimate,
  saveArtworkBlob,
  saveOfflineTrack,
  savePlaylist,
  saveTrackMetadata,
} from './lib/db';
import {
  BackendUnavailableError,
  buildApiUrl,
  fetchAudiusAudioDirect,
  fetchAudiusDirect,
  fetchYouTubeOEmbedDirect,
  getSavedServerUrl,
  hasNativeYouTubeSearch,
  isStandaloneNativeApp,
  safeFetchJson,
  searchYouTubeDirectNative,
  setSavedServerUrl,
} from './lib/api';
import {
  subscribeNativeMediaControls,
  syncNativeKeepScreenOn,
  syncNativePlaybackState,
} from './lib/nativeAudio';
import {
  clearRecentTracks,
  clearSearchHistory,
  loadLastYouTubeSearch,
  loadRecentTracks,
  loadSearchHistory,
  removeRecentTrack,
  removeSearchQuery,
  saveLastYouTubeSearch,
  saveRecentTrack,
  saveSearchQuery,
  type SearchHistoryItem,
} from './lib/searchHistory';
import type {
  AppView,
  Playlist,
  RepeatMode,
  StorageEstimateInfo,
  ToastMessage,
  Track,
} from './types/music';

const INITIAL_STORAGE: StorageEstimateInfo = {
  usedBytes: 0,
  quotaBytes: 500 * 1024 * 1024,
  cachedTrackCount: 0,
  localTrackCount: 0,
  totalBlobBytes: 0,
};

export default function App() {
  const isOnline = useOnlineStatus();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeSourceRef = useRef<Track['source'] | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const activeArtBlobUrlRef = useRef<string | null>(null);
  const handleTrackEndedRef = useRef<() => void>(() => {});

  const [view, setView] = useState<AppView>('listen');
  const [sourceTab, setSourceTab] = useState<'youtube' | 'catalog'>('youtube');

  // YouTube audio search state (restores last search so songs aren't forgotten on reload)
  const [initialYtSearch] = useState(() => loadLastYouTubeSearch());
  const [ytQuery, setYtQuery] = useState<string>(() => initialYtSearch?.query || '');
  const [ytResults, setYtResults] = useState<Track[]>(() => initialYtSearch?.results || []);
  const [ytSearching, setYtSearching] = useState<boolean>(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytNeedsServer, setYtNeedsServer] = useState<boolean>(false);
  const [serverUrl, setServerUrl] = useState<string>(() => getSavedServerUrl());

  // Remembered searches & recently played songs
  const [searchHistory, setSearchHistory] = useState<SearchHistoryItem[]>(() => loadSearchHistory());
  const [recentTracks, setRecentTracks] = useState<Track[]>(() => loadRecentTracks());

  // Large Text / High Contrast accessibility mode
  const [easyView, setEasyView] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('noctune_large_text_v1') === 'true';
    } catch {
      return false;
    }
  });

  // Open catalog state
  const [catalogGenre, setCatalogGenre] = useState<string>('All');
  const [catalogQuery, setCatalogQuery] = useState<string>('');
  const [catalogTracks, setCatalogTracks] = useState<Track[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogReloadKey, setCatalogReloadKey] = useState<number>(0);
  const [downloadableOnly, setDownloadableOnly] = useState<boolean>(false);

  // On-device library & playlists
  const [savedTracks, setSavedTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo>(INITIAL_STORAGE);

  // Unified playback state
  const [activeTrack, setActiveTrack] = useState<Track | null>(null);
  const [activeArtSrc, setActiveArtSrc] = useState<string | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.85);
  const [muted, setMuted] = useState<boolean>(false);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');

  // UI overlays & action states
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState<boolean>(false);
  const [mobilePlayerOpen, setMobilePlayerOpen] = useState<boolean>(false);
  const [pocketModeOpen, setPocketModeOpen] = useState<boolean>(false);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [trimTarget, setTrimTarget] = useState<TrimModalTarget | null>(null);
  const [transferInitialCode] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('transfer')?.replace(/\D/g, '') || '';
      if (code.length === 6) {
        const url = new URL(window.location.href);
        url.searchParams.delete('transfer');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        return code;
      }
    } catch {
      // Ignore URL parse errors
    }
    return '';
  });
  const [transferOpen, setTransferOpen] = useState<boolean>(() => Boolean(transferInitialCode));
  const [ytDownloadTrack, setYtDownloadTrack] = useState<Track | null>(null);
  const [captureStudioTrack, setCaptureStudioTrack] = useState<Track | null>(() =>
    parseDesktopCaptureParams()
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [reviewBeforeSave, setReviewBeforeSave] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('nocturne_review_before_save') !== 'false';
    } catch {
      return true;
    }
  });
  const [autoSaveCatalogOnEnd, setAutoSaveCatalogOnEnd] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('nocturne_auto_save_catalog') === 'true';
    } catch {
      return false;
    }
  });
  const [autoRecordOnPlay, setAutoRecordOnPlay] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('nocturne_auto_record_on_play') === 'true';
    } catch {
      return false;
    }
  });
  const [autoDownloadOnSave, setAutoDownloadOnSave] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('nocturne_auto_download_on_save') === 'true';
    } catch {
      return false;
    }
  });
  const [lastSavedRecording, setLastSavedRecording] = useState<Track | null>(null);
  const quickImportInputRef = useRef<HTMLInputElement | null>(null);
  const autoDownloadNextCaptureRef = useRef<boolean>(false);
  const reviewBeforeSaveRef = useRef<boolean>(reviewBeforeSave);
  reviewBeforeSaveRef.current = reviewBeforeSave;
  const autoRecordOnPlayRef = useRef<boolean>(autoRecordOnPlay);
  autoRecordOnPlayRef.current = autoRecordOnPlay;
  const autoDownloadOnSaveRef = useRef<boolean>(autoDownloadOnSave);
  autoDownloadOnSaveRef.current = autoDownloadOnSave;
  const activeTrackRef = useRef<Track | null>(null);
  activeTrackRef.current = activeTrack;

  const pushToast = useCallback((message: string, variant: ToastMessage['variant'] = 'default') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), {id, message, variant}]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const refreshLocalLibrary = useCallback(async () => {
    try {
      const [tracks, pls, est] = await Promise.all([
        getAllSavedTracks(),
        getAllPlaylists(),
        getStorageEstimate(),
      ]);
      setSavedTracks(tracks);
      setPlaylists(pls);
      setStorageInfo(est);
    } catch {
      // Ignore if IndexedDB blocked
    }
  }, []);

  const handleToggleAutoSaveCatalog = useCallback(() => {
    setAutoSaveCatalogOnEnd((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('nocturne_auto_save_catalog', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleToggleAutoRecordOnPlay = useCallback(() => {
    setAutoRecordOnPlay((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('nocturne_auto_record_on_play', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleToggleAutoDownloadOnSave = useCallback(() => {
    setAutoDownloadOnSave((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('nocturne_auto_download_on_save', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleExportFile = useCallback(
    async (track: Track) => {
      try {
        const filename = await downloadTrackFile(track);
        pushToast(`Downloaded "${filename}".`, 'success');
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Could not download audio file.',
          'error'
        );
      }
    },
    [pushToast]
  );

  const handleToggleReviewBeforeSave = useCallback(() => {
    setReviewBeforeSave((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('nocturne_review_before_save', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const persistRecordingTrack = useCallback(
    async (
      blob: Blob,
      durationSeconds: number,
      title: string,
      artist: string,
      artworkUrl: string | null,
      existingTrackId?: string,
      forceAutoDownload = false
    ) => {
      const existing = existingTrackId
        ? savedTracks.find((t) => t.id === existingTrackId)
        : undefined;
      const id =
        existing?.id || `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const recordedTrack: Track = existing
        ? {
            ...existing,
            title,
            artist,
            duration: durationSeconds,
            fileSizeBytes: blob.size,
            mimeType: blob.type || existing.mimeType || 'audio/wav',
          }
        : {
            id,
            source: 'local',
            title,
            artist,
            album: 'Recordings',
            genre: 'Recorded Audio',
            duration: durationSeconds,
            artworkUrl: artworkUrl || getFallbackArtwork(title + artist),
            isDownloadable: true,
            isOfflineCached: true,
            fileSizeBytes: blob.size,
            mimeType: blob.type || 'audio/webm',
            addedAt: Date.now(),
          };

      await saveOfflineTrack(recordedTrack, blob, null);
      await refreshLocalLibrary();
      setLastSavedRecording(recordedTrack);
      if (existing) {
        setActiveTrack((prev) => (prev?.id === existing.id ? recordedTrack : prev));
        setQueue((prev) => prev.map((q) => (q.id === existing.id ? recordedTrack : q)));
      }

      if (forceAutoDownload) {
        const filename = buildSafeAudioFilename(title, artist, recordedTrack.mimeType);
        triggerBlobDownload(blob, filename);
        pushToast(`Saved to player & downloaded "${filename}".`, 'success');
      } else {
        pushToast(
          existing
            ? `Updated "${title}" (${formatBytes(blob.size)}).`
            : `Added "${title}" (${formatBytes(blob.size)}) to Noctune player.`,
          'success'
        );
      }
    },
    [pushToast, refreshLocalLibrary, savedTracks]
  );

  const handleSaveRecording = useCallback(
    async (
      blob: Blob,
      durationSeconds: number,
      recordMode: RecordingMode,
      meta: RecordingTrackMeta | null
    ) => {
      const current = meta ?? activeTrackRef.current;
      const timestamp = new Date().toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
      const title = current ? current.title : `Recording — ${timestamp}`;
      const artist = current
        ? current.artist
        : recordMode === 'tab'
          ? 'Tab Capture'
          : 'System Monitor';
      const artworkUrl = current?.artworkUrl || null;

      const oneClickAutoDownload = autoDownloadNextCaptureRef.current;
      const shouldAutoDownload = autoDownloadOnSaveRef.current || oneClickAutoDownload;
      autoDownloadNextCaptureRef.current = false;

      // Open interactive waveform trimmer before saving unless user ran a one-click auto-download
      if (reviewBeforeSaveRef.current && !oneClickAutoDownload) {
        setTrimTarget({
          blob,
          durationSeconds,
          title,
          artist,
          artworkUrl,
          mode: 'new-recording',
        });
        return;
      }

      await persistRecordingTrack(
        blob,
        durationSeconds,
        title,
        artist,
        artworkUrl,
        undefined,
        shouldAutoDownload
      );
    },
    [persistRecordingTrack]
  );

  const recorder = useAudioRecorder({onRecordingComplete: handleSaveRecording});
  const recorderRef = useRef(recorder);
  recorderRef.current = recorder;

  const recordings = useMemo(
    () => savedTracks.filter((t) => t.source === 'local' && t.album === 'Recordings'),
    [savedTracks]
  );

  const offlineTrackByTitle = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of savedTracks) {
      if (t.isOfflineCached && (t.source === 'local' || t.source === 'audius')) {
        const key = t.title.trim().toLowerCase();
        if (key && !map.has(key)) map.set(key, t);
      }
    }
    return map;
  }, [savedTracks]);

  const recordedTitleKeys = useMemo(
    () => new Set(offlineTrackByTitle.keys()),
    [offlineTrackByTitle]
  );

  useEffect(() => {
    void refreshLocalLibrary();
  }, [refreshLocalLibrary]);

  // Preload track into player when opened via a Desktop Capture Studio link
  const initialStudioLoadedRef = useRef(false);
  useEffect(() => {
    if (initialStudioLoadedRef.current || !captureStudioTrack) return;
    initialStudioLoadedRef.current = true;
    setActiveTrack(captureStudioTrack);
    setActiveArtSrc(captureStudioTrack.artworkUrl);
    setQueue([captureStudioTrack]);
    setView('listen');
    setSourceTab('youtube');
  }, [captureStudioTrack]);

  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) URL.revokeObjectURL(activeObjectUrlRef.current);
      if (activeArtBlobUrlRef.current) URL.revokeObjectURL(activeArtBlobUrlRef.current);
    };
  }, []);

  // Load Open Catalog tracks lazily when user visits Open Catalog
  useEffect(() => {
    if (!isOnline || sourceTab !== 'catalog') return;

    let cancelled = false;
    const trimmed = catalogQuery.trim();
    const delay = trimmed ? 320 : 0;

    setCatalogLoading(true);
    setCatalogError(null);

    const timer = window.setTimeout(async () => {
      try {
        let tracks: Track[] = [];
        const useDirect = isStandaloneNativeApp() && !getSavedServerUrl();
        if (useDirect) {
          tracks = await fetchAudiusDirect({query: trimmed, genre: catalogGenre, limit: 50});
        } else {
          try {
            const endpoint = buildApiUrl(
              trimmed
                ? `/api/audius/search?query=${encodeURIComponent(trimmed)}&limit=50`
                : `/api/audius/trending?genre=${encodeURIComponent(catalogGenre)}&time=week&limit=50`
            );
            const {res, data} = await safeFetchJson<{tracks?: Track[]; error?: string}>(endpoint);
            if (!res.ok) throw new Error(data.error || 'Could not load open catalog.');
            tracks = Array.isArray(data.tracks) ? data.tracks : [];
          } catch (innerErr) {
            if (innerErr instanceof BackendUnavailableError) {
              tracks = await fetchAudiusDirect({query: trimmed, genre: catalogGenre, limit: 50});
            } else {
              throw innerErr;
            }
          }
        }
        if (!cancelled) {
          setCatalogTracks(tracks);
          setCatalogError(null);
          if (trimmed.length >= 2) {
            setSearchHistory((prev) => saveSearchQuery(prev, trimmed, 'catalog'));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setCatalogError(err instanceof Error ? err.message : 'Unable to reach catalog.');
        }
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOnline, sourceTab, catalogQuery, catalogGenre, catalogReloadKey]);

  const savedTracksMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of savedTracks) map.set(t.id, t);
    return map;
  }, [savedTracks]);

  const savedIds = useMemo(() => new Set(savedTracks.map((t) => t.id)), [savedTracks]);

  const mergedCatalogTracks = useMemo(() => {
    return catalogTracks.map((track) => {
      const saved = savedTracksMap.get(track.id);
      if (saved && saved.isOfflineCached) {
        return {...track, isOfflineCached: true, fileSizeBytes: saved.fileSizeBytes};
      }
      return track;
    });
  }, [catalogTracks, savedTracksMap]);

  const allTracksMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of mergedCatalogTracks) map.set(t.id, t);
    for (const t of ytResults) map.set(t.id, t);
    for (const t of savedTracks) map.set(t.id, t);
    return map;
  }, [mergedCatalogTracks, ytResults, savedTracks]);

  const ytPlayer = useYouTubeAudioPlayer({
    volume,
    muted,
    onStateChange: (playing) => setIsPlaying(playing),
    onProgress: (cur, dur) => {
      setCurrentTime(cur);
      if (dur > 0) setDuration(dur);
    },
    onEnded: () => handleTrackEndedRef.current(),
    onError: (msg) => pushToast(msg, 'error'),
  });

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
      audioRef.current.muted = muted;
    }
  }, [volume, muted]);

  useEffect(() => {
    document.documentElement.classList.toggle('easy-view', easyView);
    try {
      window.localStorage.setItem('noctune_large_text_v1', String(easyView));
    } catch {
      // Ignore storage errors
    }
  }, [easyView]);

  const loadAndPlayTrack = useCallback(
    async (track: Track) => {
      if (track.source !== 'local') {
        setRecentTracks((prev) => saveRecentTrack(prev, track));
      }
      if (track.source === 'youtube') {
        if (!track.youtubeId) {
          pushToast('Invalid YouTube track.', 'error');
          return;
        }
        if (audioRef.current) audioRef.current.pause();
        if (activeObjectUrlRef.current) {
          URL.revokeObjectURL(activeObjectUrlRef.current);
          activeObjectUrlRef.current = null;
        }
        if (activeArtBlobUrlRef.current) {
          URL.revokeObjectURL(activeArtBlobUrlRef.current);
          activeArtBlobUrlRef.current = null;
        }
        activeSourceRef.current = 'youtube';
        setActiveTrack(track);
        setActiveArtSrc(track.artworkUrl);
        setCurrentTime(0);
        setDuration(track.duration || 0);
        setIsPlaying(true);
        await ytPlayer.loadAndPlay(track.youtubeId);
        return;
      }

      const audio = audioRef.current;
      if (!audio) return;

      activeSourceRef.current = track.source;
      ytPlayer.stop();

      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
      if (activeArtBlobUrlRef.current) {
        URL.revokeObjectURL(activeArtBlobUrlRef.current);
        activeArtBlobUrlRef.current = null;
      }

      setActiveTrack(track);
      setCurrentTime(0);
      setDuration(track.duration || 0);

      let srcToPlay = track.streamUrl || '';
      if (
        track.source === 'audius' &&
        track.audiusId &&
        srcToPlay.startsWith('/api/audius/stream/')
      ) {
        srcToPlay =
          isStandaloneNativeApp() && !getSavedServerUrl()
            ? `https://api.audius.co/v1/tracks/${encodeURIComponent(track.audiusId)}/stream?app_name=NoctuneMusicPlayer`
            : buildApiUrl(srcToPlay);
      }
      try {
        const cachedBlob = await getAudioBlob(track.id);
        if (cachedBlob) {
          const objectUrl = URL.createObjectURL(cachedBlob);
          activeObjectUrlRef.current = objectUrl;
          srcToPlay = objectUrl;
        }
        const artBlob = await getArtworkBlob(track.id);
        if (artBlob) {
          const artUrl = URL.createObjectURL(artBlob);
          activeArtBlobUrlRef.current = artUrl;
          setActiveArtSrc(artUrl);
        } else {
          setActiveArtSrc(track.artworkUrl);
        }
      } catch {
        setActiveArtSrc(track.artworkUrl);
      }

      if (!srcToPlay) {
        pushToast('This track is not available offline yet.', 'error');
        setIsPlaying(false);
        return;
      }

      audio.src = srcToPlay;
      audio.load();
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
        pushToast('Tap play to start audio playback.', 'default');
      }
    },
    [pushToast, ytPlayer]
  );

  const handleRecordAndPlay = useCallback(
    async (
      track: Track,
      list?: Track[],
      fallbackPlayOnCancel = false,
      forcedMode?: RecordingMode
    ) => {
      // Pause current audio so playback starts cleanly from 0:00 once recording is active
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      ytPlayer.stop();
      setIsPlaying(false);

      const started = await recorderRef.current.start(forcedMode, {
        title: track.title,
        artist: track.artist,
        artworkUrl: track.artworkUrl,
      });

      if (started) {
        if (list && list.length > 0) setQueue(list);
        await loadAndPlayTrack(track);
      } else {
        autoDownloadNextCaptureRef.current = false;
        if (fallbackPlayOnCancel) {
          if (list && list.length > 0) setQueue(list);
          await loadAndPlayTrack(track);
        }
      }
    },
    [loadAndPlayTrack, ytPlayer]
  );

  const handleQuickDownloadYouTube = useCallback(
    (track: Track, list: Track[]) => {
      const existing = offlineTrackByTitle.get(track.title.trim().toLowerCase());
      if (existing) {
        void handleExportFile(existing);
        return;
      }
      if (recorderRef.current.tabCaptureSupported) {
        autoDownloadNextCaptureRef.current = true;
        pushToast(
          `Capturing "${track.title}" from 0:00 — file will download automatically when done.`,
          'default'
        );
        void handleRecordAndPlay(track, list, false, 'tab');
        return;
      }
      if (recorderRef.current.isFirefoxDesktop && recorderRef.current.micSupported) {
        autoDownloadNextCaptureRef.current = true;
        pushToast(
          recorderRef.current.selectedInputIsLoopback
            ? `Capturing "${track.title}" via System Monitor — auto-downloads when done.`
            : `Starting Firefox capture for "${track.title}" — pick Monitor input or set in pavucontrol → Recording.`,
          'default'
        );
        void handleRecordAndPlay(track, list, false, 'mic');
        return;
      }
      setYtDownloadTrack(track);
    },
    [handleExportFile, handleRecordAndPlay, offlineTrackByTitle, pushToast]
  );

  const handleSearchOpenCatalogFromYT = useCallback((track: Track) => {
    const cleaned = track.title
      .replace(/\(official[^)]*\)|\[official[^\]]*\]|\(lyrics?\)|\[lyrics?\]|\(audio\)|\[audio\]|\(mv\)|\[mv\]/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    setSourceTab('catalog');
    setCatalogQuery(cleaned || track.artist || track.title);
    setView('listen');
  }, []);

  const handleCopyDesktopLink = useCallback(
    async (track: Track) => {
      const url = buildDesktopCaptureUrl(track);
      const ok = await copyTextSafely(url);
      if (ok) {
        pushToast('Copied link — open it on your computer in Firefox (Linux Mint), Chrome, Edge, or Brave.', 'success');
      } else {
        pushToast('Could not copy link automatically.', 'error');
      }
    },
    [pushToast]
  );

  const handleSendToDesktop = useCallback(
    async (track: Track) => {
      const url = buildDesktopCaptureUrl(track);
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `Capture "${track.title}" in Noctune`,
            text: `Open on your computer in Firefox (Linux Mint), Chrome, Edge, or Brave to capture "${track.title}" at 320 kbps.`,
            url,
          });
          setYtDownloadTrack(null);
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return;
          // Fall through to clipboard copy
        }
      }
      await handleCopyDesktopLink(track);
      setYtDownloadTrack(null);
    },
    [handleCopyDesktopLink]
  );

  const handleStartStudioCapture = useCallback(
    (track: Track) => {
      autoDownloadNextCaptureRef.current = true;
      const captureMode: RecordingMode = recorderRef.current.tabCaptureSupported ? 'tab' : 'mic';
      pushToast(
        captureMode === 'tab'
          ? `Capturing "${track.title}" from 0:00 — file will download automatically when done.`
          : `Starting Firefox Monitor capture for "${track.title}" — auto-downloads when done.`,
        'default'
      );
      void handleRecordAndPlay(track, [track], false, captureMode);
    },
    [handleRecordAndPlay, pushToast]
  );

  const handlePlayFromList = useCallback(
    (track: Track, list: Track[]) => {
      if (activeTrack?.id === track.id) {
        if (track.source === 'youtube') {
          if (isPlaying) {
            ytPlayer.pause();
            setIsPlaying(false);
          } else {
            ytPlayer.play();
            setIsPlaying(true);
          }
          return;
        }
        if (audioRef.current) {
          if (isPlaying) {
            audioRef.current.pause();
            setIsPlaying(false);
          } else {
            void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
          }
          return;
        }
      }
      if (
        autoRecordOnPlayRef.current &&
        (recorderRef.current.tabCaptureSupported ||
          (recorderRef.current.isFirefoxDesktop && recorderRef.current.selectedInputIsLoopback)) &&
        (track.source === 'youtube' || track.source === 'audius')
      ) {
        const autoMode: RecordingMode = recorderRef.current.tabCaptureSupported ? 'tab' : 'mic';
        void handleRecordAndPlay(track, list.length > 0 ? list : [track], true, autoMode);
        return;
      }
      if (recorderRef.current.isRecording) {
        void recorderRef.current.stopAndWait().then(() => {
          recorderRef.current.releaseMicStream();
          setQueue(list.length > 0 ? list : [track]);
          void loadAndPlayTrack(track);
        });
        return;
      }
      recorderRef.current.releaseMicStream();
      setQueue(list.length > 0 ? list : [track]);
      void loadAndPlayTrack(track);
    },
    [activeTrack?.id, handleRecordAndPlay, isPlaying, loadAndPlayTrack, ytPlayer]
  );

  const handlePlayToggle = useCallback(() => {
    if (!activeTrack) return;
    if (activeTrack.source === 'youtube') {
      if (isPlaying) {
        ytPlayer.pause();
        setIsPlaying(false);
      } else {
        ytPlayer.play();
        setIsPlaying(true);
      }
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      void audio.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  }, [activeTrack, isPlaying, ytPlayer]);

  const handleSeek = useCallback(
    (time: number) => {
      if (!Number.isFinite(time)) return;
      if (activeTrack?.source === 'youtube') {
        const clamped = Math.max(0, Math.min(time, duration || time));
        ytPlayer.seekTo(clamped);
        setCurrentTime(clamped);
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      const clamped = Math.max(0, Math.min(time, audio.duration || time));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [activeTrack?.source, duration, ytPlayer]
  );

  const handleSeekBy = useCallback(
    (delta: number) => {
      if (activeTrack?.source === 'youtube') {
        const base = ytPlayer.getCurrentTime();
        const next = Math.max(0, Math.min(base + delta, duration || 0));
        ytPlayer.seekTo(next);
        setCurrentTime(next);
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      const next = Math.max(0, Math.min(audio.currentTime + delta, audio.duration || 0));
      audio.currentTime = next;
      setCurrentTime(next);
    },
    [activeTrack?.source, duration, ytPlayer]
  );

  const switchToTrack = useCallback(
    (target: Track) => {
      if (
        autoRecordOnPlayRef.current &&
        (recorderRef.current.tabCaptureSupported ||
          (recorderRef.current.isFirefoxDesktop && recorderRef.current.selectedInputIsLoopback)) &&
        (target.source === 'youtube' || target.source === 'audius')
      ) {
        const autoMode: RecordingMode = recorderRef.current.tabCaptureSupported ? 'tab' : 'mic';
        void handleRecordAndPlay(target, undefined, true, autoMode);
        return;
      }
      if (recorderRef.current.isRecording) {
        void recorderRef.current.stopAndWait().then(() => {
          recorderRef.current.releaseMicStream();
          void loadAndPlayTrack(target);
        });
        return;
      }
      recorderRef.current.releaseMicStream();
      void loadAndPlayTrack(target);
    },
    [handleRecordAndPlay, loadAndPlayTrack]
  );

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    const currentIndex = activeTrack ? queue.findIndex((t) => t.id === activeTrack.id) : -1;
    if (shuffle && queue.length > 1) {
      let nextIdx = currentIndex;
      while (nextIdx === currentIndex) nextIdx = Math.floor(Math.random() * queue.length);
      switchToTrack(queue[nextIdx]);
      return;
    }
    const nextIdx = currentIndex + 1;
    if (nextIdx < queue.length) switchToTrack(queue[nextIdx]);
    else if (repeat === 'all') switchToTrack(queue[0]);
    else {
      if (recorderRef.current.isRecording) recorderRef.current.stop();
      setIsPlaying(false);
    }
  }, [activeTrack, queue, repeat, shuffle, switchToTrack]);

  const handlePrev = useCallback(() => {
    const pos =
      activeTrack?.source === 'youtube' ? ytPlayer.getCurrentTime() : audioRef.current?.currentTime || 0;
    if (pos > 4) {
      handleSeek(0);
      return;
    }
    if (queue.length === 0) return;
    const idx = activeTrack ? queue.findIndex((t) => t.id === activeTrack.id) : 0;
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    switchToTrack(queue[prevIdx]);
  }, [activeTrack, handleSeek, queue, switchToTrack, ytPlayer]);

  const handleTrackEndedRefForDownload = useRef<(track: Track) => void>(() => {});

  const handlePauseForSleep = useCallback(() => {
    if (activeTrackRef.current?.source === 'youtube') ytPlayer.pause();
    else audioRef.current?.pause();
    setIsPlaying(false);
    pushToast('Sleep timer finished — playback paused.', 'default');
  }, [pushToast, ytPlayer]);

  const audioEffects = useAudioEffects({
    audioRef,
    isPlaying,
    baseVolume: volume,
    muted,
    onSleepPause: handlePauseForSleep,
    onExternalFadeMultiplier: (multiplier) => {
      if (activeSourceRef.current === 'youtube') {
        ytPlayer.setVolume(muted ? 0 : Math.round(volume * multiplier * 100));
      }
    },
  });

  const handleTrackEnded = useCallback(() => {
    // End-of-track sleep timer stops cleanly after optional auto-save
    if (
      autoSaveCatalogOnEnd &&
      activeTrack &&
      activeTrack.source === 'audius' &&
      activeTrack.isDownloadable &&
      !activeTrack.isOfflineCached
    ) {
      handleTrackEndedRefForDownload.current(activeTrack);
    }

    if (audioEffects.consumeEndOfTrackSleep()) {
      if (recorderRef.current.isRecording) recorderRef.current.stop();
      setIsPlaying(false);
      pushToast('Sleep timer finished at end of track.', 'default');
      return;
    }

    if (repeat === 'one') {
      if (recorderRef.current.isRecording) recorderRef.current.stop();
      if (activeTrack?.source === 'youtube') {
        ytPlayer.seekTo(0);
        ytPlayer.play();
        setIsPlaying(true);
        return;
      }
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
        return;
      }
    }
    if (queue.length === 0 && recorderRef.current.isRecording) {
      recorderRef.current.stop();
    }
    handleNext();
  }, [activeTrack, audioEffects, autoSaveCatalogOnEnd, handleNext, pushToast, queue.length, repeat, ytPlayer]);

  handleTrackEndedRef.current = handleTrackEnded;

  const handleRepeatCycle = useCallback(() => {
    setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  useMediaSession({
    track: activeTrack,
    artworkSrc: activeArtSrc,
    isPlaying,
    currentTime,
    duration,
    playbackRate: audioEffects.playbackRate,
    onPlay: () => {
      if (!activeTrack) return;
      if (activeTrack.source === 'youtube') {
        ytPlayer.play();
        setIsPlaying(true);
      } else if (audioRef.current) {
        void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
      }
    },
    onPause: () => {
      if (activeTrack?.source === 'youtube') ytPlayer.pause();
      else audioRef.current?.pause();
      setIsPlaying(false);
    },
    onPrev: handlePrev,
    onNext: handleNext,
    onSeekTo: handleSeek,
    onSeekBy: handleSeekBy,
  });

  // Keep native Android foreground playback service & locks synced so audio keeps playing when locked
  useEffect(() => {
    syncNativePlaybackState(isPlaying, activeTrack?.title, activeTrack?.artist);
  }, [isPlaying, activeTrack?.title, activeTrack?.artist]);

  // Also keep screen awake natively while OLED Pocket Mode is open
  useEffect(() => {
    syncNativeKeepScreenOn(pocketModeOpen);
    return () => {
      syncNativeKeepScreenOn(false);
    };
  }, [pocketModeOpen]);

  // Wire persistent Android MediaSession & notification Play/Pause/Prev/Next controls
  useEffect(() => {
    return subscribeNativeMediaControls({
      onPlay: () => {
        if (!activeTrack) return;
        if (activeTrack.source === 'youtube') {
          ytPlayer.play();
          setIsPlaying(true);
        } else if (audioRef.current) {
          void audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
        }
      },
      onPause: () => {
        if (activeTrack?.source === 'youtube') ytPlayer.pause();
        else audioRef.current?.pause();
        setIsPlaying(false);
      },
      onToggle: handlePlayToggle,
      onNext: handleNext,
      onPrev: handlePrev,
    });
  }, [activeTrack, handleNext, handlePlayToggle, handlePrev, ytPlayer]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.code === 'Space' && activeTrack) {
        e.preventDefault();
        handlePlayToggle();
      } else if (e.code === 'ArrowRight' && activeTrack) {
        e.preventDefault();
        handleSeekBy(10);
      } else if (e.code === 'ArrowLeft' && activeTrack) {
        e.preventDefault();
        handleSeekBy(-10);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTrack, handlePlayToggle, handleSeekBy]);

  // Actions
  const handleYouTubeSearch = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setYtSearching(true);
    setYtError(null);
    setYtNeedsServer(false);
    try {
      let results: Track[];
      if (isStandaloneNativeApp() && !getSavedServerUrl() && hasNativeYouTubeSearch()) {
        results = await searchYouTubeDirectNative(trimmed, 20);
      } else {
        try {
          const {res, data} = await safeFetchJson<{tracks?: Track[]; error?: string}>(
            buildApiUrl(`/api/youtube/search?query=${encodeURIComponent(trimmed)}&limit=20`),
            undefined,
            'YouTube keyword search needs a Noctune server URL in this browser. Tap below to browse free Open Catalog music, paste a direct YouTube link, or add your server URL.'
          );
          if (!res.ok) throw new Error(data.error || 'Could not search YouTube.');
          results = Array.isArray(data.tracks) ? data.tracks : [];
        } catch (innerErr) {
          if (innerErr instanceof BackendUnavailableError && hasNativeYouTubeSearch()) {
            results = await searchYouTubeDirectNative(trimmed, 20);
          } else {
            throw innerErr;
          }
        }
      }
      setYtResults(results);
      saveLastYouTubeSearch(trimmed, results);
      setSearchHistory((prev) => saveSearchQuery(prev, trimmed, 'youtube'));
    } catch (err) {
      if (err instanceof BackendUnavailableError) {
        setYtNeedsServer(true);
      }
      setYtError(err instanceof Error ? err.message : 'Unable to search YouTube right now.');
    } finally {
      setYtSearching(false);
    }
  }, []);

  const handleSaveYouTubeUrl = useCallback(
    async (rawUrl: string) => {
      try {
        let data: {
          videoId?: string;
          title?: string;
          artist?: string;
          thumbnailUrl?: string;
          error?: string;
        };
        if (isStandaloneNativeApp() && !getSavedServerUrl()) {
          data = await fetchYouTubeOEmbedDirect(rawUrl);
        } else {
          try {
            const resp = await safeFetchJson<{
              videoId?: string;
              title?: string;
              artist?: string;
              thumbnailUrl?: string;
              error?: string;
            }>(buildApiUrl(`/api/youtube/oembed?url=${encodeURIComponent(rawUrl)}`));
            if (!resp.res.ok || !resp.data.videoId) {
              throw new Error(resp.data.error || 'Could not load YouTube link.');
            }
            data = resp.data;
          } catch (innerErr) {
            if (innerErr instanceof BackendUnavailableError) {
              data = await fetchYouTubeOEmbedDirect(rawUrl);
            } else {
              throw innerErr;
            }
          }
        }
        if (!data.videoId) throw new Error(data.error || 'Could not load YouTube link.');
        const ytTrack: Track = {
          id: `yt_${data.videoId}`,
          source: 'youtube',
          youtubeId: data.videoId,
          title: data.title || 'YouTube Audio',
          artist: data.artist || 'YouTube',
          genre: 'YouTube Music',
          duration: 0,
          artworkUrl: data.thumbnailUrl || null,
          isDownloadable: false,
          isOfflineCached: false,
          addedAt: Date.now(),
        };
        await saveTrackMetadata(ytTrack);
        await refreshLocalLibrary();
        setQueue([ytTrack]);
        if (
          autoRecordOnPlayRef.current &&
          (recorderRef.current.tabCaptureSupported ||
            (recorderRef.current.isFirefoxDesktop && recorderRef.current.selectedInputIsLoopback))
        ) {
          const autoMode: RecordingMode = recorderRef.current.tabCaptureSupported ? 'tab' : 'mic';
          void handleRecordAndPlay(ytTrack, [ytTrack], true, autoMode);
        } else if (recorderRef.current.isRecording) {
          void recorderRef.current.stopAndWait().then(() => {
            recorderRef.current.releaseMicStream();
            void loadAndPlayTrack(ytTrack);
          });
        } else {
          recorderRef.current.releaseMicStream();
          void loadAndPlayTrack(ytTrack);
        }
        pushToast(`Saved & playing "${ytTrack.title}".`, 'success');
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Invalid YouTube link.', 'error');
      }
    },
    [handleRecordAndPlay, loadAndPlayTrack, pushToast, refreshLocalLibrary]
  );

  const handleToggleSaveYouTube = useCallback(
    async (track: Track) => {
      if (savedIds.has(track.id)) {
        await deleteSavedTrack(track.id);
        await refreshLocalLibrary();
        pushToast(`Removed "${track.title}".`, 'default');
      } else {
        await saveTrackMetadata({...track, addedAt: Date.now()});
        await refreshLocalLibrary();
        pushToast(`Saved "${track.title}".`, 'success');
      }
    },
    [pushToast, refreshLocalLibrary, savedIds]
  );

  const handleDownloadTrack = useCallback(
    async (track: Track) => {
      if (track.source !== 'audius' || !track.audiusId || track.isOfflineCached) return;
      if (!track.isDownloadable) {
        pushToast('Artist disabled direct downloads for this track.', 'error');
        return;
      }
      setDownloadingIds((prev) => new Set(prev).add(track.id));
      try {
        let res: Response;
        if (isStandaloneNativeApp() && !getSavedServerUrl()) {
          res = await fetchAudiusAudioDirect(track.audiusId);
        } else {
          res = await fetch(
            buildApiUrl(`/api/audius/download/${encodeURIComponent(track.audiusId)}`)
          );
          if (!res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
            res = await fetchAudiusAudioDirect(track.audiusId);
          } else if (!res.ok) {
            const data = (await res.json().catch(() => ({}))) as {error?: string};
            throw new Error(data.error || 'Could not save track offline.');
          }
        }
        const audioBlob = await res.blob();
        let artBlob: Blob | null = null;
        if (track.artworkUrl) {
          try {
            const artRes = await fetch(track.artworkUrl);
            if (artRes.ok) artBlob = await artRes.blob();
          } catch {
            artBlob = null;
          }
        }
        const saved = await saveOfflineTrack(track, audioBlob, artBlob);
        if (activeTrack?.id === saved.id) setActiveTrack(saved);
        await refreshLocalLibrary();
        if (autoDownloadOnSaveRef.current) {
          const filename = buildSafeAudioFilename(
            saved.title,
            saved.artist,
            audioBlob.type || saved.mimeType || 'audio/mpeg'
          );
          triggerBlobDownload(audioBlob, filename);
          pushToast(`Saved to player & downloaded "${filename}".`, 'success');
        } else {
          pushToast(
            `Saved "${track.title}" (${formatBytes(audioBlob.size)}) — tap the green arrow anytime to save the file.`,
            'success'
          );
        }
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Download failed.', 'error');
      } finally {
        setDownloadingIds((prev) => {
          const next = new Set(prev);
          next.delete(track.id);
          return next;
        });
      }
    },
    [activeTrack?.id, pushToast, refreshLocalLibrary]
  );

  handleTrackEndedRefForDownload.current = (t: Track) => {
    void handleDownloadTrack(t);
  };

  const handleImportFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter(isAudioFile);
      if (files.length === 0) {
        pushToast('Choose valid audio files (MP3, WAV, FLAC, M4A, OGG).', 'error');
        return;
      }
      setImporting(true);
      try {
        for (const file of files) {
          const meta = await buildLocalTrackFromFile(file);
          await saveOfflineTrack(meta, file, null);
        }
        await refreshLocalLibrary();
        pushToast(`Imported ${files.length} ${files.length === 1 ? 'track' : 'tracks'} offline.`, 'success');
      } catch {
        pushToast('Could not import files to device storage.', 'error');
      } finally {
        setImporting(false);
      }
    },
    [pushToast, refreshLocalLibrary]
  );

  const handleRemoveTrack = useCallback(
    async (track: Track) => {
      if (track.source === 'youtube') {
        await deleteSavedTrack(track.id);
      } else {
        await deleteOfflineAudio(track.id);
        setLastSavedRecording((prev) => (prev?.id === track.id ? null : prev));
        if (activeTrack?.id === track.id && track.source === 'local') {
          audioRef.current?.pause();
          setIsPlaying(false);
          setActiveTrack(null);
        }
      }
      await refreshLocalLibrary();
      pushToast(`Removed "${track.title}".`, 'default');
    },
    [activeTrack?.id, pushToast, refreshLocalLibrary]
  );

  const handleCreatePlaylist = useCallback(
    async (name: string, description: string) => {
      const now = Date.now();
      await savePlaylist({
        id: `pl_${now}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        description,
        trackIds: [],
        createdAt: now,
        updatedAt: now,
      });
      await refreshLocalLibrary();
      pushToast(`Created "${name}".`, 'success');
    },
    [pushToast, refreshLocalLibrary]
  );

  const handleDeletePlaylist = useCallback(
    async (id: string) => {
      await deletePlaylist(id);
      if (selectedPlaylistId === id) setSelectedPlaylistId(null);
      await refreshLocalLibrary();
      pushToast('Playlist deleted.', 'default');
    },
    [pushToast, refreshLocalLibrary, selectedPlaylistId]
  );

  const handleToggleTrackInPlaylist = useCallback(
    async (playlistId: string, track: Track) => {
      const pl = playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      await saveTrackMetadata(track);
      const exists = pl.trackIds.includes(track.id);
      await savePlaylist({
        ...pl,
        trackIds: exists ? pl.trackIds.filter((id) => id !== track.id) : [...pl.trackIds, track.id],
        updatedAt: Date.now(),
      });
      await refreshLocalLibrary();
      pushToast(exists ? `Removed from "${pl.name}".` : `Added to "${pl.name}".`, exists ? 'default' : 'success');
    },
    [playlists, pushToast, refreshLocalLibrary]
  );

  const handleCreatePlaylistAndAdd = useCallback(
    async (name: string, track: Track) => {
      const now = Date.now();
      await saveTrackMetadata(track);
      await savePlaylist({
        id: `pl_${now}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        description: '',
        trackIds: [track.id],
        createdAt: now,
        updatedAt: now,
      });
      await refreshLocalLibrary();
      setPickerTrack(null);
      pushToast(`Added "${track.title}" to "${name}".`, 'success');
    },
    [pushToast, refreshLocalLibrary]
  );

  const handleRemoveFromPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      const pl = playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      await savePlaylist({
        ...pl,
        trackIds: pl.trackIds.filter((id) => id !== trackId),
        updatedAt: Date.now(),
      });
      await refreshLocalLibrary();
    },
    [playlists, refreshLocalLibrary]
  );

  const handleReorderPlaylist = useCallback(
    async (playlistId: string, fromIndex: number, toIndex: number) => {
      const pl = playlists.find((p) => p.id === playlistId);
      if (!pl || fromIndex === toIndex) return;
      const nextIds = [...pl.trackIds];
      const [moved] = nextIds.splice(fromIndex, 1);
      if (!moved) return;
      nextIds.splice(toIndex, 0, moved);
      await savePlaylist({
        ...pl,
        trackIds: nextIds,
        updatedAt: Date.now(),
      });
      await refreshLocalLibrary();
    },
    [playlists, refreshLocalLibrary]
  );

  const handlePlayNext = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        const filtered = prev.filter((t) => t.id !== track.id);
        if (!activeTrack) return [track, ...filtered];
        const activeIdx = filtered.findIndex((t) => t.id === activeTrack.id);
        if (activeIdx === -1) return [activeTrack, track, ...filtered];
        const next = [...filtered];
        next.splice(activeIdx + 1, 0, track);
        return next;
      });
      pushToast(`Playing next: "${track.title}".`, 'success');
    },
    [activeTrack, pushToast]
  );

  const handleRemoveFromQueue = useCallback((index: number) => {
    setQueue((prev) => prev.filter((_, idx) => idx !== index));
  }, []);

  const handleReorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const handleSaveEditedTrack = useCallback(
    async (
      track: Track,
      updates: {title: string; artist: string; album: string; genre: string},
      newArtworkBlob: Blob | null,
      resetArtwork: boolean
    ) => {
      const updated: Track = {
        ...track,
        title: updates.title,
        artist: updates.artist,
        album: updates.album || undefined,
        genre: updates.genre,
        artworkUrl: resetArtwork ? getFallbackArtwork(updates.title + updates.artist) : track.artworkUrl,
      };
      await saveTrackMetadata(updated);
      if (newArtworkBlob) {
        await saveArtworkBlob(updated.id, newArtworkBlob);
      } else if (resetArtwork) {
        await deleteArtworkBlob(updated.id);
      }
      await refreshLocalLibrary();
      setActiveTrack((prev) => (prev?.id === updated.id ? updated : prev));
      setQueue((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
      if (activeTrackRef.current?.id === updated.id) {
        if (newArtworkBlob) {
          if (activeArtBlobUrlRef.current) URL.revokeObjectURL(activeArtBlobUrlRef.current);
          const url = URL.createObjectURL(newArtworkBlob);
          activeArtBlobUrlRef.current = url;
          setActiveArtSrc(url);
        } else if (resetArtwork) {
          setActiveArtSrc(updated.artworkUrl);
        }
      }
      pushToast(`Updated "${updated.title}".`, 'success');
    },
    [pushToast, refreshLocalLibrary]
  );

  const handleOpenTrimForTrack = useCallback(
    async (track: Track) => {
      const blob = await getAudioBlob(track.id);
      if (!blob) {
        pushToast('Audio file is not stored offline on this device.', 'error');
        return;
      }
      setTrimTarget({
        blob,
        durationSeconds: track.duration || 1,
        title: track.title,
        artist: track.artist,
        artworkUrl: track.artworkUrl,
        mode: 'edit-existing',
        existingTrackId: track.id,
      });
    },
    [pushToast]
  );

  const handleReceiveTransferTrack = useCallback(
    async (
      blob: Blob,
      meta: {title: string; artist: string; duration: number; mimeType: string}
    ) => {
      const track: Track = {
        id: `xfer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        source: 'local',
        title: meta.title,
        artist: meta.artist,
        album: 'Transfers',
        genre: 'Transferred Audio',
        duration: meta.duration,
        artworkUrl: getFallbackArtwork(meta.title + meta.artist),
        isDownloadable: true,
        isOfflineCached: true,
        fileSizeBytes: blob.size,
        mimeType: meta.mimeType,
        addedAt: Date.now(),
      };
      await saveOfflineTrack(track, blob, null);
      await refreshLocalLibrary();
      pushToast(`Received "${meta.title}" offline!`, 'success');
    },
    [pushToast, refreshLocalLibrary]
  );

  const safeDur = Number.isFinite(duration) && duration > 0 ? duration : activeTrack?.duration || 0;
  const mobilePct = safeDur > 0 ? Math.min(100, (currentTime / safeDur) * 100) : 0;

  const navItems: Array<{id: AppView; label: string; icon: typeof Search}> = [
    {id: 'listen', label: 'Listen', icon: Search},
    {id: 'downloads', label: 'Downloads', icon: HardDriveDownload},
    {id: 'playlists', label: 'Playlists', icon: ListMusic},
    {id: 'record', label: 'Record', icon: Mic},
  ];

  return (
    <div className="min-h-screen bg-[#050507] text-[#FAFAFA]">
      {/* Persistent root HTML5 audio engine (true lock-screen & offline support) */}
      <audio
        ref={audioRef}
        preload="metadata"
        playsInline
        onTimeUpdate={(e) => {
          if (activeSourceRef.current !== 'youtube') setCurrentTime(e.currentTarget.currentTime);
        }}
        onLoadedMetadata={(e) => {
          if (activeSourceRef.current !== 'youtube' && Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onDurationChange={(e) => {
          if (activeSourceRef.current !== 'youtube' && Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onPlay={() => {
          if (activeSourceRef.current !== 'youtube') setIsPlaying(true);
        }}
        onPause={() => {
          if (activeSourceRef.current !== 'youtube') setIsPlaying(false);
        }}
        onEnded={() => {
          if (activeSourceRef.current !== 'youtube') handleTrackEnded();
        }}
        onError={() => {
          if (activeSourceRef.current !== 'youtube') {
            setIsPlaying(false);
            if (activeTrack) pushToast('Stream interrupted. Try another track or play offline.', 'error');
          }
        }}
      />

      {/* Hidden audio-only YouTube player host — zero video visible, sized to avoid low-bitrate 144p fallback */}
      <div
        ref={ytPlayer.containerRef}
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 right-0 -z-50 h-[270px] w-[480px] overflow-hidden opacity-[0.001]"
      />

      {/* Clean 3-Zone Top Bar (sticky desktop, non-sticky mobile to keep mobile sticky <= 15%) */}
      <header className="z-20 border-b border-white/[0.06] bg-[#050507]/90 pt-safe backdrop-blur-md lg:sticky lg:top-0">
        <div className="mx-auto flex h-[56px] max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:h-[60px] lg:px-8">
          <button
            type="button"
            onClick={() => setView('listen')}
            className="font-display text-lg font-bold tracking-tight text-[#FAFAFA] whitespace-nowrap shrink-0"
          >
            Noctune
          </button>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    if (item.id === 'playlists') setSelectedPlaylistId(null);
                  }}
                  className={`relative inline-flex items-center gap-1.5 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#FAFAFA]' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'record' && recorder.isRecording && (
                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" aria-label="Recording active" />
                  )}
                  {active && (
                    <span className="absolute -bottom-[19px] left-0 right-0 h-[2px] rounded-full bg-rose-500" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setPocketModeOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] whitespace-nowrap shrink-0"
            >
              <Moon className="h-3.5 w-3.5 text-rose-400" />
              <span>Pocket Mode</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content + Desktop Permanent Now Playing Stage */}
      <div className="mx-auto flex max-w-[1280px] items-start gap-8 px-4 pb-[calc(128px+env(safe-area-inset-bottom,0px))] pt-6 sm:px-6 lg:px-8 lg:pb-12">
        <main className="min-w-0 flex-1">
          {!isOnline && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
              <div className="flex items-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Offline — playing cached songs and local files.</span>
              </div>
              {view !== 'downloads' && (
                <button
                  type="button"
                  onClick={() => setView('downloads')}
                  className="font-semibold text-emerald-300 underline underline-offset-2 whitespace-nowrap"
                >
                  Downloads
                </button>
              )}
            </div>
          )}

          {captureStudioTrack && (
            <DesktopCaptureBanner
              track={captureStudioTrack}
              tabCaptureSupported={recorder.tabCaptureSupported}
              isFirefoxDesktop={recorder.isFirefoxDesktop}
              isLinuxDesktop={recorder.isLinuxDesktop}
              selectedInputIsLoopback={recorder.selectedInputIsLoopback}
              recorderStatus={recorder.status}
              elapsedSeconds={recorder.elapsedSeconds}
              estimatedBytes={recorder.estimatedBytes}
              savedCopy={
                offlineTrackByTitle.get(captureStudioTrack.title.trim().toLowerCase()) || null
              }
              onStartCaptureAndDownload={handleStartStudioCapture}
              onStopRecording={recorder.stop}
              onExportSaved={(t) => void handleExportFile(t)}
              onPlaySaved={(t) => handlePlayFromList(t, [t])}
              onCopyLink={(t) => void handleCopyDesktopLink(t)}
              onOpenRecordSetup={() => setView('record')}
              onSearchCatalog={(t) => {
                handleSearchOpenCatalogFromYT(t);
                setCaptureStudioTrack(null);
                clearDesktopCaptureParams();
              }}
              onDismiss={() => {
                setCaptureStudioTrack(null);
                clearDesktopCaptureParams();
              }}
            />
          )}

          {view === 'listen' && (
            <ListenView
              sourceTab={sourceTab}
              onSourceTabChange={setSourceTab}
              easyView={easyView}
              onToggleEasyView={() => setEasyView((v) => !v)}
              searchHistory={searchHistory}
              recentTracks={recentTracks}
              onRunHistoryItem={(item) => {
                setSourceTab(item.source);
                if (item.source === 'youtube') {
                  setYtQuery(item.query);
                  void handleYouTubeSearch(item.query);
                } else {
                  setCatalogQuery(item.query);
                }
              }}
              onRemoveHistoryItem={(item) =>
                setSearchHistory((prev) => removeSearchQuery(prev, item.query, item.source))
              }
              onClearSearchHistory={() => setSearchHistory(clearSearchHistory())}
              onRemoveRecentTrack={(trackId) =>
                setRecentTracks((prev) => removeRecentTrack(prev, trackId))
              }
              onClearRecentTracks={() => setRecentTracks(clearRecentTracks())}
              onResetYouTubeResults={() => {
                setYtQuery('');
                setYtResults([]);
                saveLastYouTubeSearch('', []);
              }}
              ytQuery={ytQuery}
              ytResults={ytResults}
              ytSearching={ytSearching}
              ytError={ytError}
              ytNeedsServer={ytNeedsServer}
              serverUrl={serverUrl}
              onSaveServerUrl={(url) => {
                const saved = setSavedServerUrl(url);
                setServerUrl(saved);
                setYtNeedsServer(false);
                setYtError(null);
                pushToast(
                  saved ? `Connected to server: ${saved}` : 'Cleared server URL.',
                  'success'
                );
              }}
              onYtQueryChange={setYtQuery}
              onYtSearchSubmit={handleYouTubeSearch}
              onSaveYouTubeUrl={handleSaveYouTubeUrl}
              onSaveYouTubeTrack={handleToggleSaveYouTube}
              onDeleteSavedYouTube={(t) => void handleRemoveTrack(t)}
              savedIds={savedIds}
              catalogTracks={mergedCatalogTracks}
              catalogQuery={catalogQuery}
              catalogGenre={catalogGenre}
              catalogLoading={catalogLoading}
              catalogError={catalogError}
              onCatalogQueryChange={setCatalogQuery}
              onCatalogGenreChange={setCatalogGenre}
              onCatalogRetry={() => setCatalogReloadKey((k) => k + 1)}
              onDownload={(t) => void handleDownloadTrack(t)}
              onExportFile={(t) => void handleExportFile(t)}
              downloadableOnly={downloadableOnly}
              onToggleDownloadableOnly={() => setDownloadableOnly((v) => !v)}
              downloadingIds={downloadingIds}
              isOnline={isOnline}
              activeTrackId={activeTrack?.id || null}
              isPlaying={isPlaying}
              isRecording={recorder.isRecording}
              recordedTitleKeys={recordedTitleKeys}
              onPlayTrack={handlePlayFromList}
              onRecordTrack={(t, list) => void handleRecordAndPlay(t, list)}
              onQuickDownloadYouTube={handleQuickDownloadYouTube}
              onStopRecording={recorder.stop}
              onAddToPlaylist={setPickerTrack}
              onOpenDownloads={() => setView('downloads')}
            />
          )}

          {view === 'downloads' && (
            <DownloadsView
              tracks={savedTracks}
              storageInfo={storageInfo}
              importing={importing}
              activeTrackId={activeTrack?.id || null}
              isPlaying={isPlaying}
              onImportFiles={(files) => void handleImportFiles(files)}
              onPlayTrack={handlePlayFromList}
              onPlayNext={handlePlayNext}
              onExportFile={(t) => void handleExportFile(t)}
              onEditTrack={setEditingTrack}
              onTrimTrack={(t) => void handleOpenTrimForTrack(t)}
              onRemoveTrack={(t) => void handleRemoveTrack(t)}
              onAddToPlaylist={setPickerTrack}
              onOpenTransfer={() => setTransferOpen(true)}
              onBrowseFreeDownloads={() => {
                setSourceTab('catalog');
                setDownloadableOnly(true);
                setView('listen');
              }}
            />
          )}

          {view === 'playlists' && (
            <PlaylistsView
              playlists={playlists}
              allTracksMap={allTracksMap}
              selectedPlaylistId={selectedPlaylistId}
              activeTrackId={activeTrack?.id || null}
              isPlaying={isPlaying}
              onSelectPlaylist={setSelectedPlaylistId}
              onCreatePlaylist={handleCreatePlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onRemoveTrackFromPlaylist={handleRemoveFromPlaylist}
              onReorderPlaylist={handleReorderPlaylist}
              onPlayTrack={handlePlayFromList}
              onPlayNext={handlePlayNext}
              onEditTrack={setEditingTrack}
              onAddToPlaylist={setPickerTrack}
            />
          )}

          {view === 'record' && (
            <RecordView
              status={recorder.status}
              mode={recorder.mode}
              quality={recorder.quality}
              streamArmed={recorder.streamArmed}
              streamInfo={recorder.streamInfo}
              elapsedSeconds={recorder.elapsedSeconds}
              estimatedBytes={recorder.estimatedBytes}
              level={recorder.level}
              errorMessage={recorder.errorMessage}
              isDesktop={recorder.isDesktop}
              isFirefoxDesktop={recorder.isFirefoxDesktop}
              isLinuxDesktop={recorder.isLinuxDesktop}
              tabCaptureSupported={recorder.tabCaptureSupported}
              micSupported={recorder.micSupported}
              audioInputs={recorder.audioInputs}
              selectedDeviceId={recorder.selectedDeviceId}
              selectedInputIsLoopback={recorder.selectedInputIsLoopback}
              activeTrack={activeTrack}
              isPlaying={isPlaying}
              autoTrimSilence={recorder.autoTrimSilence}
              reviewBeforeSave={reviewBeforeSave}
              autoRecordOnPlay={autoRecordOnPlay}
              autoDownloadOnSave={autoDownloadOnSave}
              autoSaveCatalogOnEnd={autoSaveCatalogOnEnd}
              lastSavedRecording={lastSavedRecording}
              recordings={recordings}
              downloadingIds={downloadingIds}
              onModeChange={recorder.setMode}
              onQualityChange={recorder.setQuality}
              onSelectDeviceId={recorder.setSelectedDeviceId}
              onRefreshDevices={() => void recorder.refreshAudioInputs()}
              onReleaseStream={recorder.releaseStreams}
              onStart={() =>
                void recorder.start(
                  undefined,
                  activeTrack
                    ? {
                        title: activeTrack.title,
                        artist: activeTrack.artist,
                        artworkUrl: activeTrack.artworkUrl,
                      }
                    : null
                )
              }
              onStop={recorder.stop}
              onClearError={recorder.clearError}
              onToggleAutoTrimSilence={() =>
                recorder.setAutoTrimSilence(!recorder.autoTrimSilence)
              }
              onToggleReviewBeforeSave={handleToggleReviewBeforeSave}
              onToggleAutoRecordOnPlay={handleToggleAutoRecordOnPlay}
              onToggleAutoDownloadOnSave={handleToggleAutoDownloadOnSave}
              onToggleAutoSaveCatalog={handleToggleAutoSaveCatalog}
              onPlayTrack={handlePlayFromList}
              onPlayNext={handlePlayNext}
              onExportFile={(t) => void handleExportFile(t)}
              onEditTrack={setEditingTrack}
              onTrimTrack={(t) => void handleOpenTrimForTrack(t)}
              onRemoveTrack={(t) => void handleRemoveTrack(t)}
              onAddToPlaylist={setPickerTrack}
              onOpenDownloads={() => setView('downloads')}
            />
          )}
        </main>

        {/* Desktop Permanent Right-Hand Now Playing Stage */}
        <PlayerStage
          mode="desktop-panel"
          track={activeTrack}
          queue={queue}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          muted={muted}
          shuffle={shuffle}
          repeat={repeat}
          isSaved={activeTrack ? savedIds.has(activeTrack.id) : false}
          isDownloading={activeTrack ? downloadingIds.has(activeTrack.id) : false}
          isRecording={recorder.isRecording}
          eqEnabled={audioEffects.eqEnabled}
          eqPreset={audioEffects.eqPreset}
          eqBands={audioEffects.eqBands}
          bassBoost={audioEffects.bassBoost}
          playbackRate={audioEffects.playbackRate}
          preservePitch={audioEffects.preservePitch}
          sleepMode={audioEffects.sleepMode}
          sleepRemainingSeconds={audioEffects.sleepRemainingSeconds}
          onEqEnabledChange={audioEffects.setEqEnabled}
          onEqPresetSelect={audioEffects.selectEqPreset}
          onEqBandChange={audioEffects.setEqBand}
          onBassBoostChange={audioEffects.setBassBoost}
          onPlaybackRateChange={audioEffects.setPlaybackRate}
          onPreservePitchChange={audioEffects.setPreservePitch}
          onSleepModeChange={audioEffects.setSleepMode}
          onPlayToggle={handlePlayToggle}
          onPlayFromQueue={switchToTrack}
          onRemoveFromQueue={handleRemoveFromQueue}
          onReorderQueue={handleReorderQueue}
          onPrev={handlePrev}
          onNext={handleNext}
          onSeek={handleSeek}
          onVolumeChange={(v) => {
            setVolume(v);
            if (v > 0 && muted) setMuted(false);
          }}
          onMuteToggle={() => setMuted((m) => !m)}
          onShuffleToggle={() => setShuffle((s) => !s)}
          onRepeatCycle={handleRepeatCycle}
          onDownload={(t) => void handleDownloadTrack(t)}
          onExportFile={(t) => void handleExportFile(t)}
          onEditTrack={setEditingTrack}
          onSaveYouTube={(t) => void handleToggleSaveYouTube(t)}
          onRecordFromStart={(t) => void handleRecordAndPlay(t)}
          onStopRecording={recorder.stop}
          onOpenPocketMode={() => setPocketModeOpen(true)}
        />
      </div>

      {/* Mobile Slim Mini-Player (58px) above safe-area-padded 52px nav */}
      <div className="fixed bottom-[calc(52px+env(safe-area-inset-bottom,0px))] left-0 right-0 z-30 h-[58px] border-t border-white/15 bg-[#101016]/95 backdrop-blur-md lg:hidden">
        <div className="h-[3px] w-full bg-white/10" aria-hidden="true">
          <div className="h-full bg-rose-400 transition-all duration-150" style={{width: `${mobilePct}%`}} />
        </div>
        <div className="flex h-[55px] items-center justify-between gap-2 px-3">
          <button
            type="button"
            onClick={() => activeTrack && setMobilePlayerOpen(true)}
            disabled={!activeTrack}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            {activeTrack ? (
              <CoverArt
                trackId={activeTrack.id}
                src={activeTrack.artworkUrl}
                alt={activeTrack.title}
                preferOfflineBlob={activeTrack.isOfflineCached}
                className="h-10 w-10 rounded-lg"
              />
            ) : (
              <div className="h-10 w-10 shrink-0 rounded-lg bg-white/10" />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#FAFAFA]">
                {activeTrack ? activeTrack.title : 'Nothing playing'}
              </p>
              <p className="truncate text-xs text-zinc-300">
                {activeTrack ? activeTrack.artist : 'Search YouTube or Catalog'}
              </p>
            </div>
          </button>
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={handlePlayToggle}
              disabled={!activeTrack}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[#FAFAFA] hover:bg-white/10 disabled:opacity-45"
            >
              {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 translate-x-0.5 fill-current" />}
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={!activeTrack}
              aria-label="Next track"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-200 hover:bg-white/10 disabled:opacity-45"
            >
              <SkipForward className="h-5 w-5 fill-current" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile 4-Tab Bottom Bar (52px + bottom safe area for Android 3-button / gesture nav) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 grid min-h-[52px] grid-cols-4 border-t border-white/15 bg-[#0C0C11]/95 pb-safe backdrop-blur-md lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id);
                if (item.id === 'playlists') setSelectedPlaylistId(null);
              }}
              className={`relative flex h-[52px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                active ? 'text-rose-300' : 'text-zinc-300 hover:text-white'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-4 right-4 h-[2px] rounded-full bg-rose-400"
                />
              )}
              <span className="relative">
                <Icon className="h-5 w-5" />
                {item.id === 'record' && recorder.isRecording && (
                  <span className="absolute -right-1.5 -top-0.5 h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                )}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Full-Screen Now Playing Sheet */}
      <PlayerStage
        mode="mobile-sheet"
        open={mobilePlayerOpen}
        track={activeTrack}
        queue={queue}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        isSaved={activeTrack ? savedIds.has(activeTrack.id) : false}
        isDownloading={activeTrack ? downloadingIds.has(activeTrack.id) : false}
        isRecording={recorder.isRecording}
        eqEnabled={audioEffects.eqEnabled}
        eqPreset={audioEffects.eqPreset}
        eqBands={audioEffects.eqBands}
        bassBoost={audioEffects.bassBoost}
        playbackRate={audioEffects.playbackRate}
        preservePitch={audioEffects.preservePitch}
        sleepMode={audioEffects.sleepMode}
        sleepRemainingSeconds={audioEffects.sleepRemainingSeconds}
        onEqEnabledChange={audioEffects.setEqEnabled}
        onEqPresetSelect={audioEffects.selectEqPreset}
        onEqBandChange={audioEffects.setEqBand}
        onBassBoostChange={audioEffects.setBassBoost}
        onPlaybackRateChange={audioEffects.setPlaybackRate}
        onPreservePitchChange={audioEffects.setPreservePitch}
        onSleepModeChange={audioEffects.setSleepMode}
        onClose={() => setMobilePlayerOpen(false)}
        onPlayToggle={handlePlayToggle}
        onPlayFromQueue={switchToTrack}
        onRemoveFromQueue={handleRemoveFromQueue}
        onReorderQueue={handleReorderQueue}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onVolumeChange={(v) => {
          setVolume(v);
          if (v > 0 && muted) setMuted(false);
        }}
        onMuteToggle={() => setMuted((m) => !m)}
        onShuffleToggle={() => setShuffle((s) => !s)}
        onRepeatCycle={handleRepeatCycle}
        onDownload={(t) => void handleDownloadTrack(t)}
        onExportFile={(t) => void handleExportFile(t)}
        onEditTrack={setEditingTrack}
        onSaveYouTube={(t) => void handleToggleSaveYouTube(t)}
        onRecordFromStart={(t) => void handleRecordAndPlay(t)}
        onStopRecording={recorder.stop}
        onOpenPocketMode={() => {
          setMobilePlayerOpen(false);
          setPocketModeOpen(true);
        }}
      />

      {/* OLED Pure-Black Wake Lock Pocket Mode */}
      <PocketModeOverlay
        open={pocketModeOpen}
        track={activeTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        sleepLabel={
          audioEffects.sleepMode === 'track'
            ? 'End'
            : audioEffects.sleepRemainingSeconds > 0
              ? formatDuration(audioEffects.sleepRemainingSeconds)
              : null
        }
        playbackRate={audioEffects.playbackRate}
        onPlayToggle={handlePlayToggle}
        onPrev={handlePrev}
        onNext={handleNext}
        onClose={() => setPocketModeOpen(false)}
      />

      {/* Playlist Picker Modal */}
      <PlaylistPickerModal
        track={pickerTrack}
        playlists={playlists}
        onClose={() => setPickerTrack(null)}
        onToggleTrack={handleToggleTrackInPlaylist}
        onCreateAndAdd={handleCreatePlaylistAndAdd}
      />

      {/* Track Metadata & Cover Art Editor */}
      <TrackEditModal
        track={editingTrack}
        onClose={() => setEditingTrack(null)}
        onSave={handleSaveEditedTrack}
      />

      {/* Waveform Trimmer Modal */}
      <WaveformTrimModal
        target={trimTarget}
        onClose={() => setTrimTarget(null)}
        onSave={async (result) => {
          if (!trimTarget) return;
          await persistRecordingTrack(
            result.blob,
            result.durationSeconds,
            result.title,
            result.artist,
            trimTarget.artworkUrl,
            trimTarget.existingTrackId,
            trimTarget.mode === 'new-recording' && autoDownloadOnSaveRef.current
          );
        }}
      />

      {/* Peer-to-Peer 6-digit Phone <-> Linux Mint Transfer Modal */}
      <TransferModal
        open={transferOpen}
        initialCode={transferInitialCode}
        offlineTracks={savedTracks.filter((t) => t.isOfflineCached && (t.source === 'local' || t.source === 'audius'))}
        onClose={() => setTransferOpen(false)}
        onReceiveTrack={handleReceiveTransferTrack}
        onToast={pushToast}
      />

      {/* YouTube Download Options Sheet (mobile / browsers without tab capture) */}
      <YouTubeDownloadSheet
        track={ytDownloadTrack}
        isSaved={ytDownloadTrack ? savedIds.has(ytDownloadTrack.id) : false}
        onClose={() => setYtDownloadTrack(null)}
        onSendToDesktop={(t) => void handleSendToDesktop(t)}
        onCopyDesktopLink={(t) => void handleCopyDesktopLink(t)}
        onSearchOpenCatalog={handleSearchOpenCatalogFromYT}
        onRecordFromStart={(t) => void handleRecordAndPlay(t)}
        onImportAudioFile={() => quickImportInputRef.current?.click()}
        onToggleSaveYouTube={(t) => void handleToggleSaveYouTube(t)}
      />

      {/* Hidden quick-import file input for YouTube download sheet */}
      <input
        ref={quickImportInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg,.aac,.opus"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleImportFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-[118px] right-4 z-[60] flex flex-col gap-2 lg:bottom-6 lg:right-6"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${
                toast.variant === 'error'
                  ? 'border-rose-500/35 bg-[#1b0e12]/95 text-rose-200'
                  : toast.variant === 'success'
                    ? 'border-emerald-500/35 bg-[#0c1914]/95 text-emerald-200'
                    : 'border-white/10 bg-[#16161C]/95 text-zinc-100'
              }`}
            >
              {toast.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
