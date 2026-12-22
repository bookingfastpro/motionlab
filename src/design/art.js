// Éléments dessinés du mode Image : maquettes d'appareils, objets 3D, illustrations et décors.
// Chaque dessin est vectoriel, se redimensionne sans perte et se recolore (couleurs `colors`).
// Il n'utilise que les primitives Canvas 2D reprises par l'adaptateur Skia de l'iPhone (paint.js).

import { uid } from './model.js';
import { THREE_D } from './art3d.js';
import { ILLUSTRATIONS } from './artIllu.js';
import { STICKERS } from './artStickers.js';
import { DECOR_MORE } from './artDecor.js';
import { MOCKUPS, FRAMES } from './artMockups.js';

// ---------- outils de dessin ----------
const K = 0.5523;
function hex(c) { const n = parseInt(String(c).slice(1), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
/** Éclaircit (k > 0) ou assombrit (k < 0) une couleur #rrggbb. */
export function shade(c, k) {
  const [r, g, b] = hex(c), t = k > 0 ? 255 : 0, a = Math.abs(k);
  const m = (v) => Math.round(v + (t - v) * a).toString(16).padStart(2, '0');
  return `#${m(r)}${m(g)}${m(b)}`;
}
const rgba = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
function ell(ctx, cx, cy, rx, ry) {
  ctx.moveTo(cx + rx, cy);
  ctx.bezierCurveTo(cx + rx, cy + ry * K, cx + rx * K, cy + ry, cx, cy + ry);
  ctx.bezierCurveTo(cx - rx * K, cy + ry, cx - rx, cy + ry * K, cx - rx, cy);
  ctx.bezierCurveTo(cx - rx, cy - ry * K, cx - rx * K, cy - ry, cx, cy - ry);
  ctx.bezierCurveTo(cx + rx * K, cy - ry, cx + rx, cy - ry * K, cx + rx, cy);
  ctx.closePath();
}
function rr(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function poly(ctx, pts) { pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
function lin(ctx, x0, y0, x1, y1, stops) { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([a, c]) => g.addColorStop(a, c)); return g; }
function rad(ctx, cx, cy, r, stops) { const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach(([a, c]) => g.addColorStop(a, c)); return g; }
function fill(ctx, style, build) { ctx.beginPath(); build(); ctx.fillStyle = style; ctx.fill(); }
function stroke(ctx, style, width, build, cap = 'round') { ctx.beginPath(); build(); ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.stroke(); }
function ground(ctx, w, h, y = 0.93, k = 0.36) {
  fill(ctx, rad(ctx, w / 2, h * y, w * k, [[0, 'rgba(0,0,0,0.28)'], [1, 'rgba(0,0,0,0)']]), () => ell(ctx, w / 2, h * y, w * k, h * 0.045));
}
function label(ctx, text, x, y, size, color, weight = 800) {
  ctx.font = `${weight} ${Math.max(1, Math.round(size))}px "Montserrat"`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}
function star(ctx, cx, cy, r, inner = 0.45, n = 5) {
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + i * Math.PI / n, k = i % 2 ? inner : 1;
    const x = cx + Math.cos(a) * r * k, y = cy + Math.sin(a) * r * k;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
function heart(ctx, x, y, w, h) {
  ctx.moveTo(x + w / 2, y + h * 0.28);
  ctx.bezierCurveTo(x + w / 2, y + h * 0.1, x + w * 0.3, y, x + w * 0.18, y);
  ctx.bezierCurveTo(x + w * 0.05, y, x, y + h * 0.15, x, y + h * 0.3);
  ctx.bezierCurveTo(x, y + h * 0.55, x + w * 0.25, y + h * 0.75, x + w / 2, y + h);
  ctx.bezierCurveTo(x + w * 0.75, y + h * 0.75, x + w, y + h * 0.55, x + w, y + h * 0.3);
  ctx.bezierCurveTo(x + w, y + h * 0.15, x + w * 0.95, y, x + w * 0.82, y);
  ctx.bezierCurveTo(x + w * 0.7, y, x + w / 2, y + h * 0.1, x + w / 2, y + h * 0.28);
  ctx.closePath();
}
function cloud(ctx, x, y, w, h) {
  ctx.moveTo(x + w * 0.22, y + h);
  ctx.bezierCurveTo(x, y + h, x, y + h * 0.55, x + w * 0.18, y + h * 0.5);
  ctx.bezierCurveTo(x + w * 0.15, y + h * 0.15, x + w * 0.45, y, x + w * 0.55, y + h * 0.25);
  ctx.bezierCurveTo(x + w * 0.65, y, x + w * 0.95, y + h * 0.1, x + w * 0.85, y + h * 0.45);
  ctx.bezierCurveTo(x + w, y + h * 0.5, x + w, y + h, x + w * 0.8, y + h);
  ctx.closePath();
}
function bolt(ctx, x, y, w, h) { poly(ctx, [[x + w * 0.6, y], [x + w * 0.12, y + h * 0.58], [x + w * 0.45, y + h * 0.58], [x + w * 0.35, y + h], [x + w * 0.88, y + h * 0.38], [x + w * 0.55, y + h * 0.38]]); }
/** Volume « 3D » : la forme est dessinée plus sombre en dessous, puis éclairée par un dégradé radial. */
function solid(ctx, w, h, c, build, depth = 0.05) {
  const d = Math.min(w, h) * depth;
  ctx.save(); ctx.translate(d * 0.3, d); fill(ctx, shade(c, -0.45), build); ctx.restore();
  fill(ctx, rad(ctx, w * 0.35, h * 0.3, Math.max(w, h) * 0.85, [[0, shade(c, 0.55)], [0.45, c], [1, shade(c, -0.35)]]), build);
}
function shine(ctx, x, y, w, h, a = 0.55) { fill(ctx, lin(ctx, x, y, x, y + h, [[0, `rgba(255,255,255,${a})`], [1, 'rgba(255,255,255,0)']]), () => ell(ctx, x + w / 2, y + h / 2, w / 2, h / 2)); }

// ---------- maquettes d'appareils ----------
// `screen` : zone de l'écran (fractions de la boîte) et rayon des coins, où l'on dépose une capture ou une photo.
// part === 'top' : seulement ce qui passe au-dessus de l'écran (îlot dynamique, reflet).
function phone(ctx, w, h, c, part, { island = true, radius = 0.15, bezel = 0.035 } = {}) {
  const R = w * radius;
  if (part === 'top') {
    if (island) fill(ctx, '#000000', () => rr(ctx, w * 0.36, h * 0.032, w * 0.28, h * 0.034, h * 0.017));
    fill(ctx, lin(ctx, 0, 0, w, h, [[0, 'rgba(255,255,255,0.16)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']]), () => rr(ctx, w * bezel, h * bezel * 0.5, w * (1 - bezel * 2), h * (1 - bezel), R * 0.85));
    return;
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = w * 0.08; ctx.shadowOffsetY = w * 0.04;
  fill(ctx, lin(ctx, 0, 0, w, 0, [[0, shade(c[0], 0.35)], [0.5, c[0]], [1, shade(c[0], -0.25)]]), () => rr(ctx, 0, 0, w, h, R));
  ctx.restore();
  fill(ctx, c[1] || '#0b0b0f', () => rr(ctx, w * 0.018, h * 0.009, w * 0.964, h * 0.982, R * 0.93));
  // boutons latéraux
  fill(ctx, shade(c[0], -0.2), () => { rr(ctx, -w * 0.012, h * 0.2, w * 0.015, h * 0.06, 2); rr(ctx, -w * 0.012, h * 0.3, w * 0.015, h * 0.1, 2); rr(ctx, w * 0.997, h * 0.26, w * 0.015, h * 0.12, 2); });
}
const DEVICES = {
  iphone: { name: 'iPhone', ratio: 0.49, top: true, colors: ['#3a3a40', '#0b0b0f'], screen: [0.05, 0.022, 0.9, 0.956, 0.12], draw: (ctx, w, h, c, part) => phone(ctx, w, h, c, part) },
  iphoneTitan: { name: 'iPhone titane', ratio: 0.49, top: true, colors: ['#bfb6a8', '#0b0b0f'], screen: [0.05, 0.022, 0.9, 0.956, 0.12], draw: (ctx, w, h, c, part) => phone(ctx, w, h, c, part) },
  iphoneBlue: { name: 'iPhone bleu', ratio: 0.49, top: true, colors: ['#3d4f6b', '#0b0b0f'], screen: [0.05, 0.022, 0.9, 0.956, 0.12], draw: (ctx, w, h, c, part) => phone(ctx, w, h, c, part) },
  android: { name: 'Android', ratio: 0.47, top: true, colors: ['#e8e6e1', '#0b0b0f'], screen: [0.045, 0.02, 0.91, 0.96, 0.07], draw: (ctx, w, h, c, part) => {
    if (part === 'top') { fill(ctx, '#000', () => ell(ctx, w / 2, h * 0.04, w * 0.025, w * 0.025)); return; }
    phone(ctx, w, h, c, part, { island: false, radius: 0.09 });
  } },
  ipad: { name: 'iPad', ratio: 0.72, colors: ['#9ea3ab', '#0b0b0f'], screen: [0.055, 0.04, 0.89, 0.92, 0.035], draw: (ctx, w, h, c, part) => {
    if (part === 'top') return;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = w * 0.06; ctx.shadowOffsetY = w * 0.03;
    fill(ctx, lin(ctx, 0, 0, w, h, [[0, shade(c[0], 0.3)], [1, shade(c[0], -0.2)]]), () => rr(ctx, 0, 0, w, h, w * 0.07));
    ctx.restore();
    fill(ctx, c[1], () => rr(ctx, w * 0.015, h * 0.011, w * 0.97, h * 0.978, w * 0.06));
  } },
  macbook: { name: 'MacBook', ratio: 1.55, top: true, colors: ['#c9ccd1', '#0b0b0f'], screen: [0.13, 0.045, 0.74, 0.77, 0.01], draw: (ctx, w, h, c, part) => {
    if (part === 'top') { fill(ctx, '#000', () => rr(ctx, w * 0.46, h * 0.045, w * 0.08, h * 0.03, h * 0.01)); return; }
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = w * 0.04; ctx.shadowOffsetY = w * 0.02;
    fill(ctx, '#1d1d22', () => rr(ctx, w * 0.11, 0, w * 0.78, h * 0.86, w * 0.025));
    ctx.restore();
    fill(ctx, lin(ctx, 0, h * 0.86, 0, h, [[0, shade(c[0], 0.25)], [1, shade(c[0], -0.3)]]), () => { ctx.moveTo(0, h * 0.88); ctx.lineTo(w, h * 0.88); ctx.lineTo(w * 0.97, h); ctx.lineTo(w * 0.03, h); ctx.closePath(); });
    fill(ctx, shade(c[0], -0.15), () => rr(ctx, 0, h * 0.86, w, h * 0.03, h * 0.01));
    fill(ctx, shade(c[0], -0.3), () => rr(ctx, w * 0.43, h * 0.86, w * 0.14, h * 0.015, h * 0.006));
  } },
  imac: { name: 'iMac', ratio: 1.08, colors: ['#8fb3e8', '#f2f2f4'], screen: [0.04, 0.04, 0.92, 0.58, 0.005], draw: (ctx, w, h, c, part) => {
    if (part === 'top') return;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = w * 0.05; ctx.shadowOffsetY = w * 0.02;
    fill(ctx, lin(ctx, w * 0.4, h * 0.7, w * 0.6, h, [[0, shade(c[0], -0.1)], [1, shade(c[0], -0.35)]]), () => { ctx.moveTo(w * 0.4, h * 0.75); ctx.lineTo(w * 0.6, h * 0.75); ctx.lineTo(w * 0.64, h * 0.97); ctx.lineTo(w * 0.36, h * 0.97); ctx.closePath(); });
    fill(ctx, shade(c[0], -0.25), () => rr(ctx, w * 0.32, h * 0.96, w * 0.36, h * 0.03, h * 0.01));
    fill(ctx, c[1], () => rr(ctx, 0, 0, w, h * 0.66, w * 0.03));
    ctx.restore();
    fill(ctx, c[0], () => rr(ctx, 0, h * 0.62, w, h * 0.11, w * 0.02));
    fill(ctx, c[1], () => rr(ctx, 0, h * 0.6, w, h * 0.03, 0));
    fill(ctx, '#0b0b0f', () => rr(ctx, w * 0.035, h * 0.035, w * 0.93, h * 0.59, w * 0.01));
  } },
  watch: { name: 'Apple Watch', ratio: 0.62, colors: ['#2b2b30', '#0b0b0f'], screen: [0.16, 0.25, 0.68, 0.5, 0.18], draw: (ctx, w, h, c, part) => {
    if (part === 'top') return;
    fill(ctx, lin(ctx, 0, 0, w, 0, [[0, shade(c[0], 0.2)], [1, shade(c[0], -0.2)]]), () => { rr(ctx, w * 0.22, 0, w * 0.56, h * 0.3, w * 0.1); rr(ctx, w * 0.22, h * 0.7, w * 0.56, h * 0.3, w * 0.1); });
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = w * 0.08; ctx.shadowOffsetY = w * 0.03;
    fill(ctx, lin(ctx, 0, 0, w, h, [[0, '#d9d9de'], [1, '#6b6b72']]), () => rr(ctx, w * 0.1, h * 0.19, w * 0.8, h * 0.62, w * 0.22));
    ctx.restore();
    fill(ctx, c[1], () => rr(ctx, w * 0.13, h * 0.22, w * 0.74, h * 0.56, w * 0.19));
    fill(ctx, '#bdbdc2', () => rr(ctx, w * 0.88, h * 0.36, w * 0.06, h * 0.1, w * 0.02));
  } },
  browser: { name: 'Fenêtre web', ratio: 1.45, colors: ['#ffffff', '#e9e9ee'], screen: [0, 0.09, 1, 0.91, 0.02], draw: (ctx, w, h, c, part) => {
    if (part === 'top') return;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = w * 0.05; ctx.shadowOffsetY = w * 0.02;
    fill(ctx, c[0], () => rr(ctx, 0, 0, w, h, w * 0.02));
    ctx.restore();
    fill(ctx, c[1], () => rr(ctx, 0, 0, w, h * 0.09, w * 0.02));
    ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => fill(ctx, col, () => ell(ctx, w * (0.03 + i * 0.03), h * 0.045, h * 0.016, h * 0.016)));
    fill(ctx, '#ffffff', () => rr(ctx, w * 0.2, h * 0.022, w * 0.6, h * 0.046, h * 0.023));
  } },
  monitor: { name: 'Écran', ratio: 1.35, colors: ['#1d1d22', '#0b0b0f'], screen: [0.03, 0.035, 0.94, 0.65, 0.005], draw: (ctx, w, h, c, part) => {
    if (part === 'top') return;
    fill(ctx, shade(c[0], 0.2), () => { ctx.moveTo(w * 0.45, h * 0.74); ctx.lineTo(w * 0.55, h * 0.74); ctx.lineTo(w * 0.57, h * 0.94); ctx.lineTo(w * 0.43, h * 0.94); ctx.closePath(); });
    fill(ctx, shade(c[0], 0.1), () => rr(ctx, w * 0.3, h * 0.93, w * 0.4, h * 0.04, h * 0.02));
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = w * 0.04; ctx.shadowOffsetY = w * 0.02;
    fill(ctx, c[0], () => rr(ctx, 0, 0, w, h * 0.74, w * 0.015));
    ctx.restore();
  } },
};

// ---------- objets 3D ----------
const THREE = {
  sphere: { name: 'Sphère', colors: ['#7c5cff'], draw: (ctx, w, h, c) => { ground(ctx, w, h); fill(ctx, rad(ctx, w * 0.36, h * 0.32, w * 0.62, [[0, shade(c[0], 0.6)], [0.5, c[0]], [1, shade(c[0], -0.5)]]), () => ell(ctx, w / 2, h * 0.46, w * 0.42, w * 0.42)); shine(ctx, w * 0.25, h * 0.16, w * 0.25, h * 0.14, 0.6); } },
  cube: { name: 'Cube', colors: ['#ff8a3d'], draw: (ctx, w, h, c) => {
    ground(ctx, w, h, 0.94);
    fill(ctx, shade(c[0], 0.35), () => poly(ctx, [[w * 0.5, h * 0.08], [w * 0.92, h * 0.3], [w * 0.5, h * 0.52], [w * 0.08, h * 0.3]]));
    fill(ctx, c[0], () => poly(ctx, [[w * 0.08, h * 0.3], [w * 0.5, h * 0.52], [w * 0.5, h * 0.92], [w * 0.08, h * 0.7]]));
    fill(ctx, shade(c[0], -0.3), () => poly(ctx, [[w * 0.92, h * 0.3], [w * 0.5, h * 0.52], [w * 0.5, h * 0.92], [w * 0.92, h * 0.7]]));
  } },
  cylinder: { name: 'Cylindre', colors: ['#2ec4b6'], draw: (ctx, w, h, c) => {
    ground(ctx, w, h);
    fill(ctx, lin(ctx, w * 0.15, 0, w * 0.85, 0, [[0, shade(c[0], -0.3)], [0.35, shade(c[0], 0.35)], [1, shade(c[0], -0.45)]]), () => { ctx.moveTo(w * 0.15, h * 0.2); ctx.lineTo(w * 0.15, h * 0.8); ctx.bezierCurveTo(w * 0.15, h * 0.9, w * 0.85, h * 0.9, w * 0.85, h * 0.8); ctx.lineTo(w * 0.85, h * 0.2); ctx.closePath(); });
    fill(ctx, shade(c[0], 0.45), () => ell(ctx, w / 2, h * 0.2, w * 0.35, h * 0.08));
  } },
  cone: { name: 'Cône', colors: ['#ff4d6d'], draw: (ctx, w, h, c) => {
    ground(ctx, w, h);
    fill(ctx, lin(ctx, w * 0.15, 0, w * 0.85, 0, [[0, shade(c[0], -0.35)], [0.4, shade(c[0], 0.35)], [1, shade(c[0], -0.45)]]), () => { ctx.moveTo(w / 2, h * 0.06); ctx.lineTo(w * 0.85, h * 0.8); ctx.bezierCurveTo(w * 0.85, h * 0.9, w * 0.15, h * 0.9, w * 0.15, h * 0.8); ctx.closePath(); });
  } },
  donut: { name: 'Anneau 3D', colors: ['#ff66c4'], draw: (ctx, w, h, c) => {
    ground(ctx, w, h);
    stroke(ctx, rad(ctx, w * 0.4, h * 0.35, w * 0.55, [[0, shade(c[0], 0.6)], [0.55, c[0]], [1, shade(c[0], -0.5)]]), w * 0.22, () => ell(ctx, w / 2, h * 0.47, w * 0.3, w * 0.3));
    stroke(ctx, 'rgba(255,255,255,0.45)', w * 0.04, () => { ctx.moveTo(w * 0.28, h * 0.3); ctx.quadraticCurveTo(w * 0.36, h * 0.2, w * 0.5, h * 0.19); });
  } },
  pyramid: { name: 'Pyramide', colors: ['#ffbd59'], draw: (ctx, w, h, c) => {
    ground(ctx, w, h);
    fill(ctx, shade(c[0], 0.25), () => poly(ctx, [[w * 0.5, h * 0.08], [w * 0.1, h * 0.78], [w * 0.55, h * 0.9]]));
    fill(ctx, shade(c[0], -0.3), () => poly(ctx, [[w * 0.5, h * 0.08], [w * 0.55, h * 0.9], [w * 0.92, h * 0.72]]));
  } },
  pill: { name: 'Gélule', colors: ['#5ce1e6'], draw: (ctx, w, h, c) => { ground(ctx, w, h); solid(ctx, w, h, c[0], () => rr(ctx, w * 0.08, h * 0.3, w * 0.84, h * 0.36, h * 0.18)); shine(ctx, w * 0.18, h * 0.32, w * 0.5, h * 0.1, 0.55); } },
  blob: { name: 'Forme organique', colors: ['#a18cd1'], draw: (ctx, w, h, c) => {
    const b = () => { ctx.moveTo(w * 0.5, h * 0.08); ctx.bezierCurveTo(w * 0.85, h * 0.05, w * 0.98, h * 0.4, w * 0.85, h * 0.62); ctx.bezierCurveTo(w * 0.72, h * 0.88, w * 0.35, h * 0.95, w * 0.18, h * 0.75); ctx.bezierCurveTo(w * 0.02, h * 0.55, w * 0.15, h * 0.1, w * 0.5, h * 0.08); ctx.closePath(); };
    fill(ctx, rad(ctx, w * 0.35, h * 0.3, w * 0.8, [[0, shade(c[0], 0.6)], [0.5, c[0]], [1, shade(c[0], -0.45)]]), b);
    shine(ctx, w * 0.28, h * 0.15, w * 0.3, h * 0.14, 0.5);
  } },
  star3d: { name: 'Étoile 3D', colors: ['#ffde59'], draw: (ctx, w, h, c) => { ground(ctx, w, h, 0.95); solid(ctx, w, h, c[0], () => star(ctx, w / 2, h * 0.5, w * 0.45, 0.48), 0.06); } },
  heart3d: { name: 'Cœur 3D', colors: ['#ff3b5c'], draw: (ctx, w, h, c) => { ground(ctx, w, h, 0.97); solid(ctx, w, h, c[0], () => heart(ctx, w * 0.06, h * 0.1, w * 0.88, h * 0.8), 0.06); shine(ctx, w * 0.18, h * 0.15, w * 0.22, h * 0.12, 0.6); } },
  coin: { name: 'Pièce', colors: ['#f5c242'], draw: (ctx, w, h, c) => {
    ground(ctx, w, h);
    fill(ctx, shade(c[0], -0.4), () => ell(ctx, w * 0.52, h * 0.5, w * 0.42, w * 0.42));
    fill(ctx, rad(ctx, w * 0.38, h * 0.32, w * 0.6, [[0, shade(c[0], 0.6)], [0.5, c[0]], [1, shade(c[0], -0.3)]]), () => ell(ctx, w / 2, h * 0.47, w * 0.42, w * 0.42));
    stroke(ctx, shade(c[0], -0.25), w * 0.025, () => ell(ctx, w / 2, h * 0.47, w * 0.33, w * 0.33));
    label(ctx, '€', w / 2, h * 0.48, w * 0.36, shade(c[0], -0.35));
  } },
  gem: { name: 'Diamant', colors: ['#38b6ff'], draw: (ctx, w, h, c) => {
    ground(ctx, w, h, 0.95);
    const t = h * 0.28;
    fill(ctx, shade(c[0], 0.45), () => poly(ctx, [[w * 0.28, h * 0.1], [w * 0.72, h * 0.1], [w * 0.92, t], [w * 0.08, t]]));
    fill(ctx, c[0], () => poly(ctx, [[w * 0.08, t], [w * 0.5, t], [w * 0.5, h * 0.88]]));
    fill(ctx, shade(c[0], -0.35), () => poly(ctx, [[w * 0.5, t], [w * 0.92, t], [w * 0.5, h * 0.88]]));
    fill(ctx, shade(c[0], 0.2), () => poly(ctx, [[w * 0.28, h * 0.1], [w * 0.5, t], [w * 0.08, t]]));
  } },
  cloud3d: { name: 'Nuage 3D', colors: ['#dbe9ff'], draw: (ctx, w, h, c) => { solid(ctx, w, h, c[0], () => cloud(ctx, w * 0.05, h * 0.2, w * 0.9, h * 0.6), 0.04); } },
  arrow3d: { name: 'Flèche 3D', colors: ['#00bf63'], draw: (ctx, w, h, c) => { solid(ctx, w, h, c[0], () => poly(ctx, [[w * 0.05, h * 0.38], [w * 0.55, h * 0.38], [w * 0.55, h * 0.18], [w * 0.95, h * 0.5], [w * 0.55, h * 0.82], [w * 0.55, h * 0.62], [w * 0.05, h * 0.62]]), 0.07); } },
  button3d: { name: 'Bouton 3D', colors: ['#8c52ff', '#ffffff'], draw: (ctx, w, h, c) => {
    fill(ctx, shade(c[0], -0.4), () => rr(ctx, w * 0.04, h * 0.3, w * 0.92, h * 0.5, h * 0.25));
    fill(ctx, lin(ctx, 0, h * 0.2, 0, h * 0.7, [[0, shade(c[0], 0.3)], [1, c[0]]]), () => rr(ctx, w * 0.04, h * 0.2, w * 0.92, h * 0.5, h * 0.25));
    shine(ctx, w * 0.12, h * 0.22, w * 0.76, h * 0.16, 0.4);
    label(ctx, 'CLIQUE ICI', w / 2, h * 0.45, h * 0.17, c[1]);
  } },
  bubble3d: { name: 'Bulle 3D', colors: ['#4facfe'], draw: (ctx, w, h, c) => { solid(ctx, w, h, c[0], () => { rr(ctx, w * 0.08, h * 0.1, w * 0.84, h * 0.6, h * 0.18); ctx.moveTo(w * 0.25, h * 0.68); ctx.lineTo(w * 0.2, h * 0.9); ctx.lineTo(w * 0.45, h * 0.69); ctx.closePath(); }, 0.05); [0.33, 0.5, 0.67].forEach((x) => fill(ctx, '#ffffff', () => ell(ctx, w * x, h * 0.4, w * 0.045, w * 0.045))); } },
  bolt3d: { name: 'Éclair 3D', colors: ['#ffd54a'], draw: (ctx, w, h, c) => { solid(ctx, w, h, c[0], () => bolt(ctx, w * 0.15, h * 0.05, w * 0.7, h * 0.9), 0.06); } },
  torusFlat: { name: 'Bague', colors: ['#c0c0c8'], draw: (ctx, w, h, c) => { ground(ctx, w, h); stroke(ctx, lin(ctx, 0, 0, w, h, [[0, shade(c[0], 0.6)], [0.5, shade(c[0], -0.3)], [1, shade(c[0], 0.4)]]), w * 0.1, () => ell(ctx, w / 2, h * 0.5, w * 0.38, h * 0.24)); } },
};

// ---------- illustrations ----------
const ILLU = {
  sun: { name: 'Soleil', colors: ['#ffbd59', '#ff914d'], draw: (ctx, w, h, c) => {
    for (let i = 0; i < 12; i++) { ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(i * Math.PI / 6); fill(ctx, c[1], () => rr(ctx, -w * 0.03, -h * 0.48, w * 0.06, h * 0.14, w * 0.03)); ctx.restore(); }
    fill(ctx, rad(ctx, w * 0.45, h * 0.42, w * 0.32, [[0, shade(c[0], 0.3)], [1, c[0]]]), () => ell(ctx, w / 2, h / 2, w * 0.28, h * 0.28));
  } },
  moon: { name: 'Lune', colors: ['#ffe9a6', '#1d2b64'], draw: (ctx, w, h, c) => {
    fill(ctx, c[0], () => { ctx.moveTo(w * 0.6, h * 0.08); ctx.bezierCurveTo(w * 0.15, h * 0.1, w * 0.05, h * 0.75, w * 0.5, h * 0.9); ctx.bezierCurveTo(w * 0.75, h * 0.98, w * 0.92, h * 0.8, w * 0.95, h * 0.65); ctx.bezierCurveTo(w * 0.55, h * 0.8, w * 0.32, h * 0.38, w * 0.6, h * 0.08); ctx.closePath(); });
    [[0.75, 0.2], [0.85, 0.4], [0.68, 0.32]].forEach(([x, y], i) => fill(ctx, c[0], () => star(ctx, w * x, h * y, w * (0.05 - i * 0.01), 0.4, 4)));
  } },
  cloudFlat: { name: 'Nuage', colors: ['#ffffff', '#cfe0ff'], draw: (ctx, w, h, c) => { fill(ctx, c[1], () => cloud(ctx, w * 0.08, h * 0.28, w * 0.86, h * 0.6)); fill(ctx, c[0], () => cloud(ctx, w * 0.04, h * 0.2, w * 0.86, h * 0.6)); } },
  rainbow: { name: 'Arc-en-ciel', colors: ['#ff5757', '#ffbd59', '#7ed957', '#38b6ff'], draw: (ctx, w, h, c) => { c.forEach((col, i) => stroke(ctx, col, w * 0.07, () => { ctx.arc(w / 2, h * 0.85, w * (0.42 - i * 0.075), Math.PI, 0); }, 'butt')); } },
  mountain: { name: 'Montagnes', colors: ['#5271ff', '#ffffff', '#1d2b64'], draw: (ctx, w, h, c) => {
    fill(ctx, c[2], () => poly(ctx, [[0, h], [w * 0.3, h * 0.35], [w * 0.55, h], [0, h]]));
    fill(ctx, c[0], () => poly(ctx, [[w * 0.2, h], [w * 0.6, h * 0.12], [w, h], [w * 0.2, h]]));
    fill(ctx, c[1], () => poly(ctx, [[w * 0.6, h * 0.12], [w * 0.69, h * 0.32], [w * 0.62, h * 0.29], [w * 0.55, h * 0.34], [w * 0.5, h * 0.3]]));
  } },
  waves: { name: 'Vagues', colors: ['#38b6ff', '#0097b2'], draw: (ctx, w, h, c) => { c.forEach((col, i) => stroke(ctx, col, h * 0.08, () => { const y = h * (0.35 + i * 0.25); ctx.moveTo(0, y); for (let x = 0; x < 4; x++) ctx.quadraticCurveTo(w * (x / 4 + 0.125), y - h * 0.15, w * (x / 4 + 0.25), y); })); } },
  palm: { name: 'Palmier', colors: ['#00bf63', '#8b5e34'], draw: (ctx, w, h, c) => {
    stroke(ctx, c[1], w * 0.07, () => { ctx.moveTo(w * 0.45, h); ctx.quadraticCurveTo(w * 0.5, h * 0.6, w * 0.58, h * 0.32); });
    [[-2.6, 0.35], [-1.9, 0.38], [-0.9, 0.38], [-0.2, 0.34], [-1.4, 0.3]].forEach(([a, r]) => { ctx.save(); ctx.translate(w * 0.58, h * 0.3); ctx.rotate(a); fill(ctx, c[0], () => { ctx.moveTo(0, 0); ctx.quadraticCurveTo(w * r * 0.5, -h * 0.12, w * r, 0); ctx.quadraticCurveTo(w * r * 0.5, h * 0.02, 0, 0); ctx.closePath(); }); ctx.restore(); });
  } },
  leaf: { name: 'Feuille', colors: ['#7ed957', '#3a7d2c'], draw: (ctx, w, h, c) => { fill(ctx, c[0], () => { ctx.moveTo(w * 0.1, h * 0.9); ctx.bezierCurveTo(w * 0.05, h * 0.3, w * 0.5, h * 0.05, w * 0.92, h * 0.08); ctx.bezierCurveTo(w * 0.95, h * 0.5, w * 0.6, h * 0.95, w * 0.1, h * 0.9); ctx.closePath(); }); stroke(ctx, c[1], w * 0.025, () => { ctx.moveTo(w * 0.1, h * 0.9); ctx.quadraticCurveTo(w * 0.45, h * 0.45, w * 0.8, h * 0.2); }); } },
  flower: { name: 'Fleur', colors: ['#ff66c4', '#ffde59'], draw: (ctx, w, h, c) => { for (let i = 0; i < 6; i++) { ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(i * Math.PI / 3); fill(ctx, c[0], () => ell(ctx, 0, -h * 0.24, w * 0.14, h * 0.22)); ctx.restore(); } fill(ctx, c[1], () => ell(ctx, w / 2, h / 2, w * 0.14, h * 0.14)); } },
  cactus: { name: 'Cactus', colors: ['#2e9e5b', '#e07a5f'], draw: (ctx, w, h, c) => {
    fill(ctx, c[0], () => { rr(ctx, w * 0.4, h * 0.05, w * 0.2, h * 0.7, w * 0.1); rr(ctx, w * 0.18, h * 0.28, w * 0.14, h * 0.3, w * 0.07); rr(ctx, w * 0.68, h * 0.2, w * 0.14, h * 0.28, w * 0.07); rr(ctx, w * 0.18, h * 0.48, w * 0.3, h * 0.1, w * 0.05); rr(ctx, w * 0.52, h * 0.4, w * 0.3, h * 0.1, w * 0.05); });
    fill(ctx, c[1], () => poly(ctx, [[w * 0.25, h * 0.72], [w * 0.75, h * 0.72], [w * 0.68, h * 0.98], [w * 0.32, h * 0.98]]));
  } },
  plant: { name: 'Plante en pot', colors: ['#7ed957', '#f4f1ea', '#3a7d2c'], draw: (ctx, w, h, c) => {
    [[-0.6, 0.38], [0, 0.42], [0.6, 0.38], [-0.3, 0.3], [0.3, 0.3]].forEach(([a, r]) => { ctx.save(); ctx.translate(w / 2, h * 0.55); ctx.rotate(a); fill(ctx, a ? c[0] : c[2], () => { ctx.moveTo(0, 0); ctx.bezierCurveTo(-w * 0.12, -h * r * 0.5, -w * 0.06, -h * r, 0, -h * r); ctx.bezierCurveTo(w * 0.06, -h * r, w * 0.12, -h * r * 0.5, 0, 0); ctx.closePath(); }); ctx.restore(); });
    fill(ctx, c[1], () => poly(ctx, [[w * 0.28, h * 0.55], [w * 0.72, h * 0.55], [w * 0.65, h * 0.98], [w * 0.35, h * 0.98]]));
  } },
  coffee: { name: 'Café', colors: ['#ffffff', '#6f4e37', '#c8a27a'], draw: (ctx, w, h, c) => {
    stroke(ctx, c[0], w * 0.06, () => ell(ctx, w * 0.75, h * 0.55, w * 0.12, h * 0.12));
    fill(ctx, c[0], () => { ctx.moveTo(w * 0.15, h * 0.35); ctx.lineTo(w * 0.75, h * 0.35); ctx.lineTo(w * 0.68, h * 0.88); ctx.quadraticCurveTo(w * 0.45, h * 0.95, w * 0.22, h * 0.88); ctx.closePath(); });
    fill(ctx, c[1], () => ell(ctx, w * 0.45, h * 0.36, w * 0.3, h * 0.05));
    [0.33, 0.45, 0.57].forEach((x) => stroke(ctx, c[2], w * 0.03, () => { ctx.moveTo(w * x, h * 0.25); ctx.quadraticCurveTo(w * (x + 0.05), h * 0.16, w * x, h * 0.06); }));
  } },
  gift: { name: 'Cadeau', colors: ['#ff5757', '#ffde59'], draw: (ctx, w, h, c) => {
    fill(ctx, c[0], () => rr(ctx, w * 0.1, h * 0.4, w * 0.8, h * 0.55, w * 0.03));
    fill(ctx, shade(c[0], 0.15), () => rr(ctx, w * 0.05, h * 0.28, w * 0.9, h * 0.15, w * 0.03));
    fill(ctx, c[1], () => { ctx.rect(w * 0.44, h * 0.28, w * 0.12, h * 0.67); });
    stroke(ctx, c[1], w * 0.06, () => { ctx.moveTo(w / 2, h * 0.28); ctx.bezierCurveTo(w * 0.3, h * 0.02, w * 0.12, h * 0.2, w / 2, h * 0.28); ctx.moveTo(w / 2, h * 0.28); ctx.bezierCurveTo(w * 0.7, h * 0.02, w * 0.88, h * 0.2, w / 2, h * 0.28); });
  } },
  trophy: { name: 'Trophée', colors: ['#f5c242', '#8b5e34'], draw: (ctx, w, h, c) => {
    stroke(ctx, shade(c[0], -0.15), w * 0.05, () => { ell(ctx, w * 0.2, h * 0.28, w * 0.12, h * 0.12); ell(ctx, w * 0.8, h * 0.28, w * 0.12, h * 0.12); });
    fill(ctx, lin(ctx, w * 0.2, 0, w * 0.8, 0, [[0, shade(c[0], -0.2)], [0.4, shade(c[0], 0.4)], [1, shade(c[0], -0.3)]]), () => { ctx.moveTo(w * 0.22, h * 0.08); ctx.lineTo(w * 0.78, h * 0.08); ctx.bezierCurveTo(w * 0.78, h * 0.5, w * 0.6, h * 0.58, w * 0.5, h * 0.6); ctx.bezierCurveTo(w * 0.4, h * 0.58, w * 0.22, h * 0.5, w * 0.22, h * 0.08); ctx.closePath(); });
    fill(ctx, shade(c[0], -0.2), () => rr(ctx, w * 0.45, h * 0.58, w * 0.1, h * 0.18, 2));
    fill(ctx, c[1], () => rr(ctx, w * 0.28, h * 0.76, w * 0.44, h * 0.18, w * 0.03));
  } },
  rocket: { name: 'Fusée', colors: ['#f4f1ea', '#ff5757', '#38b6ff'], draw: (ctx, w, h, c) => {
    fill(ctx, '#ffbd59', () => { ctx.moveTo(w * 0.4, h * 0.78); ctx.quadraticCurveTo(w / 2, h * 1.05, w * 0.6, h * 0.78); ctx.closePath(); });
    fill(ctx, c[1], () => { poly(ctx, [[w * 0.32, h * 0.55], [w * 0.18, h * 0.8], [w * 0.36, h * 0.75]]); poly(ctx, [[w * 0.68, h * 0.55], [w * 0.82, h * 0.8], [w * 0.64, h * 0.75]]); });
    fill(ctx, lin(ctx, w * 0.32, 0, w * 0.68, 0, [[0, shade(c[0], -0.15)], [0.5, c[0]], [1, shade(c[0], -0.25)]]), () => { ctx.moveTo(w / 2, h * 0.04); ctx.bezierCurveTo(w * 0.78, h * 0.25, w * 0.7, h * 0.65, w * 0.64, h * 0.8); ctx.lineTo(w * 0.36, h * 0.8); ctx.bezierCurveTo(w * 0.3, h * 0.65, w * 0.22, h * 0.25, w / 2, h * 0.04); ctx.closePath(); });
    fill(ctx, c[2], () => ell(ctx, w / 2, h * 0.38, w * 0.09, w * 0.09));
    fill(ctx, c[1], () => { ctx.moveTo(w / 2, h * 0.04); ctx.bezierCurveTo(w * 0.62, h * 0.12, w * 0.66, h * 0.17, w * 0.67, h * 0.2); ctx.lineTo(w * 0.33, h * 0.2); ctx.bezierCurveTo(w * 0.34, h * 0.17, w * 0.38, h * 0.12, w / 2, h * 0.04); ctx.closePath(); });
  } },
  bulb: { name: 'Ampoule', colors: ['#ffde59', '#545454'], draw: (ctx, w, h, c) => {
    fill(ctx, rad(ctx, w / 2, h * 0.38, w * 0.5, [[0, '#fffbe6'], [0.6, c[0]], [1, rgba(c[0], 0)]]), () => ell(ctx, w / 2, h * 0.38, w * 0.48, w * 0.48));
    fill(ctx, c[0], () => { ctx.moveTo(w * 0.32, h * 0.6); ctx.bezierCurveTo(w * 0.1, h * 0.42, w * 0.2, h * 0.08, w / 2, h * 0.08); ctx.bezierCurveTo(w * 0.8, h * 0.08, w * 0.9, h * 0.42, w * 0.68, h * 0.6); ctx.lineTo(w * 0.64, h * 0.72); ctx.lineTo(w * 0.36, h * 0.72); ctx.closePath(); });
    fill(ctx, c[1], () => { rr(ctx, w * 0.36, h * 0.74, w * 0.28, h * 0.06, 3); rr(ctx, w * 0.38, h * 0.82, w * 0.24, h * 0.06, 3); rr(ctx, w * 0.42, h * 0.9, w * 0.16, h * 0.05, 3); });
  } },
  megaphone: { name: 'Mégaphone', colors: ['#ff5757', '#ffffff'], draw: (ctx, w, h, c) => {
    fill(ctx, c[0], () => poly(ctx, [[w * 0.18, h * 0.38], [w * 0.75, h * 0.12], [w * 0.75, h * 0.88], [w * 0.18, h * 0.62]]));
    fill(ctx, shade(c[0], -0.25), () => ell(ctx, w * 0.75, h / 2, w * 0.08, h * 0.38));
    fill(ctx, c[1], () => rr(ctx, w * 0.06, h * 0.38, w * 0.14, h * 0.24, w * 0.03));
    stroke(ctx, c[0], w * 0.035, () => { ctx.moveTo(w * 0.88, h * 0.3); ctx.lineTo(w * 0.96, h * 0.22); ctx.moveTo(w * 0.9, h / 2); ctx.lineTo(w * 0.99, h / 2); ctx.moveTo(w * 0.88, h * 0.7); ctx.lineTo(w * 0.96, h * 0.78); });
  } },
  camera: { name: 'Appareil photo', colors: ['#1b1a22', '#9b98a8'], draw: (ctx, w, h, c) => {
    fill(ctx, c[0], () => { rr(ctx, w * 0.05, h * 0.28, w * 0.9, h * 0.6, w * 0.08); rr(ctx, w * 0.3, h * 0.16, w * 0.3, h * 0.16, w * 0.04); });
    fill(ctx, c[1], () => ell(ctx, w / 2, h * 0.58, w * 0.22, w * 0.22));
    fill(ctx, rad(ctx, w * 0.45, h * 0.52, w * 0.18, [[0, '#6b8cff'], [1, '#0b0b0f']]), () => ell(ctx, w / 2, h * 0.58, w * 0.16, w * 0.16));
    fill(ctx, '#ffde59', () => ell(ctx, w * 0.82, h * 0.38, w * 0.04, w * 0.04));
  } },
  music: { name: 'Note de musique', colors: ['#8c52ff'], draw: (ctx, w, h, c) => {
    fill(ctx, c[0], () => { ell(ctx, w * 0.28, h * 0.78, w * 0.16, h * 0.12); ell(ctx, w * 0.75, h * 0.68, w * 0.16, h * 0.12); });
    fill(ctx, c[0], () => { ctx.rect(w * 0.4, h * 0.15, w * 0.05, h * 0.63); ctx.rect(w * 0.87, h * 0.05, w * 0.05, h * 0.63); });
    fill(ctx, c[0], () => poly(ctx, [[w * 0.4, h * 0.15], [w * 0.92, h * 0.05], [w * 0.92, h * 0.17], [w * 0.4, h * 0.27]]));
  } },
  pin: { name: 'Repère', colors: ['#ff3131', '#ffffff'], draw: (ctx, w, h, c) => { ground(ctx, w, h, 0.95, 0.2); solid(ctx, w, h, c[0], () => { ctx.moveTo(w / 2, h * 0.92); ctx.bezierCurveTo(w * 0.1, h * 0.5, w * 0.1, h * 0.05, w / 2, h * 0.05); ctx.bezierCurveTo(w * 0.9, h * 0.05, w * 0.9, h * 0.5, w / 2, h * 0.92); ctx.closePath(); }, 0.03); fill(ctx, c[1], () => ell(ctx, w / 2, h * 0.36, w * 0.14, w * 0.14)); } },
  calendar: { name: 'Calendrier', colors: ['#ff5757', '#ffffff', '#1b1a22'], draw: (ctx, w, h, c) => {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.2)'; ctx.shadowBlur = w * 0.05; ctx.shadowOffsetY = w * 0.02;
    fill(ctx, c[1], () => rr(ctx, w * 0.08, h * 0.12, w * 0.84, h * 0.8, w * 0.1)); ctx.restore();
    fill(ctx, c[0], () => { ctx.moveTo(w * 0.08, h * 0.32); ctx.lineTo(w * 0.08, h * 0.22); ctx.quadraticCurveTo(w * 0.08, h * 0.12, w * 0.18, h * 0.12); ctx.lineTo(w * 0.82, h * 0.12); ctx.quadraticCurveTo(w * 0.92, h * 0.12, w * 0.92, h * 0.22); ctx.lineTo(w * 0.92, h * 0.32); ctx.closePath(); });
    label(ctx, 'JUIN', w / 2, h * 0.22, h * 0.09, c[1]);
    label(ctx, '21', w / 2, h * 0.6, h * 0.34, c[2]);
  } },
  bag: { name: 'Sac shopping', colors: ['#ff914d', '#1b1a22'], draw: (ctx, w, h, c) => {
    stroke(ctx, c[1], w * 0.04, () => { ctx.moveTo(w * 0.35, h * 0.35); ctx.bezierCurveTo(w * 0.35, h * 0.05, w * 0.65, h * 0.05, w * 0.65, h * 0.35); });
    fill(ctx, c[0], () => poly(ctx, [[w * 0.15, h * 0.28], [w * 0.85, h * 0.28], [w * 0.9, h * 0.95], [w * 0.1, h * 0.95]]));
    fill(ctx, shade(c[0], -0.2), () => poly(ctx, [[w * 0.15, h * 0.28], [w * 0.85, h * 0.28], [w * 0.86, h * 0.36], [w * 0.14, h * 0.36]]));
  } },
  crown: { name: 'Couronne', colors: ['#f5c242', '#ff3b5c'], draw: (ctx, w, h, c) => {
    fill(ctx, lin(ctx, 0, 0, w, 0, [[0, shade(c[0], -0.2)], [0.5, shade(c[0], 0.35)], [1, shade(c[0], -0.25)]]), () => poly(ctx, [[w * 0.08, h * 0.3], [w * 0.3, h * 0.55], [w / 2, h * 0.15], [w * 0.7, h * 0.55], [w * 0.92, h * 0.3], [w * 0.82, h * 0.85], [w * 0.18, h * 0.85]]));
    [[0.08, 0.3], [0.5, 0.15], [0.92, 0.3]].forEach(([x, y]) => fill(ctx, c[0], () => ell(ctx, w * x, h * y, w * 0.05, w * 0.05)));
    fill(ctx, c[1], () => ell(ctx, w / 2, h * 0.68, w * 0.06, w * 0.06));
  } },
  clock: { name: 'Horloge', colors: ['#ffffff', '#1b1a22', '#ff5757'], draw: (ctx, w, h, c) => {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.2)'; ctx.shadowBlur = w * 0.05;
    fill(ctx, c[0], () => ell(ctx, w / 2, h / 2, w * 0.44, w * 0.44)); ctx.restore();
    stroke(ctx, c[1], w * 0.035, () => ell(ctx, w / 2, h / 2, w * 0.44, w * 0.44));
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; stroke(ctx, c[1], w * 0.02, () => { ctx.moveTo(w / 2 + Math.cos(a) * w * 0.34, h / 2 + Math.sin(a) * w * 0.34); ctx.lineTo(w / 2 + Math.cos(a) * w * 0.39, h / 2 + Math.sin(a) * w * 0.39); }); }
    stroke(ctx, c[1], w * 0.04, () => { ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2, h * 0.25); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w * 0.68, h * 0.58); });
    stroke(ctx, c[2], w * 0.015, () => { ctx.moveTo(w / 2, h / 2); ctx.lineTo(w * 0.3, h * 0.4); });
  } },
  mail: { name: 'Enveloppe', colors: ['#5271ff', '#ffffff'], draw: (ctx, w, h, c) => {
    fill(ctx, c[0], () => rr(ctx, w * 0.06, h * 0.2, w * 0.88, h * 0.6, w * 0.05));
    stroke(ctx, c[1], w * 0.03, () => { ctx.moveTo(w * 0.1, h * 0.25); ctx.lineTo(w / 2, h * 0.55); ctx.lineTo(w * 0.9, h * 0.25); });
  } },
};

// ---------- décors, badges et accents ----------
const DECOR = {
  squiggle: { name: 'Gribouillis', colors: ['#ff66c4'], draw: (ctx, w, h, c) => stroke(ctx, c[0], h * 0.12, () => { ctx.moveTo(w * 0.04, h / 2); for (let i = 0; i < 6; i++) ctx.quadraticCurveTo(w * (0.04 + (i + 0.5) * 0.153), i % 2 ? h * 0.9 : h * 0.1, w * (0.04 + (i + 1) * 0.153), h / 2); }) },
  underline: { name: 'Soulignement', colors: ['#ffbd59'], draw: (ctx, w, h, c) => stroke(ctx, c[0], h * 0.18, () => { ctx.moveTo(w * 0.03, h * 0.62); ctx.bezierCurveTo(w * 0.35, h * 0.3, w * 0.65, h * 0.55, w * 0.97, h * 0.35); ctx.moveTo(w * 0.12, h * 0.85); ctx.quadraticCurveTo(w * 0.5, h * 0.55, w * 0.85, h * 0.68); }) },
  circled: { name: 'Entouré', colors: ['#ff3131'], draw: (ctx, w, h, c) => stroke(ctx, c[0], Math.min(w, h) * 0.035, () => { ctx.moveTo(w * 0.62, h * 0.06); ctx.bezierCurveTo(w * 0.05, h * 0.02, w * 0.02, h * 0.92, w * 0.5, h * 0.94); ctx.bezierCurveTo(w * 0.98, h * 0.96, w * 1.0, h * 0.12, w * 0.35, h * 0.12); }) },
  arrowHand: { name: 'Flèche dessinée', colors: ['#1b1a22'], draw: (ctx, w, h, c) => stroke(ctx, c[0], Math.min(w, h) * 0.06, () => { ctx.moveTo(w * 0.05, h * 0.8); ctx.bezierCurveTo(w * 0.25, h * 0.2, w * 0.6, h * 0.1, w * 0.92, h * 0.35); ctx.moveTo(w * 0.72, h * 0.15); ctx.lineTo(w * 0.93, h * 0.35); ctx.lineTo(w * 0.68, h * 0.48); }) },
  sparkles: { name: 'Étincelles', colors: ['#ffde59'], draw: (ctx, w, h, c) => { [[0.35, 0.55, 0.3], [0.75, 0.25, 0.18], [0.8, 0.75, 0.12]].forEach(([x, y, r]) => fill(ctx, c[0], () => { const cx = w * x, cy = h * y, R = Math.min(w, h) * r; ctx.moveTo(cx, cy - R); ctx.quadraticCurveTo(cx, cy, cx + R, cy); ctx.quadraticCurveTo(cx, cy, cx, cy + R); ctx.quadraticCurveTo(cx, cy, cx - R, cy); ctx.quadraticCurveTo(cx, cy, cx, cy - R); ctx.closePath(); })); } },
  confetti: { name: 'Confettis', colors: ['#ff5757', '#ffde59', '#38b6ff', '#7ed957', '#cb6ce6'], draw: (ctx, w, h, c) => { let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 60; i++) { ctx.save(); ctx.translate(r() * w, r() * h); ctx.rotate(r() * 6); fill(ctx, c[i % c.length], () => rr(ctx, 0, 0, w * 0.035, h * 0.015, 2)); ctx.restore(); } } },
  burst: { name: 'Rayons', colors: ['#ffde59'], draw: (ctx, w, h, c) => { for (let i = 0; i < 16; i++) { ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(i * Math.PI / 8); fill(ctx, rgba(c[0], 0.9), () => poly(ctx, [[0, 0], [-w * 0.05, -h * 0.5], [w * 0.05, -h * 0.5]])); ctx.restore(); } } },
  dots: { name: 'Trame de points', colors: ['#1b1a22'], draw: (ctx, w, h, c) => { const n = 8; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) fill(ctx, c[0], () => ell(ctx, w * (x + 0.5) / n, h * (y + 0.5) / n, Math.min(w, h) * 0.018, Math.min(w, h) * 0.018)); } },
  orb: { name: 'Halo dégradé', colors: ['#8c52ff', '#ff66c4'], draw: (ctx, w, h, c) => { fill(ctx, rad(ctx, w / 2, h / 2, w / 2, [[0, rgba(c[1], 0.95)], [0.45, rgba(c[0], 0.75)], [1, rgba(c[0], 0)]]), () => ell(ctx, w / 2, h / 2, w / 2, h / 2)); } },
  mesh: { name: 'Dégradé maillé', colors: ['#ff9a9e', '#a18cd1', '#84fab0'], draw: (ctx, w, h, c) => { fill(ctx, c[0], () => rr(ctx, 0, 0, w, h, Math.min(w, h) * 0.08)); [[0.8, 0.2, c[1]], [0.2, 0.85, c[2]], [0.9, 0.9, c[1]]].forEach(([x, y, col]) => fill(ctx, rad(ctx, w * x, h * y, Math.max(w, h) * 0.6, [[0, rgba(col, 0.95)], [1, rgba(col, 0)]]), () => rr(ctx, 0, 0, w, h, Math.min(w, h) * 0.08))); } },
  ribbon: { name: 'Ruban', colors: ['#ff3131', '#ffffff'], draw: (ctx, w, h, c) => {
    fill(ctx, shade(c[0], -0.3), () => { poly(ctx, [[0, h * 0.35], [w * 0.15, h * 0.35], [w * 0.15, h * 0.85], [0, h * 0.85], [w * 0.06, h * 0.6]]); poly(ctx, [[w, h * 0.35], [w * 0.85, h * 0.35], [w * 0.85, h * 0.85], [w, h * 0.85], [w * 0.94, h * 0.6]]); });
    fill(ctx, c[0], () => rr(ctx, w * 0.08, h * 0.15, w * 0.84, h * 0.55, 3));
    label(ctx, 'NOUVEAU', w / 2, h * 0.43, h * 0.28, c[1]);
  } },
  seal: { name: 'Badge cranté', colors: ['#00bf63', '#ffffff'], draw: (ctx, w, h, c) => { fill(ctx, c[0], () => star(ctx, w / 2, h / 2, Math.min(w, h) * 0.48, 0.86, 20)); stroke(ctx, c[1], Math.min(w, h) * 0.015, () => ell(ctx, w / 2, h / 2, w * 0.36, h * 0.36)); label(ctx, '100 %', w / 2, h * 0.45, h * 0.17, c[1]); label(ctx, 'GARANTI', w / 2, h * 0.62, h * 0.08, c[1], 700); } },
  saleStar: { name: 'Étiquette promo', colors: ['#ff3131', '#ffffff'], draw: (ctx, w, h, c) => { ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-0.15); ctx.translate(-w / 2, -h / 2); fill(ctx, c[0], () => star(ctx, w / 2, h / 2, Math.min(w, h) * 0.48, 0.78, 14)); label(ctx, '-50%', w / 2, h * 0.5, h * 0.26, c[1]); ctx.restore(); } },
  tag: { name: 'Étiquette prix', colors: ['#1b1a22', '#ffde59'], draw: (ctx, w, h, c) => { fill(ctx, c[0], () => poly(ctx, [[w * 0.2, h * 0.15], [w * 0.95, h * 0.15], [w * 0.95, h * 0.85], [w * 0.2, h * 0.85], [w * 0.03, h / 2]])); fill(ctx, c[1], () => ell(ctx, w * 0.17, h / 2, h * 0.06, h * 0.06)); label(ctx, '19,90 €', w * 0.58, h / 2, h * 0.3, c[1]); } },
  speech: { name: 'Bulle de dialogue', colors: ['#ffffff', '#1b1a22'], draw: (ctx, w, h, c) => { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = w * 0.05; ctx.shadowOffsetY = h * 0.03; fill(ctx, c[0], () => { rr(ctx, w * 0.04, h * 0.06, w * 0.92, h * 0.66, h * 0.2); ctx.moveTo(w * 0.62, h * 0.7); ctx.lineTo(w * 0.8, h * 0.95); ctx.lineTo(w * 0.78, h * 0.7); ctx.closePath(); }); ctx.restore(); label(ctx, 'Salut !', w / 2, h * 0.39, h * 0.22, c[1]); } },
  quotes: { name: 'Guillemets', colors: ['#ffbd59'], draw: (ctx, w, h, c) => { [0.25, 0.68].forEach((x) => fill(ctx, c[0], () => { ell(ctx, w * x, h * 0.42, w * 0.15, w * 0.15); ctx.moveTo(w * (x + 0.13), h * 0.45); ctx.quadraticCurveTo(w * (x + 0.1), h * 0.85, w * (x - 0.1), h * 0.92); ctx.quadraticCurveTo(w * (x + 0.02), h * 0.7, w * (x - 0.02), h * 0.52); ctx.closePath(); })); } },
  check: { name: 'Validé', colors: ['#00bf63', '#ffffff'], draw: (ctx, w, h, c) => { solid(ctx, w, h, c[0], () => ell(ctx, w / 2, h / 2, w * 0.44, h * 0.44), 0.04); stroke(ctx, c[1], w * 0.09, () => { ctx.moveTo(w * 0.3, h * 0.52); ctx.lineTo(w * 0.45, h * 0.66); ctx.lineTo(w * 0.72, h * 0.36); }); } },
  rating: { name: 'Note 5 étoiles', colors: ['#ffbd59', '#d9d9d9'], draw: (ctx, w, h, c) => { for (let i = 0; i < 5; i++) fill(ctx, c[0], () => star(ctx, w * (0.1 + i * 0.2), h / 2, Math.min(w / 11, h * 0.45), 0.45)); } },
  progress: { name: 'Barre de progression', colors: ['#8c52ff', '#e9e6ff'], draw: (ctx, w, h, c) => { fill(ctx, c[1], () => rr(ctx, 0, h * 0.3, w, h * 0.4, h * 0.2)); fill(ctx, lin(ctx, 0, 0, w, 0, [[0, shade(c[0], 0.25)], [1, c[0]]]), () => rr(ctx, 0, h * 0.3, w * 0.72, h * 0.4, h * 0.2)); } },
  divider: { name: 'Séparateur élégant', colors: ['#b08d57'], draw: (ctx, w, h, c) => { stroke(ctx, c[0], h * 0.06, () => { ctx.moveTo(0, h / 2); ctx.lineTo(w * 0.42, h / 2); ctx.moveTo(w * 0.58, h / 2); ctx.lineTo(w, h / 2); }); fill(ctx, c[0], () => poly(ctx, [[w / 2, h * 0.1], [w * 0.56, h / 2], [w / 2, h * 0.9], [w * 0.44, h / 2]])); } },
  tape: { name: 'Ruban adhésif', colors: ['#ffde59'], draw: (ctx, w, h, c) => { ctx.save(); ctx.globalAlpha *= 0.85; fill(ctx, c[0], () => { ctx.moveTo(0, h * 0.2); for (let i = 0; i <= 6; i++) ctx.lineTo(w * 0.03 * (i % 2), h * (0.2 + i * 0.1)); ctx.lineTo(w, h * 0.8); for (let i = 0; i <= 6; i++) ctx.lineTo(w - w * 0.03 * (i % 2), h * (0.8 - i * 0.1)); ctx.closePath(); }); ctx.restore(); } },
  polaroid: { name: 'Cadre Polaroïd', colors: ['#ffffff', '#d9d7e4'], draw: (ctx, w, h, c) => { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = w * 0.06; ctx.shadowOffsetY = w * 0.03; fill(ctx, c[0], () => ctx.rect(0, 0, w, h)); ctx.restore(); fill(ctx, c[1], () => ctx.rect(w * 0.06, w * 0.06, w * 0.88, h * 0.72)); } },
  film: { name: 'Pellicule', colors: ['#1b1a22', '#f4f1ea'], draw: (ctx, w, h, c) => { fill(ctx, c[0], () => ctx.rect(0, 0, w, h)); for (let i = 0; i < 10; i++) fill(ctx, c[1], () => { rr(ctx, w * (0.02 + i * 0.1), h * 0.05, w * 0.05, h * 0.08, 2); rr(ctx, w * (0.02 + i * 0.1), h * 0.87, w * 0.05, h * 0.08, 2); }); for (let i = 0; i < 3; i++) fill(ctx, shade(c[1], -0.3), () => ctx.rect(w * (0.03 + i * 0.33), h * 0.2, w * 0.3, h * 0.6)); } },
  halftone: { name: 'Trame dégradée', colors: ['#ff3131'], draw: (ctx, w, h, c) => { const n = 12; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.min(w, h) / n * 0.5 * (x / n); if (r > 0.3) fill(ctx, c[0], () => ell(ctx, w * (x + 0.5) / n, h * (y + 0.5) / n, r, r)); } } },
  stripes: { name: 'Bloc rayé', colors: ['#1b1a22'], draw: (ctx, w, h, c) => { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); for (let i = -10; i < 20; i++) stroke(ctx, c[0], Math.min(w, h) * 0.035, () => { ctx.moveTo(w * i / 10, h); ctx.lineTo(w * i / 10 + h, 0); }, 'butt'); ctx.restore(); } },
  grid: { name: 'Quadrillage', colors: ['#c9c6d6'], draw: (ctx, w, h, c) => { for (let i = 0; i <= 10; i++) stroke(ctx, c[0], 1.5, () => { ctx.moveTo(w * i / 10, 0); ctx.lineTo(w * i / 10, h); ctx.moveTo(0, h * i / 10); ctx.lineTo(w, h * i / 10); }, 'butt'); } },
  pillTag: { name: 'Pastille « En direct »', colors: ['#ff3131', '#ffffff'], draw: (ctx, w, h, c) => { fill(ctx, c[0], () => rr(ctx, 0, 0, w, h, h / 2)); fill(ctx, c[1], () => ell(ctx, h * 0.5, h / 2, h * 0.14, h * 0.14)); label(ctx, 'EN DIRECT', w * 0.58, h / 2, h * 0.38, c[1]); } },
  swipe: { name: 'Glisse vers le haut', colors: ['#ffffff'], draw: (ctx, w, h, c) => { stroke(ctx, c[0], w * 0.08, () => { ctx.moveTo(w * 0.2, h * 0.5); ctx.lineTo(w / 2, h * 0.2); ctx.lineTo(w * 0.8, h * 0.5); ctx.moveTo(w * 0.2, h * 0.8); ctx.lineTo(w / 2, h * 0.5); ctx.lineTo(w * 0.8, h * 0.8); }); } },
  notif: { name: 'Notification', colors: ['#ffffff', '#1b1a22', '#ff3b5c'], draw: (ctx, w, h, c) => { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.2)'; ctx.shadowBlur = h * 0.2; ctx.shadowOffsetY = h * 0.06; fill(ctx, rgba(c[0], 0.92), () => rr(ctx, 0, 0, w, h, h * 0.28)); ctx.restore(); fill(ctx, c[2], () => rr(ctx, h * 0.16, h * 0.2, h * 0.6, h * 0.6, h * 0.16)); fill(ctx, '#ffffff', () => heart(ctx, h * 0.3, h * 0.36, h * 0.32, h * 0.28)); ctx.textAlign = 'left'; ctx.font = `700 ${Math.round(h * 0.2)}px "Montserrat"`; ctx.fillStyle = c[1]; ctx.textBaseline = 'middle'; ctx.fillText('Nouveau message', h * 0.95, h * 0.36); ctx.font = `400 ${Math.round(h * 0.17)}px "Montserrat"`; ctx.fillText('Ta commande arrive demain', h * 0.95, h * 0.64); } },
};

// ---------- catalogue ----------
const group = (list, cat, ratio = 1) => Object.fromEntries(Object.entries(list).map(([id, a]) => [id, { ratio, ...a, cat }]));
export const ART = {
  ...group(DEVICES, 'Maquettes d’appareils'),
  ...group(MOCKUPS, 'Maquettes d’objets et de scènes'),
  ...group(FRAMES, 'Cadres décorés'),
  ...group(THREE, 'Objets 3D'),
  ...group(THREE_D, 'Objets 3D'),
  ...group(ILLU, 'Illustrations'),
  ...group(ILLUSTRATIONS, 'Illustrations'),
  ...group(DECOR, 'Décors et badges'),
  ...group(DECOR_MORE, 'Décors et badges'),
  ...group(STICKERS, 'Autocollants'),
};
// proportions des décors qui ne sont pas carrés
Object.assign(ART.squiggle, { ratio: 3.5 }); Object.assign(ART.underline, { ratio: 3 }); Object.assign(ART.circled, { ratio: 1.6 });
Object.assign(ART.arrowHand, { ratio: 1.5 }); Object.assign(ART.ribbon, { ratio: 3 }); Object.assign(ART.tag, { ratio: 2.2 });
Object.assign(ART.speech, { ratio: 1.5 }); Object.assign(ART.rating, { ratio: 5 }); Object.assign(ART.progress, { ratio: 6 });
Object.assign(ART.divider, { ratio: 6 }); Object.assign(ART.tape, { ratio: 3 }); Object.assign(ART.polaroid, { ratio: 0.84 });
Object.assign(ART.film, { ratio: 2.4 }); Object.assign(ART.pillTag, { ratio: 3.4 }); Object.assign(ART.notif, { ratio: 4.2 });
Object.assign(ART.waves, { ratio: 2 }); Object.assign(ART.rainbow, { ratio: 1.6 }); Object.assign(ART.mountain, { ratio: 1.5 });
Object.assign(ART.button3d, { ratio: 2.4 }); Object.assign(ART.pill, { ratio: 1.6 }); Object.assign(ART.mail, { ratio: 1.4 });
Object.assign(ART.cloudFlat, { ratio: 1.6 }); Object.assign(ART.cloud3d, { ratio: 1.6 }); Object.assign(ART.arrow3d, { ratio: 1.4 });

/** Calque illustration, centré, à la taille voulue (fraction du petit côté du design). */
export function artLayer(d, id, over = {}) {
  const a = ART[id];
  const s = Math.min(d.w, d.h) * (a.screen ? 0.62 : 0.32);
  const w = a.ratio >= 1 ? s : s * a.ratio, h = a.ratio >= 1 ? s / a.ratio : s;
  return { rot: 0, opacity: 1, locked: false, hidden: false, id: uid('a'), type: 'art', art: id, name: a.name,
    x: (d.w - w) / 2, y: (d.h - h) / 2, w, h, colors: [...a.colors], shadow: null, ...over };
}
/**
 * Maquette d'appareil : le corps, l'écran (cadre photo où déposer une capture) et le dessus (îlot, reflet).
 * Les trois calques restent séparés pour pouvoir remplacer l'image de l'écran à tout moment.
 */
export function deviceLayers(d, id, media = null, box = null, imageLayer) {
  const a = ART[id];
  const body = artLayer(d, id, box || {});
  // plusieurs emplacements possibles ; seul le premier reçoit la photo choisie
  const places = (a.screens || [a]).map((p, i) => {
    const [sx, sy, sw, sh, r] = p.screen, photo = i ? null : media;
    const l = imageLayer(d, photo, { x: body.x + sx * body.w, y: body.y + sy * body.h, w: sw * body.w, h: sh * body.h,
      radius: r ? Math.min(0.5, r * body.w / Math.min(sw * body.w, sh * body.h)) : 0, name: `Photo · ${a.name}`,
      ...(p.warp ? { warp: p.warp.map((q) => [...q]) } : {}), ...(p.mask ? { mask: p.mask } : {}), ...(p.rot ? { rot: p.rot } : {}) });
    if (photo?.w) {
      // support vu de biais : on recadre selon ses vraies proportions, pas selon la boîte qui l'entoure
      const k = (photo.w / photo.h) / (p.face || l.w / l.h);
      l.crop = k > 1 ? { x: (1 - 1 / k) / 2, y: 0, w: 1 / k, h: 1 } : { x: 0, y: (1 - k) / 2, w: 1, h: k };
    }
    return l;
  });
  if (!a.top) return [body, ...places];
  const top = { ...artLayer(d, id, { x: body.x, y: body.y, w: body.w, h: body.h }), part: 'top', name: `${a.name} (dessus)` };
  return [body, ...places, top];
}
export const isDevice = (id) => !!ART[id]?.screen;
