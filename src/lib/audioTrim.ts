/**
 * Pure client-side Web Audio waveform decoding and lossless 16-bit PCM WAV trimming.
 */

export interface DecodedWaveform {
  audioBuffer: AudioBuffer;
  peaks: number[];
  duration: number;
}

export async function decodeAudioForTrim(blob: Blob, barCount = 96): Promise<DecodedWaveform> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channels = Math.min(2, audioBuffer.numberOfChannels);
    const totalSamples = audioBuffer.length;
    const blockSize = Math.max(1, Math.floor(totalSamples / barCount));
    const peaks: number[] = [];

    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(totalSamples, start + blockSize);
      let maxAmp = 0;
      for (let ch = 0; ch < channels; ch++) {
        const data = audioBuffer.getChannelData(ch);
        // Step by 4 for fast peak scan on long tracks
        for (let j = start; j < end; j += 4) {
          const val = Math.abs(data[j]);
          if (val > maxAmp) maxAmp = val;
        }
      }
      peaks.push(maxAmp);
    }

    const maxPeak = Math.max(0.01, ...peaks);
    const normalized = peaks.map((p) => Math.max(0.06, Math.min(1, p / maxPeak)));

    return {
      audioBuffer,
      peaks: normalized,
      duration: audioBuffer.duration,
    };
  } finally {
    void ctx.close().catch(() => {});
  }
}

export function sliceAudioBufferToWav(
  audioBuffer: AudioBuffer,
  startSeconds: number,
  endSeconds: number
): Blob {
  const sampleRate = audioBuffer.sampleRate;
  const numChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
  const clampedStart = Math.max(0, Math.min(audioBuffer.duration - 0.1, startSeconds));
  const clampedEnd = Math.max(clampedStart + 0.1, Math.min(audioBuffer.duration, endSeconds));

  const startSample = Math.floor(clampedStart * sampleRate);
  const endSample = Math.min(audioBuffer.length, Math.floor(clampedEnd * sampleRate));
  const frameCount = Math.max(1, endSample - startSample);

  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // RIFF header
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');

  // fmt chunk
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);

  // data chunk
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channelData: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channelData.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    const idx = startSample + i;
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channelData[ch][idx] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], {type: 'audio/wav'});
}
