import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Copy,
  Download,
  Loader2,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {buildApiUrl, safeFetchJson} from '../lib/api';
import {copyTextSafely} from '../lib/captureLink';
import {formatBytes, formatDuration} from '../lib/constants';
import {buildSafeAudioFilename, triggerBlobDownload} from '../lib/downloadFile';
import {getAudioBlob} from '../lib/db';
import type {Track} from '../types/music';

interface RemoteTransferItem {
  id: string;
  title: string;
  artist: string;
  duration: number;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: number;
}

interface TransferModalProps {
  open: boolean;
  initialCode?: string;
  offlineTracks: Track[];
  onClose: () => void;
  onReceiveTrack: (
    blob: Blob,
    meta: {title: string; artist: string; duration: number; mimeType: string}
  ) => Promise<void>;
  onToast: (message: string, variant?: 'default' | 'success' | 'error') => void;
}

export function TransferModal({
  open,
  initialCode = '',
  offlineTracks,
  onClose,
  onReceiveTrack,
  onToast,
}: TransferModalProps) {
  const [tab, setTab] = useState<'send' | 'receive'>(initialCode ? 'receive' : 'send');
  const [roomCode, setRoomCode] = useState<string>('');
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [sentItems, setSentItems] = useState<RemoteTransferItem[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  const [receiveCode, setReceiveCode] = useState(initialCode);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [remoteItems, setRemoteItems] = useState<RemoteTransferItem[]>([]);
  const [downloadingItemId, setDownloadingItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && initialCode) {
      setTab('receive');
      setReceiveCode(initialCode);
    }
  }, [initialCode, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  const toggleTrack = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const ensureRoom = async (): Promise<string | null> => {
    if (roomCode) return roomCode;
    setCreatingRoom(true);
    setError(null);
    try {
      const {res, data} = await safeFetchJson<{code?: string; error?: string}>(
        buildApiUrl('/api/transfer/room'),
        {method: 'POST'},
        'Phone-to-PC transfer needs a Noctune server URL when used from the standalone APK.'
      );
      if (!res.ok || !data.code) throw new Error(data.error || 'Could not start transfer room.');
      setRoomCode(data.code);
      return data.code;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create transfer room.');
      return null;
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleSendSelected = async () => {
    const targets = offlineTracks.filter((t) => selectedIds.has(t.id));
    if (targets.length === 0) return;
    const code = await ensureRoom();
    if (!code) return;

    setSending(true);
    setError(null);
    try {
      for (const track of targets) {
        const blob = await getAudioBlob(track.id);
        if (!blob) continue;
        const mime = blob.type || track.mimeType || 'audio/mpeg';
        const filename = buildSafeAudioFilename(track.title, track.artist, mime);
        const {res, data} = await safeFetchJson<{
          item?: RemoteTransferItem;
          error?: string;
        }>(
          buildApiUrl(`/api/transfer/room/${encodeURIComponent(code)}/upload`),
          {
            method: 'POST',
            headers: {
              'Content-Type': mime,
              'x-track-title': encodeURIComponent(track.title),
              'x-track-artist': encodeURIComponent(track.artist),
              'x-track-duration': String(Math.round(track.duration || 0)),
              'x-file-name': encodeURIComponent(filename),
            },
            body: blob,
          },
          'Phone-to-PC transfer needs a Noctune server URL when used from the standalone APK.'
        );
        if (!res.ok || !data.item) {
          throw new Error(data.error || `Failed sending "${track.title}".`);
        }
        setSentItems((prev) => [...prev, data.item!]);
      }
      setSelectedIds(new Set());
      onToast(`Sent ${targets.length} track(s). Enter code ${code} on your other device.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setSending(false);
    }
  };

  const handleCheckRoom = async (codeOverride?: string) => {
    const clean = (codeOverride ?? receiveCode).replace(/\D/g, '').slice(0, 6);
    setReceiveCode(clean);
    if (clean.length !== 6) {
      setError('Enter the 6-digit code shown on the sending device.');
      return;
    }
    setLoadingRoom(true);
    setError(null);
    try {
      const {res, data} = await safeFetchJson<{
        items?: RemoteTransferItem[];
        error?: string;
      }>(
        buildApiUrl(`/api/transfer/room/${encodeURIComponent(clean)}`),
        undefined,
        'Phone-to-PC transfer needs a Noctune server URL when used from the standalone APK.'
      );
      if (!res.ok) {
        throw new Error(data.error || 'Transfer code not found or expired.');
      }
      setRemoteItems(data.items || []);
    } catch (err) {
      setRemoteItems([]);
      setError(err instanceof Error ? err.message : 'Could not load transfer room.');
    } finally {
      setLoadingRoom(false);
    }
  };

  const handlePullItem = async (item: RemoteTransferItem, alsoDownloadFile: boolean) => {
    const clean = receiveCode.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) return;
    setDownloadingItemId(item.id);
    setError(null);
    try {
      const res = await fetch(
        buildApiUrl(
          `/api/transfer/room/${encodeURIComponent(clean)}/file/${encodeURIComponent(item.id)}`
        )
      );
      if (!res.ok) throw new Error('File is no longer available or expired.');
      const blob = await res.blob();
      await onReceiveTrack(blob, {
        title: item.title,
        artist: item.artist,
        duration: item.duration,
        mimeType: item.mimeType || blob.type || 'audio/mpeg',
      });
      if (alsoDownloadFile) {
        triggerBlobDownload(blob, item.filename);
      }
      // Clean up temporary relay buffer after successful receive
      void fetch(
        buildApiUrl(
          `/api/transfer/room/${encodeURIComponent(clean)}/file/${encodeURIComponent(item.id)}`
        ),
        {method: 'DELETE'}
      ).catch(() => {});
      setRemoteItems((prev) => prev.filter((i) => i.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed receiving file.');
    } finally {
      setDownloadingItemId(null);
    }
  };

  const handleCopyShareLink = async () => {
    if (!roomCode) return;
    const url = `${window.location.origin}/?transfer=${roomCode}`;
    const ok = await copyTextSafely(url);
    if (ok) {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
      onToast('Copied transfer link.', 'success');
    }
  };

  const handleShareCode = async () => {
    if (!roomCode) return;
    const url = `${window.location.origin}/?transfer=${roomCode}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Noctune Transfer (${roomCode})`,
          text: `Enter code ${roomCode} in Noctune Transfer to receive your songs.`,
          url,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopyShareLink();
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-md flex-col rounded-t-3xl border border-white/[0.1] bg-[#0E0E12] p-5 pb-7 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15 sm:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Smartphone className="h-4 w-4" />
            </span>
            <div>
              <h2 id="transfer-modal-title" className="text-sm font-semibold text-zinc-100">
                Phone ↔ PC Transfer
              </h2>
              <p className="text-[11px] text-zinc-400">6-digit temporary link · auto-clears in 15m</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close transfer"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode switch */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.06] bg-[#050507] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('send');
              setError(null);
            }}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === 'send' ? 'bg-white/[0.12] text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ArrowUpFromLine className="h-3.5 w-3.5" />
            <span>Send</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('receive');
              setError(null);
            }}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
              tab === 'receive'
                ? 'bg-white/[0.12] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            <span>Receive</span>
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </p>
        )}

        {tab === 'send' ? (
          <div className="mt-4 flex min-h-0 flex-1 flex-col gap-3">
            {roomCode && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.08] px-4 py-3">
                <div>
                  <p className="text-[11px] font-medium text-emerald-300">Transfer Code</p>
                  <p className="font-mono text-2xl font-semibold tracking-[0.2em] text-zinc-100">
                    {roomCode}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleShareCode()}
                    aria-label="Share transfer link"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.08] text-zinc-100 hover:bg-white/[0.15]"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    aria-label="Copy transfer link"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.08] text-zinc-100 hover:bg-white/[0.15]"
                  >
                    {copiedCode ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-white/[0.07] bg-[#050507] p-2">
              {offlineTracks.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-500">
                  No offline songs on this device yet.
                </p>
              ) : (
                <div className="space-y-1">
                  {offlineTracks.map((track) => {
                    const checked = selectedIds.has(track.id);
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => toggleTrack(track.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                          checked ? 'bg-emerald-500/15' : 'hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-zinc-100">{track.title}</p>
                          <p className="truncate text-[11px] text-zinc-500">
                            {track.artist}
                            {track.fileSizeBytes ? ` · ${formatBytes(track.fileSizeBytes)}` : ''}
                          </p>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-emerald-400 bg-emerald-500 text-[#050507]'
                              : 'border-white/20'
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {sentItems.length > 0 && (
              <p className="text-[11px] text-zinc-400">
                Ready to receive: {sentItems.length} file(s) waiting in code{' '}
                <span className="font-mono text-zinc-200">{roomCode}</span>.
              </p>
            )}

            <button
              type="button"
              disabled={sending || creatingRoom || selectedIds.size === 0}
              onClick={() => void handleSendSelected()}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#050507] hover:bg-white disabled:opacity-45"
            >
              {sending || creatingRoom ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUpFromLine className="h-4 w-4" />
              )}
              <span>
                Send {selectedIds.size > 0 ? `${selectedIds.size} Song(s)` : 'Selected Songs'}
              </span>
            </button>
          </div>
        ) : (
          <div className="mt-4 flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={receiveCode}
                onChange={(e) => setReceiveCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code"
                className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#050507] px-3.5 font-mono text-sm tracking-[0.2em] text-zinc-100 outline-none placeholder:tracking-normal placeholder:text-zinc-500 focus:border-emerald-500/60"
              />
              <button
                type="button"
                disabled={loadingRoom || receiveCode.length !== 6}
                onClick={() => void handleCheckRoom()}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#050507] hover:bg-white disabled:opacity-45"
              >
                {loadingRoom ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Connect'}
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-white/[0.07] bg-[#050507] p-2">
              {remoteItems.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-500">
                  {receiveCode.length === 6
                    ? 'Tap Connect to check for waiting songs.'
                    : 'Enter the 6-digit code from your phone or Linux Mint PC.'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {remoteItems.map((item) => {
                    const busy = downloadingItemId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-zinc-100">{item.title}</p>
                          <p className="truncate text-[11px] text-zinc-500">
                            {item.artist} · {formatBytes(item.sizeBytes)}
                            {item.duration > 0 ? ` · ${formatDuration(item.duration)}` : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handlePullItem(item, false)}
                            className="inline-flex min-h-[34px] items-center rounded-lg bg-white/[0.1] px-2.5 text-[11px] font-medium text-zinc-100 hover:bg-white/[0.18] disabled:opacity-50"
                          >
                            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Add'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handlePullItem(item, true)}
                            title="Add to Noctune & download file"
                            className="flex h-[34px] w-[34px] items-center justify-center rounded-lg bg-emerald-500 text-[#050507] hover:bg-emerald-400 disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
