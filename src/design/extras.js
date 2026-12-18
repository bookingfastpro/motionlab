// Mode Image : effets de texte en un geste, note autocollante, tableau, numéro de page automatique,
// recherche et remplacement. Partagé par le web, Windows et l'iPhone (aucune dépendance au DOM).
import { uid, textLayer, shapeLayer } from './model.js';
import { TEXT_STYLES } from './presets.js';
import { textHeight } from './render.js';

const CLEAR = { shadow: null, stroke: null, highlight: null, effect: null, box: null, curve: 0, gradient: null };
const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#7c5cff');
const darker = (c) => {
  const n = parseInt(hex(c).slice(1), 16);
  const f = (v) => Math.round(v * 0.45).toString(16).padStart(2, '0');
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`;
};
const rgba = (c, a) => { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const dim = (c) => { const n = parseInt(hex(c).slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 70; };
const ink = (l) => (hex(l.color) === '#ffffff' ? '#1b1a22' : hex(l.color));

/** Effets de texte en un geste (grille d'aperçus « Ag »), du plus courant au plus original. */
export const TEXT_FX = [
  { id: 'none', name: 'Aucun', apply: () => ({}) },
  { id: 'shadow', name: 'Ombre', apply: () => TEXT_STYLES.shadow() },
  { id: 'glow', name: 'Brillance', apply: (l) => { const c = hex(l.color === '#1b1a22' ? '#7c5cff' : l.color); return { shadow: { color: rgba(c, 0.9), base: c, alpha: 90, blur: 40, x: 0, y: 0 } }; } },
  { id: 'echo', name: 'Écho', apply: (l) => ({ effect: { type: 'echo', color: ink(l), depth: 10 } }) },
  { id: 'hollow', name: 'Creux', apply: (l) => TEXT_STYLES.hollow(ink(l)) },
  { id: 'box', name: 'Arrière-plan', apply: (l) => ({ box: { color: l.color === '#ffffff' ? '#1b1a22' : '#ffd54a', radius: 0.25, pad: 0.45 } }) },
  { id: 'splice', name: 'Découpé', apply: () => ({ effect: { type: 'splice', color: '#ff5757', depth: 7 } }) },
  { id: 'outline', name: 'Contour', apply: (l) => TEXT_STYLES.outline(l.color) },
  { id: 'neon', name: 'Néon', apply: () => TEXT_STYLES.neon() },
  { id: 'glitch', name: 'Lunettes 3D', apply: () => ({ effect: { type: 'glitch', color: '#00e5ff', color2: '#ff2bd6', depth: 7 } }) },
  { id: 'extrude', name: 'Relief 3D', apply: (l) => ({ effect: { type: 'extrude', color: dim(ink(l)) ? '#8b6cff' : darker(ink(l)), depth: 9 } }) },
  { id: 'long', name: 'Ombre longue', apply: () => ({ effect: { type: 'long', color: '#000000', depth: 10 } }) },
  { id: 'offset', name: 'Décalé', apply: () => ({ effect: { type: 'offset', color: '#ff5757', depth: 6 } }) },
  { id: 'double', name: 'Double contour', apply: () => ({ effect: { type: 'double', color: '#ff5757', color2: '#ffffff' } }) },
  { id: 'highlight', name: 'Surligné', apply: () => TEXT_STYLES.highlight() },
  { id: 'gradient', name: 'Dégradé', apply: () => TEXT_STYLES.gradient() },
  { id: 'retro', name: 'Rétro', apply: () => TEXT_STYLES.retro() },
  { id: 'curve', name: 'Courbé', apply: () => ({ curve: 55 }) },
];
/** Applique l'effet `id` au calque texte (les autres effets sont retirés). */
export function applyTextFx(l, id) {
  const fx = TEXT_FX.find((f) => f.id === id);
  if (!fx) return l;
  Object.assign(l, CLEAR, fx.apply(l));
  if (l.autoSize !== false) { const h0 = l.h; l.h = textHeight(l); l.y -= (l.h - h0) / 2; }
  return l;
}
/** Effet en cours du calque (pour surligner la tuile), ou 'none'. */
export function textFxOf(l) {
  if (l.effect) return { extrude: 'extrude', long: 'long', echo: 'echo', glitch: 'glitch', splice: 'splice', offset: 'offset', double: 'double' }[l.effect.type] || 'none';
  if (l.box) return 'box';
  if (l.curve) return 'curve';
  if (l.highlight) return 'highlight';
  if (l.gradient) return 'gradient';
  if (l.stroke?.hollow) return 'hollow';
  if (l.stroke && l.shadow) return 'retro';
  if (l.stroke) return 'outline';
  if (l.shadow) return (l.shadow.x || l.shadow.y) ? 'shadow' : l.color === '#ffffff' ? 'neon' : 'glow';
  return 'none';
}

/** Note autocollante : un texte sur un papier coloré, légèrement penché, modifiable comme un texte. */
export const NOTE_COLORS = ['#ffe37a', '#ffb3c7', '#a7f3d0', '#bfdbfe', '#ddd6fe'];
export function stickyNote(d, color = NOTE_COLORS[0]) {
  const s = Math.round(Math.min(d.w, d.h) * 0.34);
  const l = textLayer(d, 'body', {
    text: 'Écris ta note ici', name: 'Note', size: Math.round(s * 0.11), weight: 600, align: 'center', color: '#2b2a33',
    w: s, x: Math.round((d.w - s) / 2), rot: -3, autoSize: false,
    box: { color, radius: 0.3, pad: 0.9, full: true },
    shadow: { color: 'rgba(0,0,0,.28)', base: '#000000', alpha: 28, blur: 22, x: 4, y: 10 },
  });
  l.h = s;
  l.y = Math.round((d.h - s) / 2);
  return l;
}

/** Tableau : un groupe de cases (formes) et de textes, première ligne en en-tête. */
export function tableGroup(d, rows = 3, cols = 3, color = '#7c5cff') {
  const W = Math.round(d.w * 0.8), cw = Math.round(W / cols);
  const ch = Math.round(Math.min(d.w, d.h) * 0.09), H = ch * rows;
  const size = Math.round(ch * 0.34);
  const children = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const head = r === 0;
      children.push(shapeLayer(d, 'rect', {
        name: 'Case', x: c * cw, y: r * ch, w: cw, h: ch,
        fill: head ? color : r % 2 ? '#ffffff' : '#f3f2f8', stroke: '#d9d7e4', strokeWidth: Math.max(1, Math.round(ch * 0.02)),
      }));
      const t = textLayer(d, 'body', {
        text: head ? `Titre ${c + 1}` : '—', size, weight: head ? 700 : 400, color: head ? '#ffffff' : '#2b2a33',
        w: cw - size, x: c * cw + size / 2, name: 'Texte de case',
      });
      t.h = textHeight(t);
      t.y = r * ch + (ch - t.h) / 2;
      children.push(t);
    }
  }
  return {
    rot: 0, opacity: 1, locked: false, hidden: false, id: uid('g'), type: 'group', name: 'Tableau',
    x: Math.round((d.w - cols * cw) / 2), y: Math.round((d.h - H) / 2), w: cols * cw, h: H, children,
  };
}

/** Numéro de page automatique : un texte qui affiche toujours le numéro de sa page. */
export function pageNumberLayer(d) {
  const l = textLayer(d, 'body', { text: '1', dynamic: 'page', name: 'Numéro de page', weight: 600 });
  l.w = Math.round(l.size * 4);
  l.x = Math.round(d.w - l.w - d.w * 0.04);
  l.y = Math.round(d.h - l.h - d.h * 0.03);
  l.align = 'right';
  return l;
}

/** Remplace `find` par `repl` dans tous les textes (toutes les pages). Renvoie le nombre de remplacements. */
export function replaceText(d, find, repl) {
  if (!find) return 0;
  let n = 0;
  const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const walk = (list) => list.forEach((l) => {
    if (l.type === 'group') return walk(l.children);
    if (l.type !== 'text' || l.dynamic) return;
    const m = l.text.match(re);
    if (!m) return;
    n += m.length;
    l.text = l.text.replace(re, repl);
    if (l.autoSize !== false) l.h = textHeight(l);
  });
  d.pages.forEach((p) => walk(p.layers));
  return n;
}
/** Nombre d'occurrences de `find` dans les textes du design. */
export function countText(d, find) {
  if (!find) return 0;
  const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  let n = 0;
  const walk = (list) => list.forEach((l) => { if (l.type === 'group') walk(l.children); else if (l.type === 'text' && !l.dynamic) n += (l.text.match(re) || []).length; });
  d.pages.forEach((p) => walk(p.layers));
  return n;
}
