// Contours des formes du mode Image, en commandes de tracé indépendantes de la plateforme :
// ['M',x,y] ['L',x,y] ['C',x1,y1,x2,y2,x,y] ['Z']. Canvas 2D (web) et Skia (iPhone) les rejouent à l'identique.

import { MORE_SHAPES, morePath } from './moreShapes.js';

const K = 0.5522847498; // approximation du cercle par 4 courbes de Bézier

function poly(points) {
  return [['M', ...points[0]], ...points.slice(1).map((p) => ['L', ...p]), ['Z']];
}
function ellipse(x, y, w, h) {
  const rx = w / 2, ry = h / 2, cx = x + rx, cy = y + ry, ox = rx * K, oy = ry * K;
  return [
    ['M', cx, y],
    ['C', cx + ox, y, x + w, cy - oy, x + w, cy],
    ['C', x + w, cy + oy, cx + ox, y + h, cx, y + h],
    ['C', cx - ox, y + h, x, cy + oy, x, cy],
    ['C', x, cy - oy, cx - ox, y, cx, y],
    ['Z'],
  ];
}
/** Rectangle aux coins arrondis ; r en pixels, limité à la moitié du petit côté. */
export function roundRect(x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (!r) return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  const o = r * (1 - K);
  return [
    ['M', x + r, y], ['L', x + w - r, y], ['C', x + w - o, y, x + w, y + o, x + w, y + r],
    ['L', x + w, y + h - r], ['C', x + w, y + h - o, x + w - o, y + h, x + w - r, y + h],
    ['L', x + r, y + h], ['C', x + o, y + h, x, y + h - o, x, y + h - r],
    ['L', x, y + r], ['C', x, y + o, x + o, y, x + r, y], ['Z'],
  ];
}
function regular(w, h, n, start = -Math.PI / 2) {
  return poly(Array.from({ length: n }, (_, i) => {
    const a = start + i * 2 * Math.PI / n;
    return [w / 2 + Math.cos(a) * w / 2, h / 2 + Math.sin(a) * h / 2];
  }));
}
function star(w, h, n, inner) {
  return poly(Array.from({ length: n * 2 }, (_, i) => {
    const a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? inner : 1;
    return [w / 2 + Math.cos(a) * r * w / 2, h / 2 + Math.sin(a) * r * h / 2];
  }));
}

/** Tracé de la forme `shape` dans une boîte w × h (origine en haut à gauche). radius : 0..0.5 du petit côté. */
export function shapePath(shape, w, h, radius = 0) {
  switch (shape) {
    case 'ellipse': return ellipse(0, 0, w, h);
    case 'rounded': return roundRect(0, 0, w, h, Math.min(w, h) * (radius || 0.2));
    case 'triangle': return poly([[w / 2, 0], [w, h], [0, h]]);
    case 'diamond': return poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]);
    case 'pentagon': return regular(w, h, 5);
    case 'hexagon': return regular(w, h, 6, 0);
    case 'star': return star(w, h, 5, 0.45);
    case 'star4': return star(w, h, 4, 0.32);
    case 'burst': return star(w, h, 12, 0.72);
    case 'cross': {
      const a = w / 3, b = h / 3;
      return poly([[a, 0], [2 * a, 0], [2 * a, b], [w, b], [w, 2 * b], [2 * a, 2 * b], [2 * a, h], [a, h], [a, 2 * b], [0, 2 * b], [0, b], [a, b]]);
    }
    case 'arrow': return poly([[0, h * 0.3], [w * 0.6, h * 0.3], [w * 0.6, 0], [w, h / 2], [w * 0.6, h], [w * 0.6, h * 0.7], [0, h * 0.7]]);
    case 'arrowLeft': return poly([[w, h * 0.3], [w * 0.4, h * 0.3], [w * 0.4, 0], [0, h / 2], [w * 0.4, h], [w * 0.4, h * 0.7], [w, h * 0.7]]);
    case 'chevron': return poly([[0, 0], [w * 0.6, 0], [w, h / 2], [w * 0.6, h], [0, h], [w * 0.4, h / 2]]);
    case 'heart': return [
      ['M', w / 2, h * 0.28],
      ['C', w / 2, h * 0.1, w * 0.3, 0, w * 0.18, 0],
      ['C', w * 0.05, 0, 0, h * 0.15, 0, h * 0.3],
      ['C', 0, h * 0.55, w * 0.25, h * 0.75, w / 2, h],
      ['C', w * 0.75, h * 0.75, w, h * 0.55, w, h * 0.3],
      ['C', w, h * 0.15, w * 0.95, 0, w * 0.82, 0],
      ['C', w * 0.7, 0, w / 2, h * 0.1, w / 2, h * 0.28],
      ['Z'],
    ];
    case 'bubble': {
      const body = roundRect(0, 0, w, h * 0.8, Math.min(w, h) * 0.12).slice(0, -1);
      return [...body, ['M', w * 0.2, h * 0.79], ['L', w * 0.18, h], ['L', w * 0.4, h * 0.79], ['Z']];
    }
    case 'cloud': return [
      ['M', w * 0.25, h * 0.85],
      ['C', w * 0.05, h * 0.85, 0, h * 0.6, w * 0.15, h * 0.5],
      ['C', w * 0.1, h * 0.25, w * 0.35, h * 0.15, w * 0.45, h * 0.28],
      ['C', w * 0.55, h * 0.05, w * 0.85, h * 0.1, w * 0.82, h * 0.38],
      ['C', w, h * 0.42, w, h * 0.85, w * 0.78, h * 0.85],
      ['Z'],
    ];
    case 'line': case 'dashed': return [['M', 0, h / 2], ['L', w, h / 2]];
    case 'arrowLine': {
      const head = Math.min(w * 0.25, h * 3);
      return [['M', 0, h / 2], ['L', w - head * 0.6, h / 2], ['M', w - head, h / 2 - head * 0.6], ['L', w, h / 2], ['L', w - head, h / 2 + head * 0.6]];
    }
    default: return morePath(shape, w, h) || (radius ? roundRect(0, 0, w, h, Math.min(w, h) * radius) : poly([[0, 0], [w, 0], [w, h], [0, h]]));
  }
}
/** Formes tracées en trait seulement (pas de remplissage). */
export const isLine = (shape) => shape === 'line' || shape === 'dashed' || shape === 'arrowLine' || !!MORE_SHAPES[shape]?.line;

/** Rejoue un tracé sur un contexte Canvas 2D (ou tout objet qui a les mêmes méthodes). */
export function tracePath(ctx, cmds) {
  for (const c of cmds) {
    if (c[0] === 'M') ctx.moveTo(c[1], c[2]);
    else if (c[0] === 'L') ctx.lineTo(c[1], c[2]);
    else if (c[0] === 'C') ctx.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
    else ctx.closePath();
  }
}
/** Tracé au format SVG (export SVG et vignettes). */
export function svgPath(cmds) {
  const r = (v) => Math.round(v * 100) / 100;
  return cmds.map((c) => c[0] + (c.length > 1 ? c.slice(1).map(r).join(' ') : '')).join(' ');
}
/** Masques disponibles pour les photos et les cadres. */
export const MASKS = { none: 'Aucun', rounded: 'Arrondi', ellipse: 'Cercle', heart: 'Cœur', star: 'Étoile', hexagon: 'Hexagone', diamond: 'Losange', triangle: 'Triangle', blob: 'Galet',
  ...Object.fromEntries(Object.entries(MORE_SHAPES).filter(([, s]) => s.mask).map(([id, s]) => [id, s.name])), cloud: 'Nuage', bubble: 'Bulle', burst: 'Éclat' };
/** Proportions naturelles d'un cadre photo (largeur / hauteur). */
export const maskRatio = (mask) => MORE_SHAPES[mask]?.ratio || 1;
/** Vignette SVG d'une forme ou d'un trait, dans un carré de `size`. */
export function shapeThumb(shape, size, color) {
  const s = MORE_SHAPES[shape], line = isLine(shape), old = line && !s;
  let w = size, h = old ? size * 0.25 : size;
  if (s) { const r = line ? (s.w ? s.w / (s.h * s.w) : 1 / Math.max(s.h, 0.16)) : s.ratio; if (r > 1) h = w / r; else w = h * r; }
  const pad = line ? 2 : 0, path = svgPath(shapePath(shape, w - pad * 2, h - pad * 2, 0.2));
  const dash = shape === 'dashed' ? ' stroke-dasharray="6 4"' : s?.dash ? ' stroke-dasharray="0.1 6"' : '';
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><g transform="translate(${(size - w) / 2 + pad} ${(size - h) / 2 + pad})"><path d="${path}" ${line ? `fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"${dash}` : `fill="${color}"`}/></g></svg>`;
}
export function maskPath(mask, w, h, radius = 0) {
  if (mask === 'blob') return [
    ['M', w * 0.5, 0],
    ['C', w * 0.85, 0, w, h * 0.25, w, h * 0.5],
    ['C', w, h * 0.8, w * 0.75, h, w * 0.45, h],
    ['C', w * 0.15, h, 0, h * 0.75, 0, h * 0.45],
    ['C', 0, h * 0.15, w * 0.2, 0, w * 0.5, 0],
    ['Z'],
  ];
  if (!mask || mask === 'none') return radius ? roundRect(0, 0, w, h, Math.min(w, h) * radius) : null;
  return shapePath(mask, w, h, radius);
}
