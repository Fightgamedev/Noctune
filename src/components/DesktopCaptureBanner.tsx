import {
  CheckCircle2,
  Copy,
  Download,
  Monitor,
  Play,
  Square,
  X,
} from 'lucide-react';
import {formatBytes, formatDuration} from '../lib/constants';
import type {RecordingStatus} from '../hooks/useAudioRecorder';
import type {Track} from '../types/music';
import {CoverArt} from './CoverArt';

interface DesktopCaptureBannerProps {
  track: Track;
  tabCaptureSupported: boolean;
  isFirefoxDesktop: boolean;
  isLinuxDesktop: boolean;
  selectedInputIsLoopback: boolean;
  recorderStatus: RecordingStatus;
  elapsedSeconds: number;
  estimatedBytes: number;
  savedCopy: Track | null;
  onStartCaptureAndDownload: (track: Track) => void;
  onStopRecording: () => void;
  onExportSaved: (track: Track) => void;
  onPlaySaved: (track: Track) => void;
  onCopyLink: (track: Track) => void;
  onOpenRecordSetup: () => void;
  onSearchCatalog: (track: Track) => void;
  onDismiss: () => void;
}

export function DesktopCaptureBanner({
  track,
  tabCaptureSupported,
  isFirefoxDesktop,
  isLinuxDesktop,
  selectedInputIsLoopback,
  recorderStatus,
  elapsedSeconds,
  estimatedBytes,
  savedCopy,
  onStartCaptureAndDownload,
  onStopRecording,
  onExportSaved,
  onPlaySaved,
  onCopyLink,
  onOpenRecordSetup,
  onSearchCatalog,
  onDismiss,
}: DesktopCaptureBannerProps) {
  const isWaiting = recorderStatus === 'waiting';
  const isRecording = recorderStatus === 'recording';
  const isCapturing = isWaiting || isRecording;
  const isSaving = recorderStatus === 'saving';
  const canDesktopCapture = tabCaptureSupported || isFirefoxDesktop;

  return (
    <section
      aria-label="Desktop Capture Studio"
      className="mb-6 rounded-2xl border border-rose-500/25 bg-[#0E0E12] p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <CoverArt
            trackId={track.id}
            src={track.artworkUrl}
            alt={track.title}
            className="h-14 w-14 shrink-0 rounded-xl"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-rose-400">
              <Monitor className="h-3.5 w-3.5 shrink-0" />
              <span>Desktop Capture Studio</span>
            </div>
            <h2 className="mt-0.5 truncate text-base font-semibold text-zinc-100 sm:text-lg">
              {track.title}
            </h2>
            <p className="truncate text-xs text-zinc-400">
              {track.artist}
              <span aria-hidden="true" className="mx-1.5 text-zinc-600">
                ·
              </span>
              <span>
                {isFirefoxDesktop
                  ? 'Up to 320 kbps · Opus (Ogg)'
                  : 'Up to 320 kbps · 48 kHz Stereo'}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close Desktop Capture Studio"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {canDesktopCapture ? (
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-zinc-400">
            {isWaiting
              ? 'Listening for the first note — silence before playback is skipped automatically.'
              : isRecording
                ? `Recording ${formatDuration(elapsedSeconds)} · ${formatBytes(estimatedBytes)} captured. Auto-downloads when the song ends.`
                : isSaving
                  ? 'Finalizing and downloading audio file...'
                  : isFirefoxDesktop
                    ? selectedInputIsLoopback
                      ? 'System Monitor ready. Click once to record cleanly in 48 kHz stereo Opus (Ogg) and auto-download.'
                      : isLinuxDesktop
                        ? 'Firefox on Linux Mint: click Capture and pick "Monitor of ..." (or set Firefox in pavucontrol → Recording) for clean digital audio.'
                        : 'Firefox desktop: click Capture and select your system Monitor/Loopback input for clean digital audio.'
                    : 'Click once, keep this Nocturne tab selected, and check "Also share tab audio" to record cleanly and download the file automatically.'}
          </p>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isCapturing ? (
              <button
                type="button"
                onClick={onStopRecording}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-500 px-5 text-xs font-semibold text-white hover:bg-rose-400 whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>{isWaiting ? 'Cancel' : 'Stop & Download'}</span>
              </button>
            ) : (
              <>
                {isFirefoxDesktop && !selectedInputIsLoopback && (
                  <button
                    type="button"
                    onClick={onOpenRecordSetup}
                    className="inline-flex min-h-[44px] items-center rounded-xl border border-white/10 bg-white/[0.05] px-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.1] whitespace-nowrap"
                  >
                    <span>Input Setup</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onStartCaptureAndDownload(track)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FAFAFA] px-5 text-xs font-semibold text-[#050507] hover:bg-white disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>Capture &amp; Download 320 kbps</span>
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-zinc-400">
            Open this link on a computer in{' '}
            <span className="text-zinc-200">Firefox (Linux Mint Monitor), Chrome, Edge, or Brave</span>{' '}
            to capture clean 320 kbps digital audio. Phone browsers block internal audio capture.
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCopyLink(track)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#050507] hover:bg-white whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Link</span>
            </button>
            <button
              type="button"
              onClick={() => onSearchCatalog(track)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.1] whitespace-nowrap"
            >
              <span>Search Open Catalog</span>
            </button>
          </div>
        </div>
      )}

      {savedCopy && !isCapturing && !isSaving && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="truncate">
              Saved to Nocturne player
              {savedCopy.fileSizeBytes ? ` (${formatBytes(savedCopy.fileSizeBytes)})` : ''}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onPlaySaved(savedCopy)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white/[0.1] px-3 text-xs font-medium text-zinc-100 hover:bg-white/[0.18] whitespace-nowrap"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Play</span>
            </button>
            <button
              type="button"
              onClick={() => onExportSaved(savedCopy)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-[#050507] hover:bg-emerald-400 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download again</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
