import {
  Download,
  FileAudio,
  HardDrive,
  Smartphone,
  UploadCloud,
} from 'lucide-react';
import {useRef, useState, type DragEvent} from 'react';
import {formatBytes} from '../lib/constants';
import type {StorageEstimateInfo, Track} from '../types/music';
import {TrackRow} from './TrackRow';

interface DownloadsViewProps {
  tracks: Track[];
  storageInfo: StorageEstimateInfo;
  importing: boolean;
  activeTrackId: string | null;
  isPlaying: boolean;
  onImportFiles: (files: FileList | File[]) => void;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onPlayNext: (track: Track) => void;
  onExportFile: (track: Track) => void;
  onEditTrack: (track: Track) => void;
  onTrimTrack: (track: Track) => void;
  onRemoveTrack: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenTransfer: () => void;
  onBrowseFreeDownloads: () => void;
}

export function DownloadsView({
  tracks,
  storageInfo,
  importing,
  activeTrackId,
  isPlaying,
  onImportFiles,
  onPlayTrack,
  onPlayNext,
  onExportFile,
  onEditTrack,
  onTrimTrack,
  onRemoveTrack,
  onAddToPlaylist,
  onOpenTransfer,
  onBrowseFreeDownloads,
}: DownloadsViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [filter, setFilter] = useState<'offline' | 'youtube'>('offline');

  const offlineTracks = tracks.filter((t) => t.source === 'local' || t.isOfflineCached);
  const savedYtTracks = tracks.filter((t) => t.source === 'youtube');
  const visible = filter === 'offline' ? offlineTracks : savedYtTracks;

  const usedPct =
    storageInfo.quotaBytes > 0
      ? Math.min(100, (storageInfo.totalBlobBytes / storageInfo.quotaBytes) * 100)
      : 0;

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) onImportFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            Downloads
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Offline audio files keep playing with zero internet and when your phone screen is locked.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={onOpenTransfer}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/10 bg-[#0E0E12] px-4 text-xs font-medium text-zinc-100 hover:bg-white/[0.08] whitespace-nowrap"
          >
            <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
            <span>Phone ↔ PC</span>
          </button>
          {visible.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayTrack(visible[0], visible)}
              className="min-h-[42px] rounded-xl bg-[#FAFAFA] px-5 text-xs font-semibold text-[#050507] hover:bg-white whitespace-nowrap"
            >
              Play all
            </button>
          )}
        </div>
      </div>

      {/* Compact Importer + Storage Row */}
      <div className="grid gap-3 sm:grid-cols-12">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed p-5 transition-colors sm:col-span-7 sm:flex-row sm:items-center ${
            dragging
              ? 'border-rose-400 bg-rose-500/10'
              : 'border-white/15 bg-[#0E0E12] hover:border-white/25'
          }`}
        >
          <div className="flex items-start gap-3">
            <UploadCloud className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">Import audio files</h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                MP3, WAV, FLAC, M4A, or OGG stored privately offline.
              </p>
            </div>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg,.aac,.opus"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => inputRef.current?.click()}
            className="min-h-[40px] shrink-0 rounded-xl bg-white/10 px-4 text-xs font-medium text-zinc-100 hover:bg-white/15 disabled:opacity-50 whitespace-nowrap"
          >
            {importing ? 'Importing...' : 'Choose Files'}
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-5 sm:col-span-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5" />
              Device storage
            </span>
            <span className="font-mono tabular-nums text-zinc-200">
              {formatBytes(storageInfo.totalBlobBytes)}
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{width: `${Math.max(usedPct > 0 ? 2 : 0, usedPct)}%`}}
            />
          </div>
          <p className="mt-2.5 text-[11px] text-zinc-500">
            {offlineTracks.length} offline · {savedYtTracks.length} saved YouTube links
          </p>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-1 rounded-xl border border-white/[0.06] bg-[#0E0E12] p-1 w-fit">
        <button
          type="button"
          onClick={() => setFilter('offline')}
          className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
            filter === 'offline' ? 'bg-white/[0.12] text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Offline Ready ({offlineTracks.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('youtube')}
          className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
            filter === 'youtube' ? 'bg-white/[0.12] text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Saved YouTube ({savedYtTracks.length})
        </button>
      </div>

      {/* Track List */}
      {visible.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-10 text-center">
          <FileAudio className="mx-auto h-7 w-7 text-zinc-600" />
          <p className="mt-3 text-sm font-medium text-zinc-200">
            {filter === 'offline' ? 'No offline tracks saved yet' : 'No YouTube tracks saved yet'}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500">
            {filter === 'offline'
              ? 'Import your own MP3/M4A/WAV files above, transfer from your phone or PC, or download free tracks from Open Catalog.'
              : 'Tap the bookmark icon next to any YouTube search result to save it here.'}
          </p>
          {filter === 'offline' && (
            <button
              type="button"
              onClick={onBrowseFreeDownloads}
              className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#FAFAFA] px-5 text-xs font-semibold text-[#050507] transition-colors hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Find Free Downloads</span>
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-white/[0.05]">
          {visible.map((track, idx) => (
            <TrackRow
              key={track.id}
              track={track}
              index={idx}
              isActive={activeTrackId === track.id}
              isPlaying={isPlaying}
              isDownloading={false}
              onPlayToggle={(t) => onPlayTrack(t, visible)}
              onPlayNext={onPlayNext}
              onExportFile={onExportFile}
              onEditTrack={onEditTrack}
              onTrimTrack={onTrimTrack}
              onRemoveOffline={onRemoveTrack}
              onAddToPlaylist={onAddToPlaylist}
            />
          ))}
        </div>
      )}
    </div>
  );
}
