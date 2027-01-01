import {
  BatteryCharging,
  Bell,
  CheckCircle2,
  Lock,
  LockOpen,
  Pause,
  PictureInPicture2,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {useWakeLock} from '../hooks/useWakeLock';
import {formatDuration} from '../lib/constants';
import {
  enterNativePip,
  getAndroidReadiness,
  isNativeAndroidBridgeAvailable,
  isNativePipSupported,
  openAndroidNotificationSettings,
  openAndroidPipSettings,
  requestAndroidUnrestrictedBattery,
  syncNativeScreenDim,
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

const HOLD_UNLOCK_MS = 1200;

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
  const {isLocked: wakeLocked} = useWakeLock(open);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})
  );
  const [setupOpen, setSetupOpen] = useState(false);
  const [touchLocked, setTouchLocked] = useState(false);
  const [showLockHint, setShowLockHint] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [readiness, setReadiness] = useState<AndroidReadinessStatus | null>(null);
  const hasNativeAndroid = isNativeAndroidBridgeAvailable();
  const canUsePip = hasNativeAndroid && isNativePipSupported();

  const holdStartRef = useRef<number | null>(null);
  const holdRafRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);

  const refreshReadiness = useCallback(() => {
    setReadiness(getAndroidReadiness());
  }, []);

  const clearHoldTimers = useCallback(() => {
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdStartRef.current = null;
    setHoldProgress(0);
  }, []);

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  const flashLockHint = useCallback(() => {
    setShowLockHint(true);
    clearHintTimer();
    hintTimerRef.current = window.setTimeout(() => {
      setShowLockHint(false);
      hintTimerRef.current = null;
    }, 1800);
  }, [clearHintTimer]);

  const enterTouchLock = useCallback(() => {
    setSetupOpen(false);
    setTouchLocked(true);
    syncNativeScreenDim(true);
    flashLockHint();
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && typeof el.requestFullscreen === 'function') {
        void el.requestFullscreen().catch(() => {});
      }
    } catch {
      // Fullscreen optional
    }
  }, [flashLockHint]);

  const exitTouchLock = useCallback(() => {
    clearHoldTimers();
    clearHintTimer();
    setShowLockHint(false);
    setTouchLocked(false);
    syncNativeScreenDim(false);
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, [clearHintTimer, clearHoldTimers]);

  const handleHoldStart = useCallback(() => {
    clearHoldTimers();
    setShowLockHint(true);
    clearHintTimer();
    holdStartRef.current = performance.now();

    const tick = (now: number) => {
      if (holdStartRef.current === null) return;
      const elapsed = now - holdStartRef.current;
      const ratio = Math.min(1, elapsed / HOLD_UNLOCK_MS);
      setHoldProgress(ratio);
      if (ratio >= 1) {
        exitTouchLock();
        return;
      }
      holdRafRef.current = window.requestAnimationFrame(tick);
    };
    holdRafRef.current = window.requestAnimationFrame(tick);
  }, [clearHintTimer, clearHoldTimers, exitTouchLock]);

  const handleHoldEnd = useCallback(() => {
    if (holdStartRef.current === null) return;
    clearHoldTimers();
    flashLockHint();
  }, [clearHoldTimers, flashLockHint]);

  useEffect(() => {
    if (!open) {
      setSetupOpen(false);
      setTouchLocked(false);
      setShowLockHint(false);
      clearHoldTimers();
      clearHintTimer();
      syncNativeScreenDim(false);
      return;
    }
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}));
    }, 15_000);
    return () => {
      window.clearInterval(id);
      clearHoldTimers();
      clearHintTimer();
      syncNativeScreenDim(false);
    };
  }, [clearHintTimer, clearHoldTimers, open]);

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
    Boolean(readiness) &&
    (!readiness!.notificationsEnabled ||
      !readiness!.batteryUnrestricted ||
      (readiness!.pipSupported && !readiness!.pipAllowed));
  const ringCircumference = 2 * Math.PI * 26;

  // Pitch-black touch-locked screen: blocks pocket bumps while keeping YouTube playing
  if (touchLocked) {
    return (
      <div
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black select-none touch-none"
        role="dialog"
        aria-modal="true"
        aria-label="Pocket Screen Locked"
        onPointerDown={handleHoldStart}
        onPointerUp={handleHoldEnd}
        onPointerCancel={handleHoldEnd}
        onPointerLeave={handleHoldEnd}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div
          className={`flex flex-col items-center gap-3 transition-opacity duration-200 ${
            showLockHint || holdProgress > 0 ? 'opacity-70' : 'opacity-0'
          }`}
        >
          <div className="relative flex h-16 w-16 items-center justify-center">
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
              <circle
                cx="30"
                cy="30"
                r="26"
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="3"
              />
              <circle
                cx="30"
                cy="30"
                r="26"
                fill="none"
                stroke="rgba(255,255,255,0.85)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringCircumference * (1 - holdProgress)}
              />
            </svg>
            <Lock className="absolute h-5 w-5 text-zinc-200" />
          </div>
          <p className="text-xs font-medium tracking-wide text-zinc-300">
            {holdProgress > 0 ? 'Keep holding to unlock' : 'Hold anywhere to unlock'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-between bg-black px-8 py-12 text-zinc-400 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Pocket Mode"
      onDoubleClick={onClose}
    >
      {/* Dim clock & clear playback status */}
      <div className="flex flex-col items-center gap-2 text-center opacity-65">
        <div className="font-mono text-4xl font-normal tracking-tight tabular-nums text-zinc-300">
          {clock}
        </div>
        <p className="max-w-[270px] text-xs leading-relaxed text-zinc-400">
          {track?.source === 'youtube'
            ? 'Use Mini Window to read Reddit or Lock Screen for black pocket play'
            : wakeLocked || hasNativeAndroid
              ? 'Screen kept awake · keeps playing if locked'
              : 'Dim screen mode active'}
          {sleepLabel ? ` · Sleep ${sleepLabel}` : ''}
          {Math.abs(playbackRate - 1) > 0.01 ? ` · ${playbackRate.toFixed(2)}×` : ''}
        </p>
      </div>

      {/* Ultra-dim centered track & minimal controls */}
      <div className="flex w-full max-w-xs flex-col items-center gap-7 text-center">
        <div className="w-full space-y-1.5 opacity-70">
          <h2 className="truncate text-lg font-medium text-zinc-200">
            {track?.title || 'Nothing playing'}
          </h2>
          <p className="truncate text-xs text-zinc-500">{track?.artist || ''}</p>
        </div>

        <div className="w-full space-y-2 opacity-55">
          <div className="h-[2px] w-full overflow-hidden rounded-full bg-zinc-900">
            <div className="h-full bg-zinc-500 transition-all duration-300" style={{width: `${pct}%`}} />
          </div>
          <div className="flex justify-between font-mono text-[11px] tabular-nums text-zinc-600">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(safeDur)}</span>
          </div>
        </div>

        <div className="flex items-center gap-6 opacity-70">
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
      <div className="flex w-full max-w-xs flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            enterTouchLock();
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-zinc-600 bg-zinc-900 px-6 text-sm font-semibold text-zinc-100 transition-colors hover:bg-zinc-800"
        >
          <Lock className="h-4 w-4" />
          <span>Lock Screen (Black OLED)</span>
        </button>

        {canUsePip && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              exitTouchLock();
              onClose();
              enterNativePip();
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-zinc-800 bg-zinc-950 px-5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
            <span>Mini Window (Use Other Apps)</span>
          </button>
        )}

        <div className="flex w-full items-center justify-center gap-2.5 pt-1">
          {hasNativeAndroid && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                refreshReadiness();
                setSetupOpen(true);
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border px-4 text-xs font-medium transition-colors ${
                needsSetup
                  ? 'border-zinc-500 bg-zinc-900 text-zinc-100 hover:bg-zinc-800'
                  : 'border-zinc-800/80 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{needsSetup ? 'Setup' : 'Background'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-zinc-800/80 bg-zinc-950 px-5 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200 ${
              hasNativeAndroid ? 'flex-1' : 'w-full'
            }`}
          >
            <LockOpen className="h-3.5 w-3.5" />
            <span>Exit</span>
          </button>
        </div>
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
                  {readiness?.lastPipEvent ? ` · ${readiness.lastPipEvent}` : ''}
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
              <div className="rounded-xl border border-white/10 bg-[#15151B] p-4">
                <div className="flex items-start gap-3">
                  {readiness?.pipSupported && readiness?.pipAllowed ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                  ) : (
                    <PictureInPicture2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-[#FAFAFA]">Mini Window (Picture-in-Picture)</p>
                    <p className="text-xs text-zinc-400">
                      {!readiness?.pipSupported
                        ? 'Unavailable on this Android device'
                        : readiness.pipAllowed
                          ? 'On · Floats over Reddit and other apps'
                          : 'Off · Allow this to listen while reading Reddit'}
                    </p>
                  </div>
                </div>
                {readiness?.pipSupported && (
                  <button
                    type="button"
                    onClick={() => openAndroidPipSettings()}
                    className="mt-3 min-h-[44px] w-full rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/15"
                  >
                    {readiness.pipAllowed ? 'Mini Window Settings' : 'Allow Mini Window'}
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-white/10 bg-[#15151B] p-4">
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
                <button
                  type="button"
                  onClick={() => openAndroidNotificationSettings()}
                  className="mt-3 min-h-[44px] w-full rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/15"
                >
                  {readiness?.notificationsEnabled ? 'Open Settings' : 'Allow Notifications'}
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#15151B] p-4">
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
                <button
                  type="button"
                  onClick={() => requestAndroidUnrestrictedBattery()}
                  className="mt-3 min-h-[44px] w-full rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/15"
                >
                  {readiness?.batteryUnrestricted ? 'Battery Settings' : 'Set Unrestricted'}
                </button>
              </div>

              <p className="rounded-xl border border-white/[0.08] bg-black/40 p-3 text-xs leading-relaxed text-zinc-300">
                <strong>Using other apps (Reddit, Messages, etc.):</strong> Swipe home while playing
                or tap <strong>Mini</strong> in the top bar to float Noctune as a{' '}
                <strong>Mini Window</strong> with Previous, Play/Pause, and Next controls.
                Split-screen with Reddit is also supported.
                <br />
                <br />
                <strong>Screen off in your pocket:</strong> Use{' '}
                <strong>Lock Screen (Black OLED)</strong> above for YouTube, or play imported and
                recorded files for physical power-button screen-off audio.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
