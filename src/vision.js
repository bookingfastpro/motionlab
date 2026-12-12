// IA visuelle avec MediaPipe (dans le navigateur) : détourage des personnes et détection de visages.
import { FilesetResolver, ImageSegmenter, FaceDetector } from '@mediapipe/tasks-vision';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';
const SEG_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite';

let fileset = null;
const getFileset = () => (fileset ??= FilesetResolver.forVisionTasks(WASM));

async function create(Task, options) {
  const fs = await getFileset();
  try {
    return await Task.createFromOptions(fs, { ...options, baseOptions: { ...options.baseOptions, delegate: 'GPU' } });
  } catch {
    return await Task.createFromOptions(fs, { ...options, baseOptions: { ...options.baseOptions, delegate: 'CPU' } });
  }
}

// ---------- détourage ----------
let segmenter = null;
let segLoading = null;
export let segError = null;
const waiting = new Set();

/** Charge le modèle de détourage (une fois). `onReady` est rappelé quand il est prêt. */
export function loadSegmenter(onReady) {
  if (segmenter) return Promise.resolve(segmenter);
  if (onReady) waiting.add(onReady);
  segLoading ??= create(ImageSegmenter, {
    baseOptions: { modelAssetPath: SEG_MODEL },
    runningMode: 'IMAGE',
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  }).then((s) => {
    segmenter = s;
    waiting.forEach((fn) => fn());
    waiting.clear();
    return s;
  }).catch((e) => { segError = e; segLoading = null; throw e; });
  return segLoading;
}

let small = null, smallCtx = null;
const maskCache = new Map(); // clé -> canvas du masque

/**
 * Masque « personne » de l'image `source` (taille sw × sh) : un canvas dont l'alpha vaut 1 sur la personne.
 * Retourne null tant que le modèle n'est pas chargé.
 */
export function personMask(source, sw, sh, key) {
  if (!segmenter) { loadSegmenter().catch(() => {}); return null; }
  if (key && maskCache.has(key)) return maskCache.get(key);
  const k = Math.min(1, 384 / Math.max(sw, sh));
  const mw = Math.max(16, Math.round(sw * k)), mh = Math.max(16, Math.round(sh * k));
  if (!small) { small = document.createElement('canvas'); smallCtx = small.getContext('2d', { willReadFrequently: true }); }
  if (small.width !== mw || small.height !== mh) { small.width = mw; small.height = mh; }
  smallCtx.drawImage(source, 0, 0, mw, mh);
  const res = segmenter.segment(small);
  const bg = res.confidenceMasks[0]; // catégorie 0 = arrière-plan
  const arr = bg.getAsFloat32Array();
  const out = document.createElement('canvas');
  out.width = bg.width; out.height = bg.height;
  const octx = out.getContext('2d');
  const img = octx.createImageData(out.width, out.height);
  for (let i = 0; i < arr.length; i++) {
    let a = (1 - arr[i] - 0.15) / 0.7; // un peu de contraste pour des bords nets sans halo
    a = a < 0 ? 0 : a > 1 ? 1 : a;
    img.data[i * 4 + 3] = a * 255;
  }
  octx.putImageData(img, 0, 0);
  res.confidenceMasks.forEach((m) => m.close());
  if (key) {
    maskCache.set(key, out);
    if (maskCache.size > 40) maskCache.delete(maskCache.keys().next().value);
  }
  return out;
}

// ---------- visages ----------
let detector = null;
async function getDetector() {
  detector ??= await create(FaceDetector, {
    baseOptions: { modelAssetPath: FACE_MODEL },
    runningMode: 'IMAGE',
    minDetectionConfidence: 0.5,
  });
  return detector;
}

const once = (el, ev) => new Promise((res) => el.addEventListener(ev, res, { once: true }));

/** Plus grand visage de l'image : centre (0..1) ou null. */
function biggestFace(det, source, w, h) {
  const r = det.detect(source);
  let best = null;
  for (const d of r.detections) {
    const b = d.boundingBox;
    if (!b) continue;
    if (!best || b.width * b.height > best.width * best.height) best = b;
  }
  return best ? { cx: (best.originX + best.width / 2) / w, cy: (best.originY + best.height / 2) / h } : null;
}

/**
 * Suit le visage principal d'un média entre `from` et `to` (secondes du média), un relevé tous les `step` s.
 * Retourne [{ t, cx, cy }] lissé, ou [] si aucun visage.
 */
export async function trackFace(media, from, to, step = 0.5, onProgress) {
  const det = await getDetector();
  if (media.type === 'image') {
    const img = new Image();
    img.src = media.url;
    await img.decode();
    const f = biggestFace(det, img, img.naturalWidth, img.naturalHeight);
    return f ? [{ t: 0, ...f }] : [];
  }
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true; // iOS : jamais en plein écran
  v.preload = 'auto';
  v.src = media.previewUrl || media.url;
  await once(v, 'loadeddata');
  const cv = document.createElement('canvas');
  const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
  cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
  const g = cv.getContext('2d');
  const raw = [];
  const n = Math.max(1, Math.ceil((to - from) / step));
  for (let i = 0; i <= n; i++) {
    const t = Math.min(to - 0.02, from + i * step);
    v.currentTime = t;
    await once(v, 'seeked');
    g.drawImage(v, 0, 0, cv.width, cv.height);
    raw.push({ t, f: biggestFace(det, cv, cv.width, cv.height) });
    onProgress?.(i / n);
  }
  v.removeAttribute('src');
  v.load();
  if (!raw.some((r) => r.f)) return [];
  // trous : on garde la dernière position connue (ou la prochaine au début)
  let last = raw.find((r) => r.f).f;
  for (const r of raw) { if (r.f) last = r.f; else r.f = last; }
  // lissage (moyenne glissante sur ~2 s) pour un cadrage calme
  const win = Math.max(1, Math.round(1 / step));
  return raw.map((r, i) => {
    let sx = 0, sy = 0, cnt = 0;
    for (let j = Math.max(0, i - win); j <= Math.min(raw.length - 1, i + win); j++) { sx += raw[j].f.cx; sy += raw[j].f.cy; cnt++; }
    return { t: r.t, cx: sx / cnt, cy: sy / cnt };
  });
}
