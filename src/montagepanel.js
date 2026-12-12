// Panneau « Modèles » : galerie animée des modèles de montage, choix des médias, création.
import { state, importFiles, importNative, projectDuration } from './state.js';
import { MONTAGES, MONTAGE_CATS, layersOf, drawMontage, applyMontage, aspectRatio } from './montages.js';
import { hasNativeImport, nativePick, haptic } from './native.js';
import { toast } from './ui.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let hooks = { closeSheet: () => {}, seek: () => {}, isPhone: () => false };
let cat = 'Tous';
let built = '';
let current = null; // modèle ouvert
let chosen = []; // médias choisis, par emplacement
let busy = false;

// calques mis en cache par modèle et par format
const layerCache = new Map();
function layersFor(m) {
  const A = aspectRatio();
  const key = `${m.id}@${A.toFixed(4)}`;
  if (!layerCache.has(key)) layerCache.set(key, layersOf(m, A));
  return layerCache.get(key);
}
const stillTime = (m) => m.still ?? Math.min(m.dur - 0.4, m.dur * 0.55);

function sizeCanvas(cv, cssW) {
  const A = aspectRatio();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(cssW * dpr), H = Math.round(cssW / A * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  return [W, H];
}
function paint(cv, m, t) {
  const [W, H] = sizeCanvas(cv, cv.clientWidth || 150);
  drawMontage(cv.getContext('2d'), layersFor(m), t, W, H);
}

// ---------- galerie ----------
let io = null;
function renderList() {
  const A = aspectRatio();
  const key = `${cat}|${A.toFixed(4)}`;
  if (key === built) return;
  built = key;
  $('mtCats').innerHTML = ['Tous', ...MONTAGE_CATS].map((c) => `<button type="button" data-cat="${esc(c)}" class="${c === cat ? 'active' : ''}">${esc(c)}</button>`).join('');
  const list = MONTAGES.filter((m) => cat === 'Tous' || m.cat === cat);
  const grid = $('mtGrid');
  grid.style.setProperty('--mt-ar', String(A));
  grid.innerHTML = list.map((m) => `
    <button type="button" class="mt-card" data-id="${m.id}" aria-label="${esc(`${m.name}, ${m.slots} média${m.slots > 1 ? 's' : ''}`)}">
      <canvas></canvas>
      <span class="mt-card-txt"><b>${esc(m.name)}</b><small>${m.slots} média${m.slots > 1 ? 's' : ''} · ${m.dur} s</small></span>
    </button>`).join('');
  io?.disconnect();
  io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      io.unobserve(en.target);
      const m = MONTAGES.find((x) => x.id === en.target.dataset.id);
      paint(en.target.querySelector('canvas'), m, stillTime(m));
    }
  }, { root: null, rootMargin: '200px' });
  grid.querySelectorAll('.mt-card').forEach((card) => {
    io.observe(card);
    const m = MONTAGES.find((x) => x.id === card.dataset.id);
    const cv = card.querySelector('canvas');
    let raf = 0;
    // survol à la souris : le modèle joue son animation (au doigt, toucher ouvre directement le modèle)
    card.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || reduceMotion()) return;
      const t0 = performance.now();
      const step = () => { paint(cv, m, ((performance.now() - t0) / 1000) % m.dur); raf = requestAnimationFrame(step); };
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(step);
    });
    card.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); raf = 0; paint(cv, m, stillTime(m)); });
    card.onclick = () => { cancelAnimationFrame(raf); openDetail(m); };
  });
}

// ---------- détail : aperçu animé + choix des médias ----------
let bigRaf = 0, bigT0 = 0;
function loopBig() {
  cancelAnimationFrame(bigRaf);
  const cv = $('mtBig');
  bigT0 = performance.now();
  const step = () => {
    if (!current || $('mtDetail').hidden || !cv.isConnected || !cv.offsetParent) { bigRaf = 0; return; }
    const t = reduceMotion() ? stillTime(current) : ((performance.now() - bigT0) / 1000) % current.dur;
    paint(cv, current, t);
    bigRaf = requestAnimationFrame(step);
  };
  bigRaf = requestAnimationFrame(step);
}

const usable = () => state.media.filter((m) => !m.gen && !m.pending && (m.type === 'video' || m.type === 'image'));
const thumbOf = (m) => m?.thumb || (m?.type === 'image' ? m.url : '');

function openDetail(m) {
  haptic?.('light');
  current = m;
  chosen = Array(m.slots).fill(null);
  $('mtList').hidden = true;
  $('mtDetail').hidden = false;
  $('mtName').textContent = m.name;
  $('mtInfo').textContent = `${m.cat} · ${m.slots} média${m.slots > 1 ? 's' : ''} · ${m.dur} secondes`;
  $('mtBig').style.aspectRatio = String(aspectRatio());
  renderPick();
  $('mtDetail').scrollTop = 0;
  $('mtDetail').closest('.drawer')?.scrollTo?.({ top: 0 });
  loopBig();
}
function closeDetail() {
  current = null;
  cancelAnimationFrame(bigRaf);
  $('mtDetail').hidden = true;
  $('mtList').hidden = false;
}

function renderPick() {
  if (!current) return;
  const next = chosen.indexOf(null);
  $('mtSlots').innerHTML = chosen.map((id, i) => {
    const m = id && state.media.find((x) => x.id === id);
    const th = thumbOf(m);
    return `<button type="button" class="mt-slot${m ? ' filled' : ''}${i === next ? ' next' : ''}" data-slot="${i}" aria-label="${m ? `Emplacement ${i + 1} : ${esc(m.name)}. Toucher pour retirer` : `Emplacement ${i + 1}, vide`}">
      ${th ? `<img src="${esc(th)}" alt="" onerror="this.remove()" />` : ''}<span>${i + 1}</span></button>`;
  }).join('');
  const lib = usable();
  $('mtLib').innerHTML = lib.length ? lib.map((m) => {
    const n = chosen.indexOf(m.id);
    const th = thumbOf(m);
    return `<button type="button" class="mt-lib-item${n >= 0 ? ' on' : ''}" data-id="${m.id}" aria-pressed="${n >= 0}" aria-label="${esc(m.name)}">
      ${th ? `<img src="${esc(th)}" alt="" onerror="this.remove()" />` : ''}${n >= 0 ? `<span class="mt-badge">${n + 1}</span>` : ''}
      ${m.type === 'video' && isFinite(m.duration) ? `<small>${Math.round(m.duration)} s</small>` : ''}</button>`;
  }).join('') : '<p class="hint">Aucun média dans ce projet. Touche « Importer » pour choisir tes vidéos ou photos.</p>';
  const empty = chosen.filter((x) => !x).length;
  $('mtHint').textContent = empty === current.slots
    ? `Choisis ${current.slots} média${current.slots > 1 ? 's' : ''} dans l'ordre : le 1 apparaît en premier. Le son vient du 1.`
    : empty ? `Encore ${empty} à choisir. Les emplacements vides recevront une image à remplacer plus tard.` : 'Tout est prêt.';
  $('mtApplyLabel').textContent = busy ? 'Création…' : empty && empty < current.slots ? `Créer (${empty} vide${empty > 1 ? 's' : ''})` : 'Créer le montage';
  $('mtApply').disabled = busy;
}

function fill(ids) {
  for (const id of ids) {
    const i = chosen.indexOf(null);
    if (i < 0) break;
    if (!chosen.includes(id)) chosen[i] = id;
  }
  renderPick();
}

async function importInto() {
  try {
    let ids;
    if (hasNativeImport) ids = await importNative(nativePick);
    else { $('mtFile').click(); return; }
    fill(ids);
  } catch (err) { toast(`Import impossible : ${err.message}`, 'error'); }
}

async function apply() {
  if (!current || busy) return;
  busy = true;
  renderPick();
  const m = current;
  try {
    const at = state.clips.length ? projectDuration() : 0;
    await applyMontage(m, chosen, at);
    hooks.seek(at);
    const empty = chosen.filter((x) => !x).length;
    toast(empty
      ? `Modèle « ${m.name} » ajouté. Touche un emplacement numéroté puis « Remplacer le média ».`
      : `Modèle « ${m.name} » ajouté${at > 0 ? ' à la fin du montage' : ''}.`);
    closeDetail();
    if (hooks.isPhone()) hooks.closeSheet();
  } catch (err) {
    console.error(err);
    toast(`Le modèle n'a pas pu être créé : ${err.message}`, 'error');
  } finally {
    busy = false;
    renderPick();
  }
}

export function initMontages(h) {
  hooks = { ...hooks, ...h };
  $('mtCats').onclick = (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    cat = b.dataset.cat;
    renderList();
  };
  $('mtBack').onclick = closeDetail;
  $('mtSlots').onclick = (e) => {
    const b = e.target.closest('[data-slot]');
    if (!b) return;
    chosen[+b.dataset.slot] = null;
    renderPick();
  };
  $('mtLib').onclick = (e) => {
    const b = e.target.closest('[data-id]');
    if (!b) return;
    const i = chosen.indexOf(b.dataset.id);
    if (i >= 0) chosen[i] = null;
    else fill([b.dataset.id]);
    renderPick();
  };
  $('mtImport').onclick = importInto;
  $('mtFile').onchange = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length) fill(await importFiles(files));
  };
  $('mtApply').onclick = apply;
  document.fonts?.ready?.then(() => { built = ''; layerCache.clear(); if (!$('mtList').hidden && $('mtGrid').offsetParent) renderList(); });
}

/** À l'ouverture du panneau : galerie à jour (format du projet) ; le détail reprend son animation. */
export function openMontages() {
  if (current && !$('mtDetail').hidden) { $('mtBig').style.aspectRatio = String(aspectRatio()); renderPick(); loopBig(); return; }
  renderList();
}
/** Les médias du projet ont changé : liste du détail à jour. */
export function montageMediaChanged() { if (current && !$('mtDetail').hidden) renderPick(); }
/** Format changé : la galerie sera redessinée à la prochaine ouverture. */
export function montageAspectChanged() { built = ''; }
