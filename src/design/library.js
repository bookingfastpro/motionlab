// Bibliothèque d'éléments : catégories, recherche et vignettes, communes au web, à Windows et à l'iPhone.
import { ART } from './art.js';
import { SHAPES, imageLayer } from './model.js';
import { MASKS, maskRatio, isLine } from './shapes.js';

/** Sans accents ni majuscules, pour chercher « etoile » comme « Étoile ». */
export const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, ' ').toLowerCase().trim();
export const ART_CATS = [...new Set(Object.values(ART).map((a) => a.cat))];
export const artOf = (cat) => Object.entries(ART).filter(([, a]) => a.cat === cat);
export const SHAPE_IDS = Object.keys(SHAPES).filter((s) => !isLine(s)), LINE_IDS = Object.keys(SHAPES).filter(isLine);
export const MOCKUP_IDS = Object.entries(ART).filter(([, a]) => a.cat.startsWith('Maquettes')).map(([id]) => id);

// mots que l'on tape sans qu'ils soient dans le nom ni dans la catégorie
const MORE = [
  [/coeur|amour/, 'love saint valentin'], [/promo|solde|%|prix|offre|pourcentage/, 'reduction vente soldes promo'], [/cadeau|sapin|flocon|noel/, 'noel fete anniversaire'],
  [/telephone|smartphone|mobile|story/, 'telephone iphone smartphone ecran'], [/ordinateur|ecran|bureau/, 'mac pc laptop'], [/polaroid|photo|cadre/, 'image souvenir'],
  [/fleur|feuille|plante|vegetal|botani/, 'nature printemps'], [/fusee|graph|histogramme|cible/, 'business croissance objectif'], [/tee|t-shirt|sweat|tote/, 'vetement textile mode'],
  [/trophee|medaille|couronne|podium/, 'gagnant victoire champion'], [/fleche/, 'direction pointer'], [/abonne|like|j aime|pouce/, 'reseaux sociaux instagram'], [/ballon|confetti|fete/, 'anniversaire fete'],
];
export function matches(query, ...texts) {
  const q = fold(query);
  if (!q) return true;
  let t = fold(texts.join(' '));
  for (const [re, w] of MORE) if (re.test(t)) t += ` ${w}`;
  // pluriel toléré : « etoiles » trouve « etoile »
  return q.split(/\s+/).every((w) => t.includes(w) || (w.length > 3 && /[sx]$/.test(w) && t.includes(w.slice(0, -1))));
}
export const searchArt = (query) => Object.entries(ART).filter(([, a]) => matches(query, a.name, a.cat));

/** Cadre photo vide à la forme demandée, à ses bonnes proportions et centré. */
export function frameLayer(d, mask) {
  const s = Math.min(d.w, d.h) * 0.45, r = maskRatio(mask), w = Math.round(r >= 1 ? s : s * r), h = Math.round(r >= 1 ? s / r : s);
  return imageLayer(d, null, { w, h, x: (d.w - w) / 2, y: (d.h - h) / 2, mask, radius: mask === 'rounded' ? 0.15 : 0, name: `Cadre ${MASKS[mask] || ''}`.trim() });
}
/** Change la forme d'une photo : le cadre prend les proportions de la forme, la photo est recadrée au centre. */
export function reshape(layer, mask, media) {
  layer.mask = mask;
  if (['none', 'rounded', 'tornBlock', 'brushBlock'].includes(mask)) return;
  const r = maskRatio(mask), cx = layer.x + layer.w / 2, cy = layer.y + layer.h / 2;
  if (Math.abs(layer.w / layer.h - r) < 0.01) return;
  const s = r >= 1 ? Math.min(layer.w, layer.h * r) : Math.min(layer.w, layer.h * r);
  layer.w = s; layer.h = s / r; layer.x = cx - layer.w / 2; layer.y = cy - layer.h / 2;
  if (media?.w) { const k = (media.w / media.h) / r; layer.crop = k > 1 ? { x: (1 - 1 / k) / 2, y: 0, w: 1 / k, h: 1 } : { x: 0, y: (1 - k) / 2, w: 1, h: k }; }
}
/** Dessine la vignette d'une illustration, centrée dans un carré de `size`. */
export function drawArtThumb(g, id, size, pad = 6) {
  const a = ART[id], box = size - pad * 2, w = a.ratio >= 1 ? box : box * a.ratio, h = a.ratio >= 1 ? box / a.ratio : box;
  g.save(); g.translate((size - w) / 2, (size - h) / 2);
  a.draw(g, w, h, a.colors); if (a.top) a.draw(g, w, h, a.colors, 'top');
  g.restore();
}
/** Web : ne dessine une vignette que lorsqu'elle arrive à l'écran (la bibliothèque en compte plusieurs centaines). */
export function lazyArt(body) {
  body.artWatch?.disconnect();
  let root = body;
  while (root && root !== document.body && !/auto|scroll/.test(getComputedStyle(root).overflowY)) root = root.parentElement;
  const queue = [];
  let busy = false;
  const run = () => {
    const start = performance.now();
    while (queue.length && performance.now() - start < 8) { const b = queue.shift(); if (b.isConnected) drawArtThumb(b.querySelector('canvas').getContext('2d'), b.dataset.art, 88); }
    if (queue.length) requestAnimationFrame(run); else busy = false;
  };
  const watch = new IntersectionObserver((list) => {
    for (const e of list) if (e.isIntersecting) { watch.unobserve(e.target); queue.push(e.target); }
    if (queue.length && !busy) { busy = true; requestAnimationFrame(run); }
  }, { root: root === document.body ? null : root, rootMargin: '300px 0px' });
  body.artWatch = watch;
  body.querySelectorAll('[data-art]').forEach((b) => watch.observe(b));
}
