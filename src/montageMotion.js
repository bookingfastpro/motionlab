// Modèles « motion design » : panneaux de couleur, objets, formes et éléments animés autour des vidéos.
// Même format que montagelib.js ; L.element pose un élément animé du catalogue (voir montages.js).
import { solid, lin, rad, blobs, grain, dots, gridLines, stripes, all, shade, bars, cells, grid, box, seq } from './montagelib.js';
import { pencil, re, ci, pg, st, scallop, heartD, alpha, tone, rng } from './design/artKit.js';
import { ART } from './design/art.js';

/** Décor vectoriel : repère centré, petit côté = 100. fn(k, demi-largeur, demi-hauteur). */
const ink = (fn) => (g, W, H) => { const S = Math.min(W, H) / 100; g.save(); g.translate(W / 2, H / 2); g.scale(S, S); fn(pencil(g), W / S / 2, H / S / 2); g.restore(); };
/** Illustration du catalogue, centrée, de `size` (petit côté = 100). */
const art = (id, size, colors, top) => (g, W, H) => { const S = Math.min(W, H) / 100, a = ART[id], w = (a.ratio >= 1 ? size : size * a.ratio) * S, h = (a.ratio >= 1 ? size / a.ratio : size) * S; g.save(); g.translate((W - w) / 2, (H - h) / 2); a.draw(g, w, h, colors || a.colors, top); g.restore(); };
const rays = (a, b, n = 14, r = 160) => ink((k) => { k.r(-r, -r, r * 2, r * 2, 0, a); for (let i = 0; i < n; i++) k.at(0, 0, i * 360 / n, 1, () => k.p(pg(0, 0, r * 1.5, -r * 1.5 * Math.tan(Math.PI / n / 2), r * 1.5, r * 1.5 * Math.tan(Math.PI / n / 2)), b)); });
const photo = (L, slot, cx, cy, w, h, o = {}) => L.media(slot, { ...box(L, cx, cy, w, h), ...o });
const sticker = (L, id, cx, cy, size, o = {}) => L.deco(art(id, size * 100, o.colors), { x: L.X(cx), y: L.Y(cy), in: ['pop', 0.5], name: ART[id].name, ...o });
/** Panneau de couleur qui traverse l'image et cache le changement de plan. */
const sweep = (L, col, at, side = 1, vertical = false) => { const p = vertical ? 'y' : 'x'; L.deco(solid(col), { t0: at - 0.36, t1: at + 0.44, name: 'Volet', [p]: -1.04 * side, keys: [[0, { [p]: -1.04 * side }], [0.34, { [p]: 0 }], [0.42, { [p]: 0 }], [0.8, { [p]: 1.04 * side }]] }); };

const MO = 'Motion design', PRO = 'Promo et produit', STO = 'Histoires et souvenirs', INFO = 'Infos et réseaux';

export const MOTION = [
  // ===================== MOTION DESIGN =====================
  { id: 'mSweep', name: 'Volets de couleur', cat: MO, slots: 3, dur: 9, bg: solid('#17151f'),
    build(L) {
      seq(3, 3).forEach(([a, b], i) => L.media(i, { t0: a, t1: b, z: i % 2 ? [1.14, 1] : [1, 1.14] }));
      L.deco(shade(0.5, 0.7), { name: 'Ombre' });
      sweep(L, '#ff5c39', 3); sweep(L, '#ffd166', 3.1); sweep(L, '#5b4bff', 6, -1); sweep(L, '#35d0ba', 6.1, -1);
      L.element('kMask', { t0: 0.4, t1: 2.7, y: L.Y(L.hn / 2 - L.pick(0.34, 0.24, 0.24)), w: L.pick(0.86, 0.8, 0.9), text: 'PREMIER PLAN', detail: 'Le début' });
      L.element('kWipe', { t0: 3.1, t1: 5.7, y: L.Y(L.hn / 2 - L.pick(0.34, 0.24, 0.24)), w: L.pick(0.8, 0.7, 0.8), text: 'Et soudain', detail: 'tout s’accélère' });
      L.element('kDoors', { t0: 6.5, y: L.Y(L.hn / 2 - L.pick(0.34, 0.24, 0.24)), w: L.pick(0.86, 0.8, 0.9), text: 'LA SUITE', detail: 'À très vite' });
    } },
  { id: 'mShapes', name: 'Formes en fête', cat: MO, slots: 3, dur: 9, bg: solid('#fff3e4'),
    build(L) {
      const s = L.pick(0.78, 0.66, 0.74);
      L.deco(ink((k) => k.p(scallop(0, 0, 47, 12, 0.08), '#ff7a59')), { in: ['spin', 0.8], keys: [[0, { rot: 0, scale: L.pick(1.15, 0.95, 1.05) }], [9, { rot: 60, scale: L.pick(1.15, 0.95, 1.05) }]], scale: 1, name: 'Fleur' });
      seq(3, 3, 0.4).forEach(([a, b], i) => photo(L, i, 0, 0, s, s, { t0: a, t1: b, r: [0.5, 0.12, 0.5][i], in: ['pop', 0.6], rot: [0, -5, 0][i], z: [1.05, 1.2] }));
      [[-0.36, -0.62, '#5b8cff', 0], [0.36, 0.6, '#ffd23e', 1], [0.4, -0.5, '#35c2a5', 2], [-0.38, 0.52, '#ff8fc7', 3]].forEach(([x, y, c, n]) => { const px = L.land ? y * 1.15 : x, py = L.land ? x : L.sq ? y * 0.68 : y; L.deco(ink((k) => { if (n === 0) k.p(ci(0, 0, 9), c); else if (n === 1) k.p(st(0, 0, 13, 0.4, 4), c); else if (n === 2) k.s('M-16 0C-12 -10 -8 -10 -4 0C0 10 4 10 8 0C12 -10 16 -10 20 0', c, 4.4); else k.s(ci(0, 0, 8), c, 5); }), { x: L.X(px), y: L.Y(py), t0: 0.3 + n * 0.16, in: ['pop', 0.5], loop: 'float', loopSpeed: 0.7 + n * 0.2, name: 'Forme' }); });
      L.element('kDrop', { t0: 1, y: L.Y(L.pick(0.62, 0.36, 0.34)), w: L.pick(0.78, 0.62, 0.7), text: 'YOUPI !', detail: 'Les beaux jours' });
    } },
  { id: 'mSplitBeat', name: 'Écran éclaté', cat: MO, slots: 4, dur: 8, bg: solid('#0e0d14'),
    build(L) {
      const c = cells(L, 4, { gap: 0.014 }), v = L.land;
      c.forEach((b, i) => L.media(i, { ...b, t0: i * 0.16, t1: 4.2, in: [v ? (i % 2 ? 'slideUp' : 'slideDown') : i % 2 ? 'slideRight' : 'slideLeft', 0.55], out: [v ? (i % 2 ? 'slideDown' : 'slideUp') : i % 2 ? 'slideLeft' : 'slideRight', 0.5], z: [1.05, 1.2] }));
      grid(L, 2, 2, { gap: 0.014 }).forEach((b, i) => L.media((i + 1) % 4, { ...b, t0: 4 + i * 0.1, in: ['zoomIn', 0.45], z: [1.2, 1] }));
      L.element('kSlice', { t0: 0.8, t1: 3.9, w: L.pick(0.8, 0.66, 0.8), text: 'RYTHME', detail: 'Coupe franche' });
      L.element('kEcho', { t0: 4.7, w: L.pick(0.84, 0.72, 0.86), text: 'ÉNERGIE', detail: 'Encore plus fort' });
    } },
  { id: 'mBlob', name: 'Lave colorée', cat: MO, slots: 2, dur: 8, bg: blobs('#2b1466', [['#ff5fa2', 0.15, 0.2, 0.9], ['#ff9f43', 0.9, 0.35, 0.8], ['#4a5bff', 0.5, 0.95, 1]]),
    build(L) {
      const s = L.pick(0.8, 0.68, 0.72);
      L.deco(ink((k) => k.p('M-42 -8C-46 -38 -10 -50 16 -44C44 -38 52 -10 44 16C36 42 8 52 -18 44C-36 38 -40 16 -42 -8Z', '#ffd166')), { in: ['zoomIn', 0.7], keys: [[0, { rot: 0 }], [8, { rot: 80 }]], scale: L.pick(1, 0.86, 0.9), x: L.X(L.land ? -0.36 : 0), y: L.Y(L.pick(-0.16, -0.08, 0)), name: 'Goutte' });
      seq(2, 4, 0.5).forEach(([a, b], i) => photo(L, i, L.land ? -0.36 : 0, L.pick(-0.16, -0.08, 0), s, s, { t0: a, t1: b, r: 0.5, in: ['zoomIn', 0.6], z: [1.2, 1.02] }));
      L.element('kBlob', { t0: 0.8, x: L.X(L.land ? 0.42 : 0), y: L.Y(L.pick(0.6, 0.36, 0)), w: L.pick(0.8, 0.6, 0.86), text: 'En douceur', detail: 'une idée à la fois' });
    } },
  { id: 'mGridPop', name: 'Damier animé', cat: MO, slots: 4, dur: 9, bg: solid('#f6efe2'),
    build(L) {
      const n = L.pick([2, 4], [3, 3], [4, 2]), c = grid(L, n[0], n[1], { gap: 0.02, pad: 0.04 }), cols = ['#f04e23', '#2456e6', '#ffc22e', '#1a1a22'], pics = L.pick([0, 3, 4, 7], [0, 2, 4, 6], [0, 2, 5, 7]);
      const draw = (i) => (g, W, H) => { const b = c[i], w = b.w * W, h = b.h * H, s = Math.min(w, h), k = pencil(g); g.save(); g.translate(W / 2, H / 2); k.r(-w / 2, -h / 2, w, h, 0, cols[i % 4]); const q = cols[(i + 1 + (i % 3)) % 4]; g.scale(s / 100, s / 100); const j = i % 5; if (j === 0) k.p(ci(0, 0, 34), q); if (j === 1) k.p('M-50 50C-50 -5 -5 -50 50 -50V50Z', q); if (j === 2) k.p(st(0, 0, 44, 0.4, 4), q); if (j === 3) { k.p('M-40 0C-40 -53 40 -53 40 0Z', q); k.p('M-40 40C-40 -13 40 -13 40 40Z', q); } if (j === 4) for (let r = 40; r > 0; r -= 16) k.s(ci(0, 0, r), q, 7); g.restore(); };
      c.forEach((b, i) => { const p = pics.indexOf(i); if (p >= 0) L.media(p, { ...b, t0: i * 0.1, in: ['zoomIn', 0.5], z: p % 2 ? [1.25, 1] : [1, 1.25] }); else L.deco(draw(i), { x: b.x, y: b.y, t0: i * 0.1, in: ['spin', 0.6], name: 'Motif' }); });
      L.element('kTiles', { t0: 1.2, w: L.pick(0.86, 0.7, 0.86), text: 'studio', detail: 'images et formes' });
    } },
  { id: 'mOrbit', name: 'Galaxie', cat: MO, slots: 3, dur: 9, bg: (g, W, H) => { rad('#33206e', '#090618')(g, W, H); const r = rng(9), k = pencil(g); for (let i = 0; i < 90; i++) k.c(r() * W, r() * H, Math.min(W, H) * (0.0012 + r() * 0.0028), alpha('#ffffff', 0.3 + r() * 0.6)); },
    build(L) {
      const s = L.pick(0.62, 0.5, 0.54), cy = L.pick(-0.12, -0.08, -0.05), q = L.pick(1, 0.82, 1);
      L.deco(ink((k) => { k.at(0, 0, 0, [1, 0.42], () => { k.s(ci(0, 0, 47), 'rgba(122,240,255,0.75)', 0.9); k.s(ci(0, 0, 40), 'rgba(255,157,92,0.6)', 0.7); }); k.ball(46.6, 2, 3.4, '#7af0ff'); k.ball(-38, 5.4, 2.6, '#ff9d5c'); }), { y: L.Y(cy), scale: q, keys: [[0, { rot: -24 }], [9, { rot: 18 }]], in: ['zoomOut', 0.9], name: 'Orbites' });
      seq(3, 3, 0.4).forEach(([a, b], i) => photo(L, i, 0, cy, s, s, { t0: a, t1: b, r: 0.5, bw: 5, bc: ['#ff9d5c', '#7af0ff', '#c39bff'][i], sh: 1, in: ['zoomIn', 0.6], out: i < 2 ? ['zoomOut', 0.4] : null }));
      sticker(L, 'planet3d', L.pick(0.34, 0.38, 0.62), L.pick(-0.62, -0.36, -0.3), L.pick(0.26, 0.2, 0.22), { t0: 0.6, loop: 'float' }); sticker(L, 'rocket3d', L.pick(-0.34, -0.4, -0.62), L.pick(0.36, 0.24, 0.26), L.pick(0.26, 0.2, 0.22), { t0: 0.9, loop: 'float', loopSpeed: 1.3 });
      L.element('kOrbit', { t0: 1.1, y: L.Y(L.pick(0.64, 0.37, 0.36)), w: L.pick(0.74, 0.5, 0.52), text: 'VOYAGE', detail: 'vers l’infini' });
    } },
  { id: 'mPaper', name: 'Papier découpé', cat: MO, slots: 2, dur: 8, bg: solid('#ffcf5c'),
    build(L) {
      const hill = (c, y, a) => ink((k, w, h) => { k.at(0, -1.4, 0, 1, () => k.p(`M${-w - 5} ${y}C${-w * 0.4} ${y - a} ${-w * 0.1} ${y + a} ${w * 0.3} ${y - a * 0.4}C${w * 0.6} ${y - a} ${w} ${y} ${w + 5} ${y - a * 0.5}V${h + 5}H${-w - 5}Z`, 'rgba(60,20,40,0.16)')); k.p(`M${-w - 5} ${y}C${-w * 0.4} ${y - a} ${-w * 0.1} ${y + a} ${w * 0.3} ${y - a * 0.4}C${w * 0.6} ${y - a} ${w} ${y} ${w + 5} ${y - a * 0.5}V${h + 5}H${-w - 5}Z`, c); });
      L.deco(ink((k) => { k.c(0, 0, 40, 'rgba(255,255,255,0.35)'); k.c(0, 0, 32, 'rgba(255,255,255,0.5)'); }), { y: L.Y(-0.2), in: ['zoomIn', 0.8], loop: 'pulse', loopSpeed: 0.3, name: 'Soleil' });
      const w = L.pick(0.74, 0.6, 0.86), h = L.pick(0.9, 0.56, 0.54);
      seq(2, 4, 0.4).forEach(([a, b], i) => photo(L, i, 0, L.pick(-0.16, -0.08, -0.08), w, h, { t0: a, t1: b, r: 0.03, bw: 16, bc: '#ffffff', sh: 0.8, rot: i ? 3 : -3, in: [i ? 'slideRight' : 'slideDown', 0.7], z: [1.05, 1.15] }));
      const b = L.hn * 50; L.deco(hill('#ff8a5c', b - 34, 9), { in: ['slideUp', 0.7], name: 'Colline' }); L.deco(hill('#e6507a', b - 21, 7), { t0: 0.15, in: ['slideUp', 0.8], name: 'Colline' }); L.deco(hill('#5a2a6e', b - 10, 5), { t0: 0.3, in: ['slideUp', 0.9], name: 'Colline' });
      L.element('kUnder', { t0: 1, y: L.Y(L.pick(0.6, 0.3, 0.3)), w: L.pick(0.78, 0.58, 0.7), text: 'Petit récit', detail: 'fait à la main' });
    } },
  { id: 'mTunnel', name: 'Cadres en profondeur', cat: MO, slots: 3, dur: 9, bg: solid('#120f1f'),
    build(L) {
      const cs = ['#ff4d8d', '#ffb03a', '#4df0ff', '#7c5cff'], sw = L.wn * 100, sh = L.hn * 100;
      cs.forEach((c, i) => L.deco(ink((k) => k.s(re(-sw / 2 + 4, -sh / 2 + 4, sw - 8, sh - 8, 6), c, 2.6)), { t0: i * 0.12, keys: [[0, { scale: 0.2, rot: -14 + i * 4 }], [1, { scale: 1 - i * 0.1, rot: 0 }], [8.8 - i * 0.12, { scale: 1.02 - i * 0.1, rot: 0 }]], scale: 0.2, in: ['fade', 0.2], name: 'Cadre' }));
      seq(3, 3, 0.35).forEach(([a, b], i) => L.media(i, { w: L.pick(0.56, 0.58, 0.62), h: L.pick(0.62, 0.58, 0.58), t0: a + (i ? 0 : 0.4), t1: b, r: 0.03, in: ['zoomIn', 0.5], out: i < 2 ? ['zoomOut', 0.35] : null, z: [1.3, 1] }));
      L.element('kExtrude', { t0: 1, y: L.Y(L.hn / 2 - L.pick(0.3, 0.2, 0.18)), w: L.pick(0.8, 0.6, 0.66), text: 'IMMERSION', detail: 'Plonge dedans' });
    } },
  { id: 'mStripes', name: 'Bandes graphiques', cat: MO, slots: 2, dur: 8, bg: solid('#1e2bff'),
    build(L) {
      L.deco(stripes('#ff3d2e', 0.1, -20), { in: ['slideLeft', 0.8], opacity: 1, name: 'Rayures', scale: 1.02 });
      const w = L.pick(0.82, 0.68, 1.1), h = L.pick(1.06, 0.66, 0.66); L.deco(ink((k) => k.r(-w * 50 - 3.4, -h * 50 - 3.4, w * 100, h * 100, 0, '#fff4d6')), { t0: 0.2, in: ['slideRight', 0.6], name: 'Fond clair' });
      seq(2, 4).forEach(([a, b], i) => photo(L, i, 0.02, 0.02, w, h, { t0: a + (i ? 0 : 0.35), t1: b, in: [i ? 'zoomOut' : 'slideRight', 0.55], pan: i ? [0.3, 0, -0.3, 0] : [-0.3, 0, 0.3, 0], z: [1.2, 1.2] }));
      L.element('kSlab', { t0: 1, t1: 3.9, y: L.Y(h / 2 + L.pick(0.06, 0.02, 0.02)), w: L.pick(0.86, 0.76, 0.9), text: 'Nouveau départ', detail: 'Épisode 1' });
      L.element('kSlab', { t0: 4.4, y: L.Y(h / 2 + L.pick(0.06, 0.02, 0.02)), w: L.pick(0.86, 0.76, 0.9), text: 'Même équipe', detail: 'Épisode 2', colors: ['#ffc83d', '#ff5a36'] });
    } },
  { id: 'mRetro', name: 'Autoroute rétro', cat: MO, slots: 2, dur: 8, bg: all(lin(['#120a3a', '#5a1a7a', '#ff5fa2'], 90), dots('rgba(255,255,255,.12)', 0.06, 0.003)),
    build(L) {
      const w = L.pick(0.86, 0.72, 1.08), h = L.pick(0.86, 0.52, 0.56), cy = L.pick(-0.24, -0.12, -0.08);
      L.deco(ink((k, W, H) => { const y = H - L.pick(56, 34, 32); k.r(-W, y, W * 2, H, 0, '#160a38'); for (let i = -14; i <= 14; i++) k.s(`M${i * 7} ${y}L${i * 34} ${H + 4}`, '#ff5fd2', 0.5); for (let i = 0; i < 9; i++) k.r(-W, y + (i / 8) ** 2 * (H - y), W * 2, 0.5, 0, '#ff5fd2'); k.r(-W, y - 0.4, W * 2, 0.9, 0, '#ffe34d'); }), { in: ['slideUp', 0.8], name: 'Grille' });
      seq(2, 4, 0.3).forEach(([a, b], i) => photo(L, i, 0, cy, w, h, { t0: a, t1: b, r: 0.03, bw: 7, bc: '#4df0ff', gc: '#4df0ff', sh: 1, in: ['zoomIn', 0.5], z: [1.02, 1.16], filter: 'neonnuit' }));
      L.element('kSynth', { t0: 1, t1: 4, y: L.Y(L.pick(0.5, 0.32, 0.3)), w: L.pick(0.8, 0.54, 0.6), text: 'MINUIT 85', detail: 'prends le volant' }); L.element('kNeon', { t0: 4.4, y: L.Y(L.pick(0.5, 0.32, 0.3)), w: L.pick(0.8, 0.54, 0.6), text: 'Non-stop', detail: 'jusqu’à l’aube' });
    } },

  // ===================== PROMO ET PRODUIT =====================
  { id: 'mSale', name: 'Soldes explosives', cat: PRO, slots: 2, dur: 8, bg: solid('#ff3b4e'),
    build(L) {
      L.deco(rays('#ff3b4e', '#ff6a3d', 16, 120), { scale: L.pick(2.1, 1.5, 2.1), keys: [[0, { rot: 0 }], [8, { rot: 50 }]], name: 'Rayons' });
      const s = L.pick(0.78, 0.6, 0.66), cx = L.land ? -0.36 : 0, cy = L.pick(-0.2, -0.14, 0);
      L.deco(ink((k) => { k.p(scallop(1.5, 2.5, 48, 18, 0.05), 'rgba(90,0,20,0.3)'); k.p(scallop(0, 0, 48, 18, 0.05), '#ffd84d'); }), { x: L.X(cx), y: L.Y(cy), scale: s * 1.16, in: ['spin', 0.7], keys: [[0, { rot: 0 }], [8, { rot: -40 }]], name: 'Éclat' });
      seq(2, 4, 0.3).forEach(([a, b], i) => photo(L, i, cx, cy, s, s, { t0: a + (i ? 0 : 0.25), t1: b, r: 0.5, bw: 10, bc: '#ffffff', in: ['pop', 0.55], z: [1.02, 1.18] }));
      L.element('kSwing', { t0: 1, x: L.X(L.land ? -0.02 : L.pick(0.3, 0.32)), y: L.Y(L.pick(-0.62, -0.34, -0.3)), w: L.pick(0.36, 0.28, 0.3), text: '-50 %', detail: 'ce week-end', colors: ['#5a1fd1', '#ffd84d'] });
      L.element('kRays', { t0: 0.7, t1: 3.9, x: L.X(L.land ? 0.46 : 0), y: L.Y(L.pick(0.56, 0.32, 0)), w: L.pick(0.68, 0.46, 0.74), text: 'SOLDES', detail: 'c’est parti !' }); L.element('kFlip', { t0: 4.3, x: L.X(L.land ? 0.46 : 0), y: L.Y(L.pick(0.56, 0.32, 0.02)), w: L.pick(0.84, 0.6, 0.78), text: '02 14 36', detail: 'avant la fin' });
    } },
  { id: 'mDrop', name: 'Nouveauté en vitrine', cat: PRO, slots: 1, dur: 7, bg: lin(['#efe7ff', '#c9b6ff'], 90),
    build(L) {
      const cy = L.pick(-0.1, -0.08, -0.04), w = L.pick(0.6, 0.46, 0.5), h = L.pick(0.78, 0.5, 0.52), cx = L.land ? -0.4 : 0;
      L.deco(ink((k) => k.at(cx * 100, cy * 100 + 2, 0, L.pick(1.16, 0.86, 0.9), () => { k.p('M-36 120V-8C-36 -54 36 -54 36 -8V120Z', '#ffffff'); k.p('M-31 120V-8C-31 -47 31 -47 31 -8V120Z', '#b59bff'); })), { in: ['slideUp', 0.7], name: 'Arche' });
      photo(L, 0, cx, cy, w, h, { t0: 0.35, r: 0.04, sh: 1, in: ['zoomIn', 0.6], z: [1.1, 1.3] });
      sticker(L, 'starChrome', cx - w / 2 - 0.02, cy - h / 2, 0.2, { t0: 0.9, loop: 'pulse', loopSpeed: 0.5 }); sticker(L, 'bag3d', cx + w / 2 + 0.02, cy + h / 2 - 0.06, L.pick(0.28, 0.2, 0.22), { t0: 1.1, loop: 'float' });
      L.element('kBag', { t0: 1.2, x: L.X(L.land ? 0.4 : 0), y: L.Y(L.pick(0.62, 0.38, 0)), w: L.pick(0.86, 0.7, 0.8), text: 'Nouvelle collection', detail: 'Disponible maintenant', colors: ['#6d4bff', '#e3d8ff'] });
    } },
  { id: 'mFeatures', name: 'Les points forts', cat: PRO, slots: 1, dur: 9, bg: all(lin(['#0f1a2b', '#1d3557'], 120), gridLines('rgba(255,255,255,.05)', 0.08, 0.002)),
    build(L) {
      const w = L.pick(0.78, 0.6, 0.82), h = L.pick(0.86, 0.5, 0.72), cx = L.land ? -0.38 : 0, cy = L.pick(-0.34, -0.2, 0);
      L.deco(ink((k) => { k.r(-w * 50 + 4, -h * 50 + 4, w * 100, h * 100, 5, '#35d0ba'); }), { x: L.X(cx), y: L.Y(cy), in: ['slideLeft', 0.6], name: 'Fond' });
      photo(L, 0, cx, cy, w, h, { r: 0.05, in: ['slideLeft', 0.7], z: [1, 1.2], sh: 0.6 });
      const P = L.pick([[0, 0.32], [0, 0.52], [0, 0.72]], [[0, 0.16], [0, 0.28], [0, 0.4]], [[0.44, -0.26], [0.44, 0], [0.44, 0.26]]), ww = L.pick(0.8, 0.46, 0.74);
      [['Autonomie 48 h', 'une charge suffit'], ['Ultra léger', '180 grammes'], ['Garanti 5 ans', 'réparable à vie']].forEach(([t, d], i) => L.element('kLine', { t0: 0.8 + i * 1.6, x: L.X(P[i][0]), y: L.Y(P[i][1]), w: ww, text: t, detail: d, colors: [['#35d0ba', '#ffd166'], ['#ff7a59', '#ffd1c4'], ['#7c9bff', '#cfd9ff']][i] }));
    } },
  { id: 'mReview', name: 'Avis client', cat: PRO, slots: 1, dur: 8, bg: blobs('#fff7ec', [['#ffd9a8', 0.1, 0.1, 0.8], ['#ffc2d6', 0.95, 0.9, 0.9]]),
    build(L) {
      const s = L.pick(0.66, 0.44, 0.62), cx = L.land ? -0.46 : 0, cy = L.pick(-0.38, -0.24, 0);
      L.deco(ink((k) => k.p('M-46 -4C-48 -36 -14 -50 12 -45C40 -40 50 -14 45 12C38 40 10 50 -16 45C-38 40 -44 20 -46 -4Z', '#ff8a5c')), { x: L.X(cx), y: L.Y(cy), scale: s * 1.12, in: ['zoomIn', 0.6], keys: [[0, { rot: 0 }], [8, { rot: 50 }]], name: 'Tache' });
      photo(L, 0, cx, cy, s, s, { t0: 0.2, r: 0.5, bw: 8, bc: '#ffffff', in: ['pop', 0.6], z: [1.05, 1.2] });
      const x = L.X(L.land ? 0.36 : 0); L.element('kComment', { t0: 1, x, y: L.Y(L.pick(0.22, 0.12, -0.16)), w: L.pick(0.86, 0.68, 0.9), text: 'Le meilleur achat de l’année', detail: 'Julien P.' }); L.element('kStars', { t0: 2.8, x, y: L.Y(L.pick(0.62, 0.38, 0.22)), w: L.pick(0.68, 0.46, 0.6), text: '5 / 5', detail: 'Client vérifié', value: 100 });
    } },
  { id: 'mCoupon', name: 'Code promo', cat: PRO, slots: 2, dur: 7, bg: solid('#5b2bd9'),
    build(L) {
      L.deco(dots('rgba(255,255,255,.14)', 0.07, 0.008), { name: 'Points', in: ['fade', 0.5] });
      const w = L.pick(0.5, 0.42, 0.56), h = L.pick(0.72, 0.52, 0.62), P = L.land ? [[-0.44, -0.08, -6], [0.44, -0.08, 6]] : [[-0.2, L.pick(-0.34, -0.16), -7], [0.2, L.pick(-0.2, -0.08), 7]];
      P.forEach(([x, y, r], i) => photo(L, i, x, y, w, h, { t0: i * 0.25, rot: r, r: 0.05, bw: 10, bc: i ? '#ffd54a' : '#ff5c8d', sh: 0.8, in: ['slideDown', 0.7], z: [1.05, 1.15] }));
      L.element('kCoupon', { t0: 1, y: L.Y(L.pick(0.4, 0.3, 0.26)), w: L.pick(0.92, 0.74, 0.84), text: '-20 %', detail: 'CODE : MERCI20' });
      sticker(L, 'gift3d', L.pick(0.3, 0.38, 0.72), L.pick(0.68, 0.4, 0.34), L.pick(0.3, 0.2, 0.24), { t0: 2.2, loop: 'swing', loopSpeed: 0.5 });
    } },
  { id: 'mApp', name: 'Présentation d’appli', cat: PRO, slots: 1, dur: 8, bg: lin(['#6d5bff', '#b45cff', '#ff7eb6'], 60),
    build(L) {
      const h = L.pick(1.16, 0.74, 0.86), w = h * 0.485, cx = L.land ? -0.36 : L.sq ? -0.24 : 0, cy = L.pick(-0.12, 0, 0), sl = (o) => ({ x: L.X(cx), y: L.Y(cy), in: ['slideUp', 0.8], ...o });
      L.deco(ink((k) => { k.c(0, 0, 47, 'rgba(255,255,255,0.12)'); k.c(0, 0, 36, 'rgba(255,255,255,0.14)'); }), { x: L.X(cx), y: L.Y(cy), scale: L.pick(1.2, 0.9, 1), in: ['zoomIn', 0.8], name: 'Halo' });
      L.deco(ink((k) => { const a = w * 100 + 5, b = h * 100 + 5; k.soft(re(-a / 2, -b / 2, a, b, 8), 0.3, 6, 0, 4); k.r(-a / 2, -b / 2, a, b, 8, '#3a3850'); k.r(-a / 2 + 0.8, -b / 2 + 0.8, a - 1.6, b - 1.6, 7.4, '#0b0a12'); }), sl({ name: 'Téléphone' })); L.media(0, { ...box(L, cx, cy, w, h), r: 0.055, in: ['slideUp', 0.8], z: [1, 1.08] }); L.deco(ink((k) => k.r(-w * 14, -h * 50 + 2.6, w * 28, 3.6, 1.8, '#0b0a12')), sl({ name: 'Encoche' }));
      const x = L.X(L.land ? 0.4 : L.sq ? 0.24 : 0); L.element('kBell', { t0: 1.2, t1: 4.2, x, y: L.Y(L.pick(-0.52, -0.2, -0.2)), w: L.pick(0.82, 0.5, 0.78), text: 'Nouvelle version', detail: 'plus rapide, plus belle' }); L.element('kPush', { t0: 2, x, y: L.Y(L.pick(0.7, 0.2, 0.2)), w: L.pick(0.6, 0.44, 0.6), text: 'INSTALLER', detail: 'Gratuit' }); L.element('kStars', { t0: 4.4, x, y: L.Y(L.pick(-0.44, -0.2, -0.2)), w: L.pick(0.66, 0.46, 0.64), text: '4,9 / 5', detail: '12 000 avis' });
    } },
  { id: 'mMenu', name: 'Carte du restaurant', cat: PRO, slots: 3, dur: 9, bg: all(solid('#1f3b2f'), grain(0.04)),
    build(L) {
      const s = L.pick(0.48, 0.31, 0.46), P = L.pick([[-0.18, -0.54], [0.18, -0.08], [-0.18, 0.38]], [[-0.26, -0.22], [0, 0.06], [0.26, -0.22]], [[-0.58, -0.08], [0, -0.08], [0.58, -0.08]]);
      P.forEach(([x, y], i) => { const o = { x: L.X(x), y: L.Y(y), t0: i * 0.35, in: ['spin', 0.8] }; L.deco(ink((k) => { const r = s * 50 + 5; k.c(0.8, 1.6, r, 'rgba(0,0,0,0.25)'); k.c(0, 0, r, '#fdf8ec'); k.s(ci(0, 0, r - 1.8), '#d9a55a', 0.6); }), { ...o, name: 'Assiette' }); photo(L, i, x, y, s, s, { ...o, r: 0.5, z: [1, 1.15] }); });
      L.element('kRibbon', { t0: 1.3, y: L.Y(L.pick(0.74, 0.35, 0.36)), w: L.pick(0.86, 0.66, 0.76), text: 'Menu du jour', detail: '19,90 €' });
    } },

  // ===================== HISTOIRES ET SOUVENIRS =====================
  { id: 'mScrap', name: 'Carnet de voyage', cat: STO, slots: 3, dur: 9, bg: all(solid('#ead9bd'), grain(0.05)),
    build(L) {
      const fr = (id, w) => { const a = ART[id]; return { w, h: w / a.ratio, a }; }, put = (id, slot, cx, cy, w, rot, t0) => { const { h, a } = fr(id, w), [sx, sy, sw, sh] = a.screen, q = rot * Math.PI / 180, dx = (sx + sw / 2 - 0.5) * w, dy = (sy + sh / 2 - 0.5) * h, o = { t0, in: ['zoomOut', 0.6], rot }; L.deco(art(id, Math.max(w, h) * 100), { ...o, x: L.X(cx), y: L.Y(cy), name: a.name }); photo(L, slot, cx + dx * Math.cos(q) - dy * Math.sin(q), cy + dx * Math.sin(q) + dy * Math.cos(q), sw * w, sh * h, { ...o, z: [1.02, 1.12] }); };
      const P = L.pick([[-0.14, -0.5, 0.62, -6], [0.16, 0, 0.6, 5], [-0.12, 0.5, 0.6, -4]], [[-0.25, -0.2, 0.42, -6], [0.24, -0.14, 0.42, 6], [-0.05, 0.22, 0.42, 2]], [[-0.56, -0.04, 0.5, -6], [0, -0.1, 0.5, 3], [0.56, -0.02, 0.5, 7]]);
      P.forEach(([x, y, w, r], i) => put(['stampFrame', 'galleryFrame', 'stampFrame'][i], i, x, y, w * 0.86, r, i * 0.7));
      L.element('kPin', { t0: 2.2, x: L.X(L.pick(0.06, 0.2, 0)), y: L.Y(L.pick(0.76, 0.37, 0.36)), w: L.pick(0.68, 0.52, 0.6), text: 'Lisbonne', detail: '3 jours en mai' });
    } },
  { id: 'mAlbum', name: 'Album qui se feuillette', cat: STO, slots: 4, dur: 10, bg: rad('#8a5a3c', '#3a2116'),
    build(L) {
      const w = L.pick(0.8, 0.74, 1.12), h = L.pick(1.06, 0.76, 0.76), cy = L.pick(-0.08, -0.04, -0.03);
      seq(4, 2.4).forEach(([a, b], i) => { const o = { t0: a, t1: i < 3 ? b + 0.5 : 10, in: i ? null : ['slideUp', 0.7], rot: [-2, 2, -1, 1.5][i] }; L.deco(ink((k) => { const x = -w * 50, y = -h * 50; k.soft(re(x, y, w * 100, h * 100), 0.3, 4, 0.6, 2); k.r(x, y, w * 100, h * 100, 1, '#fbf5e8'); k.r(x, y, 3, h * 100, 0, 'rgba(120,80,40,0.12)'); for (const [cx, sy] of [[-1, -1], [1, 1]]) k.p(pg(cx * (w * 50 - 4), sy * (h * 50 - 4), cx * (w * 50 - 15), sy * (h * 50 - 4), cx * (w * 50 - 4), sy * (h * 50 - 15)), '#e3cfa8'); }), { ...o, y: L.Y(cy), ...(i ? { in: ['slideRight', 0.55] } : {}), name: 'Page' }); photo(L, i, 0, cy, w - 0.14, h - 0.14, { ...o, ...(i ? { in: ['slideRight', 0.55] } : {}), r: 0.01, z: [1.02, 1.12] }); });
      L.element('kCircle', { t0: 0.9, y: L.Y(cy + h / 2 + L.pick(0.1, 0.02, 0)), w: L.pick(0.66, 0.46, 0.5), text: 'Nos souvenirs', detail: 'été 2026' });
    } },
  { id: 'mWedding', name: 'Faire-part animé', cat: STO, slots: 2, dur: 9, bg: all(solid('#f7ece6'), blobs('#f7ece6', [['#f3cfc6', 0.05, 0.05, 0.7], ['#e9dcc3', 0.95, 0.95, 0.8]])),
    build(L) {
      const w = L.pick(0.68, 0.4, 0.56), h = w * 1.3, cx = L.land ? -0.42 : 0, cy = L.pick(-0.24, -0.18, 0);
      L.deco(ink((k) => { k.s(re(-w * 50 - 3, -h * 50 - 3, w * 100 + 6, h * 100 + 6, w * 53), '#c9a45c', 0.8); }), { x: L.X(cx), y: L.Y(cy), in: ['zoomOut', 0.8], name: 'Filet doré' });
      seq(2, 4.5, 0.7).forEach(([a, b], i) => photo(L, i, cx, cy, w, h, { t0: a, t1: b, r: 0.5, in: ['fade', 0.7], out: i ? null : ['fade', 0.7], z: [1, 1.15] }));
      L.deco(ink((k) => { const leaf = (x, y, q, s, c) => k.at(x, y, q, s, () => { k.p('M0 0C7 -7 18 -8 28 -4C21 5 10 6 0 0Z', c); }); for (const [x, y, d] of [[-w * 44, h * 36, 0], [w * 44, -h * 36, 180]]) k.at(x, y, d, w / 0.62, () => { [-80, -52, -106, -22, 10].forEach((q, i) => leaf(0, 0, q, 0.9 - i * 0.06, tone('#8fa88a', i % 2 ? 0.15 : -0.1))); k.p(scallop(0, 0, 7.5, 7, 0.14), '#e8a9a0'); k.p(scallop(0, 0, 4.6, 6, 0.14), '#f6cfc7'); k.c(0, 0, 1.6, '#c9a45c'); k.at(9, 5, 0, 0.62, () => { k.p(scallop(0, 0, 7.5, 7, 0.14), '#fff6ee'); k.c(0, 0, 2.4, '#e3bd74'); }); }); }), { x: L.X(cx), y: L.Y(cy), t0: 0.5, in: ['zoomIn', 0.7], name: 'Fleurs' });
      L.element('kEnvelope', { t0: 1.3, x: L.X(L.land ? 0.42 : 0), y: L.Y(L.pick(0.56, 0.32, 0)), w: L.pick(0.66, 0.38, 0.74), text: 'Emma et Paul', detail: 'Samedi 12 septembre' });
    } },
  { id: 'mBirthday', name: 'Fête surprise', cat: STO, slots: 3, dur: 9, bg: solid('#ffd9ec'),
    build(L) {
      L.deco(stripes('rgba(255,255,255,.45)', 0.09, 45), { name: 'Rayures' });
      const s = L.pick(0.62, 0.44, 0.52), P = L.pick([[-0.13, -0.46, -5], [0.13, 0.02, 5]], [[-0.23, -0.14, -6], [0.23, -0.06, 6]], [[-0.46, -0.08, -5], [0.46, -0.08, 5]]);
      P.forEach(([x, y, r], i) => photo(L, i, x, y, s, s * 0.8, { t0: i * 0.4, r: 0.08, bw: 12, bc: i ? '#5bb8ff' : '#ff5c8d', rot: r, in: ['pop', 0.6], sh: 0.5 })); photo(L, 2, 0, L.pick(-0.2, -0.1, -0.08), s * 1.2, s * 0.96, { t0: 4.5, r: 0.08, bw: 12, bc: '#ffd23e', in: ['spin', 0.7], sh: 0.8 });
      [['balloon3d', -0.38, -0.7, ['#ff5c8d']], ['balloonHeart3d', 0.38, -0.62, ['#7c5cff']], ['icecream3d', 0.38, 0.5, null]].forEach(([id, x, y, c], i) => { const px = L.land ? Math.sign(x) * 0.76 : x, py = L.land ? [-0.24, -0.24, 0.3][i] : L.sq ? y * 0.6 : y; sticker(L, id, px, py, L.pick(0.3, 0.24, 0.28), { t0: 0.7 + i * 0.25, in: ['slideUp', 0.9], loop: 'float', loopSpeed: 0.6 + i * 0.2, ...(c ? { colors: c } : {}) }); });
      L.element('kConfetti', { t0: 1.2, t1: 4.6, y: L.Y(L.pick(0.6, 0.34, 0.32)), w: L.pick(0.92, 0.74, 0.8), text: 'Joyeux anniv !', detail: 'Tu as 30 ans' }); L.element('kBalloons', { t0: 5.1, y: L.Y(L.pick(0.6, 0.34, 0.32)), w: L.pick(0.86, 0.62, 0.66), text: 'Joyeux anniversaire', detail: 'on t’aime' });
    } },
  { id: 'mFilm', name: 'Bobine de cinéma', cat: STO, slots: 3, dur: 10, bg: all(solid('#14110e'), grain(0.06)),
    build(L) {
      L.element('kReel', { t0: 0, t1: 1.9, w: L.pick(0.9, 0.86, 1), text: '3' });
      seq(3, 2.7, 0.3, 1.9).forEach(([a, b], i) => L.media(i, { t0: a, t1: i < 2 ? b : 10, w: 1, h: 1, filter: i % 2 ? 'argentique' : 'cinedoux', in: ['zoomOut', 0.4], pan: i % 2 ? [0.3, 0, -0.3, 0] : [-0.3, 0, 0.3, 0], z: [1.12, 1.16] }));
      L.deco(bars(L.pick(0.1, 0.08, 0.1)), { t0: 1.9, in: ['fade', 0.4], name: 'Bandes cinéma' });
      L.element('kClap', { t0: 2.1, t1: 4.9, x: L.X(L.pick(0.24, 0.3, 0.6)), y: L.Y(L.pick(0.54, 0.26, 0.22)), w: L.pick(0.4, 0.3, 0.32), text: 'SCÈNE 1', detail: 'PRISE 2' });
      L.element('kType', { t0: 5, y: L.Y(L.pick(0.5, 0.28, 0.24)), w: L.pick(0.86, 0.68, 0.76), text: 'Et ce fut le début.', detail: 'Chapitre 1' });
    } },
  { id: 'mSeasons', name: 'Quatre saisons', cat: STO, slots: 4, dur: 10, bg: solid('#fdfaf3'),
    build(L) {
      const c = [['#ffb7cf', 'Printemps'], ['#ffd23e', 'Été'], ['#f2814b', 'Automne'], ['#9fd4f5', 'Hiver']], w = L.pick(0.82, 0.62, 0.96), h = L.pick(1, 0.6, 0.62), cy = L.pick(-0.12, -0.08, -0.07);
      seq(4, 2.5).forEach(([a, b], i) => { L.deco(solid(c[i][0]), { t0: a, t1: Math.min(10, b + 0.5), in: i ? [['slideUp', 'slideLeft', 'slideDown', 'slideRight'][i], 0.5] : null, name: c[i][1] }); photo(L, i, 0, cy, w, h, { t0: a + 0.15, t1: b + (i < 3 ? 0.2 : 0), r: 0.06, bw: 12, bc: '#ffffff', sh: 0.5, in: ['zoomIn', 0.5], z: i % 2 ? [1.2, 1] : [1, 1.2] }); L.element('kUnder', { t0: a + 0.4, t1: b, y: L.Y(cy + h / 2 + L.pick(0.16, 0.06, 0.04)), w: L.pick(0.62, 0.44, 0.5), text: c[i][1], detail: ['les fleurs', 'le soleil', 'les feuilles', 'la neige'][i], colors: [c[i][0], '#5a3a55'] }); });
    } },
  { id: 'mLove', name: 'Déclaration', cat: STO, slots: 2, dur: 8, bg: lin(['#ff8fb1', '#e0486f'], 100),
    build(L) {
      const r = rng(4); for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * L.wn * 0.9, s = 5 + r() * 7; L.deco(ink((k) => k.p(heartD(-s, -s * 0.9, s * 2), i % 2 ? 'rgba(255,255,255,0.55)' : '#ffd1dd')), { x: L.X(x), y: 0.62, keys: [[0, { y: 0.62, rot: -14 }], [4 + i * 0.5, { y: -0.7, rot: 14 }]], t0: i * 0.7, t1: i * 0.7 + 4 + i * 0.5, name: 'Cœur' }); }
      const w = L.pick(0.72, 0.52, 0.58), h = w * 1.2, cx = L.land ? -0.4 : 0, cy = L.pick(-0.22, -0.12, 0); seq(2, 4, 0.5).forEach(([a, b], i) => photo(L, i, cx, cy, w, h, { t0: a, t1: b, rot: i ? 3 : -3, r: 0.08, bw: 14, bc: '#ffffff', sh: 0.8, in: ['zoomOut', 0.6], z: [1, 1.15] }));
      L.element('kLike', { t0: 1, x: L.X(L.land ? 0.42 : 0), y: L.Y(L.pick(0.54, 0.34, 0)), w: L.pick(0.86, 0.6, 0.86), text: 'Pour toujours', detail: 'toi et moi' });
    } },

  // ===================== INFOS ET RÉSEAUX =====================
  { id: 'mNews', name: 'Journal télévisé', cat: INFO, slots: 2, dur: 9, bg: lin(['#0b1840', '#1c3f94'], 60),
    build(L) {
      L.deco(ink((k, W, H) => { for (let i = 0; i < 7; i++) k.p(pg(-W + i * 34, -H, -W + i * 34 + 14, -H, -W + i * 34 - 26, H, -W + i * 34 - 40, H), 'rgba(120,170,255,0.09)'); }), { in: ['slideLeft', 0.8], name: 'Faisceaux' });
      const w = L.pick(0.9, 0.86, 1.3), h = L.pick(0.92, 0.6, 0.7), cy = L.pick(-0.2, -0.1, -0.08); seq(2, 4.5, 0.4).forEach(([a, b], i) => photo(L, i, 0, cy, w, h, { t0: a, t1: b, bw: 5, bc: '#ffffff', in: [i ? 'slideRight' : 'zoomIn', 0.6], sh: 0.6, z: [1, 1.1] }));
      [['Un festival qui grandit', 'EN DIRECT'], ['Record de visiteurs', 'CULTURE']].forEach(([t, d], i) => L.element('kNews', { t0: 0.8 + i * 4.3, t1: i ? 9 : 4.7, y: L.Y(cy + h / 2 + L.pick(0.08, 0.04, 0.02)), w: L.pick(0.94, 0.9, 1.2), text: t, detail: d }));
    } },
  { id: 'mStats', name: 'Bilan en chiffres', cat: INFO, slots: 1, dur: 10, bg: all(lin(['#141030', '#2a1f66'], 70), dots('rgba(255,255,255,.07)', 0.06, 0.004)),
    build(L) {
      const w = L.pick(0.9, 0.86, 0.78), h = L.pick(0.6, 0.38, 0.86), cx = L.land ? -0.44 : 0, cy = L.pick(-0.5, -0.27, 0); photo(L, 0, cx, cy, w, h, { r: 0.05, in: [L.land ? 'slideLeft' : 'slideDown', 0.7], z: [1, 1.25] });
      const x = L.X(L.land ? 0.42 : 0), W = L.pick(0.86, 0.66, 0.84); L.element('kDigits', { t0: 0.7, t1: 3.6, x, y: L.Y(L.pick(0.14, 0.18, 0)), w: W, text: '12 480', detail: 'nouveaux abonnés' }); L.element('kBars', { t0: 3.4, x, y: L.Y(L.pick(0.06, 0.18, -0.22)), w: L.pick(0.82, 0.56, 0.74), text: 'Vues par mois', detail: '+ 64 %', value: 95 }); L.element('kDonut', { t0: 4.8, x, y: L.Y(L.pick(0.56, 0.41, 0.24)), w: L.pick(0.82, 0.44, 0.74), text: 'Objectif 2026', detail: 'déjà atteint', value: 86 });
    } },
  { id: 'mSocial', name: 'Lancement de chaîne', cat: INFO, slots: 2, dur: 9, bg: blobs('#ff2d55', [['#ff8a3d', 0.1, 0.15, 0.9], ['#8a2bff', 0.95, 0.9, 1]]),
    build(L) {
      const s = L.pick(0.92, 0.76, 0.86), h = L.pick(0.86, 0.5, 0.74), cx = L.land ? -0.4 : 0, cy = L.pick(-0.4, -0.2, 0); seq(2, 4.5, 0.4).forEach(([a, b], i) => photo(L, i, cx, cy, s, h, { t0: a, t1: b, r: 0.08, in: ['zoomIn', 0.5], bw: 8, bc: '#ffffff', sh: 0.6, z: [1, 1.14] }));
      const x = L.X(L.land ? 0.46 : 0); L.element('kProfile', { t0: 0.7, t1: 4.4, x, y: L.Y(L.pick(0.44, 0.26, 0)), w: L.pick(0.66, 0.4, 0.66), text: 'Ma chaîne', detail: 'Une vidéo par semaine' }); L.element('kFollow', { t0: 4.7, x, y: L.Y(L.pick(0.3, 0.2, -0.16)), w: L.pick(0.78, 0.5, 0.72) }); L.element('kBell', { t0: 6.2, x, y: L.Y(L.pick(0.66, 0.4, 0.2)), w: L.pick(0.86, 0.56, 0.76) });
    } },
  { id: 'mTutorial', name: 'Tutoriel en 3 étapes', cat: INFO, slots: 3, dur: 12, bg: solid('#eef2ff'),
    build(L) {
      const col = ['#4f7cff', '#ff7a59', '#22b573'], w = L.pick(0.9, 0.78, 1.16), h = L.pick(0.98, 0.58, 0.64), cy = L.pick(-0.16, -0.08, -0.07);
      seq(3, 4).forEach(([a, b], i) => { L.deco(ink((k) => { k.r(-w * 50 + 3, -h * 50 + 3, w * 100, h * 100, 5, col[i]); }), { t0: a, t1: b, y: L.Y(cy), in: ['slideRight', 0.45], name: 'Fond' }); photo(L, i, 0, cy, w, h, { t0: a, t1: b, r: 0.05, in: ['slideRight', 0.55], z: [1, 1.1] }); sticker(L, ['one3d', 'two3d', 'three3d'][i], -w / 2 + 0.06, cy - h / 2 + 0.04, L.pick(0.26, 0.2, 0.2), { t0: a + 0.4, t1: b, colors: [col[i]] }); L.element('kSteps', { t0: a + 0.5, t1: b, y: L.Y(cy + h / 2 + L.pick(0.16, 0.08, 0.06)), w: L.pick(0.86, 0.6, 0.68), text: `Étape ${i + 1}`, detail: ['Prépare le matériel', 'Assemble le tout', 'Admire le résultat'][i], value: [0, 34, 67][i] }); });
    } },
  { id: 'mPodcast', name: 'Extrait de podcast', cat: INFO, slots: 1, dur: 8, bg: lin(['#1b1730', '#43235f'], 110),
    build(L) {
      const s = L.pick(0.74, 0.5, 0.66), cx = L.land ? -0.44 : 0, cy = L.pick(-0.3, -0.2, 0); [0, 1, 2].forEach((i) => L.deco(ink((k) => k.s(ci(0, 0, 40 + i * 4.4), ['#ff6b9d', '#ffc371', '#7c5cff'][i], 1.1)), { x: L.X(cx), y: L.Y(cy), scale: s * 1.3, t0: i * 0.15, in: ['zoomIn', 0.7], loop: 'pulse', loopSpeed: 0.5 + i * 0.12, name: 'Onde' })); photo(L, 0, cx, cy, s, s, { r: 0.5, in: ['zoomIn', 0.6], z: [1.05, 1.18] });
      sticker(L, 'mic3d', cx + s * 0.38, cy + s * 0.36, L.pick(0.26, 0.18, 0.22), { t0: 0.8 }); const x = L.X(L.land ? 0.4 : 0); L.element('kPlayer', { t0: 0.9, x, y: L.Y(L.pick(0.4, 0.2, -0.12)), w: L.pick(0.9, 0.66, 0.86), text: 'Oser se lancer', detail: 'Épisode 24' }); L.element('kGlass', { t0: 2.4, x, y: L.Y(L.pick(0.72, 0.4, 0.24)), w: L.pick(0.82, 0.58, 0.78), text: 'Disponible partout', detail: 'nouvel épisode le mardi' });
    } },
  { id: 'mEvent', name: 'Affiche de concert', cat: INFO, slots: 1, dur: 8, bg: solid('#ffde38'),
    build(L) {
      const w = L.pick(0.8, 0.6, 0.7), h = L.pick(0.94, 0.6, 0.8), cx = L.land ? -0.42 : 0, cy = L.pick(-0.28, -0.16, 0); L.deco(rays('#ffde38', '#ffc400', 18, 120), { scale: L.pick(2.1, 1.5, 2.1), keys: [[0, { rot: 0 }], [8, { rot: -40 }]], name: 'Rayons' }); L.deco(ink((k) => k.r(-w * 50 + 3.4, -h * 50 + 3.4, w * 100, h * 100, 0, '#1b1436')), { x: L.X(cx), y: L.Y(cy), rot: -3, in: ['slideDown', 0.55], name: 'Ombre' });
      photo(L, 0, cx, cy, w, h, { rot: -3, bw: 9, bc: '#1b1436', filter: 'nbfort', in: ['slideDown', 0.65], z: [1.02, 1.2] }); sticker(L, 'headphones3d', cx + w / 2 - 0.02, cy - h / 2 + 0.06, L.pick(0.3, 0.22, 0.26), { t0: 0.8, loop: 'swing', loopSpeed: 0.5 });
      const x = L.X(L.land ? 0.42 : 0); L.element('kRings', { t0: 0.8, t1: 3.9, x, y: L.Y(L.pick(0.5, 0.29, 0)), w: L.pick(0.62, 0.4, 0.76), text: 'EN LIVE', detail: '20 h' }); L.element('kPass', { t0: 4.2, x, y: L.Y(L.pick(0.4, 0.24, -0.14)), w: L.pick(0.9, 0.7, 0.86), text: 'CONCERT', detail: 'Samedi · 20 h' }); L.element('kCalendar', { t0: 5, x: L.X(L.land ? 0.42 : 0.28), y: L.Y(L.pick(0.7, 0.4, 0.28)), w: L.pick(0.3, 0.17, 0.3), text: '21', detail: 'Juin' });
    } },
  { id: 'mChat', name: 'Histoire en messages', cat: INFO, slots: 2, dur: 9, bg: lin(['#d9f0ff', '#b9d4ff'], 90),
    build(L) {
      const w = L.pick(0.66, 0.42, 0.7), h = L.pick(0.48, 0.4, 0.5), xs = L.pick([-0.12, 0.12], [-0.23, 0.23], [-0.46, -0.36]), y = L.pick([-0.24, 0.3], [0.02, 0.02], [-0.2, 0.2]); L.element('kChat', { t0: 0.3, x: L.X(L.land ? 0.42 : 0), y: L.Y(L.pick(-0.66, -0.34, -0.24)), w: L.pick(0.9, 0.62, 0.86), text: 'Tu as vu ça ?', detail: 'Montre-moi !' });
      photo(L, 0, xs[0], y[0], w, h, { t0: 0.1, r: 0.07, bw: 10, bc: '#ffffff', sh: 0.4, in: ['pop', 0.5], ...(L.land ? { rot: -4 } : {}) }); photo(L, 1, xs[1], y[1], w, h, { t0: 2.6, r: 0.07, bw: 10, bc: '#0a84ff', sh: 0.4, in: ['pop', 0.5], ...(L.land ? { rot: 4 } : {}) });
      L.element('kComment', { t0: 4.4, x: L.X(L.land ? 0.42 : 0), y: L.Y(L.pick(0.72, 0.37, 0.18)), w: L.pick(0.86, 0.6, 0.82), text: 'Je veux y aller aussi !', detail: 'Chloé' }); sticker(L, 'heartTile3d', L.pick(0.24, -0.04, 0.76), L.pick(-0.46, -0.17, -0.4), L.pick(0.18, 0.12, 0.18), { t0: 3.4, loop: 'pulse', loopSpeed: 0.5 });
    } },
];
