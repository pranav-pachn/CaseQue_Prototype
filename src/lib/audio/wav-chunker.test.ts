import { describe, expect, it } from "vitest";
import {
  encodeMonoWav16,
  mixDownToMono,
  resampleMonoLinear,
  splitPcmIntoOverlappingWavChunks,
} from "@/lib/audio/wav-chunker";

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  return String.fromCharCode(...bytes.slice(start, start + len));
}

describe("wav-chunker", () => {
  it("encodes valid RIFF/WAVE 16-bit mono PCM buffers", () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const wav = encodeMonoWav16(samples, 16_000);

    expect(wav.byteLength).toBe(44 + samples.length * 2);
    expect(readAscii(wav, 0, 4)).toBe("RIFF");
    expect(readAscii(wav, 8, 4)).toBe("WAVE");
    expect(readAscii(wav, 12, 4)).toBe("fmt ");
    expect(readAscii(wav, 36, 4)).toBe("data");
  });

  it("splits 60s of 16kHz PCM audio into 3 valid standalone WAV chunks with 2s overlap", () => {
    const sampleRate = 16_000;
    const totalSamples = 60 * sampleRate;
    const samples = new Float32Array(totalSamples);
    for (let i = 0; i < totalSamples; i += 1) {
      samples[i] = Math.sin(i * 0.01);
    }

    const chunks = splitPcmIntoOverlappingWavChunks(samples, sampleRate, {
      chunkSeconds: 24,
      overlapSeconds: 2,
    });

    // [0..24s], [22..46s], [44..60s] => 3 chunks
    expect(chunks).toHaveLength(3);
    expect(chunks[0].byteLength).toBe(44 + 24 * sampleRate * 2);
    expect(chunks[1].byteLength).toBe(44 + 24 * sampleRate * 2);
    expect(chunks[2].byteLength).toBe(44 + 16 * sampleRate * 2);

    for (const chunk of chunks) {
      expect(readAscii(chunk, 0, 4)).toBe("RIFF");
      expect(readAscii(chunk, 8, 4)).toBe("WAVE");
    }
  });

  it("mixes stereo to mono and resamples cleanly", () => {
    const left = new Float32Array([1, 0, -1, 0]);
    const right = new Float32Array([0, 1, 0, -1]);
    const mono = mixDownToMono([left, right]);
    expect(Array.from(mono)).toEqual([0.5, 0.5, -0.5, -0.5]);

    const resampled = resampleMonoLinear(new Float32Array(48_000), 48_000, 16_000);
    expect(resampled.length).toBe(16_000);
  });
});
