import { blockRows } from './cut.js';
// État du projet, historique (annuler/rétablir) et import des médias.
import { toast } from './ui.js';
import { proxyRate } from './previewrate.js';

const listeners = new Set();
let uid = 1;
const SESSION = Math.random().toString(36).slice(2, 7);
// identifiants uniques même entre projets et sessions (les caches audio/vidéo sont indexés par id)
export const newId = (p) => `${p}${SESSION}${(uid++).toString(36)}`;

let mediaHook = null;
/** Appelé à chaque import avec (média, fichier) : sert à enregistrer le fichier dans le navigateur. */
export const setMediaHook = (fn) => { mediaHook = fn; };

export const state = {
  aspect: '9:16',
  background: '#000000',
  media: [], // { id, name, type: 'video'|'image'|'audio', url, duration, width, height, thumb }
  tracks: [
    { id: 'V2', kind: 'video' },
    { id: 'V1', kind: 'video' },
    { id: 'A1', kind: 'audio' },
  ], // ordre d'affichage, de haut en bas ; les pistes vidéo du bas sont dessinées en premier
  clips: [], // { id, mediaId, track, start, in, out, speed, volume, scale, x, y, opacity }
  markers: [], // { id, t, color, label } : repères posés sur la timeline
  selectedId: null,
  time: 0,
  playing: false,
  pps: 60, // pixels par seconde sur la timeline
};

export function onChange(fn) { listeners.add(fn); }
export function emit(what = 'all', detail) { listeners.forEach((fn) => fn(what, detail)); }

// ---------- helpers de clip ----------
export const mediaOf = (clip) => state.media.find((m) => m.id === clip.mediaId);
/** 'video' | 'image' | 'audio' | 'text' */
export const clipType = (clip) => (clip.text != null ? 'text' : clip.audioOnly ? 'audio' : mediaOf(clip)?.type);
/** Durée maximale de la source (Infinity pour les images et les textes). */
export const sourceDuration = (clip) => (clip.text != null ? Infinity : mediaOf(clip)?.duration ?? Infinity);
export const clipLabel = (clip) => (clip.text != null ? clip.text || 'Texte' : mediaOf(clip)?.name || '?');
export const clipDuration = (c) => (c.out - c.in) / c.speed;
export const clipEnd = (c) => c.start + clipDuration(c);
export const mediaTimeAt = (c, t) => c.in + (t - c.start) * c.speed;
export const isActive = (c, t) => t >= c.start && t < clipEnd(c);
export const trackOf = (id) => state.tracks.find((t) => t.id === id);
export const selectedClip = () => state.clips.find((c) => c.id === state.selectedId) || null;
// Le lien de montage est indépendant de modelId, qui régit le mixage audio.
export function linkedClips(c) {
  return c.linkId ? state.clips.filter(x => x.linkId === c.linkId) : [c];
}

export function unlinkSelected() {
  const c = selectedClip();
  if (!c?.linkId) return;
  checkpoint();
  for (const part of linkedClips(c)) {
    delete part.linkId;
    delete part.modelName;
  }
  state.soundSel = null;
  emit();
}

// Calculer les décalages une seule fois au début du geste, même si le bloc
// saisi est un titre qui apparaît au milieu du modèle.
export function clipGroup(c) {
  const parts = linkedClips(c);
  const start = Math.min(...parts.map(x => x.start));
  const end = Math.max(...parts.map(clipEnd));
  const offsets = parts.map(x => x.start - start);
  return {
    parts, start, end,
    moveTo(time) {
      const base = Math.max(0, time);
      parts.forEach((part, i) => { part.start = base + offsets[i]; });
    },
  };
}
export const projectDuration = () => state.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);

export const timelineRows = () => blockRows(state);
// Les musiques, les sons détachés et les titres peuvent dépasser la dernière image.
export function montageStart() {
  return state.clips.reduce((end, clip) => {
    const type = clipType(clip);
    return type === 'video' || type === 'image' ? Math.max(end, clipEnd(clip)) : end;
  }, 0);
}
export const kindFor = (mediaType) => (mediaType === 'audio' ? 'audio' : 'video');

// ---------- historique ----------
const undoStack = [];
const redoStack = [];
// Médias supprimés de la bibliothèque, gardés en mémoire pour qu'« Annuler » puisse les rendre.
const mediaTrash = new Map();
const snapshot = () => JSON.stringify({ clips: state.clips, tracks: state.tracks, markers: state.markers || [], aspect: state.aspect, background: state.background, mediaIds: state.media.map((m) => m.id) });
function restore(json) {
  const { mediaIds, ...s } = JSON.parse(json);
  Object.assign(state, s);
  // un média supprimé depuis revient (on n'en retire jamais : un import n'est pas une étape d'annulation)
  for (const id of mediaIds || []) {
    if (!state.media.some((m) => m.id === id) && mediaTrash.has(id)) state.media.push(mediaTrash.get(id));
  }
  if (!state.clips.some((c) => c.id === state.selectedId)) state.selectedId = null;
}
/** À appeler juste AVANT une modification. */
export function checkpoint() {
  undoStack.push(snapshot());
  redoStack.length = 0;
  // Un plan stabilisé pèse lourd : borner aussi la mémoire, en gardant toujours quelques étapes.
  let size = 0, keep = 0;
  while (keep < undoStack.length && keep < 200) {
    size += undoStack[undoStack.length - 1 - keep].length;
    if (keep >= 5 && size > 32e6) break;
    keep++;
  }
  if (keep < undoStack.length) undoStack.splice(0, undoStack.length - keep);
}
export function undo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot());
  restore(undoStack.pop());
  emit();
}
export function redo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot());
  restore(redoStack.pop());
  emit();
}
export const canUndo = () => undoStack.length > 0;
export function resetHistory() { undoStack.length = 0; redoStack.length = 0; }
export const getHistory = (max = 40) => ({ undo: undoStack.slice(-max), redo: redoStack.slice(-max) });
export function setHistory(h) {
  undoStack.length = 0; redoStack.length = 0;
  undoStack.push(...(h.undo || [])); redoStack.push(...(h.redo || []));
}
export const canRedo = () => redoStack.length > 0;

// ---------- actions ----------
export function addClip(mediaId, trackId, start) {
  if (insertClip(mediaId, trackId, start)) emit();
}

// Un seul rafraîchissement du lecteur et des pistes, en gardant une annulation par clip.
export function appendClips(ids) {
  const count = state.clips.length;
  for (const id of ids) insertClip(id);
  if (state.clips.length !== count) emit();
}

function insertClip(mediaId, trackId, start) {
  const m = state.media.find((x) => x.id === mediaId);
  if (!m) return;
  const kind = kindFor(m.type);
  let track = trackId && trackOf(trackId);
  if (!track || track.kind !== kind) {
    // piste principale : la plus basse des pistes vidéo, ou la première piste audio
    const candidates = state.tracks.filter((t) => t.kind === kind);
    track = kind === 'video' ? candidates[candidates.length - 1] : candidates[0];
  }
  if (start == null) {
    const row = timelineRows().find(r => r.track.id === track.id);
    start = (row?.clips ?? []).reduce((mx, c) => Math.max(mx, clipEnd(c)), 0);
  }
  checkpoint();
  const clip = {
    id: newId('c'), mediaId, track: track.id, start: Math.max(0, start),
    in: 0, out: m.type === 'image' ? 5 : m.duration,
    speed: 1, volume: 1, scale: 1, x: 0, y: 0, opacity: 1,
  };
  state.clips.push(clip);
  state.selectedId = clip.id;
  return true;
}

// Une série de photos est insérée dans l'ordre et s'annule en une seule fois.
export function placePhotos(ids,start,overlay=false){
  const photos=ids.map(id=>state.media.find(m=>m.id===id && m.type==='image' && !m.pending)).filter(Boolean);
  if(!photos.length)return;
  checkpoint();
  const end=start+photos.length*4;
  const occupied=state.clips.filter(c=>c.text==null && !c.audioOnly && c.start<end && clipEnd(c)>start && trackOf(c.track)?.kind==='video');
  const top=Math.min(...occupied.map(c=>state.tracks.indexOf(trackOf(c.track))));
  const free=state.tracks.filter((track,i)=>track.kind==='video' && i<top &&
    !state.clips.some(c=>c.track===track.id && c.start<end && clipEnd(c)>start));
  const track=free.at(-1) || createTrack('video');
  const clips=photos.map((m,i)=>baseClip({mediaId:m.id,track:track.id,start:start+4*i,out:4,
    scale:overlay ? .55 : 1,fit:'contain'}));
  state.clips.push(...clips);
  state.selectedId=clips[0].id;
  state.soundSel=null;
  state.time=start;
  emit();
  return clips;
}

/** Piste vidéo la plus haute qui est libre sur [start, end] ; en crée une si besoin. */
function freeTopVideoTrack(start, end, avoidCaptions = true) {
  for (const t of state.tracks.filter((x) => x.kind === 'video')) {
    const busy = state.clips.some((c) => c.track === t.id && c.start < end && clipEnd(c) > start);
    const hasCaptions = avoidCaptions && state.clips.some((c) => c.track === t.id && c.caption);
    if (!busy && !hasCaptions) return t.id;
  }
  return createTrack('video').id;
}

const baseClip = (extra) => ({
  id: newId('c'), mediaId: null, in: 0, speed: 1, volume: 0, scale: 1, x: 0, y: 0, opacity: 1, ...extra,
});

export function addText(text = 'Ton texte', style = {}, extra = {}) {
  checkpoint();
  const start = state.time;
  const len = extra.out || 3;
  const clip = baseClip({ text, style: JSON.parse(JSON.stringify(style)), words: null, start, out: len, ...extra });
  clip.track = freeTopVideoTrack(start, start + len);
  state.clips.push(clip);
  state.selectedId = clip.id;
  emit();
}

/** Remplace les sous-titres existants par `segments` ({ start, end, words }) sur une piste dédiée. */
export function setCaptions(segments, style, y = 0.3) {
  checkpoint();
  const old = state.clips.find((c) => c.caption);
  state.clips = state.clips.filter((c) => !c.caption);
  let track = old?.track;
  if (!track || !trackOf(track)) {
    track = createTrack('video').id;
  }
  for (const s of segments) {
    state.clips.push(baseClip({
      caption: true, track, start: s.start, out: s.end - s.start, y,
      text: s.words.map((w) => w.text).join(' '), words: s.words, style: { ...style },
    }));
  }
  state.selectedId = null;
  emit();
}

/** Change le texte d'un clip ; garde les timings des mots si possible, sinon les répartit. */
export function setClipText(c, text) {
  c.text = text;
  if (!c.words) return;
  const toks = text.split(/\s+/).filter(Boolean);
  if (toks.length === c.words.length) {
    c.words = c.words.map((w, i) => ({ ...w, text: toks[i] }));
  } else {
    const d = (c.out - c.in) / Math.max(1, toks.length);
    c.words = toks.map((t, i) => ({ text: t, start: c.in + i * d, end: c.in + (i + 1) * d }));
  }
}

// ---------- audio ----------
/** Un seul rush audible par modèle. Les musiques et sons séparés restent indépendants. */
// Son des clips vidéo, y compris le son séparé d'une vidéo. Musiques, bruitages et voix off ne sont pas touchés.
function videoSounds() {
  return state.clips.filter((c) => (c.audioOnly ? !!c.extractedFrom : clipType(c) === 'video') && mediaOf(c)?.hasAudio !== false);
}
/** Vrai si tous les clips vidéo sont muets. */
export function clipSoundsMuted() {
  const clips = videoSounds();
  return clips.length > 0 && clips.every((c) => !c.volume);
}
/** Coupe le son de tous les clips vidéo (renvoie true), ou le rétablit à son niveau précédent (renvoie false). */
export function toggleClipSounds() {
  const clips = videoSounds();
  if (!clipSoundsMuted()) {
    for (const c of clips) if (c.volume) { c.soundBefore = c.volume; c.volume = 0; }
    return true;
  }
  // Rétablir seulement les sons coupés par ce bouton ; s'il n'y en a aucun, tout remettre à 100 %.
  const saved = clips.filter((c) => c.soundBefore > 0);
  for (const c of saved.length ? saved : clips) c.volume = c.soundBefore > 0 ? c.soundBefore : 1;
  for (const c of clips) delete c.soundBefore;
  return false;
}

export function setClipVolume(c, volume) {
  if (volume > 0 && c.frame && !c.audioOnly) {
    for (const other of state.clips) {
      if (other === c || !other.frame || other.audioOnly || !other.volume) continue;
      // Les anciens modèles n'ont pas d'identifiant. Se limiter aux cadres qui se chevauchent.
      if (c.modelId ? other.modelId !== c.modelId :
          other.modelId || other.start >= clipEnd(c) || clipEnd(other) <= c.start) continue;
      other.prevVolume = other.volume;
      other.volume = 0;
    }
  }
  if (volume === 0 && c.volume > 0 && c.frame) c.prevVolume = c.volume;
  c.volume = volume;
}

/** Sépare le son d'un clip vidéo sur une piste audio (le clip vidéo devient muet). */
export function extractAudio(c) {
  if (c.linkId || clipType(c) !== 'video') return;
  checkpoint();
  const end = clipEnd(c);
  let track = state.tracks.find((t) => t.kind === 'audio' &&
    !state.clips.some((o) => o.track === t.id && o.start < end && clipEnd(o) > c.start));
  if (!track) {
    track = createTrack('audio');
  }
  const a = { ...c, id: newId('c'), track: track.id, audioOnly: true, extractedFrom: c.id };
  c.volume = 0;
  state.clips.push(a);
  state.selectedId = a.id;
  emit();
}

const alignedWith = (o,c) => o?.audioOnly && o.extractedFrom === c.id && o.mediaId === c.mediaId &&
  ['start','in','out','speed'].every(k => Math.abs(o[k]-c[k]) < 1e-6);
export function syncedSound(c) {
  return state.clips.find(o => alignedWith(o,c));
}

// Remplacer le clip par ses plages source et recaler la piste en une opération.
export function replaceWithRanges(c, ranges, captions = false) {
  if (c.linkId || !state.clips.includes(c) || !ranges.length ||
      ranges.some(([a,b],i) => !(a >= (i ? ranges[i-1][1] : c.in) && b > a && b <= c.out))) return 0;
  checkpoint();
  const oldEnd = clipEnd(c);
  const sound = syncedSound(c);
  let t = c.start;
  const parts = [];
  function part(src, a, b, i) {
    const piece = { ...structuredClone(src), id: i ? newId('c') : src.id, start: t, in: a, out: b };
    if (i) { piece.trans = piece.animIn = null; piece.fadeIn = 0; }
    if (i < ranges.length-1) { piece.animOut = null; piece.fadeOut = 0; }
    return piece;
  }
  ranges.forEach(([a,b],i) => {
    const p = part(c,a,b,i);
    parts.push(p);
    if (sound) parts.push({ ...part(sound,a,b,i), extractedFrom:p.id });
    t += (b - a) / c.speed;
  });
  const removed = oldEnd - t;
  const remap = time => {
    if (time <= c.start) return time;
    if (time >= oldEnd) return time - removed;
    const src = mediaTimeAt(c,time);
    // Recherche logarithmique par mot, même après plusieurs centaines de coupes.
    let lo = 0, hi = ranges.length;
    while (lo < hi) {
      const mid = (lo+hi) >>> 1;
      if (ranges[mid][1] <= src) lo = mid + 1;
      else hi = mid;
    }
    if (lo === ranges.length) return t;
    return parts[lo*(sound ? 2 : 1)].start + Math.max(0,src-ranges[lo][0])/c.speed;
  };
  if (captions) {
    for (const sub of state.clips.filter(x => x.caption && clipEnd(x) > c.start)) {
      const start = remap(sub.start), end = remap(clipEnd(sub));
      const mapWord = v => sub.in + (remap(sub.start + (v-sub.in)/sub.speed)-start)*sub.speed;
      if (sub.words) sub.words = sub.words.map(w => ({...w,start:mapWord(w.start),end:mapWord(w.end)}));
      sub.start = start;
      sub.out = sub.in + (end-start)*sub.speed;
    }
    state.clips = state.clips.filter(x => !x.caption || clipDuration(x) > 1e-6);
  }
  const shifted = new Set();
  const aligned = new Map(state.clips.filter(o => o.audioOnly && o.extractedFrom).map(o => [o.extractedFrom,o]));
  for (const o of state.clips) {
    if (o === c || o.track !== c.track || o.start < oldEnd - 1e-6 || shifted.has(o)) continue;
    const group = clipGroup(o);
    for (const p of group.parts) {
      const audio = aligned.get(p.id);
      if (alignedWith(audio,p) && audio.track !== c.track) audio.start -= removed;
    }
    group.moveTo(group.start - removed);
    group.parts.forEach(p => shifted.add(p));
  }
  state.clips = state.clips.filter((o) => o !== c && o !== sound).concat(parts);
  state.time = remap(state.time);
  state.selectedId = parts[0]?.id ?? null;
  emit();
  return removed;
}

/** Temps forts d'un clip musique, en temps de la timeline. */
export function beatTimes(c) {
  if (!c.beats) return [];
  return c.beats.filter((b) => b >= c.in && b <= c.out).map((b) => c.start + (b - c.in) / c.speed);
}

/**
 * Recale les clips visuels de la piste principale sur les temps forts de la musique `music`
 * (un changement de plan tous les `every` temps).
 */
export function fitToBeats(music, every = 2) {
  const beats = beatTimes(music);
  const main = state.tracks.filter((t) => t.kind === 'video').at(-1);
  const clips = state.clips.filter((c) => c.track === main.id && c.text == null).sort((a, b) => a.start - b.start);
  if (beats.length < 2 || !clips.length || clips.some(c => c.linkId)) return 0;
  checkpoint();
  let bi = 0;
  let cursor = beats[0];
  for (const c of clips) {
    if (bi >= beats.length - 1) { c.start = cursor; cursor = clipEnd(c); continue; } // plus de temps forts : à la suite
    // Le premier plan démarre avec la musique, sans écran noir avant le premier temps fort.
    const start = !bi && beats[0] - music.start < 1.5 ? music.start : beats[bi];
    const maxDur = (sourceDuration(c) - c.in) / c.speed;
    let nb = Math.min(bi + every, beats.length - 1);
    while (nb > bi + 1 && beats[nb] - start > maxDur) nb--; // clip trop court : moins de temps
    let dur = beats[nb] - start;
    if (dur > maxDur) dur = maxDur;
    c.start = start;
    c.out = c.in + dur * c.speed;
    cursor = start + dur;
    bi = nb;
  }
  emit();
  return clips.length;
}

export function splitSelected() {
  const c = selectedClip();
  const t = state.time;
  if (!c || c.linkId || !(t > c.start + 0.05 && t < clipEnd(c) - 0.05)) return false;
  checkpoint();
  const cut = mediaTimeAt(c, t);
  const right = { ...JSON.parse(JSON.stringify(c)), id: newId('c'), start: t, in: cut };
  if (c.words) right.words = c.words; // tableau partagé : mêmes horodatages
  // l'animation d'entrée reste au début, celle de sortie passe à la fin ; pas de transition à la nouvelle coupe
  right.animIn = null;
  right.trans = null;
  c.animOut = null;
  right.fadeIn = 0;
  c.fadeOut = 0;
  c.out = cut;
  state.clips.push(right);
  state.selectedId = right.id;
  emit();
  return true;
}

/** Colle une copie de `src` (objet clip) à `start`, sur sa piste si elle est libre, sinon sur une piste libre. */
export function pasteClip(src, start) {
  if (src.linkId) return null;
  const copy = { ...JSON.parse(JSON.stringify(src)), id: newId('c'), start: Math.max(0, start) };
  if (src.words) copy.words = src.words;
  if (copy.mediaId && !state.media.some((m) => m.id === copy.mediaId)) return null;
  const len = (copy.out - copy.in) / copy.speed;
  const kind = trackOf(copy.track)?.kind || kindFor(clipType(copy));
  const free = (tid) => !state.clips.some((o) => o.track === tid && o.start < copy.start + len - 1e-6 && clipEnd(o) > copy.start + 1e-6);
  checkpoint();
  if (!trackOf(copy.track) || !free(copy.track)) {
    let t = state.tracks.find((x) => x.kind === kind && free(x.id));
    if (!t) {
      t = createTrack(kind);
    }
    copy.track = t.id;
  }
  copy.caption = src.caption && copy.track === src.track ? src.caption : copy.caption;
  state.clips.push(copy);
  state.selectedId = copy.id;
  emit();
  return copy;
}

/** Remplace le média d'un clip en gardant ses réglages et sa durée (si le nouveau média est assez long). */
export function replaceMedia(c, mediaId) {
  const m = state.media.find((x) => x.id === mediaId);
  if (!m) return;
  checkpoint();
  const len = (c.out - c.in) / c.speed;
  const from = c.in, was = c.speed;
  c.mediaId = mediaId;
  c.in = 0;
  c.stab = null; // la stabilisation était calculée pour l'ancienne vidéo
  if (c.linkId) c.speed = m.type === 'video' && m.duration < len ? m.duration / len : 1;
  c.out = Math.min(m.type === 'image' ? Infinity : m.duration, len * c.speed);
  if (m.type === 'image') { c.speed = 1; c.out = len; }
  // les images clés sont en temps du média : elles gardent leur place dans le plan
  if (c.keys) c.keys = c.keys.map((k) => ({ ...k, t: ((k.t - from) / was) * c.speed }));
  emit();
}

/** Piste vidéo principale : la plus basse des pistes vidéo (celle où arrivent les médias). */
export function mainVideoTrackId() {
  const v = state.tracks.filter((t) => t.kind === 'video');
  return v[v.length - 1]?.id;
}

function mainRushes() {
  const main = mainVideoTrackId();
  const seen = new Set();
  const groups = [];
  for (const c of state.clips) {
    if (c.track !== main || c.audioOnly || (c.text != null && !c.linkId)) continue;
    if (c.linkId && seen.has(c.linkId)) continue;
    if (c.linkId) seen.add(c.linkId);
    groups.push(clipGroup(c));
  }
  return groups.sort((a, b) => a.start - b.start);
}

// À la fin du geste seulement, dans la même opération d'annulation que le rognage.
export function closeFirstTrim(clip, original) {
  if (original.start !== 0 || clip.linkId) return;
  const removed = ((original.out - original.in) - (clip.out - clip.in)) / clip.speed;
  if (removed <= 0) return;
  const rushes = mainRushes();
  if (!rushes.some(g => g.parts.includes(clip)) || rushes.some(g => !g.parts.includes(clip) && g.start === 0)) return;
  const left = clip.start > 0;
  clip.start = 0;
  for (const g of rushes) if (!g.parts.includes(clip)) g.moveTo(g.start - removed);
  if (left) state.time = 0;
  else if (state.time > clipEnd(clip)) state.time = Math.max(clipEnd(clip), state.time - removed);
}

function removeClips(matches) {
  const rushes = mainRushes();
  const before = state.clips.length;
  state.clips = state.clips.filter(c => !matches(c));
  // Décaler tout le bloc restant du même intervalle, y compris si le premier plan
  // était rogné ou séparé du suivant par un espace. Les pistes indépendantes restent en place.
  const firstRemoved = rushes.length > 0 && rushes[0].parts.every(matches);
  let shift = 0, anchored = !firstRemoved;
  for (const clip of rushes) {
    if (clip.parts.every(matches)) {
      if (anchored) shift += clip.end - clip.start;
      continue;
    }
    if (!anchored) {
      shift = clip.start;
      anchored = true;
    }
    if (shift) clip.moveTo(clip.start - shift);
  }
  if (!selectedClip()) state.selectedId = state.soundSel = null;
  state.time = firstRemoved ? 0 : Math.min(state.time, projectDuration());
  return before - state.clips.length;
}

export function deleteSelected() {
  const c = selectedClip();
  if (!c) return;
  checkpoint();
  const selection = new Set(linkedClips(c));
  removeClips(x => selection.has(x));
  emit('remove');
}

// Utilisé dans une opération qui possède déjà son point d'annulation.
export function createTrack(kind, tracks = state.tracks) {
  const prefix = kind === 'video' ? 'V' : 'A';
  let n = 1;
  while (tracks.some(t => t.id === prefix + n)) n++;
  const track = { id: prefix + n, kind };
  if (kind === 'video') tracks.unshift(track);
  else tracks.push(track);
  return track;
}

export function addTrack(kind, { manual = true } = {}) {
  checkpoint();
  const track = createTrack(kind);
  if (manual) track.manual = true;
  emit();
  return track;
}

export function removeTrack(id) {
  if (state.clips.some(c => c.track === id && c.linkId)) return;
  const t = trackOf(id);
  if (!t || state.tracks.filter((x) => x.kind === t.kind).length <= 1) return;
  checkpoint();
  state.tracks = state.tracks.filter((x) => x !== t);
  state.clips = state.clips.filter((c) => c.track !== id);
  if (!selectedClip()) state.selectedId = null;
  emit();
}

// ---------- import ----------
function typeOf(file) {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('audio/')) return 'audio';
  const ext = file.name.split('.').pop().toLowerCase();
  if (['mp4', 'mov', 'webm', 'mkv', 'm4v'].includes(ext)) return 'video';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext)) return 'audio';
  return null;
}

// Attend un événement, avec une limite de temps : sur iOS, un lecteur vidéo peut ne jamais répondre
// (trop de lecteurs actifs à la fois), et l'import restait alors bloqué sans rien afficher.
function once(el, ev, ms = 20000) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('Délai dépassé')), ms);
    el.addEventListener(ev, (e) => { clearTimeout(t); res(e); }, { once: true });
    el.addEventListener('error', () => { clearTimeout(t); rej(new Error('Fichier illisible')); }, { once: true });
  });
}

/** Vrai si l'image dessinée est (presque) entièrement noire : signe d'une image pas encore décodée. */
function looksBlack(g, cv) {
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 4 * 97) { sum += d[i] + d[i + 1] + d[i + 2]; n++; }
  return sum / (n * 3) < 4;
}

/** Libère le lecteur (et le décodeur matériel d'iOS) dès qu'on n'en a plus besoin. */
function release(el) {
  try { el.pause?.(); el.removeAttribute('src'); el.load?.(); } catch {}
}

async function probe(url, type) {
  if (type === 'image') {
    const img = new Image();
    img.src = url;
    await once(img, 'load');
    return { duration: Infinity, width: img.naturalWidth, height: img.naturalHeight, thumb: url };
  }
  const el = document.createElement(type === 'video' ? 'video' : 'audio');
  el.preload = 'auto';
  el.muted = true;
  el.playsInline = true;
  el.src = url;
  try {
    await once(el, 'loadedmetadata');
    let duration = el.duration;
    if (!isFinite(duration)) {
      // certains WebM n'annoncent pas leur durée : on force la lecture jusqu'au bout
      el.currentTime = 1e9;
      await once(el, 'seeked');
      duration = el.duration;
      el.currentTime = 0;
    }
    if (type === 'audio') return { duration, width: 0, height: 0, thumb: null };
    return { duration, width: el.videoWidth, height: el.videoHeight, thumb: null };
  } finally {
    release(el);
  }
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('Délai dépassé')), ms))]);

/** Attend qu'une image soit réellement affichée par la vidéo (ou abandonne après « ms »). */
function nextFrame(el, ms) {
  return new Promise((resolve) => {
    let done = false;
    const end = () => { if (!done) { done = true; resolve(); } };
    if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(end);
    el.addEventListener('timeupdate', end, { once: true });
    setTimeout(end, ms);
  });
}

/**
 * Vignette d'une vidéo, fiable sur iPhone. iOS ne décode souvent aucune image d'une vidéo
 * hors de la page ou jamais lancée : on attache donc un lecteur invisible, on essaie l'image
 * après un déplacement, puis après une courte lecture en muet, puis via createImageBitmap.
 * Chaque étape a une limite de temps ; en cas d'échec, on renvoie null (la carte affiche une icône).
 */
export async function captureThumb(url, duration, width, height) {
  const el = document.createElement('video');
  el.muted = true;
  el.defaultMuted = true;
  el.playsInline = true;
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  el.preload = 'auto';
  el.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;opacity:0.01;pointer-events:none;z-index:-1';
  document.body.appendChild(el);
  el.src = url;
  const cv = document.createElement('canvas');
  cv.height = 180;
  cv.width = Math.round(((width || 16) / (height || 9)) * 180) || 320;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const grab = (src) => {
    try {
      g.drawImage(src, 0, 0, cv.width, cv.height);
      return looksBlack(g, cv) ? null : cv.toDataURL('image/jpeg', 0.7);
    } catch { return null; }
  };
  try {
    if (el.readyState < 2) await once(el, 'loadeddata', 8000).catch(() => {});
    const t = isFinite(duration) && duration > 0 ? Math.min(0.5, duration / 3) : 0;
    if (t > 0) {
      el.currentTime = t;
      await once(el, 'seeked', 5000).catch(() => {});
    }
    // 1) l'image après le déplacement (suffit sur ordinateur)
    let out = el.readyState >= 2 ? grab(el) : null;
    if (out) return out;
    // 2) iOS : une courte lecture en muet force le décodage
    await withTimeout(el.play(), 3000).catch(() => {});
    await nextFrame(el, 1500);
    el.pause();
    out = el.readyState >= 2 ? grab(el) : null;
    if (out) return out;
    // 3) dernier essai : copie de l'image par createImageBitmap
    if (window.createImageBitmap) {
      const bmp = await withTimeout(createImageBitmap(el), 2500).catch(() => null);
      if (bmp) { out = grab(bmp); bmp.close?.(); }
    }
    return out || null;
  } finally {
    release(el);
    el.remove();
  }
}

/** Refait les vignettes manquantes (anciens imports sur iPhone, vignette ratée), une vidéo à la fois. */
const thumbTried = new Set();
let thumbQueue = Promise.resolve();
export function repairThumbs() {
  for (const m of state.media) {
    if (m.type !== 'video' || m.pending || m.thumb || m.missing || thumbTried.has(m.id) || !isPreviewReady(m)) continue;
    thumbTried.add(m.id);
    thumbQueue = thumbQueue.then(async () => {
      const thumb = await captureThumb(m.previewUrl || m.url, m.duration, m.width, m.height).catch(() => null);
      if (thumb && state.media.includes(m)) { m.thumb = thumb; emit('thumbs'); }
    });
  }
}

let saveQueue = Promise.resolve();
export const waitForMediaWrites = () => saveQueue;

/**
 * Importe des fichiers. Chaque fichier apparaît tout de suite dans Médias (carte « Import… »),
 * puis se complète dès que sa durée et sa vignette sont lues. La copie dans le stockage de l'app
 * se fait ensuite en arrière-plan, une à la fois : sur iPhone, elle prend plusieurs secondes par vidéo.
 */
export async function importFiles(files) {
  const ids = [];
  const items = [...files].filter((f) => typeOf(f)).map((file) => {
    const media = { id: newId('m'), name: file.name, type: typeOf(file), url: URL.createObjectURL(file), duration: NaN, width: 0, height: 0, thumb: null, pending: true };
    state.media.push(media);
    return { media, file };
  });
  if (items.length) emit('media');
  for (const { media, file } of items) {
    try {
      Object.assign(media, await probe(media.url, media.type));
      if (media.type === 'video') media.thumb = await captureThumb(media.url, media.duration, media.width, media.height).catch(() => null);
      delete media.pending;
      ids.push(media.id);
      saveQueue = saveQueue.then(() => mediaHook?.(media, file));
    } catch (e) {
      URL.revokeObjectURL(media.url);
      state.media = state.media.filter((m) => m !== media);
      toast(`Ce fichier ne peut pas être lu : « ${file.name} ». Essaie un fichier MP4, MOV, JPG, PNG ou MP3.`, 'error');
    }
    emit('media');
  }
  return ids;
}

/**
 * Import par le module natif de l'app iOS (sans conversion, vignette immédiate), puis copie de travail
 * 720p en arrière-plan pour un aperçu fluide. L'original (souvent 4K 60 i/s) ne sert qu'à l'export.
 */
export async function importNative(pick) {
  let placeholders = [];
  let items;
  try {
    items = await pick((count) => {
      placeholders = Array.from({ length: count }, (_, i) => ({ id: newId('m'), name: `Import ${i + 1}…`, type: 'video', url: '', duration: NaN, thumb: null, pending: true }));
      state.media.push(...placeholders);
      emit('media');
    });
  } finally {
    state.media = state.media.filter((m) => !placeholders.includes(m));
    if (!items) emit('media');
  }
  const ids = [];
  for (const it of items) {
    const media = {
      id: newId('m'), name: it.name, type: it.type, url: it.url, native: true,
      file: it.path.split('/').pop(),
      duration: it.type === 'image' ? Infinity : it.duration,
      width: it.width, height: it.height, fps: it.fps, hasAudio: it.hasAudio,
      thumb: it.type === 'image' ? it.url : it.thumb || null,
    };
    state.media.push(media);
    ids.push(media.id);
  }
  emit('media');
  for (const id of ids) queueProxy(state.media.find((m) => m.id === id));
  return ids;
}

// Le format 2 reste valide pour les vidéos à 30 i/s. Seules les copies
// d'anciens rushs rapides doivent être mises à niveau.
const proxyVersion = m => proxyRate(m) === 60 ? 3 : 2;
let proxyChain = Promise.resolve();
let proxyMaker = null;
const proxyWaiters = new WeakMap(); // une instance par ouverture de projet

/**
 * Vrai si l'aperçu peut lire ce média sans toucher à l'original lourd (4K de l'iPhone).
 * Média natif : seulement quand sa copie de travail est prête (ou inutile, ou impossible).
 */
// Copie de travail en échec : on n'utilise JAMAIS l'original lourd pour l'aperçu (vignette fixe à la place).
export const isPreviewReady = (m) => !m || !m.native || m.type !== 'video' || !!m.previewUrl || m.proxyState === 'done';
const proxySettled = (m) => isPreviewReady(m) || m.proxyState === 'failed';

/**
 * Adresse du son d'un média pour l'onde et le mixage : jamais l'original lourd d'une vidéo native.
 * Copie de travail, sinon son extrait (.m4a), sinon l'original s'il est déjà léger (copie jugée inutile).
 */
export function audioUrlOf(m) {
  if (!m) return null;
  if (!m.native || m.type !== 'video') return m.url;
  if (m.previewUrl) return m.previewUrl;
  if (m.audioUrl) return m.audioUrl;
  return m.proxyState === 'done' ? m.url : null;
}

/** Attend que la copie de travail d'un média natif soit prête (immédiat pour les autres médias). */
export function waitPreview(m) {
  if (proxySettled(m)) return Promise.resolve();
  return new Promise((resolve) => {
    if (!proxyWaiters.has(m)) proxyWaiters.set(m, []);
    proxyWaiters.get(m).push(resolve);
  });
}
let audioExtractor = null;
/** Fournit les fonctions natives : copie de travail, et extraction du son seul (branchées par main.js, app iOS). */
export const setProxyMaker = (fn, extractAudioFn = null) => { proxyMaker = fn; audioExtractor = extractAudioFn; };
/** Met en file la copie de travail d'une vidéo native (une à la fois). */
/**
 * Vrai si la vue web sait réellement décoder l'IMAGE de cette vidéo (pas seulement son son).
 * Certaines copies (source HDR ou exotique) sont lisibles par iOS mais pas par la vue web : image noire, err:3.
 */
export function canDecodeVideo(url, ms = 5000) {
  // Verdict prudent : une copie n'est déclarée illisible que sur une VRAIE erreur (événement « error », ou
  // aucune piste image reconnue). Un simple délai ne prouve rien : sur iPhone, un lecteur de test presque
  // invisible peut ne jamais décoder d'image, et rejeter une bonne copie la faisait refaire en boucle.
  return new Promise((resolve) => {
    const el = document.createElement('video');
    el.muted = true;
    el.defaultMuted = true;
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.preload = 'auto';
    el.style.cssText = 'position:fixed;left:0;top:0;width:64px;height:64px;opacity:0.01;pointer-events:none;z-index:-1';
    document.body.appendChild(el);
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      release(el);
      el.remove();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(true), ms); // pas de verdict : on fait confiance à la copie
    el.addEventListener('error', () => finish(false));
    el.addEventListener('loadedmetadata', () => {
      if (!el.videoWidth) { finish(false); return; } // le fichier est lu comme « son seul » : image indécodable
      // piste image reconnue : on laisse un court instant à une éventuelle erreur de décodage pour se manifester
      setTimeout(() => finish(!el.error), 1200);
    });
    el.addEventListener('loadeddata', () => { if (el.videoWidth > 0) finish(true); });
    el.src = url;
    el.play().catch(() => {});
  });
}

/**
 * Met en file la copie de travail d'une vidéo native (une à la fois), et la VÉRIFIE : si la vue web ne sait pas
 * en décoder l'image, on redemande au natif une autre méthode (jusqu'à 3). Une copie déjà présente mais jamais
 * vérifiée (projet d'une version précédente) est contrôlée et refaite si besoin.
 */
export function queueProxy(m, notify = true) {
  if (!proxyMaker || !m || !m.native || m.type !== 'video' || m.proxyState) return;
  // Copie faite par une ancienne version (images clés espacées : défilement lent) : refaite une fois, au nouveau format.
  const fps = proxyRate(m);
  const stale = !!m.previewUrl && m.proxyV !== proxyVersion(m);
  const upgrade = stale && fps === 60;
  if (upgrade) m.proxyFps = 30;
  if (m.proxyOk && !stale && (!m.proxyFile || m.previewUrl)) {
    // déjà vérifiée lors d'une session précédente (copie valide, ou original assez léger)
    if (!m.previewUrl) m.proxyState = 'done';
    return;
  }
  if (stale && !upgrade) { m.previewUrl = undefined; m.proxyFile = undefined; m.proxyOk = false; }
  const recheck = !!m.previewUrl && !upgrade;
  m.proxyState = recheck ? 'checking' : 'making';
  m.proxyPct = 0;
  const onProgress = (p) => {
    const pct = Math.round(p * 100);
    if (pct !== m.proxyPct) { m.proxyPct = pct; if (state.media.includes(m)) emit('proxy', m); }
  };
  if (notify) emit('media');
  proxyChain = proxyChain.then(async () => {
    try {
      let ok = recheck ? await canDecodeVideo(m.previewUrl) : false;
      if (recheck && !ok) { m.previewUrl = undefined; m.proxyFile = undefined; m.proxyState = 'making'; emit('thumbs'); }
      let start = 0;
      let force = recheck || (stale && !upgrade);
      const tried = [];
      while (!ok && start < 4) {
        let r = await proxyMaker(m, { startAttempt: start, force, onProgress, fps });
        if (!r) {
          // copie jugée inutile (original déjà léger) : encore faut-il que la vue web sache le lire
          if (await canDecodeVideo(m.url)) {
            m.previewUrl = undefined;
            m.proxyFile = undefined;
            m.proxyFps = fps;
            ok = true;
            break;
          }
          r = await proxyMaker(m, { startAttempt: start, force: true, onProgress, fps });
          if (!r) break;
        }
        if (await canDecodeVideo(r.url)) {
          m.previewUrl = r.url;
          m.proxyFile = r.path.split('/').pop();
          m.proxyFps = r.fps || fps;
          ok = true;
          break;
        }
        tried.push(r.attempt || start + 1);
        start = r.attempt || start + 1; // méthode suivante
        force = true;
      }
      if (!ok) throw new Error(`image illisible dans l'app (méthodes essayées : ${tried.join(', ') || 'aucune'})`);
      m.proxyOk = true;
      m.proxyV = proxyVersion(m);
      m.proxyError = undefined;
      m.proxyState = 'done';
    } catch (e) {
      console.warn('Copie de travail impossible', e);
      if (upgrade && m.previewUrl) {
        // Garder le fichier précédent si l'iPhone ne peut pas produire la nouvelle copie.
        m.proxyState = 'done';
        m.proxyError = 'Aperçu conservé à 30 i/s';
      } else {
        m.previewUrl = undefined;
        m.proxyFile = undefined;
        m.proxyState = 'failed';
        m.proxyError = String(e?.message || e).slice(0, 160);
        // l'onde et le mixage utiliseront le son seul, bien plus léger que la vidéo d'origine
        if (audioExtractor && !m.audioUrl) {
          try {
            const a = await audioExtractor(m);
            if (a?.url) { m.audioUrl = a.url; m.audioFile = a.path.split('/').pop(); }
          } catch (err) { console.warn('Son seul impossible', err); }
        }
      }
    }
    for (const resolve of proxyWaiters.get(m) || []) resolve();
    proxyWaiters.delete(m);
    if (state.media.includes(m)) emit('previewReady', { upgrade });
  });
}

/** L'aperçu signale qu'une copie ne se lit pas (erreur de décodage) : on la revérifie et on la refait, une fois. */
export function repairProxy(m) {
  if (!m || !m.native || m.type !== 'video' || m.proxyState === 'making' || m.proxyState === 'checking') return;
  if ((m.repairs || 0) >= 1) return;
  m.repairs = (m.repairs || 0) + 1;
  m.proxyOk = false;
  m.proxyState = undefined;
  queueProxy(m);
}
/** Adresse à utiliser pour l'aperçu et les analyses : la copie de travail si elle existe. */
export const previewUrlOf = (m) => m.previewUrl || m.url;

/** Retire un média de la bibliothèque, avec les clips qui l'utilisent. Annulable. */
export function deleteMedia(id) {
  if (state.clips.some(c => c.mediaId === id && c.linkId)) return 0;
  const m = state.media.find((x) => x.id === id);
  if (!m || m.pending) return 0;
  checkpoint();
  const removed = removeClips(c => c.mediaId === id);
  state.media = state.media.filter((x) => x.id !== id);
  mediaTrash.set(id, m);
  emit('remove');
  return removed;
}
