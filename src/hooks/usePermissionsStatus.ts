import {useCallback, useEffect, useState} from 'react';
import {
  getAndroidReadiness,
  getDisplayAppVersion,
  isNativeAndroidBridgeAvailable,
  openAndroidAppSettings,
  openAndroidNotificationSettings,
  openAndroidPipSettings,
  requestAndroidMicrophonePermission,
  requestAndroidNotificationPermission,
  requestAndroidUnrestrictedBattery,
  subscribeNativeBridgeReady,
  subscribeNativePermissionsUpdated,
} from '../lib/nativeAudio';

export type PermissionState = 'granted' | 'needed' | 'denied' | 'unsupported';

export interface UnifiedPermissionsState {
  isNativeAndroid: boolean;
  buildVersion: string;
  lastPipEvent: string;
  microphone: PermissionState;
  notifications: PermissionState;
  battery: PermissionState;
  miniWindow: PermissionState;
  pipSupported: boolean;
}

function getInitialState(): UnifiedPermissionsState {
  const native = isNativeAndroidBridgeAvailable();
  if (native) {
    const r = getAndroidReadiness();
    return {
      isNativeAndroid: true,
      buildVersion: getDisplayAppVersion(),
      lastPipEvent: r?.lastPipEvent || 'Ready',
      microphone: r?.microphoneGranted ? 'granted' : 'needed',
      notifications: r?.notificationsEnabled ? 'granted' : 'needed',
      battery: r?.batteryUnrestricted ? 'granted' : 'needed',
      miniWindow: !r?.pipSupported ? 'unsupported' : r.pipAllowed ? 'granted' : 'needed',
      pipSupported: Boolean(r?.pipSupported),
    };
  }

  const webMicSupported =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function';
  const webNotifSupported = typeof window !== 'undefined' && 'Notification' in window;
  const webNotifPerm: PermissionState = !webNotifSupported
    ? 'unsupported'
    : Notification.permission === 'granted'
      ? 'granted'
      : Notification.permission === 'denied'
        ? 'denied'
        : 'needed';

  return {
    isNativeAndroid: false,
    buildVersion: getDisplayAppVersion(),
    lastPipEvent: '',
    microphone: webMicSupported ? 'needed' : 'unsupported',
    notifications: webNotifPerm,
    battery: 'unsupported',
    miniWindow: 'unsupported',
    pipSupported: false,
  };
}

export function usePermissionsStatus(active: boolean) {
  const [state, setState] = useState<UnifiedPermissionsState>(getInitialState);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const native = isNativeAndroidBridgeAvailable();
    if (native) {
      const r = getAndroidReadiness();
      setState({
        isNativeAndroid: true,
        buildVersion: getDisplayAppVersion(),
        lastPipEvent: r?.lastPipEvent || 'Ready',
        microphone: r?.microphoneGranted ? 'granted' : 'needed',
        notifications: r?.notificationsEnabled ? 'granted' : 'needed',
        battery: r?.batteryUnrestricted ? 'granted' : 'needed',
        miniWindow: !r?.pipSupported ? 'unsupported' : r.pipAllowed ? 'granted' : 'needed',
        pipSupported: Boolean(r?.pipSupported),
      });
      return;
    }

    let micState: PermissionState =
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
        ? 'needed'
        : 'unsupported';

    if (micState !== 'unsupported' && navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        micState =
          res.state === 'granted' ? 'granted' : res.state === 'denied' ? 'denied' : 'needed';
      } catch {
        // Some browsers (Safari/older WebViews) reject 'microphone' permission query
      }
    }

    const webNotifSupported = typeof window !== 'undefined' && 'Notification' in window;
    const notifState: PermissionState = !webNotifSupported
      ? 'unsupported'
      : Notification.permission === 'granted'
        ? 'granted'
        : Notification.permission === 'denied'
          ? 'denied'
          : 'needed';

    setState({
      isNativeAndroid: false,
      buildVersion: getDisplayAppVersion(),
      lastPipEvent: '',
      microphone: micState,
      notifications: notifState,
      battery: 'unsupported',
      miniWindow: 'unsupported',
      pipSupported: false,
    });
  }, []);

  useEffect(() => {
    if (!active) return;
    void refresh();
    const handleFocus = () => void refresh();
    const unsubPerms = subscribeNativePermissionsUpdated(handleFocus);
    const unsubReady = subscribeNativeBridgeReady(handleFocus);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      unsubPerms();
      unsubReady();
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [active, refresh]);

  const requestMicrophone = useCallback(async () => {
    if (isNativeAndroidBridgeAvailable()) {
      requestAndroidMicrophonePermission();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    setBusyKey('microphone');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      stream.getTracks().forEach((t) => t.stop());
      setState((prev) => ({...prev, microphone: 'granted'}));
    } catch (err) {
      if (err instanceof Error && err.name === 'NotAllowedError') {
        setState((prev) => ({...prev, microphone: 'denied'}));
      }
    } finally {
      setBusyKey(null);
      void refresh();
    }
  }, [refresh]);

  const requestNotifications = useCallback(async () => {
    if (isNativeAndroidBridgeAvailable()) {
      const currentlyGranted = state.notifications === 'granted';
      if (currentlyGranted) {
        openAndroidNotificationSettings();
      } else {
        requestAndroidNotificationPermission();
      }
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    setBusyKey('notifications');
    try {
      await Notification.requestPermission();
    } catch {
      // Ignore blocked browser prompt errors
    } finally {
      setBusyKey(null);
      void refresh();
    }
  }, [refresh, state.notifications]);

  const requestBattery = useCallback(() => {
    if (!isNativeAndroidBridgeAvailable()) return;
    requestAndroidUnrestrictedBattery();
  }, []);

  const openMiniWindowSettings = useCallback(() => {
    if (!isNativeAndroidBridgeAvailable()) return;
    openAndroidPipSettings();
  }, []);

  const openAppSettings = useCallback(() => {
    if (!isNativeAndroidBridgeAvailable()) return;
    openAndroidAppSettings();
  }, []);

  return {
    state,
    busyKey,
    refresh,
    requestMicrophone,
    requestNotifications,
    requestBattery,
    openMiniWindowSettings,
    openAppSettings,
  };
}
