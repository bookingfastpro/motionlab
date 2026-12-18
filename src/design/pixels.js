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
 * Équivalent au pixel des filtres CSS utilisés par le rendu web (luminosité, contraste, saturation, sépia, teinte),
 * pour les plateformes sans `ctx.filter` (iPhone). `L` vient de lookOf(). Modifie `d` (RGBA) sur place.
 */
export function cssLike(d, L) {
  const b = Math.max(0, 1 + (L.brightness || 0) / 100), c = Math.max(0, 1 + (L.contrast || 0) / 100);
  const s = Math.max(0, 1 + (L.saturation || 0) / 100), sep = Math.min(1, Math.max(0, (L.sepia || 0) / 100));
  const hue = (L.hue || 0) * 1.8 * Math.PI / 180;
  if (b === 1 && c === 1 && s === 1 && !sep && !hue) return d;
  // matrice de teinte (même formule que hue-rotate en CSS)
  const cos = Math.cos(hue), sin = Math.sin(hue);
  const H = [
    0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928,
    0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.140, 0.072 - cos * 0.072 - sin * 0.283,
    0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072,
  ];
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * b, g = d[i + 1] * b, bl = d[i + 2] * b;
    r = (r - 128) * c + 128; g = (g - 128) * c + 128; bl = (bl - 128) * c + 128;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    r = y + (r - y) * s; g = y + (g - y) * s; bl = y + (bl - y) * s;
    if (sep) {
      const sr = 0.393 * r + 0.769 * g + 0.189 * bl, sg = 0.349 * r + 0.686 * g + 0.168 * bl, sb = 0.272 * r + 0.534 * g + 0.131 * bl;
      r += (sr - r) * sep; g += (sg - g) * sep; bl += (sb - bl) * sep;
    }
    if (hue) {
      const nr = H[0] * r + H[1] * g + H[2] * bl, ng = H[3] * r + H[4] * g + H[5] * bl, nb = H[6] * r + H[7] * g + H[8] * bl;
      r = nr; g = ng; bl = nb;
    }
    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = bl < 0 ? 0 : bl > 255 ? 255 : bl;
  }
  return d;
}

// ---------- réglages photo en une matrice de couleur (rendu natif, sans boucle JavaScript) ----------
// cssLike (luminosité, contraste, saturation, sépia, teinte) puis balance (balance auto, température,
// teinte vert-magenta) et délavé : deux transformations affines, appliquées par Skia en C++.
const mul = (A, B) => { // matrices 3×4 (affines) : A·B
  const R = [];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 4; j++) {
      let v = j === 3 ? A[i * 4 + 3] : 0;
      for (let k = 0; k < 3; k++) v += A[i * 4 + k] * B[k * 4 + j];
      R.push(v);
    }
  }
  return R;
};
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const isId = (M) => M.every((v, i) => Math.abs(v - ID[i]) < 1e-9);
/** Réglages que les matrices reproduisent ; les autres (LUT, netteté, vignette, grain…) restent au pixel. */
export function matrixOnly(L, c = {}) {
  return !(L.lut || L.denoise || L.vignette || L.sharpen || L.clarity || L.grain || L.bloom || L.scanlines || L.rgbShift
    || L.shadowAmt || L.highlightAmt || L.duoAmt || L.leak || L.posterize || c.chroma?.on);
}
/** [cssLike, balance+délavé] en matrices 3×4 (valeurs 0–255), ou null si neutre. */
export function lookMatrices(L) {
  const b = Math.max(0, 1 + (L.brightness || 0) / 100), c = Math.max(0, 1 + (L.contrast || 0) / 100);
  const s = Math.max(0, 1 + (L.saturation || 0) / 100), sep = Math.min(1, Math.max(0, (L.sepia || 0) / 100));
  const hue = (L.hue || 0) * 1.8 * Math.PI / 180;
  let A = [b, 0, 0, 0, 0, b, 0, 0, 0, 0, b, 0];
  A = mul([c, 0, 0, 128 * (1 - c), 0, c, 0, 128 * (1 - c), 0, 0, c, 128 * (1 - c)], A);
  const y = [0.2126, 0.7152, 0.0722];
  A = mul([0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => y[j] * (1 - s) + (i === j ? s : 0)).concat(0)), A);
  if (sep) {
    const S = [[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]];
    A = mul([0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => S[i][j] * sep + (i === j ? 1 - sep : 0)).concat(0)), A);
  }
  if (hue) {
    const cos = Math.cos(hue), sin = Math.sin(hue);
    A = mul([
      0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928, 0,
      0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.140, 0.072 - cos * 0.072 - sin * 0.283, 0,
      0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072, 0,
    ], A);
  }
  const temp = (L.temperature || 0) / 100, tint = (L.tint || 0) / 100, wb = L.wb || [1, 1, 1];
  const gain = [wb[0] * (1 + 0.18 * temp), wb[1] * (1 + 0.03 * temp) * (1 - tint * 0.14), wb[2] * (1 - 0.18 * temp)];
  const fade = (L.fade || 0) / 100, lift = 255 * fade * 0.16, k = 1 - fade * 0.22;
  const B = [gain[0] * k, 0, 0, lift, 0, gain[1] * k, 0, lift, 0, 0, gain[2] * k, lift];
  const out = [A, B].filter((M) => !isId(M));
  return out.length ? [A, B] : null;
}
/** Matrice 3×4 (0–255) → 20 valeurs d'une matrice de couleur Skia (translation en 0–1). */
export const skiaMatrix = (M) => [
  M[0], M[1], M[2], 0, M[3] / 255,
  M[4], M[5], M[6], 0, M[7] / 255,
  M[8], M[9], M[10], 0, M[11] / 255,
  0, 0, 0, 1, 0,
];
