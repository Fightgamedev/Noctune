import {useCallback, useEffect, useRef, useState, type RefObject} from 'react';

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;
export const EQ_LABELS = ['60Hz', '230Hz', '910Hz', '3.6k', '14k'] as const;

export type EqPresetId = 'flat' | 'bass' | 'vocal' | 'night' | 'rock' | 'electronic' | 'custom';

export interface EqPreset {
  id: Exclude<EqPresetId, 'custom'>;
  label: string;
  bands: [number, number, number, number, number];
  bassBoost: number;
}

export const EQ_PRESETS: EqPreset[] = [
  {id: 'flat', label: 'Flat', bands: [0, 0, 0, 0, 0], bassBoost: 0},
  {id: 'bass', label: 'Bass Boost', bands: [4, 2, 0, 1, 2], bassBoost: 7},
  {id: 'vocal', label: 'Vocal', bands: [-2, 1, 4, 3, 1], bassBoost: 0},
  {id: 'night', label: 'Night', bands: [-3, 1, 2, 0, -2], bassBoost: 2},
  {id: 'rock', label: 'Rock', bands: [4, 2, -1, 3, 4], bassBoost: 3},
  {id: 'electronic', label: 'Electronic', bands: [5, 2, -1, 2, 5], bassBoost: 5},
];

export type SleepTimerMode = 'off' | '15' | '30' | '45' | '60' | 'track';

const EQ_STORAGE_KEY = 'nocturne_eq_settings_v1';
const SPEED_STORAGE_KEY = 'nocturne_speed_settings_v1';
const FADE_OUT_SECONDS = 15;

interface StoredEq {
  enabled: boolean;
  preset: EqPresetId;
  bands: [number, number, number, number, number];
  bassBoost: number;
}

interface StoredSpeed {
  playbackRate: number;
  preservePitch: boolean;
}

function readStoredEq(): StoredEq {
  try {
    const raw = window.localStorage.getItem(EQ_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredEq>;
      if (Array.isArray(parsed.bands) && parsed.bands.length === 5) {
        return {
          enabled: Boolean(parsed.enabled),
          preset: parsed.preset || 'flat',
          bands: parsed.bands.map((n) => Math.max(-12, Math.min(12, Number(n) || 0))) as [
            number,
            number,
            number,
            number,
            number,
          ],
          bassBoost: Math.max(0, Math.min(12, Number(parsed.bassBoost) || 0)),
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return {enabled: true, preset: 'flat', bands: [0, 0, 0, 0, 0], bassBoost: 0};
}

function readStoredSpeed(): StoredSpeed {
  try {
    const raw = window.localStorage.getItem(SPEED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredSpeed>;
      const rate = Number(parsed.playbackRate);
      return {
        playbackRate: Number.isFinite(rate) ? Math.max(0.5, Math.min(2, rate)) : 1,
        preservePitch: parsed.preservePitch !== false,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {playbackRate: 1, preservePitch: true};
}

interface UseAudioEffectsOptions {
  audioRef: RefObject<HTMLAudioElement | null>;
  isPlaying: boolean;
  baseVolume: number;
  muted: boolean;
  onSleepPause: () => void;
  onExternalFadeMultiplier?: (multiplier: number) => void;
}

export function useAudioEffects({
  audioRef,
  isPlaying,
  baseVolume,
  muted,
  onSleepPause,
  onExternalFadeMultiplier,
}: UseAudioEffectsOptions) {
  const [eqState, setEqState] = useState<StoredEq>(readStoredEq);
  const [speedState, setSpeedState] = useState<StoredSpeed>(readStoredSpeed);
  const [sleepMode, setSleepModeState] = useState<SleepTimerMode>('off');
  const [sleepRemainingSeconds, setSleepRemainingSeconds] = useState<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const bandFiltersRef = useRef<BiquadFilterNode[]>([]);
  const gainNodeRef = useRef<GainNode | null>(null);
  const graphConnectedRef = useRef<boolean>(false);

  const sleepEndsAtRef = useRef<number | null>(null);
  const sleepTriggeredRef = useRef<boolean>(false);
  const onSleepPauseRef = useRef(onSleepPause);
  onSleepPauseRef.current = onSleepPause;
  const onExternalFadeRef = useRef(onExternalFadeMultiplier);
  onExternalFadeRef.current = onExternalFadeMultiplier;
  const fadeMultiplierRef = useRef<number>(1);

  const applyFilters = useCallback((next: StoredEq) => {
    const ctx = audioCtxRef.current;
    const bass = bassFilterRef.current;
    const bands = bandFiltersRef.current;
    if (!ctx || !bass || bands.length !== 5) return;
    const now = ctx.currentTime;
    bass.gain.setTargetAtTime(next.enabled ? next.bassBoost : 0, now, 0.04);
    for (let i = 0; i < 5; i++) {
      bands[i].gain.setTargetAtTime(next.enabled ? next.bands[i] : 0, now, 0.04);
    }
  }, []);

  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (graphConnectedRef.current) {
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);

      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 90;
      bass.gain.value = eqState.enabled ? eqState.bassBoost : 0;

      const bands = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        if (filter.type === 'peaking') filter.Q.value = 1.1;
        filter.gain.value = eqState.enabled ? eqState.bands[idx] : 0;
        return filter;
      });

      const gain = ctx.createGain();
      gain.gain.value = fadeMultiplierRef.current;

      let node: AudioNode = source;
      node.connect(bass);
      node = bass;
      for (const band of bands) {
        node.connect(band);
        node = band;
      }
      node.connect(gain);
      gain.connect(ctx.destination);

      audioCtxRef.current = ctx;
      sourceNodeRef.current = source;
      bassFilterRef.current = bass;
      bandFiltersRef.current = bands;
      gainNodeRef.current = gain;
      graphConnectedRef.current = true;
    } catch {
      // Ignore if media element cannot be attached in this browser
    }
  }, [audioRef, eqState]);

  // Persist & apply EQ changes
  useEffect(() => {
    try {
      window.localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(eqState));
    } catch {
      // Ignore
    }
    applyFilters(eqState);
  }, [applyFilters, eqState]);

  // Persist & apply playback speed and pitch preservation
  useEffect(() => {
    try {
      window.localStorage.setItem(SPEED_STORAGE_KEY, JSON.stringify(speedState));
    } catch {
      // Ignore
    }
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = speedState.playbackRate;
    // Support standard preservesPitch plus WebKit/Moz vendor properties
    const pitchAudio = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if (typeof pitchAudio.preservesPitch === 'boolean') {
      pitchAudio.preservesPitch = speedState.preservePitch;
    }
    if (typeof pitchAudio.mozPreservesPitch === 'boolean') {
      pitchAudio.mozPreservesPitch = speedState.preservePitch;
    }
    if (typeof pitchAudio.webkitPreservesPitch === 'boolean') {
      pitchAudio.webkitPreservesPitch = speedState.preservePitch;
    }
  }, [audioRef, speedState]);

  const applyFadeMultiplier = useCallback(
    (multiplier: number) => {
      const clamped = Math.max(0, Math.min(1, multiplier));
      fadeMultiplierRef.current = clamped;
      if (gainNodeRef.current && audioCtxRef.current) {
        gainNodeRef.current.gain.setTargetAtTime(clamped, audioCtxRef.current.currentTime, 0.08);
      } else if (audioRef.current) {
        audioRef.current.volume = muted ? 0 : baseVolume * clamped;
      }
      onExternalFadeRef.current?.(clamped);
    },
    [audioRef, baseVolume, muted]
  );

  const setSleepMode = useCallback(
    (mode: SleepTimerMode) => {
      setSleepModeState(mode);
      sleepTriggeredRef.current = false;
      if (mode === 'off' || mode === 'track') {
        sleepEndsAtRef.current = null;
        setSleepRemainingSeconds(0);
        applyFadeMultiplier(1);
        return;
      }
      const minutes = Number(mode);
      const ms = minutes * 60 * 1000;
      sleepEndsAtRef.current = Date.now() + ms;
      setSleepRemainingSeconds(minutes * 60);
      applyFadeMultiplier(1);
    },
    [applyFadeMultiplier]
  );

  // Tick sleep countdown and apply smooth 15s fade-out before pausing
  useEffect(() => {
    if (sleepMode === 'off' || sleepMode === 'track') return;
    const id = window.setInterval(() => {
      const endsAt = sleepEndsAtRef.current;
      if (!endsAt) return;
      const remainingMs = endsAt - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
      setSleepRemainingSeconds(remainingSec);

      if (remainingMs <= 0) {
        if (!sleepTriggeredRef.current) {
          sleepTriggeredRef.current = true;
          sleepEndsAtRef.current = null;
          setSleepModeState('off');
          setSleepRemainingSeconds(0);
          onSleepPauseRef.current();
          // Restore gain shortly after pause so next manual play starts at full volume
          window.setTimeout(() => applyFadeMultiplier(1), 250);
        }
        return;
      }

      if (isPlaying && remainingMs <= FADE_OUT_SECONDS * 1000) {
        applyFadeMultiplier(remainingMs / (FADE_OUT_SECONDS * 1000));
      }
    }, 400);

    return () => window.clearInterval(id);
  }, [applyFadeMultiplier, isPlaying, sleepMode]);

  const consumeEndOfTrackSleep = useCallback((): boolean => {
    if (sleepMode !== 'track') return false;
    setSleepModeState('off');
    setSleepRemainingSeconds(0);
    sleepEndsAtRef.current = null;
    applyFadeMultiplier(1);
    return true;
  }, [applyFadeMultiplier, sleepMode]);

  // Attach AudioContext when playback starts
  useEffect(() => {
    if (isPlaying) {
      ensureAudioGraph();
    }
  }, [ensureAudioGraph, isPlaying]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const setEqEnabled = useCallback(
    (enabled: boolean) => {
      ensureAudioGraph();
      setEqState((prev) => ({...prev, enabled}));
    },
    [ensureAudioGraph]
  );

  const selectEqPreset = useCallback(
    (presetId: Exclude<EqPresetId, 'custom'>) => {
      ensureAudioGraph();
      const preset = EQ_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setEqState({
        enabled: true,
        preset: preset.id,
        bands: [...preset.bands] as [number, number, number, number, number],
        bassBoost: preset.bassBoost,
      });
    },
    [ensureAudioGraph]
  );

  const setEqBand = useCallback(
    (index: number, dbValue: number) => {
      ensureAudioGraph();
      const clamped = Math.max(-12, Math.min(12, dbValue));
      setEqState((prev) => {
        const nextBands = [...prev.bands] as [number, number, number, number, number];
        nextBands[index] = clamped;
        return {...prev, enabled: true, preset: 'custom', bands: nextBands};
      });
    },
    [ensureAudioGraph]
  );

  const setBassBoost = useCallback(
    (dbValue: number) => {
      ensureAudioGraph();
      const clamped = Math.max(0, Math.min(12, dbValue));
      setEqState((prev) => ({...prev, enabled: true, bassBoost: clamped}));
    },
    [ensureAudioGraph]
  );

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.max(0.5, Math.min(2, Math.round(rate * 20) / 20));
    setSpeedState((prev) => ({...prev, playbackRate: clamped}));
  }, []);

  const setPreservePitch = useCallback((preservePitch: boolean) => {
    setSpeedState((prev) => ({...prev, preservePitch}));
  }, []);

  return {
    eqEnabled: eqState.enabled,
    eqPreset: eqState.preset,
    eqBands: eqState.bands,
    bassBoost: eqState.bassBoost,
    setEqEnabled,
    selectEqPreset,
    setEqBand,
    setBassBoost,
    playbackRate: speedState.playbackRate,
    preservePitch: speedState.preservePitch,
    setPlaybackRate,
    setPreservePitch,
    sleepMode,
    sleepRemainingSeconds,
    setSleepMode,
    consumeEndOfTrackSleep,
    ensureAudioGraph,
  };
}
