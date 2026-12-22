import {drawDemo} from './demoArt.js';
import {autoPreview} from './galleryLoop.js';
// Petits aperçus animés du panneau Réglages : animations, transitions, masques, animations de texte, modèles.
import { animShape, animFx, maskPath } from './effects.js';
import { renderTransition } from './transitions.js';
import { drawText, DEFAULT_STYLE, TEMPLATES } from './text.js';
import { isIOS } from './native.js';

const BG = '#1c1b23';

/** Petite vignette « clip » : dégradé violet-rose avec une forme claire. */
function clipCard(ctx, x, y, w, h, label = '') {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#8a95ff');
  g.addColorStop(1, '#ff7ab6');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.18) : ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.beginPath();
  ctx.arc(x + w * 0.35, y + h * 0.38, Math.min(w, h) * 0.12, 0, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(23,22,29,.35)';
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x + w * 0.45, y + h * 0.55); ctx.lineTo(x + w * 0.7, y + h * 0.75); ctx.lineTo(x + w, y + h * 0.5); ctx.lineTo(x + w, y + h);
  ctx.closePath(); ctx.fill();
  if (label) {
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${Math.round(h * 0.42)}px Onest, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2);
  }
}

/** Applique un effet { alpha, dx, dy, scale, rot, blur } autour du centre de la vignette. */
function withFx(ctx, f, w, h, draw) {
  ctx.save();
  ctx.globalAlpha *= Math.max(0, Math.min(1, f.alpha ?? 1));
  ctx.translate(w / 2 + (f.dx || 0) * w, h / 2 + (f.dy || 0) * h);
  ctx.rotate(((f.rot || 0) * Math.PI) / 180);
  ctx.scale((f.scale ?? 1) * (f.sx ?? 1), (f.scale ?? 1) * (f.sy ?? 1));
  ctx.translate(-w / 2, -h / 2);
  if (f.blur) ctx.filter = `blur(${((f.blur * Math.min(w, h)) / 500).toFixed(1)}px)`;
  draw();
  ctx.restore();
}

const clear = (ctx, w, h) => { ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h); };
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Aperçu d'une animation d'entrée (`in`) ou de sortie (`out`). `t` = null : image fixe. */
export const animPreview = (kind) => (ctx, type, t, w, h) => {
  clear(ctx, w, h);
  let q = 1;
  if (type !== 'none') {
    if (t == null) q = 0.55;
    else {
      const p = (t % 1.8) / 1.8;
      q = kind === 'in' ? clamp01(p / 0.55) : clamp01(1 - (p - 0.3) / 0.55);
    }
  }
  const f = type === 'none' ? {} : animShape(type, q);
  withFx(ctx, f, w, h, () => ctx.drawImage(abFrames(w,h).A,0,0,w,h));
};

/** Aperçu d'un effet en continu. */
export function loopPreview(ctx, type, t, w, h) {
  clear(ctx, w, h);
  const fake = { start: 0, in: 0, out: 3, speed: 1, animLoop: { type, speed: 1.2 } };
  const f = type === 'none' ? {} : animFx(fake, t == null ? 0.9 : (t % 3));
  withFx(ctx, f, w, h, () => ctx.drawImage(abFrames(w,h).A,0,0,w,h));
}

// images A et B des aperçus de transition (mises en cache par taille)
const frames = new Map();
function abFrames(w, h) {
  const key = `${w}x${h}`;
  if (frames.has(key)) return frames.get(key);
  const mk = (draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return c; };
  const A = mk(g=>drawDemo(g,w,h));
  const B = mk(g=>drawDemo(g,w,h,true));
  frames.set(key, { A, B });
  return { A, B };
}

function drawTransition(cv,t) {
  const { width: w, height: h } = cv;
  const type = cv.closest('[data-tr]').dataset.tr;
  const ctx = cv.getContext('2d');
  const { A, B } = abFrames(w, h);
  ctx.save();
  ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);
  const p = type === 'none' ? 0 : t==null ? TRANS_STILL[type] ?? 0.5 : clamp01((t%1.85-.32)/1.15);
  renderTransition(type, ctx, A, B, p, w, h, 0);
  ctx.restore();
}
// image fixe la plus parlante pour certaines transitions
const TRANS_STILL = { black: 0.32, white: 0.4, punch: 0.62, shake: 0.3, irisClose: 0.3, tv: 0.45, whipLeft: 0.4, whipUp: 0.4 };

/** Aperçu d'un masque. */
export function maskPreview(ctx, type, t, w, h) {
  clear(ctx, w, h);
  ctx.save();
  if (type !== 'none') { maskPath(ctx, type, w * 0.14, h * 0.14, w * 0.72, h * 0.72); ctx.clip(); }
  clipCard(ctx, w * 0.14, h * 0.14, w * 0.72, h * 0.72);
  ctx.restore();
}

/** Aperçu d'une animation de texte. */
export const textAnimPreview = (base) => (ctx, type, t, w, h) => {
  clear(ctx, w, h);
  const st = { ...DEFAULT_STYLE, ...base, textAnim: type, size: 120, strokeW: 0, shadow: false, bg: false, deco: 'none', sub: null, mode: 'phrase' };
  const c = { text: 'Texte', style: st, words: null, in: 0, out: 4, x: 0, y: 0, scale: 2.6, opacity: 1, speed: 1 };
  drawText(ctx, c, t == null ? (type === 'none' ? 2 : 0.42) : t % 2.6, w, h);
};

// modèles de texte : rendus une fois, puis réutilisés (images)
const tplCache = new Map();
export function templateThumb(name, w = 168, h = 94) {
  const key = `${name}|${document.fonts?.status}`;
  if (tplCache.has(key)) return tplCache.get(key);
  const tpl = TEMPLATES.find((t) => t.name === name);
  if (!tpl) return '';
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const grd = g.createLinearGradient(0, 0, w, h);
  grd.addColorStop(0, '#34334a'); grd.addColorStop(1, '#1d1c25');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  const st = { ...DEFAULT_STYLE, ...tpl.style };
  const c = { text: tpl.text, style: JSON.parse(JSON.stringify(st)), words: null, in: 0, out: 4, x: 0, y: 0, scale: 1, opacity: 1, speed: 1 };
  const probe = document.createElement('canvas').getContext('2d');
  probe.canvas.width = w; probe.canvas.height = h;
  const box = drawText(probe, { ...c }, 2.5, w, h);
  if (box) c.scale = Math.min(3, (w * 0.82) / box.w, (h * 0.72) / box.h);
  drawText(g, c, 2.5, w, h);
  const url = cv.toDataURL('image/png');
  tplCache.set(key, url);
  return url;
}

export function animateTile(cv, draw) {
  const ctx = cv.getContext('2d');
  autoPreview(cv,t=>draw(ctx,t));
}

export function showTransitions(body) {
  body.querySelectorAll('[data-tr] canvas').forEach(cv=>autoPreview(cv,t=>drawTransition(cv,t)));
}

export function clearTransitions(body) {
  if (isIOS) body.querySelectorAll('[data-tr] canvas').forEach(cv => { cv.width = cv.height = 0; });
}
