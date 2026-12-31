interface NoctuneNativeBridge {
  setPlaybackState?: (playing: boolean, title: string, artist: string) => void;
  setKeepScreenOn?: (keepOn: boolean) => void;
}

function getNativeBridge(): NoctuneNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as {NoctuneNative?: NoctuneNativeBridge}).NoctuneNative;
  return bridge ?? null;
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

export function subscribeNativeMediaControls(handlers: {
  onToggle: () => void;
  onNext: () => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<string>).detail;
    if (detail === 'next') handlers.onNext();
    else if (detail === 'toggle') handlers.onToggle();
  };
  window.addEventListener('noctune-native-control', listener);
  return () => window.removeEventListener('noctune-native-control', listener);
}
