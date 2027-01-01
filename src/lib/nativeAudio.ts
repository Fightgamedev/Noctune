interface NoctuneNativeBridge {
  setPlaybackState?: (playing: boolean, title: string, artist: string) => void;
  setKeepScreenOn?: (keepOn: boolean) => void;
  setScreenBrightness?: (brightness: number) => void;
  isPipSupported?: () => boolean;
  enterPictureInPicture?: () => void;
  areNotificationsEnabled?: () => boolean;
  isBatteryUnrestricted?: () => boolean;
  getAppVersion?: () => string;
  openNotificationSettings?: () => void;
  requestUnrestrictedBattery?: () => void;
}

export interface AndroidReadinessStatus {
  buildVersion: string;
  notificationsEnabled: boolean;
  batteryUnrestricted: boolean;
}

function getNativeBridge(): NoctuneNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as {NoctuneNative?: NoctuneNativeBridge}).NoctuneNative;
  return bridge ?? null;
}

export function isNativeAndroidBridgeAvailable(): boolean {
  return Boolean(getNativeBridge());
}

export function getAndroidReadiness(): AndroidReadinessStatus | null {
  const bridge = getNativeBridge();
  if (!bridge) return null;
  const envVersion =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_APP_VERSION
      ? String(import.meta.env.VITE_APP_VERSION)
      : 'dev';
  try {
    return {
      buildVersion: bridge.getAppVersion?.() || envVersion,
      notificationsEnabled: Boolean(bridge.areNotificationsEnabled?.()),
      batteryUnrestricted: Boolean(bridge.isBatteryUnrestricted?.()),
    };
  } catch {
    return {
      buildVersion: envVersion,
      notificationsEnabled: false,
      batteryUnrestricted: false,
    };
  }
}

export function openAndroidNotificationSettings(): void {
  try {
    getNativeBridge()?.openNotificationSettings?.();
  } catch {
    // Ignore when bridge is unavailable
  }
}

export function requestAndroidUnrestrictedBattery(): void {
  try {
    getNativeBridge()?.requestUnrestrictedBattery?.();
  } catch {
    // Ignore when bridge is unavailable
  }
}

export function syncNativePlaybackState(
  isPlaying: boolean,
  title?: string,
  artist?: string
): void {
  try {
    getNativeBridge()?.setPlaybackState?.(
      Boolean(isPlaying),
      title?.trim() || 'Noctune',
      artist?.trim() || 'Playing in background'
    );
  } catch {
    // Ignore when bridge is unavailable (web browser)
  }
}

export function syncNativeKeepScreenOn(keepOn: boolean): void {
  try {
    getNativeBridge()?.setKeepScreenOn?.(Boolean(keepOn));
  } catch {
    // Ignore when bridge is unavailable (web browser)
  }
}

export function syncNativeScreenDim(dim: boolean): void {
  try {
    // 0.01f = minimum hardware backlight; -1f = restore Android system brightness
    getNativeBridge()?.setScreenBrightness?.(dim ? 0.01 : -1.0);
  } catch {
    // Ignore when bridge is unavailable (web browser)
  }
}

export function isNativePipSupported(): boolean {
  try {
    return Boolean(getNativeBridge()?.isPipSupported?.());
  } catch {
    return false;
  }
}

export function enterNativePip(): void {
  try {
    getNativeBridge()?.enterPictureInPicture?.();
  } catch {
    // Ignore when bridge is unavailable (web browser)
  }
}

export function subscribeNativePipMode(onChange: (isInPip: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    onChange(Boolean((event as CustomEvent<boolean>).detail));
  };
  window.addEventListener('noctune-pip-changed', listener);
  return () => window.removeEventListener('noctune-pip-changed', listener);
}

export function subscribeNativeMediaControls(handlers: {
  onPlay: () => void;
  onPause: () => void;
  onToggle: () => void;
  onNext: () => void;
  onPrev: () => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<string>).detail;
    if (detail === 'play') handlers.onPlay();
    else if (detail === 'pause') handlers.onPause();
    else if (detail === 'next') handlers.onNext();
    else if (detail === 'prev') handlers.onPrev();
    else if (detail === 'toggle') handlers.onToggle();
  };
  window.addEventListener('noctune-native-control', listener);
  return () => window.removeEventListener('noctune-native-control', listener);
}
