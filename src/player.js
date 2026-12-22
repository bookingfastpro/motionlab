import { incomingTime } from './frameTiming.js';
import { duckAt, voiceSpans } from './ducking.js';
import { lutPreview } from './lutPreview.js';
import {openFrames} from './exportFrames.js';
// Aperçu : dessine l'image du projet sur un canvas et synchronise les médias (vidéo, image, audio).
import { state, mediaOf, mediaTimeAt, isActive, clipEnd, projectDuration, emit, isPreviewReady, repairProxy, audioUrlOf } from './state.js';
import { isIOS, hasNativeImport, makeSequence, nativeScrubFrame, livePreview } from './native.js';
import { livePlan } from './liveplan.js';
import { transitionSource, modelCuts, modelOverlap, modelTime } from './cut.js';
import { liveClock } from './liveclock.js';
import { scrubQueue } from './scrub.js';
import { sequenceCache } from './sequence.js';
import { previewWindows, windowPlan, nearby } from './previewwindows.js';
import { modelScene } from './modelpreview.js';
import { cleanStatus } from './audiomix.js';
import { drawText } from './text.js';
import { editorialOf, editorialIntro } from './editorial.js';
import { widgetOf, widgetIntro } from './widgets.js';
import { personMask, loadSegmenter } from './vision.js';
import { stabAt } from './quality.js';
import { renderTransition, releaseTransitionBuffers } from './transitions.js';
import { propsAt, animFx, transitionFx, colorOf, cssFilter, needsPixels, postProcess, maskPath, COLOR_DEF, frameGeom, framePath, frameShadow, frameBorder } from './effects.js';

let canvas, ctx2d;
let audioCtx = null;
let monitor = null; // volume d'écoute de l'aperçu (n'affecte pas l'export)
let previewVol = 1;
let exportDest = null;
const els = new Map(); // clipId -> { el, kind, gain?, mediaId }
let raf = 0;
let playStartT = 0;
let playStartPerf = 0;
let solo = null;
let drawQueued = false;
const tickListeners = new Set();
let boxes = []; // boîtes dessinées (pour cliquer/déplacer sur l'aperçu), dans l'ordre de dessin
let exporting = false;
let desktopLut = false;
let precise = false; // export image par image : on cale chaque vidéo exactement
const monitorIOS = liveClock(livePreview, () => {
  const { x,y,width,height } = canvas.getBoundingClientRect();
  return { x,y,width,height,viewport:window.innerWidth };
});
function closeLive() {
  monitorIOS.close();
  if (hasNativeImport) document.body.classList.remove('native-monitor');
}
export const setExporting = (v, accelerateLut = false) => {
  desktopLut = v && accelerateLut;
  if (v) closeLive();
  if (v) { awaitingPreview = null; stopSequence(); clearWindows(); }
  if (!v && exporting) releaseLayers();
  exporting = v;
  // l'export lit les originaux, l'aperçu les copies de travail : on recrée les lecteurs
  for (const id of [...els.keys()]) dispose(id);
  draw();
};
export const onTick = (fn) => tickListeners.add(fn);

const ASPECTS = { '9:16': [9, 16], '16:9': [16, 9], '1:1': [1, 1], '4:5': [4, 5] };

export function canvasSize(aspect, shortSide) {
  const [w, h] = ASPECTS[aspect] || [9, 16];
  const k = shortSide / Math.min(w, h);
  // dimensions paires (obligatoire pour la plupart des encodeurs)
  return [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2];
}

export function init(c) {
  canvas = c;
  ctx2d = canvas.getContext('2d');
  setResolution(PREVIEW_SHORT);
  ensureLayer();
  if (!isIOS) return;
  let suspended = false;
  const visibility = hidden => {
    if (exporting || precise || hidden === suspended) return;
    suspended = hidden;
    if (hidden) {
      clearTimeout(idleWarmTimer);
      if (hasNativeImport) resetAll();
      else if (state.playing) pause();
      else for (const e of els.values()) {
        if (e.warming) { e.warming = null; e.el.pause(); }
      }
    } else if (!state.playing) refresh();
  };
  document.addEventListener('visibilitychange', () => visibility(document.hidden));
  // WebKit peut suspendre le JS avant de livrer visibilitychange.
  if (hasNativeImport) import('@capacitor/app').then(async ({ App }) => {
    await App.addListener('pause', () => visibility(true));
    await App.addListener('appStateChange', ({ isActive }) => {
      if (isActive && !document.hidden) visibility(false);
    });
  }).catch(err => console.warn('Cycle de vie iOS indisponible', err));
}

// ---------- aperçu direct (iPhone / iPad) ----------
// iOS ne décode de façon fiable que les vidéos réellement affichées dans la page. Recopier dans le canvas les
// images de lecteurs invisibles donnait un aperçu noir ou instable. Sur iOS, les vidéos sont donc affichées
// directement (une couche sous le canvas), placées comme dans le montage : taille, position, rotation, opacité,
// réglages de couleur. Le canvas, transparent, ne dessine plus que les textes, les images et le cadre de sélection.
// Un clip avec un effet qui exige un traitement pixel (fond vert, masque, détourage…) garde le rendu canvas,
// et l'export n'est pas concerné (rendu canvas complet).
const DIRECT = isIOS || (typeof localStorage !== 'undefined' && localStorage.getItem('ml.direct') === '1');
let videoLayer = null;
let zCounter = 0;
const PARKED = 'left:0;top:0;width:8px;height:8px;opacity:0.01;transform:none;filter:none;z-index:0;';

function ensureLayer() {
  if (!DIRECT || videoLayer || !canvas?.parentElement) return;
  videoLayer = document.createElement('div');
  videoLayer.id = 'videoLayer';
  canvas.parentElement.insertBefore(videoLayer, canvas);
  document.body.classList.add('direct-video');
  let waiting = false;
  const place = () => {
    // Aperçu en pleine animation (ouverture / fermeture d'un panneau) : sa boîte à l'écran est déformée par
    // l'animation. On prend sa place réelle dans la page (non animée), puis on affine une fois l'animation finie.
    // Mesurer la boîte animée figeait la vidéo à une mauvaise taille, décalée dans un coin.
    const anims = canvas.getAnimations?.() || [];
    if (anims.length) {
      Object.assign(videoLayer.style, { left: `${canvas.offsetLeft}px`, top: `${canvas.offsetTop}px`, width: `${canvas.offsetWidth}px`, height: `${canvas.offsetHeight}px` });
      requestDraw();
      if (!waiting) {
        waiting = true;
        Promise.allSettled(anims.map((x) => x.finished)).then(() => { waiting = false; place(); });
      }
      return;
    }
    // position exacte (au sous-pixel près) du canvas : offsetLeft/offsetWidth sont arrondis, ce qui décalait la couche
    const pr = canvas.parentElement.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
    monitorIOS.layout();
    Object.assign(videoLayer.style, { left: `${cr.left - pr.left}px`, top: `${cr.top - pr.top}px`, width: `${cr.width}px`, height: `${cr.height}px` });
    requestDraw();
  };
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(place);
    ro.observe(canvas);
    ro.observe(canvas.parentElement);
  }
  window.addEventListener('resize', place);
  place();
}

/** Ce clip vidéo peut-il être affiché directement par iOS (sans passer par le canvas) ? */
function directOK(c, e) {
  return DIRECT && !!videoLayer && !exporting && !precise && e.kind === 'video'
    && (!c.mask || c.mask === 'none') && !c.stab && !c.removeBg && !needsPixels(c)
    && (!c.blend || c.blend === 'source-over') && c.bgFill !== 'blur';
}

/** Place le lecteur vidéo d'un clip dans la couche directe, comme le canvas l'aurait dessiné. Renvoie sa boîte (px canvas). */
function placeDirect(c, e, v, f, alpha) {
  const el = e.el;
  const m = mediaOf(c);
  const w = el.videoWidth || m?.width, h = el.videoHeight || m?.height;
  if (!w || !h) return null;
  const W = canvas.width, H = canvas.height;
  if (c.frame) return placeDirectFramed(c, e, v, f, alpha, w, h);
  const fit = (c.fit === 'cover' ? Math.max(W / w, H / h) : Math.min(W / w, H / h)) * v.scale;
  let dw = w * fit, dh = h * fit;
  let cx = W / 2 + v.x * W + f.dx * W, cy = H / 2 + v.y * H + f.dy * H;
  const rot = v.rot + f.rot, sc = f.scale;
  if (!(rot % 360) && Math.abs(sc - 1) < 1e-3 && f.sx === 1 && f.sy === 1) {
    // bord à moins d'un pixel du cadre (vidéo d'un format à peine différent du projet) : on le colle au cadre,
    // sinon il reste une ligne fine de la couleur du fond
    const E = 1.5;
    let l = cx - dw / 2, rt = cx + dw / 2, t = cy - dh / 2, b = cy + dh / 2;
    if (Math.abs(l) < E) l = 0;
    if (Math.abs(rt - W) < E) rt = W;
    if (Math.abs(t) < E) t = 0;
    if (Math.abs(b - H) < E) b = H;
    dw = rt - l; dh = b - t; cx = (l + rt) / 2; cy = (t + b) / 2;
  }
  // Le fond du projet est peint par le canvas (au-dessus des vidéos) : on y « perce » la place de la vidéo.
  // Rien ne peint de fond derrière les vidéos, donc aucun liseré de fond ne peut apparaître à leurs bords.
  ctx2d.save();
  ctx2d.globalCompositeOperation = 'destination-out';
  ctx2d.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx2d.translate(cx, cy);
  ctx2d.rotate((rot * Math.PI) / 180);
  ctx2d.scale(Math.abs(sc * f.sx), Math.abs(sc * f.sy));
  ctx2d.fillRect(-dw / 2, -dh / 2, dw, dh);
  ctx2d.restore();
  const k = (parseFloat(videoLayer.style.width) || canvas.offsetWidth || W) / W; // taille non animée (pas la boîte à l'écran) // px canvas -> px écran
  const px = (n) => `${Math.round(n * k * 100) / 100}px`;
  // Animer la position sur le compositeur, sans recalculer la mise en page de la vidéo.
  const tx = f.dx * W, ty = f.dy * H;
  const shift = tx || ty ? `translate3d(${px(tx)},${px(ty)},0) ` : '';
  const css = `left:${px(cx - dw / 2 - tx)};top:${px(cy - dh / 2 - ty)};width:${px(dw)};height:${px(dh)};opacity:${alpha.toFixed(3)};`
    + `transform:${shift}rotate(${rot.toFixed(2)}deg) scale(${(sc * f.sx * (c.flip ? -1 : 1)).toFixed(4)},${(sc * f.sy).toFixed(4)});`
    + `filter:${cssFilter(colorOf(c), f.blur, Math.min(W, H) * k)};z-index:${++zCounter};`;
  if (e.css !== css) { el.style.cssText = css; e.css = css; }
  e.shown = true;
  return { x: cx - dw / 2, y: cy - dh / 2, w: dw, h: dh };
}

/**
 * Variante pour un clip de modèle (cadre) : le lecteur garde la taille de l'image recadrée, et un clip-path
 * ne laisse voir que le cadre (coins arrondis compris). Ombre et bordure sont peintes par le canvas.
 */
function placeDirectFramed(c, e, v, f, alpha, w, h) {
  const el = e.el;
  const W = canvas.width, H = canvas.height, S = Math.min(W, H);
  const g0 = frameGeom(c, frameT, W, H, v, w, h);
  const ox = f.dx * W, oy = f.dy * H;
  const g = { ...g0, fx: g0.fx + ox, fy: g0.fy + oy, x: g0.x + ox, y: g0.y + oy };
  const fcx = g.fx + g.fw / 2, fcy = g.fy + g.fh / 2;
  const rot = v.rot + f.rot, sc = f.scale;
  const around = (fn) => {
    ctx2d.save();
    ctx2d.translate(fcx, fcy);
    ctx2d.rotate((rot * Math.PI) / 180);
    ctx2d.scale(Math.abs(sc * f.sx), Math.abs(sc * f.sy));
    ctx2d.translate(-fcx, -fcy);
    fn();
    ctx2d.restore();
  };
  ctx2d.save();
  ctx2d.globalAlpha = Math.max(0, Math.min(1, alpha));
  around(() => frameShadow(ctx2d, c, g, S));
  ctx2d.globalCompositeOperation = 'destination-out';
  around(() => { framePath(ctx2d, g); ctx2d.fill(); });
  ctx2d.globalCompositeOperation = 'source-over';
  around(() => frameBorder(ctx2d, c, g, S));
  ctx2d.restore();
  const k = (parseFloat(videoLayer.style.width) || canvas.offsetWidth || W) / W; // taille non animée (pas la boîte à l'écran)
  const px = (n) => `${Math.round(n * k * 100) / 100}px`;
  const inset = `inset(${px(g.fy - g.y)} ${px(g.x + g.dw - g.fx - g.fw)} ${px(g.y + g.dh - g.fy - g.fh)} ${px(g.fx - g.x)} round ${px(g.R)})`;
  const css = `left:${px(g.x)};top:${px(g.y)};width:${px(g.dw)};height:${px(g.dh)};opacity:${alpha.toFixed(3)};`
    + `clip-path:${inset};-webkit-clip-path:${inset};transform-origin:${px(fcx - g.x)} ${px(fcy - g.y)};`
    + `transform:rotate(${rot.toFixed(2)}deg) scale(${(sc * f.sx * (c.flip ? -1 : 1)).toFixed(4)},${(sc * f.sy).toFixed(4)});`
    + `filter:${cssFilter(colorOf(c), f.blur, S * k)};z-index:${++zCounter};`;
  if (e.css !== css) { el.style.cssText = css; e.css = css; }
  e.shown = true;
  return { x: g.fx, y: g.fy, w: g.fw, h: g.fh };
}

// ---------- définition de l'aperçu ----------
// À l'arrêt : pleine définition (baseShort). En lecture sur téléphone : plus léger, et encore plus
// si l'appareil n'arrive pas à suivre (mesuré pendant la lecture). L'export n'est jamais concerné.
const PLAY_LEVELS = [1080, 900, 720, 540, 432, 360];
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const DESKTOP = !isIOS && !COARSE;
export const PREVIEW_SHORT = DESKTOP ? 1080 : 720;
let baseShort = PREVIEW_SHORT;
const PLAY_START = DESKTOP ? 1080 : 540;
let playShort = PLAY_START; // retenu pour toute la session
let frameEma = 0, lastFrame = 0, slowFrames = 0, smoothFrames = 0;

function applySize(shortSide) {
  const [w, h] = canvasSize(state.aspect, shortSide);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}
const lightPreview = () => state.playing && !exporting && !precise;

export function setResolution(shortSide) {
  if (!exporting) baseShort = shortSide;
  applySize(exporting ? shortSide : lightPreview() ? Math.min(playShort, shortSide) : shortSide);
  draw();
}
/** Définition actuelle de l'aperçu en lecture (pour l'affichage ou les tests). */
export const previewQuality = () => ({ base: baseShort, playing: playShort });

/** Mesure la fluidité ; si les images arrivent trop lentement, on descend d'un cran de définition. */
function adaptQuality(now) {
  if (!lastFrame) { lastFrame = now; return; }
  const dt = now - lastFrame;
  lastFrame = now;
  if (dt > 250) return; // onglet en arrière-plan, pas représentatif
  frameEma = frameEma ? frameEma * 0.9 + dt * 0.1 : dt;
  slowFrames = frameEma > 24 ? slowFrames + 1 : 0; // moins de ~42 images/s pendant un moment
  smoothFrames = frameEma < 18 ? smoothFrames + 1 : 0; // fluide (~55 images/s et plus)
  // un ralentissement passager ne doit pas laisser l'aperçu flou : après ~4 s fluides, on remonte d'un cran
  if (smoothFrames > 240 && playShort < PLAY_START) {
    playShort = PLAY_LEVELS[Math.max(PLAY_LEVELS.indexOf(PLAY_START), PLAY_LEVELS.indexOf(playShort) - 1)];
    applySize(Math.min(playShort, baseShort));
    smoothFrames = 0;
  }
  if (slowFrames > 45) {
    const i = PLAY_LEVELS.indexOf(playShort);
    if (i >= 0 && i < PLAY_LEVELS.length - 1) {
      playShort = PLAY_LEVELS[i + 1];
      applySize(Math.min(playShort, baseShort));
    }
    slowFrames = 0;
    frameEma = 0;
  }
}

// ---------- audio ----------
export function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new AudioContext();
    exportDest = audioCtx.createMediaStreamDestination();
    monitor = audioCtx.createGain();
    monitor.gain.value = previewVol;
    monitor.connect(audioCtx.destination);
    for (const e of els.values()) connect(e);
  }
  if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {}); // iOS : « suspended » ou « interrupted »
  return audioCtx;
}
// iPhone / iPad : brancher une vidéo sur le moteur audio de la vue web donne du silence dans l'app.
// Le son sort donc directement du lecteur. iOS ignore le volume d'une vidéo : on peut seulement la couper.
// (L'export n'est pas concerné : son mixage est calculé à part, avec les volumes et les fondus exacts.)
const DIRECT_AUDIO = isIOS;

function connect(e) {
  if (DIRECT_AUDIO || !audioCtx || e.kind === 'image' || e.gain) return;
  const snd = e.aux || e.el; // lecteur qui porte le son (le son nettoyé, s'il y en a un)
  snd.volume = 1; // le volume est géré par le nœud de gain à partir d'ici
  e.src = audioCtx.createMediaElementSource(snd);
  e.gain = audioCtx.createGain();
  e.enhanced = false;
  e.src.connect(e.gain);
  e.gain.connect(monitor);
  e.gain.connect(exportDest);
}

/** Volume d'écoute de l'aperçu, de 0 à 1,5 : agit seulement sur les haut-parleurs, jamais sur l'export. */
export function setPreviewVolume(v) {
  previewVol = Math.max(0, Math.min(1.5, v));
  monitorIOS.volume(previewVol);
  if (single) single.el.muted = previewVol < 0.02 || !single.entry.plan.request.audio.length;
  if (monitor) monitor.gain.setTargetAtTime(previewVol, audioCtx.currentTime, 0.02);
}

/** « Améliorer la voix » : coupe les basses parasites, renforce la clarté, compresse un peu. */
function setEnhance(e, on) {
  if (!e.gain || e.enhanced === on) return;
  e.src.disconnect();
  if (on) {
    if (!e.fx) {
      const hp = audioCtx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = 0.7;
      const mud = audioCtx.createBiquadFilter();
      mud.type = 'peaking'; mud.frequency.value = 300; mud.gain.value = -3; mud.Q.value = 1;
      const pres = audioCtx.createBiquadFilter();
      pres.type = 'peaking'; pres.frequency.value = 3500; pres.gain.value = 4; pres.Q.value = 0.9;
      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 12000;
      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -26; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.15; comp.knee.value = 8;
      const makeup = audioCtx.createGain();
      makeup.gain.value = 1.5;
      hp.connect(mud).connect(pres).connect(lp).connect(comp).connect(makeup).connect(e.gain);
      e.fx = hp;
    }
    e.src.connect(e.fx);
  } else {
    e.src.connect(e.gain);
  }
  e.enhanced = on;
}

/** Volume du clip à l'instant t, fondus compris. */
function clipGain(c, t) {
  let f = 1;
  if (c.fadeIn > 0) f = Math.min(f, (t - c.start) / c.fadeIn);
  if (c.fadeOut > 0) f = Math.min(f, (clipEnd(c) - t) / c.fadeOut);
  if (c.duck > 0) f = Math.max(0, Math.min(1, f)) * duckAt(c, voiceSpans(c, state.clips, mediaOf), t);
  return c.volume * Math.max(0, Math.min(1, f));
}
export const audioStream = () => (ensureAudio(), exportDest.stream);
export const canvasEl = () => canvas;

// Une seule image à la demande, y compris les vidéos normalement sous le canvas sur iOS.
let poster = false;
export function exportPoster(target) {
  poster = true;
  try {
    draw();
    target.getContext('2d').drawImage(canvas, 0, 0, target.width, target.height);
  } finally {
    poster = false;
    draw();
  }
}

// ---------- éléments média ----------
const pausedFrames = scrubQueue(nativeScrubFrame, requestDraw, entry => {
  if (state.playing || exporting || precise || els.get(entry.id) !== entry) return;
  entry.failedFile = entry.file;
  sync();
  requestDraw();
});
const nativePause = () => hasNativeImport && !state.playing && !exporting && !precise;

// La topologie ne change pas entre deux modifications du montage. Ne pas
// reparcourir toutes les pistes à chaque image pour retrouver le même voisin.
const neighbors = new Map();
let joins = modelCuts(state);
function previousAtCut(clip) {
  if (!clip.trans || clip.trans.type === 'none') return null;
  if (!neighbors.has(clip)) neighbors.set(clip, transitionSource(state.clips, clip));
  return neighbors.get(clip);
}

function getEl(clip) {
  let e = els.get(clip.id);
  const m = mediaOf(clip);
  const file = nativePause() && m.native && m.type === 'video' && !clip.audioOnly && isPreviewReady(m)
    ? (m.proxyFile || m.file) : null;
  const failedFile = e?.failedFile;
  if (file && failedFile !== file) {
    if (e?.file === file) return e;
    if (e) dispose(clip.id);
    const el = new Image();
    el.onload = requestDraw;
    if (m.thumb) el.src = m.thumb;
    e = { id: clip.id, kind: 'image', file, el, mediaId: m.id, srcUrl: file };
    els.set(clip.id, e);
    return e;
  }
  // app iOS : tant que la copie légère n'est pas prête, on montre la vignette (image fixe) au lieu de lire la 4K
  // Pendant que la copie de montage se prépare : vignette fixe + indicateur de préparation. (Lire l'original 4K
  // en même temps que sa copie se fabrique saturait l'iPhone : l'app restait figée plusieurs secondes.)
  const still = !exporting && !isPreviewReady(m) && !(clip.audioOnly && audioUrlOf(m));
  const kind = still ? 'image' : clip.audioOnly ? 'audio' : m.type;
  let src = still ? m.thumb || '' : exporting ? m.url : m.previewUrl || m.url; // copie de travail légère pour l'aperçu
  if (!exporting && clip.audioOnly && !still) src = audioUrlOf(m);
  // son nettoyé (réduction du bruit, isolation de la voix) : une fois prêt, il remplace le son d'origine
  const ce = !exporting && kind !== 'image' && (!clip.frame || clip.volume > 0) ? cleanStatus(m, clip) : null;
  const cleanUrl = ce?.state === 'ready' ? ce.url : null;
  if (kind === 'audio' && cleanUrl) src = cleanUrl;
  const separate = !precise && clip.volume > 0 && m.hasAudio !== false && previousAtCut(clip);
  const auxUrl = kind === 'video' ? cleanUrl || (separate ? src : null) : null;
  if (e && e.mediaId === clip.mediaId && e.kind === kind && e.srcUrl === src && (e.auxUrl || null) === auxUrl) return e;
  if (e) dispose(clip.id);
  let el;
  if (kind === 'image') {
    el = new Image();
    el.src = src;
    el.onload = requestDraw;
  } else {
    el = document.createElement(kind === 'video' ? 'video' : 'audio');
    el.preload = hasNativeImport && lightPreview() && clip.start - state.time > 0.85 ? 'metadata' : 'auto';
    el.src = src;
    el.playsInline = true;
    el.addEventListener('seeked', requestDraw);
    el.addEventListener('loadeddata', requestDraw);
    // copie de travail illisible (erreur de décodage) : on la fait vérifier et refaire
    if (kind === 'video' && m.native && src === m.previewUrl) el.addEventListener('error', () => { if (els.get(e.id) === e) repairProxy(m); }, { once: true });
    // défilement : la position demandée pendant une recherche en cours est appliquée dès qu'elle se termine
    el.addEventListener('seeked', () => {
      const x = els.get(e.id);
      if (!x || x.el !== el) return;
      x.seekAt = 0;
      if (x.want != null && !state.playing && !exporting) { const w = x.want; x.want = null; scrubTo(x, w); }
    });
    // « live » : la lecture a réellement démarré (sur iPhone, play() met un moment à produire des images)
    el.addEventListener('playing', () => {
      const x = els.get(e.id);
      if (!x || x.el !== el) return;
      x.live = true;
      if (x.playAskedAt) {
        const lat = (performance.now() - x.playAskedAt) / 1000;
        if (lat > 0 && lat < 2) startLatency = startLatency * 0.7 + lat * 0.3;
        x.playAskedAt = 0;
      }
    });
    for (const ev of ['pause', 'waiting', 'seeking', 'emptied']) el.addEventListener(ev, () => { e.live = false; });
    if (kind === 'video' && isIOS) el.addEventListener('loadeddata', () => {
      // Ne jamais lancer puis rembobiner un lecteur déjà visible.
      if (!exporting && els.get(e.id) === e && !e.warming && el.paused
          && !directOK(clip, e) && !state.playing) primeFrame(el, e.id);
    }, { once: true });
  }
  e = { id: clip.id, el, kind, mediaId: clip.mediaId, srcUrl: src, failedFile }; // (e.src est le nœud audio, voir connect)
  if (auxUrl) {
    const a = document.createElement('audio');
    a.src = auxUrl;
    a.preload = separate && clip.start - state.time > 2.5 ? 'metadata' : 'auto';
    e.aux = a;
    e.auxUrl = auxUrl;
    el.muted = true; // le son vient du lecteur audio
  }
  if (DIRECT && kind === 'video' && videoLayer) {
    // dans la page, pour qu'iOS décode vraiment ses images ; « garé » (quasi invisible) tant qu'il n'est pas affiché
    el.setAttribute('playsinline', '');
    el.disablePictureInPicture = true;
    el.style.cssText = PARKED;
    e.css = PARKED;
    videoLayer.appendChild(el);
  }
  els.set(clip.id, e);
  connect(e);
  return e;
}
/**
 * Défilement à l'arrêt. Redemander une position à chaque mouvement du doigt annule la recherche en cours :
 * sur iPhone l'image ne s'affichait qu'une fois le doigt arrêté. Ici une seule recherche à la fois : on la
 * laisse finir (son image s'affiche), puis on va à la dernière position demandée.
 */
function scrubTo(e, target) {
  const el = e.el;
  if (el.seeking && e.seekAt && performance.now() - e.seekAt < 1200) { e.want = target; return; }
  e.want = null;
  if (Math.abs(el.currentTime - target) <= 0.02) return;
  e.seekAt = performance.now();
  if (!e.shown) snapshot(e); // rendu canvas : dernière image gardée pendant la recherche
  el.currentTime = target;
}

/**
 * iOS ne décode aucune image d'une vidéo jamais lancée : la copier dans le canvas donne du noir.
 * On la lance une fraction de seconde en muet pour obtenir une vraie image, puis on la remet en pause.
 */
function primeFrame(el, id) {
  const wasMuted = el.muted;
  el.muted = true;
  el.play().then(() => {
    const current = els.get(id);
    if (current?.el !== el || current.warming) return;
    if (!state.playing) el.pause();
    el.muted = wasMuted;
    sync();
    requestDraw();
  }).catch(() => { el.muted = wasMuted; });
}

function dispose(id) {
  const e = els.get(id);
  if (!e) return;
  e.frames?.close();
  if (e.file) pausedFrames.remove(e);
  if (frozenPlan?.el === e.el) frozenPlan = null;
  e.warming = null;
  if (e.snap) e.snap.width = 0;
  e.src?.disconnect();
  if (e.kind !== 'image') { e.el.pause(); e.el.removeAttribute('src'); e.el.load(); e.el.remove?.(); }
  if (e.aux) { e.aux.pause(); e.aux.removeAttribute('src'); e.aux.load(); }
  if (e.gain) e.gain.disconnect();
  els.delete(id);
}

/** Met chaque média dans le bon état (lecture/pause, position) pour le temps courant. */
// Préchauffage : sur iPhone, un lecteur vidéo met plusieurs centaines de ms à démarrer. Le lecteur du clip
// suivant démarre donc, à vitesse normale et sans son, juste assez tôt pour tourner au moment du raccord.
// Ce délai de démarrage est mesuré à chaque lecture (startLatency) pour viser de plus en plus juste.
// (Changer la vitesse d'un lecteur en cours, comme avant, faisait recharger la vidéo sur iPhone : petits retours en arrière.)
let startLatency = isIOS ? 0.15 : 0.08; // secondes, moyenne glissante (lecteur déjà préchauffé)

// Préchauffage + parking : sur iPhone, un lecteur qui démarre « à froid » met plusieurs centaines de ms à
// produire sa première image, alors qu'un lecteur qu'on vient de mettre en pause repart presque aussitôt.
// On lance donc brièvement (sans son) le lecteur qui va servir, puis on le remet en pause au bon endroit :
// au moment de Lecture ou d'un raccord, il repart immédiatement. L'image affichée ne change pas.
const WARM = isIOS || (typeof localStorage !== 'undefined' && localStorage.getItem('ml.warm') === '1');
const WARM_AHEAD = 1.5; // s : préchauffage du clip suivant avant le raccord
let idleWarmTimer = 0;

function warm(e, at) {
  const el = e.el;
  if (!WARM || e.warming || exporting || precise) return;
  if (e.warmAt != null && Math.abs(e.warmAt - at) < 0.05 && performance.now() - e.warmedTime < 30000 && el.paused) return;
  // Chaque préchauffage possède son propre jeton, y compris les rappels différés.
  const token = { at };
  e.warming = token;
  el.muted = true;
  if (Math.abs(el.currentTime - at) > 0.03) el.currentTime = at;
  const done = () => {
    if (e.warming !== token) return; // la lecture a pris le relais entre-temps
    e.warming = false;
    el.pause();
    if (Math.abs(el.currentTime - at) > 0.01) el.currentTime = at; // garé pile au bon endroit
    e.warmAt = at;
    e.warmedTime = performance.now();
  };
  el.play().then(() => {
    if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(() => setTimeout(done, 40));
    else setTimeout(done, 150);
  }).catch(() => { if (e.warming === token) e.warming = null; });
  setTimeout(done, 1500); // filet de sécurité
}

/** À l'arrêt, peu après le dernier déplacement : préchauffe les médias sous la tête de lecture. */
function scheduleIdleWarm() {
  if (!WARM || isIOS || document.hidden) return;
  clearTimeout(idleWarmTimer);
  idleWarmTimer = setTimeout(() => {
    if (state.playing || exporting || document.hidden) return;
    for (const c of state.clips) {
      if (c.text != null || !isActive(c, state.time)) continue;
      const e = els.get(c.id);
      if (e && e.kind !== 'image') warm(e, mediaTimeAt(c, state.time));
    }
  }, 350);
}
const START_HOLD = 1200;  // ms : au plus, l'horloge attend qu'une vidéo qui vient de démarrer tourne vraiment

/** Le son reste sur le temps du montage, même pendant le raccord visuel. */
function followAux(e, c, t) {
  const a = e.aux, el = e.el;
  const target = c.trans ? Math.min(c.out, mediaTimeAt(c, Math.max(c.start, t))) : el.currentTime;
  if (a.preload === 'metadata' && c.start - t <= 2.5) a.preload = 'auto';
  if (a.playbackRate !== c.speed) { try { a.playbackRate = c.speed; } catch { /* vitesse refusée */ } }
  const run = !el.paused && !e.warming && state.playing && isActive(c,t);
  if (run && a.paused) { a.currentTime = target; a.play().catch(() => {}); }
  else if (!run && !a.paused) a.pause();
  if (Math.abs(a.currentTime - target) > (run ? 0.12 : 0.03)) a.currentTime = target;
}

// Même courbe que LiveMonitor. Le premier intervalle d du rush occupe
// [début - d, début + d]. Hors de cette zone, le temps source reste intact.
function introDuration(c, t) {
  const join = joins.incoming.get(c);
  if (join) return modelOverlap(c,join);
  const tr = c.trans;
  if (!tr || tr.type === 'none' || !(tr.dur > 0) || c.audioOnly || Math.abs(t - c.start) > tr.dur) return 0;
  const prev = previousAtCut(c);
  return prev ? Math.min(c.start - prev.start, tr.dur, clipLen(prev), clipLen(c)) : 0;
}

function pictureTime(c, t, d) {
  if (d && t < c.start + d) return c.in + Math.max(0, t - c.start + d) * c.speed / 2;
  return mediaTimeAt(c, Math.max(t, c.start));
}

// Deux fragments contigus d'un même fichier ont la même horloge source.
function continuousCut(left, right) {
  return left && right && left.mediaId === right.mediaId && left.track === right.track
    && !right.trans && !left.audioOnly && !right.audioOnly && left.speed === right.speed
    && Math.abs(clipEnd(left) - right.start) < 0.0001 && Math.abs(left.out - right.in) < 0.0001;
}

function sync(explicitSeek = false) {
  solo = null;
  if (single || awaitingPreview || monitorIOS.session) return;
  const t = state.time;
  // Sur une piste découpée en petits plans, réserver un seul décodeur d'avance.
  const next = new Map();
  const activeByTrack = new Map();
  const previous = new Map();
  const available = new Set();
  const reuse = DIRECT && !exporting && !precise;
  const paused = nativePause();
  for (const c of state.clips) {
    if (c.text != null) continue;
    // Aucun décodeur audio à déplacer au doigt. Au démarrage, sync cale le son.
    if (paused && (c.audioOnly || mediaOf(c)?.type === 'audio')) continue;
    // Le modèle suivant a son propre aperçu. Ne pas ouvrir en plus chacun
    // de ses rushs pendant la fin de la séquence précédente.
    if (hasNativeImport && lightPreview() && c.frame && !c.audioOnly && nextSpan?.model &&
        ahead.current && ahead.current.status !== 'indisponible' && c.start >= nextSpan.start &&
        c.start < nextSpan.end && t < nextSpan.start) continue;
    // L'export précis a déjà mixé le son. Inutile de chercher chaque image d'une piste audio.
    if (precise && (c.audioOnly || mediaOf(c)?.type === 'audio')) continue;
    if (reuse && isActive(c, t)) activeByTrack.set(c.track, c);
    if (reuse && els.has(c.id) && t >= clipEnd(c) && t - clipEnd(c) < 0.35) {
      const last = previous.get(c.track);
      if (!last || clipEnd(last) < clipEnd(c)) previous.set(c.track, c);
    }
    if ((!DIRECT && !precise) || isActive(c, t) || (exporting && !precise && c.start > t && c.start - t < 2.5)
        || (c.start > t && c.start - t <= introDuration(c, t))) {
      available.add(c.id);
    } else if (!paused && c.start > t && c.start - t < 2.5) {
      const first = next.get(c.track);
      if (!first || first.start > c.start) next.set(c.track, c);
    }
  }
  for (const c of next.values()) {
    if (!continuousCut(activeByTrack.get(c.track), c)) available.add(c.id);
  }
  for (const left of previous.values()) {
    const right = activeByTrack.get(left.track);
    if (continuousCut(left, right) && !els.has(right.id)) {
      const e = els.get(left.id);
      els.delete(left.id);
      e.id = right.id;
      els.set(right.id, e);
    } else if (!paused) available.add(left.id);
  }
  for (const id of els.keys()) if (!available.has(id)) dispose(id);

  for (const c of state.clips) {
    if (!available.has(c.id)) continue;
    const e = getEl(c);
    const d = introDuration(c, t);
    if (e.file) pausedFrames.seek(e, pictureTime(c, t, d));
    if (e.kind === 'image') continue;
    const el = e.el;
    const incoming = d > 0 && t >= c.start - d && t < c.start;
    const active = isActive(c, t) || incoming;
    if (active) e.parkedAt = null;
    if (hasNativeImport && lightPreview() && el.preload === 'metadata') {
      if (!incoming && c.start - t > 0.85) continue;
      el.preload = 'auto';
    }
    const preroll = !incoming && state.playing && !precise && !exporting && !active && t < c.start && c.start - t < Math.min(0.12, startLatency);
    // pendant la lecture, un préchauffage en cours est rattrapé par la vraie lecture
    if (e.warming && (document.hidden || (state.playing
      ? active || incoming || preroll || t >= c.start || c.start - t >= WARM_AHEAD
      : !active || Math.abs(e.warming.at - mediaTimeAt(c, t)) > 0.001))) {
      e.warming = null;
    }
    const vol = active && !incoming && !e.warming ? clipGain(c, t) : 0;
    if (e.gain) {
      setEnhance(e, !!c.enhance);
      e.gain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.015);
    } else {
      const snd = e.aux || el;
      if (!DIRECT_AUDIO) snd.volume = Math.min(1, vol * previewVol);
      // son direct : couper les clips muets, ceux qui ne jouent pas encore (préchauffage) et l'écoute à 0
      const mute = vol < 0.02 || previewVol < 0.02;
      if (snd.muted !== mute) snd.muted = mute;
      if (e.aux && !el.muted) el.muted = true;
    }
    if (active && e.prerolling) e.prerolling = false; // raccord : le lecteur tourne déjà
    const rate = active && d && t < c.start + d ? c.speed / 2 : c.speed;
    if (el.playbackRate !== rate) { try { el.playbackRate = rate; } catch { /* vitesse refusée : tant pis */ } }
    if (!(active && state.playing) || explicitSeek) {
      e.activeSince = null;
      e.clockStarted = false;
    }
    const pendingSeek = e.want != null;
    if (state.playing || !active) e.want = null;

    if (active) {
      if (state.playing && e.activeSince == null) {
        e.activeSince = performance.now();
        e.startPosition = el.currentTime;
      }
      // à l'export, on vise un poil après le début de l'image pour éviter les arrondis à la frontière de deux images
      const target = pictureTime(c, t, d) + (precise ? 0.0008 : 0);
      if (state.playing) {
        const now = performance.now();
        const drift = (target - el.currentTime) / c.speed;
        if (explicitSeek || pendingSeek || (el.paused && !el.seeking && Math.abs(drift) > 0.04)) {
          el.currentTime = target;
          e.lastCorrection = now;
        }
        if (el.paused && !e.playPending && !el.error && !el.ended) {
          e.playAskedAt = performance.now();
          const attempt = el.play();
          e.playPending = attempt;
          attempt.catch(() => {}).finally(() => {
            if (e.playPending === attempt) e.playPending = null;
          });
        } else if (!el.paused && !el.seeking && drift > 0.3 && now - e.activeSince > 350
                   && now - (e.lastCorrection ?? -Infinity) > 500) {
          // Une correction automatique peut rattraper un retard, jamais rembobiner un plan.
          e.lastCorrection = now;
          el.currentTime = target;
        }
      } else if (!e.warming) {
        e.playPending = null;
        if (!el.paused) el.pause();
        if (precise && exporting && DESKTOP && !c.removeBg && !e.useElement && e.kind==='video' &&
            e.srcUrl.startsWith('blob:') && typeof VideoDecoder!=='undefined') {
          e.decodeAt=pictureTime(c,t,d);
          e.smooth=d>0&&t<c.start+d;
        } else if (precise || exporting) { if (Math.abs(el.currentTime - target) > 0.002) el.currentTime = target; }
        else scrubTo(e, target);
      }
    } else if (preroll) {
      if (!e.prerolling) {
        e.prerolling = true;
        if (el.paused) {
          if (Math.abs(el.currentTime - c.in) > 0.05) el.currentTime = c.in;
          e.playAskedAt = performance.now();
          el.play().catch(() => {});
        }
      }
    } else if (!e.warming) {
      e.prerolling = false;
      if (!el.paused) el.pause();
      if (!hasNativeImport && !incoming && state.playing && t < c.start && c.start - t < WARM_AHEAD
          && (!isIOS || !c.trans || c.trans.type === 'none')) {
        warm(e, c.in); // préchauffé puis garé sur sa première image : il repartira aussitôt au raccord
      } else if (t < c.start && (incoming || c.start - t < 2.5) && !el.seeking &&
          (!isIOS || exporting || precise || e.parkedAt !== c.in) && Math.abs(el.currentTime - c.in) > 0.01) {
        el.currentTime = c.in; // pré-chargement (et première image pour les transitions)
        e.parkedAt = c.in;
      }
    }
    if (e.aux) followAux(e, c, t);
  }
}

// ---------- rendu ----------
let off = null, offCtx = null; // canvas de travail pour les traitements pixel (fond vert, température, vignette)

// Pendant une recherche (défilement), le navigateur n'a plus d'image à fournir (readyState < 2) : sans précaution,
// le clip disparaît une fraction de seconde (flash noir). On garde donc une copie de la dernière image affichée.
function snapshot(e) {
  const el = e.el;
  if (e.kind !== 'video' || el.readyState < 2 || !el.videoWidth) return;
  const k = Math.min(1, 1280 / Math.max(el.videoWidth, el.videoHeight));
  const w = Math.round(el.videoWidth * k), h = Math.round(el.videoHeight * k);
  if (!e.snap) e.snap = document.createElement('canvas');
  if (e.snap.width !== w || e.snap.height !== h) { e.snap.width = w; e.snap.height = h; }
  try { e.snap.getContext('2d').drawImage(el, 0, 0, w, h); e.snapOk = true; } catch { e.snapOk = false; }
}
/** Source à dessiner : la vidéo, ou sa dernière image connue pendant une recherche. */
export function clipFrame(c) {
  const entry=els.get(c.id);
  if(!entry || !isActive(c,state.time))return null;
  const frame=frameSrc(entry);
  return frame?.videoWidth || frame?.naturalWidth || frame?.getContext ? frame : null;
}
const frameSrc = (e) => e.decoded || (e.kind === 'video' && e.el.readyState < 2 && e.snapOk ? e.snap : e.el);

function mediaSize(e) {
  if(e.decoded)return [e.decoded.displayWidth,e.decoded.displayHeight];
  if (e.tile) return [e.tile.width, e.tile.height];
  const el = e.el;
  if (e.kind === 'video') return el.readyState >= 2 ? [el.videoWidth, el.videoHeight] : e.snapOk ? [el.videoWidth || e.snap.width, el.videoHeight || e.snap.height] : null;
  if (e.kind === 'image') return el.complete && el.naturalWidth ? [el.naturalWidth, el.naturalHeight] : null;
  return null;
}

function paintSource(ctx, e, x, y, w, h) {
  if(e.decoded){ctx.drawImage(e.decoded,x,y,w,h);return;}
  const tile = e.tile;
  if (tile) ctx.drawImage(e.el, tile.x, tile.y, tile.side, tile.side, x, y, w, h);
  else if (exporting && precise && !isIOS && e.kind === 'video' && typeof VideoFrame !== 'undefined') {
    // Figer l’image décodée avant le prochain seek, même avec un décodeur matériel.
    let frame;
    try {
      frame = new VideoFrame(e.el);
      ctx.drawImage(frame, x, y, w, h);
    } catch { ctx.drawImage(frameSrc(e), x, y, w, h); }
    finally { frame?.close(); }
  }
  else ctx.drawImage(frameSrc(e), x, y, w, h);
}

/** Dessine l'image d'un média (sans transformation d'animation : elle est déjà appliquée au contexte). */
export function effectScale(dw, dh, w, h, W, H, playback) {
  // Seule la lecture interactive utilise le budget réduit. Pour les gros zooms,
  // ne pas calculer davantage de pixels que la source ou une image UHD.
  return playback ? Math.min(1, 960 / Math.max(dw, dh))
    : Math.min(1, w / dw, h / dh, 8192 / Math.max(dw,dh),
        Math.sqrt(Math.max(W*H, 3840*2160) / (dw*dh)));
}

function drawMediaFx(c, e, v, blurExtra) {
  const size = mediaSize(e);
  if (!size) return null;
  const [w, h] = size;
  const W = canvas.width, H = canvas.height, S = Math.min(W, H);
  let dw, dh, x, y, fg = null;
  if (c.frame) {
    // cadre de modèle : la vidéo remplit la zone (recadrée), coins arrondis, ombre et bordure
    fg = frameGeom(c, frameT, W, H, v, w, h);
    ({ dw, dh, x, y } = fg);
    frameShadow(ctx2d, c, fg, S);
    ctx2d.save();
    framePath(ctx2d, fg);
    ctx2d.clip();
  } else {
    const fit = (c.fit === 'cover' ? Math.max(W / w, H / h) : Math.min(W / w, H / h)) * v.scale;
    dw = w * fit; dh = h * fit;
    x = W / 2 + v.x * W - dw / 2;
    y = H / 2 + v.y * H - dh / 2;
  }
  const col = colorOf(c);
  if (c.mask && c.mask !== 'none') { maskPath(ctx2d, c.mask, x, y, dw, dh); ctx2d.clip(); }
  if (c.stab && (e.kind === 'video' || e.file)) {
    // stabilisation : on compense le tremblement et on agrandit un peu pour cacher les bords
    const s = stabAt(c.stab, e.frameTime ?? e.el.currentTime ?? c.in);
    const z = c.stab.zoom || 1.08;
    ctx2d.beginPath();
    ctx2d.rect(x, y, dw, dh);
    ctx2d.clip();
    ctx2d.translate(x + dw / 2 + s.dx * dw * z, y + dh / 2 + s.dy * dh * z);
    ctx2d.rotate(s.da);
    ctx2d.scale(z, z);
    ctx2d.translate(-(x + dw / 2), -(y + dh / 2));
  }
  const gpuLut = (lightPreview() || (desktopLut && precise)) && DESKTOP && col.lut && !e.tile && !c.removeBg &&
    cssFilter(col,0,S)==='none' && !needsPixels({...c,lut:null});
  const gpuDetail = !e.tile && !c.removeBg && !c.chroma?.on && !col.hue && !col.sepia &&
    (col.denoise || col.sharpen || col.clarity || col.wb) &&
    !(col.temperature || col.tint || col.fade || col.vignette || col.grain || col.bloom ||
      col.scanlines || col.rgbShift || col.shadowAmt || col.highlightAmt || col.duoAmt || col.leak || col.posterize);
  const gpuScale = (gpuLut || gpuDetail) && effectScale(dw,dh,w,h,W,H,false);
  const graded = (gpuLut || gpuDetail) && lutPreview(frameSrc(e),col.lut,
    Math.max(1,Math.round(dw*gpuScale)), Math.max(1,Math.round(dh*gpuScale)),gpuDetail?col:null,
    gpuDetail&&col.denoise ? [c.id,c.mediaId,exporting,col.denoise,col.sharpen,col.clarity,col.brightness,col.contrast,col.saturation].join('/') : null,
    e.frameTime??e.el.currentTime);
  if (graded) {
    ctx2d.filter = cssFilter(gpuDetail?{blur:col.blur}:col,blurExtra,S);
    ctx2d.drawImage(graded,x,y,dw,dh);
  } else if (needsPixels(c) || c.removeBg) {
    const k = effectScale(dw, dh, w, h, W, H, lightPreview() && (playShort<=540 || col.denoise || col.clarity));
    const ow = Math.max(1, Math.round(dw * k)), oh = Math.max(1, Math.round(dh * k));
    if (!off) { off = document.createElement('canvas'); offCtx = off.getContext('2d', { willReadFrequently: true }); }
    if (off.width !== ow || off.height !== oh) { off.width = ow; off.height = oh; }
    offCtx.clearRect(0, 0, ow, oh);
    offCtx.filter = cssFilter({ ...col, blur: 0 }, 0, S);
    paintSource(offCtx, e, 0, 0, ow, oh);
    offCtx.filter = 'none';
    if (needsPixels(c)) postProcess(offCtx, ow, oh, c, state.time);
    if (c.removeBg) {
      const key = `${c.id}:${e.file ? e.frameTime : e.kind === 'video' ? e.el.currentTime.toFixed(3) : 'img'}`;
      const mask = personMask(e.el, w, h, key);
      if (mask) {
        offCtx.globalCompositeOperation = 'destination-in';
        offCtx.drawImage(mask, 0, 0, ow, oh);
        offCtx.globalCompositeOperation = 'source-over';
      } else {
        loadSegmenter(requestDraw).catch(() => {});
      }
    }
    ctx2d.filter = cssFilter({ ...COLOR_DEF, blur: col.blur }, blurExtra, S);
    ctx2d.drawImage(off, x, y, dw, dh);
  } else {
    ctx2d.filter = cssFilter(col, blurExtra, S);
    paintSource(ctx2d, e, x, y, dw, dh);
  }
  ctx2d.filter = 'none';
  if (fg) {
    ctx2d.restore();
    frameBorder(ctx2d, c, fg, S);
    return { x: fg.fx, y: fg.fy, w: fg.fw, h: fg.fh };
  }
  return { x, y, w: dw, h: dh };
}
let frameT = 0; // instant du clip en cours de dessin (zoom intérieur des cadres)

/** Arrière-plan flou : le même média agrandi et flouté derrière (utile pour une vidéo 16:9 en 9:16). */
function drawBlurFill(c, e, alpha) {
  const size = mediaSize(e);
  if (!size) return;
  const W = canvas.width, H = canvas.height;
  const k = Math.max(W / size[0], H / size[1]) * 1.15;
  const dw = size[0] * k, dh = size[1] * k;
  ctx2d.save();
  ctx2d.globalAlpha = alpha;
  ctx2d.filter = `blur(${Math.round(Math.min(W, H) * 0.035)}px) brightness(0.75)`;
  paintSource(ctx2d, e, (W - dw) / 2, (H - dh) / 2, dw, dh);
  ctx2d.restore();
}

/**
 * Dessine un clip visuel à l'instant t avec ses images clés, animations et un effet de transition `extra`.
 */
// Pendant la lecture, l'horloge du montage peut précéder ou suivre la
// dernière image décodée. Échantillonner le suivi sur l'image réellement peinte.
function anchorTime(c,t){
  const e=els.get(c.sceneSource);
  if(!e||single||e.kind!=='video'||e.el.seeking)return t;
  const source=state.clips.find(a=>a.id===c.sceneSource);
  if(!source||!isActive(source,t))return t;
  const stamp=e.sceneStamp;
  if(!Number.isFinite(stamp))return t;
  const pos=(stamp-source.in)/source.speed,d=introDuration(source,t);
  const at=source.start+(pos<d?2*pos-d:pos);
  return Math.abs(at-t)<.15?Math.max(c.start,at):t;
}
function drawClip(c, t, extra = null, clipIn = null) {
  const W = canvas.width, H = canvas.height;
  const v = propsAt(c, c.sceneSource?anchorTime(c,t):t);
  let f = animFx(c, t);
  // Garder les photos visibles à l’arrêt au début d’une entrée animée.
  if(c.motion && !state.playing && !exporting && !precise && t===c.start && f.alpha<1)
    f=animFx({...c,motion:null},t);
  if (extra) f = { alpha: f.alpha * extra.alpha, dx: f.dx + extra.dx, dy: f.dy + extra.dy, scale: f.scale * extra.scale, rot: f.rot + extra.rot, blur: f.blur + extra.blur, sx: f.sx * (extra.sx ?? 1), sy: f.sy * (extra.sy ?? 1) };
  const alpha = Math.max(0, Math.min(1, v.opacity * f.alpha));
  if (alpha <= 0.001) return null;
  const isText = c.text != null;
  const tile = single?.entry.plan.tiles?.get(c.id);
  const e = isText ? null : tile ? { kind: 'tile', tile, el: single.el } : getEl(c);
  frameT = t;
  if (e && !poster && !clipIn && !compositeAbove && directOK(c, e)) return placeDirect(c, e, v, f, alpha);
  compositeAbove = true;
  ctx2d.save();
  if (clipIn) {
    ctx2d.beginPath();
    if (clipIn.kind === 'rect') ctx2d.rect(0, 0, W * clipIn.p, H);
    else ctx2d.arc(W / 2, H / 2, Math.hypot(W, H) / 2 * clipIn.p, 0, Math.PI * 2);
    ctx2d.clip();
  }
  if (!isText && c.bgFill === 'blur') drawBlurFill(c, e, alpha);
  ctx2d.globalCompositeOperation = c.blend || 'source-over';
  ctx2d.globalAlpha = alpha;
  const cx = W / 2 + v.x * W, cy = H / 2 + v.y * H;
  ctx2d.translate(f.dx * W, f.dy * H);
  ctx2d.translate(cx, cy);
  ctx2d.rotate(((v.rot + f.rot) * Math.PI) / 180);
  ctx2d.scale(f.scale * f.sx * (!isText && c.flip ? -1 : 1), f.scale * f.sy);
  ctx2d.translate(-cx, -cy);
  let box;
  if (isText) {
    if (f.blur > 0) ctx2d.filter = `blur(${(f.blur * Math.min(W, H)) / 1000}px)`;
    // Au point d'insertion montrer le texte sélectionné, même si sa première image est vide.
    const editing = !state.playing && !exporting && !precise && t === c.start &&
      (c.style?.element || (c.id === state.selectedId && c.style?.textAnim?.startsWith('motion-')));
    const local = editing ? c.in + (widgetOf(c) ? widgetIntro : editorialOf(c) ? editorialIntro : c.style.element ? .52 : 1.4) / (c.style.animSpeed || 1) : mediaTimeAt(c,t);
    box = drawText(ctx2d, { ...c, x: v.x, y: v.y, scale: v.scale, opacity: 1 }, local, W, H);
  } else {
    // Une seule référence à la trame. Le décodeur peut déjà proposer
    // l'image suivante entre le dessin de la vidéo et celui du titre.
    let frame;
    if(e.kind==='video'&&!single&&state.clips.some(a=>a.sceneSource===c.id&&isActive(a,t))){
      if(!e.decoded&&e.el.readyState>=2&&typeof VideoFrame!=='undefined'){
        try{frame=new VideoFrame(e.el);}catch{/* lecture HTML classique */}
      }
      e.sceneStamp=(frame||e.decoded)?.timestamp/1e6;
    }
    try{
      box=drawMediaFx(c,frame?{...e,decoded:frame,frameTime:e.sceneStamp}:e,v,f.blur);
    }finally{frame?.close();}
  }
  ctx2d.restore();
  if (box) box = { ...box, x: box.x + f.dx * W, y: box.y + f.dy * H };
  return box;
}

const clipLen = (c) => (c.out - c.in) / c.speed;
// calques des transitions
const layers = [];
let frozenPlan = null;
let releaseTimer = 0, lastMix = 0;
function releaseWhenIdle() {
  releaseTimer = 0;
  if (exporting || precise) return;
  const remaining = 1500 - (performance.now() - lastMix);
  if (remaining > 0) releaseTimer = setTimeout(releaseWhenIdle, remaining);
  else releaseLayers();
}
function releaseLayers() {
  clearTimeout(releaseTimer);
  releaseTimer = 0;
  frozenPlan = null;
  for (const cv of layers) cv.width = cv.height = 0;
  layers.length = 0;
  releaseTransitionBuffers();
}
function layer(i, W, H) {
  let c = layers[i];
  if (!c) { c = document.createElement('canvas'); c.ctx = c.getContext('2d'); layers[i] = c; }
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  c.ctx.clearRect(0, 0, W, H);
  return c;
}
/** Dessine dans un calque au lieu du canvas principal. */
function onLayer(cv, fn) {
  const prev = ctx2d, main = canvas;
  canvas = cv;
  ctx2d = cv.ctx;
  try { return fn(); } finally { ctx2d = prev; canvas = main; }
}

const directTransitions = new Set(['fade', 'black', 'white', 'slideLeft', 'slideRight', 'slideUp', 'slideDown']);
function canMixDirect(c, n, type) {
  if (compositeAbove || !directTransitions.has(type)) return false;
  const a = els.get(c.id), b = els.get(n.id);
  if (!a || !b || !directOK(c, a) || !directOK(n, b)) return false;
  for (const clip of [c, n]) {
    if (clip.frame || clip.motion || clip.animLoop || clip.animIn || clip.animOut || clip.keys?.length ||
        clip.opacity !== 1 || clip.rot || clip.x || clip.y || clip.scale !== 1) return false;
  }
  // Un plan recadré ne doit pas déborder dans l'autre moitié d'une poussée.
  if (type.startsWith('slide')) return c.fit !== 'cover' && n.fit !== 'cover';
  if (type !== 'fade' || c.fit === 'cover') return true;
  // Le fondu direct est exact si l'image entrante est couverte par le plan sortant.
  const ratio = a.el.videoWidth / a.el.videoHeight;
  return Math.abs(ratio - canvas.width / canvas.height) < 0.001 ||
    (n.fit !== 'cover' && Math.abs(ratio - b.el.videoWidth / b.el.videoHeight) < 0.001);
}

function drawTransition(c, t, { n, p, d }, direct, W, H) {
  const type = n.trans.type;
  const incoming = Math.max(n.start, incomingTime(t, n.start, d));
  const outgoing = incomingTime(t, c.start, introDuration(c, t));
  if (direct && canMixDirect(c, n, type)) {
    const { out, inn, overlay } = transitionFx(type, p);
    const box = drawClip(c, outgoing, out);
    drawClip(n, incoming, inn);
    if (overlay) {
      ctx2d.save();
      ctx2d.globalAlpha = overlay.alpha;
      ctx2d.fillStyle = overlay.color;
      ctx2d.fillRect(0, 0, W, H);
      ctx2d.restore();
      compositeAbove = true;
    }
    return box;
  }
  compositeAbove = true;
  // Seul le calcul de l'effet est allégé. Les textes au-dessus, la pause et l'export
  // restent à leur définition normale.
  const light = isIOS && lightPreview() && !poster;
  if (isIOS && !exporting && !precise) {
    lastMix = performance.now();
    if (!releaseTimer) releaseTimer = setTimeout(releaseWhenIdle, 1500);
  }
  const k = light ? Math.min(1, 360 / Math.min(W, H)) : 1;
  const w = Math.round(W * k), h = Math.round(H * k);
  const A = layer(0, w, h);
  const box = onLayer(A, () => drawClip(c, outgoing));
  const e = els.get(n.id);
  const animated = n.motion || n.frame || n.keys?.length ||
    [n.animIn, n.animOut, n.animLoop].some(a => a && a.type !== 'none');
  const cacheable = light && !animated && e && !n.removeBg && !needsPixels(n) &&
    (e.kind === 'image' ? e.el.naturalWidth > 0 : e.el.readyState >= 2 && !e.el.seeking && e.el.paused);
  let B = layers[1];
  if (!cacheable || !B || frozenPlan?.clip !== n || frozenPlan.el !== e.el ||
      frozenPlan.time !== e.el.currentTime || B.width !== w || B.height !== h) {
    B = layer(1, w, h);
    onLayer(B, () => drawClip(n, incoming));
    frozenPlan = cacheable ? { clip: n, el: e.el, time: e.el.currentTime } : null;
  }
  ctx2d.save();
  ctx2d.scale(W / w, H / h);
  renderTransition(type, ctx2d, A, B, p, w, h, t);
  ctx2d.restore();
  if (!box || k === 1) return box;
  return { ...box, x: box.x / k, y: box.y / k, w: box.w / k, h: box.h / k };
}

/** Clip entrant avec transition qui commence pendant que `c` est à l'écran. */
function incomingFor(c, trackClips, t) {
  const end = clipEnd(c);
  for (const n of trackClips) {
    if (n.linkId || c.linkId || n === c || !n.trans || n.trans.type === 'none' || Math.abs(n.start - end) > 0.05) continue;
    const d = Math.min(n.start - c.start, n.trans.dur, clipLen(c), clipLen(n));
    if (t >= n.start - d && t < n.start) return { n, d, p: (t - (n.start - d)) / d };
  }
  return null;
}

async function prepareModel(request, signal, plan) {
  try {
    const scene = await modelScene(plan, signal);
    signal.throwIfAborted();
    if (scene) {
      const file = await makeSequence({ ...request, background: plan.background, scene }, signal);
      return { ...file, composed: true };
    }
  } catch (error) {
    signal.throwIfAborted();
    console.warn('Préparation du modèle avec calques séparés', error);
  }
  return makeSequence(request, signal);
}
let lead = 4;
async function buildWindow(request, signal, plan) {
  const began = performance.now();
  const file = await (plan.tiles ? prepareModel : makeSequence)(request, signal, plan);
  if (!signal.aborted) {
    const seconds = (performance.now() - began) / 1000;
    lead = Math.min(7, Math.max(2, lead * 0.6 + (seconds * 1.5 + 1) * 0.4));
  }
  return file;
}
const makeCache = () => sequenceCache(buildWindow, () => showPrep(state.time), 180,
  () => !state.playing && !document.hidden);
let cache = makeCache(), ahead = makeCache();
let windows = [], activeSpan, nextSpan, idleSeek, standby;
let awaitingPreview = null;
function releaseStandby() {
  if (!standby) return;
  const { el } = standby;
  standby.cancel?.();
  standby = null;
  el.pause();
  el.removeAttribute('src');
  el.load();
  el.remove();
}
function clearWindows() {
  clearTimeout(idleSeek);
  releaseStandby();
  windows = [];
  activeSpan = nextSpan = null;
  cache.clear();
  ahead.clear();
}
function preloadNext(t) {
  const entry = ahead.current;
  if (!nextSpan || !entry?.file || !videoLayer || !state.playing || document.hidden) return;
  const remaining = entry.plan.start - t;
  const model = !!entry.plan.tiles;
  if (remaining > (model ? 3 : 2) || remaining <= 0) return;
  if (!standby) {
    const el = document.createElement('video');
    el.playsInline = true;
    el.disablePictureInPicture = true;
    el.muted = true;
    el.preload = model ? 'auto' : 'metadata';
    el.style.cssText = PARKED;
    el.src = entry.file.url;
    videoLayer.appendChild(el);
    standby = { entry, el };
  }
  if (model && !standby.cancel && remaining > 0.35 && remaining <= 1.8) {
    standby.cancel = primeModel(standby.el);
  }
  if (remaining <= 0.85 && standby.el.preload !== 'auto') standby.el.preload = 'auto';
}
// WebKit peut différer le décodage malgré preload=auto. Arrêter le préroll
// dès que la première image est disponible et neutraliser tout rappel tardif.
export function primeModel(el) {
  let live = true;
  el.muted = true;
  const cancel = () => {
    live = false;
    clearTimeout(timer);
    el.removeEventListener('playing', ready);
  };
  const ready = () => {
    if (!live) return;
    cancel();
    el.pause();
    if (el.currentTime > 1 / 30 && !el.seeking) el.currentTime = 0;
  };
  const timer = setTimeout(ready, 450);
  el.addEventListener('playing', ready, { once: true });
  el.play().then(ready, cancel);
  return cancel;
}
function entryAt(t) {
  const entry = cache.current;
  if (entry && t >= entry.plan.start && t < entry.plan.end) return entry;
}
let single = null;

function stopSequence(handoff = false) {
  if (!single) return;
  const { el } = single;
  single = null;
  el.pause();
  el.remove();
  const unload = () => {
    el.removeAttribute('src');
    el.load();
  };
  if (handoff) setTimeout(unload, 160);
  else { unload(); releaseLayers(); }
  playStartT = state.time;
  playStartPerf = performance.now();
}

function moveWindow(rebuild = false) {
  const [current, upcoming] = nearby(windows, state.time, Math.max(lead, 8));
  // Les cadres animés coûtent plus cher à préparer qu'une coupe franche.
  const next = upcoming && (upcoming.model || upcoming.start - state.time <= lead) ? upcoming : null;
  if (rebuild || current !== activeSpan || next !== nextSpan) {
    const size = canvasSize(state.aspect, 360);
    const planFor = span => {
      if (span && joins.cuts.some(j => span.end > j.at - j.d && span.start < j.at + j.d)) return null;
      const plan = span && windowPlan(state, span, ...size);
      // Le fichier de secours à coupes franches ne contient qu'une photo du
      // deuxième plan. Pour un effet non pris en charge en natif, lire les deux.
      return plan?.videos?.some(c => transitionSource(state.clips, c)) ? null : plan;
    };
    const plan = !rebuild && current === activeSpan ? cache.current?.plan :
      !rebuild && current && current === nextSpan ? ahead.current?.plan : planFor(current);
    const following = next && (next === nextSpan && !rebuild ? ahead.current?.plan : planFor(next));
    if (single && single.entry.key !== plan?.key) stopSequence();
    if ((plan && ahead.current?.key === plan.key) ||
        (!following && cache.current?.file && cache.current.key !== plan?.key)) {
      [cache, ahead] = [ahead, cache];
    }
    if (standby && standby.entry.key !== following?.key && standby.entry.key !== plan?.key) releaseStandby();
    cache.update(plan);
    // Sans voisin à préparer, garder le dernier fichier prêt, jamais son décodeur.
    if (next || !ahead.current?.file) ahead.update(following);
    activeSpan = current;
    nextSpan = next;
  }
  if (nextSpan && state.playing && !document.hidden && !awaitingPreview && ahead.current &&
      !ahead.current.started && cache.current?.status !== 'préparation') ahead.current.start();
  preloadNext(state.time);
  return entryAt(state.time);
}

// Les copies 16:9 ont déjà 960 px sur le grand côté. Conserver leurs détails
// en lecture native sans alourdir les copies ni le lecteur web de secours.
export const liveSize = aspect => canvasSize(aspect, 540);

function prepareSequence(forceWeb = false) {
  joins = modelCuts(state);
  if (!hasNativeImport || exporting || precise) return;
  clearTimeout(idleSeek);
  if (!forceWeb) {
    closeLive();
    const plan = livePlan(state, ...liveSize(state.aspect));
    if (plan) {
      stopSequence();
      clearWindows();
      awaitingPreview = null;
      if (state.playing) {
        solo = null;
        boxes = [];
        for (const id of [...els.keys()]) dispose(id);
        monitorIOS.open(plan, state.time, previewVol);
      }
      return;
    }
  }
  windows = previewWindows(state);
  return moveWindow(true);
}

function fallback(run) {
  if (single !== run) return;
  stopSequence();
  run.entry.file.release();
  run.entry.file = null;
  run.entry.status = 'indisponible';
  sync(true);
  draw();
}

function startSequence(entry) {
  if (!entry?.file || !videoLayer || state.time >= entry.plan.end) return;
  const reuse = standby?.entry === entry && !standby.el.error;
  const el = reuse ? standby.el : document.createElement('video');
  if (reuse) { standby.cancel?.(); standby = null; }
  else if (standby?.entry === entry) releaseStandby();
  el.playsInline = true;
  el.disablePictureInPicture = true;
  el.muted = previewVol < 0.02 || !entry.plan.request.audio.length;
  el.style.cssText = 'inset:0;width:100%;height:100%';
  // Masquer la grille brute jusqu'à ce que le canvas recouvre le lecteur.
  if (entry.plan.tiles && !entry.file.composed) el.style.opacity = '0.01';
  const offset = entry.plan.start || 0;
  const run = single = { el, entry, offset, movingAt: performance.now(), frame: -1 };
  el.onerror = () => fallback(run);
  if (!reuse) {
    el.src = entry.file.url;
    videoLayer.appendChild(el);
  }
  for (const id of [...els.keys()]) dispose(id);
  boxes = [];
  if (entry.plan.tiles && !entry.file.composed) {
    for (const c of entry.plan.visual) if (c.text == null && !entry.plan.tiles.has(c.id)) getEl(c);
  }
  if (state.time - offset > 0.001) {
    el.currentTime = state.time - offset;
    // Certaines versions de WebKit ignorent la position avant les métadonnées.
    el.onloadedmetadata = () => {
      if (single === run && Math.abs(el.currentTime + offset - state.time) > 0.1) el.currentTime = state.time - offset;
    };
  }
  el.play().catch(() => fallback(run));
}

function drawSequence(run, W, H) {
  const { el, entry } = run;
  if (el.readyState < 2 || el.seeking) return;
  const t = state.time, frame = Math.floor((t - run.offset) * entry.plan.request.fps);
  if (frame === run.frame && !poster && run.width === W && run.height === H) return;
  if (entry.plan.tiles) {
    if (entry.file.composed) {
      const titles = entry.plan.visual.filter(c => c.text != null && isActive(c, t));
      if (run.dirty !== false || titles.length || poster) ctx2d.clearRect(0, 0, W, H);
      if (poster) ctx2d.drawImage(el, 0, 0, W, H);
      for (const c of titles) drawClip(c, t);
      run.dirty = !!titles.length || poster;
      run.width = W;
      run.height = H;
      run.frame = poster ? -1 : frame;
      return;
    }
    ctx2d.fillStyle = state.background;
    ctx2d.fillRect(0, 0, W, H);
    if (el.style.opacity) el.style.opacity = '';
    run.width = W;
    run.height = H;
    run.frame = poster ? -1 : frame;
    for (const c of entry.plan.visual) if (isActive(c, t)) drawClip(c, t);
    return;
  }
  const { videos, titles } = entry.plan;
  const i = videos.findIndex(c => c.start > t);
  const inc = i > 0 && incomingFor(videos[i - 1], [videos[i]], t);
  const visible = titles.filter(c => isActive(c, t));
  // Hors effet, la vidéo est affichée directement par le système.
  if (run.dirty !== false || inc || visible.length || poster) {
    ctx2d.clearRect(0, 0, W, H);
    el.style.transform = '';
  }
  run.dirty = !!inc || !!visible.length || poster;
  run.frame = poster ? -1 : frame;
  run.width = W;
  run.height = H;
  if (poster && !inc) ctx2d.drawImage(el, 0, 0, W, H);
  if (inc) {
    const type = inc.n.trans.type, image = entry.file.images[i - 1];
    ctx2d.save();
    if (!poster && directTransitions.has(type)) {
      const { out, inn, overlay } = transitionFx(type, inc.p);
      if (out.dx || out.dy) el.style.transform = 'translate3d(' + out.dx * 100 + '%,' + out.dy * 100 + '%,0)';
      ctx2d.globalAlpha = inn.alpha;
      ctx2d.drawImage(image, inn.dx * W, inn.dy * H, W, H);
      if (overlay) {
        ctx2d.globalAlpha = overlay.alpha;
        ctx2d.fillStyle = overlay.color;
        ctx2d.fillRect(0, 0, W, H);
      }
    } else {
      ctx2d.fillStyle = state.background;
      ctx2d.fillRect(0, 0, W, H);
      renderTransition(type, ctx2d, el, image, inc.p, W, H, t);
    }
    ctx2d.restore();
  }
  for (const c of visible) drawClip(c, t);
}

// Indicateur « Préparation de la vidéo… » sur l'aperçu, tant que la copie de montage du clip affiché se prépare.
let prepEl = null, prepText = '';
function showPrep(t) {
  if (exporting || !canvas?.parentElement) return;
  let m = null;
  for (const c of state.clips) {
    if (c.text != null || c.audioOnly || !isActive(c, t)) continue;
    const x = mediaOf(c);
    if (x && x.native && x.type === 'video' && (x.proxyState === 'making' || x.proxyState === 'checking')) { m = x; break; }
  }
  const text = monitorIOS.session?.note && !monitorIOS.session.ready ? 'Préparation de la lecture…' :
    m ? `Préparation de la vidéo pour le montage${m.proxyPct > 0 ? ` · ${m.proxyPct} %` : '…'}` :
    awaitingPreview ? (awaitingPreview.entry.plan.tiles ? 'Préparation du modèle avant lecture…' : 'Préparation de la lecture…') :
    !state.playing && cache.current?.plan.tiles && cache.current.status === 'préparation' ? 'Optimisation du modèle…' :
    !state.playing && cache.current?.status === 'préparation' ? 'Optimisation de la lecture…' : '';
  if (text === prepText) return;
  prepText = text;
  if (!prepEl) {
    prepEl = document.createElement('div');
    prepEl.className = 'prep-note';
    prepEl.setAttribute('role', 'status');
    canvas.parentElement.appendChild(prepEl);
  }
  prepEl.innerHTML = text ? `<i class="spin"></i><span>${text}</span>` : '';
  prepEl.hidden = !text;
}

// Les vidéos directes sont sous le canvas. Après le premier calque peint,
// les suivants doivent être composés dessus, sans percer les calques du dessous.
let compositeAbove = false;
export function draw() {
  solo = null;
  if (!ctx2d || awaitingPreview || monitorIOS.session) return;
  compositeAbove = false;
  const W = canvas.width, H = canvas.height;
  if (single) return drawSequence(single, W, H);
  // Ne pas effacer l'image précédente entre deux rushs, même si la vignette
  // du nouveau rush n'a pas encore fini de décoder.
  if (nativePause() && !poster) {
    for (const e of els.values()) if (e.file && !e.el.naturalWidth) return;
  }
  const direct = DIRECT && !!videoLayer && !exporting && !precise && !poster;
  if (direct) {
    // le canvas (au-dessus des vidéos) peint le fond ; chaque vidéo affichée y perce sa place (placeDirect)
    ctx2d.fillStyle = state.background;
    ctx2d.fillRect(0, 0, W, H);
    zCounter = 0;
    for (const x of els.values()) x.shown = false;
  } else {
    ctx2d.fillStyle = state.background;
    ctx2d.fillRect(0, 0, W, H);
  }
  boxes = [];
  const t = state.time;
  const mixing = joins.cuts.filter(j => t >= j.at-j.d && t < j.at);
  const skip = mixing.length ? new Set(mixing.flatMap(j => [...j.left,...j.right])) : null;
  const videoTracks = state.tracks.filter((tr) => tr.kind === 'video').reverse(); // du bas vers le haut
  for (const tr of videoTracks) {
    for (const join of mixing) {
      if (join.track !== tr.id) continue;
      compositeAbove = true;
      frozenPlan = null;
      if (isIOS && !exporting && !precise) {
        lastMix = performance.now();
        if (!releaseTimer) releaseTimer = setTimeout(releaseWhenIdle,1500);
      }
      const paint = (index, clips, time) => {
        const cv = layer(index,W,H);
        onLayer(cv, () => {
          ctx2d.fillStyle = state.background;
          ctx2d.fillRect(0,0,W,H);
          for (const part of clips) {
            const cut = joins.incoming.get(part);
            const local = cut ? modelTime(cut,time) : incomingTime(time, part.start, introDuration(part,time));
            if (isActive(part,local)) drawClip(part,local);
          }
        });
        return cv;
      };
      const a = paint(0,join.left,t), b = paint(1,join.right,t);
      renderTransition(join.type,ctx2d,a,b,1-(join.at-t)/join.d,W,H,t);
    }
    const trackClips = state.clips.filter(c => c.track === tr.id && !skip?.has(c));
    // Au sortir d'un raccord, un calque décalé peut déjà avoir commencé dans le modèle.
    const active = trackClips.filter(c => {
      const cut = joins.incoming.get(c);
      return isActive(c, cut ? modelTime(cut,t) : t);
    }).sort((a, b) => a.start - b.start);
    for (const c of active) {
      const inc = incomingFor(c, trackClips, t);
      const cut = joins.incoming.get(c);
      const local = cut ? modelTime(cut,t) : incomingTime(t, c.start, introDuration(c,t));
      if (!isActive(c,local)) continue;
      const box = inc ? drawTransition(c, t, inc, direct, W, H) : drawClip(c, local);
      if (box) boxes.push({ id: c.id, ...box });
    }
  }
  showPrep(t);
  if (DIRECT && videoLayer && !poster) {
    // lecteurs non affichés à cette image : garés (toujours dans la page, pour rester décodables)
    for (const x of els.values()) {
      if (x.kind === 'video' && !x.shown && x.css !== PARKED) { x.el.style.cssText = PARKED; x.css = PARKED; }
    }
  }
  const sel = boxes.find((b) => b.id === state.selectedId);
  if (sel && !exporting && !poster) {
    const lw = Math.max(2, W / 400);
    ctx2d.save();
    ctx2d.strokeStyle = '#22d3c5';
    ctx2d.lineWidth = lw;
    ctx2d.setLineDash([lw * 4, lw * 3]);
    ctx2d.strokeRect(sel.x, sel.y, sel.w, sel.h);
    ctx2d.restore();
  }
}

/** Clip visible le plus haut sous le point (coordonnées du canvas). */
/** Boîte dessinée du clip `id` dans l'aperçu (pixels du canvas, avant rotation), ou null. */
export function boxOf(id) { return boxes.find((b) => b.id === id) || null; }
export function hitTest(x, y) {
  for (let i = boxes.length - 1; i >= 0; i--) {
    const b = boxes[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}

function requestDraw() {
  if (state.playing || drawQueued || precise) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; if (!state.playing && !precise) draw(); });
}

/** Vide tous les médias chargés (changement de projet). */
export function resetAll() {
  joins = { cuts:[], incoming:new Map() };
  monitorIOS.coldStart();
  neighbors.clear();
  closeLive();
  releaseLayers();
  if (state.playing) pause();
  clearWindows();
  clearTimeout(idleWarmTimer);
  for (const id of [...els.keys()]) dispose(id);
}

export const updatePreparation = () => showPrep(state.time);

export function refreshPreview(shortSide) {
  if (exporting || precise) return;
  if (shortSide) {
    baseShort = shortSide;
    applySize(lightPreview() ? (single ? 360 : Math.min(playShort, shortSide)) : shortSide);
  }
  refresh();
}

/** Après toute modification du projet. */
export function refresh() {
  neighbors.clear();
  frozenPlan = null;
  prepareSequence();
  sync();
  draw();
  if (!state.playing) scheduleIdleWarm();
}

// ---------- transport ----------
/**
 * Position donnée par la vidéo (ou l'audio) en cours de lecture. Elle sert d'horloge :
 * sur iPhone, un média démarre avec un temps de retard, et le forcer à rattraper une horloge
 * séparée provoquait des sauts en boucle (lecture saccadée).
 */
function mediaClock(t) {
  let audioTime = null;
  for (const c of state.clips) {
    if (c.text != null || !isActive(c, t)) continue;
    const e = els.get(c.id);
    if (!e || e.kind === 'image') continue;
    const el = e.el;
    if (el.paused || el.seeking || el.readyState < 3) continue;
    const d = introDuration(c, t);
    const pos = (el.currentTime - c.in) / c.speed;
    const mt = c.start + (pos < d ? 2 * pos - d : pos);
    if (mt >= c.start && mt < clipEnd(c)) {
      if (!isIOS || exporting || e.kind === 'video') return mt;
      audioTime ??= mt;
    }
  }
  return audioTime;
}

let loopFps = 0, lastLoopAt = 0;
/** État des lecteurs, pour le diagnostic affichable sur l'iPhone (5 appuis sur le minuteur). */
export function debugState() {
  const live = monitorIOS.session, metrics = monitorIOS.diagnostics;
  if (live) return { playing:state.playing, fps:Math.round(loopFps), canvas:`${live.plan.width}x${live.plan.height}`,
    time:+state.time.toFixed(2), audio:'AVFoundation', mode:live.plan.layers.length ? `AVPlayer + Core Image (cible ${live.plan.fps} i/s)` : 'AVPlayer audio', players:1, els:[], metrics };
  const list = [];
  for (const [id, e] of els) {
    const c = state.clips.find((x) => x.id === id);
    const m = c && mediaOf(c);
    const el = e.el;
    list.push({
      name: (m?.name || '?').slice(0, 18), kind: e.kind, active: !!(c && isActive(c, state.time)),
      src: /^data:/.test(e.srcUrl || '') ? 'vignette (image fixe)' : String(e.srcUrl || '').replace(/^(\w+:\/\/[^/]*).*?([^/]{0,16})$/, '$1…$2'),
      msg: el.error ? String(el.error.message || '').slice(0, 120) : '',
      view: e.file ? 'image iOS' : e.kind !== 'video' ? '' : e.css && e.css !== PARKED ? 'direct' : DIRECT ? 'garé' : 'canvas',
      ready: el.readyState, net: el.networkState, paused: el.paused, t: el.currentTime != null ? +el.currentTime.toFixed(2) : null,
      w: el.videoWidth || el.naturalWidth || 0, err: el.error ? el.error.code : null, proxy: m?.proxyState || (m?.previewUrl ? 'ok' : '-'),
      why: m?.proxyError || '',
      sound: e.kind === 'image' ? '-' : e.gain ? `web ${e.gain.gain.value.toFixed(2)}` : el.muted ? 'coupé' : 'direct',
    });
  }
  const mode = solo ? 'audio seul' : single ? (single.entry.file.composed ? 'modèle préparé' : single.entry.plan.tiles ? 'modèle' : 'continu') : DIRECT ? 'direct' : 'canvas';
  return { metrics, playing: state.playing, fps: Math.round(loopFps), canvas: `${canvas.width}x${canvas.height}`, time: +state.time.toFixed(2), audio: DIRECT_AUDIO ? 'direct' : audioCtx ? audioCtx.state : 'off', mode, sequence: entryAt(state.time)?.status, players: single ? 1 : els.size, els: list };
}

/** Vrai si un média qui vient de devenir actif n'a pas encore réellement démarré (on retient l'horloge). */
function waitingForMedia(now) {
  let pending = false;
  for (const c of state.clips) {
    if (c.text != null || !isActive(c, state.time)) continue;
    const e = els.get(c.id);
    if (!e || e.kind === 'image' || e.el.error) continue;
    const el = e.el;
    const elapsed = now - e.activeSince;
    // WebKit peut signaler « waiting » juste après « playing ». Une fois la lecture
    // confirmée, ne plus réarmer l'attente de départ avant la prochaine pause ou recherche.
    if (e.clockStarted) return false;
    if (!el.paused) {
      const ahead = (el.currentTime - pictureTime(c, state.time, introDuration(c, state.time))) / c.speed;
      const moving = isIOS && el.currentTime > e.startPosition && ahead > 0.005 && ahead <= elapsed / 1000 + 0.08;
      const ready = !el.seeking && (e.live || (el.readyState >= 2 && ahead > 0.04));
      if (moving || ready || (isIOS && !el.seeking && el.readyState >= 3 && elapsed >= 80)) {
        if (isIOS) e.clockStarted = true;
        return false;
      }
    }
    if (e.activeSince != null && elapsed < START_HOLD) pending = true;
  }
  return pending;
}

// Une demande de lecture donne la priorité à la portion sous le curseur.
// Garder l'image de pause et permettre d'annuler sans lancer les décodeurs séparés.
function waitForPreview(entry, now) {
  if (!entry || entry.timedOut || entry.status !== 'préparation') return false;
  if (awaitingPreview?.entry !== entry) {
    awaitingPreview = { entry, since: now };
    for (const e of els.values()) {
      if (e.kind !== 'image') e.el.pause();
      e.aux?.pause();
    }
    entry.start();
    showPrep(state.time);
  }
  return now - awaitingPreview.since < (entry.plan.tiles ? 6000 : 1200);
}

// Après avoir peint le fond une fois, garder le lecteur audio jusqu'au
// prochain changement. Laisser au prochain plan sa fenêtre de préchargement.
function soloPlayback(now) {
  if (!isIOS || !lightPreview() || single || els.size !== 1) return null;
  const e = els.values().next().value;
  if (e.kind !== 'audio' || e.el.paused || e.el.error || e.el.seeking || e.el.readyState < 2) return null;
  const c = state.clips.find(x => x.id === e.id);
  if (!c || !isActive(c, state.time)) return null;
  let until = clipEnd(c);
  for (const other of state.clips) {
    if (other === c || clipEnd(other) <= state.time) continue;
    until = Math.min(until, other.start - Math.max(2.5, other.trans?.dur || 0));
  }
  if (until <= state.time) return null;
  return { c, el: e.el, until, position: e.el.currentTime, moved: now };
}

function advanceSolo(now) {
  const { c, el, until } = solo;
  if (el.paused || el.error || el.ended || el.seeking || !lightPreview()) return false;
  if (el.currentTime !== solo.position) {
    solo.position = el.currentTime;
    solo.moved = now;
  }
  // WebKit donne parfois le temps par paliers. Interpoler entre deux relevés,
  // sans laisser le curseur filer pendant une mise en mémoire tampon.
  if (now - solo.moved > 1500) return false;
  const audio = c.start + (solo.position - c.in) / c.speed;
  const predicted = playStartT + (now - playStartPerf) / 1000;
  const delta = audio - predicted;
  const time = Math.abs(delta) > 0.1 ? audio : predicted + delta * 0.1;
  state.time = Math.max(state.time, time);
  playStartT = state.time;
  playStartPerf = now;
  if (state.time >= until) return false;
  const mute = clipGain(c, state.time) < 0.02 || previewVol < 0.02;
  if (el.muted !== mute) el.muted = mute;
  return true;
}

function tickLive(now) {
  const run = monitorIOS.session;
  const sample = monitorIOS.tick(state.time);
  if (sample.fallback) {
    closeLive();
    playStartT = state.time;
    playStartPerf = now;
    const entry = prepareSequence(true);
    if (!waitForPreview(entry,now)) { startSequence(entry); sync(true); }
    showPrep(state.time);
    return false;
  }
  if (sample.waiting) {
    if (!run.note && now-run.began > 300) { run.note = true; showPrep(state.time); }
    raf = requestAnimationFrame(loop);
    return true;
  }
  if (lastLoopAt) loopFps = loopFps * 0.9 + 100 / Math.max(1,now-lastLoopAt);
  lastLoopAt = now;
  state.time = sample.time;
  if (sample.end || (stopAt != null && state.time >= stopAt)) {
    state.time = Math.min(state.time,stopAt ?? run.plan.length);
    pause();
    tickListeners.forEach(fn => fn(true));
    return true;
  }
  if (!run.shown) {
    run.shown = true;
    document.body.classList.toggle('native-monitor',!!run.plan.layers.length);
    showPrep(state.time);
    monitorIOS.layout();
  }
  // Seuls les titres éditables restent sur le canvas.
  const frame = Math.floor(state.time*run.plan.fps);
  if (run.frame !== frame) {
    const titles = run.plan.titles.filter(c => isActive(c,state.time));
    const visible = run.plan.layers.some(l => isActive(l.clip,state.time));
    if (run.dirty !== false || titles.length || visible !== run.visible) {
      if (visible) ctx2d.clearRect(0,0,canvas.width,canvas.height);
      else { ctx2d.fillStyle = state.background; ctx2d.fillRect(0,0,canvas.width,canvas.height); }
      for (const title of titles) drawClip(title,state.time);
    }
    run.visible = visible;
    run.dirty = !!titles.length;
    run.frame = frame;
  }
  tickListeners.forEach(fn => fn(false));
  raf = requestAnimationFrame(loop);
  return true;
}

let nextPreviewFrame = 0;
function loop(timestamp) {
  if (!state.playing) return;
  // Sur les écrans rapides, éviter de retraiter la même image à 120 ou 240 Hz.
  // Garder la phase à 60 Hz même si un raf arrive légèrement en retard.
  if (DESKTOP && lightPreview() && Number.isFinite(timestamp)) {
    if (timestamp + 1 < nextPreviewFrame) {
      raf = requestAnimationFrame(loop);
      return;
    }
    const step = 1000 / 60;
    nextPreviewFrame = (timestamp - nextPreviewFrame >= step ? timestamp : nextPreviewFrame) + step;
  }
  if (monitorIOS.session && tickLive(performance.now())) return;
  const end = projectDuration();
  const now = performance.now();
  if (awaitingPreview) {
    const entry = entryAt(state.time);
    if (waitForPreview(entry, now)) {
      raf = requestAnimationFrame(loop);
      return;
    }
    if (entry?.status === 'préparation') entry.timedOut = true;
    awaitingPreview = null;
    playStartT = state.time;
    playStartPerf = now;
    showPrep(state.time);
    startSequence(entry);
    applySize(single ? 360 : Math.min(playShort, baseShort));
    if (!single) sync();
  }
  if (single && now - single.movingAt > 1500 && !single.el.ended &&
      (single.el.seeking || single.el.readyState < 2 || single.el.currentTime + single.offset <= state.time)) fallback(single);
  if (!solo && !single && !precise && !exporting && waitingForMedia(now)) {
    // l'image reste sur le début du clip au lieu de laisser filer le temps sur une image figée
    playStartT = state.time;
    playStartPerf = now;
    sync();
    draw();
    raf = requestAnimationFrame(loop);
    return;
  }
  if (lastLoopAt) loopFps = loopFps ? loopFps * 0.9 + (1000 / Math.max(1, now - lastLoopAt)) * 0.1 : 1000 / Math.max(1, now - lastLoopAt);
  lastLoopAt = now;
  const audioOnly = solo && advanceSolo(now);
  if (single) {
    const { el, entry, offset } = single;
    const position = el.currentTime + offset;
    if (el.ended || (!el.seeking && position >= entry.plan.end)) {
      // Si la musique dépasse le dernier plan, continuer à sa position réelle.
      state.time = entry.plan.end;
      if (state.time < end) stopSequence(!!standby && standby.entry.plan.start === state.time);
    } else if (!el.seeking && el.readyState >= 2 && position > state.time) {
      state.time = position;
      single.movingAt = now;
    }
  } else if (!audioOnly) advanceClock(now);
  if ((stopAt != null && state.time >= stopAt) || state.time >= end) {
    state.time = Math.min(end, stopAt ?? end);
    pause();
    tickListeners.forEach((fn) => fn(true));
    return;
  }
  const oldSpan = activeSpan;
  const entry = hasNativeImport && lightPreview() ? moveWindow() : null;
  if (audioOnly && !entry) {
    tickListeners.forEach((fn) => fn(false));
    raf = requestAnimationFrame(loop);
    return;
  }
  if (!single && entry && (entry.plan.tiles || oldSpan !== activeSpan)) {
    if (!entry.timedOut && waitForPreview(entry, now)) {
      raf = requestAnimationFrame(loop);
      return;
    }
    startSequence(entry);
    if (single) applySize(360);
  }
  // Les modèles non compatibles peuvent encore avoir plusieurs lecteurs.
  // Limiter les calculs des cadres sans ralentir la tête de lecture.
  const liveModel = hasNativeImport && lightPreview() && !single &&
    state.clips.some(c => c.frame && isActive(c, state.time));
  if (!single) {
    sync();
    if (lightPreview() && !liveModel) adaptQuality(now);
  }
  if (!liveModel || now - lastModelDraw >= 30) {
    if (liveModel) { lastModelDraw = now; applySize(360); }
    draw();
    solo = soloPlayback(now);
  }
  tickListeners.forEach((fn) => fn(false));
  raf = requestAnimationFrame(loop);
}

let lastModelDraw = 0;

function advanceClock(now) {
  let t = playStartT + (now - playStartPerf) / 1000;
  const m = mediaClock(t);
  if (m != null && m >= state.time && m - t < 0.25) {
    const err = m - t;
    if (Math.abs(err) > 0.012) {
      // petit écart : on rattrape 10 % par image, sans à-coups (la position d'une vidéo iOS est un peu irrégulière)
      playStartT += err * 0.1;
      t += err * 0.1;
    }
  }
  // l'horloge ne recule jamais pendant la lecture : plus de petits retours en arrière visibles
  if (t < state.time) { playStartT += state.time - t; t = state.time; }
  state.time = t;
}

export function play() {
  if (state.playing) return;
  const end = projectDuration();
  if (end <= 0) return;
  if (!DIRECT_AUDIO || exporting) ensureAudio();
  if (state.time >= end - 0.01) state.time = 0;
  state.playing = true;
  nextPreviewFrame = 0;
  playStartT = state.time;
  playStartPerf = performance.now();
  const entry = prepareSequence();
  const waiting = waitForPreview(entry, playStartPerf);
  if (!waiting) startSequence(entry);
  if (!waiting && lightPreview() && !monitorIOS.session) { lastFrame = 0; frameEma = 0; slowFrames = 0; applySize(single ? 360 : Math.min(playShort, baseShort)); }
  showPrep(state.time);
  if (!waiting) sync();
  if (isIOS && !exporting) tickListeners.forEach((fn) => fn(false));
  emit('transport');
  raf = requestAnimationFrame(loop);
}

export function pause() {
  stopAt = null;
  if (!state.playing) return;
  state.playing = false;
  closeLive();
  releaseStandby();
  awaitingPreview = null;
  lastLoopAt = 0;
  cancelAnimationFrame(raf);
  if (!exporting) applySize(baseShort); // à l'arrêt : image nette
  // Conserver l'image du lecteur continu le temps de recevoir l'image native.
  if (single && single.el.readyState >= 2 && !single.el.seeking) {
    poster = true;
    try { draw(); } finally { poster = false; }
  }
  stopSequence();
  sync();
  draw();
  emit('transport');
  scheduleIdleWarm();
}

export const toggle = () => (state.playing ? pause() : play());

let stopAt = null;
/** Joue le passage [a, b] puis s'arrête à b (aperçu d'une transition). */
export function playRange(a, b) {
  if (state.playing) pause();
  seek(Math.max(0, a));
  stopAt = Math.min(b, projectDuration());
  play();
}

export function seek(t) {
  awaitingPreview = null;
  if (!state.playing) stopAt = null;
  state.time = Math.max(0, Math.min(t, Math.max(projectDuration(), 0)));
  if (nativePause()) {
    clearTimeout(idleSeek);
    idleSeek = setTimeout(() => {
      if (!nativePause()) return;
      moveWindow();
      showPrep(state.time);
    }, 140);
  }
  if (state.playing) { playStartT = state.time; playStartPerf = performance.now(); }
  if (state.playing && hasNativeImport && !exporting && !precise) {
    const entry = prepareSequence();
    if (single) {
      single.movingAt = performance.now();
      single.frame = -1;
      single.el.currentTime = state.time - single.offset;
    } else if (entry?.file && state.time < entry.plan.end) {
      startSequence(entry);
      if (single) applySize(360);
    }
  }
  sync(state.playing);
  draw();
  tickListeners.forEach((fn) => fn(false));
  if (!state.playing) scheduleIdleWarm();
}

/** Attend que toutes les vidéos actives à l'instant t soient prêtes (utilisé avant l'export). */
/**
 * Dessine l'image exacte de l'instant t (pour l'export image par image) :
 * cale chaque vidéo visible, attend qu'elle ait décodé l'image, puis dessine.
 */
export async function renderAt(t, signal) {
  signal?.throwIfAborted();
  precise = true;
  state.time = t;
  sync();
  const waits = [];
  const listeners = new AbortController();
  const once = (el, event) => new Promise(resolve => {
    el.addEventListener(event, resolve, { once: true, signal: listeners.signal });
  });
  for (const c of state.clips) {
    if (c.text != null) continue;
    const e = els.get(c.id);
    if (!e) continue;
    const near = isActive(c, t) || (t < c.start && c.start - t <= introDuration(c, t));
    if (!near) continue;
    const el = e.el;
    if (e.kind === 'image' && !el.complete) waits.push(el.decode());
    if (e.kind !== 'video') continue;
    if(e.decodeAt!=null&&!e.useElement){
      try{
        e.frames??=await openFrames(e.srcUrl,c.in,c.out,signal);
        e.decoded=await e.frames.at(e.decodeAt,e.smooth);
        e.frameTime=e.decoded.timestamp/1e6;
        continue;
      }catch{
        signal?.throwIfAborted();
        e.frames?.close();e.frames=null;e.decoded=null;e.frameTime=null;
        e.useElement=true;
        el.currentTime=e.decodeAt+.0008;
      }
    }
    if (el.error) throw new Error('Impossible de décoder le rush ' + mediaOf(c).name);
    if (el.seeking) {
      // « seeked » arrive parfois avant que la nouvelle image soit décodée : on vérifie l'horodatage de l'image disponible
      waits.push(once(el, 'seeked').then(() => frameAt(el, el.currentTime, mediaOf(c)?.fps)));
    } else if (el.readyState < 2) {
      waits.push(once(el, 'loadeddata'));
    }
  }
  if (waits.length) {
    let timer, cancel;
    try {
      await Promise.race([Promise.all(waits), new Promise((_, reject) => {
        cancel = () => reject(signal.reason);
        signal?.addEventListener('abort', cancel, { once: true });
        timer = setTimeout(() => reject(new Error('Décodage vidéo bloqué à ' + t.toFixed(2) + ' s. Vérifie le rush à cet endroit.')), 8000);
      })]);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      listeners.abort();
    }
  }
  draw();
}
export const endPrecise = () => { precise = false; };

/** Après seeked, la durée annoncée peut être nominale sur une vidéo à cadence variable. */
async function frameAt(el, t, fps) {
  if (typeof VideoFrame === 'undefined') return;
  let last = null, stable = 0;
  for (let i = 0; i < 12; i++) {
    let ts = null, dur = null;
    try { const f = new VideoFrame(el); ts = f.timestamp / 1e6; dur = f.duration ? f.duration / 1e6 : null; f.close(); }
    catch {
      // Si WebKit sait dessiner la vidéo mais refuse VideoFrame(video),
      // ne pas répéter 80 fois la même conversion après chaque seeked.
      if (i >= 2 && el.readyState >= 2 && !el.seeking) return;
    }
    if (ts != null) {
      if (coversFrame(ts, dur, t, fps)) return;
      stable = ts === last ? stable + 1 : 0;
      last = ts;
      // Une image disponible, stable et voisine après la recherche est prête.
      // WebKit renvoie aussi parfois zéro pour toutes les images.
      if (stable >= 2 && el.readyState >= 2 && !el.seeking &&
          ((isIOS && ts === 0) || Math.abs(ts-t) <= 2 * Math.max(dur || 0, 1/(fps || 24)))) return;
    }
    await new Promise((r) => setTimeout(r, 4));
  }
}

export function coversFrame(ts, duration, target, fps) {
  const span = duration > 0 ? duration : fps > 0 ? 1 / fps : .012;
  const tolerance = Math.min(.002, span / 10);
  return ts <= target + tolerance && target < ts + span;
}

export async function waitReady(timeoutMs = 4000) {
  const t0 = performance.now();
  while (performance.now() - t0 < timeoutMs) {
    const pending = state.clips.filter((c) => c.text == null && isActive(c, state.time)).map((c) => els.get(c.id))
      .filter((e) => e && e.kind !== 'image' && (e.el.readyState < 3 || e.el.seeking));
    if (!pending.length) return;
    await new Promise((r) => setTimeout(r, 50));
  }
}

export { clipEnd };
