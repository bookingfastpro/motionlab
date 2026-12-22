// Mode Image (designs façon Canva) : modèle de données et opérations, sans DOM.
// Partagé par l'éditeur web/Windows et l'app iPhone (rendu Canvas 2D d'un côté, Skia de l'autre).
//
// Un design = { kind:'design', w, h, unit, dpi, media:[{id,name,w,h,file?}], pages:[{ id, bg, layers }] }.
// Chaque calque a une boîte (x, y, w, h en pixels du design), une rotation en degrés autour de son centre,
// une opacité, et des drapeaux locked / hidden. Les groupes portent leurs enfants en coordonnées relatives.
import { isLine } from './shapes.js';
import { MORE_SHAPES } from './moreShapes.js';

let serial = 0;
const SESSION = Math.random().toString(36).slice(2, 6);
export const uid = (p = 'l') => `${p}${SESSION}${(serial++).toString(36)}`;
const clone = (v) => JSON.parse(JSON.stringify(v));

// ---------- formats ----------
const mm = (v, dpi = 300) => Math.round(v / 25.4 * dpi);
export const FORMATS = [
  { id: 'ig-post', name: 'Publication Instagram', cat: 'Réseaux sociaux', w: 1080, h: 1080 },
  { id: 'ig-portrait', name: 'Publication portrait', cat: 'Réseaux sociaux', w: 1080, h: 1350 },
  { id: 'story', name: 'Story, Reel, TikTok', cat: 'Réseaux sociaux', w: 1080, h: 1920 },
  { id: 'yt-thumb', name: 'Miniature YouTube', cat: 'Réseaux sociaux', w: 1280, h: 720 },
  { id: 'fb-post', name: 'Publication Facebook', cat: 'Réseaux sociaux', w: 1200, h: 630 },
  { id: 'fb-cover', name: 'Couverture Facebook', cat: 'Réseaux sociaux', w: 1640, h: 624 },
  { id: 'li-banner', name: 'Bannière LinkedIn', cat: 'Réseaux sociaux', w: 1584, h: 396 },
  { id: 'x-post', name: 'Publication X', cat: 'Réseaux sociaux', w: 1600, h: 900 },
  { id: 'pinterest', name: 'Épingle Pinterest', cat: 'Réseaux sociaux', w: 1000, h: 1500 },
  { id: 'presentation', name: 'Présentation 16:9', cat: 'Documents', w: 1920, h: 1080 },
  { id: 'a4', name: 'Affiche A4', cat: 'Impression', w: mm(210), h: mm(297), unit: 'mm', print: true },
  { id: 'a3', name: 'Affiche A3', cat: 'Impression', w: mm(297), h: mm(420), unit: 'mm', print: true },
  { id: 'a5', name: 'Flyer A5', cat: 'Impression', w: mm(148), h: mm(210), unit: 'mm', print: true },
  { id: 'card', name: 'Carte de visite', cat: 'Impression', w: mm(85), h: mm(55), unit: 'mm', print: true },
  { id: 'menu', name: 'Menu (A4)', cat: 'Impression', w: mm(210), h: mm(297), unit: 'mm', print: true },
  { id: 'logo', name: 'Logo', cat: 'Marque', w: 1000, h: 1000 },
  { id: 'email', name: 'En-tête d’e-mail', cat: 'Marque', w: 1200, h: 400 },
];
export const formatOf = (id) => FORMATS.find((f) => f.id === id);
/** Taille affichée à l'utilisateur : mm pour l'impression, px sinon. */
export function sizeLabel(d) {
  if (d.unit === 'mm') return `${Math.round(d.w / (d.dpi || 300) * 25.4)} × ${Math.round(d.h / (d.dpi || 300) * 25.4)} mm`;
  return `${d.w} × ${d.h} px`;
}
export function customFormat(w, h, unit = 'px', dpi = 300) {
  const W = unit === 'mm' ? mm(w, dpi) : unit === 'cm' ? mm(w * 10, dpi) : Math.round(w);
  const H = unit === 'mm' ? mm(h, dpi) : unit === 'cm' ? mm(h * 10, dpi) : Math.round(h);
  if (!(W >= 16 && H >= 16 && W <= 12000 && H <= 12000)) throw new Error('Taille entre 16 et 12 000 pixels');
  return { id: 'custom', name: 'Taille personnalisée', w: W, h: H, unit: unit === 'px' ? 'px' : 'mm', print: unit !== 'px' };
}

// ---------- création ----------
export function newPage(bg = { type: 'color', color: '#ffffff' }) {
  return { id: uid('pg'), bg: clone(bg), layers: [] };
}
export function createDesign(format = FORMATS[0]) {
  return {
    kind: 'design', version: 1, format: format.id, w: format.w, h: format.h,
    unit: format.unit || 'px', dpi: 300, media: [], pages: [newPage()],
  };
}

const BASE = { rot: 0, opacity: 1, locked: false, hidden: false };
export const TEXT_PRESETS = {
  title: { text: 'Ajouter un titre', size: 0.085, weight: 800, font: 'Montserrat' },
  subtitle: { text: 'Ajouter un sous-titre', size: 0.05, weight: 600, font: 'Montserrat' },
  body: { text: 'Ajouter un peu de texte', size: 0.032, weight: 400, font: 'Montserrat' },
};
/** Calque texte. `size` (dans les préréglages) est une fraction du petit côté du design. */
export function textLayer(d, kind = 'title', over = {}) {
  const p = TEXT_PRESETS[kind] || TEXT_PRESETS.title;
  const px = Math.round(Math.min(d.w, d.h) * p.size);
  const w = Math.round(d.w * 0.8);
  const h = Math.round(px * 1.3);
  return {
    ...BASE, id: uid(), type: 'text', name: kind === 'title' ? 'Titre' : kind === 'subtitle' ? 'Sous-titre' : 'Texte',
    x: Math.round((d.w - w) / 2), y: Math.round((d.h - h) / 2), w, h,
    text: p.text, font: p.font, size: px, weight: p.weight, italic: false, underline: false, strike: false, upper: false,
    align: 'center', color: '#1b1a22', lineHeight: 1.2, letter: 0, list: 'none',
    stroke: null, shadow: null, highlight: null, curve: 0, gradient: null, autoSize: true,
    ...over,
  };
}
export const SHAPES = {
  rect: 'Rectangle', rounded: 'Rectangle arrondi', ellipse: 'Cercle', triangle: 'Triangle', diamond: 'Losange',
  pentagon: 'Pentagone', hexagon: 'Hexagone', star: 'Étoile', star4: 'Étoile 4 branches', heart: 'Cœur',
  arrow: 'Flèche', arrowLeft: 'Flèche gauche', chevron: 'Chevron', bubble: 'Bulle', cloud: 'Nuage',
  cross: 'Croix', line: 'Ligne', dashed: 'Ligne pointillée', arrowLine: 'Ligne fléchée', burst: 'Éclat',
  ...Object.fromEntries(Object.entries(MORE_SHAPES).map(([id, s]) => [id, s.name])),
};
export function shapeLayer(d, shape = 'rect', over = {}) {
  const line = isLine(shape), more = MORE_SHAPES[shape];
  const s = Math.round(Math.min(d.w, d.h) * 0.3);
  let w = line ? Math.round(d.w * 0.5) : s, h = line ? Math.max(8, Math.round(s * 0.04)) : s;
  const thick = h;
  if (more && line) { w = Math.round(d.w * (more.w || 0.5)); h = Math.max(8, Math.round(w * more.h)); if (h > d.h * 0.8) { w = Math.max(8, Math.round(w * d.h * 0.8 / h)); h = Math.round(d.h * 0.8); } }
  else if (more) { if (more.ratio > 1) w = Math.round(s * Math.min(1.7, more.ratio)); h = Math.round(w / more.ratio); }
  return {
    ...BASE, id: uid(), type: 'shape', shape, name: SHAPES[shape] || 'Forme',
    x: Math.round((d.w - w) / 2), y: Math.round((d.h - h) / 2), w, h,
    fill: line ? null : '#7c5cff', gradient: null, stroke: line ? '#1b1a22' : null,
    strokeWidth: line ? thick : 0, dash: shape === 'dashed' ? 'dash' : more?.dash || 'solid', radius: shape === 'rounded' ? 0.2 : 0,
    shadow: null, ...over,
  };
}
/** Photo (ou cadre vide si `media` est absent : un emplacement où déposer une photo). */
export function imageLayer(d, media, over = {}) {
  const ratio = media?.w && media?.h ? media.w / media.h : 1;
  let w = d.w * 0.6, h = w / ratio;
  if (h > d.h * 0.6) { h = d.h * 0.6; w = h * ratio; }
  return {
    ...BASE, id: uid(), type: 'image', name: media?.name || 'Cadre photo', media: media?.id || null,
    x: Math.round((d.w - w) / 2), y: Math.round((d.h - h) / 2), w: Math.round(w), h: Math.round(h),
    crop: { x: 0, y: 0, w: 1, h: 1 }, flipX: false, flipY: false, mask: 'none', radius: 0,
    adjust: { brightness: 0, contrast: 0, saturation: 0, temperature: 0, blur: 0, sepia: 0, gray: 0, hue: 0, vignette: 0 },
    filter: null, stroke: null, shadow: null, fade: null, warp: null, ...over,
  };
}
export function drawLayer(points, over = {}) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const pad = (over.width || 8) / 2;
  const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad;
  const w = Math.max(1, Math.max(...xs) + pad - x), h = Math.max(1, Math.max(...ys) + pad - y);
  return {
    ...BASE, id: uid(), type: 'draw', name: 'Dessin', x, y, w, h,
    // points relatifs à la boîte (0..1), pour suivre les redimensionnements
    points: points.map(([px, py]) => [(px - x) / w, (py - y) / h]),
    color: '#1b1a22', width: 8, pen: 'pen', ...over,
  };
}
export function qrLayer(d, value = 'https://', over = {}) {
  const s = Math.round(Math.min(d.w, d.h) * 0.3);
  return { ...BASE, id: uid(), type: 'qr', name: 'QR code', value, color: '#000000', bg: '#ffffff',
    x: Math.round((d.w - s) / 2), y: Math.round((d.h - s) / 2), w: s, h: s, ...over };
}

// ---------- accès ----------
export const layerById = (page, id) => findLayer(page.layers, id);
function findLayer(list, id) {
  for (const l of list) {
    if (l.id === id) return l;
    if (l.type === 'group') { const f = findLayer(l.children, id); if (f) return f; }
  }
  return null;
}
const selected = (page, ids) => page.layers.filter((l) => ids.includes(l.id));

// ---------- géométrie ----------
/** Boîte englobante (non tournée) d'un calque tourné. */
export function bounds(l) {
  const a = (l.rot || 0) * Math.PI / 180;
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const w = l.w * c + l.h * s, h = l.w * s + l.h * c;
  const cx = l.x + l.w / 2, cy = l.y + l.h / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}
export function unionBounds(list) {
  if (!list.length) return null;
  const b = list.map(bounds);
  const x = Math.min(...b.map((r) => r.x)), y = Math.min(...b.map((r) => r.y));
  return { x, y, w: Math.max(...b.map((r) => r.x + r.w)) - x, h: Math.max(...b.map((r) => r.y + r.h)) - y };
}
/** Point (px, py) du design dans le repère du calque (0..w, 0..h), rotation comprise. */
export function toLocal(l, px, py) {
  const a = -(l.rot || 0) * Math.PI / 180, cx = l.x + l.w / 2, cy = l.y + l.h / 2;
  const dx = px - cx, dy = py - cy;
  return [dx * Math.cos(a) - dy * Math.sin(a) + l.w / 2, dx * Math.sin(a) + dy * Math.cos(a) + l.h / 2];
}
/** Calque visible le plus haut sous le point (les calques verrouillés restent sélectionnables). */
export function hitLayer(page, px, py) {
  for (let i = page.layers.length - 1; i >= 0; i--) {
    const l = page.layers[i];
    if (l.hidden) continue;
    const [lx, ly] = toLocal(l, px, py);
    const pad = l.type === 'shape' && l.h < 24 ? 12 : 0; // lignes fines : zone de clic élargie
    if (lx >= -pad && ly >= -pad && lx <= l.w + pad && ly <= l.h + pad) return l;
  }
  return null;
}
/** Calques dont la boîte touche le rectangle de sélection (glisser sur le fond). */
export function layersInRect(page, r) {
  return page.layers.filter((l) => {
    if (l.hidden || l.locked) return false;
    const b = bounds(l);
    return b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y;
  });
}

// ---------- aimantation ----------
/**
 * Aimante une boîte en déplacement aux bords et au centre de la page et des autres calques.
 * Renvoie le décalage à appliquer et les repères à dessiner ({ axis:'x'|'y', pos, from, to }).
 */
export function snapMove(box, page, d, ignore = [], threshold = 6) {
  const targets = { x: [0, d.w / 2, d.w], y: [0, d.h / 2, d.h] };
  const spans = { x: [], y: [] };
  for (const l of page.layers) {
    if (ignore.includes(l.id) || l.hidden) continue;
    const b = bounds(l);
    targets.x.push(b.x, b.x + b.w / 2, b.x + b.w);
    targets.y.push(b.y, b.y + b.h / 2, b.y + b.h);
    spans.x.push([b.x, b.x + b.w / 2, b.x + b.w, b.y, b.y + b.h]);
    spans.y.push([b.y, b.y + b.h / 2, b.y + b.h, b.x, b.x + b.w]);
  }
  const best = (edges, list) => {
    let hit = null;
    for (const e of edges) for (const t of list) {
      const dist = Math.abs(t - e);
      if (dist <= threshold && (!hit || dist < Math.abs(hit.delta))) hit = { delta: t - e, pos: t };
    }
    return hit;
  };
  const hx = best([box.x, box.x + box.w / 2, box.x + box.w], targets.x);
  const hy = best([box.y, box.y + box.h / 2, box.y + box.h], targets.y);
  const guides = [];
  const dx = hx ? hx.delta : 0, dy = hy ? hy.delta : 0;
  if (hx) guides.push({ axis: 'x', pos: hx.pos, from: Math.min(0, box.y + dy), to: Math.max(d.h, box.y + dy + box.h) });
  if (hy) guides.push({ axis: 'y', pos: hy.pos, from: Math.min(0, box.x + dx), to: Math.max(d.w, box.x + dx + box.w) });
  return { dx, dy, guides };
}
/** Rotation aimantée tous les 15° (et à 0, 90, 180, 270 en priorité). */
export function snapAngle(deg, threshold = 4) {
  const n = ((deg % 360) + 360) % 360;
  for (const step of [90, 45, 15]) {
    const t = Math.round(n / step) * step;
    if (Math.abs(t - n) <= threshold) return t % 360;
  }
  return n;
}

// ---------- organisation ----------
export function addLayer(page, layer, index = page.layers.length) {
  page.layers.splice(index, 0, layer);
  return layer;
}
export function removeLayers(page, ids) {
  page.layers = page.layers.filter((l) => !ids.includes(l.id) || l.locked);
}
/** Ordre d'empilement : 'front' (premier plan), 'back' (arrière-plan), 'forward', 'backward'. */
export function reorder(page, ids, how) {
  const list = page.layers;
  const moving = list.filter((l) => ids.includes(l.id));
  if (!moving.length) return;
  if (how === 'front' || how === 'back') {
    const rest = list.filter((l) => !ids.includes(l.id));
    page.layers = how === 'front' ? [...rest, ...moving] : [...moving, ...rest];
    return;
  }
  const step = how === 'forward' ? 1 : -1;
  const order = step > 0 ? [...list.keys()].reverse() : [...list.keys()];
  for (const i of order) {
    if (!ids.includes(list[i].id)) continue;
    const j = i + step;
    if (j < 0 || j >= list.length || ids.includes(list[j].id)) continue;
    [list[i], list[j]] = [list[j], list[i]];
  }
}
export function moveLayerTo(page, id, index) {
  const i = page.layers.findIndex((l) => l.id === id);
  if (i < 0) return;
  const [l] = page.layers.splice(i, 1);
  page.layers.splice(Math.max(0, Math.min(page.layers.length, index)), 0, l);
}
export function duplicateLayers(page, ids, offset = 24) {
  const copies = [];
  for (const l of selected(page, ids)) {
    const c = renew(clone(l));
    c.x += offset; c.y += offset; c.locked = false;
    page.layers.splice(page.layers.indexOf(l) + 1 + copies.length, 0, c);
    copies.push(c);
  }
  return copies;
}
function renew(l) {
  l.id = uid();
  if (l.type === 'group') l.children.forEach(renew);
  return l;
}

/**
 * Aligne : un seul calque s'aligne sur la page, plusieurs sur leur boîte commune.
 * mode : left | center | right | top | middle | bottom.
 */
export function align(page, ids, mode, d) {
  const list = selected(page, ids).filter((l) => !l.locked);
  if (!list.length) return;
  const ref = list.length === 1 ? { x: 0, y: 0, w: d.w, h: d.h } : unionBounds(list);
  for (const l of list) {
    const b = bounds(l);
    let dx = 0, dy = 0;
    if (mode === 'left') dx = ref.x - b.x;
    if (mode === 'center') dx = ref.x + ref.w / 2 - (b.x + b.w / 2);
    if (mode === 'right') dx = ref.x + ref.w - (b.x + b.w);
    if (mode === 'top') dy = ref.y - b.y;
    if (mode === 'middle') dy = ref.y + ref.h / 2 - (b.y + b.h / 2);
    if (mode === 'bottom') dy = ref.y + ref.h - (b.y + b.h);
    l.x += dx; l.y += dy;
  }
}
/** Répartit l'espace également (3 calques ou plus), horizontalement ('x') ou verticalement ('y'). */
export function distribute(page, ids, axis) {
  const list = selected(page, ids).filter((l) => !l.locked);
  if (list.length < 3) return;
  const pos = axis === 'x' ? 'x' : 'y', size = axis === 'x' ? 'w' : 'h';
  const items = list.map((l) => ({ l, b: bounds(l) })).sort((a, b) => a.b[pos] - b.b[pos]);
  const first = items[0].b, last = items.at(-1).b;
  const total = items.reduce((s, i) => s + i.b[size], 0);
  const gap = (last[pos] + last[size] - first[pos] - total) / (items.length - 1);
  let at = first[pos];
  for (const { l, b } of items) {
    l[pos] += at - b[pos];
    at += b[size] + gap;
  }
}
export function group(page, ids) {
  const list = selected(page, ids).filter((l) => !l.locked);
  if (list.length < 2) return null;
  const box = unionBounds(list);
  const index = Math.max(...list.map((l) => page.layers.indexOf(l)));
  const g = { ...BASE, id: uid('g'), type: 'group', name: 'Groupe', ...box, children: [] };
  for (const l of list) g.children.push({ ...l, x: l.x - box.x, y: l.y - box.y });
  page.layers = page.layers.filter((l) => !list.includes(l));
  page.layers.splice(index - list.length + 1, 0, g);
  return g;
}
export function ungroup(page, id) {
  const i = page.layers.findIndex((l) => l.id === id && l.type === 'group');
  if (i < 0) return [];
  const g = page.layers[i];
  const kx = g.w / (g.ow || g.w), ky = g.h / (g.oh || g.h);
  const kids = g.children.map((c) => ({ ...c, x: g.x + c.x * kx, y: g.y + c.y * ky, w: c.w * kx, h: c.h * ky,
    opacity: (c.opacity ?? 1) * (g.opacity ?? 1) }));
  page.layers.splice(i, 1, ...kids);
  return kids;
}
/** Redimensionner un groupe : on garde sa taille d'origine (ow/oh) pour mettre ses enfants à l'échelle. */
export function resizeLayer(l, w, h) {
  if (l.type === 'group') { l.ow ??= l.w; l.oh ??= l.h; }
  if (l.type === 'text') {
    const k = h / l.h;
    if (Math.abs(k - 1) > 1e-3 && Math.abs(w / l.w - k) < 0.02) l.size = Math.max(4, l.size * k);
  }
  l.w = Math.max(4, w); l.h = Math.max(4, h);
}

// ---------- pages ----------
export function addPage(d, after = d.pages.length - 1) {
  const p = newPage(d.pages[after]?.bg);
  d.pages.splice(after + 1, 0, p);
  return p;
}
export function duplicatePage(d, index) {
  const p = clone(d.pages[index]);
  p.id = uid('pg');
  p.layers.forEach(renew);
  d.pages.splice(index + 1, 0, p);
  return p;
}
export function removePage(d, index) {
  if (d.pages.length > 1) d.pages.splice(index, 1);
}
export function movePage(d, from, to) {
  const [p] = d.pages.splice(from, 1);
  d.pages.splice(Math.max(0, Math.min(d.pages.length, to)), 0, p);
}

// ---------- redimensionner ----------
/**
 * Change le format du design en gardant la composition : chaque calque garde sa position relative
 * (centre en proportion de la page) et sa taille suit le plus petit des deux rapports.
 */
export function resizeDesign(d, format) {
  const out = clone(d);
  const kx = format.w / d.w, ky = format.h / d.h, k = Math.min(kx, ky);
  out.w = format.w; out.h = format.h; out.format = format.id; out.unit = format.unit || 'px';
  for (const p of out.pages) {
    for (const l of p.layers) {
      const cx = (l.x + l.w / 2) * kx, cy = (l.y + l.h / 2) * ky;
      // un calque qui couvrait toute la page la couvre encore
      const full = l.w >= d.w * 0.98 && l.h >= d.h * 0.98;
      const w = full ? format.w : l.w * k, h = full ? format.h : l.h * k;
      l.x = cx - w / 2; l.y = cy - h / 2;
      if (l.type === 'text') l.size *= k;
      if (l.type === 'draw') l.width *= k;
      if (l.strokeWidth) l.strokeWidth *= k;
      l.w = w; l.h = h;
    }
  }
  return out;
}

// ---------- historique ----------
export class History {
  constructor(limit = 80) { this.limit = limit; this.past = []; this.future = []; }
  push(d) {
    this.past.push(JSON.stringify(d));
    if (this.past.length > this.limit) this.past.shift();
    this.future.length = 0;
  }
  undo(d) {
    if (!this.past.length) return null;
    this.future.push(JSON.stringify(d));
    return JSON.parse(this.past.pop());
  }
  redo(d) {
    if (!this.future.length) return null;
    this.past.push(JSON.stringify(d));
    return JSON.parse(this.future.pop());
  }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
}

// ---------- couleurs ----------
/** Toutes les couleurs utilisées dans le design (fonds, textes, formes), sans doublon. */
export function documentColors(d) {
  const set = new Set();
  const add = (c) => { if (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) set.add(c.toLowerCase()); };
  const walk = (list) => {
    for (const l of list) {
      add(l.color); add(l.fill); add(l.stroke?.color ?? l.stroke); add(l.highlight?.color);
      l.gradient?.stops?.forEach((s) => add(s.color));
      if (l.type === 'group') walk(l.children);
    }
  };
  for (const p of d.pages) {
    add(p.bg?.color);
    p.bg?.stops?.forEach((s) => add(s.color));
    walk(p.layers);
  }
  return [...set];
}
/** Remplace une couleur partout dans le design (ex. : appliquer la palette de la marque). */
export function replaceColor(d, from, to) {
  const f = from.toLowerCase();
  const swap = (o, k) => { if (typeof o?.[k] === 'string' && o[k].toLowerCase() === f) o[k] = to; };
  const walk = (list) => {
    for (const l of list) {
      swap(l, 'color'); swap(l, 'fill'); swap(l, 'stroke'); swap(l.stroke, 'color'); swap(l.highlight, 'color');
      l.gradient?.stops?.forEach((s) => swap(s, 'color'));
      if (l.type === 'group') walk(l.children);
    }
  };
  for (const p of d.pages) { swap(p.bg, 'color'); p.bg?.stops?.forEach((s) => swap(s, 'color')); walk(p.layers); }
}

/** Médias encore utilisés par le design (pour ne garder que ceux-là à l'enregistrement). */
export function usedMedia(d) {
  const ids = new Set();
  const walk = (list) => list.forEach((l) => { if (l.media) ids.add(l.media); if (l.type === 'group') walk(l.children); });
  for (const p of d.pages) { if (p.bg?.media) ids.add(p.bg.media); walk(p.layers); }
  return ids;
}

/** Format vidéo le plus proche (vignette de l'accueil et passage en vidéo). */
export function nearestAspect(w, h) {
  const r = w / h;
  const list = [['9:16', 9 / 16], ['4:5', 4 / 5], ['1:1', 1], ['16:9', 16 / 9]];
  return list.reduce((best, a) => (Math.abs(Math.log(a[1] / r)) < Math.abs(Math.log(best[1] / r)) ? a : best))[0];
}
