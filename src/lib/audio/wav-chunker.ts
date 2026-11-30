export const MAX_RECORDING_SECONDS = 180; // 3 minutes per segment
export const DIRECT_REST_MAX_SECONDS = 25; // Safe margin below Sarvam's 30s REST limit
export const CHUNK_DURATION_SECONDS = 24;
export const CHUNK_OVERLAP_SECONDS = 2;
export const TARGET_SAMPLE_RATE = 16_000;

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Encodes mono Float32 PCM samples (-1..1) into a valid standalone RIFF WAV byte buffer (16-bit PCM).
 */
export function encodeMonoWav16(
  samples: Float32Array,
  sampleRate: number = TARGET_SAMPLE_RATE
): Uint8Array {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(offset, Math.round(int16), true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

/**
 * Splits mono PCM samples into sequential standalone WAV chunks with overlap,
 * avoiding corrupt mid-stream container splits.
 */
export function splitPcmIntoOverlappingWavChunks(
  samples: Float32Array,
  sampleRate: number = TARGET_SAMPLE_RATE,
  options: {
    chunkSeconds?: number;
    overlapSeconds?: number;
  } = {}
): Uint8Array[] {
  const chunkSeconds = options.chunkSeconds ?? CHUNK_DURATION_SECONDS;
  const overlapSeconds = options.overlapSeconds ?? CHUNK_OVERLAP_SECONDS;

  if (samples.length === 0) return [];

  const chunkSamples = Math.max(1, Math.round(chunkSeconds * sampleRate));
  const overlapSamples = Math.max(
    0,
    Math.min(chunkSamples - 1, Math.round(overlapSeconds * sampleRate))
  );
  const stepSamples = Math.max(1, chunkSamples - overlapSamples);

  if (samples.length <= chunkSamples) {
    return [encodeMonoWav16(samples, sampleRate)];
  }

  const chunks: Uint8Array[] = [];
  let start = 0;

  while (start < samples.length) {
    const end = Math.min(samples.length, start + chunkSamples);
    const slice = samples.subarray(start, end);
    chunks.push(encodeMonoWav16(slice, sampleRate));
    if (end >= samples.length) break;
    start += stepSamples;
  }

  return chunks;
}

export function mixDownToMono(channelData: Float32Array[]): Float32Array {
  if (channelData.length === 0) return new Float32Array(0);
  if (channelData.length === 1) return channelData[0];

  const length = channelData[0].length;
  const mono = new Float32Array(length);
  const count = channelData.length;

  for (let i = 0; i < length; i += 1) {
    let sum = 0;
    for (let ch = 0; ch < count; ch += 1) {
      sum += channelData[ch][i] ?? 0;
    }
    mono[i] = sum / count;
  }
  return mono;
}

export function resampleMonoLinear(
  samples: Float32Array,
  sourceRate: number,
  targetRate: number = TARGET_SAMPLE_RATE
): Float32Array {
  if (sourceRate === targetRate || samples.length === 0) {
    return samples;
  }
  const ratio = sourceRate / targetRate;
  const targetLength = Math.max(1, Math.round(samples.length / ratio));
  const output = new Float32Array(targetLength);

  for (let i = 0; i < targetLength; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = samples[idx] ?? 0;
    const s1 = samples[Math.min(samples.length - 1, idx + 1)] ?? s0;
    output[i] = s0 + (s1 - s0) * frac;
  }
  return output;
}

export interface PreparedAudioPayload {
  strategy: "single" | "chunked";
  blobs: Blob[];
  durationSeconds: number;
}

/**
 * Prepares recorded audio in the browser:
 * - <= 25s: sent as a single direct REST request.
 * - > 25s (up to 180s): decoded via Web Audio API to 16kHz mono PCM and split into
 *   valid standalone WAV chunks with 2s overlap.
 */
export async function prepareAudioForTranscription(
  blob: Blob,
  durationSeconds: number
): Promise<PreparedAudioPayload> {
  if (durationSeconds <= DIRECT_REST_MAX_SECONDS) {
    return {
      strategy: "single",
      blobs: [blob],
      durationSeconds,
    };
  }

  const AudioCtx =
    typeof window !== "undefined"
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      : undefined;

  if (!AudioCtx) {
    throw new Error(
      "Browser Web Audio decoding is unavailable to split recordings over 25 seconds. Please record under 25 seconds or enter text manually."
    );
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const channels: Float32Array[] = [];
    for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
      channels.push(decoded.getChannelData(ch));
    }
    const mono = mixDownToMono(channels);
    const resampled = resampleMonoLinear(
      mono,
      decoded.sampleRate,
      TARGET_SAMPLE_RATE
    );
    const wavChunks = splitPcmIntoOverlappingWavChunks(
      resampled,
      TARGET_SAMPLE_RATE,
      {
        chunkSeconds: CHUNK_DURATION_SECONDS,
        overlapSeconds: CHUNK_OVERLAP_SECONDS,
      }
    );
    const blobs = wavChunks.map((bytes) => {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      return new Blob([copy.buffer], { type: "audio/wav" });
    });

    return {
      strategy: blobs.length > 1 ? "chunked" : "single",
      blobs,
      durationSeconds: decoded.duration || durationSeconds,
    };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
