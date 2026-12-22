// Objets 3D : icônes épaisses, solides de révolution, matières (verre, chrome, pâte à modeler).
import { make, ci, re, pg, st, sm, polar, scallop, heartD, tone, mix, alpha, inkOn } from './artKit.js';

const W = '#ffffff';
const BOLT = 'M58 8L22 54H45L36 92L78 42H54L64 8Z';
const glyph = (name, text, c, size = 92) => make(name, 1, [c], (k, [a]) => {
  k.floor(52, 92, 32);
  const g = k.ctx;
  for (let i = 16; i > 0; i--) k.at(3.4 * i / 16, 6 * i / 16, 0, 1, () => k.t(text, 48, 46, size, mix(tone(a, -0.42), tone(a, -0.62), i / 16), 84, 800, mix(tone(a, -0.42), tone(a, -0.62), i / 16), 3));
  k.t(text, 48, 46, size, null, 84, 800, tone(a, 0.45), 3);
  k.t(text, 48, 46, size, k.l(0, -40, 0, 30, tone(a, 0.4), a, tone(a, -0.12)), 84, 800);
  g.globalAlpha = 1;
});
/** Icône posée sur une tuile arrondie façon application. */
const tile = (name, c, draw) => make(name, 1, [c, W], (k, [a, b]) => {
  k.floor(52, 94, 38, 0.32);
  k.ex(re(9, 7, 80, 80, 23), a, { box: [9, 7, 80, 80], dx: 2.5, dy: 6.5 });
  k.at(1.2, 2.2, 0, 1, () => k.a(0.26, () => draw(k, tone(a, -0.6), a)));
  draw(k, b, a);
});

export const THREE_D = {
  // ---------- icônes épaisses ----------
  chat3d: make('Bulle de message 3D', 1, ['#4f7cff', W], (k, [a, b]) => {
    k.floor(50, 93, 32);
    k.ex('M26 14H74C84 14 90 21 90 31V54C90 64 84 71 74 71H50L32 86C30 88 27 86 27 84V71H26C16 71 10 64 10 54V31C10 21 16 14 26 14Z', a, { box: [10, 14, 80, 60] });
    for (const x of [31, 50, 69]) k.ball(x, 43, 6, b);
  }),
  like3d: make('Pouce levé 3D', 1, ['#3b82f6', '#ffcf8b'], (k, [a, b]) => {
    k.floor(52, 93, 32);
    k.ex(re(10, 42, 20, 42, 6), a, { box: [10, 42, 20, 42] });
    k.ex('M34 47C44 41 47 28 48 18C49 10 60 9 63 18C66 27 63 36 61 41H81C89 41 91 50 85 54C90 57 89 65 83 67C86 71 84 78 78 79C79 84 75 87 69 87H46C41 87 38 84 34 82Z', b, { box: [34, 10, 56, 78] });
    for (const [x, y] of [[84, 54], [82, 67], [77, 79]]) k.s(`M${x} ${y}H${x - 15}`, tone(b, -0.3), 1.6);
  }),
  bell3d: make('Cloche 3D', 1, ['#ffc531', '#ff5a4f'], (k, [a, b]) => {
    k.floor(50, 93, 30);
    k.ball(50, 81, 8, tone(a, -0.18));
    k.tube('M43 17C43 8 57 8 57 17', a, 5);
    k.lathe(50, [[9, 17], [22, 29], [25, 52], [32, 66], [36, 73]], a, { flat: 0.18, top: false });
    k.p('M14 73C14 82 86 82 86 73C86 69 14 69 14 73Z', k.l(14, 0, 86, 0, tone(a, -0.1), tone(a, 0.5), a, tone(a, -0.35)));
    k.ball(76, 24, 12, b); k.t('1', 76, 24.5, 15, W);
  }),
  lock3d: make('Cadenas 3D', 1, ['#ffb52e', '#c9cedb'], (k, [a, b]) => {
    k.floor(52, 94, 30);
    k.tube('M31 46V30C31 8 67 8 67 30V46', b, 10);
    k.ex(re(17, 42, 64, 46, 12), a, { box: [17, 42, 64, 46] });
    k.p(`${ci(49, 60, 6.5)}M45.5 63H52.5L55 77H43Z`, tone(a, -0.62));
  }),
  key3d: make('Clé 3D', 1, ['#f5b942'], (k, [a]) => {
    k.floor(50, 90, 34);
    k.at(50, 48, -38, 1, () => k.ex(`M-6 -6H40C43 -6 44 -4 44 -1V16C44 19 36 19 36 16V8H29V13C29 16 21 16 21 13V6H-6C-10 15 -19 20 -28 20C-54 18 -54 -20 -28 -20C-19 -20 -10 -15 -6 -6Z${ci(-29, 0, 9, 9, false)}`, a, { box: [-48, -20, 92, 40], dx: 1, dy: 6.5 }));
    k.at(50, 48, -38, 1, () => k.c(-29, 0, 8.5, tone(a, -0.6)));
  }),
  search3d: make('Loupe 3D', 1, ['#7c5cff', '#bfe6ff'], (k, [a, b]) => {
    k.floor(54, 93, 30);
    k.tube('M62 61L82 82', '#ff9f43', 13);
    k.c(42, 41, 25, k.g(34, 32, 38, alpha(W, 0.95), alpha(b, 0.75), alpha(tone(b, -0.25), 0.8)));
    k.tube(ci(42, 41, 27), a, 9);
    k.s('M25 38C26 30 31 25 38 23', W, 4);
  }),
  gear3d: make('Engrenage 3D', 1, ['#8d96ad', '#ffc531'], (k, [a, b]) => {
    k.floor(52, 94, 32);
    let d = 'M';
    for (let i = 0; i < 9; i++) for (const [o, r] of [[-0.21, 31], [-0.13, 41], [0.13, 41], [0.21, 31]]) { const q = i * 2 * Math.PI / 9 + o - 1.57; d += `${d.length > 1 ? 'L' : ''}${(48 + Math.cos(q) * r).toFixed(2)} ${(45 + Math.sin(q) * r).toFixed(2)}`; }
    k.ex(d + 'Z', a, { box: [8, 5, 80, 80] });
    k.c(49, 46, 18, tone(a, -0.5)); k.ex(ci(48, 45, 14), b, { box: [34, 31, 28, 28], dx: 1, dy: 2 });
  }),
  play3d: tile('Bouton lecture 3D', '#ff3b5c', (k, b) => k.p('M39 28C39 24 43 22 46 24L68 42C71 44 71 49 68 51L46 69C43 71 39 69 39 65Z', b)),
  camera3d: make('Appareil photo 3D', 1.15, ['#ff7eb6', '#2c2a4a'], (k, [a, b]) => {
    k.floor(50, 82, 38);
    k.ex(re(34, 9, 30, 16, 6), tone(a, -0.12), { box: [34, 9, 30, 16], dy: 2 });
    k.ex(re(8, 19, 82, 54, 13), a, { box: [8, 19, 82, 54] });
    k.r(8.5, 36, 81, 13, 0, alpha(W, 0.24));
    k.ex(ci(49, 47, 21), W, { box: [28, 26, 42, 42], dx: 1.5, dy: 2.5 });
    k.c(49, 47, 15.5, k.g(43, 40, 26, '#7a86ff', b, '#0b0a18')); k.c(49, 47, 7, '#0b0a18'); k.c(43.5, 41, 3.6, 'rgba(255,255,255,0.85)');
    k.ball(80, 28, 4, '#fff27a');
  }),
  calendar3d: make('Calendrier 3D', 1, ['#ff5a5f', W], (k, [a, b]) => {
    k.floor(52, 94, 34);
    k.ex(re(12, 16, 74, 70, 13), b, { box: [12, 16, 74, 70], side: '#b9b5cc', gloss: 0 });
    k.clip(re(12, 16, 74, 70, 13), () => k.r(12, 16, 74, 22, 0, k.l(12, 16, 60, 40, tone(a, 0.2), a)));
    for (const x of [31, 67]) k.tube(`M${x} 10V22`, '#5d6079', 6);
    for (let i = 0; i < 12; i++) k.r(21 + (i % 4) * 15.4, 45 + Math.floor(i / 4) * 12.6, 10.5, 8.6, 2.6, i === 6 ? a : '#dcd9ea');
  }),
  folder3d: make('Dossier 3D', 1.15, ['#ffb938', W], (k, [a, b]) => {
    k.floor(50, 82, 38);
    k.ex('M10 22C10 16 14 13 19 13H36L44 21H80C86 21 89 25 89 30V64H10Z', tone(a, -0.16), { box: [10, 13, 80, 50], dy: 4 });
    k.at(48, 36, -3, 1, () => { k.r(-32, -14, 64, 40, 4, tone(b, -0.06)); for (let i = 0; i < 3; i++) k.r(-25, -8 + i * 6, i === 2 ? 30 : 48, 2.6, 1.3, '#cfcbe0'); });
    k.ex('M7 38C7 34 10 31 14 31H86C90 31 93 34 92 38L88 68C87 73 84 76 79 76H20C15 76 12 73 11 68Z', a, { box: [7, 31, 86, 45], dx: 1.5, dy: 4 });
  }),
  mail3d: make('Enveloppe 3D', 1.25, ['#5b8cff', W], (k, [a, b]) => {
    k.floor(50, 75, 40);
    k.ex(re(8, 12, 82, 54, 9), a, { box: [8, 12, 82, 54] });
    k.p('M9 60L38 39H60L89 60C88 64 85 66 81 66H17C13 66 10 64 9 60Z', tone(a, -0.12));
    k.ex('M10 17C12 13 15 12 18 12H80C83 12 86 13 88 17L54 43C51 45 47 45 44 43Z', tone(a, 0.3), { box: [10, 12, 78, 34], dx: 0, dy: 2.2 });
    k.ball(85, 13, 9.5, '#ff4d5e'); k.t('3', 85, 13.4, 12, b);
  }),
  gift3d: make('Cadeau 3D', 1, ['#ff5c8d', '#ffd54a'], (k, [a, b]) => {
    k.floor(50, 93, 36);
    k.p('M14 44L50 56V93L14 79Z', k.l(14, 0, 50, 0, a, tone(a, -0.12))); k.p('M86 44L50 56V93L86 79Z', k.l(50, 0, 86, 0, tone(a, -0.3), tone(a, -0.42)));
    k.p('M27 48.5L37 52V88L27 84Z', b); k.p('M73 48.5L63 52V88L73 84Z', tone(b, -0.28));
    k.p('M9 34L50 47V59L9 45Z', k.l(9, 0, 50, 0, tone(a, 0.18), a)); k.p('M91 34L50 47V59L91 45Z', tone(a, -0.26)); k.p('M9 34L50 22L91 34L50 47Z', k.l(9, 22, 91, 47, tone(a, 0.55), tone(a, 0.2)));
    k.p('M24 29.6L35 26.4L76 38.8L65 42.3Z', b); k.p('M76 29.6L65 26.4L24 38.8L35 42.3Z', tone(b, 0.2));
    k.p('M23 38.5L36 42.6V54L23 49.8Z', b); k.p('M77 38.5L64 42.6V54L77 49.8Z', tone(b, -0.25));
    k.tube('M50 32C38 30 26 22 31 14C37 6 48 18 50 32', b, 6); k.tube('M50 32C62 30 74 22 69 14C63 6 52 18 50 32', b, 6); k.ball(50, 32, 5.5, b);
  }),
  bag3d: make('Sac shopping 3D', 1, ['#7c5cff', W], (k, [a, b]) => {
    k.floor(52, 94, 32);
    k.tube('M34 38V26C34 8 63 8 63 26V38', tone(a, 0.4), 5);
    k.ex('M20 30H77C80 30 82 32 82 35L87 80C87 85 84 88 79 88H18C13 88 10 85 10 80L15 35C15 32 17 30 20 30Z', a, { box: [10, 30, 77, 58] });
    k.s('M34 44C36 62 61 62 63 44', b, 5); k.c(34, 43, 3, tone(a, -0.5)); k.c(63, 43, 3, tone(a, -0.5));
  }),
  cart3d: make('Chariot 3D', 1, ['#22b573', '#3a3d55'], (k, [a, b]) => {
    k.floor(54, 93, 32);
    k.tube('M7 17H18C21 17 22 19 23 22L34 64C35 67 37 68 40 68H78', b, 6);
    k.ex('M24 27H84C88 27 90 30 89 34L83 54C82 57 80 59 77 59H37C34 59 32 57 31 54Z', a, { box: [24, 27, 66, 32], dy: 4 });
    for (const x of [41, 54, 67]) k.s(`M${x} 34L${x + 1.5} 51`, alpha(W, 0.75), 3.4);
    for (const x of [43, 73]) { k.ball(x, 81, 8, b); k.c(x, 81, 3, W); }
  }),
  trophy3d: make('Trophée 3D', 1, ['#ffc233', '#5b4bd6'], (k, [a, b]) => {
    k.floor(50, 94, 28);
    k.tube('M28 22C10 18 10 46 33 47', a, 6); k.tube('M72 22C90 18 90 46 67 47', a, 6);
    k.lathe(50, [[24, 14], [24, 30], [16, 48], [5, 57], [5, 68], [15, 74]], a, { flat: 0.2, topColor: tone(a, -0.4), metal: true });
    k.lathe(50, [[21, 76], [23, 90]], b, { flat: 0.16, smooth: false });
    k.p(st(50, 33, 10, 0.46), alpha(W, 0.92));
  }),
  medal3d: make('Médaille 3D', 1, ['#ffc233', '#ef4460'], (k, [a, b]) => {
    k.floor(50, 95, 24);
    k.p('M24 6H42L58 44L44 50Z', b); k.p('M76 6H58L42 44L56 50Z', tone(b, -0.28));
    k.ex(scallop(49, 63, 27, 16, 0.05), a, { box: [22, 36, 54, 54], dx: 2, dy: 4 });
    k.s(ci(49, 63, 20), tone(a, -0.3), 1.6); k.t('1', 49, 63.5, 27, tone(a, -0.55));
  }),
  target3d: make('Cible 3D', 1, ['#ff4757', '#ffc233'], (k, [a, b]) => {
    k.floor(50, 95, 32);
    k.ex(ci(46, 52, 38), W, { box: [8, 14, 76, 76], side: '#b8b3cb', gloss: 0 });
    k.c(46, 52, 31, a); k.c(46, 52, 22, W); k.c(46, 52, 13.5, a); k.c(46, 52, 5.5, W);
    k.tube('M46 52L76 22', '#5b4a3a', 4.6); k.p('M72 26L74 11L85 4L85 15L96 16L88 27Z', b); k.p('M74 26L85 15L96 16L88 27Z', tone(b, -0.25));
  }),
  rocket3d: make('Fusée 3D', 1, ['#f4f3fb', '#ff4d6d'], (k, [a, b]) => {
    k.at(50, 48, 38, 1, () => {
      k.p('M-9 32C-12 46 -4 52 0 62C4 52 12 46 9 32Z', k.l(0, 30, 0, 62, '#fff3a0', '#ffb02e', '#ff5a2e'));
      k.p('M-13 10C-26 16 -27 28 -26 38L-11 30Z', k.l(-26, 0, -8, 0, tone(b, 0.2), tone(b, -0.3))); k.p('M13 10C26 16 27 28 26 38L11 30Z', tone(b, -0.38));
      k.p('M0 -46C18 -30 20 6 11 33H-11C-20 6 -18 -30 0 -46Z', k.l(-17, 0, 17, 0, [0, tone(a, -0.18)], [0.3, W], [0.6, a], [1, tone(a, -0.45)]));
      k.p('M0 -46C7 -40 12 -31 14 -22H-14C-12 -31 -7 -40 0 -46Z', k.l(-14, 0, 14, 0, tone(b, 0.1), tone(b, 0.35), tone(b, -0.4)));
      k.c(0, -6, 9, tone(a, -0.4)); k.c(0, -6, 6.6, k.g(-3, -9, 11, '#d5f3ff', '#4aa8ff', '#1f3f9e'));
      k.r(-12, 27, 24, 6, 2, tone(b, -0.1));
    });
  }),
  crown3d: make('Couronne 3D', 1.1, ['#ffc233', '#ef4460'], (k, [a, b]) => {
    k.floor(50, 84, 34);
    k.ex('M12 26L30 46L49 14L68 46L86 26L79 73H19Z', a, { box: [12, 14, 74, 60] });
    k.p('M20 62H78L77 73H21Z', tone(a, -0.24));
    for (const [x, y] of [[12, 24], [49, 12], [86, 24]]) k.ball(x, y, 5.4, b);
    for (const x of [33, 49, 65]) k.ball(x, 67.5, 3.4, x === 49 ? '#4fc3ff' : b);
  }),
  idea3d: make('Ampoule 3D', 1, ['#ffd23e', '#8d96ad'], (k, [a, b]) => {
    k.c(50, 42, 46, k.g(50, 42, 46, alpha(a, 0.4), alpha(a, 0)));
    k.lathe(50, [[11, 72], [11, 85], [6, 90]], b, { metal: true, top: false });
    k.p('M50 12C30 12 19 26 21 42C23 55 35 60 37 72H63C65 60 77 55 79 42C81 26 70 12 50 12Z', k.g(40, 30, 56, '#fffbe0', tone(a, 0.25), a, tone(a, -0.35)));
    k.s('M41 70L44 47L50 53L56 47L59 70', tone(a, -0.5), 2.4); k.s('M29 40C29 30 35 23 43 21', 'rgba(255,255,255,0.9)', 4.4);
    k.s('M40 78H60M41 84H59', tone(b, -0.5), 1.6);
  }),
  megaphone3d: make('Mégaphone 3D', 1.05, ['#ff5a7a', W], (k, [a, b]) => {
    k.floor(46, 89, 28);
    k.at(48, 46, -14, 1, () => {
      k.ex('M-20 12L-12 34C-11 38 -3 38 -2 34L-6 12Z', tone(a, -0.2), { box: [-20, 12, 18, 24], dx: 1.5, dy: 2 });
      k.p('M-28 -13C-37 -13 -37 13 -28 13H-8V-13Z', k.l(0, -13, 0, 13, tone(b, 0), tone(b, -0.05), '#aeb2c9'));
      k.p('M-9 -13C6 -14 20 -22 30 -34V34C20 22 6 14 -9 13Z', k.l(0, -34, 0, 34, tone(a, 0.38), a, tone(a, -0.42)));
      k.c(30, 0, 9, tone(a, -0.45), 34.5); k.c(31, 0, 6.6, k.l(25, -30, 36, 30, tone(a, -0.7), tone(a, -0.25)), 29); k.ball(31, 0, 6, b);
    });
    k.s('M88 22L96 16M91 36H99M88 50L96 55', a, 4);
  }),
  note3d: make('Note de musique 3D', 1, ['#a855f7'], (k, [a]) => {
    k.floor(50, 94, 30);
    k.ex('M35 22L82 11V61H72V31L45 37V73H35Z', a, { box: [35, 11, 47, 62] });
    k.at(31, 74, -20, 1, () => k.ex(ci(0, 0, 15, 11.5), a, { box: [-15, -12, 30, 24] })); k.at(68, 63, -20, 1, () => k.ex(ci(0, 0, 15, 11.5), a, { box: [-15, -12, 30, 24] }));
  }),
  gamepad3d: make('Manette 3D', 1.3, ['#5b6bff', W], (k, [a, b]) => {
    k.floor(50, 71, 40);
    k.ex('M28 14H71C86 14 92 30 93 48C94 63 80 66 72 56L66 49H33L27 56C19 66 5 63 6 48C7 30 13 14 28 14Z', a, { box: [6, 14, 87, 50] });
    k.p('M25 23H32V29H38V36H32V42H25V36H19V29H25Z', b);
    for (const [x, y, c] of [[70, 24, '#ffd23e'], [70, 41, '#4ade80'], [61.5, 32.5, '#ff5a7a'], [78.5, 32.5, '#5ee7ff']]) k.ball(x, y, 4.3, c);
    for (const x of [44, 54]) k.r(x - 3.5, 21, 7, 3, 1.5, alpha(W, 0.75));
  }),
  headphones3d: make('Casque audio 3D', 1, ['#ff8a3d', '#2c2a4a'], (k, [a, b]) => {
    k.floor(50, 94, 34);
    k.tube('M17 58V48C17 4 83 4 83 48V58', b, 9);
    for (const s of [1, -1]) k.at(s > 0 ? 20 : 80, 64, 0, [s, 1], () => { k.ex(re(-4, -21, 19, 43, 9), tone(b, 0.12), { box: [-4, -21, 19, 43], dx: 0, dy: 3 }); k.ex(re(-13, -19, 16, 40, 8), a, { box: [-13, -19, 16, 40], dx: 0, dy: 4 }); });
  }),
  card3d: make('Carte bancaire 3D', 1.3, ['#6d4bff', '#ff7eb6'], (k, [a, b]) => {
    k.floor(50, 69, 38);
    k.at(48, 33, -10, 1, () => {
      const d = re(-40, -25, 80, 50, 6);
      k.ex(d, a, { box: [-40, -25, 80, 50], dx: 1, dy: 4, face: k.l(-40, -25, 40, 25, tone(a, 0.12), a, b), gloss: 0.16 });
      k.r(-32, -9, 13, 10, 2.5, k.l(-32, -9, -19, 1, '#fff0b8', '#d9a53a')); k.s('M-32 -4H-19M-25.5 -9V1', '#a8782a', 0.8);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.c(-30 + i * 14 + j * 2.7, 9, 0.95, W);
      k.c(24, 15, 6, '#ff4d5e'); k.a(0.85, () => k.c(31, 15, 6, '#ffbe3d')); k.r(-32, 15, 25, 2.6, 1.3, alpha(W, 0.7));
    });
  }),
  coins3d: make('Piles de pièces 3D', 1, ['#ffc233'], (k, [a]) => {
    k.floor(50, 92, 40);
    for (const [x, n] of [[27, 3], [72, 5], [49, 8]]) for (let i = 0; i < n; i++) { const y = (x === 49 ? 88 : 84) - i * 7.6; k.lathe(x + (i % 2 ? 0.8 : -0.6), [[17, y - 6], [17, y]], a, { flat: 0.3, smooth: false, metal: true }); if (i === n - 1) k.s(ci(x + (i % 2 ? 0.8 : -0.6), y - 6, 12, 3.5), tone(a, -0.35), 1.2); }
  }),
  chart3d: make('Histogramme 3D', 1, ['#6d5bff', '#ff7eb6', '#35d0ba'], (k, c) => {
    k.floor(52, 92, 42);
    [[12, 32, 2], [34, 50, 1], [56, 70, 0]].forEach(([x, h, i]) => {
      const a = c[i], y = 88 - h;
      k.p(pg(x + 19, y, x + 27, y - 6, x + 27, 82, x + 19, 88), tone(a, -0.38)); k.p(pg(x, y, x + 8, y - 6, x + 27, y - 6, x + 19, y), tone(a, 0.5));
      k.r(x, y, 19, h, 0, k.l(0, y, 0, 88, tone(a, 0.2), a));
    });
    k.tube('M10 40C26 38 40 22 62 10', '#ffc233', 4.4); k.p('M57 3L74 4L65 18Z', '#ffc233');
  }),
  pie3d: make('Camembert 3D', 1.15, ['#6d5bff', '#ff7eb6', '#ffc233'], (k, c) => {
    k.floor(50, 80, 40);
    const seg = (a0, a1, col, ox = 0, oy = 0) => {
      const P = [], n = 28;
      for (let i = 0; i <= n; i++) { const q = a0 + (a1 - a0) * i / n; P.push([48 + ox + Math.cos(q) * 38, 38 + oy + Math.sin(q) * 25]); }
      const top = `M${48 + ox} ${38 + oy}` + P.map((p) => `L${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('') + 'Z';
      for (let i = 13; i > 0; i--) k.at(0, i, 0, 1, () => k.p(top, mix(tone(col, -0.36), tone(col, -0.55), i / 13)));
      k.p(top, k.l(10, 13, 80, 63, tone(col, 0.35), col));
    };
    seg(-1.9, 0.35, c[1]); seg(1.75, 4.383, c[0]); seg(0.35, 1.75, c[2], 4, 5);
  }),
  pin3d: make('Repère de carte 3D', 1, ['#ff4757'], (k, [a]) => {
    k.floor(50, 92, 18, 0.4);
    k.ex('M49 90C38 70 20 56 20 35C20 17 33 5 49 5C65 5 78 17 78 35C78 56 60 70 49 90Z', a, { box: [20, 5, 58, 84], dx: 2.5, dy: 3 });
    k.c(50, 36, 12.5, tone(a, -0.5)); k.ball(49, 35, 12, W);
  }),
  weather3d: make('Météo 3D', 1.15, ['#ffc233', W], (k, [a, b]) => {
    k.floor(52, 82, 34);
    for (let i = 0; i < 9; i++) k.at(37, 32, i * 40, 1, () => k.r(-2.4, -31, 4.8, 9, 2.4, a));
    k.ball(37, 32, 19, a);
    const d = 'M30 74C14 74 13 54 28 52C29 36 52 32 58 45C70 38 84 46 81 58C94 60 92 74 80 74Z';
    k.ex(d, b, { box: [16, 36, 76, 38], side: '#aeb9dd', dx: 1, dy: 4, gloss: 0, face: k.l(0, 38, 0, 74, W, '#dfe8ff') });
  }),
  planet3d: make('Planète 3D', 1.1, ['#ff8f5a', '#ffd9a0'], (k, [a, b]) => {
    k.at(50, 45, -18, 1, () => {
      k.tube('M-43 0C-43 -12 43 -12 43 0', b, 5); k.ball(0, 0, 27, a);
      k.clip(ci(0, 0, 27), () => { for (const [y, w] of [[-13, 4], [-3, 7], [12, 5]]) k.s(`M-30 ${y}C-10 ${y + 7} 10 ${y + 7} 30 ${y}`, alpha(tone(a, -0.45), 0.34), w); });
      k.tube('M-43 0C-43 14 43 14 43 0', b, 5);
    });
    for (const [x, y, r] of [[13, 16, 2], [86, 78, 2.4], [82, 12, 1.6], [16, 76, 1.5]]) k.p(st(x, y, r * 2.2, 0.3, 4), '#ffd23e');
  }),
  balloon3d: make('Ballon 3D', 0.72, ['#ff5c8d'], (k, [a], H) => {
    k.s('M50 92C40 106 62 116 50 134', tone(a, -0.3), 1.6);
    k.p('M50 88L42 98H58Z', tone(a, -0.3));
    const d = 'M50 6C76 6 88 26 86 48C84 70 64 88 50 92C36 88 16 70 14 48C12 26 24 6 50 6Z';
    k.p(d, k.g(36, 28, 78, tone(a, 0.7), tone(a, 0.16), a, tone(a, -0.5))); k.at(32, 30, 28, 1, () => k.c(0, 0, 6, 'rgba(255,255,255,0.8)', 14));
  }),
  balloonHeart3d: make('Ballon cœur 3D', 0.86, ['#ff3b5c'], (k, [a]) => {
    k.s('M50 78C42 90 60 100 50 114', tone(a, -0.3), 1.6); k.p('M50 74L43 84H57Z', tone(a, -0.3));
    const d = heartD(8, 6, 84, 74);
    k.p(d, k.g(32, 26, 76, tone(a, 0.75), tone(a, 0.15), a, tone(a, -0.55))); k.at(27, 25, 38, 1, () => k.c(0, 0, 5, 'rgba(255,255,255,0.85)', 11));
    k.s('M50 27C50 38 50 52 50 72', alpha(tone(a, -0.5), 0.25), 2);
  }),
  dice3d: make('Dé 3D', 1, ['#ff4757', W], (k, [a, b]) => {
    k.floor(50, 95, 34);
    k.p('M50 8L87 27Q90 29 87 31L52 50Q50 51 48 50L13 31Q10 29 13 27Z', k.l(10, 8, 90, 50, tone(a, 0.6), tone(a, 0.22)));
    k.p('M11 32L49 52V90Q49 93 46 92L14 75Q11 73 11 70Z', k.l(11, 32, 49, 92, tone(a, 0.12), a)); k.p('M89 32L51 52V90Q51 93 54 92L86 75Q89 73 89 70Z', k.l(51, 40, 89, 80, tone(a, -0.28), tone(a, -0.45)));
    k.c(50, 29, 8, b, 4.4);
    for (const [x, y] of [[20, 45], [40, 79], [30, 62]]) k.at(x, y, 0, [0.8, 1], () => k.c(0, 0, 5, b));
    for (const [x, y] of [[60, 58], [80, 47], [60, 79], [80, 68]]) k.at(x, y, 0, [0.8, 1], () => k.c(0, 0, 4.8, tone(b, -0.12)));
  }),
  pawn3d: make('Pion 3D', 0.72, ['#7c5cff'], (k, [a]) => {
    k.floor(50, 128, 38);
    k.lathe(50, [[36, 112], [37, 125]], a, { flat: 0.18, smooth: false });
    k.lathe(50, [[13, 54], [15, 74], [30, 108]], a, { flat: 0.2 }); k.lathe(50, [[21, 48], [21, 54]], a, { flat: 0.2, smooth: false }); k.ball(50, 29, 21, a);
  }),
  vase3d: make('Vase 3D', 0.72, ['#ffb199'], (k, [a]) => {
    k.floor(50, 129, 30);
    k.lathe(50, [[17, 14], [12, 28], [34, 66], [31, 98], [18, 126]], a, { flat: 0.2, topColor: tone(a, -0.55) }); k.s(ci(50, 14, 17, 3.4), tone(a, 0.4), 1.8);
  }),
  mug3d: make('Tasse 3D', 1.05, ['#35c2a5', '#5a3423'], (k, [a, b]) => {
    k.floor(46, 87, 34);
    k.tube('M68 34C92 28 92 66 66 64', a, 8);
    k.lathe(43, [[29, 24], [29, 60], [25, 82]], a, { flat: 0.24, topColor: tone(a, 0.55) }); k.c(43, 24.4, 25.5, k.l(18, 0, 68, 0, tone(b, 0.15), b), 5.6);
    k.a(0.5, () => { k.s('M34 14C30 9 38 6 34 1', '#c7c3d6', 2.6); k.s('M50 14C46 9 54 6 50 1', '#c7c3d6', 2.6); });
  }),
  can3d: make('Canette 3D', 0.6, ['#ff4757', W], (k, [a, b]) => {
    k.floor(50, 157, 34);
    k.lathe(50, [[30, 12], [38, 24], [38, 140], [31, 152]], a, { flat: 0.18, topColor: '#d7dae6' });
    k.s(ci(50, 12, 28, 5), '#9ea4b8', 1.6); k.c(50, 12.5, 8, '#8a90a6', 2.2);
    k.clip('M12 66C30 76 70 76 88 66V104C70 114 30 114 12 104Z', () => { k.r(10, 60, 80, 60, 0, k.l(12, 0, 88, 0, tone(b, -0.18), b, tone(b, -0.32))); });
    k.p(BOLT.replace(/-?\d+/g, (v) => v), 'rgba(0,0,0,0)'); k.at(50, 91, -8, 0.36, () => k.at(-50, -50, 0, 1, () => k.p(BOLT, a)));
  }),
  bottle3d: make('Flacon 3D', 0.56, ['#8f7bff', '#ffd9a0'], (k, [a, b]) => {
    k.floor(50, 170, 34);
    k.lathe(50, [[13, 12], [13, 36]], b, { flat: 0.2, metal: true, smooth: false }); k.lathe(50, [[10, 36], [10, 46]], tone(a, -0.2), { top: false, smooth: false });
    k.lathe(50, [[10, 46], [34, 62], [35, 150], [31, 166]], a, { flat: 0.17, top: false });
    k.r(24, 86, 52, 46, 3, k.l(24, 0, 76, 0, alpha(W, 0.8), W, alpha(W, 0.72))); k.r(34, 98, 32, 3, 1.5, tone(a, -0.3)); k.r(39, 106, 22, 2.4, 1.2, alpha(tone(a, -0.3), 0.6));
  }),
  podium3d: make('Podium 3D', 1.35, ['#f4c6ff', '#ffd23e'], (k, [a, b]) => {
    k.floor(50, 71, 48, 0.22);
    k.lathe(50, [[44, 56], [44, 68]], a, { flat: 0.2, smooth: false }); k.lathe(50, [[32, 41], [32, 55]], tone(a, 0.12), { flat: 0.2, smooth: false }); k.lathe(50, [[21, 27], [21, 40]], tone(a, 0.24), { flat: 0.2, smooth: false });
    k.ball(50, 13, 11, b);
  }),
  stairs3d: make('Escalier 3D', 1, ['#ff9f5a'], (k, [a]) => {
    k.floor(52, 93, 40);
    for (let i = 3; i >= 0; i--) { const y = 74 - i * 17, x = 8 + i * 15; k.p(pg(x, y, x + 40, y + 13, x + 40, 93 - i * 2, x, 80 - i * 2), i ? tone(a, -0.02) : a); k.p(pg(x, y, x + 15, y - 7, x + 55, y + 6, x + 40, y + 13), tone(a, 0.5)); k.p(pg(x + 40, y + 13, x + 55, y + 6, x + 55, 88, x + 40, 93), tone(a, -0.38)); }
  }),
  arch3d: make('Arche 3D', 0.85, ['#8fb8ff'], (k, [a]) => {
    k.floor(50, 113, 42);
    k.ex('M10 110V48C10 -6 82 -6 82 48V110H62V50C62 22 30 22 30 50V110Z', a, { box: [10, 8, 72, 102], dx: 9, dy: 2, gloss: 0.14 });
  }),
  spring3d: make('Ressort 3D', 0.8, ['#ff5c8d'], (k, [a]) => {
    k.floor(50, 120, 34);
    for (let i = 5; i >= 0; i--) k.tube(`M18 ${20 + i * 17}C18 ${32 + i * 17} 82 ${32 + i * 17} 82 ${20 + i * 17 + 5}`, a, 9.5);
    for (let i = 0; i < 6; i++) k.s(`M18 ${20 + i * 17}C18 ${12 + i * 17} 40 ${9 + i * 17} 52 ${9.5 + i * 17}`, tone(a, -0.42), 7);
    for (let i = 0; i < 6; i++) k.tube(`M18 ${20 + i * 17}C18 ${32 + i * 17} 82 ${32 + i * 17} 82 ${22 + i * 17}`, a, 9.5);
  }),
  knot3d: make('Nœud 3D', 1, ['#7c5cff', '#ff7eb6'], (k, [a, b]) => {
    k.floor(50, 95, 32);
    const P = [], n = 72; for (let i = 0; i < n; i++) { const t = i * 2 * Math.PI / n; P.push([50 + 13.5 * (Math.sin(t) + 2 * Math.sin(2 * t)) * 0.92, 48 + 13.5 * (Math.cos(t) - 2 * Math.cos(2 * t)) * 0.92, -Math.sin(3 * t)]); }
    const seg = P.map((p, i) => [p, P[(i + 1) % n], P[(i + 2) % n]]).map((s, i) => ({ s, z: s[1][2], i })).sort((x, y) => x.z - y.z);
    for (const { s, i } of seg) { const c = mix(a, b, (1 - Math.cos(i * 2 * Math.PI / n)) / 2); k.tube(`M${s[0][0].toFixed(2)} ${s[0][1].toFixed(2)}Q${s[1][0].toFixed(2)} ${s[1][1].toFixed(2)} ${s[2][0].toFixed(2)} ${s[2][1].toFixed(2)}`, c, 13); }
  }),
  prism3d: make('Prisme hexagonal 3D', 1, ['#35d0ba'], (k, [a]) => {
    k.floor(50, 94, 34);
    k.p('M14 32L32 44V88L14 74Z', k.l(14, 0, 32, 0, tone(a, 0.05), tone(a, 0.2))); k.p('M32 44H68V88H32Z', k.l(32, 0, 68, 0, tone(a, 0.1), tone(a, -0.12))); k.p('M68 44L86 32V74L68 88Z', tone(a, -0.42)); k.p('M14 32L32 20H68L86 32L68 44H32Z', k.l(14, 20, 86, 44, tone(a, 0.65), tone(a, 0.25)));
  }),
  crystal3d: make('Cristal 3D', 0.8, ['#8f7bff', '#7ff0ff'], (k, [a, b]) => {
    k.floor(50, 121, 26);
    const T = [50, 6], B = [50, 118], L = [16, 44], R = [84, 44], M = [40, 52], N = [66, 50];
    [[T, L, M, 0.55], [T, M, N, 0.2], [T, N, R, -0.1], [B, L, M, -0.05], [B, M, N, -0.28], [B, N, R, -0.5]].forEach(([p, q, r, v], i) => { const c = tone(mix(a, b, i % 2 ? 0.45 : 0.05), v); k.p(pg(...p, ...q, ...r), c); k.s(pg(...p, ...q, ...r), alpha(W, 0.35), 0.7); });
    k.p(pg(50, 6, 40, 52, 46, 51), alpha(W, 0.5));
  }),
  glass3d: make('Bille de verre 3D', 1, ['#9b8cff', '#ff9ad5'], (k, [a, b]) => {
    k.floor(50, 93, 30, 0.22);
    k.c(50, 47, 40, k.l(18, 12, 82, 84, alpha('#c9f5ff', 0.75), alpha(a, 0.45), alpha(b, 0.7)));
    k.c(50, 47, 40, k.g(50, 47, 40, [0, alpha(W, 0)], [0.72, alpha(W, 0.04)], [0.92, alpha(W, 0.5)], [1, alpha(a, 0.7)]));
    k.at(34, 26, -36, 1, () => k.c(0, 0, 13, k.l(0, -7, 0, 7, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0.1)'), 6.5)); k.s('M70 74C79 67 84 56 83 45', 'rgba(255,255,255,0.75)', 3); k.c(28, 38, 2.6, 'rgba(255,255,255,0.9)');
  }),
  chrome3d: make('Goutte de chrome 3D', 1, ['#c4cbe0'], (k, [a]) => {
    k.floor(50, 93, 32);
    const d = polar(50, 48, 14, (q) => 34 + 6 * Math.sin(q * 2 + 0.6) + 4 * Math.cos(q * 3));
    k.p(d, k.l(20, 10, 70, 90, [0, W], [0.2, tone(a, 0.4)], [0.38, tone(a, -0.62)], [0.46, tone(a, -0.2)], [0.6, W], [0.75, tone(a, 0)], [0.9, tone(a, -0.55)], [1, '#dfe6ff']));
    k.clip(d, () => { k.s('M14 40C34 26 60 60 92 34', 'rgba(255,255,255,0.75)', 5); k.s('M10 62C34 50 58 86 94 58', alpha(tone(a, -0.7), 0.5), 4); }); k.bevel(d, 3, 0.8, 0.4);
  }),
  starChrome: make('Étoile chromée', 1, ['#d7c6ff'], (k, [a]) => {
    k.floor(50, 94, 26);
    const d = 'M50 4C53 34 66 46 96 49C66 52 53 64 50 94C47 64 34 52 4 49C34 46 47 34 50 4Z';
    k.ex(d, a, { box: [4, 4, 92, 90], dx: 2, dy: 3, w: 2.4, gloss: 0, face: k.l(10, 8, 84, 90, [0, W], [0.24, tone(a, 0.2)], [0.42, tone(a, -0.6)], [0.5, tone(a, 0)], [0.62, W], [0.8, a], [1, tone(a, -0.4)]) });
  }),
  smile3d: make('Sourire 3D', 1, ['#ffcb2e'], (k, [a]) => {
    k.floor(50, 95, 32);
    k.ball(50, 48, 42, a, { shine: false }); k.at(33, 20, -30, 1, () => k.c(0, 0, 13, k.l(0, -6, 0, 6, 'rgba(255,255,255,0.8)', 'rgba(255,255,255,0)'), 6));
    k.c(36, 42, 5.4, '#3a2410', 8); k.c(64, 42, 5.4, '#3a2410', 8); k.c(34.6, 38.6, 1.8, W); k.c(62.6, 38.6, 1.8, W);
    k.p('M27 57C32 82 68 82 73 57C60 63 40 63 27 57Z', '#5e1f1a'); k.clip('M27 57C32 82 68 82 73 57C60 63 40 63 27 57Z', () => k.c(50, 80, 14, '#ff6b7f', 9)); k.c(22, 56, 6, 'rgba(255,110,90,0.42)', 4); k.c(78, 56, 6, 'rgba(255,110,90,0.42)', 4);
  }),
  flower3d: make('Fleur gonflée 3D', 1, ['#ff8fc7', '#ffd23e'], (k, [a, b]) => {
    k.floor(50, 95, 32);
    for (let i = 0; i < 6; i++) { const q = i * Math.PI / 3 - 0.5; k.ball(50 + Math.cos(q) * 25, 47 + Math.sin(q) * 25, 17.5, a); }
    k.ball(50, 47, 15, b); k.c(45, 45, 1.8, '#5a3a10', 2.6); k.c(55, 45, 1.8, '#5a3a10', 2.6); k.s('M45 51C47 55 53 55 55 51', '#5a3a10', 1.8);
  }),
  mushroom3d: make('Champignon 3D', 1, ['#ff4757', '#fff1dc'], (k, [a, b]) => {
    k.floor(50, 95, 26);
    k.lathe(50, [[13, 46], [14, 66], [21, 90]], b, { top: false });
    k.p('M8 52C8 18 32 6 50 6C68 6 92 18 92 52C92 62 8 62 8 52Z', k.g(38, 22, 72, tone(a, 0.5), a, tone(a, -0.45))); k.p('M10 54C24 48 76 48 90 54C80 61 20 61 10 54Z', tone(b, -0.22));
    for (const [x, y, r] of [[34, 24, 7], [60, 18, 5.4], [73, 36, 7], [48, 40, 5.5], [21, 42, 5]]) k.c(x, y, r, 'rgba(255,255,255,0.93)', r * 0.82);
  }),
  cactus3d: make('Cactus 3D', 0.8, ['#3fbf7f', '#ff9f5a'], (k, [a, b]) => {
    k.floor(50, 121, 30);
    k.tube('M50 62H26C18 62 18 56 18 46', a, 14); k.tube('M50 52H74C82 52 82 46 82 34', a, 14); k.tube('M50 90V24', a, 26);
    for (const [x, y] of [[44, 24], [54, 38], [44, 52], [55, 68], [18, 52], [82, 40]]) k.s(`M${x - 2} ${y}L${x + 2} ${y}M${x} ${y - 2}V${y + 2}`, W, 0.9);
    k.ball(50, 12, 5.5, '#ff7eb6'); k.lathe(50, [[25, 86], [24, 94], [18, 116]], b, { flat: 0.18, topColor: '#6b4630' }); k.lathe(50, [[27, 84], [27, 92]], tone(b, 0.12), { flat: 0.18, smooth: false, topColor: '#6b4630' });
  }),
  duck3d: make('Canard 3D', 1, ['#ffd23e', '#ff8a2e'], (k, [a, b]) => {
    k.floor(50, 91, 36);
    k.p('M12 52C22 58 30 54 40 54H66C82 54 88 64 82 76C78 86 66 88 50 88C24 88 12 74 12 52Z', k.g(42, 58, 52, tone(a, 0.5), a, tone(a, -0.42)));
    k.ball(62, 35, 22, a, { shine: true }); k.p('M80 34C92 32 97 38 93 42C88 46 80 45 77 42Z', k.l(0, 32, 0, 46, tone(b, 0.25), b, tone(b, -0.3)));
    k.c(69, 30, 3.4, '#2b1a08', 4.4); k.c(68, 28.4, 1.2, W); k.at(38, 69, -8, 1, () => k.p('M-14 -6C0 -12 16 -4 18 6C6 14 -12 10 -14 -6Z', k.l(0, -10, 0, 12, tone(a, 0.35), tone(a, -0.16))));
  }),
  icecream3d: make('Glace 3D', 0.68, ['#ff9ad5', '#e8a45a'], (k, [a, b]) => {
    k.p('M24 66H76L52 143C51 146 49 146 48 143Z', k.l(24, 0, 76, 0, tone(b, 0.05), tone(b, 0.35), tone(b, -0.4)));
    k.clip('M24 66H76L52 143C51 146 49 146 48 143Z', () => { for (let i = -4; i < 9; i++) { k.s(`M${i * 12} 60L${i * 12 + 46} 150`, alpha(tone(b, -0.5), 0.45), 1.3); k.s(`M${i * 12 + 30} 60L${i * 12 - 16} 150`, alpha(tone(b, -0.5), 0.45), 1.3); } });
    k.ball(50, 45, 30, a); k.p('M19 48C19 64 26 60 30 70C34 78 40 64 46 70C52 78 56 64 62 70C68 76 72 62 76 62C82 58 81 52 81 48Z', a); k.ball(56, 16, 8, '#ff3b5c'); k.s('M58 9C60 3 66 2 70 3', '#5a3a1a', 1.6);
    for (const [x, y, r, c] of [[34, 34, 20, '#ffd23e'], [48, 28, -40, '#35d0ba'], [66, 40, 60, '#6d5bff'], [42, 50, 10, '#ffffff'], [60, 54, -20, '#ffd23e'], [30, 52, 70, '#6d5bff']]) k.at(x, y, r, 1, () => k.r(-3.4, -1.1, 6.8, 2.2, 1.1, c));
  }),
  capsule3d: make('Capsule bicolore 3D', 1, ['#ff5c8d', W], (k, [a, b]) => {
    k.floor(50, 88, 34);
    k.at(50, 46, -36, 1, () => { const d = re(-42, -17, 84, 34, 17); k.p(d, k.l(0, -17, 0, 17, tone(b, 0), W, '#b7b3cc')); k.clip(d, () => k.r(-44, -18, 44, 36, 0, k.l(0, -17, 0, 17, tone(a, 0.35), a, tone(a, -0.45)))); k.r(-34, -12, 66, 5, 2.5, 'rgba(255,255,255,0.6)'); k.s('M0 -17C3 -6 3 6 0 17', 'rgba(20,10,40,0.18)', 1.4); });
  }),
  cube3dGlass: make('Cube givré 3D', 1, ['#7c9bff', '#ff9ad5'], (k, [a, b]) => {
    k.floor(50, 95, 32, 0.22);
    k.p('M50 8L88 28L50 48L12 28Z', k.l(12, 8, 88, 48, alpha(W, 0.95), alpha(a, 0.55))); k.p('M12 28L50 48V92L12 71Z', k.l(12, 28, 50, 92, alpha(a, 0.75), alpha(b, 0.6))); k.p('M88 28L50 48V92L88 71Z', k.l(88, 28, 50, 92, alpha(b, 0.75), alpha(a, 0.85)));
    k.s('M12 28L50 48L88 28M50 48V92', 'rgba(255,255,255,0.75)', 1.6); k.s('M50 8L88 28V71L50 92L12 71V28Z', 'rgba(255,255,255,0.55)', 1.2);
  }),
  // ---------- caractères et symboles ----------
  percent3d: glyph('Pourcentage 3D', '%', '#ff4757', 88), hash3d: glyph('Hashtag 3D', '#', '#3b82f6'), at3d: glyph('Arobase 3D', '@', '#a855f7', 84), exclam3d: glyph('Exclamation 3D', '!', '#ff8a3d', 108), question3d: glyph('Question 3D', '?', '#22b573', 106), euro3d: glyph('Euro 3D', '€', '#ffc233', 106),
  one3d: glyph('Chiffre 1 en 3D', '1', '#7c5cff', 108), two3d: glyph('Chiffre 2 en 3D', '2', '#ff5c8d', 108), three3d: glyph('Chiffre 3 en 3D', '3', '#22b8cf', 108),
  check3d: make('Coche 3D', 1, ['#22c55e'], (k, [a]) => { k.floor(50, 92, 32); k.ex('M12 49L25 36L41 52L75 16L88 29L41 78Z', a, { box: [12, 16, 76, 62] }); }),
  cross3d: make('Croix 3D', 1, ['#ff4757'], (k, [a]) => { k.floor(50, 93, 32); k.ex('M27 12L48 33L69 12L84 27L63 48L84 69L69 84L48 63L27 84L12 69L33 48L12 27Z', a, { box: [12, 12, 72, 72] }); }),
  plus3d: make('Plus 3D', 1, ['#3b82f6'], (k, [a]) => { k.floor(50, 95, 30); k.ex(`M37 12Q37 9 40 9H56Q59 9 59 12V36H83Q86 36 86 39V55Q86 58 83 58H59V82Q59 85 56 85H40Q37 85 37 82V58H13Q10 58 10 55V39Q10 36 13 36H37Z`, a, { box: [10, 9, 76, 76] }); }),
  wifi3d: tile('Wi-Fi 3D', '#22b8cf', (k, b) => { k.s('M23 42C38 27 60 27 75 42', b, 7); k.s('M33 54C42 45 56 45 65 54', b, 7); k.c(49, 66, 5.6, b); }),
  phone3d: tile('Appel 3D', '#22c55e', (k, b) => k.p('M31 25C35 21 39 21 42 25L47 33C49 36 48 39 45 42C43 44 43 45 45 48C48 53 52 57 57 60C59 61 61 61 62 59C65 56 68 55 71 57L78 62C82 65 82 69 78 72C71 79 62 77 52 71C41 64 32 55 27 44C23 36 25 30 31 25Z', b)),
  heartTile3d: tile('J’aime 3D', '#ff3b7a', (k, b) => k.p(heartD(25, 26, 48, 44), b)),
  mic3d: tile('Micro 3D', '#8b5cf6', (k, b) => { k.r(39, 20, 20, 34, 10, b); k.s('M31 45C31 64 67 64 67 45M49 60V72M39 73H59', b, 5); }),
  bookmark3d: tile('Favori 3D', '#ff8a3d', (k, b) => k.p('M35 23H63Q67 23 67 27V71L49 58L31 71V27Q31 23 35 23Z', b)),
};
