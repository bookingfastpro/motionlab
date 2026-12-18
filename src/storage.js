// Sauvegarde des projets dans le navigateur (IndexedDB) : projets, modèles et fichiers médias.
import { deliverFile, mediaFileUrl } from './native.js';
import { avatar } from './elements.js';
import { projectFonts } from './fontLibrary.js';
import { toast } from './ui.js';
import { state, newId, emit, resetHistory, setMediaHook, getHistory, setHistory } from './state.js';

const DB_NAME = 'studio';
let dbp = null;
function db() {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore('projects', { keyPath: 'id' });
      d.createObjectStore('blobs', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Stockage du navigateur indisponible ou plein'));
  });
}
const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

// ---------- fichiers médias ----------
export const saveBlob = (id, blob) => tx('blobs', 'readwrite', (s) => { s.put({ id, blob }); });
export const getBlob = (id) => tx('blobs', 'readonly', (s) => req(s.get(id))).then((r) => r?.blob || null);
// Miniatures audio régénérables, séparées des données du projet et de ses exports.
const wavePrefix = 'wave-v1:';
export const waveStore = {
  read: id => getBlob(wavePrefix + id),
  write: (id, value) => saveBlob(wavePrefix + id, value),
};
setMediaHook((media, file) => saveBlob(media.id, file).catch((e) => console.warn('Média non sauvegardé', e)));

// ---------- projet courant ----------
export const current = { id: null, name: 'Projet sans titre', template: false };
const PROJECT_FIELDS = ['aspect', 'background', 'tracks', 'clips', 'markers'];

function serialize() {
  const data = Object.fromEntries(PROJECT_FIELDS.map((k) => [k, state[k]]));
  // adresses temporaires (blob:, fichiers natifs) non enregistrées : elles sont recréées à l'ouverture
  data.media = state.media.filter((m) => !m.pending).map(({ url, previewUrl, audioUrl, proxyState, proxyError, proxyPct, origFail, repairs, ...m }) => ({ ...m, thumb: m.native && m.type === 'image' ? null : m.thumb, duration: isFinite(m.duration) ? m.duration : null }));
  data.pps = state.pps;
  return JSON.parse(JSON.stringify(data));
}

const thumbImgs = new Map(); // vignettes des médias déjà chargées (pour la miniature du projet)
function mediaImage(url) {
  if (!url) return null;
  let img = thumbImgs.get(url);
  if (!img) { img = new Image(); img.src = url; thumbImgs.set(url, img); }
  return img.complete && img.naturalWidth ? img : null;
}

/** Miniature du projet (fenêtre « Mes projets »), au format du projet. */
function thumbnail() {
  const src = document.getElementById('canvas');
  if (!src || !src.width) return null;
  const c = document.createElement('canvas');
  const k = 360 / Math.max(src.width, src.height);
  c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  const g = c.getContext('2d');
  if (document.body.classList.contains('direct-video')) {
    // app iOS : les vidéos sont affichées hors du canvas (transparent) ; on part de la vignette du clip affiché
    g.fillStyle = state.background || '#000';
    g.fillRect(0, 0, c.width, c.height);
    const vis = state.clips.filter((x) => x.text == null && !x.audioOnly);
    const clip = vis.find((x) => state.time >= x.start && state.time < x.start + (x.out - x.in) / x.speed) || vis.sort((a, b) => a.start - b.start)[0];
    const m = clip && state.media.find((x) => x.id === clip.mediaId);
    const img = m && m.type !== 'audio' ? mediaImage(m.thumb) : null;
    if (img) {
      const f = (clip.fit === 'cover' ? Math.max : Math.min)(c.width / img.naturalWidth, c.height / img.naturalHeight);
      const w = img.naturalWidth * f, h = img.naturalHeight * f;
      g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
    }
  }
  g.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}

export async function saveNow() {
  if (!current.id) return;
  const now = Date.now();
  if (deletedIds.has(current.id)) return; // projet supprimé : on ne le recrée pas
  const old = await tx('projects', 'readonly', (s) => req(s.get(current.id)));
  const rec = {
    id: current.id, name: current.name, template: current.template,
    createdAt: old?.createdAt || now, updatedAt: now, thumb: thumbnail(), data: serialize(),
  };
  await tx('projects', 'readwrite', (s) => { s.put(rec); });
  localStorage.setItem('studio.last', current.id);
  saveHistory();
  setSaved(true);
}

let timer = null;
let savedListener = null;
export const onSaved = (fn) => { savedListener = fn; };
function setSaved(v) { savedListener?.(v); }
/** Sauvegarde automatique, une seconde après la dernière modification. */
export function scheduleSave() {
  setSaved(false);
  clearTimeout(timer);
  timer = setTimeout(() => saveNow().catch((e) => { console.error(e); toast(`Sauvegarde impossible : ${e.message}`, 'error'); }), 1000);
}

// ---------- liste des projets ----------
export const listProjects = () => tx('projects', 'readonly', (s) => req(s.getAll()))
  .then((all) => all.map(({ data, ...meta }) => ({
    ...meta, kind: data.kind || 'video', aspect: data.aspect || '9:16', clips: data.clips.length,
    duration: data.clips.reduce((m, c) => Math.max(m, c.start + (c.out - c.in) / c.speed), 0),
    // designs (mode Image) : taille et nombre de pages pour la carte de l'accueil
    ...(data.kind === 'design' ? { w: data.design.w, h: data.design.h, pages: data.design.pages.length,
      layers: data.design.pages.reduce((n, pg) => n + pg.layers.length, 0) } : {}),
  }))
    .sort((a, b) => b.updatedAt - a.updatedAt));
/** Enregistrement brut d'un projet (vidéo ou design), pour le mode Image. */
export const getRecord = (id) => tx('projects', 'readonly', (s) => req(s.get(id)));
export const putRecord = (rec) => tx('projects', 'readwrite', (s) => { s.put(rec); });

let resetPlayer = () => {};
export const setPlayerReset = (fn) => { resetPlayer = fn; };

/** Charge les données d'un projet dans l'éditeur (médias recréés depuis le stockage). */
async function applyData(data) {
  const fontsReady=projectFonts(data.clips);
  for (const m of state.media) URL.revokeObjectURL(m.url);
  resetPlayer();
  thumbImgs.clear();
  const media = [];
  for (const m of data.media) {
    if (m.native) {
      // média importé par l'app iOS : fichier dans le dossier de l'app, copie de travail à côté
      const url = (await mediaFileUrl(m.file).catch(() => null)) || '';
      const previewUrl = m.proxyFile ? (await mediaFileUrl(m.proxyFile).catch(() => null)) || undefined : undefined;
      const audioUrl = m.audioFile ? (await mediaFileUrl(m.audioFile).catch(() => null)) || undefined : undefined;
      media.push({ ...m, duration: m.duration ?? Infinity, url, previewUrl, audioUrl, thumb: m.type === 'image' ? url : m.thumb, missing: !url });
      continue;
    }
    const blob = await getBlob(m.id);
    const url = blob ? URL.createObjectURL(blob) : '';
    // la miniature d'une photo est son adresse temporaire : on la recrée avec le fichier
    media.push({ ...m, duration: m.duration ?? Infinity, url, thumb: m.type === 'image' ? url : m.thumb, missing: !blob });
  }
  // ancien ajustement auto (écrit dans l'onglet Couleur) : on le range dans son propre réglage
  await Promise.all([...new Set(data.clips.map(c=>c.style?.avatar).filter(Boolean))]
    .map(src=>avatar(src)?.decode().catch(()=>{})));
  for (const c of data.clips) {
    if (c.quality?.wb && !c.quality.auto) {
      const col = c.color || {};
      c.quality.auto = { on: true, amount: 100, brightness: col.brightness || 0, contrast: col.contrast || 0, saturation: col.saturation || 0, wb: c.quality.wb };
      delete c.quality.wb;
      for (const k of ['brightness', 'contrast', 'saturation', 'temperature', 'tint']) delete col[k];
    }
  }
  await fontsReady;
  Object.assign(state, {
    aspect: data.aspect, background: data.background, tracks: data.tracks, clips: data.clips, markers: data.markers || [],
    media, pps: data.pps || 60, time: 0, playing: false, selectedId: null, soundSel: null,
  });
  resetHistory();
  emit('media');
  emit();
}

/** L'historique d'annulation survit au rechargement de la page (dans cet onglet du navigateur). */
function saveHistory() {
  if (!current.id) return;
  try { sessionStorage.setItem(`ml.hist.${current.id}`, JSON.stringify(getHistory(40))); } catch { /* place insuffisante : tant pis */ }
}
function restoreHistory() {
  try {
    const h = JSON.parse(sessionStorage.getItem(`ml.hist.${current.id}`) || 'null');
    if (h) setHistory(h);
  } catch { /* ignore */ }
}
window.addEventListener('pagehide', saveHistory);

export async function openProject(id) {
  if (current.id) await saveNow();
  const rec = await tx('projects', 'readonly', (s) => req(s.get(id)));
  if (!rec) throw new Error('Projet introuvable');
  Object.assign(current, { id: rec.id, name: rec.name, template: !!rec.template });
  await applyData(rec.data);
  restoreHistory();
  emit('history');
  localStorage.setItem('studio.last', id);
  setSaved(true);
}

const EMPTY = {
  aspect: '9:16', background: '#000000', media: [], clips: [], pps: 60,
  tracks: [{ id: 'V2', kind: 'video' }, { id: 'V1', kind: 'video' }, { id: 'A1', kind: 'audio' }],
};

export async function newProject(name = 'Projet sans titre') {
  if (current.id) await saveNow();
  Object.assign(current, { id: newId('p'), name, template: false });
  await applyData(JSON.parse(JSON.stringify(EMPTY)));
  await saveNow();
}

/** Copie d'un projet (les fichiers médias sont partagés, pas dupliqués). Retourne l'id de la copie. */
export async function duplicateProject(id, { name, template = false } = {}) {
  if (id === current.id) await saveNow();
  const rec = await tx('projects', 'readonly', (s) => req(s.get(id)));
  const copy = { ...rec, id: newId('p'), name: name || `${rec.name} (copie)`, template, createdAt: Date.now(), updatedAt: Date.now() };
  await tx('projects', 'readwrite', (s) => { s.put(copy); });
  return copy.id;
}

export async function renameProject(id, name) {
  if (id === current.id) { current.name = name; await saveNow(); return; }
  const rec = await tx('projects', 'readonly', (s) => req(s.get(id)));
  rec.name = name;
  await tx('projects', 'readwrite', (s) => { s.put(rec); });
}

/** Supprime un projet et les fichiers médias que plus aucun projet n'utilise. */
const deletedIds = new Set();
export async function deleteProject(id) {
  deletedIds.add(id);
  // projet ouvert supprimé : il ne doit plus jamais être réenregistré (sinon il réapparaît à l'ouverture d'un autre)
  if (current.id === id) {
    clearTimeout(timer);
    current.id = null;
  }
  await tx('projects', 'readwrite', (s) => { s.delete(id); });
  const all = await tx('projects', 'readonly', (s) => req(s.getAll()));
  const used = new Set(all.flatMap((p) => p.data.media.map((m) => m.id)));
  if (current.id && current.id !== id) for (const m of state.media) used.add(m.id);
  const keys = await tx('blobs', 'readonly', (s) => req(s.getAllKeys()));
  const orphans = keys.filter(k => !used.has(typeof k === 'string' && k.startsWith(wavePrefix) ? k.slice(wavePrefix.length) : k));
  if (orphans.length) await tx('blobs', 'readwrite', (s) => { orphans.forEach((k) => s.delete(k)); });
}

/** Au démarrage : rouvre le dernier projet, sinon en crée un. */
export async function boot() {
  const last = localStorage.getItem('studio.last');
  const list = await listProjects();
  // les designs (mode Image) s'ouvrent depuis l'accueil, jamais dans l'éditeur vidéo
  const videos = list.filter((p) => p.kind !== 'design');
  const target = videos.find((p) => p.id === last && !p.template) || videos.find((p) => !p.template);
  if (target) await openProject(target.id);
  else await newProject();
}

// ---------- fichier projet (.motionlab) : tout le projet + ses médias en un seul fichier ----------
const MAGIC = 'STUDIO1\n';

export async function exportProjectFile() {
  await saveNow();
  const data = serialize();
  const blobs = [];
  const files = [];
  for (const m of data.media) {
    // média natif (app iOS) : pas dans la base, on lit le fichier d'origine
    const live = state.media.find((x) => x.id === m.id);
    const b = (await getBlob(m.id)) || (m.native && live?.url ? await fetch(live.url).then((r) => r.blob()).catch(() => null) : null);
    if (!b) continue;
    files.push({ id: m.id, size: b.size, type: b.type });
    blobs.push(b);
  }
  const header = new TextEncoder().encode(JSON.stringify({ name: current.name, data, files }));
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, header.length, true);
  const out = new Blob([MAGIC, len, header, ...blobs], { type: 'application/octet-stream' });
  // navigateur : téléchargement ; app iOS : feuille Partager (Fichiers, AirDrop, iCloud…)
  await deliverFile(out, `${current.name.replace(/[\\/:*?"<>|]/g, '_') || 'projet'}.motionlab`);
  return out;
}

export async function importProjectFile(file) {
  const magic = await file.slice(0, MAGIC.length).text();
  if (magic !== MAGIC) throw new Error("Ce fichier n'est pas un projet MotionLab (.motionlab)");
  const hlen = new DataView(await file.slice(MAGIC.length, MAGIC.length + 4).arrayBuffer()).getUint32(0, true);
  const start = MAGIC.length + 4;
  const { name, data, files } = JSON.parse(await file.slice(start, start + hlen).text());
  // nouveaux identifiants de médias pour ne jamais écraser ceux d'un autre projet
  const remap = new Map(data.media.map((m) => [m.id, newId('m')]));
  let off = start + hlen;
  for (const f of files) {
    await saveBlob(remap.get(f.id), file.slice(off, off + f.size, f.type));
    off += f.size;
  }
  // les médias du fichier sont désormais dans la base : on oublie leur ancien emplacement natif
  data.media = data.media.map(({ native, file: f0, proxyFile, ...m }) => ({ ...m, id: remap.get(m.id) }));
  data.clips = data.clips.map((c) => (c.mediaId ? { ...c, mediaId: remap.get(c.mediaId) } : c));
  const id = newId('p');
  await tx('projects', 'readwrite', (s) => {
    s.put({ id, name: `${name} (importé)`, template: false, createdAt: Date.now(), updatedAt: Date.now(), thumb: null, data });
  });
  await openProject(id);
}

/** Place utilisée par le site dans le navigateur. */
export async function usage() {
  if (!navigator.storage?.estimate) return null;
  const { usage: u, quota } = await navigator.storage.estimate();
  return { used: u, quota };
}
export const persist = () => navigator.storage?.persist?.();
