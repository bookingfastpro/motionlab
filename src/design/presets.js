// Préréglages du mode Image partagés par le web et l'iPhone : couleurs, dégradés, styles de texte,
// grilles photo, combinaisons de polices, autocollants, graphiques et maquettes. Aucun accès au DOM.
import { shapeLayer, textLayer, imageLayer } from './model.js';

export const PALETTE = ['#000000', '#1b1a22', '#545454', '#a6a6a6', '#d9d9d9', '#ffffff', '#ff3131', '#ff5757', '#ff66c4', '#cb6ce6',
  '#8c52ff', '#5e17eb', '#0097b2', '#0cc0df', '#5ce1e6', '#38b6ff', '#5271ff', '#004aad', '#00bf63', '#7ed957', '#c1ff72', '#ffde59', '#ffbd59', '#ff914d'];
export const GRADIENTS = [
  ['#ff9a9e', '#fad0c4'], ['#a18cd1', '#fbc2eb'], ['#f6d365', '#fda085'], ['#84fab0', '#8fd3f4'], ['#a1c4fd', '#c2e9fb'],
  ['#667eea', '#764ba2'], ['#f093fb', '#f5576c'], ['#4facfe', '#00f2fe'], ['#43e97b', '#38f9d7'], ['#fa709a', '#fee140'],
  ['#30cfd0', '#330867'], ['#0f2027', '#2c5364'], ['#ff512f', '#dd2476'], ['#1d2b64', '#f8cdda'], ['#000000', '#434343'], ['#ffecd2', '#fcb69f'],
].map(([a, b]) => ({ angle: 135, stops: [{ at: 0, color: a }, { at: 1, color: b }] }));

export const GRIDS = [
  [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]],
  [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]],
  [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
  [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
  [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]],
  [[0, 0, 1, 0.6], [0, 0.6, 1 / 3, 0.4], [1 / 3, 0.6, 1 / 3, 0.4], [2 / 3, 0.6, 1 / 3, 0.4]],
  [[0, 0, 1 / 3, 0.5], [1 / 3, 0, 1 / 3, 0.5], [2 / 3, 0, 1 / 3, 0.5], [0, 0.5, 1 / 3, 0.5], [1 / 3, 0.5, 1 / 3, 0.5], [2 / 3, 0.5, 1 / 3, 0.5]],
  Array.from({ length: 9 }, (_, i) => [(i % 3) / 3, Math.floor(i / 3) / 3, 1 / 3, 1 / 3]),
];
/** Cadres vides d'une grille photo, avec une marge entre eux. */
export function gridFrames(d, index) {
  const gap = Math.round(Math.min(d.w, d.h) * 0.012);
  return GRIDS[index].map(([x, y, w, h]) => imageLayer(d, null, { x: x * d.w + gap, y: y * d.h + gap, w: w * d.w - gap * 2, h: h * d.h - gap * 2, name: 'Cadre photo' }));
}

export const STYLE_NAMES = { neon: 'Néon', outline: 'Contour', hollow: 'Creux', shadow: 'Ombre', highlight: 'Surligné', gradient: 'Dégradé', arc: 'En arc', retro: 'Rétro' };
export const TEXT_STYLES = {
  neon: () => ({ color: '#ffffff', shadow: { color: '#ff3df0', base: '#ff3df0', alpha: 100, blur: 30, x: 0, y: 0 }, stroke: null, highlight: null, gradient: null }),
  outline: (c) => ({ stroke: { width: 6, color: c === '#ffffff' ? '#1b1a22' : '#ffffff' }, shadow: null, highlight: null }),
  hollow: (c) => ({ stroke: { width: 3, color: c, hollow: true }, shadow: null, highlight: null }),
  shadow: () => ({ shadow: { color: 'rgba(0,0,0,.45)', base: '#000000', alpha: 45, blur: 16, x: 4, y: 10 }, stroke: null }),
  highlight: () => ({ highlight: { color: '#ffd54a' }, color: '#1b1a22', shadow: null, stroke: null }),
  gradient: () => ({ gradient: { angle: 90, stops: [{ at: 0, color: '#ff512f' }, { at: 1, color: '#dd2476' }] }, shadow: null, stroke: null }),
  arc: () => ({ curve: 45 }),
  retro: () => ({ color: '#ffde59', stroke: { width: 4, color: '#ff3131' }, shadow: { color: '#5e17eb', base: '#5e17eb', alpha: 100, blur: 0, x: 8, y: 8 } }),
};
export const FONT_PAIRS = [
  ['Montserrat', 'Montserrat', 'Simple et net'], ['Playfair Display', 'Montserrat', 'Élégant'], ['Bebas Neue', 'Poppins', 'Affiche'],
  ['Poppins', 'Poppins', 'Moderne'], ['Pacifico', 'Montserrat', 'Décontracté'], ['Oswald', 'Roboto', 'Impact'],
  ['Abril Fatface', 'Lato', 'Magazine'], ['Space Grotesk', 'Space Grotesk', 'Tech'],
];
export const EMOJIS = '⭐ ❤️ 🔥 ✨ 🎉 👍 😍 😂 🚀 💡 ✅ ❌ 📍 📣 🎁 🌴 ☀️ 🌊 🏆 💰 📸 🎵 ☕ 🍕'.split(' ');

export const hexA = (hex, a) => {
  const n = parseInt(String(hex).slice(1), 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
/** Fond sombre : les nouveaux textes sont écrits en blanc. */
export function isDark(bg) {
  const c = bg?.type === 'gradient' ? bg.stops?.[0]?.color : bg?.color;
  const n = parseInt(String(c || '#ffffff').slice(1), 16) || 0;
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 128;
}

// ---------- graphiques ----------
/** « Jan 12, Fév 18, Mar 9 » -> [{ label, v }] (virgule ou point décimal). */
export function parseChart(raw) {
  return String(raw || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = s.match(/^(.*?)\s*(-?\d+(?:[.,]\d+)?)$/);
    return m ? { label: m[1] || '', v: +m[2].replace(',', '.') } : null;
  }).filter(Boolean);
}
/** Graphique en barres : une forme et deux textes (libellé, valeur) par barre. */
export function chartLayers(d, rows, colors = ['#7c5cff']) {
  const W = d.w * 0.7, H = d.h * 0.4, x0 = (d.w - W) / 2, y0 = (d.h - H) / 2, m = Math.min(d.w, d.h);
  const max = Math.max(...rows.map((r) => r.v), 1), gap = W / rows.length * 0.25, bw = W / rows.length - gap;
  const layers = [];
  rows.forEach((r, i) => {
    const h = Math.max(2, H * 0.85 * Math.max(0, r.v) / max), x = x0 + i * (bw + gap) + gap / 2;
    layers.push(shapeLayer(d, 'rounded', { x, y: y0 + H * 0.85 - h, w: bw, h, fill: colors[i % colors.length], radius: 0.08, name: `Barre ${r.label}` }));
    layers.push(textLayer(d, 'body', { text: r.label, x: x - gap / 2, y: y0 + H * 0.88, w: bw + gap, size: m * 0.025, h: m * 0.035 }));
    layers.push(textLayer(d, 'body', { text: String(r.v), x: x - gap / 2, y: y0 + H * 0.85 - h - m * 0.045, w: bw + gap, size: m * 0.026, weight: 700, h: m * 0.04 }));
  });
  return layers;
}

// ---------- maquettes ----------
export const MOCKUPS = {
  phone: { name: 'Téléphone', ratio: 0.49, screen: [0.06, 0.03, 0.88, 0.94], radius: 0.12, body: '#1b1a22' },
  tablet: { name: 'Tablette', ratio: 0.75, screen: [0.05, 0.04, 0.9, 0.92], radius: 0.05, body: '#2b2a35' },
  laptop: { name: 'Ordinateur', ratio: 1.6, screen: [0.1, 0.05, 0.8, 0.78], radius: 0.03, body: '#3b3a45', base: true },
  frame: { name: 'Cadre au mur', ratio: 0.8, screen: [0.1, 0.1, 0.8, 0.8], radius: 0, body: '#f4f1ea', border: '#5c4632' },
  poster: { name: 'Affiche', ratio: 0.71, screen: [0, 0, 1, 1], radius: 0, body: '#ffffff' },
};
/** Calques d'une maquette (appareil + écran). `media` remplit l'écran ; sinon l'écran est un cadre vide. */
export function mockupLayers(d, id, media) {
  const m = MOCKUPS[id];
  const h = Math.min(d.h * 0.7, d.w * 0.7 / m.ratio), w = h * m.ratio;
  const x = (d.w - w) / 2, y = (d.h - h) / 2 - (m.base ? h * 0.05 : 0);
  const parts = [shapeLayer(d, 'rounded', { x, y, w, h, fill: m.body, radius: m.radius, name: `Maquette ${m.name}`,
    stroke: m.border || null, strokeWidth: m.border ? w * 0.04 : 0, shadow: { color: 'rgba(0,0,0,.35)', base: '#000000', alpha: 35, blur: 40, x: 0, y: 18 } })];
  const [sx, sy, sw, sh] = m.screen;
  const screen = imageLayer(d, media, { x: x + sx * w, y: y + sy * h, w: sw * w, h: sh * h, mask: 'none', radius: m.radius ? m.radius * 0.7 : 0, name: 'Écran' });
  if (media) { const r = (media.w / media.h) / (screen.w / screen.h); screen.crop = r > 1 ? { x: (1 - 1 / r) / 2, y: 0, w: 1 / r, h: 1 } : { x: 0, y: (1 - r) / 2, w: 1, h: r }; }
  parts.push(screen);
  if (m.base) parts.push(shapeLayer(d, 'rounded', { x: x - w * 0.08, y: y + h * 0.98, w: w * 1.16, h: h * 0.06, fill: '#5a5966', radius: 0.4, name: 'Socle' }));
  if (id === 'phone') parts.push(shapeLayer(d, 'rounded', { x: x + w * 0.38, y: y + h * 0.045, w: w * 0.24, h: h * 0.025, fill: '#000000', radius: 0.5, name: 'Encoche' }));
  return { parts, screen, name: m.name };
}
