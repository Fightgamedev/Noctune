export type TrackSource = 'audius' | 'local' | 'youtube';

export type RepeatMode = 'off' | 'all' | 'one';

export type AppView = 'listen' | 'downloads' | 'playlists' | 'record';

export interface Track {
  id: string;
  source: TrackSource;
  title: string;
  artist: string;
  album?: string;
  genre: string;
  duration: number;
  artworkUrl: string | null;
  streamUrl?: string;
  audiusId?: string;
  youtubeId?: string;
  playCount?: number;
  isDownloadable: boolean;
  isOfflineCached: boolean;
  fileSizeBytes?: number;
  mimeType?: string;
  addedAt: number;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ToastMessage {
  id: string;
  message: string;
  variant: 'default' | 'success' | 'error';
}

export interface StorageEstimateInfo {
  usedBytes: number;
  quotaBytes: number;
  cachedTrackCount: number;
  localTrackCount: number;
  totalBlobBytes: number;
}
