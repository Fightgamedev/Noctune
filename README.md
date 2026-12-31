# Noctune

Noctune is a Midnight OLED music player, recorder, and offline audio library built with React, Vite, Tailwind CSS, IndexedDB, and Express.

## Features

- **Offline Library & Playlists** — Import local audio files, organize custom playlists, drag-and-drop (or Move Up/Down) track reordering, and Play Next queue controls.
- **Audio Effects & Playback** — 5-band equalizer with presets (`Flat`, `Bass Boost`, `Vocal`, `Night`, `Rock`, `Electronic`), bass boost, playback speed (`0.5x–2.0x`) with pitch preservation, and a gentle fade-out sleep timer.
- **Recording & Waveform Trimmer** — Record audio directly in the browser (including PipeWire/PulseAudio monitor input support for Firefox on Linux Mint), review and trim clips visually before saving, and edit track titles, artists, albums, genres, and cover art.
- **Open Catalog & Search** — Proxy endpoints for Open Catalog (Audius) trending/search/streaming/downloads and YouTube search/oEmbed metadata.
- **Phone ↔ PC Transfer** — Ephemeral 6-digit in-memory relay for sending tracks between devices (15-minute expiry, zero disk storage).
- **OLED Pocket Mode & Lock-Screen Controls** — Media Session integration and low-power pocket overlay.

## Get the Android `.apk` Automatically via GitHub

This repository includes a Capacitor configuration (`capacitor.config.json`) and a GitHub Actions workflow (`.github/workflows/build-apk.yml`) that builds an installable Android APK in the cloud.

1. Push this repository to GitHub.
2. Open your repository's **Actions** tab.
3. Select the **Build Android APK** workflow run (it starts automatically on pushes to `main`/`master` or tags starting with `v`, and can also be run manually via **Run workflow**).
4. Once finished, download the **`Noctune-debug-apk`** artifact, unzip it, and install `Noctune-debug.apk` on your Android phone.
5. *(Optional)* Push a tag such as `v1.0.0` to automatically attach `Noctune-debug.apk` to a GitHub Release.

### Connecting the APK to Your Backend Server

- **Offline mode (default):** Without extra setup, the APK bundles the built web app (`dist/`). Imported files, recordings, EQ, waveform trimming, playlists, and cover art editing work fully offline on your phone.
- **Online features (Open Catalog, YouTube search, Phone ↔ PC Transfer):** Those features call the Express backend (`/api/*` routes in `server.ts`). To enable them inside the APK, deploy the server somewhere accessible over HTTPS and set a GitHub repository variable named **`NOCTUNE_SERVER_URL`** (under *Settings → Secrets and variables → Actions → Variables*) to that URL (for example `https://your-noctune-server.example.com`). Re-run the **Build Android APK** workflow to generate a connected APK.

## Run Locally (Linux Mint / macOS / Windows)

```bash
npm install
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

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` — Optional key used by AI Studio when configured.
- `APP_URL` — Public base URL where the Express server is hosted.

## Scripts

- `npm run dev` — Start the Express + Vite dev server (`tsx server.ts`).
- `npm run build` — Build the production frontend into `dist/`.
- `npm start` — Run the Express server (`tsx server.ts`).
- `npm run lint` — Type-check with TypeScript (`tsc --noEmit`).
