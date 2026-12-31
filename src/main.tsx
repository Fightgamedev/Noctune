import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {isStandaloneNativeApp} from './lib/api';

if (import.meta.env.PROD) {
  if (isStandaloneNativeApp()) {
    // Native Capacitor APKs already bundle all assets locally.
    // Unregister any old Service Worker left behind from earlier APK installs so
    // stale Workbox caches never serve outdated JS/CSS bundles after an upgrade.
    if ('serviceWorker' in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .then(async () => {
          if ('caches' in window) {
            const keys = await window.caches.keys();
            await Promise.all(keys.map((k) => window.caches.delete(k)));
          }
          if (hadController) {
            try {
              const flag = 'noctune_sw_purged_v1';
              if (!window.sessionStorage.getItem(flag)) {
                window.sessionStorage.setItem(flag, '1');
                window.location.reload();
              }
            } catch {
              // Ignore storage errors
            }
          }
        })
        .catch(() => {
          // Ignore cleanup errors
        });
    }
  } else {
    registerSW({immediate: true});
  }
}

createRoot(document.getElementById('root')!).render(<App />);
