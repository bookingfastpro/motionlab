import { bitmap, modelPose } from './modelpreview.js';
import { needsPixels, lookOf } from './effects.js';
import { previewRate } from './previewrate.js';
import { titleLayer, compositionPayload } from './movieComposition.js';
import { transitionSource, modelCuts, modelTiming } from './cut.js';

const transitions = new Set(['fade','slideLeft','slideRight','slideUp','slideDown','white','black','wipe','zoom','blur','circle']);
const end = c => c.start + (c.out - c.in) / c.speed;
const duration = c => end(c) - c.start;
const animated = c => c.motion || c.frame || c.keys?.length || [c.animIn,c.animOut,c.animLoop].some(a => a && a.type !== 'none');

// Décision synchrone, avant tout décodage. Ne jamais ignorer un effet non pris en charge.
export function livePlan(state, width, height) {
  const sources = new Map(state.media.map(m => [m.id,m]));
  const { cuts, incoming } = modelCuts(state);
  const fps = previewRate(state.clips, sources);
  const z = new Map(state.tracks.map((t,i) => [t.id, -i]));
  const layers = [], audio = [], titles = [], groupedTitles = [];
  let length = 0, samples = 0;
  if (!/^#[a-f0-9]{6}$/i.test(state.background)) return null;
  for (const c of [...state.clips].sort((a,b) => a.start-b.start)) {
    if (!(c.speed > 0 && c.out > c.in && c.start >= 0 && Number.isFinite(end(c)))) return null;
    length = Math.max(length, end(c));
    if (c.text != null) {
      if (c.linkId && cuts.some(j => j.left.includes(c) || j.right.includes(c))) {
        const title = titleLayer(c,z.get(c.track),fps,incoming.get(c));
        if (!title) return null;
        title.item.group = c.linkId;
        groupedTitles.push(title);
        continue;
      }
      if (c.trans && c.trans.type !== 'none') return null;
      titles.push(c);
      continue;
    }
    const m = sources.get(c.mediaId);
    if (!m || m.missing) return null;
    const image = m.type === 'image';
    const file = m.type !== 'video' ? m.file : m.previewUrl && m.proxyFile ? m.proxyFile :
      m.proxyState === 'done' && Math.max(m.width,m.height) <= 1280 ? m.file : null;
    const sound = c.audioOnly || m.type === 'audio';
    if (sound && !c.volume) continue;
    if (!image && (!m.native || !file)) return null;
    const part = { file, start:c.start, from:c.in, to:c.out, speed:c.speed, end:end(c) };
    if (!image && c.volume > 0 && m.hasAudio !== false) {
      if (c.denoise || c.enhance || c.isolate || c.duck > 0 || c.volume > 1 || (c.fadeIn || 0)+(c.fadeOut || 0)>duration(c)) return null;
      audio.push({ ...part, volume:c.volume, fadeIn:c.fadeIn || 0, fadeOut:c.fadeOut || 0 });
    }
    if (sound) continue;
    if (c.stab || c.removeBg || needsPixels(c) || (c.mask && c.mask !== 'none') ||
        c.bgFill === 'blur' || (c.blend && c.blend !== 'source-over') ||
        !(m.width && m.height) || (image && !m.url)) return null;
    const count = animated(c) ? Math.ceil(duration(c)*fps) : 1;
    if ((samples += count) > 400*fps) return null;
    const { brightness, contrast, saturation, hue, sepia, blur } = lookOf(c);
    const item = { ...part, z:z.get(c.track), brightness, contrast, saturation, hue, sepia, blur,
      line:(c.frame?.bw || 0)*Math.min(width,height)/1000, stroke:c.frame?.bc || '#ffffff',
      shadow:c.frame?.sh || 0, glow:c.frame?.gc || '' };
    const cut = incoming.get(c);
    if (c.linkId) item.group = c.linkId;
    const prev = transitionSource(state.clips, c);
    if (cut) {
      if (!transitions.has(cut.type)) return null;
      modelTiming(item,cut);
    } else if (prev) {
      if (prev.text != null || !transitions.has(c.trans.type) || !(c.trans.dur > 0)) return null;
      item.transition = c.trans.type;
      item.overlap = Math.min(c.start - prev.start,duration(prev),duration(c),c.trans.dur);
    }
    layers.push({ clip:c, item, count, media:m, image });
  }
  if (layers.length ? !layers.some(l=>!l.image) : !audio.length) return null;
  for (const c of titles) {
    if (layers.some(l => l.item.z >= z.get(c.track) && l.item.start < end(c) && l.item.end > c.start)) return null;
  }
  titles.sort((a,b)=>z.get(a.track)-z.get(b.track));
  layers.sort((a,b)=>a.item.z-b.item.z || a.item.start-b.item.start);
  return { groupedTitles, width, height, fps, layers, titles, audio, length, background:state.background };
}

export async function livePayload(plan, signal) {
  const { layers, titles, groupedTitles, ...base } = plan;
  const visual = [];
  for (const { clip, item, count, media, image } of layers) {
    signal.throwIfAborted();
    const poses = [];
    for (let i=0; i<count; i++) {
      poses.push(modelPose(clip, clip.start+i/base.fps, base.width, base.height, media.width, media.height));
      if (i && i%300 === 0) {
        await new Promise(resolve => setTimeout(resolve,0));
        signal.throwIfAborted();
      }
    }
    const data = image ? (await bitmap(media.url)).data : undefined;
    visual.push({ ...item, poses, data });
  }
  if (groupedTitles?.length) {
    const result = await compositionPayload({ ...base, layers:groupedTitles },signal);
    visual.push(...result.composition.visual);
  }
  signal.throwIfAborted();
  return { ...base, visual };
}

// Échantillons espacés du lecteur, interpolés à la cadence réelle de l'écran.
// Borner l'avance en cas de blocage. Une recherche crée une nouvelle horloge.
export function previewTime(clock, now) {
  const elapsed = clock.running ? Math.max(0, Math.min(0.15, (now-clock.at)/1000)) : 0;
  return clock.time + elapsed;
}
