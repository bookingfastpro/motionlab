// Panneau « Filtres » : vignettes calculées sur l'image du clip, application et intensité.
import { state, emit, checkpoint, selectedClip, clipType, mediaOf, isActive } from './state.js';
import { FILTERS, filterById, lookOf, cssFilter, postProcess, needsPixels } from './effects.js';
import { toast } from './ui.js';

const $ = (id) => document.getElementById(id);
const TW = 192, TH = 108;
const CATS = [...new Set(FILTERS.map((f) => f.cat))];
let current = 'Tous';
let sourceKey = null;
let source = null; // image ou canvas servant de base aux vignettes

const isVisualMedia = (c) => c && (clipType(c) === 'video' || clipType(c) === 'image');

/** Clip concerné : le clip sélectionné, sinon aucun (le filtre ira à tous les clips). */
const target = () => (isVisualMedia(selectedClip()) ? selectedClip() : null);

/** Image de base des vignettes : le clip sélectionné, le clip sous le curseur, ou une scène d'exemple. */
function pickSource() {
  const c = target() || state.clips.find((x) => isVisualMedia(x) && isActive(x, state.time)) || state.clips.find(isVisualMedia);
  const m = c && mediaOf(c);
  const key = m ? m.id : 'demo';
  if (key === sourceKey && source) return Promise.resolve(source);
  sourceKey = key;
  if (!m) { source = demoScene(); return Promise.resolve(source); }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { source = img; resolve(img); };
    img.onerror = () => { source = demoScene(); resolve(source); };
    img.src = m.type === 'image' ? m.url : m.thumb;
  });
}

/** Petite scène colorée (ciel, soleil, collines, visage) quand le projet n'a pas encore d'image. */
function demoScene() {
  const cv = document.createElement('canvas');
  cv.width = 384; cv.height = 216;
  const g = cv.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 216);
  sky.addColorStop(0, '#3f7fd6'); sky.addColorStop(0.6, '#f5b971'); sky.addColorStop(1, '#f08a5d');
  g.fillStyle = sky; g.fillRect(0, 0, 384, 216);
  g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(290, 110, 30, 0, 7); g.fill();
  g.fillStyle = '#2f6b4f'; g.beginPath(); g.moveTo(0, 170); g.quadraticCurveTo(110, 120, 220, 165); g.quadraticCurveTo(300, 195, 384, 150); g.lineTo(384, 216); g.lineTo(0, 216); g.fill();
  g.fillStyle = '#1e4a37'; g.beginPath(); g.moveTo(0, 195); g.quadraticCurveTo(160, 160, 384, 200); g.lineTo(384, 216); g.lineTo(0, 216); g.fill();
  g.fillStyle = '#e8b08f'; g.beginPath(); g.ellipse(110, 120, 26, 32, 0, 0, 7); g.fill();
  g.fillStyle = '#3b2418'; g.beginPath(); g.ellipse(110, 98, 28, 18, 0, Math.PI, 0); g.fill();
  g.fillStyle = '#c0392b'; g.fillRect(80, 150, 60, 66);
  return cv;
}

function drawThumb(cv, filterId) {
  const g = cv.getContext('2d', { willReadFrequently: true });
  const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
  const k = Math.max(TW / sw, TH / sh);
  const fake = { filter: filterId ? { id: filterId, amount: 100 } : null, color: {} };
  g.clearRect(0, 0, TW, TH);
  g.filter = cssFilter({ ...lookOf(fake), blur: lookOf(fake).blur }, 0, TH * 3);
  g.drawImage(source, (TW - sw * k) / 2, (TH - sh * k) / 2, sw * k, sh * k);
  g.filter = 'none';
  if (filterId && needsPixels(fake)) postProcess(g, TW, TH, fake, 0);
}

function activeFilterId() {
  const c = target();
  if (c) return c.filter?.id || null;
  const ids = new Set(state.clips.filter(isVisualMedia).map((x) => x.filter?.id || null));
  return ids.size === 1 ? [...ids][0] : undefined;
}

function renderControls() {
  const c = target();
  const n = state.clips.filter(isVisualMedia).length;
  $('filterTarget').textContent = c
    ? 'Le filtre s\'applique au clip sélectionné.'
    : n ? `Aucun clip sélectionné : le filtre s'applique aux ${n} clips vidéo et photo.` : 'Importe une vidéo ou une photo pour appliquer un filtre.';
  const f = c?.filter?.id ? filterById(c.filter.id) : null;
  $('filterAmountRow').hidden = !f;
  if (f) {
    $('filterAmount').value = c.filter.amount ?? 100;
    $('filterAmountVal').textContent = `${c.filter.amount ?? 100} %`;
  }
  const active = activeFilterId();
  document.querySelectorAll('#filterGrid .flt-card').forEach((b) => b.classList.toggle('active', (b.dataset.id || null) === active));
}

export async function renderFilters() {
  const chips = $('filterCats');
  chips.innerHTML = ['Tous', ...CATS].map((c) => `<button data-cat="${c}" class="${c === current ? 'active' : ''}">${c}</button>`).join('');
  chips.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = () => { current = b.dataset.cat; renderFilters(); }; });
  const cats = current === 'Tous' ? CATS : [current];
  $('filterGrid').innerHTML = (current === 'Tous' ? `<div class="flt-grid"><button class="flt-card" data-id=""><canvas width="${TW}" height="${TH}"></canvas><span>Aucun</span></button></div>` : '') +
    cats.map((cat) => `<h3 class="gallery-h">${cat}</h3><div class="flt-grid">${FILTERS.filter((f) => f.cat === cat).map((f) => `
      <button class="flt-card" data-id="${f.id}" title="Filtre « ${f.name} »"><canvas width="${TW}" height="${TH}"></canvas><span>${f.name}</span></button>`).join('')}</div>`).join('');
  await pickSource();
  document.querySelectorAll('#filterGrid .flt-card').forEach((b) => {
    drawThumb(b.querySelector('canvas'), b.dataset.id || null);
    b.onclick = () => apply(b.dataset.id || null);
  });
  renderControls();
}

function apply(id) {
  const c = target();
  const list = c ? [c] : state.clips.filter(isVisualMedia);
  if (!list.length) { toast('Importe d\'abord une vidéo ou une photo.', 'error'); return; }
  checkpoint();
  for (const x of list) x.filter = id ? { id, amount: x.filter?.amount ?? 100 } : null;
  emit();
  const name = id ? filterById(id).name : null;
  toast(name ? `Filtre « ${name} » appliqué${list.length > 1 ? ` à ${list.length} clips` : ''}` : 'Filtre retiré');
}

// intensité
let sliding = false;
$('filterAmount').oninput = (e) => {
  const c = target();
  if (!c?.filter) return;
  if (!sliding) { checkpoint(); sliding = true; }
  c.filter.amount = +e.target.value;
  $('filterAmountVal').textContent = `${c.filter.amount} %`;
  emit('props');
};
$('filterAmount').onchange = () => { sliding = false; };
$('filterRemove').onclick = () => apply(null);
$('filterAll').onclick = () => {
  const c = target();
  if (!c?.filter) return;
  const all = state.clips.filter(isVisualMedia);
  checkpoint();
  for (const x of all) x.filter = { ...c.filter };
  emit();
  toast(`Filtre appliqué à ${all.length} clips`);
};

/** À appeler quand la sélection ou les clips changent, si le panneau est ouvert. */
let lastKey = '';
export function refreshFilters() {
  if ($('filterGrid').closest('.tool-panel').hidden) return;
  const c = target();
  const key = `${c?.id || ''}|${c ? mediaOf(c)?.id : ''}|${state.clips.length}`;
  if (key !== lastKey) { lastKey = key; renderFilters(); }
  else renderControls();
}
