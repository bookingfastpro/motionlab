// Retouches au pixel du mode Image, sur des tableaux RGBA : utilisées par le web (ImageData) et l'iPhone (Skia).

/** Supprime le fond uni relié aux bords (couleur moyenne des 4 coins), bord adouci. tol : 2 à 60. Modifie `px`. */
export function removeColor(px, W, H, tol = 18) {
  const corners = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(([x, y]) => { const i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2]]; });
  const ref = corners.reduce((a, c) => a.map((v, k) => v + c[k] / 4), [0, 0, 0]);
  const t = tol * 2.55 * 1.7;
  // remplissage depuis les bords : seul le fond relié aux bords disparaît (le sujet garde ses zones de même couleur)
  const seen = new Uint8Array(W * H), stack = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    const i = p * 4;
    const d = Math.hypot(px[i] - ref[0], px[i + 1] - ref[1], px[i + 2] - ref[2]);
    if (d > t * 1.4) continue;
    seen[p] = 1;
    px[i + 3] = d < t ? 0 : Math.round(255 * (d - t) / (t * 0.4));
    const x = p % W, y = (p / W) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < W - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - W);
    if (y < H - 1) stack.push(p + W);
  }
  return px;
}

/**
 * Gomme magique : remplit les pixels masqués (mask[i] = 1) à partir de leurs voisins, du plus grossier au plus fin
 * (pyramide d'images), puis lisse par quelques passes de diffusion. Efficace sur les petits objets et les fonds simples.
 */
export function inpaint(rgba, W, H, mask) {
  const levels = [{ px: Float32Array.from(rgba), m: Uint8Array.from(mask), W, H }];
  while (levels.at(-1).W > 8 && levels.at(-1).H > 8) {
    const a = levels.at(-1), w = Math.ceil(a.W / 2), h = Math.ceil(a.H / 2);
    const px = new Float32Array(w * h * 4), m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let n = 0; const s = [0, 0, 0, 0];
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const sx = Math.min(a.W - 1, x * 2 + dx), sy = Math.min(a.H - 1, y * 2 + dy), si = sy * a.W + sx;
        if (a.m[si]) continue;
        for (let c = 0; c < 4; c++) s[c] += a.px[si * 4 + c];
        n++;
      }
      const i = y * w + x;
      if (n) for (let c = 0; c < 4; c++) px[i * 4 + c] = s[c] / n; else m[i] = 1;
    }
    levels.push({ px, m, W: w, H: h });
  }
  // niveau le plus grossier : moyenne des pixels connus pour les trous restants
  const top = levels.at(-1);
  const mean = [0, 0, 0, 0]; let count = 0;
  for (let i = 0; i < top.W * top.H; i++) if (!top.m[i]) { for (let c = 0; c < 4; c++) mean[c] += top.px[i * 4 + c]; count++; }
  for (let i = 0; i < top.W * top.H; i++) if (top.m[i]) for (let c = 0; c < 4; c++) top.px[i * 4 + c] = count ? mean[c] / count : 128;
  for (let L = levels.length - 2; L >= 0; L--) {
    const a = levels[L], up = levels[L + 1];
    for (let y = 0; y < a.H; y++) for (let x = 0; x < a.W; x++) {
      const i = y * a.W + x;
      if (!a.m[i]) continue;
      const ui = Math.min(up.H - 1, y >> 1) * up.W + Math.min(up.W - 1, x >> 1);
      for (let c = 0; c < 4; c++) a.px[i * 4 + c] = up.px[ui * 4 + c];
    }
    for (let it = 0; it < 6; it++) {
      for (let y = 0; y < a.H; y++) for (let x = 0; x < a.W; x++) {
        const i = y * a.W + x;
        if (!a.m[i]) continue;
        for (let c = 0; c < 4; c++) {
          let s = 0, n = 0;
          if (x > 0) { s += a.px[(i - 1) * 4 + c]; n++; }
          if (x < a.W - 1) { s += a.px[(i + 1) * 4 + c]; n++; }
          if (y > 0) { s += a.px[(i - a.W) * 4 + c]; n++; }
          if (y < a.H - 1) { s += a.px[(i + a.W) * 4 + c]; n++; }
          a.px[i * 4 + c] = s / n;
        }
      }
    }
  }
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < out.length; i++) out[i] = levels[0].px[i];
  return out;
}
/** Le pinceau déborde d'un pixel : le remplissage n'aspire pas le contour de l'objet effacé. */
export function growMask(mask, W, H) {
  const grown = new Uint8Array(mask);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (mask[y * W + x]) { grown[y * W + x - 1] = grown[y * W + x + 1] = grown[(y - 1) * W + x] = grown[(y + 1) * W + x] = 1; }
  return grown;
}

/** Coins (fractions de la boîte) à partir des réglages de perspective (−60..60) et d'inclinaison (−40..40). */
export function warpCorners({ h = 0, v = 0, skew = 0 }) {
  const a = Math.abs(h) / 200, b = Math.abs(v) / 200, s = skew / 200;
  const c = [[0, 0], [1, 0], [1, 1], [0, 1]];
  if (h > 0) { c[0][1] += a; c[3][1] -= a; } else if (h < 0) { c[1][1] += a; c[2][1] -= a; }
  if (v > 0) { c[0][0] += b; c[1][0] -= b; } else if (v < 0) { c[3][0] += b; c[2][0] -= b; }
  // inclinaison : le haut glisse d'un côté, le bas de l'autre
  c[0][0] += s; c[1][0] += s; c[2][0] -= s; c[3][0] -= s;
  return c.every(([x, y], i) => x === [0, 1, 1, 0][i] && y === [0, 0, 1, 1][i]) ? null : c;
}

/**
 * Les filtres CSS (luminosité, contraste, saturation, sépia, teinte), une matrice 3×4 (valeurs 0–255) par
 * fonction, dans l'ordre de cssFilter. Mêmes coefficients que le navigateur, qui ramène les couleurs dans
 * 0–255 après chaque fonction : enchaîner ces étapes en limitant à chaque fois donne le même résultat.
 */
export function cssSteps(L) {
  const b = Math.max(0, 1 + (L.brightness || 0) / 100), c = Math.max(0, 1 + (L.contrast || 0) / 100);
  const s = Math.max(0, 1 + (L.saturation || 0) / 100), sep = Math.min(1, Math.max(0, (L.sepia || 0) / 100));
  const hue = (L.hue || 0) * 1.8 * Math.PI / 180;
  const steps = [];
  if (L.brightness && b !== 1) steps.push([b, 0, 0, 0, 0, b, 0, 0, 0, 0, b, 0]);
  if (L.contrast && c !== 1) { const o = 127.5 * (1 - c); steps.push([c, 0, 0, o, 0, c, 0, o, 0, 0, c, o]); }
  if (L.saturation && s !== 1) {
    steps.push([
      0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0,
      0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0,
      0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0,
    ]);
  }
  if (sep) {
    const k = 1 - sep;
    steps.push([
      0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0,
      0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0,
      0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0,
    ]);
  }
  if (hue) {
    const cos = Math.cos(hue), sin = Math.sin(hue);
    steps.push([
      0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928, 0,
      0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.140, 0.072 - cos * 0.072 - sin * 0.283, 0,
      0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072, 0,
    ]);
  }
  return steps;
}
/** Équivalent au pixel des filtres CSS du rendu web, pour les plateformes sans `ctx.filter`. Modifie `d` (RGBA). */
export function cssLike(d, L) {
  const steps = cssSteps(L);
  if (!steps.length) return d;
  const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    for (const M of steps) {
      const nr = cl(M[0] * r + M[1] * g + M[2] * b + M[3]), ng = cl(M[4] * r + M[5] * g + M[6] * b + M[7]);
      b = cl(M[8] * r + M[9] * g + M[10] * b + M[11]); r = nr; g = ng;
    }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  return d;
}

// ---------- réglages photo en une matrice de couleur (rendu natif, sans boucle JavaScript) ----------
// filtres CSS (une étape par fonction) puis balance (balance auto, température, teinte vert-magenta) et délavé :
// transformations affines enchaînées, appliquées par Skia en C++.
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const isId = (M) => M.every((v, i) => Math.abs(v - ID[i]) < 1e-9);
/** Réglages que les matrices reproduisent ; les autres (LUT, netteté, vignette, grain…) restent au pixel. */
export function matrixOnly(L, c = {}) {
  return !(L.lut || L.denoise || L.vignette || L.sharpen || L.clarity || L.grain || L.bloom || L.scanlines || L.rgbShift
    || L.shadowAmt || L.highlightAmt || L.duoAmt || L.leak || L.posterize || c.chroma?.on);
}
/** Étapes des filtres CSS puis balance+délavé, en matrices 3×4 (valeurs 0–255) à enchaîner, ou null si neutre. */
export function lookMatrices(L) {
  const temp = (L.temperature || 0) / 100, tint = (L.tint || 0) / 100, wb = L.wb || [1, 1, 1];
  const gain = [wb[0] * (1 + 0.18 * temp), wb[1] * (1 + 0.03 * temp) * (1 - tint * 0.14), wb[2] * (1 - 0.18 * temp)];
  const fade = (L.fade || 0) / 100, lift = 255 * fade * 0.16, k = 1 - fade * 0.22;
  const B = [gain[0] * k, 0, 0, lift, 0, gain[1] * k, 0, lift, 0, 0, gain[2] * k, lift];
  const out = [...cssSteps(L), B].filter((M) => !isId(M));
  return out.length ? out : null;
}
/** Matrice 3×4 (0–255) → 20 valeurs d'une matrice de couleur Skia (translation en 0–1). */
export const skiaMatrix = (M) => [
  M[0], M[1], M[2], 0, M[3] / 255,
  M[4], M[5], M[6], 0, M[7] / 255,
  M[8], M[9], M[10], 0, M[11] / 255,
  0, 0, 0, 1, 0,
];
