import {drawDemo} from './demoArt.js';
import {autoPreview} from './galleryLoop.js';
import { state, emit, checkpoint, selectedClip, clipType, mediaOf } from './state.js';
import { FILTERS, filterById, lookOf, cssFilter, postProcess, needsPixels } from './effects.js';
import { toast } from './ui.js';

const $ = (id) => document.getElementById(id);
const TW = 192, TH = 108;
const CATS = [...new Set(FILTERS.map((f) => f.cat))];
let current = 'Tous';
const source=document.createElement('canvas');
source.width=TW; source.height=TH;
drawDemo(source.getContext('2d'),TW,TH);

const isVisualMedia = (c) => c && (clipType(c) === 'video' || clipType(c) === 'image');

/** Clip concerné : le clip sélectionné, sinon aucun (le filtre ira à tous les clips). */
const target = () => (isVisualMedia(selectedClip()) ? selectedClip() : null);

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

  document.querySelectorAll('#filterGrid .flt-card').forEach((b) => {
    const cv=b.querySelector('canvas');
    const original=document.createElement('canvas');
    original.width=TW;original.height=TH;
    const ctx=cv.getContext('2d');
    let ready=false;
    autoPreview(cv,t=>{
      if(!ready){drawThumb(original,b.dataset.id||null);ready=true;}
      const d=t==null?0:.021*(1-Math.cos(t*1.6));
      ctx.drawImage(original,-TW*d,-TH*d,TW*(1+2*d),TH*(1+2*d));
    });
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
