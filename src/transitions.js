// Transitions entre deux plans. Chaque transition reçoit les images des deux plans (A sortant, B entrant)
// et l'avancement p (0 → 1), et dessine le mélange sur le canvas.

// ---------- outils ----------
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const io = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const eo = (p) => 1 - Math.pow(1 - p, 3);
const ei = (p) => p * p * p;
const expoIO = (p) => (p === 0 ? 0 : p === 1 ? 1 : p < 0.5 ? Math.pow(2, 20 * p - 10) / 2 : (2 - Math.pow(2, -20 * p + 10)) / 2);
const back = (p) => { const c1 = 1.6, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const seg = (p, a, b) => clamp((p - a) / (b - a));
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Dessine un calque avec transformation autour d'un point (centre par défaut). */
function L(ctx, img, W, H, o = {}) {
  const { a = 1, x = 0, y = 0, s = 1, sx = s, sy = s, r = 0, cx = W / 2, cy = H / 2, f = null } = o;
  if (a <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= clamp(a);
  if (f) ctx.filter = f;
  ctx.translate(cx + x, cy + y);
  if (r) ctx.rotate(r);
  ctx.scale(sx, sy);
  ctx.drawImage(img, -cx, -cy, W, H);
  ctx.restore();
}
/** Dessine un calque à travers une forme (clip). */
function clipped(ctx, path, draw) {
  ctx.save();
  ctx.beginPath();
  path(ctx);
  ctx.clip();
  draw();
  ctx.restore();
}
/** Flou de mouvement : plusieurs copies décalées. */
function motion(ctx, img, W, H, x, y, dx, dy, a = 1, n = 9) {
  if (Math.hypot(dx, dy) < 1) { L(ctx, img, W, H, { x, y, a }); return; }
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1) - 0.5;
    L(ctx, img, W, H, { x: x + dx * k, y: y + dy * k, a: i === 0 ? a : (a * 1.15) / n });
  }
}

// canvas de travail
const pool = [];
export function releaseTransitionBuffers() {
  for (const cv of pool) if (cv) cv.width = cv.height = 0;
  pool.length = 0;
}
function tmp(i, W, H) {
  let c = pool[i];
  if (!c) { c = document.createElement('canvas'); c.ctx = c.getContext('2d', { willReadFrequently: true }); pool[i] = c; }
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  c.ctx.setTransform(1, 0, 0, 1, 0, 0);
  c.ctx.globalAlpha = 1;
  c.ctx.globalCompositeOperation = 'source-over';
  c.ctx.filter = 'none';
  c.ctx.clearRect(0, 0, W, H);
  return c;
}
/** Copie colorée d'un calque (un seul canal) pour les effets RVB. */
function tint(img, W, H, color, slot) {
  const c = tmp(slot, W, H);
  c.ctx.drawImage(img, 0, 0, W, H);
  c.ctx.globalCompositeOperation = 'multiply';
  c.ctx.fillStyle = color;
  c.ctx.fillRect(0, 0, W, H);
  c.ctx.globalCompositeOperation = 'destination-in';
  c.ctx.drawImage(img, 0, 0, W, H);
  return c;
}
function rgbSplit(ctx, img, W, H, off, a = 1) {
  const r = tint(img, W, H, '#ff0000', 10), g = tint(img, W, H, '#00ff00', 11), b = tint(img, W, H, '#0000ff', 12);
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.drawImage(g, 0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(r, -off, 0, W, H);
  ctx.drawImage(b, off, 0, W, H);
  ctx.restore();
}

// champs de bruit (pour l'encre, la brûlure, la fumée, la dissolution)
const fields = {};
function upscaledNoise(gw, gh, NW, NH, seed) {
  const small = document.createElement('canvas'); small.width = gw; small.height = gh;
  const sg = small.getContext('2d');
  const id = sg.createImageData(gw, gh);
  for (let i = 0; i < id.data.length; i += 4) { const v = hash(i * 0.37 + seed) * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  sg.putImageData(id, 0, 0);
  const big = document.createElement('canvas'); big.width = NW; big.height = NH;
  const bg = big.getContext('2d', { willReadFrequently: true });
  bg.imageSmoothingQuality = 'high';
  bg.filter = `blur(${Math.round(NW / gw / 2)}px)`;
  bg.drawImage(small, -2, -2, NW + 4, NH + 4);
  const d = bg.getImageData(0, 0, NW, NH).data;
  const out = new Float32Array(NW * NH);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255;
  return out;
}
function noiseField(kind = 'organic') {
  if (fields[kind]) return fields[kind];
  const NW = 192, NH = 108, f = new Float32Array(NW * NH);
  if (kind === 'fine') {
    // grain fin : chaque point apparaît à son tour (dissolution façon pellicule)
    for (let i = 0; i < f.length; i++) f[i] = hash(i * 1.31 + 7.7);
  } else {
    const n1 = upscaledNoise(7, 4, NW, NH, 1.3), n2 = upscaledNoise(16, 9, NW, NH, 9.1);
    for (let i = 0; i < f.length; i++) {
      const x = i % NW;
      // grandes taches + détails + avancée de gauche à droite : un front organique qui traverse l'image
      f[i] = 0.45 * n1[i] + 0.2 * n2[i] + 0.65 * (x / NW) + hash(i * 1.7) * 0.03;
    }
    let mn = Infinity, mx = -Infinity;
    for (const v of f) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
    for (let i = 0; i < f.length; i++) f[i] = (f[i] - mn) / (mx - mn);
  }
  fields[kind] = { f, NW, NH };
  return fields[kind];
}
/** Masque organique (0 → 1 selon p) appliqué au calque B. `edge` : couleur du bord (brûlure). */
function organic(ctx, A, B, p, W, H, edge = null, kind = 'organic') {
  const { f, NW, NH } = noiseField(kind);
  const m = tmp(20, NW, NH);
  const e = edge ? tmp(21, NW, NH) : null;
  const mi = m.maskData ??= m.ctx.createImageData(NW, NH);
  const ei2 = edge ? (e.maskData ??= e.ctx.createImageData(NW, NH)) : null;
  const soft = kind === 'fine' ? 0.12 : 0.06;
  const thr = 1 + soft - p * (1 + soft * 2.2);
  const [er, eg, eb] = edge || [0, 0, 0];
  for (let i = 0; i < f.length; i++) {
    const v = (f[i] - thr) / soft;
    const a = v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
    mi.data[i * 4 + 3] = a * 255; // B apparaît là où le bruit dépasse le seuil (qui descend avec p)
    if (edge) { const band = Math.max(0, 1 - Math.abs(v - 0.5) * 0.9); ei2.data[i * 4] = er; ei2.data[i * 4 + 1] = eg; ei2.data[i * 4 + 2] = eb; ei2.data[i * 4 + 3] = band * 255; }
  }
  m.ctx.putImageData(mi, 0, 0);
  if (edge) e.ctx.putImageData(ei2, 0, 0);
  L(ctx, A, W, H);
  const t = tmp(22, W, H);
  t.ctx.drawImage(B, 0, 0, W, H);
  t.ctx.globalCompositeOperation = 'destination-in';
  t.ctx.imageSmoothingQuality = 'high';
  t.ctx.drawImage(m, 0, 0, W, H);
  ctx.drawImage(t, 0, 0, W, H);
  if (edge) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = `blur(${Math.round(Math.min(W, H) * 0.012)}px)`;
    ctx.drawImage(e, 0, 0, W, H);
    ctx.drawImage(e, 0, 0, W, H);
    ctx.restore();
  }
}

/** Face plane en perspective, dessinée en bandes verticales (ou horizontales). */
function face(ctx, img, W, H, pts, vertical = false, shade = 0) {
  // pts(u) -> { x, s } : position écran et échelle de la bande u ∈ [0, 1]
  const N = 48;
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N;
    const p0 = pts(u0), p1 = pts(u1);
    if (!p0 || !p1) continue;
    const a = p0.x, b = p1.x;
    if (b - a <= 0.2) continue; // face vue de dos
    const s = (p0.s + p1.s) / 2;
    if (!vertical) {
      const h = H * s;
      ctx.drawImage(img, u0 * W, 0, W / N + 0.6, H, a, (H - h) / 2, b - a + 0.6, h);
    } else {
      const w = W * s;
      ctx.drawImage(img, 0, u0 * H, W, H / N + 0.6, (W - w) / 2, a, w, b - a + 0.6);
    }
  }
  if (shade > 0) { ctx.save(); ctx.globalAlpha = shade; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}
/** Cube qui tourne : A part, B arrive. dir = 1 (vers la gauche/le haut) ou -1. */
function cube(ctx, A, B, p, W, H, vertical, dir) {
  const span = vertical ? H : W;
  const h = span / 2, f = span * 1.7, phi = (io(p) * Math.PI) / 2 * dir;
  const proj = (x, z) => {
    const xr = x * Math.cos(phi) + z * Math.sin(phi);
    const zr = -x * Math.sin(phi) + z * Math.cos(phi);
    const s = f / (f + zr + h);
    return { x: span / 2 + xr * s, s };
  };
  // face A : x ∈ [−h, h], z = −h ; face B : collée au bord (à droite si dir = 1)
  const fa = (u) => proj(-h + u * span, -h);
  const fb = dir > 0 ? (u) => proj(h, -h + u * span) : (u) => proj(-h, h - u * span);
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  // la face la plus proche est dessinée en dernier
  const drawA = () => { face(ctx, A, W, H, fa, vertical); };
  const drawB = () => { face(ctx, B, W, H, fb, vertical); };
  if (p < 0.5) { drawB(); drawA(); } else { drawA(); drawB(); }
  // ombrage léger de la face qui s'éloigne
  ctx.restore();
}
/** Panneau qui pivote autour d'un bord (porte, page). */
function hinge(ctx, img, W, H, angle, hingeX, side, uFrom, uTo) {
  // side = -1 : la charnière est à gauche du panneau ; 1 : à droite
  const f = W * 1.7;
  const pts = (u) => {
    const uu = uFrom + (uTo - uFrom) * u;
    const dx = (uu * W - hingeX);
    const xr = dx * Math.cos(angle), zr = Math.abs(dx) * Math.abs(Math.sin(angle)); // le panneau s'éloigne toujours
    const s = f / (f + zr);
    return { x: W / 2 + (hingeX - W / 2 + xr) * s, s };
  };
  const N = 40;
  for (let i = 0; i < N; i++) {
    const p0 = pts(i / N), p1 = pts((i + 1) / N);
    const a = Math.min(p0.x, p1.x), b = Math.max(p0.x, p1.x);
    if (b - a <= 0.2) continue;
    const u0 = uFrom + (uTo - uFrom) * (i / N), u1 = uFrom + (uTo - uFrom) * ((i + 1) / N);
    const s = (p0.s + p1.s) / 2, h = H * s;
    ctx.drawImage(img, Math.min(u0, u1) * W, 0, Math.abs(u1 - u0) * W + 0.6, H, a, (H - h) / 2, b - a + 0.6, h);
  }
  const shade = Math.min(0.55, Math.abs(Math.sin(angle)) * 0.6);
  return shade;
}

function shapePath(kind, cx, cy, r) {
  return (c) => {
    if (kind === 'circle') { c.arc(cx, cy, r, 0, Math.PI * 2); return; }
    if (kind === 'diamond') { c.moveTo(cx, cy - r); c.lineTo(cx + r, cy); c.lineTo(cx, cy + r); c.lineTo(cx - r, cy); c.closePath(); return; }
    if (kind === 'square') { c.rect(cx - r, cy - r, r * 2, r * 2); return; }
    if (kind === 'star') {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.closePath(); return;
    }
    if (kind === 'heart') {
      const s = r / 16;
      for (let i = 0; i <= 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        const x = 16 * Math.pow(Math.sin(t), 3), y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        i ? c.lineTo(cx + x * s, cy + y * s) : c.moveTo(cx + x * s, cy + y * s);
      }
      c.closePath();
    }
  };
}
const iris = (kind, grow = 1.25) => (ctx, A, B, p, W, H) => {
  L(ctx, A, W, H);
  const r = Math.hypot(W, H) * 0.5 * grow * io(p);
  if (r > 0.5) clipped(ctx, shapePath(kind, W / 2, H / 2, r), () => L(ctx, B, W, H));
};
const push = (dx, dy) => (ctx, A, B, p, W, H) => {
  const e = io(p);
  L(ctx, A, W, H, { x: -dx * e * W, y: -dy * e * H });
  L(ctx, B, W, H, { x: dx * (1 - e) * W, y: dy * (1 - e) * H });
};
const cover = (dx, dy, ease = eo) => (ctx, A, B, p, W, H) => {
  const e = ease(p);
  L(ctx, A, W, H, { f: `brightness(${1 - 0.35 * io(p)})` });
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = Math.min(W, H) * 0.05;
  L(ctx, B, W, H, { x: dx * (1 - e) * W, y: dy * (1 - e) * H });
  ctx.restore();
};
const whip = (dx, dy) => (ctx, A, B, p, W, H) => {
  const e = expoIO(p);
  const blur = Math.pow(Math.sin(Math.PI * p), 1.5) * 0.5;
  motion(ctx, A, W, H, -dx * e * W, -dy * e * H, dx * blur * W, dy * blur * H, 1, 18);
  motion(ctx, B, W, H, dx * (1 - e) * W, dy * (1 - e) * H, dx * blur * W, dy * blur * H, 1, 18);
};

// ---------- les transitions ----------
const B_ = 'Basique', M = 'Mouvement', Z = 'Zoom et rotation', F = 'Formes', D = '3D', LU = 'Lumière', FX = 'Effets';

import {designCuts} from './motionCuts.js'
export const TRANS = {
  none: { name: 'Aucune', cat: B_, render: (ctx, A, B, p, W, H) => L(ctx, p < 1 ? A : B, W, H) },

  ...designCuts,
  // --- basique ---
  fade: { name: 'Fondu', cat: B_, dur: 0.5, render: (ctx, A, B, p, W, H) => { L(ctx, A, W, H); L(ctx, B, W, H, { a: io(p) }); } },
  black: { name: 'Fondu au noir', cat: B_, dur: 0.8, render: (ctx, A, B, p, W, H) => {
    if (p < 0.5) L(ctx, A, W, H); else L(ctx, B, W, H);
    ctx.save(); ctx.globalAlpha = 1 - Math.abs(p * 2 - 1); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore();
  } },
  white: { name: 'Flash blanc', cat: B_, dur: 0.6, render: (ctx, A, B, p, W, H) => {
    if (p < 0.5) L(ctx, A, W, H); else L(ctx, B, W, H);
    ctx.save(); ctx.globalAlpha = Math.pow(1 - Math.abs(p * 2 - 1), 1.5); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore();
  } },
  blur: { name: 'Flou', cat: B_, dur: 0.6, render: (ctx, A, B, p, W, H) => {
    const k = Math.min(W, H) * 0.06;
    L(ctx, A, W, H, { f: `blur(${(seg(p, 0, 0.6) * k).toFixed(1)}px)` });
    L(ctx, B, W, H, { a: io(seg(p, 0.3, 0.8)), f: `blur(${((1 - seg(p, 0.4, 1)) * k).toFixed(1)}px)` });
  } },
  dissolve: { name: 'Dissolution', cat: B_, dur: 0.7, render: (ctx, A, B, p, W, H) => organic(ctx, A, B, io(p), W, H, null, 'fine') },
  luma: { name: 'Éblouissement', cat: B_, dur: 0.6, render: (ctx, A, B, p, W, H) => {
    const g = Math.sin(Math.PI * p);
    L(ctx, A, W, H, { f: `brightness(${1 + g * 2.2}) saturate(${1 - g * 0.6})` });
    L(ctx, B, W, H, { a: io(seg(p, 0.35, 0.65)), f: `brightness(${1 + g * 2.2}) saturate(${1 - g * 0.6})` });
  } },
  desat: { name: 'Fondu N&B', cat: B_, dur: 0.8, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H, { f: `grayscale(${seg(p, 0, 0.5)})` });
    L(ctx, B, W, H, { a: io(seg(p, 0.3, 0.7)), f: `grayscale(${1 - seg(p, 0.5, 1)})` });
  } },

  // --- mouvement ---
  slideLeft: { name: 'Pousser ←', cat: M, dur: 0.5, render: push(1, 0) },
  slideRight: { name: 'Pousser →', cat: M, dur: 0.5, render: push(-1, 0) },
  slideUp: { name: 'Pousser ↑', cat: M, dur: 0.5, render: push(0, 1) },
  slideDown: { name: 'Pousser ↓', cat: M, dur: 0.5, render: push(0, -1) },
  coverLeft: { name: 'Recouvrir ←', cat: M, dur: 0.5, render: cover(1, 0) },
  coverUp: { name: 'Recouvrir ↑', cat: M, dur: 0.5, render: cover(0, 1) },
  reveal: { name: 'Dévoiler', cat: M, dur: 0.5, render: (ctx, A, B, p, W, H) => {
    L(ctx, B, W, H, { f: `brightness(${0.65 + 0.35 * io(p)})` });
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = Math.min(W, H) * 0.05;
    L(ctx, A, W, H, { x: -io(p) * W }); ctx.restore();
  } },
  whipLeft: { name: 'Filé rapide ←', cat: M, dur: 0.35, render: whip(1, 0) },
  whipUp: { name: 'Filé rapide ↑', cat: M, dur: 0.35, render: whip(0, 1) },
  bounce: { name: 'Rebond', cat: M, dur: 0.6, render: cover(1, 0, back) },
  split: { name: 'Séparation', cat: M, dur: 0.6, render: (ctx, A, B, p, W, H) => {
    const e = io(p);
    L(ctx, B, W, H, { s: 1.15 - 0.15 * e });
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = H * 0.04;
    clipped(ctx, (c) => c.rect(0, -e * H / 2, W, H / 2), () => L(ctx, A, W, H, { y: -e * H / 2 }));
    clipped(ctx, (c) => c.rect(0, H / 2 + e * H / 2, W, H / 2), () => L(ctx, A, W, H, { y: e * H / 2 }));
    ctx.restore();
  } },
  stretch: { name: 'Étirement', cat: M, dur: 0.5, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H, { sx: 1 + ei(seg(p, 0, 0.5)) * 2.5, a: 1 - seg(p, 0.35, 0.55) });
    L(ctx, B, W, H, { sx: 1 + (1 - eo(seg(p, 0.45, 1))) * 2.5, a: seg(p, 0.45, 0.65) });
  } },

  // --- zoom et rotation ---
  zoom: { name: 'Zoom avant', cat: Z, dur: 0.5, render: (ctx, A, B, p, W, H) => {
    L(ctx, B, W, H, { s: 0.7 + 0.3 * eo(p), a: io(seg(p, 0.2, 0.8)) });
    L(ctx, A, W, H, { s: 1 + ei(p) * 2.5, a: 1 - io(seg(p, 0.2, 0.8)) });
  } },
  zoomOut: { name: 'Zoom arrière', cat: Z, dur: 0.5, render: (ctx, A, B, p, W, H) => {
    L(ctx, B, W, H, { s: 1.6 - 0.6 * eo(p) });
    L(ctx, A, W, H, { s: 1 - 0.85 * io(p), a: 1 - seg(p, 0.6, 1) });
  } },
  zoomBlur: { name: 'Zoom flou', cat: Z, dur: 0.5, render: (ctx, A, B, p, W, H) => {
    const g = Math.sin(Math.PI * p), img = p < 0.5 ? A : B, base = p < 0.5 ? 1 + ei(p * 2) * 0.4 : 1 + (1 - eo((p - 0.5) * 2)) * 0.4;
    for (let i = 0; i < 8; i++) L(ctx, img, W, H, { s: base * (1 + g * 0.35 * (i / 7)), a: i ? 0.22 : 1 });
    ctx.save(); ctx.globalAlpha = g * 0.25; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore();
  } },
  spin: { name: 'Tourbillon', cat: Z, dur: 0.7, render: (ctx, A, B, p, W, H) => {
    const e = io(p);
    L(ctx, A, W, H, { r: e * Math.PI, s: 1 - Math.sin(Math.PI * e) * 0.55, a: 1 - seg(p, 0.42, 0.58) });
    L(ctx, B, W, H, { r: (e - 1) * Math.PI, s: 1 - Math.sin(Math.PI * e) * 0.55, a: seg(p, 0.42, 0.58) });
  } },
  spinBlur: { name: 'Rotation floue', cat: Z, dur: 0.5, render: (ctx, A, B, p, W, H) => {
    const g = Math.sin(Math.PI * p), img = p < 0.5 ? A : B, rot = p < 0.5 ? ei(p * 2) * 0.6 : -(1 - eo((p - 0.5) * 2)) * 0.6;
    for (let i = 0; i < 9; i++) L(ctx, img, W, H, { r: rot + g * 0.25 * (i / 8 - 0.5), s: 1 + g * 0.4, a: i === 4 ? 1 : 0.2 });
  } },
  punch: { name: 'Coup de poing', cat: Z, dur: 0.5, render: (ctx, A, B, p, W, H) => {
    if (p < 0.5) L(ctx, A, W, H, { s: 1 + ei(p * 2) * 0.35 });
    else {
      const q = (p - 0.5) * 2, sh = (1 - q) * Math.min(W, H) * 0.03;
      L(ctx, B, W, H, { s: 1.25 - 0.25 * eo(q), x: Math.sin(q * 60) * sh, y: Math.cos(q * 47) * sh });
    }
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - Math.abs(p - 0.5) * 6); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore();
  } },
  rotate90: { name: 'Quart de tour', cat: Z, dur: 0.6, render: (ctx, A, B, p, W, H) => {
    const e = io(p);
    L(ctx, A, W, H, { r: -e * Math.PI / 2, cx: 0, cy: H, s: 1, a: 1 });
    L(ctx, B, W, H, { r: (1 - e) * Math.PI / 2, cx: 0, cy: H });
  } },

  // --- formes ---
  wipe: { name: 'Rideau', cat: F, dur: 0.5, render: (ctx, A, B, p, W, H) => { L(ctx, A, W, H); clipped(ctx, (c) => c.rect(0, 0, W * io(p), H), () => L(ctx, B, W, H)); } },
  wipeSoft: { name: 'Rideau doux', cat: F, dur: 0.7, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H);
    const t = tmp(23, W, H), x = (io(p) * 1.4 - 0.2) * W, fe = W * 0.2;
    t.ctx.drawImage(B, 0, 0, W, H);
    const g = t.ctx.createLinearGradient(x - fe, 0, x + fe, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    t.ctx.globalCompositeOperation = 'destination-in'; t.ctx.fillStyle = g; t.ctx.fillRect(0, 0, W, H);
    ctx.drawImage(t, 0, 0, W, H);
  } },
  wipeDiag: { name: 'Diagonale', cat: F, dur: 0.6, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H);
    const d = (W + H) * io(p);
    clipped(ctx, (c) => { c.moveTo(0, 0); c.lineTo(d, 0); c.lineTo(0, d); c.closePath(); }, () => L(ctx, B, W, H));
  } },
  circle: { name: 'Cercle', cat: F, dur: 0.6, render: iris('circle') },
  diamond: { name: 'Losange', cat: F, dur: 0.6, render: iris('diamond', 1.55) },
  heart: { name: 'Cœur', cat: F, dur: 0.8, render: iris('heart', 1.7) },
  star: { name: 'Étoile', cat: F, dur: 0.8, render: iris('star', 2.4) },
  irisClose: { name: 'Iris cinéma', cat: F, dur: 1, render: (ctx, A, B, p, W, H) => {
    const R = Math.hypot(W, H) / 2, img = p < 0.5 ? A : B, r = p < 0.5 ? R * (1 - io(p * 2)) : R * io((p - 0.5) * 2);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (r > 0.5) clipped(ctx, shapePath('circle', W / 2, H / 2, r), () => L(ctx, img, W, H));
  } },
  clock: { name: 'Horloge', cat: F, dur: 0.8, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H);
    const a = io(p) * Math.PI * 2, R = Math.hypot(W, H);
    clipped(ctx, (c) => { c.moveTo(W / 2, H / 2); c.arc(W / 2, H / 2, R, -Math.PI / 2, -Math.PI / 2 + a); c.closePath(); }, () => L(ctx, B, W, H));
  } },
  blinds: { name: 'Stores', cat: F, dur: 0.7, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H);
    const n = 10, bh = H / n;
    clipped(ctx, (c) => { for (let i = 0; i < n; i++) { const q = io(seg(p, i * 0.04, 0.6 + i * 0.04)); c.rect(0, i * bh, W, bh * q + 0.5); } }, () => L(ctx, B, W, H));
  } },
  checker: { name: 'Damier', cat: F, dur: 0.8, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H);
    const cols = 8, rows = Math.max(2, Math.round(cols * H / W)), cw = W / cols, ch = H / rows;
    clipped(ctx, (c) => {
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const q = eo(seg(p, ((i + j) / (cols + rows)) * 0.6, ((i + j) / (cols + rows)) * 0.6 + 0.4));
        if (q > 0) c.rect(i * cw + cw * (1 - q) / 2, j * ch + ch * (1 - q) / 2, cw * q + 0.5, ch * q + 0.5);
      }
    }, () => L(ctx, B, W, H));
  } },
  barn: { name: 'Portes coulissantes', cat: F, dur: 0.6, render: (ctx, A, B, p, W, H) => {
    const e = io(p);
    L(ctx, B, W, H);
    clipped(ctx, (c) => c.rect(-e * W / 2, 0, W / 2, H), () => L(ctx, A, W, H, { x: -e * W / 2 }));
    clipped(ctx, (c) => c.rect(W / 2 + e * W / 2, 0, W / 2, H), () => L(ctx, A, W, H, { x: e * W / 2 }));
  } },
  stripes: { name: 'Rayures', cat: F, dur: 0.7, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H);
    const n = 8, D = W + H, bw = D / n;
    clipped(ctx, (c) => {
      for (let i = 0; i < n; i++) {
        const q = io(seg(p, (i % 2) * 0.15, 0.85 + (i % 2) * 0.15)), x0 = i * bw;
        const w = bw * q;
        c.moveTo(x0, 0); c.lineTo(x0 + w, 0); c.lineTo(x0 + w - H, H); c.lineTo(x0 - H, H); c.closePath();
      }
    }, () => L(ctx, B, W, H));
  } },

  // --- 3D ---
  cube: { name: 'Cube ←', cat: D, dur: 0.8, render: (ctx, A, B, p, W, H) => cube(ctx, A, B, p, W, H, false, 1) },
  cubeRight: { name: 'Cube →', cat: D, dur: 0.8, render: (ctx, A, B, p, W, H) => cube(ctx, A, B, p, W, H, false, -1) },
  cubeUp: { name: 'Cube ↑', cat: D, dur: 0.8, render: (ctx, A, B, p, W, H) => cube(ctx, A, B, p, W, H, true, 1) },
  flip: { name: 'Carte retournée', cat: D, dur: 0.8, render: (ctx, A, B, p, W, H) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const e = io(p), ang = e * Math.PI, f = W * 1.6;
    const img = ang < Math.PI / 2 ? A : B, a = ang < Math.PI / 2 ? ang : ang - Math.PI;
    face(ctx, img, W, H, (u) => { const x = (u - 0.5) * W, xr = x * Math.cos(a), zr = x * Math.sin(a), s = f / (f + zr); return { x: W / 2 + xr * s, s }; });
  } },
  doors: { name: 'Portes battantes', cat: D, dur: 0.9, render: (ctx, A, B, p, W, H) => {
    L(ctx, B, W, H, { s: 1.12 - 0.12 * eo(p) });
    const ang = io(p) * Math.PI * 0.5;
    if (ang < Math.PI / 2 - 0.02) {
      hinge(ctx, A, W, H, ang, 0, -1, 0, 0.5);
      hinge(ctx, A, W, H, ang, W, 1, 1, 0.5);
    }
  } },
  page: { name: 'Page tournée', cat: D, dur: 0.9, render: (ctx, A, B, p, W, H) => {
    L(ctx, B, W, H, { f: `brightness(${0.55 + 0.45 * io(p)})` });
    const ang = io(p) * Math.PI * 0.5;
    if (ang < Math.PI / 2 - 0.02) {
      // ombre de la page sur le plan B
      const edge = W * Math.cos(ang) * 0.85;
      const g = ctx.createLinearGradient(edge, 0, edge + W * 0.25, 0);
      g.addColorStop(0, `rgba(0,0,0,${0.5 * Math.sin(ang * 2)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(edge, 0, W * 0.25, H);
      hinge(ctx, A, W, H, ang, 0, -1, 0, 1);
      ctx.save(); ctx.globalAlpha = Math.sin(ang) * 0.35; ctx.globalCompositeOperation = 'source-atop'; ctx.restore();
    }
  } },
  swing: { name: 'Balancier 3D', cat: D, dur: 0.8, render: (ctx, A, B, p, W, H) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const e = io(p);
    // A pivote sur son bord gauche et s'éloigne, B arrive en pivotant sur son bord droit
    if (e < 0.98) hinge(ctx, A, W, H, e * Math.PI * 0.5, 0, -1, 0, 1);
    if (e > 0.02) hinge(ctx, B, W, H, (1 - e) * Math.PI * 0.5, W, 1, 1, 0);
  } },

  // --- lumière ---
  leak: { name: 'Fuite de lumière', cat: LU, dur: 0.9, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H); L(ctx, B, W, H, { a: io(seg(p, 0.35, 0.65)) });
    const g = Math.sin(Math.PI * p);
    const grd = ctx.createRadialGradient(W * (0.2 + p * 0.6), H * 0.3, 0, W * (0.2 + p * 0.6), H * 0.3, Math.max(W, H) * 0.9);
    grd.addColorStop(0, `rgba(255,190,90,${g})`); grd.addColorStop(0.4, `rgba(255,90,60,${g * 0.6})`); grd.addColorStop(1, 'rgba(255,60,120,0)');
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H); ctx.restore();
  } },
  burn: { name: 'Brûlure de film', cat: LU, dur: 1, render: (ctx, A, B, p, W, H) => {
    organic(ctx, A, B, p, W, H, [255, 140, 30]);
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.sin(Math.PI * p) * 0.35; ctx.fillStyle = '#ff9a3c'; ctx.fillRect(0, 0, W, H); ctx.restore();
  } },
  flare: { name: 'Reflet', cat: LU, dur: 0.7, render: (ctx, A, B, p, W, H) => {
    L(ctx, A, W, H); L(ctx, B, W, H, { a: io(seg(p, 0.4, 0.6)) });
    const x = -W * 0.3 + p * W * 1.6, g = Math.sin(Math.PI * p);
    const grd = ctx.createLinearGradient(x - W * 0.25, 0, x + W * 0.25, H * 0.4);
    grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.5, `rgba(255,255,255,${0.9 * g})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H); ctx.restore();
  } },
  bloom: { name: 'Halo', cat: LU, dur: 0.7, render: (ctx, A, B, p, W, H) => {
    const g = Math.sin(Math.PI * p), img = p < 0.5 ? A : B;
    L(ctx, A, W, H, { a: 1 - io(seg(p, 0.35, 0.65)) }); L(ctx, B, W, H, { a: io(seg(p, 0.35, 0.65)) });
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = g;
    ctx.filter = `blur(${Math.round(Math.min(W, H) * 0.05)}px) brightness(1.6)`;
    ctx.drawImage(img, 0, 0, W, H); ctx.restore();
  } },

  // --- effets ---
  glitch: { name: 'Glitch', cat: FX, dur: 0.6, render: (ctx, A, B, p, W, H, t = 0) => {
    const img = p < 0.5 ? A : B, g = Math.sin(Math.PI * p), tick = Math.round((p + t) * 1e6);
    rgbSplit(ctx, img, W, H, g * W * 0.025);
    const n = 9;
    for (let i = 0; i < n; i++) {
      if (hash(tick * 13 + i) > 0.55 * g + 0.2) continue;
      const y = hash(tick * 7 + i * 3) * H, h = H * (0.02 + hash(i + tick) * 0.08), dx = (hash(tick + i * 5) - 0.5) * W * 0.2 * g;
      ctx.drawImage(hash(i * tick) > 0.5 ? A : B, 0, y, W, h, dx, y, W, h);
    }
  } },
  pixelate: { name: 'Pixels', cat: FX, dur: 0.6, render: (ctx, A, B, p, W, H) => {
    const g = Math.sin(Math.PI * p), img = p < 0.5 ? A : B, k = Math.max(1, Math.round(1 + g * Math.min(W, H) / 14));
    const w = Math.max(1, Math.round(W / k)), h = Math.max(1, Math.round(H / k));
    const t = tmp(24, w, h);
    t.ctx.drawImage(img, 0, 0, w, h);
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(t, 0, 0, w, h, 0, 0, W, H); ctx.restore();
  } },
  ripple: { name: 'Ondulation', cat: FX, dur: 0.8, render: (ctx, A, B, p, W, H) => {
    const g = Math.sin(Math.PI * p), n = 72, bh = H / n;
    L(ctx, p < 0.5 ? A : B, W, H, { s: 1.12 });
    const draw = (img, a) => {
      ctx.save(); ctx.globalAlpha = a;
      for (let i = 0; i < n; i++) { const dx = Math.sin(i * 0.35 + p * 14) * W * 0.04 * g; ctx.drawImage(img, 0, i * bh, W, bh + 1, dx, i * bh, W, bh + 1); }
      ctx.restore();
    };
    draw(A, 1); draw(B, io(seg(p, 0.3, 0.7)));
  } },
  prism: { name: 'Prisme', cat: FX, dur: 0.6, render: (ctx, A, B, p, W, H) => {
    const g = Math.sin(Math.PI * p);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(1 + g * 0.15, 1 + g * 0.15); ctx.translate(-W / 2, -H / 2);
    rgbSplit(ctx, A, W, H, g * W * 0.05, 1 - io(seg(p, 0.3, 0.7)));
    rgbSplit(ctx, B, W, H, -g * W * 0.05, io(seg(p, 0.3, 0.7)));
    ctx.restore();
  } },
  shake: { name: 'Impact', cat: FX, dur: 0.5, render: (ctx, A, B, p, W, H) => {
    const q = seg(p, 0.15, 1), sh = (1 - eo(q)) * Math.min(W, H) * 0.05;
    if (p < 0.15) L(ctx, A, W, H); else L(ctx, B, W, H, { x: Math.sin(q * 70) * sh, y: Math.cos(q * 53) * sh, s: 1 + (1 - eo(q)) * 0.12, r: Math.sin(q * 40) * 0.02 * (1 - q) });
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - Math.abs(p - 0.15) * 8); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore();
  } },
  ink: { name: 'Encre', cat: FX, dur: 1, render: (ctx, A, B, p, W, H) => organic(ctx, A, B, p, W, H) },
  mosaic: { name: 'Tuiles', cat: FX, dur: 0.9, render: (ctx, A, B, p, W, H) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const cols = 6, rows = Math.max(2, Math.round(cols * H / W)), cw = W / cols, ch = H / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const d = hash(i * 17 + j * 3) * 0.45, q = io(seg(p, d, d + 0.55));
      const sx = Math.abs(Math.cos(q * Math.PI)), img = q < 0.5 ? A : B;
      const w = cw * sx;
      ctx.drawImage(img, i * cw, j * ch, cw, ch, i * cw + (cw - w) / 2, j * ch, w, ch);
    }
  } },
  tv: { name: 'Neige TV', cat: FX, dur: 0.6, render: (ctx, A, B, p, W, H, t = 0) => {
    if (p < 0.5) L(ctx, A, W, H); else L(ctx, B, W, H);
    const g = Math.max(0, 1 - Math.abs(p - 0.5) * 3);
    if (g <= 0) return;
    const nw = 160, nh = Math.round(160 * H / W), n = tmp(25, nw, nh), id = n.ctx.createImageData(nw, nh), seed = Math.round((p + t) * 1e6);
    for (let i = 0; i < id.data.length; i += 4) { const v = hash(i * 0.13 + seed * 7.1) * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    n.ctx.putImageData(id, 0, 0);
    ctx.save(); ctx.globalAlpha = g; ctx.imageSmoothingEnabled = false; ctx.drawImage(n, 0, 0, W, H); ctx.restore();
  } },
  smoke: { name: 'Fumée', cat: FX, dur: 1, render: (ctx, A, B, p, W, H) => {
    organic(ctx, A, B, p, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.sin(Math.PI * p) * 0.5;
    ctx.filter = `blur(${Math.round(Math.min(W, H) * 0.04)}px)`; ctx.fillStyle = '#cfd3dc';
    const { f, NW, NH } = noiseField(); const m = tmp(26, NW, NH), id = m.ctx.createImageData(NW, NH), thr = 1.06 - p * 1.13;
    for (let i = 0; i < f.length; i++) { const band = Math.max(0, 1 - Math.abs((f[i] - thr) / 0.1)); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 230; id.data[i * 4 + 3] = band * 255; }
    m.ctx.putImageData(id, 0, 0); ctx.drawImage(m, 0, 0, W, H); ctx.restore();
  } },
};

/** Liste { id: nom } pour l'interface. */
export const TRANSITIONS = Object.fromEntries(Object.entries(TRANS).map(([k, v]) => [k, v.name]));
export const TRANS_CATS = [...new Set(Object.values(TRANS).map((v) => v.cat))];
/** Les anciennes transitions (blur, wipe, circle…) gardent leur nom : rien à migrer. */
export const renderTransition = (type, ctx, A, B, p, W, H, t) => (TRANS[type] || TRANS.fade).render(ctx, A, B, clamp(p), W, H, t);
