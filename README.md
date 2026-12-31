# Noctune

**[Download Noctune for Android (.apk)](releases/latest/download/Noctune-debug.apk)**

*Direct 1-click download — no need to open the Actions tab. After pushing this repository once, GitHub builds and publishes `Noctune-debug.apk` to the `latest` Release automatically so the link above always downloads the newest build.*

---

Noctune is a Midnight OLED music player, recorder, and offline audio library built with React, Vite, Tailwind CSS, IndexedDB, and Express.

## Features

- **Easy-to-Read Low-Vision Design** — High-contrast typography, larger touch targets, balanced Quick Picks grid, and a one-tap **Large Text** toggle that scales text, contrast, borders, sliders, and focus outlines across the whole app.
- **Remembered Searches & History** — Saves your recent searches, recently played searched songs, and last YouTube search results across reloads for one-tap replay.
- **Offline Library & Playlists** — Import local audio files, organize custom playlists, drag-and-drop (or Move Up/Down) track reordering, and Play Next queue controls.
- **Audio Effects & Playback** — 5-band equalizer with presets (`Flat`, `Bass Boost`, `Vocal`, `Night`, `Rock`, `Electronic`), bass boost, playback speed (`0.5x–2.0x`) with pitch preservation, and a gentle fade-out sleep timer.
- **Recording & Waveform Trimmer** — Record audio directly in the browser (including PipeWire/PulseAudio monitor input support for Firefox on Linux Mint), review and trim clips visually before saving, and edit track titles, artists, albums, genres, and cover art.
- **Open Catalog & Search** — Proxy endpoints for Open Catalog (Audius) trending/search/streaming/downloads and YouTube search/oEmbed metadata.
- **Phone ↔ PC Transfer** — Ephemeral 6-digit in-memory relay for sending tracks between devices (15-minute expiry, zero disk storage).
- **OLED Pocket Mode & Lock-Screen Controls** — Media Session integration and low-power pocket overlay.

## Connecting the APK to Your Backend Server (Optional)

- **Offline mode (default):** Out of the box, the APK bundles the built web app (`dist/`). Imported songs, recordings, saved history, Large Text mode, EQ, waveform trimming, playlists, and cover art editing work fully offline on your phone.
- **Online features (Open Catalog, YouTube search, Phone ↔ PC Transfer):** These call the Express backend (`/api/*` routes in `server.ts`). Deploy the server somewhere over HTTPS, add a GitHub repository variable named **`NOCTUNE_SERVER_URL`** (*Settings → Secrets and variables → Actions → Variables*) with that URL, and re-run **Build Android APK** to refresh the direct-download link above.

## Install on Android

1. Tap **[Download Noctune for Android (.apk)](releases/latest/download/Noctune-debug.apk)** on your phone.
2. Open the downloaded **`Noctune-debug.apk`** file.
3. If Android asks, allow installs from your browser/files app, then tap **Install**.

*(You can also browse all builds under the repository's **Releases** page.)*

## Run Locally (Linux Mint / macOS / Windows)

```bash
npm install --legacy-peer-deps
cp .env.example .env
npm run dev
```

For production:

```bash
npm run build
npm start
```

### Linux Mint Desktop Audio Capture (Firefox)

To record system/tab audio cleanly in Firefox on Linux Mint:

```bash
sudo apt install -y pavucontrol && pavucontrol
```

Open Noctune's **Record** tab, select the **Monitor** input device for your speakers/headphones, and route Firefox playback to that output inside `pavucontrol`.

## Build the `.apk` Locally on Linux Mint

Requirements: **Node.js 22+**, **Java 21 (JDK)**, and the **Android SDK** (or Android Studio).

```bash
npm install --legacy-peer-deps
npm run build
npm install --no-save --legacy-peer-deps @capacitor/core@7.6.11 @capacitor/cli@7.6.11 @capacitor/android@7.6.11
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
```

The generated file will be located at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Scripts

- `npm run dev` — Start the Express + Vite dev server (`tsx server.ts`).
- `npm run build` — Build the production frontend into `dist/`.
- `npm start` — Run the Express server (`tsx server.ts`).
- `npm run lint` — Type-check with TypeScript (`tsc --noEmit`).
