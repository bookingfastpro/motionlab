// Formes, lignes et masques supplémentaires, dans un carré de 100 × 100 étiré à la boîte du calque.
import { ci, re, pg, st, polar, scallop, sm, parse } from './artKit.js';

const gear = (n, r0, r1) => { const p = []; for (let i = 0; i < n; i++) for (const [o, r] of [[-0.25, r0], [-0.15, r1], [0.15, r1], [0.25, r0]]) { const a = (i + o) * 2 * Math.PI / n - Math.PI / 2; p.push(50 + Math.cos(a) * r, 50 + Math.sin(a) * r); } return pg(...p); };
const ngon = (n, rot = 0) => pg(...Array.from({ length: n }, (_, i) => { const a = rot - Math.PI / 2 + i * 2 * Math.PI / n; return [50 + 50 * Math.cos(a), 50 + 50 * Math.sin(a)]; }).flat());
const spiral = () => { let d = 'M50 50'; for (let i = 1; i <= 60; i++) { const a = i * 0.32, r = i * 0.79; d += `L${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`; } return d; };
const wave = (n, a = 50) => { const s = 100 / n; let d = 'M0 50'; for (let i = 0; i < n; i++) d += `Q${s * (i + 0.5)} ${i % 2 ? 50 + a * 2 : 50 - a * 2} ${s * (i + 1)} 50`; return d; };

/** id: [nom, tracé, { ratio (largeur / hauteur), mask: utilisable comme cadre photo, line: trait seul, h: hauteur du trait }] */
const LIST = {
  semicircle: ['Demi-cercle', 'M0 100C0 -33 100 -33 100 100Z', { ratio: 2, mask: 1 }],
  quarter: ['Quart de cercle', 'M0 0C55.2 0 100 44.8 100 100H0Z', { mask: 1 }],
  ring: ['Anneau', ci(50, 50, 50) + ci(50, 50, 30, 30, true), { mask: 1 }],
  halfRing: ['Arc-en-ciel', 'M0 100C0 -33 100 -33 100 100H68C68 28 32 28 32 100Z', { ratio: 2 }],
  arch: ['Arche', 'M0 100V38C0 -12.7 100 -12.7 100 38V100Z', { ratio: 0.72, mask: 1 }],
  squircle: ['Carré doux', 'M50 0C92 0 100 8 100 50C100 92 92 100 50 100C8 100 0 92 0 50C0 8 8 0 50 0Z', { mask: 1 }],
  pillShape: ['Pilule', 'M25 0H75C108.3 0 108.3 100 75 100H25C-8.3 100 -8.3 0 25 0Z', { ratio: 2.3, mask: 1 }],
  rightTriangle: ['Triangle rectangle', pg(0, 0, 100, 100, 0, 100)],
  parallelogram: ['Parallélogramme', pg(24, 0, 100, 0, 76, 100, 0, 100), { ratio: 1.6, mask: 1 }],
  trapezoid: ['Trapèze', pg(22, 0, 78, 0, 100, 100, 0, 100), { ratio: 1.5 }],
  octagon: ['Octogone', pg(29, 0, 71, 0, 100, 29, 100, 71, 71, 100, 29, 100, 0, 71, 0, 29), { mask: 1 }],
  heptagon: ['Heptagone', ngon(7)],
  cutCorners: ['Coins coupés', pg(14, 0, 86, 0, 100, 14, 100, 86, 86, 100, 14, 100, 0, 86, 0, 14), { mask: 1 }],
  notched: ['Coins creusés', 'M16 0H84C84 8.8 91.2 16 100 16V84C91.2 84 84 91.2 84 100H16C16 91.2 8.8 84 0 84V16C8.8 16 16 8.8 16 0Z', { mask: 1 }],
  hollow: ['Cadre vide', pg(0, 0, 100, 0, 100, 100, 0, 100) + pg(12, 12, 12, 88, 88, 88, 88, 12)],
  star6: ['Étoile 6 branches', st(50, 50, 50, 0.58, 6), { mask: 1 }],
  star8: ['Étoile 8 branches', st(50, 50, 50, 0.72, 8)],
  sparkle: ['Éclat brillant', 'M50 0C53 34 66 47 100 50C66 53 53 66 50 100C47 66 34 53 0 50C34 47 47 34 50 0Z', { mask: 1 }],
  sunburst: ['Soleil 24 pointes', st(50, 50, 50, 0.82, 24)],
  scallopBadge: ['Badge festonné', scallop(50, 50, 50, 14, 0.055), { mask: 1 }],
  flower5: ['Fleur 5 pétales', polar(50, 50, 40, (a) => 37 + 13 * Math.cos(5 * (a + Math.PI / 2))), { mask: 1 }],
  flower8: ['Fleur 8 pétales', scallop(50, 50, 50, 8, 0.12), { mask: 1 }],
  clover: ['Trèfle', polar(50, 50, 40, (a) => 34 + 16 * Math.cos(4 * (a - Math.PI / 4))), { mask: 1 }],
  asterisk: ['Astérisque', polar(50, 50, 64, (a) => 28 + 22 * Math.sign(Math.cos(8 * a)) * Math.abs(Math.cos(8 * a)) ** 0.6)],
  gear: ['Engrenage', gear(10, 38, 50) + ci(50, 50, 17, 17, true)],
  drop: ['Goutte', 'M50 0C62 24 90 42 90 66C90 86 72 100 50 100C28 100 10 86 10 66C10 42 38 24 50 0Z', { ratio: 0.82, mask: 1 }],
  egg: ['Œuf', 'M50 0C80 0 100 36 100 62C100 86 78 100 50 100C22 100 0 86 0 62C0 36 20 0 50 0Z', { ratio: 0.8, mask: 1 }],
  leafShape: ['Feuille', 'M0 0H50C77.6 0 100 22.4 100 50V100H50C22.4 100 0 77.6 0 50Z', { mask: 1 }],
  petal: ['Pétale', 'M50 0C92 30 92 70 50 100C8 70 8 30 50 0Z', { ratio: 0.7, mask: 1 }],
  moonShape: ['Lune', 'M66 2C28 10 28 90 66 98C34 106 0 82 0 50C0 18 34 -6 66 2Z', { ratio: 0.7 }],
  shieldShape: ['Bouclier', 'M50 0C64 9 82 13 100 13V50C100 76 78 92 50 100C22 92 0 76 0 50V13C18 13 36 9 50 0Z', { ratio: 0.88, mask: 1 }],
  blobA: ['Forme libre 1', sm([[48, 2], [82, 12], [98, 46], [84, 82], [54, 98], [18, 88], [3, 54], [16, 20]]), { mask: 1 }],
  blobB: ['Forme libre 2', sm([[30, 6], [66, 3], [92, 24], [88, 56], [97, 84], [64, 97], [34, 86], [6, 80], [12, 46], [6, 20]]), { mask: 1 }],
  blobC: ['Forme libre 3', sm([[22, 14], [54, 20], [84, 4], [97, 38], [78, 62], [82, 94], [46, 88], [14, 97], [4, 66], [20, 44]]), { mask: 1 }],
  blobD: ['Forme libre 4', sm([[50, 3], [74, 22], [97, 34], [88, 62], [92, 92], [60, 84], [30, 97], [18, 70], [3, 48], [28, 30]]), { ratio: 1.2, mask: 1 }],
  splash: ['Tache de peinture', polar(50, 50, 44, (a, i) => [47, 34, 30, 44, 32, 28, 40, 48, 33, 29, 36][i % 11] + (i % 3) * 0.8), { mask: 1 }],
  ticketShape: ['Ticket', 'M0 0H100V34C88 34 88 66 100 66V100H0V66C12 66 12 34 0 34Z', { ratio: 2, mask: 1 }],
  stampShape: ['Timbre', (() => { let d = 'M0 0'; const e = (x, y, dx, dy, n) => { for (let i = 0; i < n; i++) { const s = 100 / n, a = s * 0.28, m = s * 0.44; const P = (t, o) => `${(x + dx * t - dy * o).toFixed(2)} ${(y + dy * t + dx * o).toFixed(2)}`; d += `L${P(i * s + a, 0)}C${P(i * s + a, m * 0.66)} ${P(i * s + a + m, m * 0.66)} ${P(i * s + a + m, 0)}L${P((i + 1) * s, 0)}`; } }; e(0, 0, 1, 0, 9); e(100, 0, 0, 1, 9); e(100, 100, -1, 0, 9); e(0, 100, 0, -1, 9); return d + 'Z'; })(), { mask: 1 }],
  banner: ['Bannière', pg(0, 0, 100, 0, 90, 50, 100, 100, 0, 100, 10, 50), { ratio: 3.4 }],
  flagShape: ['Fanion', pg(0, 0, 100, 0, 100, 100, 50, 76, 0, 100), { ratio: 0.72, mask: 1 }],
  tagShape: ['Étiquette', `M28 0H94Q100 0 100 9V91Q100 100 94 100H28L0 50Z${ci(24, 50, 5, 10, true)}`, { ratio: 2 }],
  bubbleRound: ['Bulle ronde', 'M50 0C80 0 100 18 100 42C100 66 80 84 50 84C43 84 37 83 31 81C24 90 15 97 6 100C11 92 13 84 13 73C5 65 0 54 0 42C0 18 20 0 50 0Z', { ratio: 1.15, mask: 1 }],
  bubblePill: ['Bulle de message', 'M20 0H80C107 0 107 82 80 82H34L8 100L15 82C-6 76 -6 0 20 0Z', { ratio: 1.9 }],
  thought: ['Bulle de pensée', `${polar(52, 38, 32, (a, i) => (i % 4 < 2 ? 36 : 41))}${ci(24, 84, 8)}${ci(9, 95, 5)}`, { ratio: 1.15 }],
  shout: ['Bulle d’action', 'M50 0L60 18L80 6L78 25L100 28L86 43L98 60L78 62L80 82L62 74L40 100L42 78L22 86L24 66L2 64L16 48L0 32L22 28L18 10L38 20Z', { ratio: 1.3 }],
  boltShape: ['Éclair', pg(60, 0, 10, 56, 44, 56, 34, 100, 90, 40, 54, 40), { ratio: 0.72 }],
  pinShape: ['Repère', `M50 100C36 76 5 62 5 38C5 16 25 0 50 0C75 0 95 16 95 38C95 62 64 76 50 100Z${ci(50, 37, 17, 14, true)}`, { ratio: 0.8 }],
  puzzle: ['Pièce de puzzle', 'M0 20H32C26 4 36 0 42 0C48 0 58 4 52 20H82V48C98 42 100 52 100 58C100 64 98 74 82 68V100H0V68C16 74 18 64 18 58C18 52 16 42 0 48Z', { mask: 1 }],
  xShape: ['Croix en X', 'M20 0L50 30L80 0L100 20L70 50L100 80L80 100L50 70L20 100L0 80L30 50L0 20Z'],
  hourglass: ['Sablier', 'M0 0H100C100 30 64 38 58 50C64 62 100 70 100 100H0C0 70 36 62 42 50C36 38 0 30 0 0Z', { ratio: 0.8 }],
  waveBlock: ['Bloc vague', 'M0 22C17 0 33 0 50 22C67 44 83 44 100 22V100H0Z', { ratio: 2.4, mask: 1 }],
  hills: ['Collines', 'M0 60C14 20 32 20 46 52C56 6 82 -6 100 44V100H0Z', { ratio: 2.4 }],
  stairsShape: ['Marches', pg(0, 75, 25, 75, 25, 50, 50, 50, 50, 25, 75, 25, 75, 0, 100, 0, 100, 100, 0, 100)],
  tornBlock: ['Papier déchiré', (() => { const top = [4, 0, 6, 2, 7, 1, 5, 0, 6, 3, 1, 6, 0], bot = [97, 100, 94, 99, 93, 98, 95, 100, 94, 97, 100, 94, 98], p = []; top.forEach((y, i) => p.push(i * 100 / 12, y)); bot.forEach((y, i) => p.push(100 - i * 100 / 12, y)); return pg(...p); })(), { ratio: 1.8, mask: 1 }],
  brushBlock: ['Coup de pinceau', 'M2 40C1 28 8 26 6 16C20 12 32 16 48 8C66 2 82 10 96 4C93 14 100 20 96 30C99 42 94 50 98 60C95 72 99 80 92 90C76 88 60 98 42 92C28 96 14 90 3 94C8 84 1 78 5 66C1 56 6 50 2 40Z', { ratio: 2.6, mask: 1 }],
  arrowUp: ['Flèche haut', pg(50, 0, 100, 42, 70, 42, 70, 100, 30, 100, 30, 42, 0, 42)],
  arrowDown: ['Flèche bas', pg(50, 100, 0, 58, 30, 58, 30, 0, 70, 0, 70, 58, 100, 58)],
  arrowDouble: ['Double flèche', pg(0, 50, 26, 0, 26, 30, 74, 30, 74, 0, 100, 50, 74, 100, 74, 70, 26, 70, 26, 100), { ratio: 1.9 }],
  arrowTurn: ['Flèche tournante', 'M0 100V56C0 26 20 16 44 16H62V0L100 30L62 60V44H46C34 44 28 48 28 60V100Z', { ratio: 1.15 }],
  arrowBold: ['Flèche rapide', pg(0, 0, 44, 0, 100, 50, 44, 100, 0, 100, 40, 50), { ratio: 1.3 }],
  chevrons: ['Triple chevron', pg(0, 0, 14, 0, 40, 50, 14, 100, 0, 100, 26, 50) + pg(30, 0, 44, 0, 70, 50, 44, 100, 30, 100, 56, 50) + pg(60, 0, 74, 0, 100, 50, 74, 100, 60, 100, 86, 50), { ratio: 1.5 }],
  // ---------- traits ----------
  waveLine: ['Ligne ondulée', wave(8, 25), { line: 1, h: 0.09 }],
  zigLine: ['Ligne en zigzag', 'M0 100' + Array.from({ length: 10 }, (_, i) => `L${(i + 1) * 10} ${i % 2 ? 100 : 0}`).join(''), { line: 1, h: 0.07 }],
  arcLine: ['Arc', 'M0 100C20 -33 80 -33 100 100', { line: 1, h: 0.3 }],
  arcArrow: ['Flèche courbe', 'M0 100C10 10 60 -10 98 62M98 62L98 24M98 62L74 48', { line: 1, h: 0.4 }],
  loopArrow: ['Flèche à boucle', 'M0 70C28 104 66 88 60 44C56 12 32 20 38 48C46 88 82 70 98 24M98 24L80 34M98 24L99 48', { line: 1, h: 0.45 }],
  twoArrow: ['Ligne à deux flèches', 'M0 50H100M6 0L0 50L6 100M94 0L100 50L94 100', { line: 1, h: 0.08 }],
  dotLine: ['Ligne de points', 'M0 50H100', { line: 1, h: 0.03, dash: 'dot' }],
  doubleLine: ['Double ligne', 'M0 0H100M0 100H100', { line: 1, h: 0.05 }],
  pulseLine: ['Battement', 'M0 56H30L37 34L44 56L51 0L59 100L66 56H100', { line: 1, h: 0.3 }],
  spiralLine: ['Spirale', spiral(), { line: 1, h: 1, w: 0.3 }],
  scribbleLine: ['Gribouillis', 'M0 60C12 -10 20 -10 14 70C10 120 34 -40 30 40C28 110 50 -30 48 40C46 110 68 -20 66 44C64 104 84 0 82 50C82 82 94 70 100 40', { line: 1, h: 0.22 }],
  bracketLine: ['Crochet', 'M100 0H0V100H100', { line: 1, h: 2.4, w: 0.12 }],
  braceLine: ['Accolade', 'M100 0C30 0 70 50 0 50C70 50 30 100 100 100', { line: 1, h: 4, w: 0.08 }],
  cornersLine: ['Coins de visée', 'M0 24V0H24M76 0H100V24M100 76V100H76M24 100H0V76', { line: 1, h: 1, w: 0.4 }],
};
export const MORE_SHAPES = Object.fromEntries(Object.entries(LIST).map(([id, [name, d, o = {}]]) => [id, { name, d, ratio: 1, ...o }]));
/** Tracé d'une forme de cette collection dans une boîte w × h, ou null. */
export function morePath(id, w, h) {
  const s = Object.hasOwn(MORE_SHAPES, id) ? MORE_SHAPES[id] : null;
  if (!s) return null;
  const X = (v) => v * w / 100, Y = (v) => v * h / 100;
  let x = 0, y = 0;
  return parse(s.d).map((c) => {
    let out = [c[0], ...c.slice(1).map((v, i) => (i % 2 ? Y(v) : X(v)))];
    // courbe quadratique -> cubique : les moteurs de rendu ne lisent que M, L, C et Z
    if (c[0] === 'Q') out = ['C', X(x + (c[1] - x) * 2 / 3), Y(y + (c[2] - y) * 2 / 3), X(c[3] + (c[1] - c[3]) * 2 / 3), Y(c[4] + (c[2] - c[4]) * 2 / 3), X(c[3]), Y(c[4])];
    if (c.length > 2) { x = c.at(-2); y = c.at(-1); }
    return out;
  });
}
