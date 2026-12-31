import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  CircleDot,
  Download,
  ListMusic,
  Loader2,
  Lock,
  Moon,
  Pause,
  Pencil,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {useRef, useState} from 'react';
import {
  EQ_LABELS,
  EQ_PRESETS,
  type EqPresetId,
  type SleepTimerMode,
} from '../hooks/useAudioEffects';
import {formatDuration} from '../lib/constants';
import type {RepeatMode, Track} from '../types/music';
import {CoverArt} from './CoverArt';

interface PlayerStageProps {
  mode: 'desktop-panel' | 'mobile-sheet';
  open?: boolean;
  track: Track | null;
  queue: Track[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  isSaved: boolean;
  isDownloading: boolean;
  isRecording: boolean;
  eqEnabled: boolean;
  eqPreset: EqPresetId;
  eqBands: [number, number, number, number, number];
  bassBoost: number;
  playbackRate: number;
  preservePitch: boolean;
  sleepMode: SleepTimerMode;
  sleepRemainingSeconds: number;
  onEqEnabledChange: (enabled: boolean) => void;
  onEqPresetSelect: (preset: Exclude<EqPresetId, 'custom'>) => void;
  onEqBandChange: (index: number, dbValue: number) => void;
  onBassBoostChange: (dbValue: number) => void;
  onPlaybackRateChange: (rate: number) => void;
  onPreservePitchChange: (preserve: boolean) => void;
  onSleepModeChange: (mode: SleepTimerMode) => void;
  onClose?: () => void;
  onPlayToggle: () => void;
  onPlayFromQueue: (track: Track) => void;
  onRemoveFromQueue: (index: number) => void;
  onReorderQueue: (fromIndex: number, toIndex: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (v: number) => void;
  onMuteToggle: () => void;
  onShuffleToggle: () => void;
  onRepeatCycle: () => void;
  onDownload: (track: Track) => void;
  onExportFile?: (track: Track) => void;
  onEditTrack?: (track: Track) => void;
  onSaveYouTube: (track: Track) => void;
  onRecordFromStart: (track: Track) => void;
  onStopRecording: () => void;
  onOpenPocketMode: () => void;
}

const SPEED_STEPS = [0.75, 1, 1.25, 1.5, 2];
const SLEEP_OPTIONS: Array<{id: SleepTimerMode; label: string}> = [
  {id: 'off', label: 'Off'},
  {id: '15', label: '15m'},
  {id: '30', label: '30m'},
  {id: '45', label: '45m'},
  {id: '60', label: '60m'},
  {id: 'track', label: 'End'},
];

export function PlayerStage({
  mode,
  open = true,
  track,
  queue,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  isSaved,
  isDownloading,
  isRecording,
  eqEnabled,
  eqPreset,
  eqBands,
  bassBoost,
  playbackRate,
  preservePitch,
  sleepMode,
  sleepRemainingSeconds,
  onEqEnabledChange,
  onEqPresetSelect,
  onEqBandChange,
  onBassBoostChange,
  onPlaybackRateChange,
  onPreservePitchChange,
  onSleepModeChange,
  onClose,
  onPlayToggle,
  onPlayFromQueue,
  onRemoveFromQueue,
  onReorderQueue,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onMuteToggle,
  onShuffleToggle,
  onRepeatCycle,
  onDownload,
  onExportFile,
  onEditTrack,
  onSaveYouTube,
  onRecordFromStart,
  onStopRecording,
  onOpenPocketMode,
}: PlayerStageProps) {
  const [subTab, setSubTab] = useState<'controls' | 'sound' | 'queue'>('controls');
  const [dragY, setDragY] = useState(0);
  const touchStartYRef = useRef<number | null>(null);

  if (mode === 'mobile-sheet' && !open) return null;

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : track?.duration || 0;
  const progress = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  const isNativeAudio = track && track.source !== 'youtube';
  const playbackLine = !track
    ? 'Ready to play'
    : track.isOfflineCached
      ? 'Offline · Lock-screen ready'
      : isNativeAudio
        ? 'Ad-free stream · Lock-screen ready'
        : 'Audio only · Use Pocket Mode screen off';

  const sleepCountdownLabel =
    sleepMode === 'track'
      ? 'End of track'
      : sleepRemainingSeconds > 0
        ? formatDuration(sleepRemainingSeconds)
        : null;

  const handleTouchStart = (clientY: number) => {
    if (mode !== 'mobile-sheet') return;
    touchStartYRef.current = clientY;
  };

  const handleTouchMove = (clientY: number) => {
    if (mode !== 'mobile-sheet' || touchStartYRef.current === null) return;
    const delta = clientY - touchStartYRef.current;
    setDragY(delta > 0 ? delta : 0);
  };

  const handleTouchEnd = () => {
    if (mode !== 'mobile-sheet') return;
    if (dragY > 110) {
      setDragY(0);
      touchStartYRef.current = null;
      onClose?.();
      return;
    }
    setDragY(0);
    touchStartYRef.current = null;
  };

  const body = (
    <div
      className="relative flex h-full flex-col justify-between overflow-hidden transition-transform duration-150"
      style={dragY > 0 ? {transform: `translateY(${dragY}px)`} : undefined}
    >
      {/* Soft ambient radial wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-50"
        style={{
          backgroundImage: track
            ? 'radial-gradient(ellipse at 50% 0%, rgba(244, 63, 94, 0.20), transparent 72%)'
            : 'radial-gradient(ellipse at 50% 0%, rgba(255, 255, 255, 0.06), transparent 70%)',
        }}
      />

      {/* Header bar with swipe handle on mobile */}
      <div
        onTouchStart={(e) => handleTouchStart(e.touches[0].clientY)}
        onTouchMove={(e) => handleTouchMove(e.touches[0].clientY)}
        onTouchEnd={handleTouchEnd}
        className="relative z-10 px-5 pt-4 pb-3"
      >
        {mode === 'mobile-sheet' && (
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
        )}
        <div className="flex items-center justify-between gap-2">
          {mode === 'mobile-sheet' ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12]"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
          ) : (
            <span className="text-xs font-medium text-zinc-400">Now Playing</span>
          )}

          <div className="flex items-center gap-0.5 rounded-lg bg-white/[0.05] p-0.5">
            <button
              type="button"
              onClick={() => setSubTab('controls')}
              className={`min-h-[30px] rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                subTab === 'controls'
                  ? 'bg-white/15 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Player
            </button>
            <button
              type="button"
              onClick={() => setSubTab('sound')}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                subTab === 'sound'
                  ? 'bg-white/15 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              <span>Sound</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('queue')}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                subTab === 'queue'
                  ? 'bg-white/15 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ListMusic className="h-3 w-3" />
              <span>{queue.length}</span>
            </button>
          </div>
        </div>
      </div>

      {subTab === 'controls' ? (
        <div className="relative z-10 flex flex-1 flex-col justify-between overflow-y-auto px-5 pb-5 pt-2">
          {/* Artwork & Track Title */}
          <div className="flex flex-col items-center">
            <CoverArt
              trackId={track?.id || 'nocturne_idle'}
              src={track?.artworkUrl || null}
              alt={track?.title || 'Nocturne player'}
              preferOfflineBlob={track?.isOfflineCached}
              className={
                mode === 'mobile-sheet'
                  ? 'aspect-square w-full max-w-[290px] rounded-2xl shadow-2xl shadow-black/70'
                  : 'aspect-square w-full max-w-[255px] rounded-2xl shadow-2xl shadow-black/70'
              }
            />

            <div className="mt-5 flex w-full items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold tracking-tight text-zinc-100 sm:text-xl">
                  {track?.title || 'Nothing playing'}
                </h2>
                <p className="mt-0.5 truncate text-sm text-zinc-400">
                  {track?.artist || 'Search YouTube or Open Catalog'}
                </p>
              </div>

              {track && (
                <div className="flex shrink-0 items-center gap-1">
                  {onEditTrack && (
                    <button
                      type="button"
                      onClick={() => onEditTrack(track)}
                      title="Edit track details"
                      aria-label="Edit track details"
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] hover:text-zinc-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => (isRecording ? onStopRecording() : onRecordFromStart(track))}
                    title={isRecording ? 'Stop & save recording offline' : 'Record song from start (0:00)'}
                    aria-label={isRecording ? 'Stop recording' : 'Record song from start'}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                      isRecording
                        ? 'bg-rose-500 text-white hover:bg-rose-400'
                        : 'bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12] hover:text-rose-400'
                    }`}
                  >
                    {isRecording ? (
                      <Square className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <CircleDot className="h-4 w-4" />
                    )}
                  </button>

                  {track.source === 'audius' && !track.isOfflineCached && (
                    <button
                      type="button"
                      disabled={isDownloading || !track.isDownloadable}
                      onClick={() => onDownload(track)}
                      title={
                        track.isDownloadable
                          ? 'Save offline to Nocturne player'
                          : 'Downloads disabled by artist'
                      }
                      aria-label="Save track offline"
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-200 transition-colors hover:bg-white/[0.12] disabled:opacity-45"
                    >
                      {isDownloading ? (
                        <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  {track.source === 'audius' && track.isOfflineCached && !onExportFile && (
                    <span
                      title="Saved offline"
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-emerald-400"
                    >
                      <Check className="h-4 w-4" />
                    </span>
                  )}

                  {track.isOfflineCached && onExportFile && (
                    <button
                      type="button"
                      onClick={() => onExportFile(track)}
                      title="Download audio file to device"
                      aria-label={`Download ${track.title} audio file`}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 transition-colors hover:bg-emerald-500/25"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  )}

                  {track.source === 'youtube' && (
                    <button
                      type="button"
                      onClick={() => onSaveYouTube(track)}
                      title={isSaved ? 'Saved in library' : 'Save to library'}
                      aria-label={isSaved ? 'Remove from saved' : 'Save track'}
                      className={`flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] transition-colors hover:bg-white/[0.12] ${
                        isSaved ? 'text-rose-400' : 'text-zinc-300'
                      }`}
                    >
                      {isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Transport, Scrubber & Pocket Mode */}
          <div className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <input
                type="range"
                min={0}
                max={safeDuration || 100}
                step={0.5}
                value={Math.min(currentTime, safeDuration || 100)}
                disabled={!track || safeDuration <= 0}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek track position"
                className="nocturne-slider h-5 w-full"
                style={{
                  backgroundImage: `linear-gradient(to right, #F43F5E ${progress}%, rgba(255,255,255,0.14) ${progress}%)`,
                  backgroundSize: '100% 4px',
                  backgroundRepeat: 'no-repeat',
                  backgroundPosition: 'center',
                }}
              />
              <div className="flex justify-between font-mono text-[11px] tabular-nums text-zinc-500">
                <span>{formatDuration(currentTime)}</span>
                <span className="flex items-center gap-2">
                  {sleepCountdownLabel && (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <Timer className="h-3 w-3" />
                      {sleepCountdownLabel}
                    </span>
                  )}
                  {Math.abs(playbackRate - 1) > 0.01 && (
                    <span className="text-rose-400">{playbackRate.toFixed(2)}×</span>
                  )}
                  <span>{formatDuration(safeDuration)}</span>
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={onShuffleToggle}
                aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
                className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                  shuffle ? 'text-rose-400' : 'text-zinc-500 hover:text-zinc-100'
                }`}
              >
                <Shuffle className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onPrev}
                disabled={!track}
                aria-label="Previous track"
                className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-200 hover:bg-white/[0.06] disabled:opacity-35"
              >
                <SkipBack className="h-5 w-5 fill-current" />
              </button>
              <button
                type="button"
                onClick={onPlayToggle}
                disabled={!track}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FAFAFA] text-[#050507] shadow-lg transition-transform hover:scale-105 disabled:opacity-35"
              >
                {isPlaying ? (
                  <Pause className="h-6 w-6 fill-current" />
                ) : (
                  <Play className="h-6 w-6 translate-x-0.5 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={onNext}
                disabled={!track}
                aria-label="Next track"
                className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-200 hover:bg-white/[0.06] disabled:opacity-35"
              >
                <SkipForward className="h-5 w-5 fill-current" />
              </button>
              <button
                type="button"
                onClick={onRepeatCycle}
                aria-label={`Repeat mode: ${repeat}`}
                className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                  repeat !== 'off' ? 'text-rose-400' : 'text-zinc-500 hover:text-zinc-100'
                }`}
              >
                {repeat === 'one' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
              </button>
            </div>

            {mode === 'desktop-panel' && (
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onMuteToggle}
                  aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={muted ? 0 : volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="nocturne-slider h-4 flex-1"
                  style={{
                    backgroundImage: `linear-gradient(to right, #FAFAFA ${(muted ? 0 : volume) * 100}%, rgba(255,255,255,0.14) ${(muted ? 0 : volume) * 100}%)`,
                    backgroundSize: '100% 4px',
                    backgroundRepeat: 'no-repeat',
                    backgroundPosition: 'center',
                  }}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
              <div className="flex min-w-0 items-center gap-2 text-xs text-zinc-400">
                {isNativeAudio ? (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Moon className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                )}
                <span className="truncate">{playbackLine}</span>
              </div>

              <button
                type="button"
                onClick={onOpenPocketMode}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/[0.1] whitespace-nowrap"
              >
                <Moon className="h-3 w-3" />
                <span>Pocket Mode</span>
              </button>
            </div>
          </div>
        </div>
      ) : subTab === 'sound' ? (
        <div className="relative z-10 flex-1 space-y-5 overflow-y-auto px-5 pb-6 pt-1">
          {/* 5-Band EQ & Bass Boost */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#050507] p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-zinc-100">5-Band Equalizer</p>
                <p className="text-[11px] text-zinc-500">Applies to offline &amp; Open Catalog audio</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={eqEnabled}
                aria-label="Toggle equalizer"
                onClick={() => onEqEnabledChange(!eqEnabled)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  eqEnabled ? 'bg-rose-500' : 'bg-white/[0.12]'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                    eqEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {EQ_PRESETS.map((p) => {
                const selected = eqEnabled && eqPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onEqPresetSelect(p.id)}
                    className={`min-h-[32px] rounded-lg border text-[11px] font-medium transition-colors ${
                      selected
                        ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                        : 'border-white/[0.07] bg-white/[0.03] text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-2.5">
              {eqBands.map((db, idx) => (
                <div key={EQ_LABELS[idx]} className="flex items-center gap-3">
                  <span className="w-10 shrink-0 font-mono text-[10px] text-zinc-400">
                    {EQ_LABELS[idx]}
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={db}
                    onChange={(e) => onEqBandChange(idx, Number(e.target.value))}
                    aria-label={`${EQ_LABELS[idx]} gain`}
                    className="nocturne-slider h-4 flex-1"
                    style={{
                      backgroundImage: `linear-gradient(to right, #F43F5E ${((db + 12) / 24) * 100}%, rgba(255,255,255,0.14) ${((db + 12) / 24) * 100}%)`,
                      backgroundSize: '100% 3px',
                      backgroundRepeat: 'no-repeat',
                      backgroundPosition: 'center',
                    }}
                  />
                  <span className="w-10 shrink-0 text-right font-mono text-[10px] tabular-nums text-zinc-300">
                    {db > 0 ? `+${db}` : db} dB
                  </span>
                </div>
              ))}

              <div className="border-t border-white/[0.06] pt-2.5">
                <div className="flex items-center gap-3">
                  <span className="w-10 shrink-0 text-[10px] font-medium text-emerald-400">
                    Bass
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={0.5}
                    value={bassBoost}
                    onChange={(e) => onBassBoostChange(Number(e.target.value))}
                    aria-label="Bass boost"
                    className="nocturne-slider h-4 flex-1"
                    style={{
                      backgroundImage: `linear-gradient(to right, #10B981 ${(bassBoost / 12) * 100}%, rgba(255,255,255,0.14) ${(bassBoost / 12) * 100}%)`,
                      backgroundSize: '100% 3px',
                      backgroundRepeat: 'no-repeat',
                      backgroundPosition: 'center',
                    }}
                  />
                  <span className="w-10 shrink-0 text-right font-mono text-[10px] tabular-nums text-emerald-300">
                    +{bassBoost} dB
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Playback Speed & Pitch */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#050507] p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-zinc-100">Speed &amp; Pitch</p>
              <span className="font-mono text-xs tabular-nums text-rose-400">
                {playbackRate.toFixed(2)}×
              </span>
            </div>

            <div className="mt-3 grid grid-cols-5 gap-1">
              {SPEED_STEPS.map((rate) => {
                const active = Math.abs(playbackRate - rate) < 0.01;
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => onPlaybackRateChange(rate)}
                    className={`min-h-[34px] rounded-lg font-mono text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-white/[0.15] text-zinc-100'
                        : 'bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {rate}×
                  </button>
                );
              })}
            </div>

            <input
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={playbackRate}
              onChange={(e) => onPlaybackRateChange(Number(e.target.value))}
              aria-label="Playback speed"
              className="nocturne-slider mt-3 h-4 w-full"
              style={{
                backgroundImage: `linear-gradient(to right, #FAFAFA ${((playbackRate - 0.5) / 1.5) * 100}%, rgba(255,255,255,0.14) ${((playbackRate - 0.5) / 1.5) * 100}%)`,
                backgroundSize: '100% 3px',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'center',
              }}
            />

            <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3">
              <div>
                <p className="text-xs font-medium text-zinc-200">Preserve natural pitch</p>
                <p className="text-[11px] text-zinc-500">Turn off for vinyl/slowed pitch shift</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preservePitch}
                aria-label="Preserve pitch"
                onClick={() => onPreservePitchChange(!preservePitch)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  preservePitch ? 'bg-emerald-500' : 'bg-white/[0.12]'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                    preservePitch ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Sleep Timer */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#050507] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Timer className="h-3.5 w-3.5 text-emerald-400" />
                <p className="text-xs font-semibold text-zinc-100">Sleep Timer</p>
              </div>
              {sleepCountdownLabel && (
                <span className="font-mono text-[11px] tabular-nums text-emerald-400">
                  {sleepCountdownLabel}
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Gently fades volume down over the final 15 seconds.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {SLEEP_OPTIONS.map((opt) => {
                const active = sleepMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSleepModeChange(opt.id)}
                    className={`min-h-[34px] rounded-lg border text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/[0.07] bg-white/[0.03] text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex-1 overflow-y-auto px-3 pb-5">
          {queue.length === 0 ? (
            <p className="py-16 text-center text-xs text-zinc-500">
              Queue is empty. Use ⋮ → Play Next on any track.
            </p>
          ) : (
            <div className="space-y-1">
              {queue.map((item, idx) => {
                const active = track?.id === item.id;
                return (
                  <div
                    key={`${item.id}-${idx}`}
                    className={`flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors ${
                      active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayFromQueue(item)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <CoverArt
                        trackId={item.id}
                        src={item.artworkUrl}
                        alt={item.title}
                        preferOfflineBlob={item.isOfflineCached}
                        className="h-9 w-9 shrink-0 rounded-md"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-xs font-medium ${
                            active ? 'text-rose-400' : 'text-zinc-100'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="truncate text-[11px] text-zinc-500">{item.artist}</p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => onReorderQueue(idx, idx - 1)}
                          aria-label={`Move ${item.title} up`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-100"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                      )}
                      {idx < queue.length - 1 && (
                        <button
                          type="button"
                          onClick={() => onReorderQueue(idx, idx + 1)}
                          aria-label={`Move ${item.title} down`}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-100"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveFromQueue(idx)}
                        aria-label={`Remove ${item.title} from queue`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 hover:bg-rose-500/10 hover:text-rose-300"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (mode === 'mobile-sheet') {
    return (
      <div
        className="fixed inset-0 z-50 bg-[#050507] lg:hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Now Playing"
      >
        {body}
      </div>
    );
  }

  return (
    <aside className="sticky top-[76px] hidden h-[calc(100vh-96px)] w-[350px] shrink-0 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E0E12] lg:block xl:w-[380px]">
      {body}
    </aside>
  );
}
