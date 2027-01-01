import {
  BatteryCharging,
  Bell,
  CheckCircle2,
  LockOpen,
  Pause,
  Play,
  SlidersHorizontal,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {useWakeLock} from '../hooks/useWakeLock';
import {formatDuration} from '../lib/constants';
import {
  getAndroidReadiness,
  isNativeAndroidBridgeAvailable,
  openAndroidNotificationSettings,
  requestAndroidUnrestrictedBattery,
  type AndroidReadinessStatus,
} from '../lib/nativeAudio';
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
  const [setupOpen, setSetupOpen] = useState(false);
  const [readiness, setReadiness] = useState<AndroidReadinessStatus | null>(null);
  const hasNativeAndroid = isNativeAndroidBridgeAvailable();

  const refreshReadiness = useCallback(() => {
    setReadiness(getAndroidReadiness());
  }, []);

  useEffect(() => {
    if (!open) {
      setSetupOpen(false);
      return;
    }
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}));
    }, 15_000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open || !hasNativeAndroid) return;
    refreshReadiness();
    const handleReturn = () => refreshReadiness();
    window.addEventListener('focus', handleReturn);
    document.addEventListener('visibilitychange', handleReturn);
    return () => {
      window.removeEventListener('focus', handleReturn);
      document.removeEventListener('visibilitychange', handleReturn);
    };
  }, [open, hasNativeAndroid, refreshReadiness]);

  if (!open) return null;

  const safeDur = Number.isFinite(duration) && duration > 0 ? duration : track?.duration || 0;
  const pct = safeDur > 0 ? Math.min(100, (currentTime / safeDur) * 100) : 0;
  const needsSetup =
    Boolean(readiness) && (!readiness!.notificationsEnabled || !readiness!.batteryUnrestricted);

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
          {isLocked || hasNativeAndroid ? 'Screen kept awake · OLED dim' : 'Dim screen mode active'}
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

      {/* Bottom actions */}
      <div className="flex flex-col items-center gap-3">
        {hasNativeAndroid && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              refreshReadiness();
              setSetupOpen(true);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-5 py-2 text-xs font-medium transition-colors ${
              needsSetup
                ? 'border-zinc-500 bg-zinc-900 text-zinc-100 hover:bg-zinc-800'
                : 'border-zinc-800/80 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {needsSetup ? 'Background Setup Needed' : 'Background Setup'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-zinc-800/80 bg-zinc-950 px-5 py-2 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200"
        >
          <LockOpen className="h-3.5 w-3.5" />
          <span>Exit Pocket Mode</span>
        </button>
      </div>

      {/* Android-only Background Playback Setup Drawer */}
      {setupOpen && hasNativeAndroid && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/80 p-4 sm:items-center"
          onClick={(e) => {
            e.stopPropagation();
            setSetupOpen(false);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Background Playback Setup"
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0E0E12] p-5 text-left text-[#FAFAFA] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#FAFAFA]">Background Setup</h3>
                <p className="mt-0.5 font-mono text-xs text-zinc-400">
                  Build {readiness?.buildVersion || 'dev'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Background Setup"
                onClick={() => setSetupOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Notifications row */}
              <div className="rounded-xl border border-white/10 bg-[#15151B] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {readiness?.notificationsEnabled ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                    ) : (
                      <Bell className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                    )}
                    <div>
                      <p className="text-sm font-medium text-[#FAFAFA]">Notifications</p>
                      <p className="text-xs text-zinc-400">
                        {readiness?.notificationsEnabled
                          ? 'On · Lock-screen controls enabled'
                          : 'Off · Required for lock-screen controls'}
                      </p>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openAndroidNotificationSettings()}
                  className="mt-3 min-h-[44px] w-full rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/15"
                >
                  {readiness?.notificationsEnabled ? 'Open Settings' : 'Allow Notifications'}
                </button>
              </div>

              {/* Battery row */}
              <div className="rounded-xl border border-white/10 bg-[#15151B] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    {readiness?.batteryUnrestricted ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                    ) : (
                      <BatteryCharging className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                    )}
                    <div>
                      <p className="text-sm font-medium text-[#FAFAFA]">Battery Usage</p>
                      <p className="text-xs text-zinc-400">
                        {readiness?.batteryUnrestricted
                          ? 'Unrestricted · Protected from sleep'
                          : 'Optimized · Phone may stop background audio'}
                      </p>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => requestAndroidUnrestrictedBattery()}
                  className="mt-3 min-h-[44px] w-full rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/15"
                >
                  {readiness?.batteryUnrestricted ? 'Battery Settings' : 'Set Unrestricted'}
                </button>
              </div>

              <p className="rounded-xl border border-white/[0.08] bg-black/40 p-3 text-xs leading-relaxed text-zinc-300">
                Keep Pocket Mode open for black OLED screen dimming with YouTube tracks. Open Catalog and local songs also keep playing with the power button pressed.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
