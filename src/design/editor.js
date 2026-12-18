// Éditeur du mode Image (façon Canva) : plan de travail, sélection, poignées, aimantation, texte en place,
// presse-papiers, raccourcis, historique et enregistrement. Les panneaux et la barre contextuelle sont
// dans panels.js et toolbar.js ; ils agissent sur le design par l'objet `E` exposé ici.
import './design.css';
import {
  History, bounds, unionBounds, hitLayer, layersInRect, snapMove, snapAngle, toLocal, addLayer, removeLayers,
  duplicateLayers, reorder, align, group, ungroup, resizeLayer, imageLayer, textLayer, layerById, uid, sizeLabel,
} from './model.js';
import { renderPage, loadImages, ensureFonts, textHeight, fontOf, pageCanvas } from './render.js';
import { saveDesign, loadDesign, storeImage, mediaUrl } from './store.js';
import { toast } from '../ui.js';
import { ICONS } from './icons.js';
import { buildToolbar } from './toolbar.js';
import { openPanel as showPanel, PANELS } from './panels.js';
import { showMenu, closeMenu, selectionItems, pageItems, fileItems, openGrid, present } from './chrome.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const clone = (v) => JSON.parse(JSON.stringify(v));

/** État de l'éditeur ouvert (un seul design à la fois). */
const S = {
  rec: null, d: null, page: 0, sel: [], hist: new History(), images: new Map(),
  zoom: 0, scale: 1, panel: null, tool: null, editing: null, guides: [], marquee: null, onClose: null,
};
let root = null, canvas = null, overlay = null, viewport = null, wrap = null, editBox = null;
let saveTimer = 0, renderFrame = 0;

// ---------- API pour les panneaux et la barre contextuelle ----------
export const E = {
  get d() { return S.d; },
  get page() { return S.d.pages[S.page]; },
  get pageIndex() { return S.page; },
  get sel() { return S.sel; },
  get selected() { return S.sel.map((id) => layerById(E.page, id)).filter(Boolean); },
  get images() { return S.images; },
  get rec() { return S.rec; },
  get tool() { return S.tool; },
  get onCloseHook() { return S.onClose; },
  set tool(t) { S.tool = t; root?.classList.toggle('drawing', !!t); },
  select(ids) { S.sel = [...ids]; refreshChrome(); },
  /** Modifie le design avec une étape d'annulation, puis redessine et enregistre. */
  change(fn, { history = true, chrome = true } = {}) {
    if (history) S.hist.push(S.d);
    const r = fn(S.d, E.page);
    afterChange(chrome);
    return r;
  },
  /** Réglage continu (curseur) : une seule étape d'annulation au début du geste. */
  live(fn) {
    if (!liveOpen) { S.hist.push(S.d); liveOpen = true; }
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { liveOpen = false; }, 600);
    fn(S.d, E.page);
    afterChange(false);
  },
  render: () => requestRender(),
  refresh: () => refreshChrome(),
  setPage(i) { finishEdit(); S.page = Math.max(0, Math.min(S.d.pages.length - 1, i)); S.sel = []; refreshChrome(); requestRender(); },
  openPanel: (name, opts) => openPanel(name, opts),
  addLayer(l, { select = true } = {}) {
    // pas d'empilement exact : un nouvel élément posé au même endroit qu'un autre est décalé en diagonale
    const step = Math.round(Math.min(S.d.w, S.d.h) * 0.04);
    for (let n = 0; n < 12 && E.page.layers.some((o) => Math.abs(o.x - l.x) < 2 && Math.abs(o.y - l.y) < 2); n++) { l.x += step; l.y += step; }
    E.change((d, p) => addLayer(p, l));
    if (select) E.select([l.id]);
    return l;
  },
  async addImageFiles(files, { at, into } = {}) {
    const list = [...files].filter((f) => /^image\//.test(f.type));
    if (!list.length) return [];
    const added = [];
    for (const f of list) {
      try {
        const m = await storeImage(f, f.name?.replace(/\.[^.]+$/, '') || 'Photo');
        S.d.media.push(m);
        await loadImages(S.d, mediaUrl, S.images);
        added.push(m);
      } catch (e) { toast(`Image illisible : ${f.name || ''}`, 'error'); }
    }
    if (!added.length) return [];
    if (into) {
      // photo déposée dans un cadre (vide ou non) : elle le remplit (recadrage centré)
      E.change(() => { into.media = added[0].id; into.name = added[0].name; into.crop = coverCrop(added[0], into); });
      return added;
    }
    const layers = added.map((m, i) => {
      const l = imageLayer(S.d, m);
      if (at) { l.x = at[0] - l.w / 2 + i * 30; l.y = at[1] - l.h / 2 + i * 30; }
      return l;
    });
    E.change((d, p) => layers.forEach((l) => addLayer(p, l)));
    E.select(layers.map((l) => l.id));
    return added;
  },
  /** Médias du design (panneau Importer). */
  get media() { return S.d.media; },
  async addMedia(m) { S.d.media.push(m); await loadImages(S.d, mediaUrl, S.images); },
  replaceDesign(d) { S.hist.push(S.d); S.d = d; S.page = Math.min(S.page, d.pages.length - 1); S.sel = []; afterChange(true); fitZoom(); },
  canvasOf: (page = E.page, opts) => pageCanvas(S.d, page, S.images, opts),
  get root() { return root; },
  get canPaste() { return !!clipboard; },
  copy() { clipboard = clone(E.selected); toast(`${clipboard.length > 1 ? `${clipboard.length} éléments copiés` : 'Élément copié'}`); },
  paste() { pasteClipboard(); },
  toggleNotes: (open) => toggleNotes(open),
  /** Continue sur une copie du design (l'original reste tel quel). */
  async duplicateDesign() {
    await saveNow();
    const { newDesignId } = await import('./store.js');
    S.rec = { ...S.rec, id: newDesignId(), name: `${S.rec.name} (copie)` };
    root.querySelector('.st-name').value = S.rec.name;
    await saveNow();
    toast('Copie créée : tu modifies maintenant la copie');
  },
  close: (reason) => closeStudio(reason),
  toast,
};
let liveOpen = false, liveTimer = 0;
export const coverCrop = (m, l) => {
  const r = (m.w / m.h) / (l.w / l.h);
  return r > 1 ? { x: (1 - 1 / r) / 2, y: 0, w: 1 / r, h: 1 } : { x: 0, y: (1 - r) / 2, w: 1, h: r };
};

function afterChange(chrome) {
  if (chrome) refreshChrome(); else refreshOverlay();
  requestRender();
  scheduleSave();
}

// ---------- ouverture / fermeture ----------
/** Ouvre un design enregistré (id) ou un nouveau ({ rec, design }). `onClose` ramène à l'accueil. */
export async function openStudio(target, { onClose } = {}) {
  const { rec, design } = typeof target === 'string' ? await loadDesign(target) : target;
  S.rec = rec; S.d = design; S.page = 0; S.sel = []; S.hist = new History(); S.images = new Map(); S.onClose = onClose;
  S.zoom = 0; S.tool = null; S.editing = null;
  build();
  document.body.classList.add('studio-open');
  await Promise.all([loadImages(design, mediaUrl, S.images), ensureFonts(design)]);
  fitZoom();
  refreshChrome();
  if (typeof target !== 'string') await saveNow();
}
export const isStudioOpen = () => !!root;
async function closeStudio(reason = {}) {
  finishEdit();
  await saveNow().catch(() => {});
  closeMenu();
  document.querySelector('.st-present')?.remove();
  root?.remove();
  root = null;
  document.body.classList.remove('studio-open');
  removeEventListener('keydown', onKey, true);
  removeEventListener('resize', fitZoom);
  removeEventListener('paste', onPaste);
  S.onClose?.(reason);
}

// ---------- enregistrement ----------
function scheduleSave() {
  clearTimeout(saveTimer);
  setSaved('Enregistrement…');
  saveTimer = setTimeout(() => saveNow().catch((e) => toast(`Enregistrement impossible : ${e.message}`, 'error')), 700);
}
async function saveNow() {
  clearTimeout(saveTimer);
  if (!S.d) return;
  const first = S.d.pages[0];
  const k = 360 / Math.max(S.d.w, S.d.h);
  let thumb = null;
  try { thumb = pageCanvas(S.d, first, S.images, { scale: k, quality: 'preview' }).toDataURL('image/jpeg', 0.75); } catch { /* image d'une autre origine */ }
  await saveDesign(S.rec, S.d, thumb);
  setSaved('Enregistré');
}
function setSaved(text) { const el = root?.querySelector('.st-saved'); if (el) el.textContent = text; }

// ---------- construction ----------
const RAIL = [
  ['templates', 'Modèles', 'tpl'], ['elements', 'Éléments', 'shapes'], ['text', 'Texte', 'text'],
  ['uploads', 'Importer', 'upload'], ['background', 'Arrière-plan', 'bg'], ['brand', 'Marque', 'brand'],
  ['tools', 'Outils', 'magic'], ['layers', 'Calques', 'layers'],
];
function build() {
  root?.remove();
  pagesKey = ''; // nouvelle bande de pages : à redessiner
  root = document.createElement('section');
  root.className = 'studio';
  root.setAttribute('aria-label', 'Éditeur d’image');
  root.innerHTML = `
  <header class="st-top">
    <button class="st-btn" data-act="home" title="Retour à l’accueil">${ICONS.home}<span>Accueil</span></button>
    <button class="st-btn" data-act="file" aria-haspopup="menu" title="Fichier">${ICONS.file}<span>Fichier</span></button>
    <button class="st-btn" data-act="resize" title="Changer le format">${ICONS.resize}<span>Redimensionner</span></button>
    <input class="st-name" aria-label="Nom du design" maxlength="80" />
    <span class="st-size"></span>
    <span class="st-saved" role="status"></span>
    <span class="st-spacer"></span>
    <button class="st-btn icon" data-act="undo" title="Annuler (Ctrl+Z)" aria-label="Annuler">${ICONS.undo}</button>
    <button class="st-btn icon" data-act="redo" title="Rétablir (Ctrl+Y)" aria-label="Rétablir">${ICONS.redo}</button>
    <button class="st-btn" data-act="to-video" title="Transformer ce design en vidéo animée">${ICONS.play}<span>Animer en vidéo</span></button>
    <button class="st-btn primary" data-act="download">${ICONS.download}<span>Télécharger</span></button>
  </header>
  <nav class="st-rail" aria-label="Outils">${RAIL.map(([id, label, ic]) => `<button data-panel="${id}" aria-pressed="false">${ICONS[ic]}<span>${label}</span></button>`).join('')}</nav>
  <aside class="st-panel" hidden><header><h2></h2><button class="st-x" aria-label="Fermer le panneau">${ICONS.close}</button></header><div class="st-panel-body"></div></aside>
  <main class="st-stage">
    <div class="st-ctx" role="toolbar" aria-label="Réglages de la sélection"></div>
    <div class="st-viewport" tabindex="-1">
      <div class="st-sheet">
        <div class="st-page-head"><b class="st-page-no"></b><span class="st-spacer"></span>
          <button class="st-btn icon small" data-act="page-up" title="Déplacer la page vers le haut" aria-label="Déplacer la page vers le haut">${ICONS.up}</button>
          <button class="st-btn icon small" data-act="page-down" title="Déplacer la page vers le bas" aria-label="Déplacer la page vers le bas">${ICONS.down}</button>
          <button class="st-btn icon small" data-act="page-dup" title="Dupliquer la page" aria-label="Dupliquer la page">${ICONS.copy}</button>
          <button class="st-btn icon small" data-act="page-del" title="Supprimer la page" aria-label="Supprimer la page">${ICONS.trash}</button>
          <button class="st-btn icon small" data-act="add-page" title="Ajouter une page" aria-label="Ajouter une page">${ICONS.plus}</button></div>
        <div class="st-page-wrap">
          <canvas class="st-canvas"></canvas>
          <svg class="st-overlay" aria-hidden="true"></svg>
          <div class="st-mini" role="toolbar" aria-label="Actions rapides" hidden>
            <button data-act="mini-lock"></button>
            <button data-act="mini-dup" title="Dupliquer (Ctrl+D)" aria-label="Dupliquer">${ICONS.copy}</button>
            <button data-act="mini-del" title="Supprimer (Suppr)" aria-label="Supprimer">${ICONS.trash}</button>
            <button data-act="mini-more" title="Plus d’actions" aria-label="Plus d’actions" aria-haspopup="menu">${ICONS.more}</button></div>
          <textarea class="st-edit" hidden spellcheck="true" aria-label="Texte"></textarea>
        </div>
        <button class="st-addpage" data-act="add-page">${ICONS.plus}<span>Ajouter une page</span></button>
      </div>
    </div>
    <div class="st-notes" hidden><label>Notes de la page <small>(pour toi, elles ne s’impriment pas)</small><textarea rows="3" placeholder="Idées, texte à dire, consignes…"></textarea></label>
      <button class="st-btn icon small" data-act="notes" aria-label="Fermer les notes">${ICONS.close}</button></div>
    <footer class="st-foot">
      <button class="st-btn small" data-act="notes" aria-pressed="false" title="Notes de la page">${ICONS.notes}<span>Notes</span></button>
      <div class="st-pages" aria-label="Pages"></div>
      <span class="st-count"></span>
      <button class="st-btn icon small" data-act="grid" title="Pages en grille" aria-label="Pages en grille">${ICONS.grid}</button>
      <div class="st-zoom"><button class="st-btn icon" data-act="zoom-out" aria-label="Dézoomer">−</button>
        <input type="range" min="10" max="400" value="100" aria-label="Zoom" /><button class="st-btn icon" data-act="zoom-in" aria-label="Zoomer">+</button>
        <button class="st-btn small" data-act="fit" title="Ajuster à l’écran"><span class="st-zoom-val">100 %</span></button></div>
      <button class="st-btn icon small" data-act="present" title="Présenter en plein écran" aria-label="Présenter en plein écran">${ICONS.expand}</button>
    </footer>
  </main>
  <input type="file" class="st-file" accept="image/*" multiple hidden />`;
  document.body.append(root);
  canvas = root.querySelector('.st-canvas');
  overlay = root.querySelector('.st-overlay');
  viewport = root.querySelector('.st-viewport');
  wrap = root.querySelector('.st-page-wrap');
  editBox = root.querySelector('.st-edit');
  const name = root.querySelector('.st-name');
  name.value = S.rec.name;
  name.addEventListener('change', () => { S.rec.name = name.value.trim() || 'Design sans titre'; scheduleSave(); });
  root.addEventListener('click', onClick);
  root.querySelector('.st-x').addEventListener('click', () => openPanel(null));
  root.querySelector('.st-zoom input').addEventListener('input', (e) => setZoom(e.target.value / 100));
  root.querySelector('.st-file').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    const into = pendingFrame; pendingFrame = null;
    await E.addImageFiles(files, { into });
  });
  viewport.addEventListener('pointerdown', onPointerDown);
  viewport.addEventListener('dblclick', onDouble);
  viewport.addEventListener('contextmenu', onContext);
  root.querySelector('.st-notes textarea').addEventListener('input', (e) => { E.page.notes = e.target.value; scheduleSave(); });
  viewport.addEventListener('wheel', onWheel, { passive: false });
  viewport.addEventListener('dragover', (e) => { e.preventDefault(); viewport.classList.add('drop'); });
  viewport.addEventListener('dragleave', () => viewport.classList.remove('drop'));
  viewport.addEventListener('drop', onDrop);
  editBox.addEventListener('input', onEditInput);
  editBox.addEventListener('blur', () => finishEdit());
  editBox.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); finishEdit(); } e.stopPropagation(); });
  addEventListener('keydown', onKey, true);
  addEventListener('resize', fitZoom);
  addEventListener('paste', onPaste);
}
let pendingFrame = null;
/** Ouvre le sélecteur de fichiers (photo à ajouter, ou à placer dans le cadre `into`). */
export function pickImages(into = null) { pendingFrame = into; root.querySelector('.st-file').click(); }
E.pickImages = pickImages;

function openPanel(name, opts = {}) {
  S.panel = name;
  const panel = root.querySelector('.st-panel');
  root.querySelectorAll('.st-rail button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.panel === name)));
  panel.hidden = !name;
  root.classList.toggle('panel-open', !!name);
  if (!name) { requestAnimationFrame(fitZoom); return; }
  panel.querySelector('h2').textContent = PANELS[name]?.title || name;
  showPanel(name, panel.querySelector('.st-panel-body'), E, opts);
  requestAnimationFrame(fitZoom);
}

async function onClick(e) {
  const b = e.target.closest('[data-act],[data-panel]');
  if (!b || !root.contains(b)) return;
  if (b.dataset.panel) { openPanel(S.panel === b.dataset.panel ? null : b.dataset.panel); return; }
  const act = b.dataset.act;
  if (act === 'home') return closeStudio();
  if (act === 'undo') return undo();
  if (act === 'redo') return redo();
  if (act === 'zoom-in') return setZoom(S.scale * 1.25);
  if (act === 'zoom-out') return setZoom(S.scale / 1.25);
  if (act === 'fit') { S.zoom = 0; return fitZoom(); }
  if (act === 'resize') return openPanel('resize');
  if (act === 'download') return openPanel('download');
  if (act === 'to-video') return openPanel('video');
  if (act === 'page') return E.setPage(+b.dataset.i);
  if (act === 'add-page') return import('./model.js').then((m) => { E.change((d) => m.addPage(d, S.page)); E.setPage(S.page + 1); });
  if (act === 'file') { const r = b.getBoundingClientRect(); return showMenu(root, r.left, r.bottom + 6, fileItems(E)); }
  if (act === 'page-dup' || act === 'page-del' || act === 'page-up' || act === 'page-down') {
    const m = await import('./model.js'), i = S.page, n = S.d.pages.length;
    if (act === 'page-dup') { E.change((d) => m.duplicatePage(d, i)); return E.setPage(i + 1); }
    if (act === 'page-del') { if (n > 1 && confirm(`Supprimer la page ${i + 1} ?`)) { E.change((d) => m.removePage(d, i)); E.setPage(Math.min(i, n - 2)); } return; }
    const to = act === 'page-up' ? i - 1 : i + 1;
    if (to < 0 || to >= n) return;
    E.change((d) => m.movePage(d, i, to));
    return E.setPage(to);
  }
  if (act === 'mini-lock') { const lock = !E.selected.every((x) => x.locked); return E.change(() => E.selected.forEach((x) => { x.locked = lock; })); }
  if (act === 'mini-dup') { const c = E.change((d, p) => duplicateLayers(p, S.sel)); return E.select(c.map((x) => x.id)); }
  if (act === 'mini-del') return E.change((d, p) => removeLayers(p, S.sel));
  if (act === 'mini-more') { const r = b.getBoundingClientRect(); return showMenu(root, r.left, r.bottom + 6, selectionItems(E)); }
  if (act === 'notes') return toggleNotes();
  if (act === 'grid') return openGrid(E);
  if (act === 'present') return present(E);
}
function onContext(e) {
  e.preventDefault();
  if (e.target.closest?.('.st-mini, .st-page-head, .st-addpage')) return;
  if (S.editing) return;
  const [px, py] = pagePoint(e);
  const hit = hitLayer(E.page, px, py);
  if (hit && !S.sel.includes(hit.id)) E.select([hit.id]);
  if (!hit) E.select([]);
  showMenu(root, e.clientX, e.clientY, hit ? selectionItems(E) : pageItems(E));
}
function toggleNotes(open) {
  const box = root.querySelector('.st-notes');
  const show = open ?? box.hidden;
  box.hidden = !show;
  root.querySelector('.st-foot [data-act="notes"]').setAttribute('aria-pressed', String(show));
  if (show) { box.querySelector('textarea').value = E.page.notes || ''; box.querySelector('textarea').focus(); }
  requestAnimationFrame(fitZoom);
}

// ---------- zoom ----------
function fitZoom() {
  if (!root || !S.d) return;
  if (S.zoom) return setZoom(S.zoom, true);
  const r = viewport.getBoundingClientRect();
  // place pour la barre flottante, l'en-tête de page et « Ajouter une page »
  const top = innerWidth > 760 ? 64 : 0;
  const k = Math.min((r.width - 48) / S.d.w, (r.height - 48 - top - 86) / S.d.h);
  setZoom(Math.max(0.02, k), true);
}
function setZoom(k, auto = false) {
  S.scale = Math.max(0.02, Math.min(8, k));
  if (!auto) S.zoom = S.scale;
  const w = S.d.w * S.scale, h = S.d.h * S.scale;
  wrap.style.width = `${w}px`; wrap.style.height = `${h}px`;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  overlay.setAttribute('viewBox', `0 0 ${w} ${h}`);
  overlay.style.width = `${w}px`; overlay.style.height = `${h}px`;
  root.querySelector('.st-zoom input').value = Math.round(S.scale * 100);
  root.querySelector('.st-zoom-val').textContent = `${Math.round(S.scale * 100)} %`;
  requestRender();
  refreshOverlay();
  if (S.editing) placeEditor();
}
function onWheel(e) {
  if (!(e.ctrlKey || e.metaKey)) return;
  e.preventDefault();
  setZoom(S.scale * Math.exp(-e.deltaY / 400));
}

// ---------- rendu ----------
function requestRender() {
  if (renderFrame || !root) return;
  renderFrame = requestAnimationFrame(() => {
    renderFrame = 0;
    if (!root) return;
    const ctx = canvas.getContext('2d');
    const k = canvas.width / S.d.w;
    renderPage(ctx, S.d, E.page, S.images, { scale: k, quality: 'preview' });
    renderPages();
  });
}
let pagesKey = '';
function renderPages() {
  const box = root.querySelector('.st-pages');
  const key = `${S.d.pages.map((p) => p.id).join()}|${S.page}`;
  if (key !== pagesKey) {
    pagesKey = key;
    const ratio = S.d.w / S.d.h;
    box.innerHTML = S.d.pages.map((p, i) => `<button class="st-pg${i === S.page ? ' on' : ''}" data-act="page" data-i="${i}" aria-label="Page ${i + 1}" style="aspect-ratio:${ratio}"><canvas></canvas><b>${i + 1}</b></button>`).join('')
      + `<button class="st-pg add" data-act="add-page" title="Ajouter une page" aria-label="Ajouter une page">${ICONS.plus}</button>`;
  }
  // vignettes mises à jour au calme (la page en cours d'édition se redessine souvent)
  clearTimeout(renderPages.t);
  renderPages.t = setTimeout(() => {
    box.querySelectorAll('.st-pg canvas').forEach((c, i) => {
      const p = S.d.pages[i];
      if (!p) return;
      const k = 120 / Math.max(S.d.w, S.d.h);
      c.width = Math.round(S.d.w * k); c.height = Math.round(S.d.h * k);
      renderPage(c.getContext('2d'), S.d, p, S.images, { scale: k, quality: 'preview' });
    });
  }, 250);
}

// ---------- surcouche : sélection, poignées, repères ----------
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const HPOS = { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] };
function cornerPoints(l, k) {
  const a = (l.rot || 0) * Math.PI / 180, cx = (l.x + l.w / 2) * k, cy = (l.y + l.h / 2) * k;
  return (u, v) => {
    const dx = (u - 0.5) * l.w * k, dy = (v - 0.5) * l.h * k;
    return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
  };
}
function refreshOverlay() {
  if (!overlay) return;
  const k = S.scale;
  const sel = E.selected;
  let svg = '';
  for (const l of sel) {
    const at = cornerPoints(l, k);
    const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => at(u, v).join(',')).join(' ');
    svg += `<polygon class="sel${l.locked ? ' locked' : ''}" points="${pts}"/>`;
  }
  if (sel.length === 1 && !sel[0].locked && S.editing !== sel[0].id) {
    const l = sel[0], at = cornerPoints(l, k);
    const small = l.w * k < 40 || l.h * k < 40;
    const text = l.type === 'text';
    for (const h of HANDLES) {
      if (small && h.length === 1) continue;
      if (text && (h === 'n' || h === 's')) continue;
      const [x, y] = at(...HPOS[h]);
      svg += h.length === 1
        ? `<rect class="hd side ${h}" data-handle="${h}" x="${x - 4}" y="${y - 4}" width="8" height="8" rx="4" transform="rotate(${l.rot || 0} ${x} ${y})"/>`
        : `<circle class="hd" data-handle="${h}" cx="${x}" cy="${y}" r="6"/>`;
    }
    const [rx, ry] = at(0.5, 1);
    const a = (l.rot || 0) * Math.PI / 180;
    const ox = rx - Math.sin(a) * 26, oy = ry + Math.cos(a) * 26;
    svg += `<g class="rot" data-handle="rot"><circle cx="${ox}" cy="${oy}" r="11"/><path d="M${ox - 4} ${oy - 1} a4.5 4.5 0 1 1 1.5 4" /></g>`;
    if (rotating != null) svg += `<g class="angle"><rect x="${ox + 16}" y="${oy - 11}" width="44" height="22" rx="6"/><text x="${ox + 38}" y="${oy + 4}">${Math.round(rotating)}°</text></g>`;
  } else if (sel.length > 1) {
    const b = unionBounds(sel);
    svg += `<rect class="sel group" x="${b.x * k}" y="${b.y * k}" width="${b.w * k}" height="${b.h * k}"/>`;
  }
  for (const g of S.guides) {
    svg += g.axis === 'x'
      ? `<line class="guide" x1="${g.pos * k}" y1="${g.from * k}" x2="${g.pos * k}" y2="${g.to * k}"/>`
      : `<line class="guide" x1="${g.from * k}" y1="${g.pos * k}" x2="${g.to * k}" y2="${g.pos * k}"/>`;
  }
  if (S.marquee) {
    const m = S.marquee;
    svg += `<rect class="marquee" x="${Math.min(m.x0, m.x1) * k}" y="${Math.min(m.y0, m.y1) * k}" width="${Math.abs(m.x1 - m.x0) * k}" height="${Math.abs(m.y1 - m.y0) * k}"/>`;
  }
  if (drawing) svg += `<path class="ink" d="M${drawing.points.map((p) => `${p[0] * k} ${p[1] * k}`).join(' L')}" stroke="${drawing.color}" stroke-width="${drawing.width * k}"/>`;
  overlay.innerHTML = svg;
  placeMini(sel, k);
}
let rotating = null;
/** Mini-barre au-dessus de la sélection : verrouiller, dupliquer, supprimer, plus d'actions. */
function placeMini(sel, k) {
  const mini = root?.querySelector('.st-mini');
  if (!mini) return;
  if (!sel.length || S.editing || S.tool || drawing || S.marquee) { mini.hidden = true; return; }
  let top = Infinity, left = Infinity, right = -Infinity;
  for (const l of sel) {
    const at = cornerPoints(l, k);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const [x, y] = at(u, v); top = Math.min(top, y); left = Math.min(left, x); right = Math.max(right, x); }
  }
  const locked = sel.every((x) => x.locked);
  const lock = mini.querySelector('[data-act="mini-lock"]');
  lock.innerHTML = locked ? ICONS.lock : ICONS.unlock;
  lock.title = lock.ariaLabel = locked ? 'Déverrouiller' : 'Verrouiller';
  lock.classList.toggle('on', locked);
  mini.querySelector('[data-act="mini-dup"]').disabled = locked;
  mini.querySelector('[data-act="mini-del"]').disabled = locked;
  mini.hidden = false;
  mini.style.left = `${(left + right) / 2}px`;
  mini.style.top = `${top - 50}px`;
}

function refreshChrome() {
  if (!root) return;
  S.sel = S.sel.filter((id) => layerById(E.page, id));
  root.querySelector('[data-act="undo"]').disabled = !S.hist.canUndo;
  root.querySelector('[data-act="redo"]').disabled = !S.hist.canRedo;
  root.querySelector('.st-size').textContent = `${sizeLabel(S.d)}${S.d.pages.length > 1 ? ` · ${S.d.pages.length} pages` : ''}`;
  const n = S.d.pages.length;
  root.querySelector('.st-page-no').textContent = `Page ${S.page + 1}${n > 1 ? ` / ${n}` : ''}`;
  root.querySelector('.st-count').textContent = `Pages ${S.page + 1}/${n}`;
  root.querySelector('[data-act="page-up"]').disabled = S.page === 0;
  root.querySelector('[data-act="page-down"]').disabled = S.page === n - 1;
  root.querySelector('[data-act="page-del"]').disabled = n < 2;
  const notes = root.querySelector('.st-notes');
  if (!notes.hidden && document.activeElement !== notes.querySelector('textarea')) notes.querySelector('textarea').value = E.page.notes || '';
  root.querySelector('.st-foot [data-act="notes"]').classList.toggle('has', !!E.page.notes);
  buildToolbar(root.querySelector('.st-ctx'), E);
  // listes qui suivent le contenu : calques et photos importées
  if (S.panel === 'layers' || S.panel === 'uploads' || (S.panel === 'position' && !root.querySelector('.st-panel').contains(document.activeElement))) showPanel(S.panel, root.querySelector('.st-panel-body'), E);
  refreshOverlay();
}

// ---------- souris / doigt ----------
function pagePoint(e) {
  const r = wrap.getBoundingClientRect();
  return [(e.clientX - r.left) / S.scale, (e.clientY - r.top) / S.scale];
}
let drawing = null;
function onPointerDown(e) {
  if (e.button > 0 || e.target === editBox || e.target.closest?.('.st-mini, .st-page-head, .st-addpage')) return;
  if (S.editing) finishEdit();
  const [px, py] = pagePoint(e);
  const handle = e.target.closest?.('[data-handle]')?.dataset.handle;
  viewport.setPointerCapture(e.pointerId);
  if (S.tool?.kind === 'draw') return startDraw(e, px, py);
  if (handle) return handle === 'rot' ? startRotate(e) : startResize(e, handle);
  const hit = hitLayer(E.page, px, py);
  if (hit) {
    if (e.shiftKey) {
      S.sel = S.sel.includes(hit.id) ? S.sel.filter((id) => id !== hit.id) : [...S.sel, hit.id];
      refreshChrome();
      return;
    }
    if (!S.sel.includes(hit.id)) { S.sel = [hit.id]; refreshChrome(); }
    return startMove(e, px, py);
  }
  S.sel = [];
  refreshChrome();
  startMarquee(e, px, py);
}
function track(e, onMove, onEnd) {
  const move = (ev) => { if (ev.pointerId === e.pointerId) onMove(ev); };
  const end = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    viewport.removeEventListener('pointermove', move);
    viewport.removeEventListener('pointerup', end);
    viewport.removeEventListener('pointercancel', end);
    onEnd(ev);
  };
  viewport.addEventListener('pointermove', move);
  viewport.addEventListener('pointerup', end);
  viewport.addEventListener('pointercancel', end);
}
function startMove(e, px, py) {
  const moving = E.selected.filter((l) => !l.locked);
  if (!moving.length) return;
  const start = moving.map((l) => [l.x, l.y]);
  const box0 = unionBounds(moving);
  let pushed = false;
  track(e, (ev) => {
    const [x, y] = pagePoint(ev);
    let dx = x - px, dy = y - py;
    if (!pushed && Math.hypot(dx, dy) * S.scale < 3) return;
    if (!pushed) { S.hist.push(S.d); pushed = true; root.classList.add('moving'); }
    if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
    const snap = ev.altKey ? { dx: 0, dy: 0, guides: [] }
      : snapMove({ ...box0, x: box0.x + dx, y: box0.y + dy }, E.page, S.d, moving.map((l) => l.id), 6 / S.scale);
    S.guides = snap.guides;
    moving.forEach((l, i) => { l.x = start[i][0] + dx + snap.dx; l.y = start[i][1] + dy + snap.dy; });
    requestRender(); refreshOverlay();
  }, () => {
    root.classList.remove('moving');
    S.guides = [];
    if (pushed) afterChange(true); else refreshOverlay();
  });
}
function startResize(e, h) {
  const l = E.selected[0];
  if (!l || l.locked) return;
  const o = { x: l.x, y: l.y, w: l.w, h: l.h, size: l.size };
  const a = (l.rot || 0) * Math.PI / 180;
  const corner = h.length === 2;
  // proportions gardées pour les coins des photos, textes, groupes et éléments ; libres sur les côtés
  const keep = corner && ['image', 'text', 'group', 'qr', 'draw'].includes(l.type);
  const ux = h.includes('w') ? -1 : h.includes('e') ? 1 : 0, uy = h.includes('n') ? -1 : h.includes('s') ? 1 : 0;
  // point fixe (coin ou côté opposé), en coordonnées du design
  const fixU = 0.5 - ux / 2, fixV = 0.5 - uy / 2;
  const at = cornerPoints({ ...o, rot: l.rot }, 1);
  const [fx, fy] = at(fixU, fixV);
  S.hist.push(S.d);
  track(e, (ev) => {
    const [x, y] = pagePoint(ev);
    // vecteur du point fixe au pointeur, dans le repère du calque
    const dx = x - fx, dy = y - fy;
    let lw = dx * Math.cos(-a) - dy * Math.sin(-a), lh = dx * Math.sin(-a) + dy * Math.cos(-a);
    let w = ux ? Math.max(8, lw * ux) : o.w, hh = uy ? Math.max(8, lh * uy) : o.h;
    if (keep !== ev.shiftKey && corner) { const k = Math.max(w / o.w, hh / o.h); w = o.w * k; hh = o.h * k; }
    if (l.type === 'text') {
      // coins : la taille de police suit ; côtés : seule la largeur change et le texte se réorganise
      if (corner) l.size = Math.max(4, o.size * (w / o.w));
      l.w = w;
      l.h = l.autoSize !== false ? textHeight(l) : hh;
      hh = l.h;
    } else resizeLayer(l, w, hh);
    // recaler pour que le point fixe ne bouge pas
    const cu = 0.5 - fixU, cv = 0.5 - fixV;
    const cx = fx + (cu * l.w) * Math.cos(a) - (cv * hh) * Math.sin(a), cy = fy + (cu * l.w) * Math.sin(a) + (cv * hh) * Math.cos(a);
    l.x = cx - l.w / 2; l.y = cy - hh / 2;
    requestRender(); refreshOverlay();
  }, () => afterChange(true));
}
function startRotate(e) {
  const l = E.selected[0];
  if (!l || l.locked) return;
  const cx = l.x + l.w / 2, cy = l.y + l.h / 2;
  S.hist.push(S.d);
  track(e, (ev) => {
    const [x, y] = pagePoint(ev);
    let deg = Math.atan2(y - cy, x - cx) * 180 / Math.PI - 90;
    deg = ev.shiftKey ? Math.round(deg / 15) * 15 : snapAngle(deg);
    l.rot = ((deg % 360) + 360) % 360;
    rotating = l.rot;
    requestRender(); refreshOverlay();
  }, () => { rotating = null; afterChange(true); });
}
function startMarquee(e, px, py) {
  S.marquee = { x0: px, y0: py, x1: px, y1: py };
  track(e, (ev) => {
    const [x, y] = pagePoint(ev);
    S.marquee.x1 = x; S.marquee.y1 = y;
    refreshOverlay();
  }, () => {
    const m = S.marquee;
    S.marquee = null;
    const r = { x: Math.min(m.x0, m.x1), y: Math.min(m.y0, m.y1), w: Math.abs(m.x1 - m.x0), h: Math.abs(m.y1 - m.y0) };
    if (r.w * S.scale > 4 || r.h * S.scale > 4) S.sel = layersInRect(E.page, r).map((l) => l.id);
    refreshChrome();
  });
}
function startDraw(e, px, py) {
  const t = S.tool;
  drawing = { points: [[px, py]], color: t.color, width: t.width };
  track(e, (ev) => {
    const p = pagePoint(ev);
    const last = drawing.points.at(-1);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) * S.scale > 1.5) { drawing.points.push(p); refreshOverlay(); }
  }, () => {
    const pts = drawing.points;
    drawing = null;
    import('./model.js').then(({ drawLayer }) => {
      const l = drawLayer(pts, { color: t.color, width: t.width, pen: t.pen });
      E.change((d, p) => addLayer(p, l), { chrome: false });
      refreshOverlay();
    });
  });
}

// ---------- texte en place ----------
function onDouble(e) {
  const [px, py] = pagePoint(e);
  const hit = hitLayer(E.page, px, py);
  if (hit?.type === 'text' && !hit.locked) startEdit(hit);
  else if (hit?.type === 'image') openPanel(hit.media ? 'crop' : null), !hit.media && pickImages(hit);
  else if (hit?.type === 'group') { S.sel = [hit.id]; refreshChrome(); }
}
export function startEdit(l) {
  S.editing = l.id;
  S.sel = [l.id];
  S.hist.push(S.d);
  editBox.hidden = false;
  editBox.value = l.text;
  placeEditor();
  refreshChrome();
  requestRender();
  editBox.focus();
  editBox.select();
}
E.startEdit = startEdit;
function placeEditor() {
  const l = layerById(E.page, S.editing);
  if (!l) return;
  const k = S.scale;
  Object.assign(editBox.style, {
    left: `${l.x * k}px`, top: `${l.y * k}px`, width: `${l.w * k}px`, minHeight: `${l.h * k}px`,
    transform: `rotate(${l.rot || 0}deg)`, font: fontOf(l, l.size * k), lineHeight: String(l.lineHeight || 1.2),
    textAlign: l.align, letterSpacing: `${(l.letter || 0) * l.size * k / 100}px`,
    textTransform: l.upper ? 'uppercase' : 'none',
  });
}
function onEditInput() {
  const l = layerById(E.page, S.editing);
  if (!l) return;
  l.text = editBox.value;
  if (l.autoSize !== false) { const h0 = l.h; l.h = textHeight(l); l.y -= (l.h - h0) / 2; }
  placeEditor();
  refreshOverlay();
  requestRender();
  scheduleSave();
}
function finishEdit() {
  if (!S.editing) return;
  const l = layerById(E.page, S.editing);
  S.editing = null;
  editBox.hidden = true;
  if (l && !l.text.trim()) removeLayers(E.page, [l.id]);
  afterChange(true);
}

// ---------- clavier, presse-papiers, glisser-déposer ----------
let clipboard = null;
function onKey(e) {
  if (!root || S.editing) return;
  const t = e.target;
  if (t.closest?.('input, textarea, select, [contenteditable], dialog')) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  const sel = E.selected;
  if (mod && k === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
  if (mod && k === 'y') { e.preventDefault(); return redo(); }
  if (mod && k === 'a') { e.preventDefault(); return E.select(E.page.layers.filter((l) => !l.locked && !l.hidden).map((l) => l.id)); }
  if (mod && k === 'f') { e.preventDefault(); return openPanel('replace'); }
  if (e.key === '?') { e.preventDefault(); return openPanel('shortcuts'); }
  if (k === 'escape') { closeMenu(); if (S.tool) { E.tool = null; refreshChrome(); } else E.select([]); return; }
  if (!sel.length) return;
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); return E.change((d, p) => removeLayers(p, S.sel)); }
  if (mod && k === 'd') { e.preventDefault(); const c = E.change((d, p) => duplicateLayers(p, S.sel)); return E.select(c.map((l) => l.id)); }
  if (mod && k === 'c') { clipboard = clone(sel); return; }
  if (mod && k === 'x') { clipboard = clone(sel); return E.change((d, p) => removeLayers(p, S.sel)); }
  if (mod && k === 'g') { e.preventDefault(); if (e.shiftKey) return E.change((d, p) => ungroup(p, S.sel[0])); const g = E.change((d, p) => group(p, S.sel)); return g && E.select([g.id]); }
  if (mod && (k === ']' || k === '[')) { e.preventDefault(); return E.change((d, p) => reorder(p, S.sel, k === ']' ? (e.shiftKey ? 'front' : 'forward') : (e.shiftKey ? 'back' : 'backward'))); }
  if (k === 'enter' && sel[0]?.type === 'text') { e.preventDefault(); return startEdit(sel[0]); }
  const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  if (arrows[k]) {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    E.live((d) => sel.forEach((l) => { if (!l.locked) { l.x += arrows[k][0] * step; l.y += arrows[k][1] * step; } }));
  }
}
function pasteClipboard() {
  if (!clipboard) return;
  const copies = clipboard.map((l) => ({ ...clone(l), id: uid(), x: l.x + 24, y: l.y + 24 }));
  E.change((d, p) => copies.forEach((l) => addLayer(p, l)));
  E.select(copies.map((l) => l.id));
  clipboard = clone(copies);
}
async function onPaste(e) {
  if (!root || S.editing || e.target.closest?.('input, textarea')) return;
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); await E.addImageFiles(files); return; }
  if (clipboard) { e.preventDefault(); pasteClipboard(); return; }
  const text = e.clipboardData?.getData('text/plain');
  if (text) { e.preventDefault(); E.addLayer(Object.assign(textLayer(S.d, 'body'), { text })); }
}
async function onDrop(e) {
  e.preventDefault();
  viewport.classList.remove('drop');
  const [px, py] = pagePoint(e);
  const hit = hitLayer(E.page, px, py);
  const into = hit?.type === 'image' ? hit : null;
  // photo déposée sur une photo existante : elle la remplace ; ailleurs, nouvelle photo au point de dépôt
  await E.addImageFiles(e.dataTransfer.files, { at: [px, py], into });
}

// ---------- historique ----------
function undo() {
  finishEdit();
  const d = S.hist.undo(S.d);
  if (!d) return;
  S.d = d; S.page = Math.min(S.page, d.pages.length - 1);
  afterChange(true);
}
function redo() {
  const d = S.hist.redo(S.d);
  if (!d) return;
  S.d = d; S.page = Math.min(S.page, d.pages.length - 1);
  afterChange(true);
}
E.undo = undo; E.redo = redo;
E.esc = esc;
E.saveNow = saveNow;
