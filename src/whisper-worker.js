// Worker : transcription avec Whisper (transformers.js), entièrement dans le navigateur.
import { pipeline } from '@huggingface/transformers';

let asr = null;
let loadedModel = null;

async function load(model) {
  if (asr && loadedModel === model) return;
  const webgpu = !!(self.navigator && navigator.gpu && (await navigator.gpu.requestAdapter().catch(() => null)));
  const files = new Map();
  const progress_callback = (p) => {
    if (p.status === 'progress' && p.total) {
      files.set(p.file, { loaded: p.loaded, total: p.total });
      let loaded = 0, total = 0;
      for (const f of files.values()) { loaded += f.loaded; total += f.total; }
      self.postMessage({ type: 'download', progress: loaded / total, mb: total / 1e6 });
    }
  };
  asr = await pipeline('automatic-speech-recognition', model, webgpu
    ? { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, progress_callback }
    : { device: 'wasm', dtype: 'q8', progress_callback });
  loadedModel = model;
  self.postMessage({ type: 'ready', device: webgpu ? 'webgpu' : 'wasm' });
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      await load(data.model);
    } else if (data.type === 'run') {
      await load(data.model);
      const out = await asr(data.audio, {
        language: data.language || null,
        task: 'transcribe',
        return_timestamps: 'word',
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      const words = (out.chunks || [])
        .map((c) => ({ text: c.text.trim(), start: c.timestamp[0], end: c.timestamp[1] ?? c.timestamp[0] + 0.3 }))
        .filter((w) => w.text);
      self.postMessage({ type: 'result', id: data.id, words });
    }
  } catch (e) {
    self.postMessage({ type: 'error', id: data.id, message: String(e?.message || e) });
  }
};
