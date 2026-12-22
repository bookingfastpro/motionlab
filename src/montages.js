// Modèles de montage : mises en page multi-vidéos animées (cadres, textes, décors), prêtes à remplir.
// Un modèle décrit des « calques » à partir d'une petite boîte à outils (L) qui s'adapte au format du projet.
// Les mêmes calques servent à l'aperçu animé de la galerie et à la création des clips du projet.
import { state, emit, checkpoint, newId, importFiles, clipEnd, createTrack } from './state.js';
import { propsAt, animFx, frameGeom, framePath, frameShadow, frameBorder } from './effects.js';
import { drawText, DEFAULT_STYLE, PRESETS } from './text.js';
import { MONTAGES as CLASSICS } from './montagelib.js';
import { MOTION } from './montageMotion.js';
import { motionArt } from './motionArt.js';

export const MONTAGES = [...MOTION, ...CLASSICS];
export const MONTAGE_CATS = [...new Set(MONTAGES.map((m) => m.cat))];

const KEYS5 = ['x', 'y', 'scale', 'rot', 'opacity'];

/** Rapport largeur / hauteur d'un format « 9:16 ». */
export const aspectRatio = (a = state.aspect) => { const [w, h] = String(a).split(':').map(Number); return w / h || 9 / 16; };

// ---------- boîte à outils des modèles ----------
// Unités : le petit côté de l'image vaut 1. wn × hn = taille de l'image dans ces unités.
// x / y d'un calque : décalage de son centre, en fraction de la largeur / hauteur (comme les clips).
function toolkit(A, dur) {
  const wn = Math.max(A, 1), hn = Math.max(1 / A, 1);
  const layers = [];
  const L = {
    A, dur, wn, hn,
    port: A < 0.9, land: A > 1.15, sq: A >= 0.9 && A <= 1.15,
    /** unités → fraction de largeur / hauteur */
    X: (u) => u / wn, Y: (u) => u / hn,
    pick: (port, sq, land) => (A < 0.9 ? port : A > 1.15 ? land : sq ?? port),
    /** Clip média de l'emplacement i (0 = premier média choisi). */
    media(slot, o = {}) {
      const fr = { w: o.w ?? 1, h: o.h ?? 1, r: o.r || 0, bw: o.bw || 0, bc: o.bc || '#ffffff', sh: o.sh || 0 };
      if (o.gc) fr.gc = o.gc;
      const z = o.z || [1.0, 1.12];
      fr.z0 = z[0]; fr.z1 = z[1];
      if (o.pan) { [fr.px0, fr.py0, fr.px1, fr.py1] = o.pan; }
      layers.push({ kind: 'slot', slot, frame: fr, ...common(o) });
      return L;
    },
    /** Texte : style d'un modèle de texte (preset) + réglages. */
    text(text, preset, o = {}) {
      const style = { ...DEFAULT_STYLE, ...(PRESETS[preset] || {}), ...(o.style || {}) };
      if (o.style?.sub && PRESETS[preset]?.sub) style.sub = { ...PRESETS[preset].sub, ...o.style.sub };
      layers.push({ kind: 'text', text, style, ...common(o) });
      return L;
    },
    /** Élément animé du catalogue « motion design » : w = largeur voulue (petit côté = 1). */
    element(key, o = {}) {
      const item = motionArt.find((x) => x.key === key), [w, h] = item.size, native = Math.min(wn * 0.9 / w, hn * 0.8 / h, Math.max(wn * 0.9 / 520, hn * 0.8 / 520)) * w;
      const [color, secondary] = o.colors || [];
      const style = { ...DEFAULT_STYLE, ...item.style, ...(o.detail != null ? { detail: o.detail } : {}), ...(o.value != null ? { value: o.value } : {}), ...(color ? { color } : {}), ...(secondary ? { secondary } : {}) };
      layers.push({ kind: 'text', text: o.text ?? item.text, style, ...common({ out: ['fade', 0.3], ...o, scale: (o.w || 0.8) / native }) });
      return L;
    },
    /** Décor dessiné : fn(g, W, H) ; wide > 1 = image plus large que l'écran (pour un défilement). */
    deco(fn, o = {}) {
      layers.push({ kind: 'deco', fn, wide: o.wide || 1, opaque: !!o.opaque, name: o.name || 'Décor', ...common(o) });
      return L;
    },
    layers,
  };
  function common(o) {
    const t0 = o.t0 ?? 0, t1 = Math.min(dur, o.t1 ?? dur);
    const base = { x: o.x ?? 0, y: o.y ?? 0, scale: o.scale ?? 1, rot: o.rot ?? 0, opacity: o.opacity ?? 1 };
    let keys = null;
    if (o.keys?.length) {
      let prev = base;
      keys = o.keys.map(([t, p]) => (prev = { ...prev, ...p, t }));
    }
    const an = (a) => (a ? (Array.isArray(a) ? { type: a[0], dur: a[1] } : { type: a, dur: 0.6 }) : null);
    return { t0, t1, base, keys, animIn: an(o.in), animOut: an(o.out), loop: o.loop ? { type: o.loop, speed: o.loopSpeed || 1 } : null, filter: o.filter || null, volume: o.volume };
  }
  return L;
}

/** Calques d'un modèle pour un format donné. */
export function layersOf(m, A = aspectRatio()) {
  const L = toolkit(A, m.dur);
  if (m.bg) L.deco(m.bg, { opaque: true, name: 'Fond' });
  m.build(L);
  return L.layers;
}

/** Calque → clip (sans média), timings relatifs au début du modèle. */
export function clipOf(l, at, speed = 1) {
  const len = l.t1 - l.t0;
  const c = {
    id: newId('c'), start: at + l.t0, in: 0, out: len * speed, speed, volume: 0, ...l.base,
    animIn: l.animIn, animOut: l.animOut, animLoop: l.loop,
  };
  if (l.keys) c.keys = l.keys.map((k) => ({ t: k.t * speed, ...Object.fromEntries(KEYS5.map((p) => [p, k[p]])) }));
  if (l.filter) c.filter = { id: l.filter, amount: 100 };
  return c;
}

// ---------- images d'exemple (aperçus) ----------
const PH = [
  ['#ffb36b', '#ff5e7e', '#3b1d5a', '#2a1440'], ['#7fd3ff', '#4a7dff', '#1b2a6b', '#0f1a40'],
  ['#c6f7a8', '#4fc08d', '#1f5a4a', '#0f3a30'], ['#ffe08a', '#ff9f43', '#7a3b12', '#4a220a'],
  ['#e0c3fc', '#8ec5fc', '#3d3b8e', '#25245c'], ['#ffd1dc', '#f78fb3', '#6c2a4a', '#40182c'],
];
const phCache = new Map();
/** Fausse photo (ciel, soleil, collines) pour l'aperçu des modèles. */
export function placeholder(i, w = 320, h = 320) {
  const key = `${i % PH.length}`;
  if (phCache.has(key)) return phCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  drawPlaceholder(g, i, w, h);
  phCache.set(key, cv);
  return cv;
}
export function drawPlaceholder(g, i, w, h) {
  const [a, b, c, d] = PH[i % PH.length];
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, b); sky.addColorStop(0.65, a);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath(); g.arc(w * (0.3 + 0.12 * (i % 3)), h * 0.42, w * 0.11, 0, Math.PI * 2); g.fill();
  const hill = (col, y0, amp, ph) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * y0 - Math.sin(x / w * Math.PI * 2 + ph) * h * amp);
    g.lineTo(w, h); g.fill();
  };
  hill(c, 0.7, 0.06, i); hill(d, 0.84, 0.05, i * 2 + 1);
}

// ---------- aperçu ----------
// rendu approché de quelques filtres dans les aperçus (le vrai filtre est appliqué dans le projet)
const PREVIEW_FX = {
  nb: 'grayscale(1) contrast(1.1)', nbdoux: 'grayscale(1) brightness(1.05)', nbfort: 'grayscale(1) contrast(1.4)',
  filmnoir: 'grayscale(1) contrast(1.4)', argentique: 'saturate(.8) contrast(1.1)', camescope: 'saturate(.85) contrast(1.1)',
  tealorange: 'saturate(1.2) hue-rotate(-10deg)', blockbuster: 'contrast(1.25) saturate(.9)', cinedoux: 'contrast(.92) saturate(.9) sepia(.15)',
  '70s': 'sepia(.35) saturate(.9)', neonnuit: 'hue-rotate(-25deg) saturate(1.3)', ete: 'saturate(1.25) sepia(.1)', pop: 'saturate(1.6) contrast(1.15)',
};
const decoCache = new WeakMap();
function decoCanvas(l, W, H) {
  let m = decoCache.get(l);
  if (!m) { m = new Map(); decoCache.set(l, m); }
  const key = `${W}x${H}`;
  if (!m.has(key)) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * l.wide); cv.height = H;
    l.fn(cv.getContext('2d'), cv.width, H);
    m.set(key, cv);
  }
  return m.get(key);
}

/** Dessine le modèle à l'instant t (secondes) dans un contexte W × H, avec des images d'exemple. */
export function drawMontage(g, layers, t, W, H, slotImage = placeholder, decor = decoCanvas) {
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const S = Math.min(W, H);
  for (const l of layers) {
    if (t < l.t0 || t >= l.t1) continue;
    const c = l._c || (l._c = { ...clipOf(l, 0), text: l.text, style: l.style, words: null, frame: l.frame });
    const v = propsAt(c, t);
    const f = animFx(c, t);
    const alpha = Math.max(0, Math.min(1, v.opacity * f.alpha));
    if (alpha <= 0.001) continue;
    g.save();
    g.globalAlpha = alpha;
    const cx = W / 2 + v.x * W, cy = H / 2 + v.y * H;
    g.translate(f.dx * W + cx, f.dy * H + cy);
    g.rotate(((v.rot + f.rot) * Math.PI) / 180);
    g.scale(f.scale * f.sx, f.scale * f.sy);
    g.translate(-cx, -cy);
    if (f.blur > 0.5) g.filter = `blur(${(f.blur * S) / 1000}px)`;
    if (l.kind === 'text') {
      drawText(g, { ...c, x: v.x, y: v.y, scale: v.scale, opacity: 1 }, t - l.t0, W, H);
    } else if (l.kind === 'slot') {
      const img = slotImage(l.slot);
      const fg = frameGeom(c, t, W, H, v, img.width, img.height);
      frameShadow(g, c, fg, S);
      g.save(); framePath(g, fg); g.clip();
      if (PREVIEW_FX[l.filter]) g.filter = PREVIEW_FX[l.filter];
      g.drawImage(img, fg.x, fg.y, fg.dw, fg.dh);
      g.restore();
      frameBorder(g, c, fg, S);
    } else {
      const img = decor(l, W, H);
      const k = (l.wide > 1 ? Math.max(W / img.width, H / img.height) : Math.min(W / img.width, H / img.height)) * v.scale;
      const dw = img.width * k, dh = img.height * k;
      g.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    }
    g.restore();
  }
}

// ---------- création dans le projet ----------
async function canvasFile(cv, name, opaque) {
  const type = opaque ? 'image/jpeg' : 'image/png';
  const blob = await new Promise((r) => cv.toBlob(r, type, 0.92));
  return new File([blob], `${name}.${opaque ? 'jpg' : 'png'}`, { type });
}

/** Image « à remplacer » d'un emplacement vide. */
function slotPlaceholder(i, W, H) {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, '#2b2f3a'); gr.addColorStop(1, '#15171d');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const S = Math.min(W, H);
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 ${Math.round(S * 0.22)}px Onest, sans-serif`;
  g.fillText(String(i + 1), W / 2, H / 2 - S * 0.06);
  g.font = `600 ${Math.round(S * 0.055)}px Onest, sans-serif`;
  g.fillStyle = 'rgba(255,255,255,.6)';
  g.fillText('Média à remplacer', W / 2, H / 2 + S * 0.12);
  return cv;
}

/** Pistes vidéo libres sur [a, b], du bas vers le haut, en créant celles qui manquent. */
export function tracksFor(a, b, count) {
  const video = state.tracks.filter((t) => t.kind === 'video').reverse(); // du bas vers le haut
  const busy = (id) => state.clips.some((c) => c.track === id && c.start < b && clipEnd(c) > a);
  let from = video.length;
  while (from > 0 && !busy(video[from - 1].id) && !state.clips.some((c) => c.track === video[from - 1].id && c.caption)) from--;
  const out = video.slice(from).map((t) => t.id);
  while (out.length < count) out.push(createTrack('video').id);
  return out;
}

/**
 * Crée le modèle dans le projet à partir de `at` (secondes). `mediaIds[i]` : média de l'emplacement i
 * (manquant : image « à remplacer »). Le son ne vient que du premier média (les autres sont muets).
 */
export async function applyMontage(m, mediaIds, at = state.time, onStep = () => {}) {
  const A = aspectRatio();
  const layers = layersOf(m, A);
  const H = A < 1 ? Math.round(1080 / A) : 1080, W = A < 1 ? 1080 : Math.round(1080 * A);
  // images générées (fond, décors, emplacements vides) : enregistrées comme des médias du projet
  onStep('Préparation des décors…');
  const files = [], owners = [];
  for (const l of layers) {
    if (l.kind !== 'deco') continue;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * l.wide); cv.height = H;
    l.fn(cv.getContext('2d'), cv.width, H);
    files.push(await canvasFile(cv, `${m.name} · ${l.name}`, l.opaque));
    owners.push(l);
  }
  const missing = [...new Set(layers.filter((l) => l.kind === 'slot' && !mediaIds[l.slot]).map((l) => l.slot))];
  for (const s of missing) {
    files.push(await canvasFile(slotPlaceholder(s, W, H), `Emplacement ${s + 1}`, true));
    owners.push({ slotPh: s });
  }
  const ids = files.length ? await importFiles(files) : [];
  const genId = new Map();
  ids.forEach((id, i) => {
    const med = state.media.find((x) => x.id === id);
    if (med) med.gen = true; // généré par un modèle : caché de la bibliothèque
    genId.set(owners[i], id);
  });
  const phId = (s) => genId.get(owners.find((o) => o.slotPh === s));
  if (ids.length) emit('media'); // la bibliothèque cache maintenant ces images

  checkpoint();
  // pistes : chaque calque passe au-dessus des calques précédents qui le chevauchent
  const level = [];
  layers.forEach((l, i) => {
    let lv = 0;
    for (let j = 0; j < i; j++) if (layers[j].t0 < l.t1 && layers[j].t1 > l.t0) lv = Math.max(lv, level[j] + 1);
    level.push(lv);
  });
  const tracks = tracksFor(at, at + m.dur, Math.max(...level) + 1);
  const created = [];
  const modelId = newId('model');
  layers.forEach((l, i) => {
    const len = l.t1 - l.t0;
    let c;
    if (l.kind === 'text') {
      c = { ...clipOf(l, at), mediaId: null, text: l.text, style: JSON.parse(JSON.stringify(l.style)), words: null };
    } else if (l.kind === 'deco') {
      const id = genId.get(l);
      if (!id) return;
      c = { ...clipOf(l, at), mediaId: id };
      if (l.wide > 1) c.fit = 'cover';
    } else {
      const id = mediaIds[l.slot] || phId(l.slot);
      const med = state.media.find((x) => x.id === id);
      if (!med) return;
      // vidéo trop courte : ralentie pour remplir l'emplacement
      const speed = med.type === 'video' && isFinite(med.duration) && med.duration < len ? Math.max(0.25, Math.floor((med.duration / len) * 100) / 100) : 1;
      c = { ...clipOf(l, at, speed), mediaId: id, frame: { ...l.frame }, modelId, volume: 0 };
    }
    c.linkId = modelId;
    c.modelName = m.name;
    c.track = tracks[level[i]];
    created.push(c);
  });
  state.clips.push(...created);
  state.selectedId = null;
  emit();
  return created;
}
