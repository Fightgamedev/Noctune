import {
  BatteryCharging,
  Bell,
  CheckCircle2,
  PictureInPicture2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {
  getAndroidReadiness,
  isNativeAndroidBridgeAvailable,
  openAndroidNotificationSettings,
  openAndroidPipSettings,
  requestAndroidNotificationPermission,
  requestAndroidUnrestrictedBattery,
  subscribeNativePermissionsUpdated,
  type AndroidReadinessStatus,
} from '../lib/nativeAudio';

interface BackgroundPermissionsModalProps {
  open: boolean;
  onClose: () => void;
  onDismissForNow?: () => void;
  onOpenAllSettings?: () => void;
  autoPrompt?: boolean;
  reasonMessage?: string | null;
}

export function BackgroundPermissionsModal({
  open,
  onClose,
  onDismissForNow,
  onOpenAllSettings,
  autoPrompt = false,
  reasonMessage = null,
}: BackgroundPermissionsModalProps) {
  const hasNativeAndroid = isNativeAndroidBridgeAvailable();
  const [readiness, setReadiness] = useState<AndroidReadinessStatus | null>(() =>
    hasNativeAndroid ? getAndroidReadiness() : null
  );

  const refresh = useCallback(() => {
    if (!hasNativeAndroid) return;
    setReadiness(getAndroidReadiness());
  }, [hasNativeAndroid]);

  useEffect(() => {
    if (!open || !hasNativeAndroid) return;
    refresh();
    const unsub = subscribeNativePermissionsUpdated(refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      unsub();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [open, hasNativeAndroid, refresh]);

  if (!open || !hasNativeAndroid) return null;

  const notifOk = Boolean(readiness?.notificationsEnabled);
  const batteryOk = Boolean(readiness?.batteryUnrestricted);
  const pipSupported = Boolean(readiness?.pipSupported);
  const pipOk = !pipSupported || Boolean(readiness?.pipAllowed);
  const grantedCount = [notifOk, batteryOk, pipOk].filter(Boolean).length;
  const allGranted = notifOk && batteryOk && pipOk;

  const handleGrantNext = () => {
    if (!notifOk) {
      requestAndroidNotificationPermission();
    } else if (!batteryOk) {
      requestAndroidUnrestrictedBattery();
    } else if (pipSupported && !readiness?.pipAllowed) {
      openAndroidPipSettings();
    } else {
      onClose();
    }
  };

  const nextLabel = !notifOk
    ? 'Allow Notifications (1 of 3)'
    : !batteryOk
      ? 'Allow Unrestricted Battery (2 of 3)'
      : pipSupported && !readiness?.pipAllowed
        ? 'Allow Mini Window (3 of 3)'
        : 'All Set — Done';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Allow Background Playback"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0E0E12] p-5 text-left text-[#FAFAFA] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 shrink-0 text-rose-400" />
              <h3 className="text-base font-semibold text-[#FAFAFA]">
                Allow Background Play
              </h3>
            </div>
            <p className="mt-1 font-mono text-[11px] text-zinc-400">
              Build {readiness?.buildVersion || 'dev'}
              {readiness?.lastPipEvent ? ` · ${readiness.lastPipEvent}` : ''}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Background Permissions"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-zinc-300">
          {reasonMessage
            ? reasonMessage
            : "Android doesn't have a single popup for background audio like the microphone—grant these permissions once so Noctune keeps playing when you switch apps."}
        </p>

        {/* Primary step-through button */}
        <div className="mb-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleGrantNext}
            className={`min-h-[46px] w-full rounded-xl px-4 text-sm font-semibold transition-colors ${
              allGranted
                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                : 'bg-rose-500 text-white hover:bg-rose-400'
            }`}
          >
            {nextLabel}
          </button>
          <p className="text-center text-[11px] text-zinc-400">
            {allGranted
              ? 'All 3 Android permissions are enabled'
              : `${grantedCount} of 3 enabled`}
          </p>
        </div>

        <div className="space-y-2.5">
          {/* 1. Notifications */}
          <div className="rounded-xl border border-white/10 bg-[#15151B] p-3.5">
            <div className="flex items-start gap-3">
              {notifOk ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <Bell className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#FAFAFA]">Notifications</p>
                <p className="text-xs text-zinc-400">
                  {notifOk
                    ? 'On · Keeps playback service & lock controls active'
                    : 'Off · Required by Android for background playback'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                notifOk
                  ? openAndroidNotificationSettings()
                  : requestAndroidNotificationPermission()
              }
              className="mt-2.5 min-h-[42px] w-full rounded-xl border border-white/15 bg-white/[0.08] px-4 text-xs font-medium text-white hover:bg-white/[0.14]"
            >
              {notifOk ? 'Notification Settings' : 'Allow Notifications'}
            </button>
          </div>

          {/* 2. Unrestricted Battery */}
          <div className="rounded-xl border border-white/10 bg-[#15151B] p-3.5">
            <div className="flex items-start gap-3">
              {batteryOk ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <BatteryCharging className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#FAFAFA]">Unrestricted Battery</p>
                <p className="text-xs text-zinc-400">
                  {batteryOk
                    ? 'Unrestricted · Protected from Android sleep'
                    : 'Optimized · Android pauses audio when you leave'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => requestAndroidUnrestrictedBattery()}
              className="mt-2.5 min-h-[42px] w-full rounded-xl border border-white/15 bg-white/[0.08] px-4 text-xs font-medium text-white hover:bg-white/[0.14]"
            >
              {batteryOk ? 'Battery Settings' : 'Allow Always Running'}
            </button>
          </div>

          {/* 3. Mini Window (Picture-in-Picture) */}
          <div className="rounded-xl border border-white/10 bg-[#15151B] p-3.5">
            <div className="flex items-start gap-3">
              {pipSupported && readiness?.pipAllowed ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <PictureInPicture2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#FAFAFA]">
                  Mini Window (Picture-in-Picture)
                </p>
                <p className="text-xs text-zinc-400">
                  {!pipSupported
                    ? 'Unavailable on this Android device'
                    : readiness?.pipAllowed
                      ? 'On · Floats over Reddit and other apps'
                      : 'Off · Required to listen to YouTube while reading Reddit'}
                </p>
              </div>
            </div>
            {pipSupported && (
              <button
                type="button"
                onClick={() => openAndroidPipSettings()}
                className="mt-2.5 min-h-[42px] w-full rounded-xl border border-white/15 bg-white/[0.08] px-4 text-xs font-medium text-white hover:bg-white/[0.14]"
              >
                {readiness?.pipAllowed ? 'Mini Window Settings' : 'Allow Mini Window'}
              </button>
            )}
          </div>
        </div>

        <p className="mt-3.5 rounded-xl border border-white/[0.08] bg-black/40 p-3 text-xs leading-relaxed text-zinc-300">
          <strong>Tip:</strong> For YouTube while reading Reddit, swipe home or tap{' '}
          <strong>Mini</strong> to keep the floating corner player visible (split-screen works
          too). For pocket listening, use <strong>Pocket Mode → Lock Screen (Black OLED)</strong>,
          or play imported/recorded tracks for power-button screen-off audio.
        </p>

        {onOpenAllSettings && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAllSettings();
            }}
            className="mt-3 min-h-[42px] w-full rounded-xl border border-white/15 bg-white/[0.04] text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
          >
            Review all permissions in Settings (includes Microphone)
          </button>
        )}

        {autoPrompt && !allGranted && onDismissForNow && (
          <button
            type="button"
            onClick={onDismissForNow}
            className="mt-2.5 min-h-[42px] w-full rounded-xl border border-white/10 text-xs font-medium text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200"
          >
            Not now
          </button>
        )}
      </div>
    </div>
  );
}
