import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {Playlist, StorageEstimateInfo, Track} from '../types/music';

interface AudioBlobRecord {
  trackId: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  savedAt: number;
}

interface ArtworkBlobRecord {
  trackId: string;
  blob: Blob;
}

interface NocturneDB extends DBSchema {
  tracks: {
    key: string;
    value: Track;
    indexes: {'by-source': string; 'by-addedAt': number};
  };
  audioBlobs: {
    key: string;
    value: AudioBlobRecord;
  };
  artworkBlobs: {
    key: string;
    value: ArtworkBlobRecord;
  };
  playlists: {
    key: string;
    value: Playlist;
  };
}

let dbPromise: Promise<IDBPDatabase<NocturneDB>> | null = null;

function getDB(): Promise<IDBPDatabase<NocturneDB>> {
  if (!dbPromise) {
    dbPromise = openDB<NocturneDB>('nocturne_music_db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tracks')) {
          const trackStore = db.createObjectStore('tracks', {keyPath: 'id'});
          trackStore.createIndex('by-source', 'source');
          trackStore.createIndex('by-addedAt', 'addedAt');
        }
        if (!db.objectStoreNames.contains('audioBlobs')) {
          db.createObjectStore('audioBlobs', {keyPath: 'trackId'});
        }
        if (!db.objectStoreNames.contains('artworkBlobs')) {
          db.createObjectStore('artworkBlobs', {keyPath: 'trackId'});
        }
        if (!db.objectStoreNames.contains('playlists')) {
          db.createObjectStore('playlists', {keyPath: 'id'});
        }
      },
    });
  }
  return dbPromise;
}

export async function getAllSavedTracks(): Promise<Track[]> {
  const db = await getDB();
  const list = await db.getAll('tracks');
  return list.sort((a, b) => b.addedAt - a.addedAt);
}

export async function saveTrackMetadata(track: Track): Promise<void> {
  const db = await getDB();
  await db.put('tracks', track);
}

export async function saveOfflineTrack(
  track: Track,
  audioBlob: Blob,
  artworkBlob?: Blob | null
): Promise<Track> {
  const db = await getDB();
  const updatedTrack: Track = {
    ...track,
    isOfflineCached: true,
    fileSizeBytes: audioBlob.size,
    mimeType: audioBlob.type || 'audio/mpeg',
    addedAt: track.addedAt || Date.now(),
  };

  const tx = db.transaction(['tracks', 'audioBlobs', 'artworkBlobs'], 'readwrite');
  await tx.objectStore('tracks').put(updatedTrack);
  await tx.objectStore('audioBlobs').put({
    trackId: updatedTrack.id,
    blob: audioBlob,
    mimeType: updatedTrack.mimeType || 'audio/mpeg',
    sizeBytes: audioBlob.size,
    savedAt: Date.now(),
  });
  if (artworkBlob) {
    await tx.objectStore('artworkBlobs').put({
      trackId: updatedTrack.id,
      blob: artworkBlob,
    });
  }
  await tx.done;
  return updatedTrack;
}

export async function getAudioBlob(trackId: string): Promise<Blob | null> {
  const db = await getDB();
  const record = await db.get('audioBlobs', trackId);
  return record ? record.blob : null;
}

export async function getArtworkBlob(trackId: string): Promise<Blob | null> {
  const db = await getDB();
  const record = await db.get('artworkBlobs', trackId);
  return record ? record.blob : null;
}

export async function saveArtworkBlob(trackId: string, blob: Blob): Promise<void> {
  const db = await getDB();
  await db.put('artworkBlobs', {trackId, blob});
}

export async function deleteArtworkBlob(trackId: string): Promise<void> {
  const db = await getDB();
  await db.delete('artworkBlobs', trackId);
}

export async function deleteOfflineAudio(trackId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['tracks', 'audioBlobs', 'artworkBlobs'], 'readwrite');
  await tx.objectStore('audioBlobs').delete(trackId);
  await tx.objectStore('artworkBlobs').delete(trackId);
  const existing = await tx.objectStore('tracks').get(trackId);
  if (existing) {
    if (existing.source === 'local') {
      await tx.objectStore('tracks').delete(trackId);
    } else {
      await tx.objectStore('tracks').put({
        ...existing,
        isOfflineCached: false,
        fileSizeBytes: undefined,
      });
    }
  }
  await tx.done;
}

export async function deleteSavedTrack(trackId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['tracks', 'audioBlobs', 'artworkBlobs', 'playlists'], 'readwrite');
  await tx.objectStore('tracks').delete(trackId);
  await tx.objectStore('audioBlobs').delete(trackId);
  await tx.objectStore('artworkBlobs').delete(trackId);
  const playlists = await tx.objectStore('playlists').getAll();
  for (const pl of playlists) {
    if (pl.trackIds.includes(trackId)) {
      await tx.objectStore('playlists').put({
        ...pl,
        trackIds: pl.trackIds.filter((id) => id !== trackId),
        updatedAt: Date.now(),
      });
    }
  }
  await tx.done;
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  const db = await getDB();
  const list = await db.getAll('playlists');
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function savePlaylist(playlist: Playlist): Promise<void> {
  const db = await getDB();
  await db.put('playlists', playlist);
}

export async function deletePlaylist(playlistId: string): Promise<void> {
  const db = await getDB();
  await db.delete('playlists', playlistId);
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  const db = await getDB();
  const [tracks, blobs] = await Promise.all([db.getAll('tracks'), db.getAll('audioBlobs')]);

  const totalBlobBytes = blobs.reduce((sum, b) => sum + (b.sizeBytes || 0), 0);
  const cachedTrackCount = tracks.filter((t) => t.source === 'audius' && t.isOfflineCached).length;
  const localTrackCount = tracks.filter((t) => t.source === 'local').length;

  let usedBytes = totalBlobBytes;
  let quotaBytes = 500 * 1024 * 1024;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') usedBytes = Math.max(est.usage, totalBlobBytes);
      if (typeof est.quota === 'number' && est.quota > 0) quotaBytes = est.quota;
    } catch {
      // Ignore unsupported estimate errors
    }
  }

  return {
    usedBytes,
    quotaBytes,
    cachedTrackCount,
    localTrackCount,
    totalBlobBytes,
  };
}
