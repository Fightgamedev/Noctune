export const STUDIO_ASSETS = {
  heroStudio: '/src/assets/images/hero_obsidian_studio_1798598389172.jpg',
  vinylFallback: '/src/assets/images/fallback_vinyl_cover_1798598390710.jpg',
  ambientSynth: '/src/assets/images/ambient_synth_art_1798598389428.jpg',
  nightTape: '/src/assets/images/night_tape_art_1798598390542.jpg',
} as const;

export const FALLBACK_COVERS = [
  STUDIO_ASSETS.vinylFallback,
  STUDIO_ASSETS.ambientSynth,
  STUDIO_ASSETS.nightTape,
];

export const DISCOVER_GENRES = [
  'All',
  'Electronic',
  'Lo-Fi',
  'Hip-Hop/Rap',
  'Ambient',
  'Indie',
  'House',
  'R&B/Soul',
  'Jazz',
] as const;

export function getFallbackArtwork(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_COVERS[hash % FALLBACK_COVERS.length];
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}:${String(remMins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatPlayCount(count?: number): string {
  if (!count || count <= 0) return '';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M plays`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K plays`;
  return `${count} plays`;
}
