import {ImagePlus, Loader2, Save, Trash2, X} from 'lucide-react';
import {useEffect, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import type {Track} from '../types/music';
import {CoverArt} from './CoverArt';

interface TrackEditModalProps {
  track: Track | null;
  onClose: () => void;
  onSave: (
    track: Track,
    updates: {title: string; artist: string; album: string; genre: string},
    newArtworkBlob: Blob | null,
    resetArtwork: boolean
  ) => Promise<void>;
}

async function resizeImageToSquareBlob(file: File, maxSize = 512): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = maxSize;
    canvas.height = maxSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    const side = Math.min(img.width, img.height);
    const sx = (img.width - side) / 2;
    const sy = (img.height - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSize, maxSize);
    return await new Promise<Blob>((resolve) => {
      canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.88);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function TrackEditModal({track, onClose, onSave}: TrackEditModalProps) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [genre, setGenre] = useState('');
  const [artworkBlob, setArtworkBlob] = useState<Blob | null>(null);
  const [artworkPreviewUrl, setArtworkPreviewUrl] = useState<string | null>(null);
  const [resetArtwork, setResetArtwork] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!track) return;
    setTitle(track.title);
    setArtist(track.artist);
    setAlbum(track.album || '');
    setGenre(track.genre || '');
    setArtworkBlob(null);
    setResetArtwork(false);
    setArtworkPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [track]);

  useEffect(() => {
    return () => {
      if (artworkPreviewUrl) URL.revokeObjectURL(artworkPreviewUrl);
    };
  }, [artworkPreviewUrl]);

  if (!track) return null;

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const resized = await resizeImageToSquareBlob(file, 512);
    if (artworkPreviewUrl) URL.revokeObjectURL(artworkPreviewUrl);
    setArtworkBlob(resized);
    setResetArtwork(false);
    setArtworkPreviewUrl(URL.createObjectURL(resized));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSave(
        track,
        {
          title: title.trim(),
          artist: artist.trim() || 'Unknown Artist',
          album: album.trim(),
          genre: genre.trim() || 'Local Audio',
        },
        artworkBlob,
        resetArtwork
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-track-title"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl border border-white/[0.1] bg-[#0E0E12] p-5 pb-7 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15 sm:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between">
          <h2 id="edit-track-title" className="text-sm font-semibold text-zinc-100">
            Edit Track Details
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cover art picker */}
        <div className="mt-4 flex items-center gap-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/10">
            {artworkPreviewUrl ? (
              <img
                src={artworkPreviewUrl}
                alt="New cover art preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <CoverArt
                trackId={track.id}
                src={resetArtwork ? null : track.artworkUrl}
                alt={track.title}
                preferOfflineBlob={!resetArtwork && track.isOfflineCached}
                className="h-full w-full rounded-2xl"
              />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleImagePick(e)}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.12]"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Change Cover</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (artworkPreviewUrl) URL.revokeObjectURL(artworkPreviewUrl);
                setArtworkPreviewUrl(null);
                setArtworkBlob(null);
                setResetArtwork(true);
              }}
              className="inline-flex items-center gap-1.5 px-1 text-[11px] text-zinc-500 hover:text-zinc-300"
            >
              <Trash2 className="h-3 w-3" />
              <span>Reset artwork</span>
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-zinc-400">Title</span>
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#050507] px-3 text-xs text-zinc-100 outline-none focus:border-rose-500/60"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-zinc-400">Artist</span>
            <input
              type="text"
              maxLength={100}
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#050507] px-3 text-xs text-zinc-100 outline-none focus:border-rose-500/60"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-400">Album</span>
              <input
                type="text"
                maxLength={100}
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                placeholder="Optional"
                className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#050507] px-3 text-xs text-zinc-100 outline-none focus:border-rose-500/60"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-400">Genre</span>
              <input
                type="text"
                maxLength={60}
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#050507] px-3 text-xs text-zinc-100 outline-none focus:border-rose-500/60"
              />
            </label>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-white/10 px-4 text-xs font-medium text-zinc-300 hover:bg-white/[0.06]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#FAFAFA] px-5 text-xs font-semibold text-[#050507] hover:bg-white disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>Save Changes</span>
          </button>
        </div>
      </form>
    </div>
  );
}
