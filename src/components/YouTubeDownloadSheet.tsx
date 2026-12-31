import {
  Bookmark,
  BookmarkCheck,
  CircleDot,
  Copy,
  Monitor,
  Search,
  Share2,
  UploadCloud,
  X,
} from 'lucide-react';
import {useEffect} from 'react';
import type {Track} from '../types/music';
import {CoverArt} from './CoverArt';

interface YouTubeDownloadSheetProps {
  track: Track | null;
  isSaved: boolean;
  onClose: () => void;
  onSendToDesktop: (track: Track) => void;
  onCopyDesktopLink: (track: Track) => void;
  onSearchOpenCatalog: (track: Track) => void;
  onRecordFromStart: (track: Track) => void;
  onImportAudioFile: () => void;
  onToggleSaveYouTube: (track: Track) => void;
}

export function YouTubeDownloadSheet({
  track,
  isSaved,
  onClose,
  onSendToDesktop,
  onCopyDesktopLink,
  onSearchOpenCatalog,
  onRecordFromStart,
  onImportAudioFile,
  onToggleSaveYouTube,
}: YouTubeDownloadSheetProps) {
  useEffect(() => {
    if (!track) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [track, onClose]);

  if (!track) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="yt-download-sheet-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl border border-white/[0.1] bg-[#0E0E12] p-5 pb-7 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        {/* Mobile grab handle */}
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15 sm:hidden"
        />

        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <CoverArt
              trackId={track.id}
              src={track.artworkUrl}
              alt={track.title}
              className="h-12 w-12 shrink-0 rounded-xl"
            />
            <div className="min-w-0">
              <h2
                id="yt-download-sheet-title"
                className="truncate text-sm font-semibold text-zinc-100"
              >
                {track.title}
              </h2>
              <p className="mt-0.5 truncate text-xs text-zinc-400">{track.artist}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-zinc-400">
          Phone browsers can&apos;t open a desktop capture browser or pull audio straight from
          YouTube. Send this song directly to Nocturne&apos;s{' '}
          <span className="text-zinc-200">Desktop Capture Studio</span> on a computer for clean
          320 kbps audio, or use an offline option right here:
        </p>

        <div className="mt-4 space-y-2.5">
          {/* Primary Desktop Capture Studio handoff */}
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={() => onSendToDesktop(track)}
              className="flex min-h-[54px] flex-1 items-center gap-3 rounded-xl bg-[#FAFAFA] px-4 py-3 text-left text-[#050507] transition-colors hover:bg-white"
            >
              <Monitor className="h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold">Open in Desktop Capture Studio</p>
                <p className="text-[11px] text-zinc-600">
                  Works on Firefox (Linux Mint), Chrome, Edge, or Brave
                </p>
              </div>
              <Share2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            </button>

            <button
              type="button"
              onClick={() => onCopyDesktopLink(track)}
              title="Copy Desktop Capture link"
              aria-label="Copy Desktop Capture link"
              className="flex min-h-[54px] w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.06] text-zinc-200 transition-colors hover:bg-white/[0.12]"
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onSearchOpenCatalog(track);
              onClose();
            }}
            className="flex min-h-[50px] w-full items-center gap-3 rounded-xl border border-white/[0.09] bg-white/[0.05] px-4 py-2.5 text-left text-zinc-100 transition-colors hover:bg-white/[0.1]"
          >
            <Search className="h-4 w-4 shrink-0 text-zinc-300" />
            <div className="min-w-0">
              <p className="text-xs font-semibold">Search Open Catalog for free download</p>
              <p className="text-[11px] text-zinc-400">
                Direct original-quality audio if available
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onImportAudioFile();
              onClose();
            }}
            className="flex min-h-[50px] w-full items-center gap-3 rounded-xl border border-white/[0.09] bg-white/[0.05] px-4 py-2.5 text-left text-zinc-100 transition-colors hover:bg-white/[0.1]"
          >
            <UploadCloud className="h-4 w-4 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <p className="text-xs font-semibold">Import audio file I already own</p>
              <p className="text-[11px] text-zinc-400">
                Adds MP3, M4A, WAV, or FLAC straight to Nocturne
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onRecordFromStart(track);
              onClose();
            }}
            className="flex min-h-[50px] w-full items-center gap-3 rounded-xl border border-white/[0.09] bg-white/[0.05] px-4 py-2.5 text-left text-zinc-100 transition-colors hover:bg-white/[0.1]"
          >
            <CircleDot className="h-4 w-4 shrink-0 text-rose-400" />
            <div className="min-w-0">
              <p className="text-xs font-semibold">Record from 0:00 (Microphone)</p>
              <p className="text-[11px] text-zinc-400">
                Quick capture right from your phone speaker
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleSaveYouTube(track);
              onClose();
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.07] px-4 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
          >
            {isSaved ? (
              <>
                <BookmarkCheck className="h-4 w-4 text-rose-400" />
                <span>Saved in YouTube links</span>
              </>
            ) : (
              <>
                <Bookmark className="h-4 w-4" />
                <span>Bookmark YouTube link for later</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
