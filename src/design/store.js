// Enregistrement des designs (mode Image) dans la même base que les projets vidéo :
// ils apparaissent dans « Mes projets », se dupliquent, se renomment et se suppriment comme eux.
import { getRecord, putRecord, saveBlob, getBlob } from '../storage.js';
import { newId } from '../state.js';
import { usedMedia, nearestAspect } from './model.js';

export { nearestAspect };

export async function saveDesign(rec, design, thumb) {
  const keep = usedMedia(design);
  design.media = design.media.filter((m) => keep.has(m.id));
  const old = await getRecord(rec.id);
  const now = Date.now();
  await putRecord({
    id: rec.id, name: rec.name, template: !!rec.template, createdAt: old?.createdAt || now, updatedAt: now,
    thumb: thumb ?? old?.thumb ?? null,
    // champs vidéo vides : les fonctions communes (liste, suppression des fichiers orphelins) restent valables
    data: { kind: 'design', aspect: nearestAspect(design.w, design.h), clips: [], tracks: [], media: design.media.map((m) => ({ id: m.id })), design },
  });
}
export async function loadDesign(id) {
  const rec = await getRecord(id);
  if (!rec || rec.data?.kind !== 'design') throw new Error('Design introuvable');
  return { rec: { id: rec.id, name: rec.name, template: !!rec.template }, design: rec.data.design };
}
export const newDesignId = () => newId('d');

/** Enregistre une photo importée et renvoie son entrée de média ({ id, name, w, h }). */
export async function storeImage(blob, name = 'Photo') {
  const id = newId('m');
  await saveBlob(id, blob);
  const size = await imageSize(blob);
  return { id, name, w: size.w, h: size.h, type: blob.type };
}
async function imageSize(blob) {
  if (globalThis.createImageBitmap) {
    try { const b = await createImageBitmap(blob); const s = { w: b.width, h: b.height }; b.close?.(); return s; } catch { /* SVG : voir ci-dessous */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { w: img.naturalWidth || 1000, h: img.naturalHeight || 1000 };
  } finally { URL.revokeObjectURL(url); }
}
const urls = new Map();
/** Adresse temporaire du fichier d'un média (gardée tant que l'onglet est ouvert). */
export async function mediaUrl(m) {
  if (urls.has(m.id)) return urls.get(m.id);
  const blob = await getBlob(m.id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urls.set(m.id, url);
  return url;
}
export const mediaBlob = (m) => getBlob(m.id);
