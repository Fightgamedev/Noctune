import {LockOpen, Pause, Play, SkipBack, SkipForward} from 'lucide-react';
import {useEffect, useState} from 'react';
import {useWakeLock} from '../hooks/useWakeLock';
import {formatDuration} from '../lib/constants';
import type {Track} from '../types/music';

interface PocketModeOverlayProps {
  open: boolean;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  sleepLabel?: string | null;
  playbackRate?: number;
  onPlayToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function PocketModeOverlay({
  open,
  track,
  isPlaying,
  currentTime,
  duration,
  sleepLabel = null,
  playbackRate = 1,
  onPlayToggle,
  onPrev,
  onNext,
  onClose,
}: PocketModeOverlayProps) {
  const {isLocked} = useWakeLock(open);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
  );

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}));
    }, 15_000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const safeDur = Number.isFinite(duration) && duration > 0 ? duration : track?.duration || 0;
  const pct = safeDur > 0 ? Math.min(100, (currentTime / safeDur) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-between bg-black px-8 py-12 text-zinc-400 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Pocket Mode"
      onDoubleClick={onClose}
    >
      {/* Dim clock & keep-awake confirmation */}
      <div className="flex flex-col items-center gap-2 text-center opacity-55">
        <div className="font-mono text-4xl font-normal tracking-tight tabular-nums text-zinc-300">
          {clock}
        </div>
        <p className="text-xs text-zinc-500">
          {isLocked ? 'Screen kept awake · OLED dim' : 'Dim screen mode active'}
          {sleepLabel ? ` · Sleep ${sleepLabel}` : ''}
          {Math.abs(playbackRate - 1) > 0.01 ? ` · ${playbackRate.toFixed(2)}×` : ''}
        </p>
      </div>

      {/* Ultra-dim centered track & minimal controls */}
      <div className="flex w-full max-w-xs flex-col items-center gap-7 text-center">
        <div className="w-full space-y-1.5 opacity-65">
          <h2 className="truncate text-lg font-medium text-zinc-200">
            {track?.title || 'Nothing playing'}
          </h2>
          <p className="truncate text-xs text-zinc-500">{track?.artist || ''}</p>
        </div>

        <div className="w-full space-y-2 opacity-50">
          <div className="h-[2px] w-full overflow-hidden rounded-full bg-zinc-900">
            <div className="h-full bg-zinc-500 transition-all duration-300" style={{width: `${pct}%`}} />
          </div>
          <div className="flex justify-between font-mono text-[11px] tabular-nums text-zinc-600">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(safeDur)}</span>
          </div>
        </div>

        <div className="flex items-center gap-6 opacity-60">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous track"
            className="flex h-12 w-12 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
          >
            <SkipBack className="h-5 w-5 fill-current" />
          </button>
          <button
            type="button"
            onClick={onPlayToggle}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-14 w-14 items-center justify-center rounded-full border border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-900"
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
            aria-label="Next track"
            className="flex h-12 w-12 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
          >
            <SkipForward className="h-5 w-5 fill-current" />
          </button>
        </div>
      </div>

      {/* Exit button */}
      <button
        type="button"
        onClick={onClose}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-zinc-800/80 bg-zinc-950 px-5 py-2 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200"
      >
        <LockOpen className="h-3.5 w-3.5" />
        <span>Exit Pocket Mode</span>
      </button>
    </div>
  );
}
