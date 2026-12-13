// Petits aperçus animés du panneau Réglages : animations, transitions, masques, animations de texte, modèles.
import { animShape, animFx, maskPath } from './effects.js';
import { renderTransition } from './transitions.js';
import { drawText, DEFAULT_STYLE, TEMPLATES } from './text.js';
import { state, onChange } from './state.js';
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
  ctx.scale(f.scale ?? 1, f.scale ?? 1);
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
  withFx(ctx, f, w, h, () => clipCard(ctx, w * 0.22, h * 0.22, w * 0.56, h * 0.56));
};

/** Aperçu d'un effet en continu. */
export function loopPreview(ctx, type, t, w, h) {
  clear(ctx, w, h);
  const fake = { start: 0, in: 0, out: 3, speed: 1, animLoop: { type, speed: 1.2 } };
  const f = type === 'none' ? {} : animFx(fake, t == null ? 0.9 : (t % 3));
  withFx(ctx, f, w, h, () => clipCard(ctx, w * 0.22, h * 0.22, w * 0.56, h * 0.56));
}

// images A et B des aperçus de transition (mises en cache par taille)
const frames = new Map();
function abFrames(w, h) {
  const key = `${w}x${h}`;
  if (frames.has(key)) return frames.get(key);
  const mk = (draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return c; };
  const A = mk((g) => {
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#4f5bd5'); grd.addColorStop(1, '#8a3ab9');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(w * 0.28, h * 0.32, h * 0.11, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.4, h * 0.55); g.lineTo(w * 0.7, h * 0.8); g.lineTo(w, h * 0.5); g.lineTo(w, h); g.fill();
    g.fillStyle = '#fff'; g.font = `800 ${h * 0.4}px Onest`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('A', w * 0.62, h * 0.45);
  });
  const B = mk((g) => {
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#ffd54a'); grd.addColorStop(1, '#ff8a3d');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(36,29,5,.25)'; g.fillRect(0, h * 0.7, w, h * 0.3);
    g.fillStyle = '#241d05'; g.font = `800 ${h * 0.4}px Onest`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('B', w * 0.5, h * 0.45);
  });
  frames.set(key, { A, B });
  return { A, B };
}

/** Aperçu d'une transition : image fixe au milieu, animation en boucle au survol. */
export function transPreview(ctx, type, t, w, h) {
  const { A, B } = abFrames(w, h);
  ctx.save();
  ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);
  let p;
  if (t == null) p = type === 'none' ? 0 : TRANS_STILL[type] ?? 0.5;
  else { const c = t % 2.4; p = c < 0.4 ? 0 : c > 1.9 ? 1 : (c - 0.4) / 1.5; }
  renderTransition(type, ctx, A, B, p, w, h, t || 0);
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

/** Lance une animation sur un canvas tant qu'il est survolé. */
export function hoverAnimate(cv, draw) {
  const ctx = cv.getContext('2d');
  draw(ctx, null);
  let raf = 0;
  const start = () => {
    const t0 = performance.now();
    const loop = () => { draw(ctx, (performance.now() - t0) / 1000); raf = requestAnimationFrame(loop); };
    cancelAnimationFrame(raf);
    loop();
  };
  const stop = () => { cancelAnimationFrame(raf); draw(ctx, null); };
  const host = cv.closest('button') || cv;
  // souris seulement : au doigt, « survoler » = toucher, et l'animation tournait en boucle sur la vignette touchée
  host.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') start(); });
  host.addEventListener('pointerleave', stop);
  host.addEventListener('focus', () => { if (host.matches(':focus-visible')) start(); }); // clavier
  host.addEventListener('blur', stop);
}

// ---------- aperçus qui tournent tout seuls (galerie des transitions) ----------
// Chaque vignette visible à l'écran joue son animation en boucle, sans survol : on voit l'effet avant de choisir.
// Une seule boucle pour toutes les vignettes, ~30 images/s ; les vignettes hors écran ne sont pas dessinées.
const autoSet = new Set();
let autoIO = null, autoRaf = 0, autoLast = 0;
const autoT0 = performance.now();
export function clearAutoPreviews() {
  autoIO?.disconnect();
  for (const { cv } of autoSet) {
    delete cv._auto;
    if (isIOS) cv.width = cv.height = 0;
  }
  autoSet.clear();
  cancelAnimationFrame(autoRaf);
  autoRaf = 0;
}
onChange(what => {
  if (isIOS && what === 'transport' && !state.playing && autoSet.size && !autoRaf)
    autoRaf = requestAnimationFrame(autoLoop);
});
function autoLoop(now) {
  autoRaf = 0;
  if (isIOS && state.playing) return;
  let any = false;
  for (const it of autoSet) {
    if (!it.cv.isConnected) { autoSet.delete(it); autoIO?.unobserve(it.cv); continue; }
    if (it.visible) any = true;
  }
  if (!any) return;
  // Donner la priorité au rendu du montage pendant l'écoute d'un raccord.
  if (now - autoLast >= (state.playing ? 83 : 32)) {
    autoLast = now;
    const t = (now - autoT0) / 1000;
    for (const it of autoSet) if (it.visible) it.draw(it.ctx, t);
  }
  autoRaf = requestAnimationFrame(autoLoop);
}
export function autoAnimate(cv, draw) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(cv.getContext('2d'), null); return; }
  const ctx = isIOS ? null : cv.getContext('2d');
  // Sur iPhone, ne pas calculer toute la galerie au moment de lancer le raccord.
  if (!isIOS) draw(ctx, null);
  if (!autoIO) {
    autoIO = new IntersectionObserver((entries) => {
      for (const en of entries) {
        const it = en.target._auto;
        if (!it) continue;
        it.visible = en.isIntersecting;
        if (it.visible) it.ctx ??= it.cv.getContext('2d');
        if (isIOS ? it.visible && !it.painted : !it.visible) {
          it.draw(it.ctx, null);
          it.painted = true;
        }
      }
      if (!autoRaf) autoRaf = requestAnimationFrame(autoLoop);
    });
  }
  const it = { cv, ctx, draw, visible: false };
  cv._auto = it;
  autoSet.add(it);
  autoIO.observe(cv);
}
