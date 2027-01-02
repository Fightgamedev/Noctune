interface NoctuneNativeBridge {
  setPlaybackState?: (playing: boolean, title: string, artist: string) => void;
  setKeepScreenOn?: (keepOn: boolean) => void;
  setScreenBrightness?: (brightness: number) => void;
  isPipSupported?: () => boolean;
  isPipAllowed?: () => boolean;
  enterPictureInPicture?: () => void;
  openPipSettings?: () => void;
  getLastPipEvent?: () => string;
  logDebugEvent?: (message: string) => void;
  areNotificationsEnabled?: () => boolean;
  isBatteryUnrestricted?: () => boolean;
  getAppVersion?: () => string;
  openNotificationSettings?: () => void;
  requestNotificationPermission?: () => void;
  requestUnrestrictedBattery?: () => void;
  isMicrophoneGranted?: () => boolean;
  requestMicrophonePermission?: () => void;
  openAppSettings?: () => void;
}

export interface AndroidReadinessStatus {
  buildVersion: string;
  microphoneGranted: boolean;
  notificationsEnabled: boolean;
  batteryUnrestricted: boolean;
  pipSupported: boolean;
  pipAllowed: boolean;
  lastPipEvent: string;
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
    const pipSupported = Boolean(bridge.isPipSupported?.());
    return {
      buildVersion: bridge.getAppVersion?.() || envVersion,
      microphoneGranted: Boolean(bridge.isMicrophoneGranted?.()),
      notificationsEnabled: Boolean(bridge.areNotificationsEnabled?.()),
      batteryUnrestricted: Boolean(bridge.isBatteryUnrestricted?.()),
      pipSupported,
      pipAllowed: pipSupported
        ? typeof bridge.isPipAllowed === 'function'
          ? Boolean(bridge.isPipAllowed())
          : true
        : false,
      lastPipEvent: bridge.getLastPipEvent?.() || 'Ready',
    };
  } catch {
    return {
      buildVersion: envVersion,
      microphoneGranted: false,
      notificationsEnabled: false,
      batteryUnrestricted: false,
      pipSupported: false,
      pipAllowed: false,
      lastPipEvent: 'Status unavailable',
    };
  }
}

export function getDisplayAppVersion(): string {
  const envVersion =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_APP_VERSION
      ? String(import.meta.env.VITE_APP_VERSION).trim()
      : '';
  let raw = envVersion;
  try {
    const nativeVersion = getNativeBridge()?.getAppVersion?.()?.trim();
    if (nativeVersion && nativeVersion !== 'dev') {
      raw = nativeVersion;
    }
  } catch {
    // Fall back to build/default version
  }
  const normalized = !raw || raw === 'dev' ? '1.0' : raw.replace(/^v/i, '');
  return `v${normalized}`;
}

export function openAndroidNotificationSettings(): void {
  try {
    getNativeBridge()?.openNotificationSettings?.();
  } catch {
    // Ignore when bridge is unavailable
  }
}

export function requestAndroidNotificationPermission(): void {
  try {
    const bridge = getNativeBridge();
    if (typeof bridge?.requestNotificationPermission === 'function') {
      bridge.requestNotificationPermission();
    } else {
      bridge?.openNotificationSettings?.();
    }
  } catch {
    // Ignore when bridge is unavailable
  }
}

export function openAndroidPipSettings(): void {
  try {
    getNativeBridge()?.openPipSettings?.();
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

export function isNativeMicrophoneGranted(): boolean {
  try {
    return Boolean(getNativeBridge()?.isMicrophoneGranted?.());
  } catch {
    return false;
  }
}

export function requestAndroidMicrophonePermission(): void {
  try {
    const bridge = getNativeBridge();
    if (typeof bridge?.requestMicrophonePermission === 'function') {
      bridge.requestMicrophonePermission();
    } else {
      bridge?.openAppSettings?.();
    }
  } catch {
    // Ignore when bridge is unavailable
  }
}

export function openAndroidAppSettings(): void {
  try {
    getNativeBridge()?.openAppSettings?.();
  } catch {
    // Ignore when bridge is unavailable
  }
}

export function logNativeDebugEvent(message: string): void {
  try {
    getNativeBridge()?.logDebugEvent?.(message);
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

export function isNativePipAllowed(): boolean {
  const bridge = getNativeBridge();
  if (!bridge) return false;
  try {
    if (!bridge.isPipSupported?.()) return false;
    return typeof bridge.isPipAllowed === 'function' ? Boolean(bridge.isPipAllowed()) : true;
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

export function subscribeNativePipError(onError: (message: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<string>).detail;
    if (typeof detail === 'string' && detail.trim()) {
      onError(detail.trim());
    }
  };
  window.addEventListener('noctune-pip-error', listener);
  return () => window.removeEventListener('noctune-pip-error', listener);
}

export function subscribeNativePermissionsUpdated(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('noctune-permissions-updated', onUpdate);
  return () => window.removeEventListener('noctune-permissions-updated', onUpdate);
}

export function subscribeNativeBridgeReady(onReady: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('noctune-bridge-ready', onReady);
  return () => window.removeEventListener('noctune-bridge-ready', onReady);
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
