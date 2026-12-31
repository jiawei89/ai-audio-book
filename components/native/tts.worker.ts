/// The narration engine for the home tool, on its own thread: loads
/// Kokoro-82M (ONNX, q8) once per visit, then narrates sentence chunks and
/// streams progress, peaks and a WAV back to the page.
///
/// Where bytes come from:
/// - The ONNX WASM runtime is self-hosted at /onnx/ — scripts/fetch-onnx-runtime.mjs
///   places the pinned onnxruntime-web build (from node_modules, verified by
///   sha256) into dist/onnx/ in the postbuild step.
/// - The model file is fetched at runtime from the publisher's repo
///   (onnx-community/Kokoro-82M-v1.0-ONNX; revision 1939ad2a8e416c0acfeecc08a694d14ef25f2231,
///   served immutable by Hugging Face's LFS CDN, with CORS).

import { KokoroTTS, env as kokoroEnv } from "kokoro-js";

type GenerateRequest = { type: "generate"; id: number; chunks: string[]; voice: string };

const ctx = self as unknown as {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
};

const SAMPLE_RATE = 24000;
const PEAK_BUCKETS = 110;

// The ORT WASM runtime is served same-origin from /onnx/ (see
// scripts/fetch-onnx-runtime.mjs). Thread count and proxy keep the library
// defaults: without cross-origin isolation ORT runs single-threaded, still
// fine for an 82M model.
kokoroEnv.wasmPaths = "/onnx/";

let engine: Promise<KokoroTTS> | null = null;

function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function loadEngine(): Promise<KokoroTTS> {
  if (!engine) {
    engine = KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
      dtype: "q8",
      device: "wasm",
      progress_callback: (progress: { status?: string; loaded?: number; total?: number; file?: string }) => {
        if (progress.status === "progress" && (progress.total ?? 0) > 0) {
          const pct = Math.min(100, Math.round(((progress.loaded ?? 0) / (progress.total ?? 1)) * 100));
          ctx.postMessage({ type: "model-progress", pct, file: progress.file ?? "" });
        }
      },
    })
      .then((tts) => {
        ctx.postMessage({ type: "ready" });
        return tts;
      })
      .catch((error: unknown) => {
        engine = null;
        ctx.postMessage({ type: "model-error", message: describe(error) });
        throw error;
      });
  }
  return engine;
}

function joinFloat32(parts: Float32Array[]): Float32Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const joined = new Float32Array(total);
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

/** 16-bit PCM WAV wrapper around the narrated samples. */
function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataBytes, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  return buffer;
}

/** Max-abs peak per bucket, normalized to the loudest bucket, for the waveform. */
function peaksOf(parts: Float32Array[], buckets: number): number[] {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const peaks = new Array<number>(buckets).fill(0);
  if (total === 0) return peaks;
  const size = total / buckets;
  let position = 0;
  let loudest = 0.0001;
  for (const part of parts) {
    for (let i = 0; i < part.length; i++) {
      const bucket = Math.min(buckets - 1, Math.floor((position + i) / size));
      const value = Math.abs(part[i]);
      if (value > peaks[bucket]) peaks[bucket] = value;
      if (value > loudest) loudest = value;
    }
    position += part.length;
  }
  return peaks.map((peak) => Math.min(1, peak / loudest));
}

async function narrate(request: GenerateRequest): Promise<void> {
  try {
    const tts = await loadEngine();
    const parts: Float32Array[] = [];
    let seconds = 0;
    for (let i = 0; i < request.chunks.length; i++) {
      const audio = await tts.generate(request.chunks[i], { voice: request.voice as "af_heart", speed: 1 });
      const samples = audio.audio as Float32Array;
      parts.push(samples);
      seconds += samples.length / (audio.sampling_rate || SAMPLE_RATE);
      ctx.postMessage({
        type: "progress",
        id: request.id,
        done: i + 1,
        total: request.chunks.length,
        seconds: Math.round(seconds * 10) / 10,
      });
    }
    const joined = joinFloat32(parts);
    const wav = encodeWav(joined, SAMPLE_RATE);
    ctx.postMessage({ type: "result", id: request.id, wav, seconds, peaks: peaksOf(parts, PEAK_BUCKETS) }, [wav]);
  } catch (error: unknown) {
    ctx.postMessage({ type: "gen-error", id: request.id, message: describe(error) });
  }
}

let busy = false;

ctx.addEventListener("message", (event: MessageEvent) => {
  const data = event.data as { type?: string; id?: number };
  if (data?.type === "init") {
    void loadEngine().catch(() => {});
    return;
  }
  if (data?.type === "generate") {
    if (busy) {
      ctx.postMessage({ type: "gen-error", id: data.id ?? 0, message: "busy" });
      return;
    }
    busy = true;
    void narrate(data as unknown as GenerateRequest).finally(() => {
      busy = false;
    });
  }
});
