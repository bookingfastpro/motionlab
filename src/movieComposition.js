import {lutCube} from './luts.js';
// Export iOS seulement. Les vidéos restent sur disque. Le pont reçoit les
// paramètres des calques et les images fixes, jamais les images des rushs.
import { modelPose } from './modelpreview.js';
import { layerFrames } from './frameTiming.js';
import { animFx, lookOf, needsPixels, propsAt, processPixels, BLENDS, MASKS } from './effects.js';
import { drawText } from './text.js';
import { motionUnit, introLength } from './kinetic.js';
import { isMore } from './textMotion.js';
import { elementOf, elementIntro } from './elements.js';
import { editorialOf, editorialIntro } from './editorial.js';
import { accentOf, accentIntro } from './accents.js';
import { widgetOf, widgetIntro } from './widgets.js';
import { transitionSource, modelCuts, modelTiming } from './cut.js';

export const iosTransitions = Object.freeze(['fade', 'slideLeft', 'slideRight', 'slideUp', 'slideDown',
  'white', 'black', 'wipe', 'zoom', 'blur', 'circle', 'zoomOut','coverLeft','coverUp',
  'reveal','bounce','split','luma','desat','wipeSoft','wipeDiag','barn','pixelate','spin']);
const transitions = new Set(iosTransitions);
const animated = c => c.motion || c.frame || c.keys?.length ||
  [c.animIn, c.animOut, c.animLoop].some(a => a && a.type !== 'none');

// Dernière validation côté iOS sur la piste réelle (format, durée, débit et cadence).
export function copyCandidate(plan, customRate) {
  if (customRate || plan.video?.length !== 1) return false;
  const [v] = plan.video;
  return !v.grade && !v.cube && v.start === 0 && v.from === 0 && v.speed === 1 && v.scale === 1 &&
    !v.rot && !v.flip && !v.x && !v.y;
}

// Fin de l'animation interne de drawText, en temps source. Après l'entrée
// une seule texture suffit, même si le titre reste affiché plusieurs minutes.
export function titleIntro(c) {
  const base=titleMotionLength(c)
  return base!=null&&c.style?.deco&&c.style.deco!=='none'?Math.max(.7,base):base
}
function titleMotionLength(c){
  if (widgetOf(c)) return widgetIntro;
  if (accentOf(c)?.overlay) return (c.out-c.in)*(c.style.animSpeed||1);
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
  const intro = Math.min(duration, sourceEnd / (c.style?.animSpeed || 1) / c.speed);
  if (intro * fps > 180 || !c.sceneSource && c.keys?.some(k => k.scale !== c.keys[0].scale)) return null;
  return { c, item:{ start:c.start, end:c.start+duration, z }, cut, intro,
    count:animated(c) ? Math.ceil(duration * fps) : 1 };
}

export function compositionPlan({ clips, tracks, media, background }, width, height, fps, extended = false) {
  if (!/^#[a-f0-9]{6}$/i.test(background)) return null;
  const sources = new Map(media.map(m => [m.id, m]));
  const { incoming } = modelCuts({ clips, tracks });
  const order = new Map(tracks.map((t, i) => [t.id, -i]));
  const layers = [], audio = [], patches = [];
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
      if (!m.native || !m.file || (!extended && c.speed !== 1) || c.denoise || c.enhance || c.isolate ||
          c.duck > 0 || c.volume > 1 || (c.fadeIn || 0) + (c.fadeOut || 0) > duration) mix = true;
      audio.push({ ...timing, file: m.file, volume: c.volume, fadeIn: c.fadeIn || 0, fadeOut: c.fadeOut || 0,
        ...(extended && m.type==='video' && m.hasAudio == null && !c.audioOnly ? {optional:true} : {}) });
    }
    if (c.audioOnly || m?.type === 'audio') continue;
    if (!order.has(c.track)) return null;
    const look = lookOf(c);
    let patch = (c.stab && !(extended && c.stab.samples?.length)) || c.removeBg || (!extended && (needsPixels(c) || c.bgFill === 'blur')) ||
        (c.mask && c.mask !== 'none' && (!extended || !MASKS[c.mask])) ||
        (c.blend && c.blend !== 'source-over' && (!extended || !BLENDS[c.blend])) ||
        (!extended && (c.animIn?.type === 'blur' || c.animOut?.type === 'blur'));
    const item = { ...timing, z: order.get(c.track) };
    if (extended && c.blend) item.blend = c.blend;
    if (c.linkId) item.group = c.linkId;
    let intro = 0;
    if (text) {
      const title = titleLayer(c,item.z,fps);
      if (!title && !extended) return null;
      intro = title ? title.intro : duration;
    } else {
      if (!(m.width > 0 && m.height > 0)) return null;
      if (m.type === 'video' && m.native && m.file) {
        item.file = m.file;
        videos++;
      } else if (m.type === 'image' && m.native && m.file) {
        item.imageFile = m.file;
      } else if (m.type !== 'image' || !m.url) return null;
      const { brightness, contrast, saturation, hue, sepia, blur } = look;
      if (extended) {
        if (needsPixels(c)) item.grade = { ...look, chroma:c.chroma?.on ? c.chroma : undefined };
        if (c.bgFill === 'blur') item.blurFill = true;
      }
      Object.assign(item, { brightness, contrast, saturation, hue, sepia, blur,
        line: (c.frame?.bw || 0) * Math.min(width, height) / 1000, stroke: c.frame?.bc || '#ffffff',
        shadow: c.frame?.sh || 0, glow: c.frame?.gc || '' });
    }
    const prev = transitionSource(clips, c);
    let cut = incoming.get(c);
    if (cut) {
      if (!transitions.has(cut.type)) {
        if (!extended) return null;
        patches.push([cut.at-cut.d,cut.at]);
      }
    } else if (prev) {
      if (!(c.trans.dur > 0)) return null;
      item.transition = c.trans.type;
      item.overlap = Math.min(c.start - prev.start, duration, (prev.out - prev.in) / prev.speed, c.trans.dur);
      if (text || prev.text != null || (c.animIn?.type && c.animIn.type !== 'none') ||
          !transitions.has(c.trans.type)) {
        if (!extended) return null;
        patches.push([c.start-item.overlap,c.start]);
      }
      // Un titre découpé en textures ne doit pas recommencer le raccord à chaque image.
      if (text) {
        cut = { at:c.start, d:item.overlap, type:item.transition, z:item.z };
        delete item.overlap;
        delete item.transition;
      }
    }
    if (patch) {
      if (!extended) return null;
      patches.push([cut ? cut.at-cut.d : c.start-(item.overlap || 0),end]);
      continue;
    }
    const count = animated(c) || c.stab ? Math.ceil(duration * fps) : 1;
    if ((samples += count) > 24000 && !extended) return null;
    layers.push({ c, m, item, count, intro, cut });
  }
  if (!videos && !extended) return null;
  return { width, height, fps, background, length, layers, mix, audio: mix ? [] : audio,
    patches: mergeFrames(patches,fps,length) };
}

// Intervalles semi-ouverts. Deux effets simultanés ne produisent qu'une image.
export function mergeFrames(patches, fps, length) {
  const merged = [];
  for (const [a,b] of patches.sort((x,y)=>x[0]-y[0])) {
    const start = Math.max(0,Math.ceil(a*fps-1e-7));
    const end = Math.ceil(Math.min(length,b)*fps-1e-7);
    if (end <= start) continue;
    const last = merged.at(-1);
    if (last && last[1] >= start) last[1] = Math.max(last[1],end);
    else merged.push([start,end]);
  }
  return merged;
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
    const title = { ...c, x: 0, y: 0, scale: c.sceneSource ? 1 : propsAt(c, time).scale, opacity: 1 };
    const local = c.in + (time - c.start) * c.speed;
    const box = drawText(g, title, local, width, height);
    if (!box) return null;
    const pad = Math.ceil(Math.min(width, height) * (motionUnit(c.style?.textAnim)
      ? Math.max(0.09, c.style.size * title.scale * 0.002) : 0.09));
    cv.width = Math.ceil(box.w) + 2 * pad;
    cv.height = Math.ceil(box.h) + 2 * pad;
    // Les entrées longues traversent tout le cadre : ne pas les couper autour du texte.
    if (isMore(c.style?.textAnim) && motionUnit(c.style.textAnim) && (local - c.in) * (c.style.animSpeed || 1) < introLength) {
      cv.width = Math.max(cv.width, Math.ceil(width));
      cv.height = Math.max(cv.height, Math.min(Math.ceil(height), cv.height + 2 * pad));
    }
    g.translate((cv.width - width) / 2, (cv.height - height) / 2);
    drawText(g, title, local, width, height);
    return { data: png(cv), w: cv.width, h: cv.height };
  } finally { cv.width = 0; }
}

function titlePose(c, t, width, height, { w, h }) {
  const v = propsAt(c, t), f = animFx(c, t);
  const zoom=f.scale*(c.sceneSource?v.scale:1);
  return [v.opacity * f.alpha, width * (0.5 + v.x + f.dx), height * (0.5 + v.y + f.dy),
    (v.rot + f.rot) * Math.PI / 180, zoom * f.sx, zoom * f.sy,
    -w/2, -h/2, w, h, 0, -w/2, -h/2, w, h];
}

// Table RVB fixe en ordre rouge, vert, bleu. Les valeurs sont prémultipliées
// pour CIColorCubeWithColorSpace, y compris les transparences du fond vert.
export function gradeCube(grade) {
  return new Blob([gradeValues(grade)]);
}
export function gradeValues(grade) {
  // Si aucune autre correction ne doit être fusionnée, conserver la précision flottante.
  if (grade.lut && !['temperature','tint','wb','fade','chroma','shadowAmt','highlightAmt','duoAmt'].some(k=>grade[k])) {
    const cube=lutCube(grade.lut);
    if(cube)return cube;
  }
  const n=32, data=new Uint8ClampedArray(n*n*n*4);
  for (let i=0;i<n*n*n;i++) {
    data[i*4]=(i%32)*255/31;
    data[i*4+1]=((i>>5)%32)*255/31;
    data[i*4+2]=(i>>10)*255/31;
    data[i*4+3]=255;
  }
  processPixels({data,width:1024,height:32},{chroma:grade.chroma},{
    ...grade,grain:0,vignette:0,scanlines:0,sharpen:0,rgbShift:0,posterize:0,
  });
  const floats=new Float32Array(data.length);
  for (let i=0;i<data.length;i+=4) {
    const alpha=data[i+3]/255;
    for(let k=0;k<3;k++) floats[i+k]=alpha*data[i+k]/255;
    floats[i+3]=alpha;
  }
  return floats;
}

export async function compositionPayload(plan, signal, report = () => {}, stage) {
  const { layers, width, height, fps, length, background, audio, mix } = plan;
  const visual = [];
  const cubes = new Map();
  let bytes = 0, lastYield = performance.now();
  for (const [index, { c, m, item, count, intro, cut }] of layers.entries()) {
    signal.throwIfAborted();
    const g = item.grade;
    if (stage && g && (g.lut || g.shadowAmt || g.highlightAmt || g.duoAmt || g.chroma)) {
      const key = JSON.stringify(g);
      if (!cubes.has(key)) cubes.set(key,await stage.cube(gradeCube(g)));
      item.cube = cubes.get(key);
    }
    const cuts = [item.start];
    if (intro) {
      const timing = { start:item.start, end:item.end };
      if (cut) modelTiming(timing,cut);
      const grid = layerFrames(timing,fps);
      for (let i = 1; i < grid.count; i++) {
        const time = grid.at(i);
        cuts.push(time);
        if (time >= item.start + intro) break;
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
      const layer = { ...item, start, end };
      if (cut) modelTiming(layer,cut);
      const grid = layerFrames(layer,fps);
      layer.firstFrame = grid.first;
      const sample = intro ? grid.at(0) : (start + end) / 2;
      const title = c.text != null ? titleBitmap(c, sample, width, height) : null;
      if (c.text != null && !title) continue;
      const data = title?.data ?? (m?.type === 'image' && !item.imageFile ? await still(m) : undefined);
      // Borner les copies temporaires de la passerelle iOS.
      if (!stage && ((bytes += data?.length || 0) > 16 * 1024 * 1024 || visual.length >= 1000)) throw Error('Composition trop volumineuse');
      const poses = [], adjustments = [];
      const dynamicBlur = c.animIn?.type === 'blur' || c.animOut?.type === 'blur';
      const samples = c.stab?.samples;
      let stabIndex = 0;
      const frames = count === 1 ? 1 : grid.count;
      for (let i = 0; i < frames; i++) {
        const t = Math.max(start, Math.min(end - 1e-8, grid.at(i)));
        const pose = title ? titlePose(c, t, width, height, title)
          : modelPose(c, t, width, height, m.width, m.height, !!stage);
        if (stage && (dynamicBlur || samples?.length)) {
          const blur = dynamicBlur ? animFx(c,t).blur : 0;
          if (samples?.length) {
            const at = c.in + (t-c.start)*c.speed;
            while (stabIndex+1 < samples.length && samples[stabIndex+1].t <= at) stabIndex++;
            const a = samples[stabIndex], b = samples[stabIndex+1] || a;
            const k = Math.max(0, Math.min(1,(at-a.t)/(b.t-a.t || 1)));
            const value = key => a[key]+(b[key]-a[key])*k;
            adjustments.push([blur,value('dx'),value('dy'),value('da'),c.stab.zoom || 1.08]);
          } else adjustments.push([blur]);
        }
        if (!title && c.mask && c.mask !== 'none') {
          const side = Math.min(pose[8],pose[9]);
          if (c.mask !== 'rounded') {
            pose[6]+=(pose[8]-side)/2; pose[7]+=(pose[9]-side)/2;
            pose[8]=pose[9]=side;
          }
          pose[10]=c.mask==='circle' ? side/2 : c.mask==='rounded' ? side*.12 : 0;
        }
        if (pose.length !== 15 || !pose.every(Number.isFinite)) throw Error('Position de calque invalide');
        poses.push(pose);
        if (i % 120 === 0 && performance.now() - lastYield > 16) {
          report((index + (j + i / frames) / (cuts.length - 1)) / layers.length);
          await new Promise(resolve => setTimeout(resolve, 0));
          signal.throwIfAborted();
          lastYield = performance.now();
        }
      }
      Object.assign(layer,{ data, poses });
      if (adjustments.length) layer.adjustments = adjustments;
      if (stage && data) {
        layer.texture = await stage.texture(data);
        delete layer.data;
      }
      visual.push(layer);
    }
  }
  signal.throwIfAborted();
  return { video: [], audio, mix, background, composition: { visual, length } };
}
