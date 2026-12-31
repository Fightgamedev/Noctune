import {Check, Loader2, Pause, Play, Scissors, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {decodeAudioForTrim, sliceAudioBufferToWav, type DecodedWaveform} from '../lib/audioTrim';
import {formatBytes, formatDuration} from '../lib/constants';

export interface TrimModalTarget {
  blob: Blob;
  durationSeconds: number;
  title: string;
  artist: string;
  artworkUrl: string | null;
  mode: 'new-recording' | 'edit-existing';
  existingTrackId?: string;
}

interface WaveformTrimModalProps {
  target: TrimModalTarget | null;
  onClose: () => void;
  onSave: (result: {
    blob: Blob;
    durationSeconds: number;
    title: string;
    artist: string;
    wasTrimmed: boolean;
  }) => Promise<void>;
}

export function WaveformTrimModal({target, onClose, onSave}: WaveformTrimModalProps) {
  const [waveform, setWaveform] = useState<DecodedWaveform | null>(null);
  const [loading, setLoading] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [previewPos, setPreviewPos] = useState(0);
  const [saving, setSaving] = useState(false);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const stopPreviewTimerRef = useRef<number | null>(null);

  const stopPreview = () => {
    if (stopPreviewTimerRef.current !== null) {
      window.clearInterval(stopPreviewTimerRef.current);
      stopPreviewTimerRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setPreviewing(false);
  };

  useEffect(() => {
    if (!target) {
      stopPreview();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setWaveform(null);
      setDecodeError(null);
      return;
    }

    let cancelled = false;
    setTitle(target.title);
    setArtist(target.artist);
    setStartSec(0);
    setEndSec(Math.max(0.5, target.durationSeconds));
    setPreviewPos(0);
    setLoading(true);
    setDecodeError(null);

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const url = URL.createObjectURL(target.blob);
    previewUrlRef.current = url;
    const audio = new Audio(url);
    audio.preload = 'metadata';
    previewAudioRef.current = audio;

    void decodeAudioForTrim(target.blob, 88)
      .then((decoded) => {
        if (cancelled) return;
        setWaveform(decoded);
        setStartSec(0);
        setEndSec(decoded.duration);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setDecodeError('Could not decode waveform in this browser, but you can still edit the title and save the full file.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
      stopPreview();
      audio.pause();
      if (previewUrlRef.current === url) {
        URL.revokeObjectURL(url);
        previewUrlRef.current = null;
      }
    };
  }, [target]);

  if (!target) return null;

  const totalDuration = waveform?.duration || target.durationSeconds || 1;
  const clampedStart = Math.max(0, Math.min(totalDuration - 0.1, startSec));
  const clampedEnd = Math.max(clampedStart + 0.1, Math.min(totalDuration, endSec));
  const selectedDuration = Math.max(0, clampedEnd - clampedStart);
  const isTrimmed = clampedStart > 0.12 || totalDuration - clampedEnd > 0.12;

  const startPct = (clampedStart / totalDuration) * 100;
  const endPct = (clampedEnd / totalDuration) * 100;

  const handleTogglePreview = () => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    if (previewing) {
      stopPreview();
      return;
    }
    audio.currentTime = clampedStart;
    setPreviewPos(clampedStart);
    void audio.play().then(() => {
      setPreviewing(true);
      stopPreviewTimerRef.current = window.setInterval(() => {
        if (!previewAudioRef.current) return;
        const pos = previewAudioRef.current.currentTime;
        setPreviewPos(pos);
        if (pos >= clampedEnd || previewAudioRef.current.ended) {
          stopPreview();
        }
      }, 60);
    }).catch(() => {
      setPreviewing(false);
    });
  };

  const handleConfirmSave = async (forceFull: boolean) => {
    stopPreview();
    setSaving(true);
    try {
      const safeTitle = title.trim() || target.title;
      const safeArtist = artist.trim() || target.artist;
      if (!forceFull && isTrimmed && waveform) {
        const sliced = sliceAudioBufferToWav(waveform.audioBuffer, clampedStart, clampedEnd);
        await onSave({
          blob: sliced,
          durationSeconds: selectedDuration,
          title: safeTitle,
          artist: safeArtist,
          wasTrimmed: true,
        });
      } else {
        await onSave({
          blob: target.blob,
          durationSeconds: totalDuration,
          title: safeTitle,
          artist: safeArtist,
          wasTrimmed: false,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardOrClose = () => {
    stopPreview();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={handleDiscardOrClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="trim-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-3xl border border-white/[0.1] bg-[#0E0E12] p-5 pb-7 shadow-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15 sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
              <Scissors className="h-4 w-4" />
            </span>
            <div>
              <h2 id="trim-modal-title" className="text-sm font-semibold text-zinc-100">
                {target.mode === 'new-recording' ? 'Trim & Save Recording' : 'Trim Audio Clip'}
              </h2>
              <p className="text-[11px] text-zinc-400">
                Original size {formatBytes(target.blob.size)} · {formatDuration(totalDuration)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDiscardOrClose}
            aria-label="Close trimmer"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Editable title & artist */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-zinc-400">Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#050507] px-3 text-xs text-zinc-100 outline-none focus:border-rose-500/60"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-zinc-400">Artist</span>
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              maxLength={100}
              className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#050507] px-3 text-xs text-zinc-100 outline-none focus:border-rose-500/60"
            />
          </label>
        </div>

        {/* Waveform visualization */}
        <div className="mt-4 rounded-2xl border border-white/[0.07] bg-[#050507] p-4">
          {loading ? (
            <div className="flex h-24 items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
              <span>Analyzing waveform...</span>
            </div>
          ) : decodeError ? (
            <p className="py-6 text-center text-xs text-zinc-400">{decodeError}</p>
          ) : waveform ? (
            <>
              <div className="relative flex h-24 items-center gap-[2px] overflow-hidden">
                {waveform.peaks.map((peak, idx) => {
                  const pct = (idx / Math.max(1, waveform.peaks.length - 1)) * 100;
                  const inSelection = pct >= startPct && pct <= endPct;
                  const playPct = (previewPos / totalDuration) * 100;
                  const isPlayed = previewing && inSelection && pct <= playPct;
                  return (
                    <span
                      key={idx}
                      className={`block flex-1 rounded-full transition-colors ${
                        isPlayed
                          ? 'bg-emerald-400'
                          : inSelection
                            ? 'bg-rose-400'
                            : 'bg-white/[0.12]'
                      }`}
                      style={{height: `${Math.round(peak * 92)}%`}}
                    />
                  );
                })}
                {/* Dim outside cut regions */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 border-r-2 border-white/80 bg-black/45"
                  style={{width: `${startPct}%`}}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 border-l-2 border-white/80 bg-black/45"
                  style={{width: `${100 - endPct}%`}}
                />
              </div>

              <div className="mt-4 space-y-2.5">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                    <span>Start</span>
                    <span className="text-zinc-200">{formatDuration(clampedStart)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={totalDuration}
                    step={0.1}
                    value={clampedStart}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setStartSec(Math.min(val, clampedEnd - 0.25));
                    }}
                    className="nocturne-slider h-5 w-full"
                    style={{
                      backgroundImage: `linear-gradient(to right, rgba(255,255,255,0.2) ${startPct}%, #F43F5E ${startPct}%, #F43F5E 100%)`,
                      backgroundSize: '100% 4px',
                      backgroundRepeat: 'no-repeat',
                      backgroundPosition: 'center',
                    }}
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                    <span>End</span>
                    <span className="text-zinc-200">{formatDuration(clampedEnd)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={totalDuration}
                    step={0.1}
                    value={clampedEnd}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setEndSec(Math.max(val, clampedStart + 0.25));
                    }}
                    className="nocturne-slider h-5 w-full"
                    style={{
                      backgroundImage: `linear-gradient(to right, #F43F5E ${endPct}%, rgba(255,255,255,0.2) ${endPct}%, rgba(255,255,255,0.2) 100%)`,
                      backgroundSize: '100% 4px',
                      backgroundRepeat: 'no-repeat',
                      backgroundPosition: 'center',
                    }}
                  />
                </label>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3">
                <button
                  type="button"
                  onClick={handleTogglePreview}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/[0.08] px-3 text-xs font-medium text-zinc-100 hover:bg-white/[0.15]"
                >
                  {previewing ? (
                    <>
                      <Pause className="h-3.5 w-3.5 fill-current" />
                      <span>Stop Preview</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Preview Cut</span>
                    </>
                  )}
                </button>

                <span className="font-mono text-[11px] tabular-nums text-emerald-400">
                  Clip {formatDuration(selectedDuration)}
                </span>
              </div>
            </>
          ) : null}
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleConfirmSave(true)}
            className="min-h-[44px] rounded-xl border border-white/10 bg-white/[0.05] px-4 text-xs font-medium text-zinc-200 hover:bg-white/[0.1] disabled:opacity-50"
          >
            Save Full (Original)
          </button>
          <button
            type="button"
            disabled={saving || loading || (!isTrimmed && Boolean(waveform))}
            onClick={() => void handleConfirmSave(false)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-5 text-xs font-semibold text-[#050507] hover:bg-white disabled:opacity-45"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>{isTrimmed ? 'Trim & Save (WAV)' : 'Trim Edges First'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
