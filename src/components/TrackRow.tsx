import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  GripVertical,
  ListPlus,
  ListStart,
  Loader2,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Scissors,
  Trash2,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {formatBytes, formatDuration} from '../lib/constants';
import type {Track} from '../types/music';
import {CoverArt} from './CoverArt';

interface TrackRowProps {
  track: Track;
  index?: number;
  isActive: boolean;
  isPlaying: boolean;
  isDownloading: boolean;
  showDragHandle?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onPlayToggle: (track: Track) => void;
  onPlayNext?: (track: Track) => void;
  onDownload?: (track: Track) => void;
  onExportFile?: (track: Track) => void;
  onEditTrack?: (track: Track) => void;
  onTrimTrack?: (track: Track) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRemoveOffline?: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onRemoveFromPlaylist?: (track: Track) => void;
}

export function TrackRow({
  track,
  index,
  isActive,
  isPlaying,
  isDownloading,
  showDragHandle = false,
  canMoveUp = false,
  canMoveDown = false,
  onPlayToggle,
  onPlayNext,
  onDownload,
  onExportFile,
  onEditTrack,
  onTrimTrack,
  onMoveUp,
  onMoveDown,
  onRemoveOffline,
  onAddToPlaylist,
  onRemoveFromPlaylist,
}: TrackRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  const hasMoreActions = Boolean(
    onPlayNext || onEditTrack || (onTrimTrack && track.isOfflineCached) || onMoveUp || onMoveDown || onRemoveOffline || onRemoveFromPlaylist
  );

  return (
    <div
      className={`group relative flex min-h-[64px] items-center gap-2.5 rounded-xl px-2 py-2 transition-colors sm:gap-3 ${
        isActive ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
      }`}
    >
      {showDragHandle && (
        <span
          aria-hidden="true"
          className="hidden shrink-0 cursor-grab text-zinc-600 active:cursor-grabbing group-hover:text-zinc-400 sm:flex"
        >
          <GripVertical className="h-4 w-4" />
        </span>
      )}

      <button
        type="button"
        onClick={() => onPlayToggle(track)}
        aria-label={isActive && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
        className="relative flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
      >
        <CoverArt
          trackId={track.id}
          src={track.artworkUrl}
          alt={track.title}
          preferOfflineBlob={track.isOfflineCached}
          className="h-11 w-11 rounded-xl"
        />
        <span
          className={`absolute inset-0 flex items-center justify-center rounded-xl bg-black/55 transition-opacity ${
            isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
          }`}
        >
          {isActive && isPlaying ? (
            <Pause className="h-4 w-4 fill-rose-400 text-rose-400" />
          ) : (
            <Play className="h-4 w-4 translate-x-0.5 fill-white text-white" />
          )}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onPlayToggle(track)}
        className="min-w-0 flex-1 text-left focus-visible:outline-none"
      >
        <div className="flex items-center gap-2">
          {typeof index === 'number' && (
            <span className="hidden w-5 shrink-0 font-mono text-xs tabular-nums text-zinc-600 sm:inline">
              {String(index + 1).padStart(2, '0')}
            </span>
          )}
          <span
            className={`truncate text-sm font-medium ${
              isActive ? 'text-rose-400' : 'text-zinc-100'
            }`}
          >
            {track.title}
          </span>
        </div>
        <p className="mt-0.5 truncate text-xs text-zinc-400">
          {track.artist}
          <span aria-hidden="true" className="mx-1.5 text-zinc-600">
            ·
          </span>
          <span className={track.isOfflineCached ? 'text-emerald-400' : 'text-zinc-500'}>
            {track.isOfflineCached
              ? `Offline${track.fileSizeBytes ? ` (${formatBytes(track.fileSizeBytes)})` : ''}`
              : track.source === 'youtube'
                ? 'Audio only'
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
        {track.source === 'audius' && onDownload && !track.isOfflineCached && (
          <button
            type="button"
            disabled={isDownloading || !track.isDownloadable}
            onClick={() => onDownload(track)}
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

        {track.isOfflineCached && onExportFile ? (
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
          track.isOfflineCached &&
          track.source === 'audius' && (
            <span className="flex h-10 w-10 items-center justify-center text-emerald-400">
              <Check className="h-4 w-4" />
            </span>
          )
        )}

        <button
          type="button"
          onClick={() => onAddToPlaylist(track)}
          aria-label={`Add ${track.title} to playlist`}
          className="hidden h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-zinc-100 sm:flex"
        >
          <ListPlus className="h-4 w-4" />
        </button>

        {hasMoreActions ? (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={`More options for ${track.title}`}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
            >
              <MoreVertical className="h-4 w-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-11 z-40 w-48 overflow-hidden rounded-xl border border-white/[0.12] bg-[#14141A] py-1 shadow-2xl">
                {onPlayNext && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onPlayNext(track);
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2.5 px-3 text-left text-xs text-zinc-200 hover:bg-white/[0.08]"
                  >
                    <ListStart className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Play Next</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onAddToPlaylist(track);
                  }}
                  className="flex min-h-[38px] w-full items-center gap-2.5 px-3 text-left text-xs text-zinc-200 hover:bg-white/[0.08] sm:hidden"
                >
                  <ListPlus className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Add to Playlist</span>
                </button>
                {onMoveUp && canMoveUp && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onMoveUp();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2.5 px-3 text-left text-xs text-zinc-200 hover:bg-white/[0.08]"
                  >
                    <ArrowUp className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Move Up</span>
                  </button>
                )}
                {onMoveDown && canMoveDown && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onMoveDown();
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2.5 px-3 text-left text-xs text-zinc-200 hover:bg-white/[0.08]"
                  >
                    <ArrowDown className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Move Down</span>
                  </button>
                )}
                {onEditTrack && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEditTrack(track);
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2.5 px-3 text-left text-xs text-zinc-200 hover:bg-white/[0.08]"
                  >
                    <Pencil className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Edit Details</span>
                  </button>
                )}
                {onTrimTrack && track.isOfflineCached && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onTrimTrack(track);
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2.5 px-3 text-left text-xs text-zinc-200 hover:bg-white/[0.08]"
                  >
                    <Scissors className="h-3.5 w-3.5 text-zinc-400" />
                    <span>Trim Clip</span>
                  </button>
                )}
                {(onRemoveOffline || onRemoveFromPlaylist) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (onRemoveFromPlaylist) onRemoveFromPlaylist(track);
                      else onRemoveOffline?.(track);
                    }}
                    className="flex min-h-[38px] w-full items-center gap-2.5 px-3 text-left text-xs text-rose-300 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{onRemoveFromPlaylist ? 'Remove from Playlist' : 'Delete Track'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
