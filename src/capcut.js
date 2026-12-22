// Outils de montage inspirés des éditeurs mobiles : courbes de vitesse, image figée, marqueurs et
// sous-titres importés (SRT, WebVTT). Partagé par le web, Windows et l'iPhone : ces outils ne
// fabriquent que des clips ordinaires (vitesse constante, photo), que tous les moteurs savent lire.
import { state, checkpoint, emit, newId, clipType, clipEnd, trackOf, clipGroup, syncedSound } from './state.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- courbes de vitesse ----------
/** Vitesse selon la position dans le plan (0 = début, 1 = fin). */
export const SPEED_CURVES = {
  montage: { name: 'Montage', hint: 'Rapide, lent au milieu, rapide', fn: (u) => 0.45 + 2.55 * (2 * u - 1) ** 2 },
  hero: { name: 'Héros', hint: 'Normal, gros ralenti au milieu, normal', fn: (u) => 1.6 - 1.32 * Math.exp(-(((u - 0.5) / 0.16) ** 2)) },
  bullet: { name: 'Puce', hint: 'Très rapide, arrêt sur le moment fort', fn: (u) => 0.3 + 2.9 * Math.abs(2 * u - 1) ** 1.4 },
  jump: { name: 'Saut', hint: 'Lent, puis d’un coup très rapide', fn: (u) => (u < 0.55 ? 0.6 : 3) },
  flashIn: { name: 'Flash entrée', hint: 'Arrive vite puis ralentit', fn: (u) => 1 + 2.8 * (1 - u) ** 2 },
  flashOut: { name: 'Flash sortie', hint: 'Normal puis part en accélérant', fn: (u) => 1 + 2.8 * u ** 2 },
  rampUp: { name: 'Accélération', hint: 'De lent à rapide', fn: (u) => 0.5 + 2.5 * u },
  rampDown: { name: 'Ralentissement', hint: 'De rapide à lent', fn: (u) => 3 - 2.5 * u },
};
/** Échantillons de la courbe (aperçu en tuile, valeurs de 0 à 1). */
export function curveSamples(id, n = 24) {
  const f = SPEED_CURVES[id]?.fn;
  if (!f) return [];
  return Array.from({ length: n }, (_, i) => clamp((f(i / (n - 1)) - 0.25) / 3.75, 0, 1));
}

/**
 * Décale les clips de la piste `track` qui commencent après `from` (montage « aimanté »).
 * Un modèle lié avance d'un bloc, et le son séparé d'une vidéo reste calé sur elle.
 */
export function ripple(track, from, delta, skip = new Set()) {
  if (Math.abs(delta) < 1e-6) return;
  const done = new Set(skip);
  // les sons calés sont cherchés avant tout déplacement : ensuite leurs positions ne correspondent plus
  const blocks = state.clips.filter((c) => c.track === track && !skip.has(c) && c.start >= from - 1e-6)
    .map((c) => ({ group: clipGroup(c), sounds: clipGroup(c).parts.map(syncedSound).filter(Boolean) }));
  for (const { group, sounds } of blocks) {
    if (done.has(group.parts[0])) continue;
    group.parts.forEach((p) => done.add(p));
    const start = Math.max(0, group.start + delta), by = start - group.start;
    group.moveTo(start);
    for (const s of sounds) if (!done.has(s)) { done.add(s); s.start += by; }
  }
}
const groupOf = (c) => (c?.curve ? state.clips.filter((x) => x.curve?.group === c.curve.group).sort((a, b) => a.curve.i - b.curve.i) : c ? [c] : []);
export const hasSpeedCurve = (c) => !!c?.curve;
export const speedCurveOf = (c) => c?.curve?.id || null;

/** Remet le plan d'origine à la place des morceaux d'une courbe (sans étape d'annulation). */
function unwrap(c) {
  const parts = groupOf(c);
  const first = parts[0];
  if (!first?.curve?.src) return c;
  const end = Math.max(...parts.map(clipEnd));
  const orig = { ...clone(first.curve.src), id: first.id, start: first.start, track: first.track };
  state.clips = state.clips.filter((x) => !parts.includes(x));
  state.clips.push(orig);
  ripple(orig.track, end, clipEnd(orig) - end, new Set([orig]));
  return orig;
}

/** Pose la courbe `id` sur le plan vidéo `c` : il est remplacé par des morceaux à vitesse constante. */
export function applySpeedCurve(c, id, steps = 12, history = true) {
  const curve = SPEED_CURVES[id];
  if (!curve || !c || c.linkId || clipType(c) !== 'video') return null;
  if (history) checkpoint();
  const base = unwrap(c);
  const src = clone(base);
  const len = base.out - base.in;
  const n = Math.max(2, Math.min(steps, Math.floor(len / 0.12)));
  const end0 = clipEnd(base);
  const group = newId('sc');
  let at = base.start;
  const parts = [];
  for (let i = 0; i < n; i++) {
    const a = base.in + (len * i) / n, b = base.in + (len * (i + 1)) / n;
    const seg = {
      ...clone(base), id: i === 0 ? base.id : newId('c'), in: a, out: b, start: at,
      speed: Math.round(clamp(curve.fn((i + 0.5) / n), 0.25, 4) * 100) / 100,
      curve: { id, group, i, n, ...(i === 0 ? { src } : {}) },
      animIn: i === 0 ? base.animIn ?? null : null, animOut: i === n - 1 ? base.animOut ?? null : null,
      trans: i === 0 ? base.trans ?? null : null, fadeIn: i === 0 ? base.fadeIn || 0 : 0, fadeOut: i === n - 1 ? base.fadeOut || 0 : 0,
    };
    delete seg.keys; // les images clés reviennent avec « Retirer la courbe »
    at += (b - a) / seg.speed;
    // même vitesse que le morceau précédent : on l'allonge (moins de clips à lire et à exporter)
    const prev = parts.at(-1);
    if (prev && prev.speed === seg.speed) { prev.out = b; prev.animOut = seg.animOut; prev.fadeOut = seg.fadeOut; continue; }
    parts.push(seg);
  }
  parts.forEach((p, i) => { p.curve.i = i; p.curve.n = parts.length; });
  state.clips = state.clips.filter((x) => x !== base);
  state.clips.push(...parts);
  ripple(base.track, end0, at - end0, new Set(parts));
  state.selectedId = parts[0].id;
  emit();
  return parts;
}
/** Retire la courbe : le plan d'origine revient, à vitesse normale de lecture. */
export function removeSpeedCurve(c, history = true) {
  if (!c?.curve) return null;
  if (history) checkpoint();
  const orig = unwrap(c);
  state.selectedId = orig.id;
  emit();
  return orig;
}

// ---------- image figée ----------
const NOT_VISUAL = ['id', 'mediaId', 'in', 'out', 'speed', 'start', 'volume', 'words', 'fadeIn', 'fadeOut', 'trans', 'animIn', 'animOut',
  'audioOnly', 'extractedFrom', 'beats', 'keys', 'curve', 'enhance', 'denoise', 'isolate', 'stab', 'linkId', 'modelName', 'modelId'];
/**
 * Fige l'image du plan `c` au temps `t` (temps du montage) pendant `dur` secondes : le plan est coupé,
 * la photo `media` (image extraite à ce moment) est insérée, et la suite de la piste est décalée.
 */
export function insertFreeze(c, t, media, dur = 3) {
  if (!c || !media || clipType(c) !== 'video') return null;
  checkpoint();
  const end = clipEnd(c);
  const at = clamp(t, c.start, end);
  let right = null;
  if (at > c.start + 0.05 && at < end - 0.05) {
    const cut = c.in + (at - c.start) * c.speed;
    right = { ...clone(c), id: newId('c'), start: at, in: cut, animIn: null, trans: null, fadeIn: 0 };
    if (right.curve) delete right.curve.src;
    c.out = cut; c.animOut = null; c.fadeOut = 0;
    state.clips.push(right);
  }
  if (!state.media.includes(media)) state.media.push(media);
  const look = Object.fromEntries(Object.entries(clone(c)).filter(([k]) => !NOT_VISUAL.includes(k)));
  const still = { ...look, id: newId('c'), mediaId: media.id, track: c.track, start: at >= end - 0.05 ? end : at, in: 0, out: dur, speed: 1, volume: 0, freezeOf: c.id };
  ripple(c.track, still.start, dur, new Set([c, still]));
  state.clips.push(still);
  state.selectedId = still.id;
  emit();
  return still;
}
/** Temps dans la source vidéo à figer (pour extraire la bonne image). */
export const sourceTimeAt = (c, t) => c.in + clamp(t - c.start, 0, clipEnd(c) - c.start) * c.speed;

// ---------- marqueurs ----------
export const MARKER_COLORS = ['#ffd23f', '#ff5a5f', '#3ddc97', '#4ea8ff', '#b388ff'];
const markers = () => (state.markers ||= []);
/** Ajoute un marqueur au temps `t` (ou retire celui qui s'y trouve déjà). Renvoie true si ajouté. */
export function toggleMarker(t = state.time, near = 0.05) {
  checkpoint();
  const list = markers();
  const i = list.findIndex((m) => Math.abs(m.t - t) <= near);
  if (i >= 0) { list.splice(i, 1); emit(); return false; }
  list.push({ id: newId('mk'), t: Math.max(0, t), color: MARKER_COLORS[list.length % MARKER_COLORS.length], label: '' });
  list.sort((a, b) => a.t - b.t);
  emit();
  return true;
}
/** Marqueur suivant (dir = 1) ou précédent (dir = -1) depuis `t`, ou null. */
export function nextMarker(t = state.time, dir = 1) {
  const list = markers();
  return dir > 0 ? list.find((m) => m.t > t + 0.02) || null : [...list].reverse().find((m) => m.t < t - 0.02) || null;
}
export function clearMarkers() { if (!markers().length) return; checkpoint(); state.markers = []; emit(); }

// ---------- sous-titres importés ----------
/** Lit un fichier SRT ou WebVTT : [{ start, end, words: [{ text, start, end }] }] (mots en temps relatif). */
export function parseCaptions(raw) {
  const seconds = (s) => s.replace(',', '.').split(':').reduce((n, x) => n * 60 + Number(x), 0);
  const segments = [];
  for (const block of raw.replaceAll('\r', '').split(/\n\s*\n/)) {
    const lines = block.trim().split('\n');
    const i = lines.findIndex((x) => x.includes('-->'));
    if (i < 0) continue;
    const m = lines[i].match(/^([\d:]+[,.]\d+)\s*-->\s*([\d:]+[,.]\d+)/);
    if (!m) continue;
    const start = seconds(m[1]), end = seconds(m[2]);
    const parts = lines.slice(i + 1).join(' ').replace(/<[^>]*>/g, '').trim().split(/\s+/);
    if (!(end > start && end <= 86400) || !parts[0]) continue;
    const dt = (end - start) / parts.length;
    segments.push({ start, end, words: parts.map((text, j) => ({ text, start: j * dt, end: (j + 1) * dt })) });
  }
  if (!segments.length) throw Error('Aucun sous-titre lisible');
  return segments;
}
export const isVideoTrack = (id) => trackOf(id)?.kind === 'video';
