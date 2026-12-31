import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  CircleDot,
  Download,
  ListPlus,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Square,
  X,
} from 'lucide-react';
import type {FormEvent} from 'react';
import {DISCOVER_GENRES, formatDuration} from '../lib/constants';
import type {Track} from '../types/music';
import {CoverArt} from './CoverArt';

interface ListenViewProps {
  sourceTab: 'youtube' | 'catalog';
  onSourceTabChange: (tab: 'youtube' | 'catalog') => void;
  // YouTube props
  ytQuery: string;
  ytResults: Track[];
  ytSearching: boolean;
  ytError: string | null;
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

const QUICK_ARTISTS = ['Sticky Fingers', 'Tame Impala', 'Khruangbin', 'Arctic Monkeys', 'Lofi Beats'];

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
  ytQuery,
  ytResults,
  ytSearching,
  ytError,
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

  return (
    <div className="space-y-6">
      {/* Search-First Command Bar */}
      <section className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            Listen
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {sourceTab === 'youtube'
              ? 'Audio-only YouTube search — no video displayed. Paste any YouTube link or search an artist.'
              : 'Ad-free open-catalog streaming with direct offline downloads and lock-screen playback.'}
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="flex gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={currentQuery}
              onChange={(e) => setCurrentQuery(e.target.value)}
              placeholder={
                sourceTab === 'youtube'
                  ? 'Search Sticky Fingers, songs, or paste a YouTube URL...'
                  : 'Search ad-free catalog artists or tracks...'
              }
              aria-label="Search music"
              className="min-h-[48px] w-full rounded-2xl border border-white/[0.08] bg-[#0E0E12] pl-11 pr-10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
            />
            {currentQuery && (
              <button
                type="button"
                onClick={() => setCurrentQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {sourceTab === 'youtube' && (
            <button
              type="submit"
              disabled={ytSearching || !ytQuery.trim()}
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#FAFAFA] px-5 text-sm font-semibold text-[#050507] transition-colors hover:bg-white disabled:opacity-45 whitespace-nowrap"
            >
              {ytSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Search'}
            </button>
          )}
        </form>

        {/* Source Segmented Switch & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-xl bg-[#0E0E12] p-1 border border-white/[0.06]">
            <button
              type="button"
              onClick={() => onSourceTabChange('youtube')}
              className={`min-h-[36px] rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                sourceTab === 'youtube'
                  ? 'bg-white/[0.12] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              YouTube Audio
            </button>
            <button
              type="button"
              onClick={() => onSourceTabChange('catalog')}
              className={`min-h-[36px] rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap ${
                sourceTab === 'catalog'
                  ? 'bg-white/[0.12] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Open Catalog
            </button>
          </div>

          {sourceTab === 'catalog' ? (
            <button
              type="button"
              onClick={onToggleDownloadableOnly}
              aria-pressed={downloadableOnly}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                downloadableOnly
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/[0.08] bg-[#0E0E12] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Offline-ready{downloadableCount > 0 ? ` (${downloadableCount})` : ''}</span>
            </button>
          ) : (
            tracks.length > 0 && (
              <button
                type="button"
                onClick={() => onPlayTrack(tracks[0], tracks)}
                className="text-xs font-medium text-rose-400 hover:text-rose-300 whitespace-nowrap"
              >
                Play all ({tracks.length})
              </button>
            )
          )}
        </div>

        {/* Genre Bar for Open Catalog */}
        {sourceTab === 'catalog' && !catalogQuery && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {DISCOVER_GENRES.map((genre) => {
              const active = catalogGenre === genre;
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => onCatalogGenreChange(genre)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#FAFAFA] text-[#050507]'
                      : 'bg-[#0E0E12] text-zinc-400 hover:bg-[#16161C] hover:text-zinc-100'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Offline state */}
      {!isOnline ? (
        <div className="rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-8 text-center">
          <h2 className="text-base font-semibold text-zinc-100">You&apos;re offline</h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-zinc-400">
            Streaming search needs a connection. Your downloaded tracks and local audio files are
            ready to play.
          </p>
          <button
            type="button"
            onClick={onOpenDownloads}
            className="mt-5 min-h-[44px] rounded-xl bg-[#FAFAFA] px-5 text-sm font-semibold text-[#050507] hover:bg-white"
          >
            Open Downloads
          </button>
        </div>
      ) : error ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <p className="text-sm text-zinc-300">{error}</p>
          </div>
          {sourceTab === 'catalog' && (
            <button
              type="button"
              onClick={onCatalogRetry}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white/10 px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/15"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          )}
        </div>
      ) : isLoading ? (
        <div className="divide-y divide-white/[0.05]">
          {Array.from({length: 7}).map((_, i) => (
            <div key={i} className="flex h-[68px] items-center gap-3.5 px-2">
              <div className="h-12 w-12 shrink-0 animate-pulse rounded-xl bg-white/[0.05]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-48 animate-pulse rounded bg-white/[0.07]" />
                <div className="h-3 w-28 animate-pulse rounded bg-white/[0.04]" />
              </div>
              <div className="hidden h-3 w-10 animate-pulse rounded bg-white/[0.04] sm:block" />
            </div>
          ))}
        </div>
      ) : tracks.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-8 text-center sm:p-10">
          {sourceTab === 'youtube' ? (
            <>
              <h2 className="text-base font-semibold text-zinc-100">
                Search any artist or song on YouTube
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                Plays audio only with no video frame displayed. Tap Pocket Mode in the player to
                dim your screen while keeping YouTube audio playing.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {QUICK_ARTISTS.map((artist) => (
                  <button
                    key={artist}
                    type="button"
                    onClick={() => handleQuickArtist(artist)}
                    className="min-h-[38px] rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/[0.18] hover:bg-white/[0.08]"
                  >
                    {artist}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 className="text-base font-semibold text-zinc-100">No matching tracks found</h2>
              <p className="mt-1.5 text-xs text-zinc-400">
                Try another genre, disable Offline-ready, or import your own audio in Downloads.
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="divide-y divide-white/[0.05]">
          {tracks.map((track) => {
            const active = activeTrackId === track.id;
            const isSaved = savedIds.has(track.id);
            const isDownloading = downloadingIds.has(track.id);
            const hasOfflineCopy = recordedTitleKeys.has(track.title.trim().toLowerCase());

            return (
              <div
                key={track.id}
                className={`group flex min-h-[68px] items-center gap-3 rounded-xl px-2 py-2 transition-colors sm:gap-3.5 ${
                  active ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onPlayTrack(track, tracks)}
                  aria-label={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                  className="relative flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <CoverArt
                    trackId={track.id}
                    src={track.artworkUrl}
                    alt={track.title}
                    preferOfflineBlob={track.isOfflineCached}
                    className="h-12 w-12 rounded-xl"
                  />
                  <span
                    className={`absolute inset-0 flex items-center justify-center rounded-xl bg-black/55 transition-opacity ${
                      active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                    }`}
                  >
                    {active && isPlaying ? (
                      <Pause className="h-4 w-4 fill-rose-400 text-rose-400" />
                    ) : (
                      <Play className="h-4 w-4 translate-x-0.5 fill-white text-white" />
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onPlayTrack(track, tracks)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none"
                >
                  <p
                    className={`truncate text-sm font-medium sm:text-[15px] ${
                      active ? 'text-rose-400' : 'text-zinc-100'
                    }`}
                  >
                    {track.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-zinc-400">
                    {track.artist}
                    <span aria-hidden="true" className="mx-1.5 text-zinc-600">
                      ·
                    </span>
                    <span className={track.isOfflineCached ? 'text-emerald-400' : 'text-zinc-500'}>
                      {track.isOfflineCached
                        ? 'Offline'
                        : track.source === 'youtube'
                          ? 'Audio only'
                          : track.isDownloadable
                            ? 'Downloadable'
                            : track.genre}
                    </span>
                  </p>
                </button>

                {track.duration > 0 && (
                  <span className="hidden shrink-0 font-mono text-xs tabular-nums text-zinc-500 sm:inline">
                    {formatDuration(track.duration)}
                  </span>
                )}

                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      active && isRecording ? onStopRecording() : onRecordTrack(track, tracks)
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
                    className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                      active && isRecording
                        ? 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                        : 'text-zinc-400 hover:bg-white/10 hover:text-rose-400'
                    }`}
                  >
                    {active && isRecording ? (
                      <Square className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <CircleDot className="h-4 w-4" />
                    )}
                  </button>

                  {track.source === 'youtube' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onQuickDownloadYouTube(track, tracks)}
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
                        className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                          hasOfflineCopy
                            ? 'text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300'
                            : 'text-zinc-300 hover:bg-white/10 hover:text-emerald-400'
                        }`}
                      >
                        <Download className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          isSaved ? onDeleteSavedYouTube(track) : void onSaveYouTubeTrack(track)
                        }
                        title={isSaved ? 'Remove saved YouTube link' : 'Bookmark YouTube link'}
                        aria-label={isSaved ? `Unsave ${track.title}` : `Save ${track.title}`}
                        className={`hidden h-10 w-10 items-center justify-center rounded-lg transition-colors sm:flex ${
                          isSaved
                            ? 'text-rose-400 hover:bg-white/10'
                            : 'text-zinc-400 hover:bg-white/10 hover:text-zinc-100'
                        }`}
                      >
                        {isSaved ? (
                          <BookmarkCheck className="h-4 w-4" />
                        ) : (
                          <Bookmark className="h-4 w-4" />
                        )}
                      </button>
                    </>
                  ) : track.isOfflineCached ? (
                    <button
                      type="button"
                      onClick={() => onExportFile(track)}
                      title="Download audio file to device"
                      aria-label={`Download ${track.title} audio file`}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-emerald-400 transition-colors hover:bg-emerald-500/10 hover:text-emerald-300"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isDownloading || !track.isDownloadable}
                      onClick={() => onDownload(track)}
                      title={
                        track.isDownloadable
                          ? 'Save offline to device'
                          : 'Downloads disabled by artist'
                      }
                      aria-label={`Download ${track.title}`}
                      className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
                        track.isDownloadable
                          ? 'text-zinc-400 hover:bg-white/10 hover:text-emerald-400'
                          : 'cursor-not-allowed text-zinc-700'
                      }`}
                    >
                      {isDownloading ? (
                        <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onAddToPlaylist(track)}
                    aria-label={`Add ${track.title} to playlist`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
                  >
                    <ListPlus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
