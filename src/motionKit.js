// Seconde collection « motion design » : titres cinétiques, bandeaux, réseaux, données, repères, formes, relief,
// commerce, rétro, interfaces et événements. Même contrat que motionArt.js : 1,48 s d'entrée puis image parfaitement
// stable (l'iPhone ne prépare que ces images-là), repère centré, couleurs A / B / fond / encre toujours visibles.
import { pencil, re, ci, pg, st, sm, scallop, heartD, tone, mix, alpha, inkOn, rng } from './design/artKit.js';
import { THREE_D } from './design/art3d.js';

const TAU = Math.PI * 2, clamp = (x) => Math.min(1, Math.max(0, x));
const items = [];
let cat = '', group = -1, rank = 0;
const family = (name) => { cat = name; group++; rank = 0; };
/** colors : 'accent seconde fond encre' ; size : boîte de dessin, centrée sur 0. */
function add(key, name, text, detail, font, colors, draw, { size = [520, 230], value, grow = false } = {}) {
  const [A, B, P, F] = colors.split(' ').map((c) => `#${c}`), id = `design-${key}`;
  items.push({ id, key, widget: true, design: true, kit: true, cat, name, text, family: 22 + group, variant: rank++, size, draw, grow,
    clip: { out: 4, animOut: { type: 'fade', dur: 0.32 } },
    style: { element: id, font, detail, value, color: A, secondary: B, ink: F, panel: P, animSpeed: 1 } });
}

/** Outils de dessin et d'animation remis à chaque élément. */
function kit(g, c, t) {
  const k = pencil(g), s = c.style, span = (a, b) => clamp((t - a) / (b - a));
  const o = {
    g, k, t, A: s.color, B: s.secondary, P: s.panel, F: s.ink, T: String(c.text ?? ''), D: String(s.detail ?? ''), v: (s.value ?? 100) / 100,
    /** Progressions entre deux instants (0 → 1), toutes arrêtées à 1. */
    lin: span,
    e: (a, b) => 1 - (1 - span(a, b)) ** 4,
    io: (a, b) => { const x = span(a, b); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; },
    back: (a, b, z = 1.9) => { const x = span(a, b) - 1; return span(a, b) === 0 ? 0 : 1 + (z + 1) * x ** 3 + z * x * x; },
    spring: (a, b) => { const x = span(a, b); return x === 0 || x === 1 ? x : 1 - 2 ** (-9 * x) * Math.cos(x * 13) * (1 - x); },
    /** Aller-retour (0 → 1 → 0). */
    hit: (a, b) => Math.sin(Math.PI * span(a, b)),
    font: (size, w, f) => { g.font = `${w} ${size}px "${f}", sans-serif`; },
    fit(str, size, max, w = 800, f = s.font) { o.font(size, w, f); const l = g.measureText(str).width; return max && l > max ? size * max / l : size; },
    width(str, size, max, w = 800, f = s.font) { const z = o.fit(str, size, max, w, f); o.font(z, w, f); return g.measureText(str).width; },
    txt(str, x, y, size, max, { c: col = s.ink, al = 'center', w = 800, f = s.font, op = 1, line = 0 } = {}) {
      if (!str || op <= 0) return;
      o.font(o.fit(str, size, max, w, f), w, f);
      g.save(); g.globalAlpha *= op; g.textAlign = al; g.textBaseline = 'middle';
      if (line) { g.lineJoin = 'round'; g.lineWidth = line; g.strokeStyle = col; g.strokeText(str, x, y); } else { g.fillStyle = col; g.fillText(str, x, y); }
      g.restore();
    },
    /** Texte qui monte derrière un cache. q : 0 → 1. */
    rise(str, x, y, size, max, q, opt = {}) {
      if (q <= 0) return;
      if (q >= 1) return o.txt(str, x, y, size, max, opt);
      k.clip(re(-600, y - size * 0.66, 1200, size * 1.32), () => o.txt(str, x, y + (1 - q) * size * 1.35, size, max, opt));
    },
    /** Lettre par lettre : fn(lettre, x du centre, rang, nombre). */
    letters(str, x, size, max, fn, w = 800, f = s.font) {
      const z = o.fit(str, size, max, w, f); o.font(z, w, f);
      const total = g.measureText(str).width, list = [...str];
      let head = '';
      list.forEach((ch, i) => { o.font(z, w, f); const a = g.measureText(head).width; head += ch; const b = g.measureText(head).width; if (ch.trim()) fn(ch, x - total / 2 + (a + b) / 2, i, list.length, z); });
    },
    /** Trait qui se dessine. len : longueur approximative. */
    draw(d, len, q, col, w = 4) { if (q <= 0) return; if (q < 1) g.setLineDash([len * q, len * 4]); k.s(d, col, w); if (q < 1) g.setLineDash([]); },
    card(x, y, w, h, r, fill = s.panel, sh = 0.2) { if (w <= 1 || h <= 1) return; for (const [d, a] of [[12, 0.3], [6, 0.6]]) k.p(re(x - d * 0.4, y + d * 0.6, w + d * 0.8, h + d * 0.4, r + d * 0.4), `rgba(8,6,24,${sh * a})`); k.r(x, y, w, h, r, fill); },
    /** Objet 3D du catalogue, centré. */
    obj(id, x, y, size, colors, rot = 0, z = 1) { if (z <= 0) return; const a = THREE_D[id], w = a.ratio >= 1 ? size : size * a.ratio, h = a.ratio >= 1 ? size / a.ratio : size; k.at(x, y, rot, z, () => { g.translate(-w / 2, -h / 2); a.draw(g, w, h, colors); }); },
    grad: (x0, y0, x1, y1, a = s.color, b = s.secondary) => k.l(x0, y0, x1, y1, a, b),
    each(n, fn) { for (let i = 0; i < n; i++) fn(i, i / Math.max(1, n - 1)); },
    ink: inkOn,
  };
  return o;
}

// ---------- titres cinétiques ----------
family('Titres cinétiques');
add('kMask', 'Titre qui se lève', 'NOUVEL ÉLAN', 'Chapitre premier', 'Unbounded', 'ff5c39 ffd166 17151f ffffff', ({ T, D, A, B, P, e, k, rise, letters, txt }) => {
  k.r(-250 * e(0, 0.3), -74, 500 * e(0, 0.3), 148, 4, P); k.r(-250, -74, 10, 148 * e(0.12, 0.45), 0, A);
  letters(T, 8, 58, 440, (ch, x, i, n, z) => { const q = e(0.12 + i / n * 0.3, 0.55 + i / n * 0.3); k.clip(re(-240, -56, 490, 74), () => txt(ch, x, -18 + (1 - q) * 84, z, 0)); });
  k.r(-212, 30, 60 * e(0.55, 0.9), 5, 2.5, B); rise(D, -138, 33, 20, 330, e(0.6, 0.95), { al: 'left', w: 600 });
});
add('kDoors', 'Titre à deux battants', 'LE GRAND SOIR', 'Une soirée, une scène', 'Syne', 'a3ff5c 7c5cff 14121d ffffff', ({ T, D, A, B, P, io, e, k, txt, rise }) => {
  const q = io(0.08, 0.6), w = 236 * q; k.clip(re(-w, -72, w * 2, 144), () => { k.r(-240, -72, 480, 144, 0, P); txt(T, 0, -12, 54, 420); rise(D, 0, 36, 20, 400, e(0.55, 0.9), { w: 600, c: A }); });
  const h = 164 * e(0, 0.22); k.r(-w - 10, -h / 2, 10, h, 5, A); k.r(w, -h / 2, 10, h, 5, B);
});
add('kDrop', 'Lettres qui tombent', 'BOUM !', 'Attention la tête', 'Fredoka', 'ffd23e ff5c8d 2a1a5e ffffff', ({ T, D, A, B, P, F, k, back, e, letters, txt, hit }) => {
  letters(T, 0, 104, 470, (ch, x, i, n, z) => { const s0 = 0.03 + i / n * 0.34, q = back(s0, s0 + 0.34, 2.4), y = -26 - (1 - q) * 130, sq = 1 - 0.2 * hit(s0 + 0.12, s0 + 0.34); if (q === 0) return; k.at(x, y, (1 - q) * (i % 2 ? 28 : -28) + (i % 2 ? 3 : -3), [1 / sq, sq], () => { txt(ch, 0, 7, z, 0, { c: P, line: 20 }); txt(ch, 0, 0, z, 0, { c: P, line: 18 }); txt(ch, 0, 0, z, 0, { c: i % 2 ? B : A }); }); });
  const w = 280 * back(0.58, 0.9, 1.2); if (w > 24) { k.at(0, 72, -2, 1, () => { k.r(-w / 2, -20, w, 40, 20, F); txt(D, 0, 1, 21, 250, { c: P, w: 700, op: e(0.7, 0.95) }); }); }
});
add('kEcho', 'Titre en écho', 'ENCORE', 'Live session', 'Montserrat', 'ff4d8d 4df0ff 120f1f ffffff', ({ T, D, A, B, P, F, k, e, txt }) => {
  k.clip(re(-256, -112, 512, 224, 18), () => { k.r(-256, -112 * e(0, 0.25), 512, 224 * e(0, 0.25), 18, P); for (let i = 4; i > 0; i--) { const q = e(0.1 + i * 0.05, 0.6 + i * 0.07); for (const d of [-1, 1]) txt(T, 0, d * i * 13 * q - 14, 82, 460, { c: i % 2 ? A : B, line: 1.6, op: q * (1.05 - i * 0.2) }); } txt(T, 0, -14, 82, 460, { c: P, line: 12, op: e(0, 0.2) }); txt(T, 0, -14, 82, 460, { op: e(0, 0.2) }); });
  const w = 190 * e(0.6, 0.9); k.r(-w / 2, 78, w, 26, 13, F); txt(D, 0, 91.5, 15, 170, { c: P, op: e(0.7, 0.95) });
});
add('kWipe', 'Blocs révélateurs', 'Une nouvelle', 'façon de créer', 'Bricolage Grotesque', '5b4bff ff8a5c ffffff 17151f', ({ T, D, A, B, P, k, io, txt, width }) => {
  [[T, -46, A, 0], [D, 40, B, 0.2]].forEach(([s, y, col, d]) => { if (!s) return; const w = width(s, 58, 450) + 44, a = io(0.02 + d, 0.36 + d), b = io(0.36 + d, 0.74 + d), x = -w / 2; if (b > 0) { k.r(x, y - 40, w * b, 80, 6, P); k.clip(re(x, y - 40, w * b, 80), () => txt(s, 0, y, 58, 450)); } k.r(x + w * b, y - 40, w * (a - b) , 80, a - b > 0.2 ? 6 : 0, col); k.r(x, y + 34, w * b, 6, 3, col); });
});
add('kSlice', 'Titre tranché', 'CUT', 'Montage à vif', 'Archivo Black', 'ff3b4e ffe34d 131219 ffffff', ({ T, D, A, B, P, k, e, io, txt, rise }) => {
  const q = e(0.05, 0.5), cut = (up) => `M-280 ${up ? -140 : 16}L280 ${up ? -140 : -34}L280 ${up ? -34 : 140}L-280 ${up ? 16 : 140}Z`;
  k.at(0, 0, 0, 1, () => { k.p(pg(-230, -96, 246, -96, 230, 96, -246, 96), alpha(P, Math.min(1, q * 1.4))); [[true, -1], [false, 1]].forEach(([up, d]) => k.clip(cut(up), () => txt(T, d * (1 - q) * 330 + d * 5 * q, -10 + d * 2, 142, 430, { op: q }))); });
  const r = io(0.3, 0.7); if (r > 0) k.p(pg(-262, 15, -262 + 524 * r, 15 - 50 * r, -262 + 524 * r, 20 - 50 * r, -262, 20), A);
  k.r(-238, 66, 208 * e(0.55, 0.85), 34, 3, B); rise(D, -134, 84, 19, 190, e(0.65, 0.95), { c: '#131219' });
});

// ---------- bandeaux ----------
family('Bandeaux de présentation');
add('kSlab', 'Bandeau en biais', 'Camille Laurent', 'Réalisatrice', 'Outfit', 'ff5a36 ffc83d 1a1826 ffffff', ({ T, D, A, B, P, k, e, rise }) => {
  const sk = (x, y, w, h, c) => w > 0 && k.p(pg(x + h * 0.3, y, x + w + h * 0.3, y, x + w, y + h, x, y + h), c);
  sk(-262, -50, 60 * e(0, 0.3), 78, B); sk(-240, -50, 436 * e(0.08, 0.5), 78, P); sk(-250, -50, 26 * e(0.14, 0.5), 78, A);
  sk(-226, 28, 270 * e(0.28, 0.66), 36, A); sk(48, 28, 40 * e(0.4, 0.75), 36, B);
  rise(T, -186, -10, 40, 350, e(0.3, 0.7), { al: 'left' }); rise(D, -192, 46.5, 20, 220, e(0.45, 0.85), { al: 'left', w: 600 });
}, { size: [540, 150] });
add('kLine', 'Trait et deux lignes', 'Théo Marchand', 'Chef étoilé · Lyon', 'Sora', '19c8a5 f4c95d 0f1a20 ffffff', ({ T, D, A, B, P, k, e, txt }) => {
  k.p(re(-232, -56, 470 * e(0.15, 0.6), 112, 10), k.l(-232, 0, 238, 0, P, P, alpha(P, 0.25)));
  const h = 128 * e(0, 0.35); k.r(-244, -h / 2, 8, h, 4, k.l(0, -64, 0, 64, A, B));
  k.clip(re(-230, -60, 470, 120), () => { txt(T, -206 - (1 - e(0.2, 0.62)) * 420, -14, 40, 420, { al: 'left' }); txt(D, -206 - (1 - e(0.32, 0.76)) * 420, 28, 20, 420, { al: 'left', w: 500, c: B }); });
}, { size: [520, 150] });
add('kAvatar', 'Bandeau avatar', 'Inès Moreau', '@ines.creates', 'Plus Jakarta Sans', '7c5cff ff7eb6 ffffff 1b1830', ({ T, D, A, B, P, F, k, back, io, e, rise, txt, card }) => {
  const w = 400 * io(0.2, 0.62); if (w > 90) card(-206, -46, w + 6, 92, 46); const z = back(0, 0.34);
  if (z > 0) k.at(-200, 0, (1 - z) * -90, z, () => { k.c(0, 0, 60, P); k.c(0, 0, 55, k.l(-40, -40, 40, 40, A, B)); k.c(0, 0, 48, P); k.c(0, 0, 45, k.l(-30, -40, 30, 40, B, A)); txt(T.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase(), 0, 2, 36, 70, { c: '#ffffff' }); });
  rise(T, -128, -13, 32, 270, e(0.42, 0.78), { al: 'left' }); rise(D, -128, 20, 19, 230, e(0.52, 0.88), { al: 'left', w: 500, c: A });
  const b = back(0.68, 0.95, 2.6); if (b > 0) k.at(166, 0, 0, b, () => { k.p(scallop(0, 0, 19, 10, 0.07), A); k.s('M-7 0L-2 6L8 -6', P, 4); k.c(0, 0, 0.1, F); });
}, { size: [540, 140] });
add('kGlass', 'Bandeau de verre', 'Océan intérieur', 'Documentaire · 2026', 'Manrope', '8af3ff c39bff 24305e ffffff', ({ T, D, A, B, P, k, e, io, rise, draw }) => {
  const q = e(0, 0.4), d = re(-236, -60, 472, 120, 30); k.a(q, () => { k.at(0, (1 - q) * 30, 0, 1, () => { k.p(d, k.l(-236, -60, 236, 60, alpha(P, 0.92), alpha(P, 0.72))); k.clip(d, () => { k.c(-190, -60, 120, k.g(-190, -60, 120, alpha(A, 0.55), alpha(A, 0))); k.c(200, 70, 140, k.g(200, 70, 140, alpha(B, 0.6), alpha(B, 0))); k.p(pg(-60 + 420 * io(0.3, 0.9), -70, 0 + 420 * io(0.3, 0.9), -70, -60 + 420 * io(0.3, 0.9), 70, -120 + 420 * io(0.3, 0.9), 70), 'rgba(255,255,255,0.12)'); }); }); });
  draw(d, 1130, io(0.15, 0.75), k.l(-236, -60, 236, 60, A, 'rgba(255,255,255,0.35)', B), 2.4); rise(T, 0, -14, 40, 420, e(0.3, 0.72)); rise(D, 0, 28, 19, 400, e(0.44, 0.86), { w: 500, c: A });
}, { size: [520, 150] });
add('kNews', 'Bandeau info', 'La ville change de visage', 'DERNIÈRE MINUTE', 'Barlow Condensed', 'e5202e ffffff 141b3a ffffff', ({ T, D, A, B, P, k, e, io, rise, txt, hit }) => {
  const w = 516 * io(0.12, 0.55); k.r(-258, -14, w, 66, 0, P); k.r(-258, 52, w, 6, 0, A); const q = 218 * e(0, 0.32); k.r(-258, -58, q, 44, 0, A); k.r(-258 + q, -58, 12 * e(0.2, 0.4), 44, 0, B);
  k.c(-236, -36, 6 + 4 * hit(0.5, 0.75), B); k.clip(re(-226, -58, Math.max(0.1, q - 34), 44), () => txt(D, -220, -35, 25, 172, { al: 'left', c: B })); rise(T, -236, 20, 40, 470, e(0.38, 0.78), { al: 'left', w: 700 });
}, { size: [540, 140] });
add('kRibbon', 'Ruban plié', 'Fait maison', 'depuis 1998', 'Playfair Display', 'c8372d f3d9a4 7d1f1a fff6e6', ({ T, D, A, B, P, k, io, e, txt, rise }) => {
  const q = io(0.05, 0.5), w = 186 * q; if (w < 4) return;
  for (const d of [-1, 1]) { const x = d * w, u = 62 * e(0.42, 0.72); if (u > 1) { k.p(pg(x - d * 34, -18, x + d * u, -18, x + d * (u - 22 * u / 62), 13, x + d * u, 44, x - d * 34, 44), tone(A, -0.22)); k.p(pg(x - d * 34, 44, x, 44, x - d * 34, 30), P); k.p(pg(x, 30, x, 44, x - d * 34, 30), P); } }
  k.p(re(-w, -46, w * 2, 76, 2), k.l(0, -46, 0, 30, tone(A, 0.16), A)); for (const y of [-39, 22]) k.r(-w, y, w * 2, 1.6, 0, B); k.clip(re(-w, -46, w * 2, 76), () => txt(T, 0, -8, 42, 336));
  rise(D, 0, 60, 22, 260, e(0.62, 0.95), { c: B, w: 700 }); for (const d of [-1, 1]) k.r(d * 96 - (d < 0 ? 40 * e(0.7, 1) : 0), 59, 40 * e(0.7, 1), 2, 1, B);
}, { size: [540, 160] });

// ---------- réseaux sociaux ----------
family('Réseaux sociaux animés');
const HAND = 'M0 0L0 26L6.4 20.4L10.6 30L15.6 27.8L11.4 18.6L19.4 18Z';
add('kFollow', 'Bouton s’abonner cliqué', 'S’abonner', 'Abonné', 'Poppins', 'ff2d55 2ec27e ffffff 1b1830', ({ T, D, A, B, P, F, k, back, io, e, txt, hit, card }) => {
  const z = back(0, 0.28), press = hit(0.42, 0.56), done = e(0.52, 0.68), w = 330; if (z <= 0) return;
  k.at(0, -8, 0, z * (1 - press * 0.09), () => { card(-w / 2 - 12, -58, w + 24, 116, 58); k.r(-w / 2, -46, w, 92, 46, mix(A, B, done)); k.a(1 - done, () => txt(T, 0, 2, 42, 270, { c: '#ffffff' })); k.a(done, () => { k.at(-108, 0, 0, back(0.54, 0.8, 3), () => k.s('M-13 1L-4 10L14 -10', '#ffffff', 8)); txt(D || T, 24, 2, 40, 210, { c: '#ffffff' }); }); });
  const r = e(0.5, 0.9); if (r > 0 && r < 1) k.s(re(-w / 2 - 12 - r * 26, -66 - r * 26, w + 24 + r * 52, 116 + r * 52, 58 + r * 26), alpha(B, 1 - r), 6 * (1 - r) + 0.1);
  const m = io(0.14, 0.42); k.at(210 - 90 * m, 96 - 86 * m, 0, 2.1 * (1 - press * 0.14), () => { k.s(HAND, P, 5); k.p(HAND, F); });
}, { size: [440, 200] });
add('kLike', 'Pluie de j’aime', '12,4 k', 'j’aime cette vidéo', 'Poppins', 'ff3b6b ffb3c7 ffffff 1b1830', ({ T, D, A, B, P, k, back, spring, e, rise, card, each }) => {
  const w = e(0.22, 0.56); card(-40, -44, 262 * w, 88, 44); const z = spring(0.02, 0.62); each(12, (i) => { const q = e(0.12, 0.62), an = i * TAU / 12, r = 62 + q * 40; if (q < 1) k.at(-116 + Math.cos(an) * r, Math.sin(an) * r, an * 57.3, 1 - q, () => k.r(-10, -3, 20, 6, 3, i % 2 ? A : B)); });
  [[-196, -58, 26, -18, 0.3], [-60, -84, 20, 14, 0.38], [-188, 64, 18, 12, 0.46], [-52, 76, 24, -12, 0.52]].forEach(([x, y, s, r, d]) => k.at(x, y + (1 - e(d, d + 0.4)) * 50, r, back(d, d + 0.34), () => k.p(heartD(-s, -s * 0.9, s * 2), B)));
  if (z > 0) k.at(-116, 0, (1 - z) * 20, z, () => { k.p(heartD(-66, -58, 132), tone(A, -0.3)); k.p(heartD(-66, -64, 132), k.l(-40, -60, 40, 60, tone(A, 0.25), A)); k.at(-34, -32, -34, 1, () => k.c(0, 0, 15, 'rgba(255,255,255,0.6)', 8)); });
  rise(T, -18, -12, 40, 200, e(0.4, 0.76), { al: 'left' }); rise(D, -18, 22, 17, 200, e(0.5, 0.86), { al: 'left', w: 500 });
}, { size: [480, 220] });
add('kComment', 'Commentaire épinglé', 'Franchement, c’est magnifique !', 'Sarah M.', 'Nunito', '6d5bff ffc24d ffffff 211d38', ({ T, D, A, B, P, k, back, e, io, txt, rise, card }) => {
  const z = back(0, 0.36, 1.4); if (z <= 0) return;
  k.at(-190, 40, 0, z, () => k.at(190, -40, 0, 1, () => { k.p(pg(-176, 48, -132, 48, -186, 84), P); card(-226, -72, 452, 124, 28); })); const q = back(0.18, 0.46);
  if (q > 0) k.at(-178, -30, 0, q, () => { k.c(0, 0, 27, k.l(-20, -20, 20, 20, A, B)); k.c(0, -5, 9, P); k.clip(ci(0, 0, 27), () => k.c(0, 24, 18, P, 17)); });
  rise(D, -138, -38, 21, 250, e(0.3, 0.6), { al: 'left', c: A }); k.each; const n = Math.ceil(T.length * io(0.36, 0.86)); txt(T.slice(0, n), -200, 18, 27, 0 || 400, { al: 'left', w: 700 });
  for (let i = 0; i < 5; i++) { const s = back(0.62 + i * 0.05, 0.8 + i * 0.05, 3); if (s > 0) k.at(100 + i * 24, -40, (1 - s) * 90, s, () => k.p(st(0, 0, 11, 0.5), B)); }
}, { size: [500, 190] });
add('kBell', 'Cloche qui sonne', 'Active les notifications', 'pour ne rien rater', 'Poppins', 'ffc531 ff4a5f 2a2350 ffffff', ({ T, D, A, B, P, k, back, e, t, rise, card, obj, draw }) => {
  const w = 400 * e(0.18, 0.55); card(-180, -46, w, 92, 24); k.c(-180, 0, 66 * back(0, 0.3), P); const ring = Math.sin(t * 46) * 22 * (1 - e(0.25, 0.95)) * e(0.05, 0.2);
  k.at(-180, -46, ring, 1, () => obj('bell3d', 0, 48, 118, [A, B], 0, back(0.06, 0.38, 2.2))); for (const d of [-1, 1]) for (let i = 0; i < 2; i++) draw(d < 0 ? `M${-236 - i * 14} ${-34 - i * 8}C${-250 - i * 14} -14 ${-250 - i * 14} 10 ${-236 - i * 14} ${30 + i * 8}` : `M${-124 + i * 14} ${-54 - i * 8}C${-116 + i * 12} -50 ${-112 + i * 12} -44 ${-110 + i * 12} -38`, 80, e(0.4 + i * 0.12, 0.72 + i * 0.12), B, 5);
  rise(T, -98, -12, 25, 300, e(0.36, 0.72), { al: 'left' }); rise(D, -98, 20, 18, 290, e(0.48, 0.84), { al: 'left', w: 500, c: A });
}, { size: [540, 170] });
add('kSearch', 'Recherche qui s’écrit', 'idées de voyage', 'Destinations près de moi', 'Roboto', '4285f4 ea4335 ffffff 202124', ({ T, D, A, B, P, F, k, io, e, back, txt, rise, card, t }) => {
  const w = 60 + 410 * io(0.04, 0.4); card(-w / 2, -66, w, 64, 32); const z = back(0, 0.25); k.at(-w / 2 + 34, -34, 0, z, () => { k.s(ci(-2, -2, 11), A, 5); k.s('M6 6L14 14', B, 5); });
  const n = Math.round(T.length * io(0.34, 0.8)), s = T.slice(0, n); k.clip(re(-w / 2 + 60, -66, Math.max(1, w - 76), 64), () => { txt(s, -170, -33, 28, 370, { al: 'left', w: 500 }); });
  if (t < 0.86 && t > 0.3) { const x = -170 + (n ? (k.ctx.font = '500 28px "Roboto", sans-serif', Math.min(370, k.ctx.measureText(s).width)) : 0); k.r(x + 4, -50, 2.6, 34, 1, A); }
  const q = e(0.72, 0.95); k.a(q, () => { card(-235, 8, 470, 58 * q, 20); }); rise(D, -170, 38, 21, 370, e(0.78, 1), { al: 'left', w: 400 }); k.a(q, () => k.at(-201, 37, 0, 1, () => { k.s(ci(0, 0, 9), alpha(F, 0.5), 2.6); k.s('M0 -5V0L4 3', alpha(F, 0.5), 2.6); }));
}, { size: [520, 170] });
add('kProfile', 'Carte de profil', 'Atelier Nova', 'Design et images', 'Outfit', 'ff7a59 7c5cff ffffff 1c1930', ({ T, D, A, B, P, k, back, e, rise, card, clip, io }) => {
  const q = back(0, 0.38, 1.3); if (q <= 0) return; void clip;
  k.at(0, 0, 0, q, () => { card(-150, -150, 300, 300, 34); k.clip(re(-150, -150, 300, 300, 34), () => { k.p(re(-150, -150, 300, 108), k.l(-150, -150, 150, -40, A, B)); for (let i = 0; i < 3; i++) k.c(90 - i * 70, -150 + i * 16, 60 - i * 12, 'rgba(255,255,255,0.16)'); }); });
  const z = back(0.2, 0.5, 2.2); if (z > 0) k.at(0, -44, 0, z, () => { k.c(0, 0, 50, P); k.c(0, 0, 44, k.l(-30, -44, 30, 44, B, A)); k.c(0, -9, 15, P); k.clip(ci(0, 0, 44), () => k.c(0, 40, 29, P, 28)); k.c(33, 31, 12, P); k.c(33, 31, 8.6, '#2ecc71'); });
  rise(T, 0, 34, 32, 260, e(0.36, 0.7)); rise(D, 0, 64, 18, 250, e(0.44, 0.78), { w: 500 }); const b = io(0.56, 0.88); if (b > 0.12) { k.r(-104 * b, 88, 208 * b, 40, 20, A); k.a(e(0.75, 1), () => { k.s('M-13 108H13M0 95V121', '#ffffff', 5); }); }
}, { size: [330, 330] });

// ---------- données ----------
family('Données animées');
add('kBars', 'Barres qui montent', 'Croissance', '+ 48 % cette année', 'Inter', '7c5cff ff7eb6 17152a ffffff', ({ T, D, A, B, P, F, k, e, back, rise, card, each, v, draw }) => {
  const q = back(0, 0.3, 1.1); if (q <= 0) return; k.at(0, 0, 0, q, () => card(-236, -126, 472, 252, 28)); rise(T, -206, -92, 26, 260, e(0.14, 0.45), { al: 'left' }); rise(D, 206, -92, 18, 180, e(0.24, 0.55), { al: 'right', w: 600, c: B });
  for (let i = 0; i < 4; i++) k.r(-206, 92 - i * 42, 412 * e(0.1 + i * 0.05, 0.5 + i * 0.05), 1.4, 0, alpha(F, 0.13)); const top = [];
  each(7, (i, u) => { const h = (34 + (0.25 + 0.75 * v) * 112 * (0.18 + 0.82 * u ** 1.3)) * back(0.2 + i * 0.05, 0.56 + i * 0.05, 1.5), x = -196 + i * 59; if (h > 1) k.r(x, 92 - h, 38, h, 9, k.l(0, 92 - h, 0, 92, i === 6 ? B : A, tone(i === 6 ? B : A, -0.35))); top.push([x + 19, 92 - h - 12]); });
  draw(`M${top.map((p) => p.join(' ')).join('L')}`, 420, e(0.6, 0.95), F, 3.6); const z = back(0.84, 1, 3); if (z > 0) k.at(...top[6], 0, z, () => { k.c(0, 0, 9, F); k.c(0, 0, 5, B); });
}, { size: [500, 270], value: 80 });
add('kDonut', 'Anneau de progression', 'Objectif atteint', 'sur la collecte', 'Sora', '35d0ba ffd166 14202b ffffff', ({ T, D, A, B, P, F, k, g, e, io, back, txt, rise, card, v }) => {
  const q = v * io(0.12, 0.8), z = back(0, 0.3, 1.2); if (z <= 0) return; k.at(0, 0, 0, 1, () => card(-240, -92, 480, 184, 92)); const arc = (r, a, c, w) => { if (a <= 0) return; g.beginPath(); g.arc(-148, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.max(0.001, a) * TAU); g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); };
  k.s(ci(-148, 0, 62), alpha(F, 0.12), 18); arc(62, Math.min(0.9999, q), k.l(-210, -60, -86, 60, A, B), 18); const an = -Math.PI / 2 + q * TAU; if (q > 0.01) k.c(-148 + Math.cos(an) * 62, Math.sin(an) * 62, 5, P); k.s(ci(-148, 0, 82), alpha(A, 0.25 * e(0.4, 0.8)), 1.6);
  txt(`${Math.round(q * 100)} %`, -148, 1, 32, 92); rise(T, -42, -16, 31, 250, e(0.3, 0.68), { al: 'left' }); rise(D, -42, 20, 19, 250, e(0.42, 0.8), { al: 'left', w: 500, c: B });
}, { grow: true, size: [510, 210], value: 76 });
add('kCurve', 'Courbe lumineuse', 'Audience', '1,2 M de vues', 'Space Grotesk', '5cf2c8 5b8cff 0e1426 ffffff', ({ T, D, A, B, P, F, k, e, io, back, rise, card, v, draw }) => {
  k.a(e(0, 0.2), () => card(-240, -124, 480, 248, 24)); for (let i = 0; i < 9; i++) k.r(-210 + i * 52.5, -44, 1.2, 134 * e(0.05 + i * 0.03, 0.4 + i * 0.03), 0, alpha(F, 0.1));
  const h = [70, 44, 58, 16, 30, -8, 6, -14 - 26 * v].map((y) => 20 + (y - 20) * (0.35 + 0.65 * v)), X = (i) => -210 + i * 60, top = 'M' + h.map((y, i) => (i ? `C${X(i) - 30} ${h[i - 1]} ${X(i) - 30} ${y} ${X(i)} ${y}` : `${X(0)} ${y}`)).join(''), q = io(0.16, 0.84);
  k.clip(re(-214, -80, 428 * q, 176), () => k.p(`${top}L210 90L-210 90Z`, k.l(0, -50, 0, 90, alpha(A, 0.42), alpha(B, 0)))); for (const [w, a] of [[13, 0.14], [8, 0.2]]) draw(top, 520, q, alpha(A, a), w); draw(top, 520, q, k.l(-210, 0, 210, 0, B, A), 4.6);
  const z = back(0.8, 0.98, 3); if (z > 0) k.at(X(7), h[7], 0, z, () => { k.c(0, 0, 17, alpha(A, 0.25)); k.c(0, 0, 8.5, F); k.c(0, 0, 4.5, A); }); rise(T, -210, -90, 25, 220, e(0.1, 0.42), { al: 'left' }); rise(D, 210, -90, 25, 210, e(0.2, 0.52), { al: 'right', c: A });
}, { size: [500, 260], value: 90 });
add('kDigits', 'Compteur à rouleaux', '24 580', 'participants', 'JetBrains Mono', 'ff8a3d ffe0b8 1d1713 fff8ef', ({ T, D, A, B, P, F, k, io, e, back, txt, rise, card }) => {
  const list = [...T].slice(0, 9), w = Math.min(64, 480 / list.length), W = w * list.length; const q = back(0, 0.28, 1.2); if (q <= 0) return; k.at(0, -18, 0, q, () => card(-W / 2 - 18, -58, W + 36, 116, 22));
  list.forEach((ch, i) => { const x = -W / 2 + w * (i + 0.5); if (!/\d/.test(ch)) return txt(ch, x, -16, 60, w, { c: A, op: e(0.3, 0.6) }); k.r(x - w / 2 + 3, -64, w - 6, 92, 9, tone(P, 0.12)); const turn = (10 + +ch) * io(0.1 + i * 0.03, 0.72 + i * 0.03), n = Math.floor(turn), r = turn - n; k.clip(re(x - w / 2 + 3, -64, w - 6, 92, 9), () => { for (const j of r > 0.001 ? [0, 1] : [0]) txt(String((n + j) % 10), x, -16 + (j - r) * 78, 64, w - 10); k.p(re(x - w / 2, -64, w, 26), k.l(0, -64, 0, -38, alpha(P, 0.75), alpha(P, 0))); k.p(re(x - w / 2, 2, w, 26), k.l(0, 2, 0, 28, alpha(P, 0), alpha(P, 0.75))); }); k.r(x - w / 2 + 3, -19, w - 6, 1.6, 0, alpha(P, 0.7)); });
  const b = e(0.6, 0.9); if (b > 0) { k.r(-120 * b, 58, 240 * b, 38, 19, A); rise(D, 0, 78, 21, 210, e(0.68, 0.98), { c: '#1d1713', w: 700 }); } k.c(-W / 2 - 18, -18, 5 * b, B); k.c(W / 2 + 18, -18, 5 * b, B); void F;
}, { size: [540, 210] });
add('kStars', 'Avis cinq étoiles', '4,9 / 5', '2 340 avis vérifiés', 'Plus Jakarta Sans', 'ffb800 ffe9b0 ffffff 201b33', ({ T, D, A, B, P, k, back, e, rise, card, v, hit }) => {
  const q = e(0, 0.36); if (q <= 0) return; k.a(q, () => card(-216 * q, -92, 432 * q, 184, 30)); for (let i = 0; i < 5; i++) { const s = 0.12 + i * 0.09, z = back(s, s + 0.3, 2.8), x = -148 + i * 74, full = clamp(v * 5 - i); k.at(x, -36, 0, back(s - 0.05, s + 0.15, 1), () => k.p(sm5(30), B)); if (z > 0 && full > 0) k.at(x, -36, (1 - z) * -140, z * (1 + 0.12 * hit(s + 0.2, s + 0.42)), () => k.clip(re(-34, -36, 68 * full, 72), () => { k.p(sm5(30), k.l(0, -30, 0, 30, tone(A, 0.3), A)); })); }
  rise(T, -178, 48, 34, 150, e(0.55, 0.86), { al: 'left' }); rise(D, 180, 50, 19, 190, e(0.64, 0.95), { al: 'right', w: 600 }); void P;
}, { size: [450, 210], value: 98 });
const sm5 = (r) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.52 : r; p.push([Math.cos(a) * q, Math.sin(a) * q]); } return p.reduce((d, [x, y], i) => { const n = p[(i + 1) % 10], m = p[(i + 9) % 10], u = i % 2 ? 0 : 0.2; return d + `${i ? 'L' : 'M'}${(x + (m[0] - x) * u).toFixed(2)} ${(y + (m[1] - y) * u).toFixed(2)}` + (u ? `Q${x.toFixed(2)} ${y.toFixed(2)} ${(x + (n[0] - x) * u).toFixed(2)} ${(y + (n[1] - y) * u).toFixed(2)}` : ''); }, '') + 'Z'; };
add('kSteps', 'Étapes reliées', 'Étape 3', 'Livraison en cours', 'DM Sans', '3b82f6 22c55e ffffff 18213a', ({ T, D, A, B, P, F, k, back, io, e, rise, card, v, txt }) => {
  k.a(e(0, 0.2), () => card(-240, -86, 480, 172, 26)); const q = io(0.14, 0.78) * v; k.r(-186, -34, 372, 8, 4, alpha(F, 0.12)); if (q > 0.01) k.r(-186, -34, 372 * q, 8, 4, k.l(-186, 0, 186, 0, B, A));
  for (let i = 0; i < 4; i++) { const z = back(0.08 + i * 0.16, 0.34 + i * 0.16, 2.4), on = q >= i / 3 - 0.02; if (z > 0) k.at(-186 + i * 124, -30, 0, z, () => { k.c(0, 0, 24, P); k.c(0, 0, 20, on ? (i / 3 < v - 0.1 ? B : A) : '#c9cddb'); if (on && i / 3 < v - 0.1) k.s('M-8 0L-2 7L9 -6', '#ffffff', 5); else txt(String(i + 1), 0, 1, 19, 0, { c: '#ffffff' }); }); }
  rise(T, -206, 40, 28, 180, e(0.4, 0.75), { al: 'left' }); rise(D, 206, 41, 20, 230, e(0.5, 0.85), { al: 'right', w: 500 });
}, { size: [500, 190], value: 67 });

// ---------- repères ----------
family('Flèches et repères');
const boxed = (o, str, x, y, size, max, q, fill, ink, rot = 0) => { if (!str || q <= 0) return; const w = o.width(str, size, max) + size * 1.2; o.k.at(x, y, rot, q, () => { o.card(-w / 2, -size * 0.85, w, size * 1.7, size * 0.4, fill); o.txt(str, 0, size * 0.04, size, max, { c: ink }); }); };
add('kArrow', 'Flèche dessinée', 'Juste ici !', '', 'Caveat', 'ff4d5e ffd84d ffffff 231d36', (o) => {
  const { T, A, B, P, F, io, back, e, draw } = o, d = 'M-96 -30C-10 -96 90 -70 96 0C100 44 40 48 44 10C50 -26 132 4 150 78'; draw(d, 470, io(0.2, 0.72), P, 17); draw('M112 48L152 84L176 34', 105, io(0.7, 0.92), P, 17); draw(d, 470, io(0.2, 0.72), A, 9); draw('M112 48L152 84L176 34', 105, io(0.7, 0.92), A, 9);
  o.each(3, (i) => draw(`M${-216 + i * 24} ${-88 + i * -4}L${-222 + i * 22} ${-106 - i * 3}`, 22, e(0.5 + i * 0.08, 0.75 + i * 0.08), B, 6)); boxed(o, T, -150, -42, 42, 190, back(0, 0.32), P, F, -5);
}, { size: [500, 230] });
add('kCircle', 'Entouré à la main', 'À retenir', 'c’est important', 'Permanent Marker', 'ff3b4e 3b9dff fffdf5 1f1b2e', ({ T, D, A, B, P, k, io, e, txt, draw, card }) => {
  k.a(e(0, 0.2), () => k.at(0, 0, -2, 1, () => card(-214, -88, 428, 176, 8))); txt(T, 0, -12, 58, 330, { w: 400, op: e(0.05, 0.3) }); draw('M-150 26C-206 -10 -170 -62 -20 -68C130 -74 206 -46 190 -8C176 34 40 46 -60 40C-150 34 -206 6 -176 -30C-150 -58 -60 -76 60 -74', 1250, io(0.18, 0.76), A, 6);
  txt(D, 20, 62, 23, 300, { w: 400, c: B, op: e(0.7, 0.95) }); draw('M-150 66C-140 58 -132 74 -122 66C-112 58 -104 74 -94 66', 70, e(0.75, 1), B, 5);
}, { size: [470, 210] });
add('kUnder', 'Souligné au pinceau', 'Simplement', 'plus beau', 'DM Serif Display', 'ffcf3f ff7a59 ffffff 1b1930', ({ T, D, A, B, P, k, io, e, rise, width, card }) => {
  const w = Math.max(160, width(T, 70, 440, 400)), q = io(0.3, 0.74); k.a(e(0, 0.25), () => card(-w / 2 - 34, -84, w + 68, 168, 18)); if (q > 0) k.clip(re(-w / 2 - 14, -40, (w + 28) * q, 100), () => k.at(0, 0, 0, [w / 400, 1], () => { k.p('M-204 22C-120 6 40 2 206 10C214 16 200 26 206 32C80 26 -60 30 -190 44C-214 44 -196 34 -204 22Z', A); k.s('M-180 42C-60 32 80 32 190 38', tone(A, -0.12), 2); }));
  rise(T, 0, -14, 70, 440, e(0.05, 0.45), { w: 400 }); rise(D, 0, 58, 27, 300, e(0.6, 0.95), { w: 400, c: B });
}, { size: [540, 190] });
add('kCallout', 'Ligne de légende', 'Lentille asphérique', 'Verre taillé à la main', 'Space Grotesk', '4df0c0 ffffff 10181f ffffff', ({ T, D, A, B, P, k, e, io, back, draw, rise, t }) => {
  const z = back(0, 0.24, 2.6), r = e(0.05, 0.6); if (r < 1) k.s(ci(-206, 74, 12 + r * 34), alpha(A, 1 - r), 3); k.at(-206, 74, 0, z, () => { k.c(0, 0, 17, alpha(A, 0.28)); k.c(0, 0, 9, A); k.c(0, 0, 4, B); }); draw('M-198 64L-120 -30H236', 480, io(0.12, 0.56), B, 3);
  const w = 356 * io(0.34, 0.7); k.p(re(-120, -92, w, 58, 6), P); k.r(-120, -92, 5, 58 * e(0.34, 0.6), 0, A); rise(T, -100, -62, 29, 320, e(0.46, 0.8), { al: 'left' }); const q = e(0.6, 0.92); k.a(q, () => k.p(re(-120, -22, 280 * q, 34, 6), P)); rise(D, -102, -4, 18, 250, q, { al: 'left', w: 500, c: A }); void t;
}, { size: [500, 220] });
add('kPin', 'Repère qui se plante', 'Lisbonne', 'Portugal', 'Outfit', 'ff4757 ffd166 ffffff 1c1a30', ({ T, D, A, B, P, k, back, e, hit, rise, obj, card, each }) => {
  each(3, (i) => { const q = e(0.24 + i * 0.1, 0.72 + i * 0.09); if (q > 0) k.at(-138, 76, 0, [1, 0.36], () => k.s(ci(0, 0, (30 + i * 26) * q), alpha(B, 0.95 - i * 0.28), 7 - i * 1.4)); }); const q = back(0, 0.34, 1.2), sq = 1 - 0.16 * hit(0.24, 0.42); if (q > 0) k.at(-138, 78, 0, [1 / sq, sq], () => obj('pin3d', 0, -70 - (1 - q) * 190, 160, [A], 0, 1));
  const w = 286 * e(0.32, 0.66); card(-64, -56, w, 104, 26); rise(T, -36, -18, 40, 230, e(0.44, 0.78), { al: 'left' }); rise(D, -36, 22, 20, 230, e(0.54, 0.88), { al: 'left', w: 500, c: A });
}, { size: [480, 220] });
add('kFocus', 'Mise au point', 'SUJET', 'Suivi actif', 'Space Mono', 'ffe34d ffffff 14141c ffffff', ({ T, D, A, B, P, k, e, io, rise, hit }) => {
  const q = e(0.02, 0.42), s = 1.5 - 0.5 * q - 0.05 * hit(0.44, 0.6), w = 150, h = 96; k.a(q, () => k.at(0, -14, (1 - q) * 8, s, () => { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.s(`M${x * w} ${y * (h - 34)}V${y * h}H${x * (w - 34)}`, A, 6, 'butt'); k.s('M-12 0H12M0 -12V12', B, 2.4); for (let i = 0; i < 9; i++) k.r(-w + 40 + i * 27, h - 3, 1.6, i % 4 ? 6 : 11, 0, alpha(B, 0.8)); }));
  const b = io(0.4, 0.7); k.r(-w - 3, 90, 150 * b, 30, 0, A); rise(T, -w + 72, 106, 20, 130, e(0.52, 0.84), { c: '#14141c' }); k.r(-w + 150, 90, 153 * b, 30, 0, P); rise(D, w - 74, 106, 16, 136, e(0.58, 0.9), { w: 700 });
}, { size: [360, 260] });

// ---------- formes ----------
family('Formes en mouvement');
add('kBlob', 'Goutte organique', 'Respire', 'Prends ton temps', 'Fredoka', 'ff8fb1 8f7bff fff2e8 2a1d4d', ({ T, D, A, B, P, k, spring, back, e, rise, t }) => {
  const m = 1 - e(0.1, 1), bl = (r, s, a) => sm(Array.from({ length: 9 }, (_, i) => { const q = i * TAU / 9, z = r * (1 + 0.13 * Math.sin(q * 3 + a + m * 5) + 0.05 * Math.cos(q * 2 - a)); return [Math.cos(q) * z * s, Math.sin(q) * z]; })); const z = spring(0, 0.6), y = back(0.12, 0.5);
  if (z > 0) k.at(-16, 8, 0, z, () => k.p(bl(98, 2, 1.2), B)); if (y > 0) k.at(12, -6, 0, y, () => k.p(bl(96, 1.96, 3.4), A)); const w = spring(0.16, 0.7); if (w > 0) k.at(0, 0, 0, w, () => k.p(bl(76, 2.1, 0), P)); [[-206, -70, 13, A], [204, 78, 17, B], [214, -76, 9, P]].forEach(([x, q, r, c], i) => k.c(x, q, r * back(0.4 + i * 0.1, 0.7 + i * 0.1, 2.6), c)); rise(T, 0, -12, 54, 270, e(0.36, 0.72)); rise(D, 0, 32, 21, 250, e(0.48, 0.84), { w: 500 }); void t;
}, { size: [490, 250] });
add('kRings', 'Anneaux qui éclatent', 'PARTEZ !', '3, 2, 1…', 'Unbounded', 'ffde38 ff4f7b 1b1436 ffffff', ({ T, D, A, B, P, k, e, back, each, rise }) => {
  each(3, (i) => { const q = e(i * 0.09, 0.5 + i * 0.12); if (q > 0) k.s(ci(0, 0, 40 + (62 - i * 18) * q + 20), [A, B, P][i], 26 - i * 5); }); k.c(0, 0, 84 * back(0.06, 0.4), P);
  each(16, (i) => { const q = e(0.18, 0.78), an = i * TAU / 16; if (q > 0) k.at(Math.cos(an) * (92 + 34 * q), Math.sin(an) * (92 + 34 * q), an * 57.3, 1, () => k.r(-12 * q, i % 2 ? -3 : -2, i % 2 ? 24 * q : 12 * q, i % 2 ? 6 : 4, 3, i % 2 ? A : B)); }); const w = 330 * back(0.28, 0.58, 1.1); if (w > 30) k.at(0, 0, -5, 1, () => { k.r(-w / 2 + 6, -30, w, 68, 10, B); k.r(-w / 2, -36, w, 68, 10, A); rise(T, 0, -2, 42, 296, e(0.42, 0.74), { c: '#1b1436' }); }); rise(D, 0, 62, 20, 150, e(0.6, 0.92));
}, { size: [360, 290] });
add('kTiles', 'Mosaïque géométrique', 'forme', 'et couleur', 'Syne', 'f04e23 2456e6 f6efe2 1a1a22', ({ T, D, A, B, P, F, k, back, io, e, rise, card }) => {
  card(-242 * e(0, 0.2), -92, 484 * e(0, 0.2), 184, 6); const z = (i) => back(0.06 + i * 0.055, 0.36 + i * 0.055, 1.5), S = 58, X = (i) => -210 + (i % 3) * S, Y = (i) => -58 + Math.floor(i / 3) * S, q = (i) => (1 - io(0.1 + i * 0.05, 0.6 + i * 0.05)) * 180;
  const D4 = [['M-29 -29C3 -29 29 -3 29 29H-29Z', A], [ci(0, 0, 29), B], [pg(-29, 29, 29, 29, 29, -29), F], [pg(-29, -29, 29, -29, 0, 29), B], [re(-29, -29, 58, 58), A], ['M-29 0C-29 -38 29 -38 29 0Z', F], [ci(0, 0, 29), F], ['M29 29C-3 29 -29 3 -29 -29H29Z', B], [st(0, 0, 30, 0.42, 4), A]];
  D4.forEach(([d, c], i) => { const s = z(i); if (s > 0) k.at(X(i), Y(i), q(i), s, () => k.p(d, c)); }); k.c(X(4), Y(4), 13 * back(0.6, 0.85), P); rise(T, -16, -20, 60, 236, e(0.34, 0.7), { al: 'left' }); rise(D, -14, 34, 28, 230, e(0.46, 0.84), { al: 'left', w: 600, c: A });
}, { size: [510, 210] });
add('kWave', 'Niveau liquide', 'Hydratation', 'aujourd’hui', 'Nunito', '35b6ff 8fe3ff 0f2540 ffffff', ({ T, D, A, B, P, F, k, back, io, e, txt, rise, v, t, card }) => {
  const z = back(0, 0.3, 1.3); if (z <= 0) return; k.at(0, 0, 0, 1, () => { card(-226, -100, 452, 200, 100); k.c(-128, 0, 84, tone(P, 0.12)); k.c(-128, 0, 76, tone(P, -0.2)); }); const q = v * io(0.14, 0.82), y = 76 - 152 * q, a = (1 - e(0.2, 1)) * 14 + 4, wave = (ph) => { let d = `M-210 ${y}`; for (let i = 0; i < 4; i++) d += `Q${-190 + i * 41} ${y + (i % 2 ? a : -a) * Math.cos(ph)} ${-169 + i * 41} ${y}`; return d + 'V90H-210Z'; }; void t;
  k.clip(ci(-128, 0, 76), () => { k.p(wave((1 - e(0.1, 1)) * 14 + 2.6), alpha(B, 0.65)); k.p(wave((1 - e(0.1, 1)) * 12), k.l(0, y, 0, 76, B, A)); for (const [x, u, r] of [[-160, 40, 5], [-108, 22, 7], [-126, 56, 4], [-92, 50, 4]]) if (u > y + 8) k.c(x, u, r, 'rgba(255,255,255,0.5)'); }); k.at(-162, -36, -40, 1, () => k.c(0, 0, 18, 'rgba(255,255,255,0.3)', 7)); txt(`${Math.round(q * 100)} %`, -128, 2, 36, 120); rise(T, -24, -14, 34, 220, e(0.3, 0.66), { al: 'left' }); rise(D, -24, 24, 20, 210, e(0.42, 0.78), { al: 'left', w: 600, c: B }); void F;
}, { grow: true, size: [480, 230], value: 68 });
add('kOrbit', 'Titre en orbite', 'COSMOS', 'épisode 4', 'Michroma', 'ff9d5c 7af0ff 171335 ffffff', ({ T, D, A, B, P, k, g, back, io, e, rise, each }) => {
  const z = back(0, 0.36, 1.3); if (z <= 0) return; const orb = (rx, ry, rot, q, c, from, to) => k.at(0, -8, rot, 1, () => { g.beginPath(); for (let i = 0; i <= 48; i++) { const a = (from + (to - from) * q * i / 48) * TAU; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rx, Math.sin(a) * ry); } g.strokeStyle = c; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); });
  orb(216, 54, -14, io(0.1, 0.6), alpha(B, 0.7), 0.5, 1); orb(190, 84, 16, io(0.16, 0.66), alpha(A, 0.6), 0.5, 1); k.at(0, -8, 0, z, () => { k.c(0, 0, 90, P); k.clip(ci(0, 0, 90), () => { k.c(-30, -36, 120, k.g(-30, -36, 120, alpha(A, 0.95), alpha(P, 0.1))); for (let i = 0; i < 4; i++) k.at(0, -44 + i * 30, -10, 1, () => k.c(0, 0, 110, alpha(i % 2 ? B : A, 0.14), 8)); }); });
  orb(216, 54, -14, io(0.1, 0.6), B, 0, 0.5); orb(190, 84, 16, io(0.16, 0.66), A, 0, 0.5); const p = (rx, ry, rot, a, r, c) => { const q = rot * Math.PI / 180, x = Math.cos(a) * rx, y = Math.sin(a) * ry; k.ball(x * Math.cos(q) - y * Math.sin(q), -8 + x * Math.sin(q) + y * Math.cos(q), r, c, { shine: false }); }; const s = 1 - e(0.1, 0.95); p(216, 54, -14, 0.5 + s * 5, 13 * e(0.1, 0.3) + 0.1, B); p(190, 84, 16, 2.5 - s * 5, 10 * e(0.1, 0.3) + 0.1, A); rise(T, 0, -10, 46, 400, e(0.34, 0.72)); rise(D, 0, 86, 19, 300, e(0.52, 0.9), { c: B }); void each;
}, { size: [460, 240] });
add('kRays', 'Rayons pop', 'BRAVO', 'Tu l’as fait !', 'Lilita One', 'ffcf24 ff5f2e 5a1fd1 ffffff', ({ T, D, A, B, P, F, k, back, e, each, txt, rise, spring }) => {
  const z = e(0, 0.42), rot = (1 - e(0, 1)) * -70; if (z <= 0) return; k.at(0, 0, 0, [1.5, 1], () => { k.clip(ci(0, 0, 118 * z), () => { k.c(0, 0, 118, A); k.at(0, 0, rot, 1, () => each(12, (i) => k.at(0, 0, i * 30, 1, () => k.p(pg(0, 0, 150, -20, 150, 20), B)))); }); k.s(ci(0, 0, 114 * z), F, 6); }); const q = spring(0.18, 0.72); if (q > 0) k.at(0, -10, -6, q, () => { txt(T, 5, 8, 92, 320, { c: tone(P, -0.4), line: 22, w: 400 }); txt(T, 0, 0, 92, 320, { c: P, line: 20, w: 400 }); txt(T, 0, 0, 92, 320, { w: 400 }); }); const w = 216 * back(0.5, 0.8, 1.4); if (w > 30) k.at(0, 72, -3, 1, () => { k.r(-w / 2, -20, w, 40, 10, P); rise(D, 0, 1, 23, 190, e(0.6, 0.92), { w: 400, c: A }); });
}, { size: [380, 250] });

// ---------- relief ----------
family('Relief et 3D');
add('kCoin', 'Pièce lancée', '+ 500 points', 'Bonus débloqué', 'Fredoka', 'ffc233 ff7a3d 2b2059 ffffff', ({ T, D, A, B, P, k, g, e, io, back, rise, card, obj, hit, each }) => {
  const w = 356 * e(0.24, 0.6); card(-112, -46, w, 92, 26); const q = io(0.02, 0.62), an = (1 - q) * Math.PI * 5, sx = Math.cos(an), y = -120 * hit(0.02, 0.6) * (1 - 0.3 * q); void g;
  k.at(-158, y * 0.45, 0, [Math.max(0.08, Math.abs(sx)), 1], () => { k.c(0, 0, 70, tone(A, -0.4)); k.c(0, 0, 66, k.l(-50, -60, 50, 60, tone(A, 0.5), A, tone(A, -0.2))); k.c(0, 0, 52, tone(A, -0.25)); k.c(0, 1.6, 50, k.l(-40, 50, 40, -50, tone(A, 0.25), A)); k.p(st(0, -1, 34, 0.5), B); k.p(st(-1, -3, 30, 0.5), tone(B, 0.4)); }); each(5, (i) => { const z = back(0.56 + i * 0.05, 0.8 + i * 0.05, 3), [x, u] = [[-232, -54], [-90, -66], [-226, 52], [-92, 62], [-160, -88]][i]; if (z > 0) k.at(x, u, 0, z, () => k.p(st(0, 0, 11 - i % 2 * 3, 0.3, 4), i % 2 ? B : A)); });
  rise(T, -68, -12, 34, 284, e(0.44, 0.78), { al: 'left' }); rise(D, -68, 22, 19, 280, e(0.54, 0.88), { al: 'left', w: 500, c: A }); void obj;
}, { size: [510, 200] });
add('kPush', 'Bouton 3D enfoncé', 'JOUER', 'Appuie pour commencer', 'Lilita One', '39d353 ffd23e 1e1b3a ffffff', ({ T, D, A, B, P, F, k, back, hit, e, txt, rise, each }) => {
  const z = back(0, 0.3, 1.6), pr = hit(0.42, 0.66), h = 20 - 15 * pr; if (z <= 0) return; each(8, (i) => { const q = e(0.54, 0.9), an = -0.3 - i * (Math.PI - 0.6) / 7; if (q > 0) k.at(Math.cos(an) * (150 + 60 * q), -30 + Math.sin(an) * (60 + 44 * q), an * 57.3, 1, () => k.r(-9 * q, -3.4, 18 * q + 4, 6.8, 3.4, B)); });
  k.at(0, -16, 0, z, () => { k.r(-172, -54, 344, 130, 44, P); k.r(-160, -44 + 20, 320, 88, 34, tone(A, -0.5)); k.at(0, 20 - h, 0, 1, () => { k.p(re(-160, -44, 320, 88, 34), k.l(0, -44, 0, 44, tone(A, 0.2), A)); k.p(re(-150, -38, 300, 34, 17), 'rgba(255,255,255,0.22)'); txt(T, 0, 6, 54, 270, { c: tone(A, -0.55), w: 400 }); txt(T, 0, 2, 54, 270, { w: 400 }); }); }); rise(D, 0, 88, 21, 330, e(0.62, 0.94), { w: 400, c: B }); void F;
}, { size: [440, 230] });
add('kLayers', 'Couches isométriques', 'Tout est lié', 'Image · son · texte', 'Sora', '6d5bff 35e0c0 141228 ffffff', ({ T, D, A, B, P, F, k, back, e, rise, card }) => {
  const w = 316 * e(0.3, 0.66); card(-70, -52, w, 104, 22); const iso = (y, c, a) => { const q = pg(0, -46, 86, 0, 0, 46, -86, 0); k.at(-150, y + 7, 0, 1, () => k.p(pg(-86, 0, 0, 46, 86, 0, 86, 7, 0, 53, -86, 7), tone(c, -0.45))); k.at(-150, y + 7, 0, 1, () => { k.p(q, a ? k.l(-60, -30, 60, 30, tone(c, 0.35), c) : c); k.s(q, 'rgba(255,255,255,0.35)', 1.4); }); };
  [[52, P, 0.02], [18, B, 0.12], [-16, A, 0.22], [-50, F, 0.32]].forEach(([y, c, s], i) => { const q = back(s, s + 0.4, 1.5); if (q > 0) k.a(clamp(q * 2), () => iso(y - (1 - q) * 110, c, i)); }); const z = back(0.62, 0.9, 2.5); if (z > 0) k.at(-150, -44, 0, z, () => k.at(0, 0, 0, [1, 0.56], () => k.at(0, 0, 45, 1, () => k.p('M-14 -18L20 0L-14 18Z', A)))); rise(T, -34, -14, 34, 256, e(0.44, 0.78), { al: 'left' }); rise(D, -34, 22, 18, 256, e(0.54, 0.88), { al: 'left', w: 500, c: B });
}, { size: [500, 220] });
add('kCubes', 'Cubes qui s’assemblent', 'Bloc par bloc', 'On construit', 'Space Grotesk', 'ff7a59 ffd166 26224a ffffff', ({ T, D, A, B, P, k, back, e, rise }) => {
  const cube = (x, y, s, c) => k.at(x, y, 0, s, () => { k.p(pg(0, -30, 26, -15, 0, 0, -26, -15), tone(c, 0.32)); k.p(pg(-26, -15, 0, 0, 0, 30, -26, 15), c); k.p(pg(26, -15, 0, 0, 0, 30, 26, 15), tone(c, -0.34)); }); const list = [[0, 0, 0, A], [1, 0, 0, B], [0, 1, 0, B], [1, 1, 0, A], [0, 0, 1, B], [1, 0, 1, A], [0, 1, 1, A], [0, 0, 2, B]];
  k.a(e(0, 0.3), () => k.at(-152, 60, 0, [1, 0.42], () => k.c(0, 0, 92 * e(0, 0.3), P))); list.forEach(([x, y, z, c], i) => { const s = 0.05 + i * 0.065, q = back(s, s + 0.28, 1.6); if (q > 0) cube(-152 + (x - y) * 26 * 1.16, 22 + (x + y) * 15 * 1.16 - z * 35 - (1 - q) * 130, 1.16 * Math.min(1, 0.4 + q * 0.6), c); });
  k.p(re(-48, -60, 296 * e(0.36, 0.7), 112, 16), P); rise(T, -24, -22, 34, 250, e(0.48, 0.8), { al: 'left' }); rise(D, -24, 16, 22, 250, e(0.58, 0.92), { al: 'left', w: 600, c: B }); k.r(-24, 34, 70 * e(0.7, 1), 4, 2, A);
}, { size: [510, 230] });
add('kExtrude', 'Titre en volume', 'WAOUH', 'Effet garanti', 'Titan One', 'ff5cb0 ffe34d 3b1a78 ffffff', ({ T, D, A, B, P, F, k, back, e, letters, txt, rise }) => {
  const z = e(0.02, 0.5); letters(T, -6, 116, 440, (ch, x, i, n, s) => { const q = back(0.02 + i / n * 0.24, 0.4 + i / n * 0.24, 1.8), h = Math.round(20 * e(0.24 + i / n * 0.2, 0.7 + i / n * 0.2)); if (q <= 0) return; k.at(x, -22 + (i % 2 ? 5 : -5), (i % 2 ? 4 : -4) * q, q, () => { for (let j = h; j > 0; j--) txt(ch, j * 0.62, j, s, 0, { c: mix(P, tone(P, -0.5), j / 20), line: 10, w: 400 }); txt(ch, 0, 0, s, 0, { c: F, line: 10, w: 400 }); txt(ch, 0, 0, s, 0, { c: i % 2 ? B : A, w: 400 }); }); }); const w = 240 * back(0.56, 0.84, 1.3); if (w > 30) { k.r(-w / 2, 70, w, 40, 20, P); rise(D, 0, 91, 22, 206, e(0.66, 0.96), { w: 400, c: B }); } void z;
}, { size: [500, 250] });
add('kBalls', 'Billes rebondissantes', 'Trio gagnant', 'Facile, rapide, joli', 'Fredoka', 'ff5c7a 5b8cff ffffff 211c3b', ({ T, D, A, B, P, k, e, lin, back, rise, card, hit }) => {
  const w = 430 * back(0.1, 0.42, 1.1); if (w > 60) card(-w / 2, -6, w, 100, 30); [[-92, A, 38, 0], [0, B, 46, 0.09], [92, mix(A, B, 0.5), 38, 0.18]].forEach(([x, c, r, s]) => { const a = lin(s, s + 0.24), b = hit(s + 0.24, s + 0.52), d = hit(s + 0.52, s + 0.68), y = -44 - (1 - a * a) * 90 - b * 34 - d * 10, sq = 1 - 0.22 * hit(s + 0.19, s + 0.31); if (a <= 0) return; k.at(x, -6, 0, [1, 0.2], () => k.c(0, 0, r * (0.5 + 0.4 * a), `rgba(20,14,50,${0.2 * a})`)); k.at(x, y + r * (1 - sq) + 38 - r * 0.9, 0, [1 / sq, sq], () => k.ball(0, 0, r, c)); });
  rise(T, 0, 34, 36, 370, e(0.5, 0.82)); rise(D, 0, 68, 19, 370, e(0.6, 0.93), { w: 500, c: A });
}, { size: [480, 250] });

// ---------- commerce ----------
family('Promo et boutique');
add('kSwing', 'Étiquette qui balance', '-30 %', 'dès aujourd’hui', 'Montserrat', 'ff3b4e ffd84d ffffff ffffff', ({ T, D, A, B, P, k, e, back, t, txt, rise }) => {
  const z = back(0, 0.26, 1.2), an = Math.sin(t * 17) * 24 * (1 - e(0.1, 1)); if (z <= 0) return; k.at(0, -118, an, z, () => { k.s('M0 0C-8 20 8 30 0 52', P, 4); k.c(0, 0, 7, B); const d = 'M-20 36H20C27 36 32 39 36 44L104 98C109 102 112 108 112 114V196C112 208 104 216 92 216H-92C-104 216 -112 208 -112 196V114C-112 108 -109 102 -104 98L-36 44C-32 39 -27 36 -20 36Z'; k.at(5, 7, 0, 1, () => k.p(d, 'rgba(20,8,40,0.25)')); k.p(d, k.l(-80, 40, 80, 216, tone(A, 0.14), A)); k.s('M-100 118V194C-100 201 -96 204 -90 204H90C96 204 100 201 100 194V118', alpha(P, 0.7), 2); k.c(0, 62, 11, P); k.c(0, 62, 6.4, tone(A, -0.5)); txt(T, 0, 134, 62, 184); k.r(-84, 168, 168 * e(0.4, 0.7), 30, 6, B); k.a(e(0.55, 0.85), () => txt(D, 0, 184, 18, 154, { c: tone(A, -0.6), w: 700 })); }); void rise;
}, { size: [280, 250] });
add('kFlip', 'Compte à rebours à volets', '02 14 36', 'avant la fin de l’offre', 'Oswald', 'ff5a36 ffd166 1d1b28 ffffff', ({ T, D, A, B, P, F, k, io, back, e, txt, rise }) => {
  const parts = (T.match(/\S+/g) || [T]).slice(0, 4), n = parts.length, w = Math.min(120, 460 / n), x0 = -(n - 1) * (w + 14) / 2; parts.forEach((s, i) => { const x = x0 + i * (w + 14), z = back(i * 0.07, 0.28 + i * 0.07, 1.2), q = io(0.26 + i * 0.1, 0.62 + i * 0.1); if (z <= 0) return; const half = (up, str) => k.clip(re(-w / 2, up ? -60 : 0, w, 60), () => { k.r(-w / 2, -60, w, 120, 14, up ? P : tone(P, 0.1)); txt(str, 0, 3, 78, w - 18, { w: 700 }); }); k.at(x, -28, 0, z, () => { k.r(-w / 2 + 2, -52, w - 4, 120, 14, 'rgba(8,6,24,0.3)'); half(true, s); half(false, q < 1 ? '00' : s); if (q > 0 && q < 0.5) k.at(0, 0, 0, [1, 1 - q * 2], () => half(true, '00')); else if (q >= 0.5 && q < 1) k.at(0, 0, 0, [1, q * 2 - 1], () => half(false, s)); k.r(-w / 2, -1.4, w, 2.8, 0, 'rgba(0,0,0,0.55)'); for (const d of [-1, 1]) k.r(d * (w / 2 - 3) - 3, -9, 6, 18, 2, A); }); if (i < n - 1) for (const y of [-46, -12]) k.c(x + (w + 14) / 2, y, 4 * e(0.4, 0.7), B); });
  const b = 330 * e(0.5, 0.82); k.r(-b / 2, 56, b, 38, 19, A); rise(D, 0, 76, 20, 290, e(0.6, 0.94), { w: 500 }); void F;
}, { size: [500, 200] });
add('kCoupon', 'Bon à découper', '-15 €', 'CODE : ETE26', 'Archivo Black', 'ff5c8d 5b2bd9 fff6e0 2a1748', ({ T, D, A, B, P, F, k, e, io, back, txt, draw }) => {
  const q = back(0, 0.34, 1.3), sep = io(0.62, 0.9); if (q <= 0) return; const notch = (x0, x1, l, r) => `M${x0} -70H${x1}V${r ? -14 : 70}${r ? `C${x1 - 18} -14 ${x1 - 18} 14 ${x1} 14V70` : ''}H${x0}V${l ? 14 : -70}${l ? `C${x0 + 18} 14 ${x0 + 18} -14 ${x0} -14V-70` : ''}Z`;
  k.at(0, 0, -3, q, () => { k.at(-3 * sep, 0, 0, 1, () => { const d = notch(-230, 84, true, false); k.at(3, 7, 0, 1, () => k.p(d, 'rgba(20,8,40,0.22)')); k.p(d, k.l(-230, -70, 84, 70, A, mix(A, B, 0.35))); txt(T, -66, -10, 72, 260, { c: P, w: 400 }); k.r(-150, 38, 168 * e(0.3, 0.6), 5, 2.5, P); }); k.at(84 + 16 * sep, 0, 9 * sep, 1, () => { const d = notch(0, 142, false, true); k.at(3, 7, 0, 1, () => k.p(d, 'rgba(20,8,40,0.22)')); k.p(d, P); k.at(66, 0, -90, 1, () => { txt(D, 0, -22, 19, 126, { w: 400 }); for (let i = 0; i < 22; i++) k.r(-55 + i * 5, -4, [3, 1.4, 2.2][i * 7 % 3], 34 * e(0.24 + i * 0.01, 0.5 + i * 0.01), 0, F); }); }); });
  const y = -96 + 190 * io(0.36, 0.7), c = e(0.3, 0.42) * (1 - e(0.76, 0.92)); draw('M88 -78V78', 156, 1, alpha(B, 0.5 * (1 - sep)), 0.1); if (c > 0) k.a(c, () => k.at(90, y, 90, 1, () => { k.s(ci(-22, -11, 8), B, 5); k.s(ci(-22, 11, 8), B, 5); k.s('M-15 -7L20 9M-15 7L20 -9', B, 5); }));
}, { size: [510, 210] });
add('kStampS', 'Tampon encré', 'VENDU', 'Merci à tous', 'Black Ops One', 'd92b3a 1d3fbb fffdf6 d92b3a', ({ T, D, A, B, P, F, k, e, lin, txt, card, hit }) => {
  k.a(e(0, 0.18), () => k.at(6 * hit(0.34, 0.5), 4 * hit(0.34, 0.5), 2, 1, () => { card(-190, -112, 380, 224, 8); for (let i = 0; i < 5; i++) k.r(-160, -76 + i * 40, 320 * e(0.05 + i * 0.03, 0.3 + i * 0.03), 2, 0, alpha(B, 0.22)); })); const q = lin(0.18, 0.36) ** 3; if (q > 0) k.a(Math.min(1, q * 1.6) * 0.94, () => k.at(0, -6, -13, 1.5 - 0.5 * q, () => { k.s(re(-156, -50, 312, 100, 14), A, 8); k.s(re(-145, -39, 290, 78, 8), A, 2.6); txt(T, 0, 3, 68, 262, { c: F, w: 400 }); const r = rng(5); for (let i = 0; i < 46; i++) k.c(-150 + r() * 300, -46 + r() * 92, 0.8 + r() * 1.7, P); })); k.a(e(0.55, 0.85), () => txt(D, 54, 84, 24, 240, { c: B, w: 400 }));
}, { size: [420, 250] });
add('kGift', 'Cadeau surprise', 'Surprise !', 'Une offre rien que pour toi', 'Baloo 2', 'ff5c8d ffd54a ffffff 2a1d48', ({ T, D, A, B, P, k, back, e, spring, obj, rise, card, hit, each, t }) => {
  const w = 330 * e(0.34, 0.68); card(-80, -48, w, 96, 26); each(14, (i) => { const q = e(0.3, 0.86), an = -Math.PI / 2 + (i - 6.5) * 0.23, r = (70 + (i * 37 % 40)) * q; if (q > 0) k.at(-152 + Math.cos(an) * r * 1.1, -10 + Math.sin(an) * r + 14 * q * q, i * 50 * q, clamp(q * 2), () => (i % 3 ? k.r(-6, -3, 12, 6, 1.6, i % 2 ? A : B) : k.c(0, 0, 4.4, mix(A, B, 0.5)))); });
  const sh = Math.sin(t * 60) * 7 * hit(0.12, 0.32), z = spring(0, 0.3) * (1 + 0.14 * hit(0.3, 0.44)); obj('gift3d', -152, 18, 150, [A, B], sh, z); rise(T, -58, -12, 36, 280, e(0.48, 0.8), { al: 'left' }); rise(D, -58, 22, 19, 280, e(0.58, 0.92), { al: 'left', w: 500 }); void back;
}, { size: [510, 230] });
add('kBag', 'Sac nouvelle collection', 'Nouvelle collection', 'En boutique et en ligne', 'Outfit', 'ff7a59 ffd9c2 2b1f3d ffffff', ({ T, D, A, B, P, k, back, e, io, obj, rise, hit }) => {
  const q = io(0.04, 0.42); k.p(re(-240, -70, 480 * q, 140, 70), P); const z = back(0.1, 0.42, 1.6); k.c(-168, 0, 60 * z, B); obj('bag3d', -168, -8 - 14 * hit(0.36, 0.6), 118, [A, '#ffffff'], -8 * hit(0.36, 0.8), back(0.2, 0.52, 2)); rise(T, -86, -14, 33, 290, e(0.36, 0.7), { al: 'left' }); rise(D, -86, 22, 19, 280, e(0.46, 0.82), { al: 'left', w: 500, c: B }); k.at(214, -58, 0, back(0.66, 0.92, 3), () => k.p(st(0, 0, 20, 0.24, 4), A)); k.at(190, -80, 0, back(0.74, 0.98, 3), () => k.p(st(0, 0, 10, 0.24, 4), B));
}, { size: [500, 190] });

// ---------- rétro ----------
family('Cinéma et rétro');
add('kClap', 'Clap de cinéma', 'SCÈNE 12', 'PRISE 3', 'Oswald', 'ffffff ffcf3f 1c1b26 ffffff', ({ T, D, A, B, P, k, back, lin, e, txt, hit, each }) => {
  const z = back(0, 0.28, 1.3), o = lin(0.14, 0.36), sh = lin(0.4, 0.5) ** 2, an = -26 * o * (1 - sh); if (z <= 0) return; k.at(0, 6 + 5 * hit(0.5, 0.6), 0, z, () => { k.r(-146, -46, 296, 158, 12, 'rgba(8,6,24,0.28)'); k.r(-150, -52, 300, 158, 12, P); k.s('M-134 4H134M-134 54H134M20 54V96', alpha(A, 0.4), 2); txt(T, 0, -22, 34, 260, { w: 700 }); txt(D, 0, 30, 32, 250, { w: 700, c: B }); k.a(e(0.3, 0.6), () => { k.c(-104, 77, 8, B); k.r(-84, 72, 80, 9, 4, alpha(A, 0.6)); k.r(40, 72, 84, 9, 4, alpha(A, 0.6)); });
    const bar = (y, f) => k.clip(re(-150, y, 300, 34, 6), () => { k.r(-150, y, 300, 34, 0, P); for (let i = 0; i < 7; i++) { const x = -168 + i * 52; k.p(pg(x, y + (f ? 34 : 0), x + 26, y + (f ? 34 : 0), x + 48, y + (f ? 0 : 34), x + 22, y + (f ? 0 : 34)), A); } }); bar(-86, false); k.at(-140, -88, an, 1, () => k.at(140, 88, 0, 1, () => bar(-122, true))); k.c(-138, -88, 7, B); });
  each(6, (i) => { const q = e(0.48, 0.74); if (q > 0 && q < 1) k.at(158, -86, -70 + i * 28, 1, () => k.r(12 + 36 * q, -2.5, 22 * (1 - q), 5, 2.5, B)); });
}, { size: [340, 270] });
add('kReel', 'Amorce de pellicule', '3', 'Silence, ça tourne', 'Bebas Neue', '2a2722 b8402f efe6d0 2a2722', ({ T, D, A, B, P, F, k, g, io, e, txt, rise }) => {
  const q = e(0, 0.2), a = io(0.08, 0.86); if (q <= 0) return; k.a(q, () => { k.r(-170, -126, 340, 252, 16, A); k.r(-128, -118, 256, 200, 10, P); for (let i = 0; i < 7; i++) for (const x of [-158, 140]) k.r(x, -114 + i * 34, 18, 20, 4, P); });
  k.clip(re(-128, -118, 256, 200, 10), () => { g.beginPath(); g.moveTo(0, -18); g.arc(0, -18, 220, -Math.PI / 2, -Math.PI / 2 + Math.max(0.001, a * 0.9999) * TAU); g.closePath(); g.fillStyle = alpha(B, 0.24); g.fill(); k.s('M-128 -18H128M0 -118V82', alpha(A, 0.55), 2); k.s(ci(0, -18, 84), A, 4); k.s(ci(0, -18, 72), A, 2.4); const an = -Math.PI / 2 + a * TAU; k.s(`M0 -18L${Math.cos(an) * 190} ${-18 + Math.sin(an) * 190}`, B, 4); }); txt(T, 0, -11, 126, 120, { op: e(0.1, 0.3) }); rise(D, 0, 103, 25, 240, e(0.5, 0.85), { c: P }); void F;
}, { size: [350, 260] });
add('kNeon', 'Enseigne au néon', 'Open late', 'chaque nuit', 'Pacifico', 'ff4fa3 45e8ff 191226 ffffff', ({ T, D, A, B, P, k, t, e, io, txt, draw }) => {
  const fl = t < 0.2 ? 0 : t > 0.72 ? 1 : [0.1, 1, 0.15, 0.9, 0.3, 1, 0.45, 1][Math.floor((t - 0.2) / 0.065) % 8]; k.a(e(0, 0.16), () => { k.r(-226, -100, 452, 200, 26, P); for (const x of [-196, 196]) k.c(x, -78, 5, tone(P, 0.35)); }); const d = re(-204, -80, 408, 160, 40); for (const [w, a] of [[18, 0.1], [11, 0.16]]) draw(d, 1040, io(0.06, 0.5), alpha(B, a * (0.5 + fl / 2)), w); draw(d, 1040, io(0.06, 0.5), B, 4); draw(d, 1040, io(0.06, 0.5), tone(B, 0.75), 1.6);
  txt(T, 0, -12, 62, 340, { c: tone(A, -0.62), line: 3, w: 400 }); k.a(fl, () => { for (const [w, a] of [[22, 0.1], [13, 0.18], [7, 0.4]]) txt(T, 0, -12, 62, 340, { c: alpha(A, a), line: w, w: 400 }); txt(T, 0, -12, 62, 340, { w: 400 }); }); k.a(e(0.7, 0.95), () => { txt(D, 0, 46, 22, 300, { c: alpha(B, 0.3), line: 8, w: 400 }); txt(D, 0, 46, 22, 300, { c: tone(B, 0.6), w: 400 }); });
}, { size: [480, 220] });
add('kSynth', 'Soleil synthwave', 'RÉTRO 86', 'la bande originale', 'Audiowide', 'ff5fa2 ffd166 1b1147 ffffff', ({ T, D, A, B, P, k, io, e, txt, rise, back }) => {
  const q = e(0, 0.24), up = io(0.08, 0.6); if (q <= 0) return; k.clip(re(-240 * q, -120, 480 * q, 240, 22), () => { k.r(-240, -120, 480, 240, 0, k.l(0, -120, 0, 120, tone(P, -0.4), P)); const y = 60 - 88 * up; k.clip(re(-240, -120, 480, 146), () => { const s = k.l(0, y - 82, 0, y + 82, B, A); for (let i = 0; i < 12; i++) k.clip(re(-90, y - 82 + (i < 5 ? 0 : 74 + (i - 5) * 13), 180, i < 5 ? 74 : 13 - (i - 4) * 1.3), () => i % 5 && i < 5 ? 0 : k.c(0, y, 82, s)); }); k.r(-240, 26, 480, 94, 0, tone(P, -0.5)); for (let i = -9; i <= 9; i++) k.s(`M${i * 14} 26L${i * 74} 120`, alpha(A, 0.75), 1.6); for (let i = 0; i < 6; i++) { const u = ((i + e(0, 1)) / 6) ** 2; k.r(-240, 26 + u * 94, 480, 1.7, 0, alpha(A, 0.8)); } k.r(-240, 25, 480, 2.4, 0, tone(A, 0.4)); });
  const z = back(0.34, 0.66, 1.4); if (z > 0) k.at(0, 4, 0, z, () => { txt(T, 3, 4, 58, 420, { c: A, w: 400 }); txt(T, 0, 0, 58, 420, { c: P, line: 9, w: 400 }); txt(T, 0, 0, 58, 420, { w: 400 }); }); rise(D, 0, 78, 20, 360, e(0.58, 0.92), { w: 400, c: B });
}, { size: [500, 250] });
add('kType', 'Machine à écrire', 'Il était une fois…', 'Chapitre 1', 'Special Elite', 'b5452c d9c7a0 fbf5e4 2b2620', ({ T, D, A, B, P, k, io, e, txt, t, card, width }) => {
  const q = e(0, 0.34); k.at(0, (1 - q) * 60, 0, 1, () => k.a(q, () => { card(-220, -104, 440, 176, 3); for (let i = 0; i < 4; i++) k.r(-190, -40 + i * 27, 380, 1, 0, alpha(B, 0.65)); k.r(-172, -104, 1.6, 176, 0, alpha(A, 0.35)); txt(D, 0, -72, 21, 300, { c: A, w: 400 }); const n = Math.round(T.length * io(0.2, 0.86)), s = T.slice(0, n), z = 31; txt(s, -160, -22, z, 350, { al: 'left', w: 400 }); if (t < 0.92) k.r(-156 + (n ? width(s, z, 350, 400) : 0), -4, 15, 3, 0, A); k.r(-250, 72, 500, 30, 15, k.l(0, 72, 0, 102, tone(B, 0.2), tone(B, -0.45))); k.r(-250, 78, 500, 3, 0, 'rgba(255,255,255,0.35)'); for (const x of [-238, 220]) k.r(x, 64, 18, 46, 6, A); }));
}, { size: [520, 230] });
add('kVhs', 'Titre VHS', 'VACANCES 94', 'LECTURE', 'VT323', '4df0ff ff3b6b 12121c ffffff', ({ T, D, A, B, P, F, k, t, e, txt, each, rise }) => {
  const q = e(0, 0.18), gl = (1 - e(0.1, 0.9)) * 26; if (q <= 0) return; const r = rng(3 + Math.floor(t * 28) % 9); k.clip(re(-240, -98 * q, 480, 196 * q, 8), () => { k.r(-240, -98, 480, 196, 0, P); each(33, (i) => k.r(-240, -98 + i * 6, 480, 2, 0, 'rgba(255,255,255,0.045)')); const j = gl ? (r() - 0.5) * gl : 0; txt(T, -5 - gl + j, -4, 92, 410, { c: A, w: 400, op: 0.9 }); txt(T, 5 + gl + j, -4, 92, 410, { c: B, w: 400, op: 0.9 }); txt(T, j, -4, 92, 410, { w: 400 }); if (gl > 0.4) each(4, () => { k.r(-240, -98 + r() * 190, 480, 2 + r() * 9, 0, alpha(r() > 0.5 ? A : B, 0.35)); }); }); k.p(pg(-212, -80, -212, -60, -196, -70), F); rise(D, -186, -70, 27, 250, e(0.2, 0.42), { al: 'left', w: 400 }); k.r(-212, 66, 424, 4, 2, 'rgba(255,255,255,0.2)'); k.r(-212, 66, 424 * e(0.3, 1) * 0.7, 4, 2, B); k.r(190, -78, 22, 14, 2, A);
}, { size: [500, 210] });

// ---------- interfaces ----------
family('Écrans et applis');
add('kChat', 'Discussion animée', 'On se voit ce soir ?', 'Oui, avec plaisir !', 'Inter', '0a84ff e6e6ee ffffff 1c1c28', ({ T, D, A, B, P, F, k, back, e, t, txt, width }) => {
  const bub = (s, y, right, c, col, z, wait) => { if (z <= 0 || !s) return; const w = Math.min(370, width(s, 26, 330, 600) + 46), W = wait ? 86 : w, x = right ? 236 - W : -236; k.at(right ? 236 : -236, y + 28, 0, z, () => k.at(right ? -236 : 236, -y - 28, 0, 1, () => { k.r(x - 5, y - 32, W + 10, 66, 33, P); k.r(x, y - 28, W, 58, 28, c); k.p(right ? `M214 ${y + 6}C218 ${y + 22} 228 ${y + 28} 240 ${y + 30}C226 ${y + 34} 210 ${y + 32} 200 ${y + 26}Z` : `M-214 ${y + 6}C-218 ${y + 22} -228 ${y + 28} -240 ${y + 30}C-226 ${y + 34} -210 ${y + 32} -200 ${y + 26}Z`, c); if (wait) for (let i = 0; i < 3; i++) k.c(x + 23 + i * 20, y + 1 + Math.sin(t * 40 - i) * 5, 6, alpha(F, 0.45)); else txt(s, x + 23, y + 2, 26, 330, { al: 'left', w: 600, c: col }); })); };
  bub(T, -42, false, B, F, back(0.02, 0.3, 1.4), false); bub(D, 44, true, A, '#ffffff', back(0.36, 0.52, 1.4), t < 0.68); k.a(e(0.8, 1), () => txt('Lu', 212, 88, 15, 0, { w: 600, al: 'right', c: P }));
}, { size: [500, 200] });
add('kBrowser', 'Page web qui s’ouvre', 'monsite.fr', 'Découvrir', 'Inter', '6d5bff ff9ec4 ffffff 201d33', ({ T, D, A, B, P, F, k, back, io, e, txt, card, rise }) => {
  const z = back(0, 0.32, 1.2); if (z <= 0) return; k.at(0, 0, 0, z, () => { card(-220, -132, 440, 264, 18); k.clip(re(-220, -132, 440, 264, 18), () => { k.r(-220, -132, 440, 46, 0, alpha(F, 0.08)); }); ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => k.c(-196 + i * 20, -109, 6, c)); k.r(-124, -124, 300, 30, 15, P); }); txt(T.slice(0, Math.ceil(T.length * io(0.14, 0.42))), 26, -108, 17, 260, { w: 500 }); k.r(-220, -88, 440 * io(0.3, 0.62), 3, 0, A);
  const q = e(0.46, 0.74), d = re(-198, -66, 396, 116 * q, 12); if (q > 0) { k.p(d, k.l(-198, -66, 198, 50, A, B)); k.clip(d, () => { k.c(110, 10, 64, 'rgba(255,255,255,0.2)'); k.c(150, -40, 40, 'rgba(255,255,255,0.2)'); }); } [[150, -34], [110, -10]].forEach(([w, y], i) => k.r(-176, y, w * e(0.58 + i * 0.05, 0.82 + i * 0.05), 14 - i * 4, 5, '#ffffff')); const b = back(0.7, 0.94, 2); if (b > 0) k.at(-116, 26, 0, b, () => { k.r(-60, -15, 120, 30, 15, P); txt(D, 0, 1, 16, 104, { c: A }); }); for (let i = 0; i < 3; i++) { const u = e(0.62 + i * 0.07, 0.9 + i * 0.07); k.a(u, () => { k.r(-198 + i * 136, 66 + (1 - u) * 24, 124, 50, 10, alpha(i === 1 ? B : A, 0.22)); k.c(-176 + i * 136, 91 + (1 - u) * 24, 11, i === 1 ? B : A); k.r(-158 + i * 136, 82 + (1 - u) * 24, 64, 6, 3, alpha(F, 0.5)); k.r(-158 + i * 136, 94 + (1 - u) * 24, 44, 5, 2.5, alpha(F, 0.25)); }); } void rise;
}, { size: [460, 290] });
add('kTerm', 'Terminal en marche', 'npm run magie', 'Compilation réussie', 'JetBrains Mono', '57f287 ffcc66 14161f e9ecf5', ({ T, D, A, B, P, F, k, back, io, e, txt, card, t, width }) => {
  const z = back(0, 0.28, 1.2); if (z <= 0) return; k.at(0, 0, 0, 1, () => { card(-230, -108, 460, 216, 16); k.r(-230, -108, 460, 36, 16, tone(P, 0.14)); k.r(-230, -86, 460, 14, 0, tone(P, 0.14)); ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => k.c(-208 + i * 18, -90, 5.4, c)); }); const n = Math.round(T.length * io(0.12, 0.42)), s = T.slice(0, n); txt('›', -206, -44, 26, 0, { al: 'left', c: A }); txt(s, -184, -44, 23, 370, { al: 'left', w: 500 }); if (t < 0.46) k.r(-180 + (n ? width(s, 23, 370, 500) : 0), -56, 11, 24, 0, F);
  for (let i = 0; i < 14; i++) if (io(0.42, 0.8) > i / 14) k.r(-206 + i * 29.6, -8, 25, 16, 3, mix(B, A, i / 13)); const q = e(0.8, 0.98); k.a(q, () => { k.s('M-204 54L-196 62L-182 44', A, 5); txt(D, -168, 54, 22, 360, { al: 'left', w: 500, c: A }); k.r(-206, 82, 9, 3, 0, B); });
}, { grow: true, size: [480, 230] });
add('kLoad', 'Téléchargement', 'Ma vidéo.mp4', 'Envoi terminé', 'Manrope', '4f7cff 22c55e ffffff 1d2036', ({ T, D, A, B, P, F, k, back, io, e, rise, card, v, txt, hit }) => {
  const z = back(0, 0.3, 1.2); if (z <= 0) return; k.at(0, 0, 0, 1, () => { card(-234, -66, 468, 132, 26); k.r(-212, -44, 88, 88, 20, alpha(A, 0.16)); }); const q = v * io(0.16, 0.76), ok = v >= 1 ? e(0.74, 0.86) : 0; k.clip(re(-212, -44, 88, 88, 20), () => { const y = Math.max(0, hit(0.2, 0.7)) * 9; k.at(0, 0, 0, 1 - ok * 0.999, () => 0); k.a(1 - ok, () => { k.s(`M-168 ${-22 + y}V${8 + y}M-182 ${-6 + y}L-168 ${9 + y}L-154 ${-6 + y}`, A, 7); k.s('M-190 24H-146', A, 7); }); if (ok > 0) { k.c(-168, 0, 62 * ok, B); k.s('M-186 1L-173 14L-149 -13', '#ffffff', 8); } });
  rise(T, -104, -28, 27, 230, e(0.14, 0.42), { al: 'left' }); k.r(-104, 0, 312, 13, 6.5, alpha(F, 0.12)); if (q > 0.02) k.r(-104, 0, 312 * q, 13, 6.5, k.l(-104, 0, 208, 0, A, mix(A, B, ok || q * 0.6))); txt(`${Math.round(q * 100)} %`, 208, -28, 20, 80, { al: 'right', c: A }); rise(D, -104, 36, 18, 300, e(0.76, 1), { al: 'left', w: 500, c: tone(B, -0.2) });
}, { grow: true, size: [490, 160], value: 100 });
add('kPlayer', 'Lecteur de musique', 'Minuit passé', 'Luna Vega', 'Outfit', 'ff6b9d ffc371 1b1730 ffffff', ({ T, D, A, B, P, F, k, back, e, io, rise, card, v, t }) => {
  const z = back(0, 0.32, 1.2); if (z <= 0) return; k.at(0, 0, 0, 1, () => { card(-234, -86, 468, 172, 34); k.p(re(-212, -64, 128, 128, 22), k.l(-212, -64, -84, 64, A, B)); k.clip(re(-212, -64, 128, 128, 22), () => { k.c(-148, 14, 46, 'rgba(255,255,255,0.85)'); k.c(-128, 2, 42, mix(A, B, 0.35)); for (let i = 0; i < 6; i++) k.c(-200 + i * 21, -50 + (i * 17 % 30), 2, '#ffffff'); }); }); rise(T, -62, -46, 30, 220, e(0.16, 0.5), { al: 'left' }); rise(D, -62, -16, 19, 220, e(0.26, 0.6), { al: 'left', w: 500, c: B });
  for (let i = 0; i < 5; i++) { const h = (12 + 24 * Math.abs(Math.sin(i * 1.7 + 0.8 + (1 - e(0, 1)) * 40))) * e(0.2, 0.4); k.r(170 + i * 9, -32 - h / 2, 5, h, 2.5, A); } const q = v * io(0.24, 0.9); k.r(-62, 14, 272, 6, 3, alpha(F, 0.2)); k.r(-62, 14, 272 * q + 6, 6, 3, A); k.c(-62 + 272 * q, 17, 8 * e(0.3, 0.5), F); const b = back(0.4, 0.66, 2); if (b > 0) k.at(74, 52, 0, b, () => { k.c(0, 0, 21, F); k.r(-8, -9, 5.6, 18, 2, P); k.r(2.6, -9, 5.6, 18, 2, P); }); k.a(e(0.5, 0.8), () => { k.p(pg(24, 42, 24, 62, 8, 52), F); k.r(4, 42, 4, 20, 1, F); k.p(pg(124, 42, 124, 62, 140, 52), F); k.r(140, 42, 4, 20, 1, F); }); void t;
}, { grow: true, size: [490, 200], value: 42 });
add('kWeather', 'Météo du jour', '24°', 'Ensoleillé à Nice', 'Poppins', 'ffc233 ffffff 3f7ff0 ffffff', ({ T, D, A, B, P, k, back, e, io, obj, rise }) => {
  const q = e(0, 0.34); if (q <= 0) return; k.a(q, () => { k.p(re(-220, -84 + (1 - q) * 30, 440, 168, 40), 'rgba(8,10,40,0.12)'); k.p(re(-220, -90 + (1 - q) * 30, 440, 168, 40), k.l(-220, -90, 220, 80, tone(P, 0.32), P)); }); k.clip(re(-220, -90, 440, 168, 40), () => { k.c(-132, -20, 130 * e(0.1, 0.6), 'rgba(255,255,255,0.12)'); k.c(-132, -20, 94 * e(0.16, 0.66), 'rgba(255,255,255,0.12)'); }); obj('weather3d', -128 - (1 - e(0.12, 0.6)) * 60, -8, 176, [A, B], (1 - e(0.12, 0.6)) * -30, back(0.12, 0.46, 1.6)); rise(T, -12, -26, 74, 210, e(0.3, 0.66), { al: 'left' }); rise(D, -10, 36, 22, 214, e(0.44, 0.8), { al: 'left', w: 500 }); k.r(-10, 58, 200 * io(0.56, 0.94), 4, 2, B);
}, { size: [470, 200] });

// ---------- événements ----------
family('Fêtes et événements');
add('kCalendar', 'Page de calendrier', '14', 'Février', 'Montserrat', 'ff4757 ffd1d6 ffffff 1f1b30', ({ T, D, A, B, P, F, k, back, io, e, txt, card }) => {
  const z = back(0, 0.3, 1.4), q = io(0.28, 0.72); if (z <= 0) return; const page = (n) => { k.r(-104, -60, 208, 172, 18, P); txt(n, 0, 32, 116, 176); }; k.at(0, 4, 0, z, () => { card(-104, -112, 208, 224, 24, B); k.r(-104, -112 + 8, 208, 216, 24, tone(B, -0.12)); page(T); k.r(-104, 100, 208, 12, 6, alpha(F, 0.06)); if (q < 1) k.a(1 - q * q, () => k.at(0, -60, q * 16, [1, 1], () => k.at(q * 90, 60 + q * 60, 0, 1, () => page(/^\d+$/.test(T) ? String(Math.max(1, +T - 1)) : '•')))); k.p('M-104 -58V-92C-104 -104 -96 -112 -84 -112H84C96 -112 104 -104 104 -92V-58Z', A); txt(D, 0, -84, 27, 176, { c: '#ffffff' }); for (const x of [-58, 58]) { k.r(x - 6, -128, 12, 32, 6, tone(F, 0.25)); k.r(x - 4, -127, 4, 26, 2, 'rgba(255,255,255,0.35)'); } });
}, { size: [250, 270] });
add('kConfetti', 'Canons à confettis', 'Félicitations', 'à toute l’équipe', 'Baloo 2', 'ff4f8b 35c9ff ffd43b 2b1d52', ({ T, D, A, B, P, F, k, e, back, each, txt, rise, spring }) => {
  const r = rng(11); each(54, (i) => { const side = i % 2 ? 1 : -1, sp = 0.4 + r() * 0.6, an = -(0.7 + r() * 0.75), s0 = 0.08 + r() * 0.14, q = e(s0, s0 + 0.62), x = side * (236 - Math.cos(an) * 300 * sp * q), y = 104 + Math.sin(an) * 230 * sp * q + 34 * q * q; const a = r() * 360, kind = Math.floor(r() * 3); if (q > 0) k.at(Math.max(-250, Math.min(250, x)), Math.max(-112, y), a * (2 - q), [1, 0.5 + 0.5 * Math.abs(Math.cos(a + (1 - q) * 14))], () => { const c = [A, B, P][i % 3]; if (kind) k.r(-6, -3.4, 12, 6.8, 1.4, c); else k.c(0, 0, 4.6, c); }); });
  for (const d of [-1, 1]) { const z = back(0, 0.2, 2); if (z > 0) k.at(d * 240, 108, d * -42, z, () => { k.p('M-15 14L0 -34L15 14C8 20 -8 20 -15 14Z', d > 0 ? B : A); k.s('M-9 2L6 -12M-13 14L12 0', '#ffffff', 4); }); } const w = spring(0.2, 0.7); if (w > 0) k.at(0, -6, 0, w, () => { txt(T, 0, 0, 62, 400, { c: '#ffffff', line: 18 }); txt(T, 0, 0, 62, 400); }); const b = 210 * back(0.52, 0.8, 1.3); if (b > 30) { k.r(-b / 2, 40, b, 38, 19, F); rise(D, 0, 60, 21, 186, e(0.62, 0.94), { c: P, w: 700 }); }
}, { size: [520, 260] });
add('kBalloons', 'Ballons d’anniversaire', 'Joyeux anniversaire', 'Léa, 8 ans', 'Baloo 2', 'ff5c8d 5bb8ff ffffff 33204d', ({ T, D, A, B, P, k, e, back, obj, rise, card }) => {
  [[-176, -52, 108, A, -10, 0.02], [-112, -70, 98, B, 6, 0.1], [176, -52, 108, B, 10, 0.06], [112, -70, 98, A, -6, 0.14]].forEach(([x, y, s, c, r, d]) => { const q = back(d, d + 0.6, 1.1); if (q > 0) obj('balloon3d', x, y + (1 - q) * 150, s, [c], r * q, 1); }); const w = 440 * e(0.2, 0.54); card(-w / 2, -14, w, 104, 30); rise(T, 0, 24, 38, 390, e(0.4, 0.74)); rise(D, 0, 62, 24, 340, e(0.5, 0.84), { w: 700, c: A }); const h = back(0.6, 0.9, 2); void h; [[0, -66, 15], [-32, -96, 9], [36, -98, 10]].forEach(([x, y, s], i) => k.at(x, y, 0, back(0.56 + i * 0.08, 0.82 + i * 0.08, 3), () => k.p(st(0, 0, s, 0.5), i ? B : A))); void P;
}, { size: [480, 250] });
add('kEnvelope', 'Invitation dépliée', 'Save the date', 'Samedi 6 juin', 'Great Vibes', 'd98c8c c9a45c fffaf2 5a3a3f', ({ T, D, A, B, P, k, back, io, e, txt }) => {
  const z = back(0, 0.28, 1.3), o = io(0.18, 0.42), up = io(0.36, 0.8); if (z <= 0) return; k.at(0, 34, 0, z, () => { k.r(-164, -50, 328, 140, 10, 'rgba(40,14,30,0.2)'); if (o > 0.5) k.p(pg(-164, -56, 164, -56, 0, -56 - 88 * (o * 2 - 1)), tone(A, -0.16)); k.r(-164, -56, 328, 140, 10, tone(A, -0.28)); if (o > 0.5) k.clip(re(-300, -260, 600, 336), () => k.at(0, -88 * up, 0, 1, () => { k.r(-146, -50, 292, 150, 4, P); k.s(re(-138, -42, 276, 134, 2), B, 1.4); txt(T, 0, -8, 46, 250, { w: 400 }); k.s('M-60 22H-14M14 22H60', B, 1.4); k.p(heartD(-7, 15, 14), A); txt(D, 0, 46, 22, 230, { w: 700, f: 'Playfair Display', c: tone(B, -0.25) }); })); k.p('M-164 -50L-8 34C-4 37 4 37 8 34L164 -50V74C164 80 160 84 154 84H-154C-160 84 -164 80 -164 74Z', A); k.p('M-160 82L-14 20C-6 14 6 14 14 20L160 82C158 84 156 84 154 84H-154C-156 84 -158 84 -160 82Z', tone(A, 0.14)); if (o <= 0.5) k.p(pg(-164, -56, 164, -56, 0, -56 + 96 * (1 - o * 2)), tone(A, 0.05)); }); const s = back(0.7, 0.94, 2.4); if (s > 0) k.at(0, 70, 0, s, () => { k.p(scallop(0, 0, 19, 9, 0.08), tone(B, -0.2)); k.c(0, 0, 13, B); k.p(heartD(-7, -6, 14), P); });
}, { size: [380, 290] });
add('kPass', 'Billet qui se déchire', 'CONCERT', 'Rang C · Place 24', 'Anton', '6a3df0 ffd23e ffffff ffffff', ({ T, D, A, B, P, k, back, io, e, txt, draw }) => {
  const q = back(0, 0.36, 1.2), s = io(0.5, 0.78); if (q <= 0) return; void draw; const teeth = (x, dir) => { let d = ''; for (let i = 0; i < 9; i++) d += `L${x + (i % 2 ? 0 : 6 * dir)} ${dir > 0 ? -66 + i * 16.5 : 66 - i * 16.5}`; return d; }; k.at(0, 0, 4 * q, q, () => { k.at(-4 * s, 0, 0, 1, () => { const d = `M-226 -66H96${teeth(96, 1)}V66H-226C-226 66 -226 24 -226 18C-204 18 -204 -18 -226 -18Z`; k.at(4, 8, 0, 1, () => k.p(d, 'rgba(20,8,50,0.24)')); k.p(d, k.l(-226, -66, 96, 66, A, mix(A, B, 0.28))); k.clip(d, () => { for (let i = 0; i < 6; i++) k.c(-226 + i * 70, 70, 34, 'rgba(255,255,255,0.08)'); }); txt(T, -62, -16, 66, 250, { w: 400 }); txt(D, -62, 40, 21, 250, { w: 400, c: B }); });
    k.at(96 + 20 * s, 0, 11 * s, 1, () => { const d = `M0 66H128V18C106 18 106 -18 128 -18V-66H0${'L6 -66'}${[...Array(8)].map((_, i) => `L${i % 2 ? 6 : 0} ${-49.5 + i * 16.5}`).join('')}Z`; k.at(4, 8, 0, 1, () => k.p(d, 'rgba(20,8,50,0.24)')); k.p(d, P); for (let i = 0; i < 17; i++) k.r(28, -48 + i * 5.8, 46 * e(0.2 + i * 0.012, 0.44 + i * 0.012), [3.6, 1.6, 2.6][i * 5 % 3], 0, tone(A, -0.55)); k.at(90, 0, 90, 1, () => txt('N° 0248', 0, 0, 14, 0, { c: A, w: 400 })); }); });
}, { size: [510, 180] });
add('kTrophy', 'Trophée du vainqueur', 'Champions !', 'Saison 2026', 'Anton', 'ffc233 5b4bd6 17142e ffffff', ({ T, D, A, B, P, k, back, e, obj, rise, each, spring }) => {
  const c = e(0.08, 0.5); k.p(re(-60, -58, 304 * e(0.28, 0.64), 116, 14), P); if (c > 0) k.at(-150, -4, (1 - e(0, 1)) * -60, c, () => { each(14, (i) => k.at(0, 0, i * 360 / 14, 1, () => k.p(pg(0, 0, 108, -10, 108, 10), i % 2 ? alpha(A, 0.5) : alpha(B, 0.5)))); k.c(0, 0, 82, P); k.s(ci(0, 0, 82), A, 4); }); obj('trophy3d', -150, -6 + (1 - back(0.12, 0.44, 1.4)) * 120, 146, [A, B], 0, spring(0.12, 0.6)); each(4, (i) => { const [x, y] = [[-206, -62], [-90, -70], [-92, 58], [-214, 40]][i], z = back(0.56 + i * 0.07, 0.8 + i * 0.07, 3); if (z > 0) k.at(x, y, 0, z, () => k.p(st(0, 0, 13, 0.22, 4), '#ffffff')); }); rise(T, -34, -16, 46, 256, e(0.42, 0.76), { al: 'left', w: 400 }); rise(D, -34, 32, 24, 250, e(0.54, 0.88), { al: 'left', w: 400, c: A });
}, { size: [510, 230] });

export const motionKit = items;
export const KIT_DUR = 1.48;
/** Dessine un élément de la collection ; renvoie sa boîte dans l'image. */
export function drawKit(g, c, local, W, H, item) {
  const s = c.style, [w, h] = item.size, k = Math.min(W * 0.9 / w, H * 0.8 / h, Math.max(W * 0.9 / 520, H * 0.8 / 520)) * c.scale;
  const cx = W * (0.5 + c.x), cy = H * (0.5 + c.y), t = clamp((local - c.in) * s.animSpeed / KIT_DUR);
  g.save(); g.translate(cx, cy); g.scale(k, k); g.globalAlpha *= c.opacity;
  const o = kit(g, c, t), z = item.grow ? o.back(0, 0.3, 1.2) : 1;
  if (z > 0) { g.scale(z, z); item.draw(o); }
  g.restore();
  return { x: cx - w / 2 * k, y: cy - h / 2 * k, w: w * k, h: h * k };
}
