import {
  AlertCircle,
  Check,
  CheckCircle2,
  CircleDot,
  Copy,
  Download,
  Loader2,
  Mic,
  Monitor,
  Play,
  RefreshCw,
  Square,
  Unlink,
} from 'lucide-react';
import {useState} from 'react';
import type {
  AudioInputOption,
  RecordingMode,
  RecordingQuality,
  RecordingStatus,
  StreamSpecInfo,
} from '../hooks/useAudioRecorder';
import {formatBytes, formatDuration} from '../lib/constants';
import {copyTextSafely} from '../lib/captureLink';
import type {Track} from '../types/music';
import {TrackRow} from './TrackRow';

interface RecordViewProps {
  status: RecordingStatus;
  mode: RecordingMode;
  quality: RecordingQuality;
  streamArmed: boolean;
  streamInfo: StreamSpecInfo | null;
  elapsedSeconds: number;
  estimatedBytes: number;
  level: number;
  errorMessage: string | null;
  isDesktop: boolean;
  isFirefoxDesktop: boolean;
  isLinuxDesktop: boolean;
  tabCaptureSupported: boolean;
  micSupported: boolean;
  audioInputs: AudioInputOption[];
  selectedDeviceId: string;
  selectedInputIsLoopback: boolean;
  activeTrack: Track | null;
  isPlaying: boolean;
  autoTrimSilence: boolean;
  reviewBeforeSave: boolean;
  autoRecordOnPlay: boolean;
  autoDownloadOnSave: boolean;
  autoSaveCatalogOnEnd: boolean;
  lastSavedRecording: Track | null;
  recordings: Track[];
  downloadingIds: Set<string>;
  onModeChange: (mode: RecordingMode) => void;
  onQualityChange: (q: RecordingQuality) => void;
  onSelectDeviceId: (deviceId: string) => void;
  onRefreshDevices: () => void;
  onReleaseStream: () => void;
  onStart: () => void;
  onStop: () => void;
  onClearError: () => void;
  onToggleAutoTrimSilence: () => void;
  onToggleReviewBeforeSave: () => void;
  onToggleAutoRecordOnPlay: () => void;
  onToggleAutoDownloadOnSave: () => void;
  onToggleAutoSaveCatalog: () => void;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onPlayNext: (track: Track) => void;
  onExportFile: (track: Track) => void;
  onEditTrack: (track: Track) => void;
  onTrimTrack: (track: Track) => void;
  onRemoveTrack: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenDownloads: () => void;
}

const BAR_WEIGHTS = [0.28, 0.5, 0.72, 0.94, 0.65, 1, 0.8, 0.55, 0.9, 0.68, 0.45, 0.78, 0.6, 0.35, 0.85, 0.48];

const QUALITY_OPTIONS: Array<{id: RecordingQuality; bitrate: string; tier: string}> = [
  {id: 'high', bitrate: '192 kbps', tier: 'Balanced'},
  {id: 'studio', bitrate: '256 kbps', tier: 'High-Fi'},
  {id: 'max', bitrate: '320 kbps', tier: 'Max'},
];

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  activeColor?: 'rose' | 'emerald';
  onToggle: () => void;
}

function ToggleRow({
  title,
  description,
  checked,
  activeColor = 'rose',
  onToggle,
}: ToggleRowProps) {
  const onBg = activeColor === 'emerald' ? 'bg-emerald-500' : 'bg-rose-500';
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5 sm:py-4">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-zinc-100 sm:text-sm">{title}</p>
        <p className="mt-0.5 text-xs leading-snug text-zinc-400">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={onToggle}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
          checked ? onBg : 'bg-white/[0.12]'
        }`}
      >
        <span
          className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function RecordView({
  status,
  mode,
  quality,
  streamArmed,
  streamInfo,
  elapsedSeconds,
  estimatedBytes,
  level,
  errorMessage,
  isDesktop,
  isFirefoxDesktop,
  isLinuxDesktop,
  tabCaptureSupported,
  micSupported,
  audioInputs,
  selectedDeviceId,
  selectedInputIsLoopback,
  activeTrack,
  isPlaying,
  autoTrimSilence,
  reviewBeforeSave,
  autoRecordOnPlay,
  autoDownloadOnSave,
  autoSaveCatalogOnEnd,
  lastSavedRecording,
  recordings,
  downloadingIds,
  onModeChange,
  onQualityChange,
  onSelectDeviceId,
  onRefreshDevices,
  onReleaseStream,
  onStart,
  onStop,
  onClearError,
  onToggleAutoTrimSilence,
  onToggleReviewBeforeSave,
  onToggleAutoRecordOnPlay,
  onToggleAutoDownloadOnSave,
  onToggleAutoSaveCatalog,
  onPlayTrack,
  onPlayNext,
  onExportFile,
  onEditTrack,
  onTrimTrack,
  onRemoveTrack,
  onAddToPlaylist,
  onOpenDownloads,
}: RecordViewProps) {
  const [copiedCmd, setCopiedCmd] = useState(false);
  const isWaiting = status === 'waiting';
  const isRecording = status === 'recording';
  const isCapturing = isWaiting || isRecording;
  const isBusy = status === 'requesting' || status === 'saving';
  const desktopMonitorMode = isFirefoxDesktop && mode === 'mic';
  const pavuCmd = 'sudo apt install -y pavucontrol && pavucontrol';

  const autoSaveName = activeTrack
    ? activeTrack.title
    : `Recording — ${new Date().toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}`;

  const specSummary = streamInfo
    ? [
        streamInfo.codecLabel,
        streamInfo.sampleRate ? `${Math.round(streamInfo.sampleRate / 1000)} kHz` : '48 kHz',
        streamInfo.channelCount === 1 ? 'Mono' : 'Stereo',
        `${streamInfo.bitrateKbps} kbps`,
      ].join(' · ')
    : isFirefoxDesktop
      ? '48 kHz · Stereo · Opus (Ogg)'
      : '48 kHz · Stereo · Opus / M4A';

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Clean single-row Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            Record
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400 sm:text-sm">
            Save captures straight into your offline player.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenDownloads}
          className="inline-flex min-h-[38px] shrink-0 items-center rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] whitespace-nowrap"
        >
          Downloads ({recordings.length})
        </button>
      </div>

      {/* Main Studio Recorder Panel */}
      <section className="w-full min-w-0 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-4 sm:p-6">
        {/* Source Mode Switcher */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {isFirefoxDesktop ? (
            <div className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-[#050507] px-3.5 text-xs font-medium text-zinc-200 whitespace-nowrap sm:w-auto">
              <Monitor className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>
                {selectedInputIsLoopback ? 'System Monitor (Digital)' : 'System Audio / Input'}
              </span>
            </div>
          ) : (
            <div className="grid w-full grid-cols-2 gap-1 rounded-xl border border-white/[0.06] bg-[#050507] p-1 sm:flex sm:w-auto">
              <button
                type="button"
                disabled={!tabCaptureSupported || isCapturing || isBusy}
                onClick={() => onModeChange('tab')}
                title={
                  tabCaptureSupported
                    ? 'Capture clean digital audio directly from this browser tab'
                    : 'Use Tab Audio on Chromium desktop or System Monitor on Firefox Linux Mint'
                }
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-40 sm:px-4 ${
                  mode === 'tab'
                    ? 'bg-white/[0.12] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Monitor className="h-3.5 w-3.5 shrink-0" />
                <span>Tab Audio</span>
              </button>
              <button
                type="button"
                disabled={isCapturing || isBusy}
                onClick={() => onModeChange('mic')}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50 sm:px-4 ${
                  mode === 'mic'
                    ? 'bg-white/[0.12] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Mic className="h-3.5 w-3.5 shrink-0" />
                <span>Microphone</span>
              </button>
            </div>
          )}

          {(isRecording || isWaiting || (streamArmed && !isCapturing)) && (
            <div className="flex items-center justify-center gap-3 sm:justify-end">
              {isRecording && (
                <div className="inline-flex items-center gap-2 text-xs font-medium text-rose-400">
                  <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                  <span>Recording</span>
                </div>
              )}
              {isWaiting && (
                <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-300">
                  <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                  <span>Waiting for audio</span>
                </div>
              )}
              {streamArmed && !isCapturing && (
                <button
                  type="button"
                  onClick={onReleaseStream}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[11px] font-medium text-zinc-300 hover:bg-white/[0.09] whitespace-nowrap"
                >
                  <Unlink className="h-3 w-3 text-emerald-400" />
                  <span>Input ready · Disconnect</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Center Timer, Track Label, Level Meter & Primary CTA */}
        <div className="flex w-full min-w-0 flex-col items-center py-7 text-center sm:py-8">
          <div className="font-mono text-5xl font-medium tracking-tight tabular-nums text-zinc-100">
            {formatDuration(elapsedSeconds)}
          </div>

          <p className="mt-2.5 w-full max-w-md truncate px-1 text-xs text-zinc-400">
            {status === 'saving'
              ? 'Saving audio to Nocturne player...'
              : status === 'requesting'
                ? mode === 'tab'
                  ? 'Select this tab and check "Also share tab audio"...'
                  : desktopMonitorMode
                    ? 'Allow audio input and pick "Monitor of ..." if shown...'
                    : 'Waiting for microphone permission...'
                : isWaiting
                  ? 'Listening for the first note...'
                  : isRecording
                    ? `${formatBytes(estimatedBytes)} · ${autoSaveName}`
                    : `Saves as ${autoSaveName}`}
          </p>

          <div aria-hidden="true" className="mt-6 flex h-11 items-center justify-center gap-1.5">
            {BAR_WEIGHTS.map((weight, idx) => {
              const barScale = isCapturing
                ? Math.max(0.14, Math.min(1, level * weight * 1.45 + 0.08))
                : 0.14;
              return (
                <span
                  key={idx}
                  className={`block h-full w-1.5 origin-center rounded-full transition-transform duration-75 ${
                    isRecording
                      ? 'bg-rose-500'
                      : isWaiting
                        ? 'bg-amber-400/75'
                        : 'bg-white/[0.12]'
                  }`}
                  style={{transform: `scaleY(${barScale})`}}
                />
              );
            })}
          </div>

          <div className="mt-7 flex w-full flex-col items-center justify-center gap-2.5 sm:flex-row">
            {isCapturing ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex min-h-[50px] w-full max-w-[260px] items-center justify-center gap-2.5 rounded-2xl bg-rose-500 px-7 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.01] hover:bg-rose-400 whitespace-nowrap"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>{isWaiting ? 'Cancel Waiting' : 'Stop & Save'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy || (mode === 'mic' && !micSupported)}
                onClick={onStart}
                className="inline-flex min-h-[50px] w-full max-w-[260px] items-center justify-center gap-2 rounded-2xl bg-[#FAFAFA] px-7 text-sm font-semibold text-[#050507] transition-transform hover:scale-[1.01] hover:bg-white disabled:opacity-50 whitespace-nowrap"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{status === 'saving' ? 'Saving...' : 'Starting...'}</span>
                  </>
                ) : (
                  <>
                    <CircleDot className="h-4 w-4 text-rose-500" />
                    <span>{mode === 'tab' ? 'Capture This Tab' : 'Start Recording'}</span>
                  </>
                )}
              </button>
            )}
          </div>

          {errorMessage && (
            <div className="mt-4 flex w-full max-w-md items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span className="min-w-0 flex-1">{errorMessage}</span>
              <button
                type="button"
                onClick={onClearError}
                className="shrink-0 font-semibold text-rose-300 underline underline-offset-2 whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          )}

          {lastSavedRecording && !isCapturing && !isBusy && (
            <div className="mt-5 flex w-full max-w-lg flex-col items-stretch justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-4 py-3 text-left sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-emerald-200">
                    Saved to Nocturne player
                  </p>
                  <p className="truncate text-[11px] text-zinc-300">
                    {lastSavedRecording.title}
                    {lastSavedRecording.fileSizeBytes
                      ? ` · ${formatBytes(lastSavedRecording.fileSizeBytes)}`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPlayTrack(lastSavedRecording, recordings)}
                  className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/[0.1] px-3 text-xs font-medium text-zinc-100 hover:bg-white/[0.18] whitespace-nowrap sm:flex-none"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => onExportFile(lastSavedRecording)}
                  className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-[#050507] hover:bg-emerald-400 whitespace-nowrap sm:flex-none"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Clean 3-Column Quality Selector (never overflows mobile) */}
        <div className="space-y-2.5 border-t border-white/[0.06] pt-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-zinc-300">Audio quality</span>
            <span className="truncate font-mono text-[11px] tabular-nums text-zinc-500">
              {specSummary}
            </span>
          </div>

          <div className="grid w-full grid-cols-3 gap-1 rounded-xl border border-white/[0.06] bg-[#050507] p-1">
            {QUALITY_OPTIONS.map((opt) => {
              const selected = quality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isCapturing}
                  onClick={() => onQualityChange(opt.id)}
                  className={`flex min-h-[44px] min-w-0 flex-col items-center justify-center rounded-lg px-2 py-1.5 transition-colors disabled:opacity-50 ${
                    selected
                      ? 'bg-white/[0.12] text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span className="font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                    {opt.bitrate}
                  </span>
                  <span className={`text-[10px] ${selected ? 'text-zinc-300' : 'text-zinc-500'}`}>
                    {opt.tier}
                  </span>
                </button>
              );
            })}
          </div>

          {isDesktop && mode === 'mic' && (
            <div className="space-y-2 border-t border-white/[0.06] pt-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor="nocturne-audio-input" className="font-medium text-zinc-300">
                  Audio input device
                </label>
                <button
                  type="button"
                  disabled={isCapturing}
                  onClick={onRefreshDevices}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 transition-colors hover:text-zinc-200 disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Refresh</span>
                </button>
              </div>
              <select
                id="nocturne-audio-input"
                value={selectedDeviceId}
                disabled={isCapturing}
                onChange={(e) => onSelectDeviceId(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-white/[0.09] bg-[#050507] px-3 text-xs text-zinc-100 outline-none focus:border-rose-500/60 disabled:opacity-50"
              >
                <option value="">System Default (or routed in pavucontrol)</option>
                {audioInputs.map((dev) => (
                  <option key={dev.deviceId} value={dev.deviceId}>
                    {dev.isLoopback ? `● ${dev.label} (Digital Monitor)` : dev.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isFirefoxDesktop && (
            <div className="rounded-xl border border-white/[0.07] bg-[#050507] px-3.5 py-3 text-[11px] leading-relaxed text-zinc-400">
              <p className="font-medium text-zinc-200">
                {selectedInputIsLoopback
                  ? 'Ready for digital Firefox capture'
                  : isLinuxDesktop
                    ? 'Linux Mint Firefox setup (one-time)'
                    : 'Firefox desktop system audio setup'}
              </p>
              {selectedInputIsLoopback ? (
                <p className="mt-1">
                  Monitor source selected — echo cancellation, noise suppression, and auto-gain are
                  disabled for clean 48 kHz stereo Opus (Ogg) recording.
                </p>
              ) : (
                <>
                  <p className="mt-1">
                    Firefox doesn&apos;t include a tab-audio checkbox, so pick{' '}
                    <span className="text-zinc-200">Monitor of Built-in Audio / Headphones</span>{' '}
                    above. If Linux Mint hides Monitor sources from Firefox, click{' '}
                    <span className="text-zinc-200">Start Recording</span> and switch Firefox in{' '}
                    <span className="text-zinc-200">pavucontrol → Recording</span> (remembered
                    automatically):
                  </p>
                  <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-2">
                    <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-emerald-300">
                      {pavuCmd}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void copyTextSafely(pavuCmd).then((ok) => {
                          if (ok) {
                            setCopiedCmd(true);
                            window.setTimeout(() => setCopiedCmd(false), 1800);
                          }
                        });
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white/[0.08] px-2 py-1 text-[10px] font-medium text-zinc-200 hover:bg-white/[0.15]"
                    >
                      {copiedCmd ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {!isFirefoxDesktop && (
            <p className="text-[11px] leading-relaxed text-zinc-500">
              {mode === 'mic'
                ? 'Phone recording uses your microphone. On a computer, use Tab Audio (Chrome/Edge/Brave) or System Monitor (Firefox on Linux Mint).'
                : 'Keep this Nocturne tab selected and check "Also share tab audio" when prompted.'}
            </p>
          )}
        </div>
      </section>

      {/* Single Clean Settings Card (replaces 4 stacked boxes) */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E0E12] divide-y divide-white/[0.06]">
        <ToggleRow
          title="Auto-trim silence"
          description="Starts on the first audible note and stops on trailing silence."
          checked={autoTrimSilence}
          onToggle={onToggleAutoTrimSilence}
        />
        <ToggleRow
          title="Open waveform trimmer before saving"
          description="Preview and trim start/end edges manually after each recording."
          checked={reviewBeforeSave}
          onToggle={onToggleReviewBeforeSave}
        />
        <ToggleRow
          title="Auto-record from 0:00"
          description={
            tabCaptureSupported
              ? 'Starts desktop Tab Audio capture automatically when a song plays.'
              : isFirefoxDesktop
                ? 'Auto-records when a Monitor/Loopback device is selected above.'
                : 'Desktop capture only so your phone mic never lowers playback quality.'
          }
          checked={autoRecordOnPlay}
          onToggle={onToggleAutoRecordOnPlay}
        />
        <ToggleRow
          title="Auto-download file when saved"
          description="Saves a copy to your Downloads folder right after each recording."
          checked={autoDownloadOnSave}
          activeColor="emerald"
          onToggle={onToggleAutoDownloadOnSave}
        />
        <ToggleRow
          title="Auto-save Open Catalog songs"
          description="Saves downloadable catalog songs offline after a full play."
          checked={autoSaveCatalogOnEnd}
          activeColor="emerald"
          onToggle={onToggleAutoSaveCatalog}
        />
      </section>

      {/* Recent Recordings */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
          <h2 className="text-sm font-semibold text-zinc-200">Recent Recordings</h2>
          <span className="font-mono text-xs tabular-nums text-zinc-500">
            {recordings.length} saved
          </span>
        </div>

        {recordings.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-8 text-center">
            <p className="text-sm font-medium text-zinc-300">No recordings yet</p>
            <p className="mt-1 text-xs text-zinc-500">
              Tap Record on any song in Listen or start a capture above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {recordings.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                isActive={activeTrack?.id === track.id}
                isPlaying={isPlaying}
                isDownloading={downloadingIds.has(track.id)}
                onPlayToggle={(t) => onPlayTrack(t, recordings)}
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
      </section>
    </div>
  );
}
