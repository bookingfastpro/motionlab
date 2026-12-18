// Rendu Canvas 2D d'un design (aperçu, vignettes et export PNG / JPG / PDF). Web et Windows.
import { shapePath, maskPath, tracePath, isLine } from './shapes.js';
import { lookOf, cssFilter, postProcess, needsPixels } from '../effects.js';
import { fontSpec } from '../fontLibrary.js';
import { qrMatrix } from './qr.js';
import { ART } from './art.js';

// Ce qui dépend de la plateforme : surfaces temporaires, mesure du texte et filtres des photos.
// Le web utilise le Canvas 2D du navigateur ; l'iPhone fournit l'équivalent Skia avec setPlatform().
const webCanvas = (w, h) => {
  const c = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
};
let measureCtx = null;
const platform = {
  makeCanvas: webCanvas,
  measure: () => (measureCtx ??= webCanvas(8, 8).getContext('2d')),
  filterImage: null, // défini plus bas (filtres CSS + traitement au pixel du navigateur)
};
/** Remplace les fonctions propres à la plateforme (iPhone : Skia). */
export function setPlatform(p) { Object.assign(platform, p); }
const makeCanvas = (w, h) => platform.makeCanvas(w, h);
const measurer = () => platform.measure();

// ---------- polices ----------
export const fontOf = (l, px = l.size) => fontSpec(l.font || 'Montserrat', { weight: l.weight ?? 400, italic: l.italic }, Math.max(1, Math.round(px)));
/** Charge les polices utilisées par le design avant de dessiner ou de mesurer. */
export async function ensureFonts(d) {
  if (!globalThis.document?.fonts) return;
  const specs = new Set();
  const walk = (list) => list.forEach((l) => { if (l.type === 'text') specs.add(fontOf(l, 40)); if (l.type === 'group') walk(l.children); });
  d.pages.forEach((p) => walk(p.layers));
  specs.add(fontOf({ font: 'Montserrat', weight: 800 }, 40)); // badges et étiquettes des illustrations
  await Promise.allSettled([...specs].map((s) => document.fonts.load(s)));
}

// ---------- texte ----------
const upperOf = (l, s) => (l.upper ? s.toLocaleUpperCase('fr') : s);
/** Découpe le texte en lignes qui tiennent dans la largeur du calque (retours à la ligne gardés). */
export function layoutText(l, ctx = measurer()) {
  ctx.font = fontOf(l);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${(l.letter || 0) * l.size / 100}px`;
  const max = Math.max(l.size, l.w - (l.highlight ? l.size * 0.5 : 0) - (l.box ? (l.box.pad ?? 0.45) * l.size * 2 : 0));
  const lines = [];
  const paras = upperOf(l, String(l.text ?? '')).split('\n');
  paras.forEach((para, pi) => {
    const bullet = l.list === 'bullet' ? '•  ' : l.list === 'number' ? `${pi + 1}.  ` : '';
    const words = para.split(/(\s+)/);
    let line = bullet;
    for (const w of words) {
      const next = line + w;
      if (line.trim() && ctx.measureText(next).width > max && w.trim()) { lines.push(line.trimEnd()); line = (bullet ? '    ' : '') + w.trimStart(); }
      else line = next;
    }
    lines.push(line);
  });
  return lines;
}
/** Hauteur nécessaire au texte (calques en taille automatique). */
export function textHeight(l) {
  const n = layoutText(l).length;
  return Math.ceil(n * l.size * (l.lineHeight || 1.2) + (l.highlight ? l.size * 0.3 : 0) + (l.box ? (l.box.pad ?? 0.45) * l.size * 1.3 : 0) + (l.effect ? (l.effect.depth ?? 8) * l.size / 100 : 0));
}

function fillStyleOf(ctx, src, w, h) {
  if (src?.stops?.length >= 2) {
    const a = ((src.angle ?? 90) - 90) * Math.PI / 180;
    const r = Math.abs(w * Math.cos(a)) / 2 + Math.abs(h * Math.sin(a)) / 2;
    const cx = w / 2, cy = h / 2;
    const g = ctx.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    src.stops.forEach((s) => g.addColorStop(Math.max(0, Math.min(1, s.at)), s.color));
    return g;
  }
  return src || '#000000';
}
function setShadow(ctx, sh, k = 1) {
  if (!sh) return;
  ctx.shadowColor = sh.color || 'rgba(0,0,0,.45)';
  ctx.shadowBlur = (sh.blur ?? 12) * k;
  ctx.shadowOffsetX = (sh.x ?? 0) * k;
  ctx.shadowOffsetY = (sh.y ?? 6) * k;
}
const noShadow = (ctx) => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; };

function drawText(ctx, l) {
  const lines = layoutText(l, ctx);
  const lh = l.size * (l.lineHeight || 1.2);
  ctx.font = fontOf(l);
  ctx.textBaseline = 'middle';
  const total = lines.length * lh;
  const top = (l.h - total) / 2;
  const xOf = (width) => (l.align === 'left' ? 0 : l.align === 'right' ? l.w - width : (l.w - width) / 2);
  if (l.curve) return drawCurved(ctx, l, lines.join(' '));
  const fill = fillStyleOf(ctx, l.gradient || l.color, l.w, l.h);
  if (l.skew) {
    // texte penché (dynamique, sportif) : inclinaison autour du centre du calque
    ctx.translate(l.w / 2, l.h / 2);
    ctx.transform(1, 0, -Math.tan(l.skew * Math.PI / 180), 1, 0, 0);
    ctx.translate(-l.w / 2, -l.h / 2);
  }
  if (l.box?.full) {
    // papier qui remplit tout le calque (note autocollante) : l'ombre du calque va au papier, pas au texte
    ctx.beginPath();
    ctx.roundRect?.(0, 0, l.w, l.h, (l.box.radius ?? 0.2) * l.size);
    ctx.fillStyle = fillStyleOf(ctx, l.box.color || '#ffe37a', l.w, l.h);
    ctx.fill();
    noShadow(ctx);
  } else if (l.box) {
    // encadré derrière tout le bloc de texte (étiquette, badge, bouton)
    const widest = Math.max(...lines.map((t) => ctx.measureText(t).width));
    const pad = (l.box.pad ?? 0.45) * l.size, x = xOf(widest) - pad, y = top - pad * 0.6;
    ctx.save();
    noShadow(ctx);
    ctx.beginPath();
    ctx.roundRect?.(x, y, widest + pad * 2, total + pad * 1.2, (l.box.radius ?? 0.2) * l.size);
    if (l.box.color) { ctx.fillStyle = fillStyleOf(ctx, l.box.color, l.w, l.h); ctx.fill(); }
    if (l.box.stroke) { ctx.lineWidth = Math.max(1, l.size * 0.05); ctx.strokeStyle = l.box.stroke; ctx.stroke(); }
    ctx.restore();
  }
  lines.forEach((line, i) => {
    const width = ctx.measureText(line).width;
    const x = xOf(width), y = top + lh * (i + 0.5);
    if (l.highlight) {
      ctx.save();
      noShadow(ctx);
      ctx.fillStyle = l.highlight.color || '#ffd54a';
      const padX = l.size * 0.25, padY = (lh - l.size) / 2 + l.size * 0.08;
      const r = l.highlight.round ? l.size * 0.3 : l.size * 0.06;
      ctx.beginPath();
      ctx.roundRect?.(x - padX, y - l.size / 2 - padY, width + padX * 2, l.size + padY * 2, r);
      ctx.fill();
      ctx.restore();
    }
    if (l.effect) drawEffect(ctx, l, line, x, y);
    if (l.stroke?.width) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineWidth = l.stroke.width * l.size / 50;
      ctx.strokeStyle = l.stroke.color || '#000000';
      ctx.strokeText(line, x, y);
      ctx.restore();
      if (l.stroke.hollow) return;
    }
    ctx.fillStyle = fill;
    ctx.fillText(line, x, y);
    if (l.underline || l.strike) {
      ctx.save();
      noShadow(ctx);
      ctx.fillStyle = fill;
      const t = Math.max(1, l.size / 16);
      if (l.underline) ctx.fillRect(x, y + l.size * 0.42, width, t);
      if (l.strike) ctx.fillRect(x, y, width, t);
      ctx.restore();
    }
  });
}
/**
 * Effets de texte modernes, dessinés sous le texte : extrusion 3D, ombre longue, écho, glitch,
 * décalé (contour ou aplat), double contour. `depth` en centièmes de la taille du texte.
 */
export const TEXT_EFFECTS = {
  extrude: 'Relief 3D', long: 'Ombre longue', echo: 'Écho', glitch: 'Glitch', splice: 'Décalé', offset: 'Ombre pleine', double: 'Double contour',
};
function drawEffect(ctx, l, line, x, y) {
  const e = l.effect, s = l.size, c = e.color || '#000000', d = (e.depth ?? 8) * s / 100;
  ctx.save();
  noShadow(ctx);
  ctx.lineJoin = 'round';
  if (e.type === 'extrude') {
    ctx.fillStyle = c;
    for (let i = Math.ceil(d); i > 0; i--) ctx.fillText(line, x + i * 0.6, y + i);
  } else if (e.type === 'long') {
    const n = Math.ceil(d * 2.5);
    for (let i = n; i > 0; i--) { ctx.globalAlpha = 0.35 * (1 - i / (n + 1)); ctx.fillStyle = c; ctx.fillText(line, x + i, y + i); }
  } else if (e.type === 'echo') {
    ctx.strokeStyle = c;
    ctx.lineWidth = Math.max(1, s * 0.025);
    for (let i = 3; i > 0; i--) { ctx.globalAlpha = 0.25 + 0.2 * (3 - i); ctx.strokeText(line, x, y + i * d); }
  } else if (e.type === 'glitch') {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = e.color || '#00e5ff'; ctx.fillText(line, x - d * 0.5, y);
    ctx.fillStyle = e.color2 || '#ff2bd6'; ctx.fillText(line, x + d * 0.5, y + d * 0.15);
  } else if (e.type === 'splice') {
    ctx.strokeStyle = c;
    ctx.lineWidth = Math.max(1, s * 0.035);
    ctx.strokeText(line, x + d, y + d);
  } else if (e.type === 'offset') {
    ctx.fillStyle = c;
    ctx.fillText(line, x + d, y + d);
  } else if (e.type === 'double') {
    ctx.strokeStyle = e.color2 || '#ffffff';
    ctx.lineWidth = s * 0.16; ctx.strokeText(line, x, y);
    ctx.strokeStyle = c;
    ctx.lineWidth = s * 0.08; ctx.strokeText(line, x, y);
  }
  ctx.restore();
}
/** Texte en arc : courbure de −100 (creux) à 100 (bombé). */
function drawCurved(ctx, l, text) {
  const total = ctx.measureText(text).width;
  const k = l.curve / 100;
  const angle = Math.max(0.2, Math.abs(k) * Math.PI * 1.6);
  const r = total / angle;
  const cx = l.w / 2, cy = k > 0 ? l.h / 2 + r : l.h / 2 - r;
  ctx.fillStyle = fillStyleOf(ctx, l.gradient || l.color, l.w, l.h);
  ctx.textAlign = 'center';
  let a = -angle / 2;
  for (const ch of text) {
    const w = ctx.measureText(ch).width;
    const mid = a + w / r / 2;
    ctx.save();
    if (k > 0) { ctx.translate(cx + Math.sin(mid) * r, cy - Math.cos(mid) * r); ctx.rotate(mid); }
    else { ctx.translate(cx + Math.sin(mid) * r, cy + Math.cos(mid) * r); ctx.rotate(-mid); }
    if (l.stroke?.width) { ctx.lineWidth = l.stroke.width * l.size / 50; ctx.strokeStyle = l.stroke.color; ctx.strokeText(ch, 0, 0); }
    if (!l.stroke?.hollow) ctx.fillText(ch, 0, 0);
    ctx.restore();
    a += w / r;
  }
  ctx.textAlign = 'left';
}

// ---------- formes et dessin ----------
function drawShape(ctx, l) {
  const cmds = shapePath(l.shape, l.w, l.h, l.radius);
  ctx.beginPath();
  tracePath(ctx, cmds);
  if (!isLine(l.shape) && (l.fill || l.gradient)) {
    ctx.fillStyle = fillStyleOf(ctx, l.gradient || l.fill, l.w, l.h);
    ctx.fill();
    noShadow(ctx);
  }
  if (l.stroke && l.strokeWidth > 0) {
    ctx.lineWidth = l.strokeWidth;
    ctx.strokeStyle = l.stroke;
    ctx.lineCap = isLine(l.shape) ? 'round' : 'butt';
    ctx.lineJoin = 'round';
    const w = l.strokeWidth;
    ctx.setLineDash(l.dash === 'dash' ? [w * 3, w * 2] : l.dash === 'dot' ? [0.1, w * 2] : []);
    if (l.dash === 'dot') ctx.lineCap = 'round';
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
function drawStroke(ctx, l) {
  const pts = l.points.map(([x, y]) => [x * l.w, y * l.h]);
  if (!pts.length) return;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = l.color;
  ctx.lineWidth = l.width;
  if (l.pen === 'marker') { ctx.globalAlpha *= 0.4; ctx.lineCap = 'square'; }
  if (l.pen === 'neon') { ctx.shadowColor = l.color; ctx.shadowBlur = l.width * 2; }
  ctx.beginPath();
  ctx.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  if (pts.length > 1) ctx.lineTo(...pts.at(-1)); else ctx.lineTo(pts[0][0] + 0.1, pts[0][1]);
  ctx.stroke();
}
function drawQR(ctx, l) {
  const m = qrMatrix(l.value || ' ');
  if (!m) return;
  const n = m.length + 8; // marge de 4 modules
  const s = Math.min(l.w, l.h) / n;
  ctx.fillStyle = l.bg || '#ffffff';
  ctx.fillRect(0, 0, l.w, l.h);
  ctx.fillStyle = l.color || '#000000';
  const ox = (l.w - s * n) / 2 + 4 * s, oy = (l.h - s * n) / 2 + 4 * s;
  m.forEach((row, y) => row.forEach((on, x) => { if (on) ctx.fillRect(ox + x * s, oy + y * s, s + 0.5, s + 0.5); }));
}

// ---------- photos ----------
const pseudoClip = (l) => ({ filter: l.filter, color: l.adjust, lut: l.lut });
const looksCache = new WeakMap(); // image -> { key, canvas } : photo filtrée en cache
function filteredSource(img, l, quality, need) {
  if (platform.filterImage) return platform.filterImage(img, l, quality, need);
  const c = pseudoClip(l);
  const max = quality === 'export' ? 4096 : 1400;
  const k = Math.min(1, max / Math.max(img.width, img.height));
  // flou relatif à l'image traitée : même rendu quelle que soit la définition (et identique sur iPhone)
  const css = cssFilter(lookOf(c), 0, Math.min(img.width, img.height) * k);
  const px = needsPixels(c);
  if (css === 'none' && !px) return img;
  const key = JSON.stringify([l.filter, l.adjust, l.lut, k]);
  const hit = looksCache.get(img);
  if (hit?.key === key) return hit.canvas;
  const out = makeCanvas(img.width * k, img.height * k);
  const g = out.getContext('2d', { willReadFrequently: px });
  g.filter = css;
  g.drawImage(img, 0, 0, out.width, out.height);
  g.filter = 'none';
  if (px) postProcess(g, out.width, out.height, c);
  looksCache.set(img, { key, canvas: out });
  return out;
}
function drawImageLayer(ctx, l, images, opts) {
  const img = l.media ? images.get(l.media) : null;
  const clip = maskPath(l.mask, l.w, l.h, l.radius);
  if (clip) { ctx.beginPath(); tracePath(ctx, clip); }
  if (!img) {
    // cadre vide : emplacement où déposer une photo
    if (opts.placeholders === false) return;
    ctx.save();
    if (!clip) { ctx.beginPath(); ctx.rect(0, 0, l.w, l.h); }
    ctx.fillStyle = '#d9d7e4';
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = '#a6a3b8';
    ctx.lineWidth = Math.max(2, l.w / 120);
    const s = Math.min(l.w, l.h) * 0.18;
    ctx.strokeRect(l.w / 2 - s, l.h / 2 - s * 0.7, s * 2, s * 1.4);
    ctx.beginPath(); ctx.arc(l.w / 2 - s * 0.4, l.h / 2 - s * 0.2, s * 0.18, 0, 7); ctx.stroke();
    ctx.restore();
    return;
  }
  const cr = l.crop || { x: 0, y: 0, w: 1, h: 1 };
  // définition utile de la photo à l'écran (px), pour ne pas traiter plus de pixels que ceux affichés
  const need = opts.pixelScale ? Math.max(l.w / cr.w, l.h / cr.h) * opts.pixelScale : 0;
  const src = filteredSource(img, l, opts.quality, need);
  const kx = src.width / img.width, ky = src.height / img.height;
  ctx.save();
  if (clip) {
    // ombre portée sur la silhouette du masque
    if (l.shadow) { ctx.save(); setShadow(ctx, l.shadow); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore(); }
    ctx.clip();
  } else if (l.shadow) setShadow(ctx, l.shadow);
  if (l.flipX || l.flipY) { ctx.translate(l.flipX ? l.w : 0, l.flipY ? l.h : 0); ctx.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1); }
  const sx = cr.x * img.width * kx, sy = cr.y * img.height * ky, sw = cr.w * img.width * kx, sh = cr.h * img.height * ky;
  if (l.fade) {
    // fondu progressif (dégradé d'opacité) : on passe par un calque temporaire
    const tmp = makeCanvas(l.w, l.h), g = tmp.getContext('2d');
    g.drawImage(src, sx, sy, sw, sh, 0, 0, l.w, l.h);
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = fillStyleOf(g, { angle: l.fade.angle ?? 180, stops: [{ at: 0, color: 'rgba(0,0,0,1)' }, { at: Math.min(0.95, l.fade.from ?? 0.5), color: 'rgba(0,0,0,1)' }, { at: 1, color: 'rgba(0,0,0,0)' }] }, l.w, l.h);
    g.fillRect(0, 0, l.w, l.h);
    ctx.drawImage(tmp, 0, 0);
  } else ctx.drawImage(src, sx, sy, sw, sh, 0, 0, l.w, l.h);
  ctx.restore();
  if (l.stroke?.width) {
    ctx.save();
    noShadow(ctx);
    ctx.beginPath();
    tracePath(ctx, clip || shapePath('rect', l.w, l.h));
    ctx.lineWidth = l.stroke.width;
    ctx.strokeStyle = l.stroke.color || '#ffffff';
    ctx.stroke();
    ctx.restore();
  }
}

// ---------- calques ----------
const BLENDS = new Set(['multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'soft-light', 'hard-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity']);
export function drawLayer(ctx, l, images, opts = {}) {
  if (l.hidden || opts.exclude?.has(l.id)) return;
  ctx.save();
  ctx.translate(l.x + l.w / 2, l.y + l.h / 2);
  if (l.rot) ctx.rotate(l.rot * Math.PI / 180);
  ctx.translate(-l.w / 2, -l.h / 2);
  ctx.globalAlpha *= l.opacity ?? 1;
  if (BLENDS.has(l.blend)) ctx.globalCompositeOperation = l.blend;
  if (l.warp && l.type === 'image') { drawWarped(ctx, l, images, opts); ctx.restore(); return; }
  if (l.type !== 'image') setShadow(ctx, l.shadow);
  if (l.type === 'text') drawText(ctx, l);
  else if (l.type === 'shape') drawShape(ctx, l);
  else if (l.type === 'image') drawImageLayer(ctx, l, images, opts);
  else if (l.type === 'draw') drawStroke(ctx, l);
  else if (l.type === 'qr') drawQR(ctx, l);
  else if (l.type === 'art') ART[l.art]?.draw(ctx, l.w, l.h, l.colors || ART[l.art].colors, l.part);
  else if (l.type === 'group') {
    noShadow(ctx);
    ctx.scale(l.w / (l.ow || l.w), l.h / (l.oh || l.h));
    for (const c of l.children) drawLayer(ctx, c, images, opts);
  }
  ctx.restore();
}
/** Photo déformée (perspective libre) : quatre coins déplacés, rendu par triangles. */
function drawWarped(ctx, l, images, opts) {
  const flat = makeCanvas(l.w, l.h);
  drawImageLayer(flat.getContext('2d'), { ...l, warp: null }, images, opts);
  const [tl, tr, br, bl] = l.warp; // coins en fraction de la boîte
  const N = 12;
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const at = (u, v) => { const p = lerp(lerp(tl, tr, u), lerp(bl, br, u), v); return [p[0] * l.w, p[1] * l.h]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const u0 = i / N, u1 = (i + 1) / N, v0 = j / N, v1 = (j + 1) / N;
    const s = [[u0 * l.w, v0 * l.h], [u1 * l.w, v0 * l.h], [u1 * l.w, v1 * l.h], [u0 * l.w, v1 * l.h]];
    const d = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
    triangle(ctx, flat, s[0], s[1], s[2], d[0], d[1], d[2]);
    triangle(ctx, flat, s[0], s[2], s[3], d[0], d[2], d[3]);
  }
}
function triangle(ctx, img, s0, s1, s2, d0, d1, d2) {
  ctx.save();
  // léger agrandissement du triangle pour masquer les jointures
  const cx = (d0[0] + d1[0] + d2[0]) / 3, cy = (d0[1] + d1[1] + d2[1]) / 3;
  const grow = (p) => [p[0] + Math.sign(p[0] - cx) * 0.6, p[1] + Math.sign(p[1] - cy) * 0.6];
  ctx.beginPath(); ctx.moveTo(...grow(d0)); ctx.lineTo(...grow(d1)); ctx.lineTo(...grow(d2)); ctx.closePath(); ctx.clip();
  const den = s0[0] * (s2[1] - s1[1]) - s1[0] * s2[1] + s2[0] * s1[1] + (s1[0] - s2[0]) * s0[1];
  if (!den) { ctx.restore(); return; }
  const a = -(s0[1] * (d2[0] - d1[0]) - s1[1] * d2[0] + s2[1] * d1[0] + (s1[1] - s2[1]) * d0[0]) / den;
  const b = (s1[1] * d2[1] + s0[1] * (d1[1] - d2[1]) - s2[1] * d1[1] + (s2[1] - s1[1]) * d0[1]) / den;
  const c = (s0[0] * (d2[0] - d1[0]) - s1[0] * d2[0] + s2[0] * d1[0] + (s1[0] - s2[0]) * d0[0]) / den;
  const dd = -(s1[0] * d2[1] + s0[0] * (d1[1] - d2[1]) - s2[0] * d1[1] + (s2[0] - s1[0]) * d0[1]) / den;
  const e = (s0[0] * (s2[1] * d1[0] - s1[1] * d2[0]) + s0[1] * (s1[0] * d2[0] - s2[0] * d1[0]) + (s2[0] * s1[1] - s1[0] * s2[1]) * d0[0]) / den;
  const f = (s0[0] * (s2[1] * d1[1] - s1[1] * d2[1]) + s0[1] * (s1[0] * d2[1] - s2[0] * d1[1]) + (s2[0] * s1[1] - s1[0] * s2[1]) * d0[1]) / den;
  ctx.transform(a, b, c, dd, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

// ---------- page ----------
export function drawBackground(ctx, d, page, images, opts = {}) {
  const bg = page.bg || { type: 'color', color: '#ffffff' };
  if (opts.transparent && bg.type === 'color' && bg.transparent) return;
  if (bg.type === 'gradient') ctx.fillStyle = fillStyleOf(ctx, bg, d.w, d.h);
  else ctx.fillStyle = bg.color || '#ffffff';
  ctx.fillRect(0, 0, d.w, d.h);
  if (bg.type === 'image' && images.get(bg.media)) {
    const img = images.get(bg.media);
    const k = Math.max(d.w / img.width, d.h / img.height);
    const w = img.width * k, h = img.height * k;
    ctx.save();
    if (bg.blur) ctx.filter = `blur(${(bg.blur * Math.min(d.w, d.h) / 1000).toFixed(1)}px)`;
    ctx.drawImage(img, (d.w - w) / 2, (d.h - h) / 2, w, h);
    ctx.restore();
    if (bg.dim) { ctx.fillStyle = `rgba(0,0,0,${bg.dim / 100})`; ctx.fillRect(0, 0, d.w, d.h); }
  }
  if (bg.pattern) drawPattern(ctx, d, bg.pattern, bg.patternColor || 'rgba(0,0,0,.12)');
}
function drawPattern(ctx, d, kind, color) {
  const s = Math.min(d.w, d.h) / 18;
  ctx.save();
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = s / 8;
  for (let y = 0; y < d.h + s; y += s) for (let x = 0; x < d.w + s; x += s) {
    if (kind === 'dots') { ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s / 9, 0, 7); ctx.fill(); }
    else if (kind === 'grid') ctx.strokeRect(x, y, s, s);
    else if (kind === 'stripes') { ctx.beginPath(); ctx.moveTo(x, y + s); ctx.lineTo(x + s, y); ctx.stroke(); }
    else if (kind === 'checks' && ((x / s + y / s) | 0) % 2 === 0) ctx.fillRect(x, y, s, s);
  }
  ctx.restore();
}
/** Dessine une page entière (fond + calques) à l'échelle `scale`. */
/** Textes automatiques (numéro de page) : mis à jour avant chaque dessin de la page. */
export function fillDynamic(d, page) {
  const no = String(Math.max(1, d.pages.indexOf(page) + 1));
  const walk = (list) => (Array.isArray(list) ? list : []).forEach((l) => {
    if (l?.type === 'group') walk(l.children);
    else if (l?.dynamic === 'page' && l.text !== no) l.text = no;
  });
  walk(page.layers);
}
export function renderPage(ctx, d, page, images, opts = {}) {
  fillDynamic(d, page);
  const k = opts.scale ?? 1;
  ctx.save();
  ctx.scale(k, k);
  ctx.clearRect(0, 0, d.w, d.h);
  drawBackground(ctx, d, page, images, opts);
  for (const l of page.layers) drawLayer(ctx, l, images, opts);
  ctx.restore();
}

// ---------- images des médias ----------
/** Charge les photos du design (Map id -> image décodée). `urlOf(media)` donne l'adresse du fichier. */
export async function loadImages(d, urlOf, cache = new Map()) {
  await Promise.all(d.media.map(async (m) => {
    if (cache.has(m.id)) return;
    const url = await urlOf(m);
    if (!url) return;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    try { await img.decode(); cache.set(m.id, img); } catch { /* fichier manquant : cadre vide */ }
  }));
  return cache;
}

// ---------- export ----------
export function pageCanvas(d, page, images, { scale = 1, transparent = false, quality = 'export' } = {}) {
  const c = makeCanvas(d.w * scale, d.h * scale);
  renderPage(c.getContext('2d'), d, page, images, { scale, transparent, quality, placeholders: false });
  return c;
}
const toBlob = (c, type, q) => (c.convertToBlob ? c.convertToBlob({ type, quality: q }) : new Promise((r) => c.toBlob(r, type, q)));
export function exportImage(d, page, images, { format = 'png', scale = 1, quality = 0.92, transparent = false } = {}) {
  const c = pageCanvas(d, page, images, { scale, transparent: transparent && format === 'png' });
  return toBlob(c, format === 'jpg' ? 'image/jpeg' : 'image/png', quality);
}
/** PDF : une page par page du design, images JPEG intégrées, à la taille réelle (mm) pour l'impression. */
export async function exportPDF(d, images, { scale = 1, quality = 0.92 } = {}) {
  const ptW = d.unit === 'mm' ? d.w / (d.dpi || 300) * 72 : d.w * 0.75;
  const ptH = d.unit === 'mm' ? d.h / (d.dpi || 300) * 72 : d.h * 0.75;
  const jpegs = [];
  for (const p of d.pages) {
    const blob = await exportImage(d, p, images, { format: 'jpg', scale, quality });
    jpegs.push({ bytes: new Uint8Array(await blob.arrayBuffer()), w: Math.max(1, Math.round(d.w * scale)), h: Math.max(1, Math.round(d.h * scale)) });
  }
  return buildPDF(jpegs, ptW, ptH);
}
export function buildPDF(jpegs, ptW, ptH) {
  return new Blob([buildPDFBytes(jpegs, ptW, ptH)], { type: 'application/pdf' });
}
/** PDF en octets (sans Blob : utilisable sur l'iPhone). jpegs : [{ bytes, w, h }], une page chacun. */
export function buildPDFBytes(jpegs, ptW, ptH) {
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let size = 0;
  const push = (chunk) => { const b = typeof chunk === 'string' ? enc.encode(chunk) : chunk; parts.push(b); size += b.length; };
  const obj = (n, body) => { offsets[n] = size; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const n = jpegs.length;
  const pageIds = jpegs.map((_, i) => 3 + i * 3);
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Count ${n} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`));
  const W = ptW.toFixed(2), H = ptH.toFixed(2);
  jpegs.forEach((j, i) => {
    const p = 3 + i * 3, img = p + 1, content = p + 2;
    obj(p, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im${i} ${img} 0 R >> >> /Contents ${content} 0 R >>`));
    obj(img, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${j.w} /Height ${j.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.bytes.length} >>\nstream\n`);
      push(j.bytes);
      push('\nendstream');
    });
    const draw = `q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`;
    obj(content, () => push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  });
  const xref = size;
  const count = 3 + n * 3;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let i = 1; i < count; i++) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
/** Taille de page PDF en points : mm réels pour l'impression, 0,75 pt par pixel sinon. */
export function pdfPageSize(d) {
  return d.unit === 'mm' ? [d.w / (d.dpi || 300) * 72, d.h / (d.dpi || 300) * 72] : [d.w * 0.75, d.h * 0.75];
}
