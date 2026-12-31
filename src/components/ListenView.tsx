import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CircleDot,
  Clock,
  Download,
  ListPlus,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import {DISCOVER_GENRES, formatDuration} from '../lib/constants';
import type {SearchHistoryItem} from '../lib/searchHistory';
import type {Track} from '../types/music';
import {CoverArt} from './CoverArt';

interface ListenViewProps {
  sourceTab: 'youtube' | 'catalog';
  onSourceTabChange: (tab: 'youtube' | 'catalog') => void;
  // Accessibility
  easyView: boolean;
  onToggleEasyView: () => void;
  // Search history & recent tracks
  searchHistory: SearchHistoryItem[];
  recentTracks: Track[];
  onRunHistoryItem: (item: SearchHistoryItem) => void;
  onRemoveHistoryItem: (item: SearchHistoryItem) => void;
  onClearSearchHistory: () => void;
  onRemoveRecentTrack: (trackId: string) => void;
  onClearRecentTracks: () => void;
  onResetYouTubeResults: () => void;
  // YouTube props
  ytQuery: string;
  ytResults: Track[];
  ytSearching: boolean;
  ytError: string | null;
  ytNeedsServer?: boolean;
  serverUrl?: string;
  onSaveServerUrl?: (url: string) => void;
  onYtQueryChange: (q: string) => void;
  onYtSearchSubmit: (q: string) => Promise<void>;
  onSaveYouTubeUrl: (url: string) => Promise<void>;
  onSaveYouTubeTrack: (track: Track) => Promise<void>;
  onDeleteSavedYouTube: (track: Track) => void;
  savedIds: Set<string>;
  // Open catalog props
  catalogTracks: Track[];
  catalogQuery: string;
  catalogGenre: string;
  catalogLoading: boolean;
  catalogError: string | null;
  onCatalogQueryChange: (q: string) => void;
  onCatalogGenreChange: (genre: string) => void;
  onCatalogRetry: () => void;
  onDownload: (track: Track) => void;
  onExportFile: (track: Track) => void;
  downloadableOnly: boolean;
  onToggleDownloadableOnly: () => void;
  downloadingIds: Set<string>;
  // Shared
  isOnline: boolean;
  activeTrackId: string | null;
  isPlaying: boolean;
  isRecording: boolean;
  recordedTitleKeys: Set<string>;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onRecordTrack: (track: Track, list: Track[]) => void;
  onQuickDownloadYouTube: (track: Track, list: Track[]) => void;
  onStopRecording: () => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenDownloads: () => void;
}

const QUICK_ARTISTS = [
  'Sticky Fingers',
  'Tame Impala',
  'Khruangbin',
  'Arctic Monkeys',
  'Lofi Beats',
  'Acoustic Chill',
];

function looksLikeYouTubeUrl(val: string): boolean {
  const lower = val.trim().toLowerCase();
  return (
    lower.includes('youtube.com/') ||
    lower.includes('youtu.be/') ||
    lower.includes('music.youtube.com/')
  );
}

export function ListenView({
  sourceTab,
  onSourceTabChange,
  easyView,
  onToggleEasyView,
  searchHistory,
  recentTracks,
  onRunHistoryItem,
  onRemoveHistoryItem,
  onClearSearchHistory,
  onRemoveRecentTrack,
  onClearRecentTracks,
  onResetYouTubeResults,
  ytQuery,
  ytResults,
  ytSearching,
  ytError,
  ytNeedsServer,
  serverUrl = '',
  onSaveServerUrl,
  onYtQueryChange,
  onYtSearchSubmit,
  onSaveYouTubeUrl,
  onSaveYouTubeTrack,
  onDeleteSavedYouTube,
  savedIds,
  catalogTracks,
  catalogQuery,
  catalogGenre,
  catalogLoading,
  catalogError,
  onCatalogQueryChange,
  onCatalogGenreChange,
  onCatalogRetry,
  onDownload,
  onExportFile,
  downloadableOnly,
  onToggleDownloadableOnly,
  downloadingIds,
  isOnline,
  activeTrackId,
  isPlaying,
  isRecording,
  recordedTitleKeys,
  onPlayTrack,
  onRecordTrack,
  onQuickDownloadYouTube,
  onStopRecording,
  onAddToPlaylist,
  onOpenDownloads,
}: ListenViewProps) {
  const [serverDraft, setServerDraft] = useState(serverUrl);
  const currentQuery = sourceTab === 'youtube' ? ytQuery : catalogQuery;
  const setCurrentQuery = sourceTab === 'youtube' ? onYtQueryChange : onCatalogQueryChange;

  const filteredCatalog = downloadableOnly
    ? catalogTracks.filter((t) => t.isDownloadable)
    : catalogTracks;
  const downloadableCount = catalogTracks.filter((t) => t.isDownloadable).length;

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = currentQuery.trim();
    if (!trimmed) return;
    if (sourceTab === 'youtube') {
      if (looksLikeYouTubeUrl(trimmed)) {
        void onSaveYouTubeUrl(trimmed).then(() => onYtQueryChange(''));
      } else {
        void onYtSearchSubmit(trimmed);
      }
    }
  };

  const handleQuickArtist = (artist: string) => {
    onSourceTabChange('youtube');
    onYtQueryChange(artist);
    void onYtSearchSubmit(artist);
  };

  const tracks = sourceTab === 'youtube' ? ytResults : filteredCatalog;
  const isLoading = sourceTab === 'youtube' ? ytSearching : catalogLoading;
  const error = sourceTab === 'youtube' ? ytError : catalogError;
  const tabHistory = searchHistory.filter((item) => item.source === sourceTab);
  const recentTabTracks =
    sourceTab === 'youtube'
      ? recentTracks.filter((t) => t.source === 'youtube')
      : recentTracks.filter((t) => t.source === 'audius');

  const renderTrackRow = (track: Track, list: Track[], showRemoveRecent = false) => {
    const active = activeTrackId === track.id;
    const isSaved = savedIds.has(track.id);
    const isDownloading = downloadingIds.has(track.id);
    const hasOfflineCopy = recordedTitleKeys.has(track.title.trim().toLowerCase());

    return (
      <div
        key={`${showRemoveRecent ? 'recent_' : ''}${track.id}`}
        className={`group flex min-h-[76px] items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors sm:gap-4 sm:px-3 ${
          active
            ? 'border border-rose-500/45 bg-rose-500/[0.1]'
            : 'border border-transparent hover:bg-white/[0.06]'
        }`}
      >
        <button
          type="button"
          onClick={() => onPlayTrack(track, list)}
          aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
        >
          <CoverArt
            trackId={track.id}
            src={track.artworkUrl}
            alt={track.title}
            preferOfflineBlob={track.isOfflineCached}
            className="h-14 w-14 rounded-xl"
          />
          <span
            className={`absolute inset-0 flex items-center justify-center rounded-xl bg-black/55 transition-opacity ${
              active
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
          >
            {active && isPlaying ? (
              <Pause className="h-5 w-5 fill-rose-300 text-rose-300" />
            ) : (
              <Play className="h-5 w-5 translate-x-0.5 fill-white text-white" />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onPlayTrack(track, list)}
          className="min-w-0 flex-1 text-left focus-visible:outline-none"
        >
          <p
            className={`truncate text-base font-semibold leading-snug ${
              active ? 'text-rose-300' : 'text-[#FAFAFA]'
            }`}
          >
            {track.title}
          </p>
          <p className="mt-0.5 truncate text-sm text-zinc-300">
            <span>{track.artist}</span>
            <span aria-hidden="true" className="mx-1.5 text-zinc-500">
              ·
            </span>
            <span
              className={
                active && isPlaying
                  ? 'font-semibold text-rose-300'
                  : track.isOfflineCached || hasOfflineCopy
                    ? 'font-medium text-emerald-300'
                    : 'text-zinc-300'
              }
            >
              {active && isPlaying
                ? 'Playing'
                : track.isOfflineCached || hasOfflineCopy
                  ? 'Saved offline'
                  : track.source === 'youtube'
                    ? 'Audio only'
                    : track.isDownloadable
                      ? 'Free download'
                      : track.genre}
            </span>
            {track.duration > 0 && (
              <>
                <span aria-hidden="true" className="mx-1.5 hidden text-zinc-500 sm:inline">
                  ·
                </span>
                <span className="hidden font-mono tabular-nums text-zinc-300 sm:inline">
                  {formatDuration(track.duration)}
                </span>
              </>
            )}
          </p>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {!showRemoveRecent && (
            <button
              type="button"
              onClick={() =>
                active && isRecording ? onStopRecording() : onRecordTrack(track, list)
              }
              title={
                active && isRecording
                  ? 'Stop & save recording offline'
                  : 'Record from start (0:00) and play'
              }
              aria-label={
                active && isRecording
                  ? `Stop recording ${track.title}`
                  : `Record ${track.title} from start`
              }
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
                active && isRecording
                  ? 'border-rose-400/60 bg-rose-500/25 text-rose-200 hover:bg-rose-500/35'
                  : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:border-rose-400/50 hover:bg-white/10 hover:text-rose-300'
              }`}
            >
              {active && isRecording ? (
                <Square className="h-4 w-4 fill-current" />
              ) : (
                <CircleDot className="h-5 w-5" />
              )}
            </button>
          )}

          {track.source === 'youtube' ? (
            <>
              <button
                type="button"
                onClick={() => onQuickDownloadYouTube(track, list)}
                title={
                  hasOfflineCopy
                    ? 'Download saved audio file to device'
                    : 'Save offline & download audio file'
                }
                aria-label={
                  hasOfflineCopy
                    ? `Download saved audio file for ${track.title}`
                    : `Save or download ${track.title}`
                }
                className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
                  hasOfflineCopy
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'border-white/10 bg-white/[0.04] text-zinc-100 hover:border-emerald-400/50 hover:bg-white/10 hover:text-emerald-300'
                }`}
              >
                <Download className="h-5 w-5" />
              </button>

              {!showRemoveRecent && (
                <button
                  type="button"
                  onClick={() =>
                    isSaved ? onDeleteSavedYouTube(track) : void onSaveYouTubeTrack(track)
                  }
                  title={isSaved ? 'Remove saved YouTube link' : 'Bookmark YouTube link'}
                  aria-label={isSaved ? `Unsave ${track.title}` : `Save ${track.title}`}
                  className={`hidden h-11 w-11 items-center justify-center rounded-xl border transition-colors sm:flex ${
                    isSaved
                      ? 'border-rose-400/50 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                      : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {isSaved ? (
                    <BookmarkCheck className="h-5 w-5" />
                  ) : (
                    <Bookmark className="h-5 w-5" />
                  )}
                </button>
              )}
            </>
          ) : track.isOfflineCached ? (
            <button
              type="button"
              onClick={() => onExportFile(track)}
              title="Download audio file to device"
              aria-label={`Download ${track.title} audio file`}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-500/15 text-emerald-300 transition-colors hover:bg-emerald-500/25"
            >
              <Download className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isDownloading || !track.isDownloadable}
              onClick={() => onDownload(track)}
              title={
                track.isDownloadable ? 'Save offline to device' : 'Downloads disabled by artist'
              }
              aria-label={`Download ${track.title}`}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
                track.isDownloadable
                  ? 'border-white/10 bg-white/[0.04] text-zinc-100 hover:border-emerald-400/50 hover:bg-white/10 hover:text-emerald-300'
                  : 'cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-zinc-600'
              }`}
            >
              {isDownloading ? (
                <Loader2 className="h-5 w-5 animate-spin text-rose-400" />
              ) : (
                <Download className="h-5 w-5" />
              )}
            </button>
          )}

          {showRemoveRecent ? (
            <button
              type="button"
              onClick={() => onRemoveRecentTrack(track.id)}
              aria-label={`Remove ${track.title} from recent songs`}
              title="Remove from recent"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onAddToPlaylist(track)}
              aria-label={`Add ${track.title} to playlist`}
              title="Add to playlist"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/10 hover:text-white"
            >
              <ListPlus className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + Large Text Accessibility Toggle */}
      <section className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[#FAFAFA] sm:text-3xl">
              Listen
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-zinc-300 sm:text-base">
              {sourceTab === 'youtube'
                ? 'Search any song or paste a YouTube link. Audio only — no video.'
                : 'Stream ad-free music and download songs for offline listening.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleEasyView}
            aria-pressed={easyView}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              easyView
                ? 'border-white bg-[#FAFAFA] text-[#050507]'
                : 'border-white/20 bg-[#14141A] text-zinc-100 hover:bg-white/10'
            }`}
          >
            <Type className="h-4 w-4 shrink-0" />
            <span>{easyView ? 'Large On' : 'Large Text'}</span>
          </button>
        </div>

        {/* High-Contrast Search Bar */}
        <form onSubmit={handleFormSubmit} className="flex items-stretch gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-200"
              aria-hidden="true"
            />
            <input
              type="search"
              value={currentQuery}
              onChange={(e) => setCurrentQuery(e.target.value)}
              placeholder={
                sourceTab === 'youtube'
                  ? 'Search song or artist...'
                  : 'Search catalog songs...'
              }
              aria-label="Search music"
              className="min-h-[56px] w-full rounded-2xl border-2 border-white/20 bg-[#121218] pl-12 pr-12 text-base font-medium text-[#FAFAFA] placeholder:text-zinc-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-400/35"
            />
            {currentQuery && (
              <button
                type="button"
                onClick={() => setCurrentQuery('')}
                aria-label="Clear search text"
                className="absolute right-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-zinc-200 hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {sourceTab === 'youtube' && (
            <button
              type="submit"
              disabled={ytSearching || !ytQuery.trim()}
              className="inline-flex min-h-[56px] min-w-[100px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#FAFAFA] px-5 text-base font-bold text-[#050507] transition-colors hover:bg-white disabled:bg-zinc-300 disabled:text-zinc-800 whitespace-nowrap"
            >
              {ytSearching ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Search'}
            </button>
          )}
        </form>

        {/* Bold Full-Width Source Switch */}
        <div
          className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/15 bg-[#111117] p-1.5"
          role="tablist"
          aria-label="Music source"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'youtube'}
            onClick={() => onSourceTabChange('youtube')}
            className={`min-h-[48px] rounded-xl px-4 text-sm font-bold transition-colors whitespace-nowrap sm:text-base ${
              sourceTab === 'youtube'
                ? 'bg-[#FAFAFA] text-[#050507]'
                : 'text-zinc-200 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            YouTube Audio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'catalog'}
            onClick={() => onSourceTabChange('catalog')}
            className={`min-h-[48px] rounded-xl px-4 text-sm font-bold transition-colors whitespace-nowrap sm:text-base ${
              sourceTab === 'catalog'
                ? 'bg-[#FAFAFA] text-[#050507]'
                : 'text-zinc-200 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            Open Catalog
          </button>
        </div>

        {/* Source-Specific Controls */}
        {sourceTab === 'catalog' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={onToggleDownloadableOnly}
                aria-pressed={downloadableOnly}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors whitespace-nowrap ${
                  downloadableOnly
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/20 bg-[#121218] text-zinc-100 hover:bg-white/10'
                }`}
              >
                <Download className="h-4 w-4" />
                <span>
                  Offline-ready{downloadableCount > 0 ? ` (${downloadableCount})` : ''}
                </span>
              </button>
            </div>

            {!catalogQuery && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {DISCOVER_GENRES.map((genre) => {
                  const active = catalogGenre === genre;
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => onCatalogGenreChange(genre)}
                      className={`min-h-[44px] rounded-xl border px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-white bg-[#FAFAFA] text-[#050507]'
                          : 'border-white/15 bg-[#121218] text-zinc-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Offline Notice */}
      {!isOnline ? (
        <div className="rounded-2xl border border-white/15 bg-[#121218] p-7 text-center">
          <h2 className="text-xl font-bold text-[#FAFAFA]">You&apos;re offline</h2>
          <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-zinc-200">
            Search needs an internet connection. Your saved songs and recordings are ready right
            now.
          </p>
          <button
            type="button"
            onClick={onOpenDownloads}
            className="mt-5 min-h-[50px] rounded-xl bg-[#FAFAFA] px-6 text-base font-bold text-[#050507] hover:bg-white"
          >
            Open Downloads
          </button>
        </div>
      ) : error ? (
        <div className="space-y-4 rounded-2xl border border-rose-400/40 bg-rose-500/[0.1] p-5">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-300" />
              <p className="text-base font-medium leading-relaxed text-zinc-100">{error}</p>
            </div>
            {sourceTab === 'catalog' && (
              <button
                type="button"
                onClick={onCatalogRetry}
                className="inline-flex min-h-[46px] shrink-0 items-center gap-2 rounded-xl bg-[#FAFAFA] px-5 text-sm font-bold text-[#050507] hover:bg-white"
              >
                <RefreshCw className="h-4 w-4" />
                Retry
              </button>
            )}
          </div>

          {sourceTab === 'youtube' && ytNeedsServer && (
            <div className="space-y-3 border-t border-white/15 pt-4">
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onSourceTabChange('catalog')}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#FAFAFA] px-5 text-sm font-bold text-[#050507] hover:bg-white whitespace-nowrap"
                >
                  Browse Free Open Catalog
                </button>
              </div>
              {onSaveServerUrl && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveServerUrl(serverDraft);
                    if (ytQuery.trim()) void onYtSearchSubmit(ytQuery.trim());
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="url"
                    value={serverDraft}
                    onChange={(e) => setServerDraft(e.target.value)}
                    placeholder="https://your-noctune-server.example.com"
                    aria-label="Noctune server URL"
                    className="min-h-[46px] flex-1 rounded-xl border border-white/20 bg-[#0C0C11] px-4 text-sm text-[#FAFAFA] placeholder:text-zinc-400 focus:border-rose-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[46px] shrink-0 rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-bold text-[#FAFAFA] hover:bg-white/20 whitespace-nowrap"
                  >
                    Save Server
                  </button>
                </form>
              )}
              <p className="text-xs leading-relaxed text-zinc-300">
                Pasting a direct YouTube link (youtube.com / youtu.be) also works right in the
                search bar without a server.
              </p>
            </div>
          )}
        </div>
      ) : isLoading ? (
        <div className="space-y-2">
          {Array.from({length: 6}).map((_, i) => (
            <div key={i} className="flex h-[76px] items-center gap-3.5 px-3">
              <div className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-white/[0.1]" />
              <div className="flex-1 space-y-2.5">
                <div className="h-4 w-52 animate-pulse rounded bg-white/[0.12]" />
                <div className="h-3.5 w-32 animate-pulse rounded bg-white/[0.08]" />
              </div>
            </div>
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div className="space-y-8">
          {/* Remembered Searches */}
          {tabHistory.length > 0 && (
            <section className="space-y-3" aria-label="Recent searches">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-[#FAFAFA]">Recent searches</h2>
                <button
                  type="button"
                  onClick={onClearSearchHistory}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-zinc-300 hover:bg-white/10 hover:text-white"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Clear</span>
                </button>
              </div>

              <div className="divide-y divide-white/10 border-t border-b border-white/10">
                {tabHistory.map((item) => (
                  <div
                    key={`${item.source}_${item.query}`}
                    className="flex min-h-[56px] items-center gap-2 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => onRunHistoryItem(item)}
                      className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3.5 rounded-xl px-2 text-left transition-colors hover:bg-white/[0.07]"
                    >
                      <Clock className="h-5 w-5 shrink-0 text-zinc-300" aria-hidden="true" />
                      <span className="truncate text-base font-medium text-[#FAFAFA]">
                        {item.query}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveHistoryItem(item)}
                      aria-label={`Remove "${item.query}" from recent searches`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recently Played from Search */}
          {recentTabTracks.length > 0 && (
            <section className="space-y-3" aria-label="Recently played songs">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-[#FAFAFA]">Recently played</h2>
                <button
                  type="button"
                  onClick={onClearRecentTracks}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-zinc-300 hover:bg-white/10 hover:text-white"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Clear</span>
                </button>
              </div>
              <div className="space-y-1">
                {recentTabTracks.map((track) => renderTrackRow(track, recentTabTracks, true))}
              </div>
            </section>
          )}

          {/* Clean Balanced Quick Picks (no orphan button, no heavy bordered box) */}
          {sourceTab === 'youtube' ? (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-[#FAFAFA]">
                {tabHistory.length > 0 || recentTabTracks.length > 0
                  ? 'Try searching'
                  : 'Quick picks'}
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {QUICK_ARTISTS.map((artist) => (
                  <button
                    key={artist}
                    type="button"
                    onClick={() => handleQuickArtist(artist)}
                    className="flex min-h-[54px] items-center justify-center rounded-2xl border border-white/15 bg-[#14141B] px-4 text-center text-base font-semibold text-[#FAFAFA] transition-colors hover:border-white/35 hover:bg-[#1E1E28]"
                  >
                    <span className="truncate">{artist}</span>
                  </button>
                ))}
              </div>
              <p className="pt-1 text-sm leading-relaxed text-zinc-300">
                Tip: Songs you search and play are saved here automatically so you can replay them
                in one tap.
              </p>
            </section>
          ) : (
            <div className="rounded-2xl border border-white/15 bg-[#121218] p-7 text-center">
              <h2 className="text-xl font-bold text-[#FAFAFA]">No matching songs</h2>
              <p className="mt-2 text-base text-zinc-200">
                Try another genre, turn off Offline-ready, or import audio files in Downloads.
              </p>
            </div>
          )}
        </div>
      ) : (
        <section className="space-y-3">
          {/* Results Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              {sourceTab === 'youtube' && (
                <button
                  type="button"
                  onClick={onResetYouTubeResults}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#121218] px-3.5 text-sm font-semibold text-zinc-100 hover:bg-white/10 whitespace-nowrap"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Recent</span>
                </button>
              )}
              <span className="text-sm font-medium text-zinc-200 tabular-nums">
                {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onPlayTrack(tracks[0], tracks)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-rose-500 px-4 text-sm font-bold text-white hover:bg-rose-400 whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Play all</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {tracks.map((track) => renderTrackRow(track, tracks, false))}
          </div>
        </section>
      )}
    </div>
  );
}
