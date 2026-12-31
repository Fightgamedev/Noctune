import {Check, Plus, X} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import type {Playlist, Track} from '../types/music';

interface PlaylistPickerModalProps {
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onToggleTrack: (playlistId: string, track: Track) => Promise<void>;
  onCreateAndAdd: (name: string, track: Track) => Promise<void>;
}

export function PlaylistPickerModal({
  track,
  playlists,
  onClose,
  onToggleTrack,
  onCreateAndAdd,
}: PlaylistPickerModalProps) {
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  if (!track) return null;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    try {
      await onCreateAndAdd(newName.trim(), track);
      setNewName('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Add to playlist"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0E0E12] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-zinc-100">Add to playlist</h2>
            <p className="mt-0.5 truncate text-xs text-zinc-400">
              {track.title} · {track.artist}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 max-h-60 space-y-1.5 overflow-y-auto pr-1">
          {playlists.length === 0 ? (
            <p className="py-4 text-center text-xs text-zinc-500">
              No playlists yet. Create one below.
            </p>
          ) : (
            playlists.map((pl) => {
              const included = pl.trackIds.includes(track.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => void onToggleTrack(pl.id, track)}
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">{pl.name}</p>
                    <p className="font-mono text-[11px] tabular-nums text-zinc-500">
                      {pl.trackIds.length} tracks
                    </p>
                  </div>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                      included
                        ? 'border-rose-500 bg-rose-500 text-white'
                        : 'border-white/20 text-transparent'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                </button>
              );
            })
          )}
        </div>

        <form onSubmit={(e) => void handleCreate(e)} className="mt-5 flex gap-2 border-t border-white/[0.07] pt-4">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist name..."
            maxLength={60}
            className="min-h-[44px] flex-1 rounded-xl border border-white/[0.08] bg-[#050507] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !newName.trim()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#050507] hover:bg-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Create
          </button>
        </form>
      </div>
    </div>
  );
}
