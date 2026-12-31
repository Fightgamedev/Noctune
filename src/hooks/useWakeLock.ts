import {useCallback, useEffect, useRef, useState} from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}

export function useWakeLock(active: boolean) {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  const release = useCallback(async () => {
    const s = sentinelRef.current;
    sentinelRef.current = null;
    if (s && !s.released) {
      try {
        await s.release();
      } catch {
        // Ignore release errors
      }
    }
    setIsLocked(false);
  }, []);

  const request = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !('wakeLock' in navigator) ||
      document.visibilityState !== 'visible'
    ) {
      return false;
    }
    try {
      const nav = navigator as unknown as {
        wakeLock: {request: (type: 'screen') => Promise<WakeLockSentinelLike>};
      };
      const sentinel = await nav.wakeLock.request('screen');
      sentinelRef.current = sentinel;
      setIsLocked(true);
      sentinel.addEventListener('release', () => {
        setIsLocked(false);
      });
      return true;
    } catch {
      setIsLocked(false);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!active) {
      void release();
      return;
    }

    void request();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && active) {
        void request();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void release();
    };
  }, [active, release, request]);

  return {isLocked};
}
