import {
  ArrowLeft,
  BatteryCharging,
  Bell,
  CheckCircle2,
  ExternalLink,
  Mic,
  PictureInPicture2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {useEffect} from 'react';
import {
  usePermissionsStatus,
  type PermissionState,
} from '../hooks/usePermissionsStatus';
import type {Track} from '../types/music';

interface SettingsModalProps {
  open: boolean;
  appVersion: string;
  activeTrack: Track | null;
  onClose: () => void;
  onOpenMiniWindow: () => void;
  onOpenRecorder: () => void;
  onToast: (message: string, variant?: 'default' | 'success' | 'error') => void;
}

function formatStatusLabel(
  status: PermissionState,
  labels: {granted: string; needed: string; denied?: string; unsupported: string}
): string {
  if (status === 'granted') return labels.granted;
  if (status === 'denied') return labels.denied || 'Blocked in browser settings';
  if (status === 'unsupported') return labels.unsupported;
  return labels.needed;
}

export function SettingsModal({
  open,
  appVersion,
  activeTrack,
  onClose,
  onOpenMiniWindow,
  onOpenRecorder,
  onToast,
}: SettingsModalProps) {
  const {
    state,
    busyKey,
    refresh,
    requestMicrophone,
    requestNotifications,
    requestBattery,
    openMiniWindowSettings,
    openAppSettings,
  } = usePermissionsStatus(open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const permissionItems = [
    {
      id: 'microphone' as const,
      title: 'Microphone',
      purpose: 'Record songs and live audio directly into your Downloads library.',
      status: state.microphone,
      statusText: formatStatusLabel(state.microphone, {
        granted: 'Allowed · Ready to record',
        needed: 'Needed · Required for recording',
        denied: 'Blocked · Enable in browser or phone settings',
        unsupported: 'Unavailable on this device',
      }),
      icon: Mic,
      actionLabel:
        state.microphone === 'granted'
          ? state.isNativeAndroid
            ? 'App Settings'
            : 'Allowed'
          : state.microphone === 'denied'
            ? state.isNativeAndroid
              ? 'Open Settings'
              : 'Blocked'
            : 'Allow Microphone',
      actionDisabled:
        busyKey === 'microphone' ||
        state.microphone === 'unsupported' ||
        (!state.isNativeAndroid && state.microphone === 'granted'),
      onAction: () => {
        if (state.isNativeAndroid && state.microphone === 'granted') {
          openAppSettings();
        } else {
          void requestMicrophone().then(() => {
            if (!state.isNativeAndroid) {
              onToast('Microphone status updated.', 'default');
            }
          });
        }
      },
    },
    {
      id: 'notifications' as const,
      title: 'Notifications',
      purpose: 'Keep lock-screen controls and playback alive while your phone is locked.',
      status: state.notifications,
      statusText: formatStatusLabel(state.notifications, {
        granted: 'Allowed · Lock controls active',
        needed: 'Needed · Required for background playback',
        denied: 'Blocked · Turn on in system settings',
        unsupported:
          state.runtimeMode === 'webview-no-bridge'
            ? 'Needs latest APK native bridge'
            : 'Unavailable in this browser',
      }),
      icon: Bell,
      actionLabel:
        state.notifications === 'granted'
          ? state.isNativeAndroid
            ? 'Notification Settings'
            : 'Allowed'
          : state.notifications === 'denied' && !state.isNativeAndroid
            ? 'Blocked'
            : 'Allow Notifications',
      actionDisabled:
        busyKey === 'notifications' ||
        state.notifications === 'unsupported' ||
        (!state.isNativeAndroid && state.notifications === 'granted'),
      onAction: () => {
        void requestNotifications();
      },
    },
    {
      id: 'battery' as const,
      title: 'Unrestricted Battery',
      purpose:
        'Stop Android from pausing music when your phone is locked or while switching apps.',
      status: state.battery,
      statusText: formatStatusLabel(state.battery, {
        granted: 'Unrestricted · Protected from sleep',
        needed: 'Optimized · Android may pause audio',
        unsupported:
          state.runtimeMode === 'webview-no-bridge'
            ? 'Needs latest APK native bridge'
            : 'Android APK setting (not needed in browser)',
      }),
      icon: BatteryCharging,
      actionLabel:
        state.battery === 'granted' ? 'Battery Settings' : 'Allow Always Running',
      actionDisabled: state.battery === 'unsupported',
      onAction: () => requestBattery(),
    },
    {
      id: 'miniWindow' as const,
      title: 'Mini Window (Picture-in-Picture)',
      purpose:
        'Keep music floating while you open Photos, Chrome, Reddit, or other apps.',
      status: state.miniWindow,
      statusText: formatStatusLabel(state.miniWindow, {
        granted: 'Allowed · Floats over other apps',
        needed: 'Off · Required for YouTube over other apps',
        unsupported: state.isNativeAndroid
          ? 'Not supported on this Android device'
          : state.runtimeMode === 'webview-no-bridge'
            ? 'Needs latest APK native bridge'
            : 'Android APK feature (use split-screen in browser)',
      }),
      icon: PictureInPicture2,
      actionLabel:
        state.miniWindow === 'granted' ? 'Mini Window Settings' : 'Allow Mini Window',
      actionDisabled: state.miniWindow === 'unsupported',
      onAction: () => openMiniWindowSettings(),
    },
  ];

  const supportedItems = permissionItems.filter((item) => item.status !== 'unsupported');
  const grantedItems = supportedItems.filter((item) => item.status === 'granted');
  const nextMissing = supportedItems.find((item) => item.status !== 'granted');
  const allReady = supportedItems.length > 0 && !nextMissing;

  const handleGrantNext = () => {
    if (!nextMissing) {
      onClose();
      return;
    }
    nextMissing.onAction();
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex flex-col bg-[#050507] text-[#FAFAFA]"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Permissions"
    >
      {/* Top Bar */}
      <header className="border-b border-white/[0.08] bg-[#050507]/95 pt-safe backdrop-blur-md">
        <div className="mx-auto flex h-[56px] max-w-3xl items-center justify-between gap-3 px-4 sm:px-6 lg:h-[60px]">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Settings"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-200 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-semibold tracking-tight text-[#FAFAFA]">
                Settings
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void refresh();
              onToast('Permission status refreshed.', 'default');
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 pb-[calc(32px+env(safe-area-inset-bottom,0px))] pt-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-8">
          {/* Summary & Guided Next Action */}
          <section className="rounded-2xl border border-white/10 bg-[#0E0E12] p-5">
            <div className="flex items-start gap-3">
              <ShieldCheck
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  allReady ? 'text-emerald-400' : 'text-rose-400'
                }`}
              />
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-[#FAFAFA]">
                  {allReady
                    ? 'All permissions are ready'
                    : state.runtimeMode === 'webview-no-bridge'
                      ? 'Update required — native bridge missing'
                      : 'Review app permissions'}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-zinc-300">
                  {state.runtimeMode === 'native'
                    ? 'Allow these permissions so Noctune can record songs, keep playing when your phone is locked, and float over apps like Photos or Chrome.'
                    : state.runtimeMode === 'webview-no-bridge'
                      ? 'You are inside the Android app shell, but the native Android bridge did not load. This usually means an older APK is installed or NOCTUNE_SERVER_URL is loading a remote copy. Install the latest standalone Noctune-debug.apk from GitHub Releases.'
                      : 'You are viewing Noctune in a web browser. Microphone and Notification checks work here; Battery and Mini Window controls activate inside the Android APK.'}
                </p>
                <p className="mt-2 font-mono text-xs tabular-nums text-zinc-400">
                  {grantedItems.length} of {supportedItems.length} ready
                  <span aria-hidden="true"> · </span>
                  Noctune {appVersion}
                  {state.runtimeMode === 'webview-no-bridge' && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="text-amber-300">Bridge missing</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={handleGrantNext}
                className={`min-h-[46px] flex-1 rounded-xl px-5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  allReady
                    ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                    : 'bg-rose-500 text-white hover:bg-rose-400'
                }`}
              >
                {allReady
                  ? 'All Set — Back to Player'
                  : `Allow ${nextMissing?.title.split(' (')[0]}`}
              </button>
              {state.isNativeAndroid && (
                <button
                  type="button"
                  onClick={openAppSettings}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 text-sm font-medium text-zinc-100 transition-colors hover:bg-white/[0.1] whitespace-nowrap"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>App Info</span>
                </button>
              )}
            </div>
          </section>

          {/* 4 Permissions List */}
          <section aria-label="Permissions list">
            <h3 className="mb-3 text-sm font-semibold text-zinc-200">
              Recording &amp; background playback permissions
            </h3>
            <div className="divide-y divide-white/[0.08] rounded-2xl border border-white/10 bg-[#0E0E12]">
              {permissionItems.map((item) => {
                const Icon = item.icon;
                const isGranted = item.status === 'granted';
                const isUnsupported = item.status === 'unsupported';
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05]">
                        {isGranted ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                        ) : (
                          <Icon
                            className={`h-5 w-5 ${
                              isUnsupported ? 'text-zinc-500' : 'text-amber-300'
                            }`}
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#FAFAFA]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
                          {item.purpose}
                        </p>
                        <p
                          className={`mt-1 text-xs font-medium ${
                            isGranted
                              ? 'text-emerald-300'
                              : isUnsupported
                                ? 'text-zinc-500'
                                : 'text-amber-200'
                          }`}
                        >
                          {item.statusText}
                        </p>
                      </div>
                    </div>

                    {!isUnsupported && (
                      <button
                        type="button"
                        disabled={item.actionDisabled}
                        onClick={item.onAction}
                        className={`min-h-[44px] w-full shrink-0 rounded-xl border px-4 text-xs font-semibold transition-colors whitespace-nowrap sm:w-auto ${
                          isGranted
                            ? 'border-white/15 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.09] disabled:opacity-60'
                            : 'border-rose-400/40 bg-rose-500/15 text-rose-100 hover:bg-rose-500/25 disabled:opacity-50'
                        }`}
                      >
                        {item.actionLabel}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Practical playback tips */}
          <section className="rounded-2xl border border-white/10 bg-[#0E0E12] p-5">
            <h3 className="text-sm font-semibold text-[#FAFAFA]">
              How background listening works
            </h3>
            <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-zinc-300">
              <p>
                <strong className="text-white">
                  Switching apps (Photos, Chrome, Reddit):
                </strong>{' '}
                Tap <strong>Mini</strong> in the top bar (or swipe home while playing)
                to keep YouTube audio running in a floating corner window. Android
                split-screen works as well.
              </p>
              <p>
                <strong className="text-white">Phone locked or in your pocket:</strong>{' '}
                For YouTube streams, use <strong>Pocket Mode → Lock Screen (Black OLED)</strong>{' '}
                so Android keeps the stream active while darkening the screen. Recorded
                or imported songs inside <strong>Downloads</strong> play with the power
                button screen completely off.
              </p>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMiniWindow();
                }}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 text-xs font-semibold text-zinc-100 transition-colors hover:bg-white/[0.1] whitespace-nowrap"
              >
                <PictureInPicture2 className="h-4 w-4" />
                <span>
                  {activeTrack ? 'Test Mini Window' : 'Open Mini Window'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRecorder();
                }}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 text-xs font-semibold text-zinc-100 transition-colors hover:bg-white/[0.1] whitespace-nowrap"
              >
                <Mic className="h-4 w-4" />
                <span>Open Recorder</span>
              </button>
            </div>
          </section>

          {/* Quiet version / Android build note */}
          <p className="text-center font-mono text-[11px] text-zinc-500">
            Noctune {appVersion}
            {state.runtimeMode === 'native' && state.lastPipEvent
              ? ` · ${state.lastPipEvent}`
              : state.runtimeMode === 'webview-no-bridge'
                ? ` · Bridge missing${state.originLabel ? ` · ${state.originLabel}` : ''}`
                : state.originLabel
                  ? ` · Browser · ${state.originLabel}`
                  : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
