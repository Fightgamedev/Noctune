import {ListMusic, Play, Plus, Trash2} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import type {Playlist, Track} from '../types/music';
import {TrackRow} from './TrackRow';

interface PlaylistsViewProps {
  playlists: Playlist[];
  allTracksMap: Map<string, Track>;
  selectedPlaylistId: string | null;
  activeTrackId: string | null;
  isPlaying: boolean;
  onSelectPlaylist: (id: string | null) => void;
  onCreatePlaylist: (name: string, description: string) => Promise<void>;
  onDeletePlaylist: (id: string) => Promise<void>;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  onReorderPlaylist: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onPlayNext: (track: Track) => void;
  onEditTrack: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
}

export function PlaylistsView({
  playlists,
  allTracksMap,
  selectedPlaylistId,
  activeTrackId,
  isPlaying,
  onSelectPlaylist,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveTrackFromPlaylist,
  onReorderPlaylist,
  onPlayTrack,
  onPlayNext,
  onEditTrack,
  onAddToPlaylist,
}: PlaylistsViewProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const selected = playlists.find((p) => p.id === selectedPlaylistId) || null;
  const selectedTracks = selected
    ? selected.trackIds
        .map((id) => allTracksMap.get(id))
        .filter((t): t is Track => Boolean(t))
    : [];

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await onCreatePlaylist(name.trim(), description.trim());
      setName('');
      setDescription('');
      setShowForm(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            {selected ? selected.name : 'Playlists'}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {selected
              ? selected.description || `${selectedTracks.length} saved tracks`
              : 'Mix YouTube audio, Open Catalog tracks, and offline files in one list.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {selected ? (
            <>
              <button
                type="button"
                onClick={() => onSelectPlaylist(null)}
                className="min-h-[40px] rounded-xl border border-white/10 bg-[#0E0E12] px-4 text-xs font-medium text-zinc-200 hover:bg-white/10 whitespace-nowrap"
              >
                All
              </button>
              {selectedTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPlayTrack(selectedTracks[0], selectedTracks)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#050507] hover:bg-white whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Play
                </button>
              )}
              <button
                type="button"
                onClick={() => void onDeletePlaylist(selected.id)}
                aria-label={`Delete playlist ${selected.name}`}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#050507] hover:bg-white whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              New Playlist
            </button>
          )}
        </div>
      </div>

      {showForm && !selected && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Playlist name"
              required
              maxLength={60}
              className="min-h-[44px] rounded-xl border border-white/[0.08] bg-[#050507] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional note"
              maxLength={120}
              className="min-h-[44px] rounded-xl border border-white/[0.08] bg-[#050507] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500/60 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-[38px] rounded-lg px-4 text-xs text-zinc-400 hover:text-zinc-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating || !name.trim()}
              className="min-h-[38px] rounded-lg bg-[#FAFAFA] px-4 text-xs font-semibold text-[#050507] hover:bg-white disabled:opacity-50"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {selected ? (
        selectedTracks.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-10 text-center">
            <ListMusic className="mx-auto h-7 w-7 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-200">Playlist is empty</p>
            <p className="mt-1 text-xs text-zinc-500">
              Use the + icon on any track in Listen or Downloads to add songs here.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {selectedTracks.length > 1 && (
              <p className="px-2 pb-1 text-[11px] text-zinc-500">
                Drag tracks on desktop (or use ⋮ → Move Up/Down) to reorder.
              </p>
            )}
            <div className="divide-y divide-white/[0.05]">
              {selectedTracks.map((track, idx) => (
                <div
                  key={`${track.id}-${idx}`}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (overIndex !== idx) setOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (overIndex === idx) setOverIndex(null);
                  }}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== idx) {
                      void onReorderPlaylist(selected.id, dragIndex, idx);
                    }
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  className={`rounded-xl transition-colors ${
                    overIndex === idx && dragIndex !== idx
                      ? 'border-t-2 border-rose-500 bg-rose-500/[0.05]'
                      : dragIndex === idx
                        ? 'opacity-50'
                        : ''
                  }`}
                >
                  <TrackRow
                    track={track}
                    index={idx}
                    isActive={activeTrackId === track.id}
                    isPlaying={isPlaying}
                    isDownloading={false}
                    showDragHandle={selectedTracks.length > 1}
                    canMoveUp={idx > 0}
                    canMoveDown={idx < selectedTracks.length - 1}
                    onPlayToggle={(t) => onPlayTrack(t, selectedTracks)}
                    onPlayNext={onPlayNext}
                    onEditTrack={onEditTrack}
                    onMoveUp={() => void onReorderPlaylist(selected.id, idx, idx - 1)}
                    onMoveDown={() => void onReorderPlaylist(selected.id, idx, idx + 1)}
                    onAddToPlaylist={onAddToPlaylist}
                    onRemoveFromPlaylist={(t) => void onRemoveTrackFromPlaylist(selected.id, t.id)}
                  />
                </div>
              ))}
            </div>
          </div>
        )
      ) : playlists.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-10 text-center">
          <ListMusic className="mx-auto h-7 w-7 text-zinc-600" />
          <p className="mt-3 text-sm font-medium text-zinc-200">No playlists yet</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500">
            Create a playlist to group your favorite YouTube audio and offline downloads.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => onSelectPlaylist(pl.id)}
              className="flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0E0E12] p-5 text-left transition-colors hover:border-white/[0.16] hover:bg-[#16161C]"
            >
              <div>
                <h2 className="truncate text-base font-semibold text-zinc-100">{pl.name}</h2>
                <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                  {pl.description || 'On-device playlist'}
                </p>
              </div>
              <p className="mt-5 font-mono text-[11px] tabular-nums text-zinc-500">
                {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
