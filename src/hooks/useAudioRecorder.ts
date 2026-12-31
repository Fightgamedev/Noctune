import {useCallback, useEffect, useRef, useState} from 'react';
import {formatCodecLabel} from '../lib/downloadFile';

export type RecordingMode = 'mic' | 'tab';
export type RecordingStatus = 'idle' | 'requesting' | 'waiting' | 'recording' | 'saving' | 'error';
export type RecordingQuality = 'high' | 'studio' | 'max';

export interface RecordingTrackMeta {
  title: string;
  artist: string;
  artworkUrl: string | null;
}

export interface StreamSpecInfo {
  codecLabel: string;
  sampleRate: number | null;
  channelCount: number | null;
  bitrateKbps: number;
}

export interface AudioInputOption {
  deviceId: string;
  label: string;
  isLoopback: boolean;
}

const QUALITY_BITRATES: Record<RecordingQuality, number> = {
  high: 192_000,
  studio: 256_000,
  max: 320_000,
};

const ONSET_RMS_THRESHOLD = 0.005; // ~ -46 dB
const TRAILING_SILENCE_MS = 2600;
const QUALITY_STORAGE_KEY = 'nocturne_recording_quality';
const AUTO_TRIM_STORAGE_KEY = 'nocturne_auto_trim_silence';
const AUDIO_INPUT_STORAGE_KEY = 'nocturne_audio_input_id';

export function isLoopbackDeviceLabel(label: string): boolean {
  return /monitor|loopback|stereo mix|what u hear|blackhole|soundflower|virtual.*sink|pulse.*monitor/i.test(
    label
  );
}

interface UseAudioRecorderOptions {
  onRecordingComplete: (
    blob: Blob,
    durationSeconds: number,
    mode: RecordingMode,
    meta: RecordingTrackMeta | null
  ) => Promise<void>;
}

function pickHighQualityMimeType(preferOgg: boolean): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = preferOgg
    ? [
        'audio/ogg;codecs=opus',
        'audio/webm;codecs=opus',
        'audio/mp4;codecs=mp4a.40.2',
        'audio/mp4',
        'audio/webm',
      ]
    : [
        'audio/webm;codecs=opus',
        'audio/mp4;codecs=mp4a.40.2',
        'audio/ogg;codecs=opus',
        'audio/mp4',
        'audio/webm',
      ];
  for (const type of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function hasLiveAudioTrack(stream: MediaStream | null): boolean {
  if (!stream) return false;
  return stream.getAudioTracks().some((t) => t.readyState === 'live');
}

function readStoredQuality(): RecordingQuality {
  try {
    const val = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (val === 'high' || val === 'studio' || val === 'max') return val;
  } catch {
    // Ignore storage errors
  }
  return 'max';
}

function readStoredAutoTrim(): boolean {
  try {
    const val = window.localStorage.getItem(AUTO_TRIM_STORAGE_KEY);
    if (val === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return true;
}

function readStoredAudioInputId(): string {
  try {
    return window.localStorage.getItem(AUDIO_INPUT_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function useAudioRecorder({onRecordingComplete}: UseAudioRecorderOptions) {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isDesktop = !/iphone|ipad|ipod|android/i.test(ua);
  const isFirefoxDesktop = isDesktop && /firefox/i.test(ua);
  const isLinuxDesktop = isDesktop && /linux/i.test(ua);

  // Only Chromium-family desktop browsers expose tab audio tracks via getDisplayMedia()
  const tabCaptureSupported =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
    isDesktop &&
    !isFirefoxDesktop;

  const micSupported =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof MediaRecorder !== 'undefined';

  // Firefox desktop captures digital system audio through a PulseAudio/PipeWire Monitor input
  const desktopCaptureSupported = tabCaptureSupported || (isFirefoxDesktop && micSupported);

  const [status, setStatus] = useState<RecordingStatus>('idle');
  const [mode, setMode] = useState<RecordingMode>(() => (tabCaptureSupported ? 'tab' : 'mic'));
  const [quality, setQualityState] = useState<RecordingQuality>(readStoredQuality);
  const [autoTrimSilence, setAutoTrimSilenceState] = useState<boolean>(readStoredAutoTrim);
  const [keepArmed, setKeepArmed] = useState<boolean>(true);
  const [streamArmed, setStreamArmed] = useState<boolean>(false);
  const [streamInfo, setStreamInfo] = useState<StreamSpecInfo | null>(null);
  const [audioInputs, setAudioInputs] = useState<AudioInputOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceIdState] = useState<string>(readStoredAudioInputId);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [estimatedBytes, setEstimatedBytes] = useState(0);
  const [level, setLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const rawStreamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const armedModeRef = useRef<RecordingMode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const lastSoundAtRef = useRef<number>(0);
  const heardSoundRef = useRef<boolean>(false);
  const waitingForOnsetRef = useRef<boolean>(false);
  const tickTimerRef = useRef<number | null>(null);
  const levelTimerRef = useRef<number | null>(null);
  const activeModeRef = useRef<RecordingMode>(mode);
  const activeMetaRef = useRef<RecordingTrackMeta | null>(null);
  const keepArmedRef = useRef<boolean>(keepArmed);
  keepArmedRef.current = keepArmed;
  const autoTrimRef = useRef<boolean>(autoTrimSilence);
  autoTrimRef.current = autoTrimSilence;
  const qualityRef = useRef<RecordingQuality>(quality);
  qualityRef.current = quality;
  const selectedDeviceIdRef = useRef<string>(selectedDeviceId);
  selectedDeviceIdRef.current = selectedDeviceId;

  const stopPromiseResolveRef = useRef<(() => void) | null>(null);
  const statusRef = useRef<RecordingStatus>('idle');
  statusRef.current = status;

  const callbackRef = useRef(onRecordingComplete);
  callbackRef.current = onRecordingComplete;

  const selectedInputIsLoopback = audioInputs.some(
    (d) => d.deviceId === selectedDeviceId && d.isLoopback
  );
  const selectedLoopbackRef = useRef<boolean>(selectedInputIsLoopback);
  selectedLoopbackRef.current = selectedInputIsLoopback;

  const refreshAudioInputs = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices
        .filter((d) => d.kind === 'audioinput' && d.deviceId !== '')
        .map((d, idx) => {
          const label = d.label || `Audio Input ${idx + 1}`;
          return {
            deviceId: d.deviceId,
            label,
            isLoopback: isLoopbackDeviceLabel(label),
          };
        })
        // Bubble Monitor / Loopback sources to the top for Linux Mint / desktop users
        .sort((a, b) => Number(b.isLoopback) - Number(a.isLoopback));
      setAudioInputs(inputs);
    } catch {
      // Ignore permission/enumeration errors
    }
  }, []);

  useEffect(() => {
    if (!isDesktop) return;
    void refreshAudioInputs();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const handleChange = () => void refreshAudioInputs();
    md.addEventListener('devicechange', handleChange);
    return () => {
      md.removeEventListener('devicechange', handleChange);
    };
  }, [isDesktop, refreshAudioInputs]);

  const setSelectedDeviceId = useCallback((deviceId: string) => {
    setSelectedDeviceIdState(deviceId);
    try {
      if (deviceId) {
        window.localStorage.setItem(AUDIO_INPUT_STORAGE_KEY, deviceId);
      } else {
        window.localStorage.removeItem(AUDIO_INPUT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setQuality = useCallback((next: RecordingQuality) => {
    setQualityState(next);
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
    setStreamInfo((prev) =>
      prev ? {...prev, bitrateKbps: Math.round(QUALITY_BITRATES[next] / 1000)} : prev
    );
  }, []);

  const setAutoTrimSilence = useCallback((next: boolean) => {
    setAutoTrimSilenceState(next);
    try {
      window.localStorage.setItem(AUTO_TRIM_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const stopTimersAndMeter = useCallback(() => {
    waitingForOnsetRef.current = false;
    heardSoundRef.current = false;
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (levelTimerRef.current !== null) {
      window.clearInterval(levelTimerRef.current);
      levelTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setLevel(0);
  }, []);

  const releaseStreams = useCallback(() => {
    if (rawStreamRef.current) {
      rawStreamRef.current.getTracks().forEach((t) => {
        try {
          t.onended = null;
          t.stop();
        } catch {
          // Ignore
        }
      });
      rawStreamRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => {
        try {
          t.onended = null;
          t.stop();
        } catch {
          // Ignore
        }
      });
      audioStreamRef.current = null;
    }
    armedModeRef.current = null;
    setStreamArmed(false);
    setStreamInfo(null);
  }, []);

  const cleanupAll = useCallback(() => {
    stopTimersAndMeter();
    releaseStreams();
  }, [releaseStreams, stopTimersAndMeter]);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
      cleanupAll();
    };
  }, [cleanupAll]);

  const stop = useCallback(() => {
    if (waitingForOnsetRef.current) {
      // Canceled before any sound arrived — discard cleanly without saving an empty file
      stopTimersAndMeter();
      recorderRef.current = null;
      activeMetaRef.current = null;
      const canStayArmed =
        keepArmedRef.current &&
        (activeModeRef.current === 'tab' || (isFirefoxDesktop && selectedLoopbackRef.current));
      // Never keep phone/Bluetooth microphones open when idle
      if (!canStayArmed) releaseStreams();
      setElapsedSeconds(0);
      setEstimatedBytes(0);
      setStatus('idle');
      stopPromiseResolveRef.current?.();
      stopPromiseResolveRef.current = null;
      return;
    }
    const rec = recorderRef.current;
    if (rec && rec.state === 'recording') {
      try {
        rec.stop();
      } catch {
        stopTimersAndMeter();
        if (activeModeRef.current === 'mic' && !(isFirefoxDesktop && selectedLoopbackRef.current)) {
          releaseStreams();
        }
        setStatus('idle');
      }
    }
  }, [isFirefoxDesktop, releaseStreams, stopTimersAndMeter]);

  const stopAndWait = useCallback((): Promise<void> => {
    if (waitingForOnsetRef.current) {
      stop();
      return Promise.resolve();
    }
    const rec = recorderRef.current;
    if (!rec || rec.state !== 'recording') {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      stopPromiseResolveRef.current = resolve;
      try {
        rec.stop();
      } catch {
        stopPromiseResolveRef.current = null;
        resolve();
      }
    });
  }, [stop]);

  const updateStreamSpecs = useCallback((track: MediaStreamTrack, mimeType: string) => {
    try {
      const settings = typeof track.getSettings === 'function' ? track.getSettings() : {};
      setStreamInfo({
        codecLabel: formatCodecLabel(mimeType),
        sampleRate: typeof settings.sampleRate === 'number' ? settings.sampleRate : null,
        channelCount: typeof settings.channelCount === 'number' ? settings.channelCount : null,
        bitrateKbps: Math.round(QUALITY_BITRATES[qualityRef.current] / 1000),
      });
    } catch {
      setStreamInfo({
        codecLabel: formatCodecLabel(mimeType),
        sampleRate: null,
        channelCount: null,
        bitrateKbps: Math.round(QUALITY_BITRATES[qualityRef.current] / 1000),
      });
    }
  }, []);

  const acquireStream = useCallback(
    async (targetMode: RecordingMode): Promise<MediaStream> => {
      if (
        armedModeRef.current === targetMode &&
        hasLiveAudioTrack(audioStreamRef.current) &&
        audioStreamRef.current
      ) {
        return audioStreamRef.current;
      }

      releaseStreams();

      if (targetMode === 'tab') {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          throw new Error('Tab audio capture is not supported in this browser.');
        }

        const audioConstraints: MediaTrackConstraints = {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 2,
          sampleRate: 48000,
        };

        let displayStream: MediaStream;
        try {
          // Prioritize capturing the current Nocturne tab directly in Chromium browsers
          displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: {
              width: {ideal: 16, max: 64},
              height: {ideal: 16, max: 64},
              frameRate: {ideal: 1, max: 5},
            },
            audio: audioConstraints,
            preferCurrentTab: true,
            selfBrowserSurface: 'include',
            systemAudio: 'include',
          } as DisplayMediaStreamOptions);
        } catch (err) {
          // Retry with standard constraints only if browser rejected optional hints
          if (err instanceof Error && (err.name === 'TypeError' || err.name === 'OverconstrainedError')) {
            displayStream = await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: audioConstraints,
            });
          } else {
            throw err;
          }
        }

        rawStreamRef.current = displayStream;

        const audioTracks = displayStream.getAudioTracks();
        if (audioTracks.length === 0) {
          releaseStreams();
          throw new Error(
            'No tab audio was shared. Try again and make sure "Also share tab audio" is checked.'
          );
        }

        const audioOnlyStream = new MediaStream(audioTracks);
        audioStreamRef.current = audioOnlyStream;
        armedModeRef.current = 'tab';
        setStreamArmed(true);

        const handleEnded = () => {
          if (waitingForOnsetRef.current) {
            stopTimersAndMeter();
            setStatus('idle');
          } else if (recorderRef.current && recorderRef.current.state === 'recording') {
            try {
              recorderRef.current.stop();
            } catch {
              // Ignore
            }
          }
          releaseStreams();
        };
        audioTracks[0].onended = handleEnded;
        const videoTrack = displayStream.getVideoTracks()[0];
        if (videoTrack) videoTrack.onended = handleEnded;

        return audioOnlyStream;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Audio input capture is not supported in this browser.');
      }

      const desiredDeviceId = isDesktop ? selectedDeviceIdRef.current : '';
      const baseAudio: MediaTrackConstraints = {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: {ideal: 2},
        sampleRate: {ideal: 48000},
      };

      let micStream: MediaStream;
      try {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: desiredDeviceId ? {...baseAudio, deviceId: {exact: desiredDeviceId}} : baseAudio,
        });
      } catch (err) {
        if (
          err instanceof Error &&
          (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')
        ) {
          // Graceful fallback for Linux PipeWire/PulseAudio drivers or unplugged devices
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            },
          });
          if (desiredDeviceId) {
            setSelectedDeviceId('');
          }
        } else {
          throw err;
        }
      }

      // Permission granted — refresh device list so full Monitor / Loopback labels appear
      if (isDesktop) {
        void refreshAudioInputs();
      }

      rawStreamRef.current = micStream;
      audioStreamRef.current = micStream;
      armedModeRef.current = 'mic';
      setStreamArmed(true);
      micStream.getAudioTracks()[0].onended = () => {
        if (waitingForOnsetRef.current) {
          stopTimersAndMeter();
          setStatus('idle');
        } else if (recorderRef.current && recorderRef.current.state === 'recording') {
          try {
            recorderRef.current.stop();
          } catch {
            // Ignore
          }
        }
        releaseStreams();
      };
      return micStream;
    },
    [isDesktop, refreshAudioInputs, releaseStreams, setSelectedDeviceId, stopTimersAndMeter]
  );

  const start = useCallback(
    async (
      requestedMode?: RecordingMode,
      trackMeta?: RecordingTrackMeta | null
    ): Promise<boolean> => {
      const targetMode = requestedMode ?? mode;
      setErrorMessage(null);

      if (waitingForOnsetRef.current || (recorderRef.current && recorderRef.current.state === 'recording')) {
        await stopAndWait();
      }

      setStatus('requesting');
      activeModeRef.current = targetMode;
      activeMetaRef.current = trackMeta ?? null;

      try {
        if (typeof MediaRecorder === 'undefined') {
          throw new Error('Your browser does not support audio recording.');
        }

        const capturedStream = await acquireStream(targetMode);
        const mimeType = pickHighQualityMimeType(isFirefoxDesktop);
        const bitrate = QUALITY_BITRATES[qualityRef.current];
        const primaryTrack = capturedStream.getAudioTracks()[0];

        let recorder: MediaRecorder;
        try {
          recorder = new MediaRecorder(capturedStream, {
            ...(mimeType ? {mimeType} : {}),
            audioBitsPerSecond: bitrate,
          });
        } catch {
          recorder = mimeType
            ? new MediaRecorder(capturedStream, {mimeType})
            : new MediaRecorder(capturedStream);
        }

        const negotiatedMime = recorder.mimeType || mimeType || 'audio/webm';
        if (primaryTrack) {
          updateStreamSpecs(primaryTrack, negotiatedMime);
        }

        recorderRef.current = recorder;
        chunksRef.current = [];
        setElapsedSeconds(0);
        setEstimatedBytes(0);
        startedAtRef.current = 0;
        lastSoundAtRef.current = 0;
        heardSoundRef.current = false;

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
            setEstimatedBytes((prev) => prev + event.data.size);
          }
        };

        recorder.onerror = () => {
          stopTimersAndMeter();
          const canStayArmed =
            keepArmedRef.current &&
            (activeModeRef.current === 'tab' || (isFirefoxDesktop && selectedLoopbackRef.current));
          if (!canStayArmed) releaseStreams();
          recorderRef.current = null;
          setStatus('error');
          setErrorMessage('Recording was interrupted by the browser.');
          stopPromiseResolveRef.current?.();
          stopPromiseResolveRef.current = null;
        };

        recorder.onstop = () => {
          const durationSeconds =
            startedAtRef.current > 0
              ? Math.max(0, (Date.now() - startedAtRef.current) / 1000)
              : 0;
          const finalType = recorder.mimeType || negotiatedMime || 'audio/webm';
          const blob = new Blob(chunksRef.current, {type: finalType});
          const recordedMode = activeModeRef.current;
          const savedMeta = activeMetaRef.current;

          chunksRef.current = [];
          recorderRef.current = null;
          activeMetaRef.current = null;
          stopTimersAndMeter();

          // Always close mobile/Bluetooth mic streams immediately; keep desktop tab/loopback armed if requested
          const canStayArmed =
            keepArmedRef.current &&
            (recordedMode === 'tab' || (isFirefoxDesktop && selectedLoopbackRef.current));
          if (!canStayArmed) {
            releaseStreams();
          }

          const finish = () => {
            setStatus('idle');
            setElapsedSeconds(0);
            setEstimatedBytes(0);
            stopPromiseResolveRef.current?.();
            stopPromiseResolveRef.current = null;
          };

          if (blob.size < 512 || durationSeconds < 0.35) {
            finish();
            return;
          }

          setStatus('saving');
          void callbackRef
            .current(blob, durationSeconds, recordedMode, savedMeta)
            .catch(() => {
              setErrorMessage('Could not save recording to device storage.');
            })
            .finally(finish);
        };

        const beginMediaRecording = () => {
          if (recorderRef.current !== recorder || recorder.state === 'recording') return;
          waitingForOnsetRef.current = false;
          startedAtRef.current = Date.now();
          lastSoundAtRef.current = Date.now();
          // 1000ms timeslice reduces frame boundary glitches/stutters in recorded audio
          recorder.start(1000);
          setStatus('recording');
          if (tickTimerRef.current !== null) window.clearInterval(tickTimerRef.current);
          tickTimerRef.current = window.setInterval(() => {
            setElapsedSeconds((Date.now() - startedAtRef.current) / 1000);
          }, 200);
        };

        // Live Web Audio meter + optional silence onset/trailing gate (zero re-encoding loss)
        let analyserStarted = false;
        try {
          const AudioContextCtor =
            window.AudioContext ||
            (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
          const ctx = new AudioContextCtor();
          if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => {});
          }
          const source = ctx.createMediaStreamSource(capturedStream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.65;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          analyserStarted = true;

          const data = new Uint8Array(analyser.frequencyBinCount);
          const shouldGate = autoTrimRef.current;

          if (shouldGate) {
            waitingForOnsetRef.current = true;
            setStatus('waiting');
          } else {
            beginMediaRecording();
          }

          levelTimerRef.current = window.setInterval(() => {
            if (!analyserRef.current) return;
            analyserRef.current.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            setLevel(Math.min(1, rms * 3.0));

            if (waitingForOnsetRef.current) {
              if (rms >= ONSET_RMS_THRESHOLD) {
                heardSoundRef.current = true;
                beginMediaRecording();
              }
              return;
            }

            if (recorder.state === 'recording') {
              if (rms >= ONSET_RMS_THRESHOLD) {
                heardSoundRef.current = true;
                lastSoundAtRef.current = Date.now();
              } else if (
                autoTrimRef.current &&
                heardSoundRef.current &&
                Date.now() - lastSoundAtRef.current >= TRAILING_SILENCE_MS
              ) {
                // Auto-stop cleanly after trailing silence once music has played
                try {
                  recorder.stop();
                } catch {
                  // Ignore
                }
              }
            }
          }, 40);
        } catch {
          analyserStarted = false;
        }

        if (!analyserStarted) {
          beginMediaRecording();
        }

        return true;
      } catch (err) {
        stopTimersAndMeter();
        releaseStreams();
        recorderRef.current = null;
        const msg =
          err instanceof Error
            ? err.name === 'NotAllowedError'
              ? targetMode === 'tab'
                ? 'Tab sharing was canceled or denied.'
                : 'Microphone permission was denied. Allow access in browser settings.'
              : err.message
            : 'Could not start recording.';
        setErrorMessage(msg);
        setStatus('error');
        return false;
      }
    },
    [acquireStream, isFirefoxDesktop, mode, releaseStreams, stopAndWait, stopTimersAndMeter, updateStreamSpecs]
  );

  const isWaiting = status === 'waiting';
  const isRecording = status === 'recording' || status === 'waiting';

  return {
    status,
    isWaiting,
    isRecording,
    mode,
    setMode,
    quality,
    setQuality,
    autoTrimSilence,
    setAutoTrimSilence,
    keepArmed,
    setKeepArmed,
    streamArmed,
    streamInfo,
    audioInputs,
    selectedDeviceId,
    setSelectedDeviceId: useCallback(
      (deviceId: string) => {
        setSelectedDeviceId(deviceId);
        // Disconnect armed stream so next capture switches cleanly to the newly chosen input
        if (!waitingForOnsetRef.current && recorderRef.current?.state !== 'recording') {
          releaseStreams();
        }
      },
      [releaseStreams, setSelectedDeviceId]
    ),
    selectedInputIsLoopback,
    refreshAudioInputs,
    releaseStreams,
    releaseMicStream: useCallback(() => {
      if (
        armedModeRef.current === 'mic' &&
        !(isFirefoxDesktop && selectedLoopbackRef.current) &&
        !waitingForOnsetRef.current &&
        recorderRef.current?.state !== 'recording'
      ) {
        releaseStreams();
      }
    }, [isFirefoxDesktop, releaseStreams]),
    elapsedSeconds,
    estimatedBytes,
    level,
    errorMessage,
    clearError: () => {
      setErrorMessage(null);
      if (statusRef.current === 'error') setStatus('idle');
    },
    isDesktop,
    isFirefoxDesktop,
    isLinuxDesktop,
    desktopCaptureSupported,
    tabCaptureSupported,
    micSupported,
    start,
    stop,
    stopAndWait,
  };
}
