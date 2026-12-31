/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "1a1e0a12e67d0ed2fc1577859ffdb54d"
  }, {
    "url": "pwa-512x512.png",
    "revision": "3355ed19e2c6acb7f9b2056702e86985"
  }, {
    "url": "pwa-192x192.png",
    "revision": "e610f59a2d63125cbc7933e2fdad47b1"
  }, {
    "url": "index.html",
    "revision": "3b6f30d594df04ff06c77fc9f2b24e95"
  }, {
    "url": "icon.svg",
    "revision": "c1899865068114c2a4c66cfa91e2d75a"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "9b6ad572b06576aecb39fba5969727b6"
  }, {
    "url": "src/assets/images/night_tape_art_1798598390542.jpg",
    "revision": "8dadbed38310b9e2d880a24f59631c27"
  }, {
    "url": "src/assets/images/hero_obsidian_studio_1798598389172.jpg",
    "revision": "1fbedbe16ab92026512d76e3e955cd34"
  }, {
    "url": "src/assets/images/fallback_vinyl_cover_1798598390710.jpg",
    "revision": "829d1f7e6b3af9df5c3f3b82f78bd38c"
  }, {
    "url": "src/assets/images/ambient_synth_art_1798598389428.jpg",
    "revision": "a161a0286a1ecd807172ebf46e1e11b0"
  }, {
    "url": "assets/index-Bm7UDJjq.js",
    "revision": null
  }, {
    "url": "assets/index-BELuTryL.css",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261231_125343_Chrome_4f7219b9.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230_210842_Chrome_83aada8d.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230_150540_Chrome_e7e7809c.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230_121134_Chrome_db7b12eb.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "9b6ad572b06576aecb39fba5969727b6"
  }, {
    "url": "icon.svg",
    "revision": "c1899865068114c2a4c66cfa91e2d75a"
  }, {
    "url": "pwa-192x192.png",
    "revision": "e610f59a2d63125cbc7933e2fdad47b1"
  }, {
    "url": "pwa-512x512.png",
    "revision": "3355ed19e2c6acb7f9b2056702e86985"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "1a1e0a12e67d0ed2fc1577859ffdb54d"
  }, {
    "url": "manifest.webmanifest",
    "revision": "f1ea66f4d348fef835148a97699086af"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
