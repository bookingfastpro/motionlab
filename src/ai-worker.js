// Worker IA (transformers.js) : synthèse vocale et agrandissement d'image, dans le navigateur.
import { pipeline, RawImage } from '@huggingface/transformers';

const pipes = new Map();

async function get(task, model, options = {}) {
  const key = `${task}|${model}`;
  if (!pipes.has(key)) {
    const files = new Map();
    const progress_callback = (p) => {
      if (p.status === 'progress' && p.total) {
        files.set(p.file, { loaded: p.loaded, total: p.total });
        let loaded = 0, total = 0;
        for (const f of files.values()) { loaded += f.loaded; total += f.total; }
        self.postMessage({ type: 'download', progress: loaded / total, mb: total / 1e6 });
      }
    };
    pipes.set(key, pipeline(task, model, { ...options, progress_callback }).catch((e) => { pipes.delete(key); throw e; }));
  }
  return pipes.get(key);
}

/** Découpe un long texte en phrases (le modèle de voix préfère des morceaux courts). */
function sentences(text) {
  const parts = text.replace(/\s+/g, ' ').trim().match(/[^.!?…;:]+[.!?…;:]*|.+$/g) || [];
  const out = [];
  for (let p of parts) {
    p = p.trim();
    if (!p) continue;
    while (p.length > 220) { // très longue phrase : coupe sur une virgule ou un espace
      let cut = p.lastIndexOf(',', 220);
      if (cut < 60) cut = p.lastIndexOf(' ', 220);
      out.push(p.slice(0, cut + 1).trim());
      p = p.slice(cut + 1).trim();
    }
    if (p) out.push(p);
  }
  return out;
}

self.onmessage = async ({ data }) => {
  const { id } = data;
  try {
    if (data.type === 'tts') {
      const tts = await get('text-to-speech', data.model, { dtype: 'fp32' });
      const chunks = [];
      let sr = 16000;
      const list = sentences(data.text);
      for (let i = 0; i < list.length; i++) {
        self.postMessage({ type: 'step', id, progress: i / list.length, text: `Voix : phrase ${i + 1}/${list.length}` });
        const out = await tts(list[i]);
        sr = out.sampling_rate;
        chunks.push(out.audio, new Float32Array(Math.round(sr * 0.25))); // petite pause entre les phrases
      }
      const total = chunks.reduce((s, c) => s + c.length, 0);
      const audio = new Float32Array(total);
      let o = 0;
      for (const c of chunks) { audio.set(c, o); o += c.length; }
      self.postMessage({ type: 'result', id, audio, sampling_rate: sr }, [audio.buffer]);
    } else if (data.type === 'upscale') {
      const gpu = !!(self.navigator?.gpu && (await navigator.gpu.requestAdapter().catch(() => null)));
      let up;
      try {
        up = await get('image-to-image', 'Xenova/swin2SR-classical-sr-x2-64', gpu ? { device: 'webgpu', dtype: 'fp32' } : { dtype: 'fp32' });
      } catch {
        up = await get('image-to-image', 'Xenova/swin2SR-classical-sr-x2-64', { dtype: 'fp32' });
      }
      self.postMessage({ type: 'step', id, progress: 0.5, text: 'Agrandissement en cours… (peut prendre une minute)' });
      const img = await RawImage.fromBlob(data.blob);
      let out = await up(img);
      // le modèle complète l'image à un multiple de 64 px : on recadre à exactement ×2
      const W2 = img.width * 2, H2 = img.height * 2;
      if (out.width > W2 || out.height > H2) out = await out.crop([0, 0, Math.min(out.width, W2) - 1, Math.min(out.height, H2) - 1]);
      const blob = await out.toBlob('image/png');
      self.postMessage({ type: 'result', id, blob });
    }
  } catch (e) {
    self.postMessage({ type: 'error', id, message: String(e?.message || e) });
  }
};
