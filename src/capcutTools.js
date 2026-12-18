// Outils de montage du navigateur et de Windows : figer l'image, exporter l'image affichée,
// marqueurs au clavier. La logique du montage est dans capcut.js (partagée avec l'iPhone).
import { state, selectedClip, clipType, clipEnd, mediaOf, importFiles, emit } from './state.js';
import { insertFreeze, sourceTimeAt, toggleMarker, nextMarker } from './capcut.js';
import { toast } from './ui.js';
import { deliverFile, haptic } from './native.js';
import * as player from './player.js';

/** Image de la source vidéo au temps `t` (secondes dans le fichier), en PNG pleine définition (4K au plus). */
export async function grabFrame(media, t) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
  v.src = media.url || media.previewUrl;
  await new Promise((ok, ko) => { v.onloadeddata = ok; v.onerror = () => ko(Error('Vidéo illisible')); });
  await new Promise((ok) => { v.onseeked = ok; v.currentTime = Math.min(Math.max(0, t), Math.max(0, v.duration - 0.04)); });
  const k = Math.min(1, 3840 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  v.removeAttribute('src'); v.load();
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(Error('Image impossible'))), 'image/png'));
}

/** Plan vidéo concerné : la sélection, sinon le plan visible sous la tête de lecture (piste du bas d'abord). */
function clipUnderPlayhead() {
  const sel = selectedClip();
  if (sel && clipType(sel) === 'video') return sel;
  const t = state.time;
  const order = state.tracks.filter((tr) => tr.kind === 'video').map((tr) => tr.id).reverse();
  for (const id of order) {
    const c = state.clips.find((x) => x.track === id && clipType(x) === 'video' && t >= x.start && t < clipEnd(x));
    if (c) return c;
  }
  return null;
}

let freezing = false;
/** Fige l'image au curseur pendant 3 s (le plan est coupé, la suite décalée). */
export async function freezeFrame(dur = 3) {
  if (freezing) return;
  const c = clipUnderPlayhead();
  if (!c) { toast('Place le curseur sur une vidéo pour figer son image.'); return; }
  freezing = true;
  player.pause();
  try {
    const m = mediaOf(c);
    const blob = await grabFrame(m, sourceTimeAt(c, state.time));
    const name = `${(m.name || 'Vidéo').replace(/\.[^.]+$/, '')} — image figée.png`;
    const [id] = await importFiles([new File([blob], name, { type: 'image/png' })]);
    const media = state.media.find((x) => x.id === id);
    if (!media) throw Error('Import de l’image impossible');
    insertFreeze(c, state.time, media, dur);
    haptic('medium');
    toast(`Image figée ${dur} s ajoutée`);
  } catch (e) {
    console.warn(e);
    toast(`Image figée impossible : ${e.message}`, 'error');
  } finally { freezing = false; }
}

/** Enregistre l'image affichée dans l'aperçu (avec textes, effets et calques) en PNG. */
export async function exportStill() {
  player.pause();
  const canvas = player.canvasEl();
  if (!canvas) return;
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) { toast('Capture impossible', 'error'); return; }
  const s = Math.floor(state.time), name = `image-${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s.png`;
  await deliverFile(blob, name);
}

export function marker() {
  const added = toggleMarker(state.time);
  haptic('light');
  toast(added ? 'Marqueur ajouté (M pour en poser, Alt + ← → pour y aller)' : 'Marqueur retiré');
}
export function jumpMarker(dir) {
  const m = nextMarker(state.time, dir);
  if (m) player.seek(m.t);
  else toast(dir > 0 ? 'Aucun marqueur après le curseur' : 'Aucun marqueur avant le curseur');
  emit('time');
}
