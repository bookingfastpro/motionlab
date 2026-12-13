// Export iOS seulement. Les vidéos restent sur disque. Le pont reçoit les
// paramètres des calques et les images fixes, jamais les images des rushs.
import { modelPose } from './modelpreview.js';
import { animFx, lookOf, needsPixels, propsAt } from './effects.js';
import { drawText } from './text.js';
import { motionUnit, introLength } from './kinetic.js';
import { elementOf, elementIntro } from './elements.js';
import { editorialOf, editorialIntro } from './editorial.js';
import { accentOf, accentIntro } from './accents.js';
import { widgetOf, widgetIntro } from './widgets.js';
import { transitionSource, modelCuts, modelTiming } from './cut.js';

const transitions = new Set(['fade', 'slideLeft', 'slideRight', 'slideUp', 'slideDown',
  'white', 'black', 'wipe', 'zoom', 'blur', 'circle']);
const animated = c => c.motion || c.frame || c.keys?.length ||
  [c.animIn, c.animOut, c.animLoop].some(a => a && a.type !== 'none');

// Dernière validation côté iOS sur la piste réelle (format, durée, débit et cadence).
export function copyCandidate(plan, customRate) {
  if (customRate || plan.video?.length !== 1) return false;
  const [v] = plan.video;
  return v.start === 0 && v.from === 0 && v.speed === 1 && v.scale === 1 &&
    !v.rot && !v.flip && !v.x && !v.y;
}

// Fin de l'animation interne de drawText, en temps source. Après l'entrée
// une seule texture suffit, même si le titre reste affiché plusieurs minutes.
function titleIntro(c) {
  if (widgetOf(c)) return widgetIntro;
  if (accentOf(c)) return accentIntro;
  if (editorialOf(c)) return editorialIntro;
  if (elementOf(c)) return elementIntro;
  if (motionUnit(c.style?.textAnim)) return introLength;
  const words = c.text.split(/\s+/).length;
  const chars = c.text.toUpperCase().length;
  switch (c.style?.textAnim || 'none') {
    case 'none': return 0;
    case 'letters': return 0.3 + chars * 0.035;
    case 'bounce': return 0.45 + chars * 0.045;
    case 'rise': return 0.55 + words * 0.12;
    case 'words': return 0.32 + words * 0.13;
    case 'spread': return 1.4;
    case 'blur': return 0.9;
    default: return null;
  }
}

export function titleLayer(c, z, fps, cut) {
  const duration = (c.out - c.in) / c.speed;
  const sourceEnd = titleIntro(c);
  if (sourceEnd == null || (sourceEnd && c.words?.length)) return null;
  const intro = Math.min(duration, Math.max(0, sourceEnd / (c.style?.animSpeed || 1) - c.in) / c.speed);
  if (intro * fps > 180 || c.keys?.some(k => k.scale !== c.keys[0].scale)) return null;
  return { c, item:{ start:c.start, end:c.start+duration, z }, cut, intro,
    count:animated(c) ? Math.ceil(duration * fps) : 1 };
}

export function compositionPlan({ clips, tracks, media, background }, width, height, fps) {
  if (!/^#[a-f0-9]{6}$/i.test(background)) return null;
  const sources = new Map(media.map(m => [m.id, m]));
  const { incoming } = modelCuts({ clips, tracks });
  const order = new Map(tracks.map((t, i) => [t.id, -i]));
  const layers = [], audio = [];
  let length = 0, mix = false, videos = 0, samples = 0;
  for (const c of [...clips].sort((a, b) => a.start - b.start)) {
    const m = sources.get(c.mediaId);
    const text = c.text != null;
    const duration = (c.out - c.in) / c.speed;
    const end = c.start + duration;
    if (!(c.start >= 0 && c.in >= 0 && c.speed > 0 && duration > 0 && Number.isFinite(end)) ||
        (!text && (!m || m.missing))) return null;
    length = Math.max(length, end);
    const timing = { start: c.start, end, from: c.in, to: c.out, speed: c.speed };
    if (!text && m.type !== 'image' && c.volume > 0 && m.hasAudio !== false) {
      if (!m.native || !m.file || c.speed !== 1 || c.denoise || c.enhance || c.isolate ||
          c.volume > 1 || (c.fadeIn || 0) + (c.fadeOut || 0) > duration) mix = true;
      audio.push({ ...timing, file: m.file, volume: c.volume, fadeIn: c.fadeIn || 0, fadeOut: c.fadeOut || 0 });
    }
    if (c.audioOnly || m?.type === 'audio') continue;
    if (!order.has(c.track) || c.stab || c.removeBg || needsPixels(c) || c.bgFill === 'blur' ||
        (c.mask && c.mask !== 'none') || (c.blend && c.blend !== 'source-over') ||
        c.animIn?.type === 'blur' || c.animOut?.type === 'blur') return null;
    const item = { ...timing, z: order.get(c.track) };
    if (c.linkId) item.group = c.linkId;
    let intro = 0;
    if (text) {
      const title = titleLayer(c,item.z,fps);
      if (!title) return null;
      intro = title.intro;
    } else {
      if (!(m.width > 0 && m.height > 0)) return null;
      if (m.type === 'video' && m.native && m.file) {
        item.file = m.file;
        videos++;
      } else if (m.type === 'image' && m.native && m.file) {
        item.imageFile = m.file;
      } else if (m.type !== 'image' || !m.url) return null;
      const { brightness, contrast, saturation, hue, sepia, blur } = lookOf(c);
      Object.assign(item, { brightness, contrast, saturation, hue, sepia, blur,
        line: (c.frame?.bw || 0) * Math.min(width, height) / 1000, stroke: c.frame?.bc || '#ffffff',
        shadow: c.frame?.sh || 0, glow: c.frame?.gc || '' });
    }
    const prev = transitionSource(clips, c);
    const cut = incoming.get(c);
    if (cut) {
      if (!transitions.has(cut.type)) return null;
    } else if (prev) {
      if (text || prev.text != null || (c.animIn?.type && c.animIn.type !== 'none') ||
          !transitions.has(c.trans.type) || !(c.trans.dur > 0)) return null;
      item.transition = c.trans.type;
      item.overlap = Math.min(c.start - prev.start, duration, (prev.out - prev.in) / prev.speed, c.trans.dur);
    }
    const count = animated(c) ? Math.ceil(duration * fps) : 1;
    if ((samples += count) > 24000) return null;
    layers.push({ c, m, item, count, intro, cut });
  }
  if (!videos) return null;
  return { width, height, fps, background, length, layers, mix, audio: mix ? [] : audio };
}

function png(canvas) {
  const data = canvas.toDataURL('image/png').split(',')[1];
  if (!data) throw new Error('Image trop grande pour la composition');
  return data;
}

async function still(m) {
  const image = new Image();
  image.src = m.url;
  await image.decode();
  const cv = document.createElement('canvas');
  try {
    cv.width = image.naturalWidth;
    cv.height = image.naturalHeight;
    cv.getContext('2d').drawImage(image, 0, 0);
    return png(cv);
  } finally { cv.width = 0; }
}

// Un dessin par changement de mot, pas un aller-retour JavaScript par image.
function titleBitmap(c, time, width, height) {
  const cv = document.createElement('canvas');
  try {
    const g = cv.getContext('2d');
    const title = { ...c, x: 0, y: 0, scale: propsAt(c, time).scale, opacity: 1 };
    const local = c.in + (time - c.start) * c.speed;
    const box = drawText(g, title, local, width, height);
    if (!box) return null;
    const pad = Math.ceil(Math.min(width, height) * (motionUnit(c.style?.textAnim)
      ? Math.max(0.09, c.style.size * title.scale * 0.002) : 0.09));
    cv.width = Math.ceil(box.w) + 2 * pad;
    cv.height = Math.ceil(box.h) + 2 * pad;
    g.translate((cv.width - width) / 2, (cv.height - height) / 2);
    drawText(g, title, local, width, height);
    return { data: png(cv), w: cv.width, h: cv.height };
  } finally { cv.width = 0; }
}

function titlePose(c, t, width, height, { w, h }) {
  const v = propsAt(c, t), f = animFx(c, t);
  return [v.opacity * f.alpha, width * (0.5 + v.x + f.dx), height * (0.5 + v.y + f.dy),
    (v.rot + f.rot) * Math.PI / 180, f.scale, f.scale,
    -w/2, -h/2, w, h, 0, -w/2, -h/2, w, h];
}

export async function compositionPayload(plan, signal, report = () => {}) {
  const { layers, width, height, fps, length, background, audio, mix } = plan;
  const visual = [];
  let bytes = 0, lastYield = performance.now();
  for (const [index, { c, m, item, count, intro, cut }] of layers.entries()) {
    signal.throwIfAborted();
    const cuts = [item.start];
    if (intro) {
      for (let frame = Math.ceil(item.start * fps) + 1; frame / fps < item.end; frame++) {
        cuts.push(frame / fps);
        if (frame / fps >= item.start + intro) break;
      }
    }
    if (c.words && ['karaoke', 'mot'].includes(c.style?.mode)) {
      for (const word of c.words) {
        const time = c.start + (word.start - c.in) / c.speed;
        if (time > cuts.at(-1) + 0.00002 && time < item.end) cuts.push(time);
      }
    }
    cuts.push(item.end);
    for (let j = 0; j < cuts.length - 1; j++) {
      signal.throwIfAborted();
      const start = cuts[j], end = cuts[j + 1];
      const first = Math.ceil(start * fps - 1e-7);
      const sample = intro ? Math.max(start, first / fps) : (start + end) / 2;
      const title = c.text != null ? titleBitmap(c, sample, width, height) : null;
      if (c.text != null && !title) continue;
      const data = title?.data ?? (m?.type === 'image' && !item.imageFile ? await still(m) : undefined);
      // Borner les copies temporaires de la passerelle iOS.
      if ((bytes += data?.length || 0) > 16 * 1024 * 1024 || visual.length >= 1000) throw Error('Composition trop volumineuse');
      const poses = [];
      const frames = count === 1 ? 1 : Math.max(1, Math.ceil(end * fps - 1e-7) - first);
      for (let i = 0; i < frames; i++) {
        const t = Math.max(start, Math.min(end - 1e-8, (first + i) / fps));
        const pose = title ? titlePose(c, t, width, height, title)
          : modelPose(c, t, width, height, m.width, m.height);
        if (pose.length !== 15 || !pose.every(Number.isFinite)) throw Error('Position de calque invalide');
        poses.push(pose);
        if (i % 120 === 0 && performance.now() - lastYield > 16) {
          report((index + (j + i / frames) / (cuts.length - 1)) / layers.length);
          await new Promise(resolve => setTimeout(resolve, 0));
          signal.throwIfAborted();
          lastYield = performance.now();
        }
      }
      const layer = { ...item, start, end, data, poses };
      if (cut) modelTiming(layer,cut);
      visual.push(layer);
    }
  }
  signal.throwIfAborted();
  return { video: [], audio, mix, background, composition: { visual, length } };
}
