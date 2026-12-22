// Bibliothèque des modèles de montage. Chaque modèle : id, nom, catégorie, nombre de médias (slots),
// durée (s), fond (dessin) et build(L) qui pose les calques (voir montages.js pour la boîte à outils L).
// Les calques sont empilés dans l'ordre : le dernier posé est au-dessus.

// ---------- fonds et décors ----------
const solid = (col) => (g, W, H) => { g.fillStyle = col; g.fillRect(0, 0, W, H); };
function lin(cols, angle = 90) {
  return (g, W, H) => {
    const a = (angle * Math.PI) / 180, r = Math.hypot(W, H) / 2;
    const gr = g.createLinearGradient(W / 2 - Math.cos(a) * r, H / 2 - Math.sin(a) * r, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
    cols.forEach((c, i) => gr.addColorStop(i / (cols.length - 1), c));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  };
}
function rad(inner, outer, cx = 0.5, cy = 0.45) {
  return (g, W, H) => {
    const gr = g.createRadialGradient(W * cx, H * cy, 0, W * cx, H * cy, Math.hypot(W, H) * 0.6);
    gr.addColorStop(0, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  };
}
/** Taches de couleur floues (aurore). */
function blobs(base, cols) {
  return (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const S = Math.min(W, H);
    cols.forEach(([col, x, y, r]) => {
      const gr = g.createRadialGradient(W * x, H * y, 0, W * x, H * y, S * r);
      gr.addColorStop(0, col); gr.addColorStop(1, col.length === 7 ? col + '00' : 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    });
  };
}
/** Grain photographique léger. */
function grain(amount = 0.06) {
  return (g, W, H) => {
    if (g.grain) return g.grain(amount,W,H);
    const n = document.createElement('canvas');
    n.width = n.height = 256;
    const ng = n.getContext('2d'), img = ng.createImageData(256, 256);
    let s = 1234567;
    for (let i = 0; i < img.data.length; i += 4) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const v = s & 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255 * amount;
    }
    ng.putImageData(img, 0, 0);
    g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, W, H);
  };
}
function dots(col, step = 0.045, r = 0.004) {
  return (g, W, H) => {
    const S = Math.min(W, H), st = S * step;
    g.fillStyle = col;
    for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) { g.beginPath(); g.arc(x, y, S * r, 0, Math.PI * 2); g.fill(); }
  };
}
function gridLines(col, step = 0.09, lw = 0.0025) {
  return (g, W, H) => {
    const S = Math.min(W, H), st = S * step;
    g.strokeStyle = col; g.lineWidth = S * lw;
    g.beginPath();
    for (let x = (W / 2) % st; x < W; x += st) { g.moveTo(x, 0); g.lineTo(x, H); }
    for (let y = (H / 2) % st; y < H; y += st) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
  };
}
function stripes(col, w = 0.06, angle = -30) {
  return (g, W, H) => {
    const S = Math.min(W, H), D = Math.hypot(W, H);
    g.save(); g.translate(W / 2, H / 2); g.rotate((angle * Math.PI) / 180);
    g.fillStyle = col;
    for (let x = -D; x < D; x += S * w * 2) g.fillRect(x, -D, S * w, D * 2);
    g.restore();
  };
}
const all = (...fns) => (g, W, H) => fns.forEach((f) => f(g, W, H));

/** Bandes noires du cinéma : chaque bande couvre `k` de la hauteur. */
const bars = (k, col = '#000') => (g, W, H) => { g.fillStyle = col; g.fillRect(0, 0, W, H * k); g.fillRect(0, H * (1 - k), W, H * k); };
/** Dégradé sombre en bas (lisibilité du texte). */
const shade = (from = 0.45, a = 0.85) => (g, W, H) => {
  const gr = g.createLinearGradient(0, H * from, 0, H);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
};
/** Coins de viseur. */
const brackets = (col = '#fff') => (g, W, H) => {
  const S = Math.min(W, H), m = S * 0.06, l = S * 0.09;
  g.strokeStyle = col; g.lineWidth = S * 0.006; g.lineCap = 'square';
  g.beginPath();
  [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, sx, sy]) => {
    g.moveTo(x, y + sy * l); g.lineTo(x, y); g.lineTo(x + sx * l, y);
  });
  g.stroke();
};
const scanlines = (a = 0.18) => (g, W, H) => {
  g.fillStyle = `rgba(0,0,0,${a})`;
  const st = Math.max(2, Math.round(H / 360));
  for (let y = 0; y < H; y += st * 2) g.fillRect(0, y, W, st);
};
/** Bande de pellicule horizontale (hauteur `h` en petit côté), trous en haut et en bas. */
const filmBand = (h = 0.62) => (g, W, H) => {
  const S = Math.min(W, H), bh = S * h, y0 = H / 2 - bh / 2;
  g.fillStyle = '#0b0b0b'; g.fillRect(0, y0, W, bh);
  g.fillStyle = '#e9e4d8';
  const hw = S * 0.034, hh = S * 0.024, st = S * 0.065;
  for (let x = st / 3; x < W; x += st) {
    g.beginPath(); g.roundRect(x, y0 + S * 0.018, hw, hh, S * 0.005); g.fill();
    g.beginPath(); g.roundRect(x, y0 + bh - S * 0.018 - hh, hw, hh, S * 0.005); g.fill();
  }
};
function confetti(cols, n = 140, seed = 7) {
  return (g, W, H) => {
    const S = Math.min(W, H);
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      g.save();
      g.translate(r() * W, r() * H);
      g.rotate(r() * Math.PI);
      g.fillStyle = cols[i % cols.length];
      const w = S * (0.008 + r() * 0.012);
      if (i % 3) g.fillRect(-w, -w / 2.5, w * 2, w / 1.25); else { g.beginPath(); g.arc(0, 0, w * 0.7, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
  };
}
/** Anneau (contour de cercle) centré, rayon en petit côté, avec un arc plus épais. */
const ring = (col, r = 0.36, lw = 0.006) => (g, W, H) => {
  const S = Math.min(W, H);
  g.strokeStyle = col; g.lineWidth = S * lw;
  g.beginPath(); g.arc(W / 2, H / 2, S * r, 0, Math.PI * 2); g.stroke();
  g.lineWidth = S * lw * 3; g.lineCap = 'round';
  g.beginPath(); g.arc(W / 2, H / 2, S * r, -0.4, 0.9); g.stroke();
  g.beginPath(); g.arc(W / 2, H / 2, S * r, Math.PI - 0.4, Math.PI + 0.5); g.stroke();
};
/** Carte (fond d'un polaroïd) centrée : photo pw × ph (petit côté), marges b, bas plus épais. */
const card = (pw, ph, b, col = '#fbfaf6') => (g, W, H) => {
  const S = Math.min(W, H);
  const w = (pw + 2 * b) * S, x = W / 2 - w / 2, y = H / 2 - (ph / 2 + b) * S, h = (ph + b * 4.2) * S;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = S * 0.03; g.shadowOffsetY = S * 0.012;
  g.fillStyle = col; g.fillRect(x, y, w, h);
  g.restore();
};
/** Rectangle plein (fractions de l'image) ; r en petit côté. */
const block = (col, x, y, w, h, r = 0) => (g, W, H) => {
  const S = Math.min(W, H);
  g.fillStyle = col; g.beginPath();
  g.roundRect ? g.roundRect(W * x, H * y, W * w, H * h, r * S) : g.rect(W * x, H * y, W * w, H * h);
  g.fill();
};
/** Tampon de timbre (bord dentelé) centré. */
const stamp = (col) => (g, W, H) => {
  const S = Math.min(W, H), s = S * 0.2;
  g.save(); g.translate(W / 2, H / 2);
  g.fillStyle = '#fff'; g.fillRect(-s / 2, -s * 0.6, s, s * 1.2);
  g.fillStyle = col; g.fillRect(-s / 2 + s * 0.08, -s * 0.6 + s * 0.08, s * 0.84, s * 1.04);
  g.globalCompositeOperation = 'destination-out';
  const d = s / 8;
  for (let i = 0; i <= 8; i++) {
    [[-s / 2 + i * d, -s * 0.6], [-s / 2 + i * d, s * 0.6]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, d * 0.3, 0, Math.PI * 2); g.fill(); });
  }
  for (let i = 0; i <= 9; i++) {
    [[-s / 2, -s * 0.6 + i * (s * 1.2 / 9)], [s / 2, -s * 0.6 + i * (s * 1.2 / 9)]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, d * 0.3, 0, Math.PI * 2); g.fill(); });
  }
  g.restore();
};

// ---------- mises en page ----------
/** n cases le long du grand côté (empilées en portrait, côte à côte en paysage). gap/pad en petit côté. */
function cells(L, n, { gap = 0, pad = 0, dir } = {}) {
  const rows = dir ? dir === 'rows' : !L.land;
  const gx = L.X(gap), gy = L.Y(gap), px = L.X(pad), py = L.Y(pad);
  return Array.from({ length: n }, (_, i) => {
    if (rows) {
      const h = (1 - 2 * py - (n - 1) * gy) / n;
      return { x: 0, y: -0.5 + py + h / 2 + i * (h + gy), w: 1 - 2 * px, h };
    }
    const w = (1 - 2 * px - (n - 1) * gx) / n;
    return { y: 0, x: -0.5 + px + w / 2 + i * (w + gx), w, h: 1 - 2 * py };
  });
}
/** Grille cols × rows, cases dans l'ordre de lecture. */
function grid(L, cols, rows, { gap = 0, pad = 0 } = {}) {
  const gx = L.X(gap), gy = L.Y(gap), px = L.X(pad), py = L.Y(pad);
  const w = (1 - 2 * px - (cols - 1) * gx) / cols, h = (1 - 2 * py - (rows - 1) * gy) / rows;
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: -0.5 + px + w / 2 + c * (w + gx), y: -0.5 + py + h / 2 + r * (h + gy), w, h });
  return out;
}
/** Case définie en unités (petit côté = 1) : centre (cx, cy) depuis le centre, taille w × h. */
const box = (L, cx, cy, w, h) => ({ x: L.X(cx), y: L.Y(cy), w: L.X(w), h: L.Y(h) });
/** Enchaînement : n segments de `each` s qui se chevauchent de `ov` s. */
const seq = (n, each, ov = 0, from = 0) => Array.from({ length: n }, (_, i) => [from + i * each, from + (i + 1) * each + (i < n - 1 ? ov : 0)]);
/** Polaroïd : carte + photo qui bougent ensemble, légende manuscrite facultative. */
function polaroid(L, slot, { cx = 0, cy = 0, size = 0.62, rot = 0, t0 = 0, t1, inA = ['zoomOut', 0.7], caption, capColor = '#333' } = {}) {
  const b = size * 0.06;
  const common = { x: L.X(cx), y: L.Y(cy), rot, t0, t1, in: inA };
  L.deco(card(size, size, b), { ...common, name: 'Polaroïd' });
  L.media(slot, { ...common, ...box(L, cx, cy, size, size), x: L.X(cx), y: L.Y(cy), z: [1.05, 1.15] });
  if (caption) {
    const d = size / 2 + b * 2.1, a = (rot * Math.PI) / 180;
    L.text(caption, 'Manuscrit', { t0: t0 + 0.3, t1, x: L.X(cx - d * Math.sin(a)), y: L.Y(cy + d * Math.cos(a)), rot, in: ['fade', 0.5],
      style: { size: 60 * size / 0.62, color: capColor, shadow: false, textAnim: 'none' } });
  }
}

export { solid, lin, rad, blobs, grain, dots, gridLines, stripes, all, shade, bars, cells, grid, box, seq };

// ---------- catégories ----------
const DUO = 'Duo', TRIO = 'Trio', GRID = 'Grilles', SEQ = 'Enchaînements', TITLE = 'Intros et titres', SOC = 'Réseaux sociaux', MOOD = 'Ambiances';

export const MONTAGES = [
  // ===================== DUO =====================
  { id: 'split', name: 'Écran partagé', cat: DUO, slots: 2, dur: 8, bg: solid('#0c0c0f'),
    build(L) {
      const c = cells(L, 2, { gap: 0.012 });
      L.media(0, { ...c[0], in: [L.land ? 'slideLeft' : 'slideDown', 0.7], z: [1, 1.12] });
      L.media(1, { ...c[1], in: [L.land ? 'slideRight' : 'slideUp', 0.7], z: [1.12, 1] });
    } },
  { id: 'beforeafter', name: 'Avant / Après', cat: DUO, slots: 2, dur: 8, bg: solid('#000'),
    build(L) {
      L.media(0, { t1: 8, z: [1, 1.06] });
      L.media(1, { t0: 3.6, in: ['slideRight', 0.8], z: [1.08, 1] });
      const ty = L.Y(-L.hn / 2 + 0.16);
      L.text('AVANT', 'Étiquette', { t0: 0.3, t1: 3.6, y: ty, in: ['pop', 0.45], out: ['fade', 0.3], style: { bgColor: '#ffffff', textAnim: 'none' } });
      L.text('APRÈS', 'Étiquette', { t0: 4.3, y: ty, in: ['pop', 0.45], style: { bgColor: '#3dff9a', textAnim: 'none' } });
    } },
  { id: 'diagonal', name: 'Diagonale', cat: DUO, slots: 2, dur: 8, bg: solid('#ffffff'),
    build(L) {
      const o = L.pick(0.32, 0.27, 0.3);
      if (L.land) {
        L.media(0, { x: -0.27, w: 0.62, h: 1.7, rot: 8, bw: 0, in: ['slideDown', 0.8] });
        L.media(1, { x: 0.27, w: 0.62, h: 1.7, rot: 8, bw: 9, bc: '#fff', in: ['slideUp', 0.8] });
      } else {
        L.media(0, { y: -o + 0.02, w: 1.7, h: 0.62, rot: -8, in: ['slideLeft', 0.8] });
        L.media(1, { y: o - 0.02, w: 1.7, h: 0.62, rot: -8, bw: 9, bc: '#fff', in: ['slideRight', 0.8] });
      }
    } },
  { id: 'pip', name: 'Incrustation ronde', cat: DUO, slots: 2, dur: 8, bg: solid('#000'),
    build(L) {
      L.media(0, { z: [1, 1.15] });
      const s = 0.38;
      L.media(1, { ...box(L, L.wn / 2 - s / 2 - 0.07, L.hn / 2 - s / 2 - L.pick(0.22, 0.1, 0.1), s, s), r: 0.5, bw: 12, sh: 0.9, t0: 0.7, in: ['pop', 0.6] });
    } },
  { id: 'cards', name: 'Cartes superposées', cat: DUO, slots: 2, dur: 8,
    bg: all(lin(['#ffd6c9', '#f7a6c4', '#b9a8ff'], 120), grain(0.05)),
    build(L) {
      const w = L.pick(0.66, 0.5, 0.42), h = w * 1.3, oy = L.pick(0, -0.04, -0.07);
      L.media(0, { ...box(L, -0.12, -0.06 + oy, w, h), rot: -7, r: 0.05, sh: 0.9, in: ['pop', 0.6], loop: 'float', loopSpeed: 0.7 });
      L.media(1, { ...box(L, 0.13, 0.08 + oy, w, h), rot: 6, r: 0.05, sh: 0.9, t0: 0.5, in: ['slideRight', 0.7], loop: 'float', loopSpeed: 0.9 });
      L.text('Nos moments', 'Manuscrit', { t0: 1.2, y: L.Y(L.hn / 2 - L.pick(0.16, 0.1, 0.09)), in: ['fade', 0.6], style: { color: '#3a1d4a', shadow: false } });
    } },
  { id: 'polaroids', name: 'Polaroïds', cat: DUO, slots: 2, dur: 8,
    bg: all(solid('#e9e1d3'), grain(0.08)),
    build(L) {
      const s = L.pick(0.56, 0.46, 0.5);
      const d = L.pick(0.36, 0.25, 0.32);
      polaroid(L, 0, L.land ? { cx: -d * 1.3, cy: 0, size: s, rot: -6, caption: 'Ici' } : { cx: -0.06, cy: -d, size: s, rot: -6, caption: 'Ici' });
      polaroid(L, 1, L.land ? { cx: d * 1.3, cy: 0.03, size: s, rot: 5, t0: 0.9, caption: 'Et là' } : { cx: 0.07, cy: d, size: s, rot: 5, t0: 0.9, caption: 'Et là' });
    } },
  { id: 'parallax', name: 'Bandes parallèles', cat: DUO, slots: 2, dur: 8, bg: solid('#111014'),
    build(L) {
      const w = L.pick(0.44, 0.44, 0.5), h = L.pick(1.08, 0.76, 0.66), dy = L.pick(0.12, 0.06, 0.06);
      L.media(0, { ...box(L, -w / 2 - 0.02, 0, w, h), r: 0.03, keys: [[0, { y: L.Y(dy) }], [8, { y: L.Y(-dy) }]], in: ['fade', 0.6] });
      L.media(1, { ...box(L, w / 2 + 0.02, 0, w, h), r: 0.03, keys: [[0, { y: L.Y(-dy) }], [8, { y: L.Y(dy) }]], in: ['fade', 0.6], z: [1.1, 1] });
      L.text('DEUX ÂMES', 'Contour', { t0: 0.6, y: L.Y(-L.hn / 2 + L.pick(0.12, 0.07, 0.07)), in: ['fade', 0.8], style: { size: 90 } });
    } },
  { id: 'focus', name: 'Gros plan', cat: DUO, slots: 2, dur: 8, bg: solid('#000'),
    build(L) {
      L.media(0, { opacity: 0.38, filter: 'nb', z: [1.15, 1.3] });
      const w = L.pick(0.78, 0.6, 0.55);
      L.media(1, { ...box(L, 0, 0.04, w, w * L.pick(1.25, 1.1, 1.1)), r: 0.04, sh: 1, t0: 0.5, in: ['zoomIn', 0.8] });
      L.text('Gros plan', 'Éditorial', { t0: 1, y: L.Y(-w * L.pick(0.62, 0.55, 0.55) - 0.12), in: ['fade', 0.6], style: { size: 80, deco: 'none' } });
    } },

  // ===================== TRIO =====================
  { id: 'triptych', name: 'Triptyque', cat: TRIO, slots: 3, dur: 9, bg: solid('#000'),
    build(L) {
      const c = cells(L, 3, { gap: 0.01 });
      const ins = L.land ? ['slideDown', 'slideUp', 'slideDown'] : ['slideLeft', 'slideRight', 'slideLeft'];
      c.forEach((b, i) => L.media(i, { ...b, t0: i * 0.3, in: [ins[i], 0.7], z: i % 2 ? [1.12, 1] : [1, 1.12] }));
    } },
  { id: 'hero', name: 'Un grand, deux petits', cat: TRIO, slots: 3, dur: 9, bg: solid('#0d0d10'),
    build(L) {
      const g = 0.012;
      if (L.land) {
        L.media(0, { x: -0.5 + 0.31, w: 0.62 - L.X(g / 2), in: ['slideLeft', 0.7] });
        L.media(1, { x: 0.31, y: -0.25 - L.Y(g) / 4, w: 0.38 - L.X(g / 2), h: 0.5 - L.Y(g / 2), t0: 0.3, in: ['slideDown', 0.7] });
        L.media(2, { x: 0.31, y: 0.25 + L.Y(g) / 4, w: 0.38 - L.X(g / 2), h: 0.5 - L.Y(g / 2), t0: 0.5, in: ['slideUp', 0.7] });
      } else {
        const top = 0.6;
        L.media(0, { y: -0.5 + top / 2, h: top - L.Y(g / 2), in: ['slideDown', 0.7] });
        const hb = 1 - top - L.Y(g / 2);
        L.media(1, { x: -0.25 - L.X(g) / 4, y: 0.5 - hb / 2, w: 0.5 - L.X(g / 2), h: hb, t0: 0.3, in: ['slideLeft', 0.7] });
        L.media(2, { x: 0.25 + L.X(g) / 4, y: 0.5 - hb / 2, w: 0.5 - L.X(g / 2), h: hb, t0: 0.5, in: ['slideRight', 0.7] });
      }
    } },
  { id: 'stairs', name: 'Escalier', cat: TRIO, slots: 3, dur: 9, bg: all(lin(['#1d2b64', '#f8cdda'], 135), grain(0.05)),
    build(L) {
      const w = L.pick(0.56, 0.42, 0.5), h = w * 1.25;
      const dx = L.pick(0.17, 0.25, 0.48), dy = L.pick(0.42, 0.22, 0.12);
      [-1, 0, 1].forEach((k, i) => L.media(i, { ...box(L, k * dx, k * dy, w, h), r: 0.05, sh: 0.9, t0: i * 0.45, in: ['pop', 0.6] }));
    } },
  { id: 'filmstrip', name: 'Pellicule', cat: TRIO, slots: 3, dur: 9, bg: all(rad('#3a2f2a', '#120e0c'), grain(0.07)),
    build(L) {
      const bh = 0.62, fw = 0.62, fh = 0.44, sp = 0.7, M = L.X(2 * sp);
      // la bande et les images défilent ensemble : chaque image passe au centre
      L.deco(filmBand(bh), { wide: 1 + M + 0.1, keys: [[0, { x: M / 2 }], [9, { x: -M / 2 }]], name: 'Pellicule' });
      [0, 1, 2].forEach((k) => L.media(k, { ...box(L, k * sp, 0, fw, fh), keys: [[0, { x: L.X(k * sp) }], [9, { x: L.X(k * sp) - M }]] }));
      L.text('Souvenirs', 'Manuscrit', { t0: 0.5, y: L.Y(-bh / 2 - 0.16), in: ['fade', 0.7], style: { color: '#f3e7d3' } });
      L.text('ÉTÉ 2026', 'Minimal', { t0: 0.9, y: L.Y(bh / 2 + 0.12), in: ['fade', 0.7], style: { size: 42, letterSpacing: 0.4, deco: 'none', color: '#d9cbb5' } });
    } },
  { id: 'fan', name: 'Éventail', cat: TRIO, slots: 3, dur: 9, bg: rad('#2d2a4a', '#0e0d18'),
    build(L) {
      const w = L.pick(0.5, 0.38, 0.36), h = w * 1.35, cy = L.pick(0.05, -0.02, -0.05);
      [[-1, 0], [1, 2], [0, 1]].forEach(([k, slot]) => L.media(slot, {
        ...box(L, 0, cy, w, h), r: 0.03, bw: 8, sh: 0.8, in: ['fade', 0.4],
        keys: [[0, { x: 0, y: L.Y(cy), rot: 0 }], [0.5, { x: 0, rot: 0 }], [1.4, { x: L.X(k * w * 0.62), y: L.Y(cy + Math.abs(k) * 0.05), rot: k * 12 }]],
      }));
      L.text('Trois instants', 'Lettres en fondu', { t0: 1.5, y: L.Y(L.hn / 2 - L.pick(0.2, 0.1, 0.1)), style: { size: 80 } });
    } },
  { id: 'tilted', name: 'Bandes inclinées', cat: TRIO, slots: 3, dur: 9, bg: solid('#0b0b0b'),
    build(L) {
      if (L.land) {
        [-1, 0, 1].forEach((k, i) => L.media(i, { x: k * 0.33, w: 0.32, h: 1.6, rot: 10, bw: 8, bc: '#0b0b0b', t0: i * 0.25, in: [i % 2 ? 'slideUp' : 'slideDown', 0.7] }));
      } else {
        const h = L.pick(0.3, 0.33, 0.33);
        [-1, 0, 1].forEach((k, i) => L.media(i, { y: k * h * 1.02, w: 1.7, h, rot: -10, bw: 8, bc: '#0b0b0b', t0: i * 0.25, in: [i % 2 ? 'slideRight' : 'slideLeft', 0.7] }));
      }
    } },
  { id: 'pile', name: 'Pile de photos', cat: TRIO, slots: 3, dur: 9, bg: all(lin(['#5b3a29', '#3d2619'], 90), grain(0.1)),
    build(L) {
      const s = L.pick(0.62, 0.5, 0.5);
      polaroid(L, 0, { cx: -0.08, cy: -0.06, size: s, rot: -9, t0: 0 });
      polaroid(L, 1, { cx: 0.1, cy: 0.02, size: s, rot: 7, t0: 1.4 });
      polaroid(L, 2, { cx: -0.02, cy: 0.08, size: s, rot: -2, t0: 2.8, caption: 'Le meilleur jour' });
    } },
  { id: 'contact', name: 'Planche contact', cat: TRIO, slots: 3, dur: 9, bg: all(solid('#151515'), grain(0.06)),
    build(L) {
      const c = cells(L, 3, { gap: 0.09, pad: L.pick(0.12, 0.07, 0.1) });
      c.forEach((b, i) => {
        const q = { ...b, w: b.w * (L.land ? 1 : 0.8), h: b.h * (L.land ? 0.72 : 1) };
        L.media(i, { ...q, bw: 5, bc: '#f2f2f2', t0: i * 0.35, in: ['fade', 0.5], filter: i === 1 ? null : 'argentique' });
        const lx = L.land ? b.x : -q.w / 2 + L.X(0.05), ly = L.land ? q.h / 2 + L.Y(0.05) : b.y - b.h / 2 - L.Y(0.035);
        L.text(`0${i + 1}`, 'Terminal', { t0: i * 0.35 + 0.2, x: lx, y: ly, style: { size: 36, glow: 0, stroke: '#000', strokeW: 0, color: '#ffb020', textAnim: 'none' } });
      });
    } },

  // ===================== GRILLES =====================
  { id: 'grid4', name: 'Grille de 4', cat: GRID, slots: 4, dur: 9, bg: solid('#000'),
    build(L) { grid(L, 2, 2, { gap: 0.012 }).forEach((b, i) => L.media(i, { ...b, t0: i * 0.25, in: ['pop', 0.55] })); } },
  { id: 'mosaic', name: 'Mosaïque', cat: GRID, slots: 4, dur: 9, bg: solid('#0b0b0d'),
    build(L) {
      const g = 0.012;
      if (L.land) {
        L.media(0, { x: -0.5 + 0.33, w: 0.66 - L.X(g / 2), in: ['fade', 0.6] });
        cells(L, 3, { gap: g, dir: 'rows' }).forEach((b, i) => L.media(i + 1, { ...b, x: 0.33, w: 0.34 - L.X(g / 2), t0: 0.3 + i * 0.25, in: ['slideRight', 0.6] }));
      } else {
        const top = 0.62;
        L.media(0, { y: -0.5 + top / 2, h: top - L.Y(g / 2), in: ['fade', 0.6] });
        cells(L, 3, { gap: g, dir: 'cols' }).forEach((b, i) => L.media(i + 1, { ...b, y: 0.5 - (1 - top) / 2, h: 1 - top - L.Y(g / 2), t0: 0.3 + i * 0.25, in: ['slideUp', 0.6] }));
      }
    } },
  { id: 'grid6', name: 'Grille de 6', cat: GRID, slots: 6, dur: 10, bg: solid('#f1ede6'),
    build(L) {
      const [cols, rows] = L.land ? [3, 2] : [2, 3];
      grid(L, cols, rows, { gap: 0.03, pad: 0.05 }).forEach((b, i) => L.media(i, { ...b, r: 0.06, t0: i * 0.2, in: ['zoomIn', 0.55], sh: 0.35 }));
    } },
  { id: 'quad', name: 'Quatre côtés', cat: GRID, slots: 4, dur: 9, bg: solid('#000'),
    build(L) {
      const ins = ['slideDown', 'slideRight', 'slideLeft', 'slideUp'];
      grid(L, 2, 2, { gap: 0.006 }).forEach((b, i) => L.media(i, { ...b, in: [ins[i], 0.8], z: [1.15, 1] }));
    } },
  { id: 'collage', name: 'Collage magazine', cat: GRID, slots: 4, dur: 10, bg: all(solid('#f4f0e8'), grain(0.05)),
    build(L) {
      const P = L.land
        ? [[-0.48, 0.04, 0.72, 0.76, -3], [0.22, -0.2, 0.62, 0.44, 2], [0.62, 0.14, 0.42, 0.56, -2], [0.08, 0.27, 0.46, 0.34, 3]]
        : [[-0.17, -0.38, 0.6, 0.7, -3], [0.24, -0.06, 0.48, 0.56, 3], [-0.15, 0.36, 0.58, 0.48, 2], [0.22, 0.66, 0.5, 0.4, -3]];
      P.forEach(([cx, cy, w, h, r], i) => L.media(i, { ...box(L, cx, cy, w, h), rot: r, bw: 10, sh: 0.6, t0: i * 0.35, in: ['zoomOut', 0.6] }));
      L.text('COLLAGE', 'Bloc blanc', { t0: 1.6, y: L.Y(L.land ? -0.38 : -0.78), rot: -3, in: ['pop', 0.5], style: { bgColor: '#111', color: '#f4f0e8', size: 80, textAnim: 'none' } });
    } },
  { id: 'bento', name: 'Bento', cat: GRID, slots: 5, dur: 10, bg: solid('#e9edf3'),
    build(L) {
      const g = 0.03, p = 0.05;
      const W1 = 1 - L.X(2 * p), H1 = 1 - L.Y(2 * p), gx = L.X(g), gy = L.Y(g);
      // trois rangées (portrait) ou trois colonnes (paysage) : [2 cases] [1 case] [2 cases]
      const out = [];
      if (!L.land) {
        const rh = (H1 - 2 * gy) / 3, y0 = -0.5 + L.Y(p);
        const r = (i) => y0 + rh / 2 + i * (rh + gy);
        const wa = W1 * 0.6 - gx / 2, wb = W1 * 0.4 - gx / 2, x0 = -0.5 + L.X(p);
        out.push({ x: x0 + wa / 2, y: r(0), w: wa, h: rh }, { x: x0 + wa + gx + wb / 2, y: r(0), w: wb, h: rh },
          { x: 0, y: r(1), w: W1, h: rh },
          { x: x0 + wb / 2, y: r(2), w: wb, h: rh }, { x: x0 + wb + gx + wa / 2, y: r(2), w: wa, h: rh });
      } else {
        const cw = (W1 - 2 * gx) / 3, x0 = -0.5 + L.X(p);
        const c = (i) => x0 + cw / 2 + i * (cw + gx);
        const ha = H1 * 0.6 - gy / 2, hb = H1 * 0.4 - gy / 2, y0 = -0.5 + L.Y(p);
        out.push({ x: c(0), y: y0 + ha / 2, w: cw, h: ha }, { x: c(0), y: y0 + ha + gy + hb / 2, w: cw, h: hb },
          { x: c(1), y: 0, w: cw, h: H1 },
          { x: c(2), y: y0 + hb / 2, w: cw, h: hb }, { x: c(2), y: y0 + hb + gy + ha / 2, w: cw, h: ha });
      }
      out.forEach((b, i) => L.media(i, { ...b, r: 0.08, t0: i * 0.18, in: ['pop', 0.5] }));
    } },

  // ===================== ENCHAÎNEMENTS =====================
  { id: 'zoomthrough', name: 'Zoom traversant', cat: SEQ, slots: 4, dur: 9, bg: solid('#000'),
    build(L) {
      seq(4, 2.25, 0.5).forEach(([a, b], i) => L.media(i, {
        t0: a, t1: b, r: 0, z: [1, 1.1],
        keys: i ? [[0, { scale: 0.35 }], [0.55, { scale: 1 }]] : null,
        in: i ? ['fade', 0.25] : null, out: i < 3 ? ['zoomOut', 0.5] : null,
      }));
    } },
  { id: 'carousel', name: 'Carrousel', cat: SEQ, slots: 4, dur: 9, bg: all(lin(['#0f2027', '#203a43', '#2c5364'], 160), grain(0.05)),
    build(L) {
      const w = L.pick(0.7, 0.58, 0.62), h = w * L.pick(1.3, 1.25, 1.15), sp = w + L.pick(0.06, 0.1, 0.1), st = 9 / 4;
      const pose = (p) => ({ x: L.X(p * sp), scale: p === 0 ? 1 : 0.82, opacity: Math.abs(p) > 1.5 ? 0 : p === 0 ? 1 : 0.5 });
      for (let i = 0; i < 4; i++) {
        const keys = [];
        for (let s = 0; s < 4; s++) { keys.push([s * st, pose(i - s)]); if (s < 3) keys.push([(s + 1) * st - 0.55, pose(i - s)]); }
        L.media(i, { ...box(L, 0, 0, w, h), r: 0.05, sh: 0.7, keys, z: [1, 1.08] });
      }
    } },
  { id: 'deck', name: 'Paquet de cartes', cat: SEQ, slots: 4, dur: 9, bg: all(rad('#ff9a8b', '#7a2b4a', 0.5, 0.4), grain(0.05)),
    build(L) {
      const w = L.pick(0.78, 0.6, 0.6), h = w * L.pick(1.3, 1.2, 1.1), st = 2.1;
      for (let i = 3; i >= 0; i--) {
        const r0 = [0, 4, -5, 3][i];
        const keys = [[0, { rot: r0 }]];
        if (i < 3) keys.push([(i + 1) * st - 0.05, { rot: r0, x: 0 }], [(i + 1) * st + 0.5, { rot: -28, x: -1.1, y: L.Y(0.15) }]);
        L.media(i, { ...box(L, 0, 0, w, h), r: 0.04, sh: 0.8, t1: i < 3 ? (i + 1) * st + 0.5 : 9, keys });
      }
    } },
  { id: 'framed', name: 'Diaporama encadré', cat: SEQ, slots: 4, dur: 10, bg: all(blobs('#f3ece2', [['#ffd9b8', 0.2, 0.2, 0.7], ['#c9e4f2', 0.85, 0.8, 0.8]]), grain(0.04)),
    build(L) {
      const w = L.pick(0.8, 0.72, 1.3), h = L.pick(1.1, 0.72, 0.75);
      seq(4, 2.5, 0.6).forEach(([a, b], i) => L.media(i, { ...box(L, 0, L.pick(0.06, 0.05, 0.05), w, h), t0: a, t1: b, bw: 16, sh: 0.6, in: ['fade', 0.6], out: i < 3 ? ['fade', 0.6] : null, z: [1, 1.15] }));
      L.text('Nos souvenirs', 'Élégant', { t0: 0.4, y: L.Y(-h / 2 - L.pick(0.17, 0.11, 0.09)), in: ['fade', 0.7], style: { color: '#3b2f2a', shadow: false, size: 70, decoColor: '#b38b5a', sub: null } });
    } },
  { id: 'popcolors', name: 'Couleurs qui claquent', cat: SEQ, slots: 4, dur: 8, bg: solid('#ffd23f'),
    build(L) {
      const cols = ['#ffd23f', '#ff5d8f', '#3a86ff', '#06d6a0'];
      const w = L.pick(0.78, 0.66, 0.9), h = L.pick(1.2, 0.8, 0.7);
      seq(4, 2).forEach(([a, b], i) => {
        if (i) L.deco(solid(cols[i]), { t0: a, t1: b, in: ['zoomIn', 0.35], opaque: true, name: `Couleur ${i + 1}` });
        L.media(i, { ...box(L, 0, 0, w, h), t0: a, t1: b, r: 0.08, sh: 0.6, in: ['pop', 0.5], rot: i % 2 ? 3 : -3 });
      });
    } },
  { id: 'push', name: 'Volets', cat: SEQ, slots: 5, dur: 9, bg: solid('#000'),
    build(L) {
      const ins = ['slideRight', 'slideUp', 'slideLeft', 'slideDown'];
      const outs = ['slideLeft', 'slideDown', 'slideRight', 'slideUp'];
      seq(5, 1.8, 0.45).forEach(([a, b], i) => L.media(i, { t0: a, t1: b, in: i ? [ins[(i - 1) % 4], 0.45] : null, out: i < 4 ? [outs[i % 4], 0.45] : null, z: [1.06, 1] }));
    } },
  { id: 'beat', name: 'Montage rythmé', cat: SEQ, slots: 6, dur: 6, bg: solid('#000'),
    build(L) {
      const segs = [[0, 0.7], [0.7, 1.4], [1.4, 2.1], [2.1, 2.8], [2.8, 3.5], [3.5, 6]];
      segs.forEach(([a, b], i) => {
        L.media(i, { t0: a, t1: b, keys: [[0, { scale: 1.22 }], [0.3, { scale: 1 }]], z: [1, 1.05] });
        if (i) L.deco(solid('#ffffff'), { t0: a, t1: Math.min(b, a + 0.18), keys: [[0, { opacity: 0.85 }], [0.18, { opacity: 0 }]], name: 'Flash' });
      });
      L.text("C'EST PARTI", 'Mot après mot', { t0: 3.7, in: ['pop', 0.4], style: { font: 'Anton', size: 150, stroke: '#000', strokeW: 10 } });
    } },
  { id: 'cinefade', name: 'Fondus cinéma', cat: SEQ, slots: 4, dur: 11, bg: solid('#000'),
    build(L) {
      seq(4, 2.75, 0.9).forEach(([a, b], i) => L.media(i, { t0: a, t1: b, in: ['fade', 0.9], out: ['fade', 0.9], z: i % 2 ? [1.2, 1.05] : [1.05, 1.2], pan: i % 2 ? [0.5, 0, -0.5, 0] : [-0.4, 0.2, 0.4, -0.2], filter: 'cinedoux' }));
      L.deco(bars(L.pick(0.1, 0.08, 0.1)), { name: 'Bandes cinéma' });
    } },

  // ===================== INTROS ET TITRES =====================
  { id: 'magazine', name: 'Couverture magazine', cat: TITLE, slots: 1, dur: 7, bg: solid('#000'),
    build(L) {
      L.media(0, { z: [1.02, 1.14] });
      L.deco(shade(0.55, 0.7), { name: 'Ombre' });
      L.text('ALLURE', 'Éditorial', { t0: 0.3, y: L.Y(-L.hn / 2 + L.pick(0.24, 0.16, 0.17)), in: ['blur', 0.9], style: { font: 'DM Serif Display', size: L.pick(260, 230, 220), deco: 'none', align: 'center', letterSpacing: -0.02, sub: null } });
      L.text('Le guide\ndu week-end', 'Éditorial', { t0: 1.2, y: L.Y(L.hn / 2 - L.pick(0.4, 0.27, 0.24)), in: ['slideUp', 0.7], style: { size: 85, decoColor: '#ff4d4d', align: 'center', sub: { font: 'DM Serif Display', size: 85, color: '#ffffff' } } });
      L.text('N°12 — ÉDITION D’ÉTÉ', 'Minimal', { t0: 1.6, y: L.Y(L.hn / 2 - 0.1), in: ['fade', 0.6], style: { size: 32, letterSpacing: 0.3, deco: 'none', font: 'Onest', weight: 600 } });
    } },
  { id: 'cinema', name: 'Ouverture cinéma', cat: TITLE, slots: 1, dur: 8, bg: solid('#000'),
    build(L) {
      L.media(0, { z: [1.12, 1], filter: 'tealorange', in: ['fade', 1.2] });
      L.deco(bars(L.pick(0.17, 0.12, 0.12)), { in: ['fade', 0.8], name: 'Bandes cinéma' });
      L.text('Le voyage\nUn film de toi', 'Cinéma', { t0: 1.2, t1: 6.8, in: ['fade', 0.8], out: ['fade', 0.8] });
    } },
  { id: 'channel', name: 'Intro de chaîne', cat: TITLE, slots: 1, dur: 7, bg: all(rad('#2b1055', '#090418'), dots('rgba(255,255,255,.06)', 0.05, 0.003)),
    build(L) {
      const s = L.pick(0.62, 0.5, 0.46), cy = L.pick(-0.12, -0.12, -0.12);
      const spin = Array.from({ length: 15 }, (_, i) => [i * 0.5, { rot: i * 24, y: L.Y(cy) }]);
      L.deco(ring('#b388ff', s * 0.6, 0.005), { in: ['zoomIn', 0.7], keys: spin, name: 'Anneau' });
      L.media(0, { ...box(L, 0, cy, s, s), r: 0.5, t0: 0.2, in: ['pop', 0.7] });
      L.text('Ta chaîne\nNouvelle vidéo chaque semaine', 'Montée', { t0: 0.9, y: L.Y(cy + s / 2 + L.pick(0.3, 0.2, 0.17)), style: { font: 'Unbounded', weight: 800, size: 78, sub: { font: 'Onest', size: 38, weight: 500, color: '#cbb8ff' } } });
    } },
  { id: 'trailer', name: 'Bande-annonce', cat: TITLE, slots: 3, dur: 11, still: 8, bg: solid('#000'),
    build(L) {
      const card = (txt, a, b) => L.text(txt, 'Flou cinéma', { t0: a, t1: b, in: ['fade', 0.3], out: ['fade', 0.3], style: { size: 80 } });
      card('CET ÉTÉ', 0, 1.3);
      L.media(0, { t0: 1.3, t1: 3, z: [1, 1.15], filter: 'blockbuster' });
      card('UNE HISTOIRE', 3, 4.2);
      L.media(1, { t0: 4.2, t1: 5.9, z: [1.15, 1], filter: 'blockbuster' });
      card('INOUBLIABLE', 5.9, 7.1);
      L.media(2, { t0: 7.1, t1: 9, z: [1, 1.2], filter: 'blockbuster' });
      L.text('TON FILM\nBientôt', 'Cinéma', { t0: 9, in: ['blur', 0.8] });
    } },
  { id: 'endscreen', name: 'Écran de fin', cat: TITLE, slots: 2, dur: 8, bg: all(lin(['#141e30', '#243b55'], 135), grain(0.05)),
    build(L) {
      const w = L.pick(0.78, 0.6, 0.62), h = w * 0.5625;
      const y1 = L.pick(-0.12, -0.08, 0.12), y2 = L.pick(0.4, 0.3, 0.12);
      const x1 = L.land ? -0.38 : 0, x2 = L.land ? 0.38 : 0;
      L.media(0, { ...box(L, x1, y1, w, h), r: 0.05, bw: 6, sh: 0.7, t0: 0.6, in: ['slideLeft', 0.7] });
      L.media(1, { ...box(L, x2, y2, w, h), r: 0.05, bw: 6, sh: 0.7, t0: 0.9, in: ['slideRight', 0.7], volume: 0 });
      L.text("Merci d'avoir regardé", 'Montée', { t0: 0.2, y: L.Y(L.pick(-0.62, -0.38, -0.36)), style: { font: 'Unbounded', weight: 800, size: 64 } });
      L.text('Abonne-toi', 'Étiquette', { t0: 1.6, y: L.Y(L.pick(0.78, 0.38, 0.38)), in: ['pop', 0.5], loop: 'pulse', style: { bgColor: '#ff3b5c', color: '#ffffff', textAnim: 'none', size: 52 } });
    } },
  { id: 'quote', name: 'Citation', cat: TITLE, slots: 1, dur: 7, bg: solid('#000'),
    build(L) {
      L.media(0, { opacity: 0.5, filter: 'nbdoux', z: [1.05, 1.2], in: ['fade', 1] });
      L.text('« Fais-le maintenant. »\nTon nom', 'Citation', { t0: 0.6, in: ['fade', 0.8], style: { size: L.pick(68, 80, 85) } });
    } },
  { id: 'chapter', name: 'Chapitre', cat: TITLE, slots: 1, dur: 8, bg: solid('#000'),
    build(L) {
      L.text('Chapitre un\nLe départ', 'Flou cinéma', { t0: 0.2, t1: 2.8, out: ['fade', 0.6], style: { sub: { font: 'Playfair Display', italic: true, upper: false, letterSpacing: 0, size: 60, color: '#d6c7a1' } } });
      L.media(0, { t0: 2.4, in: ['fade', 1], z: [1, 1.12] });
      L.text('I', 'Cinéma', { t0: 3.4, x: L.X(-L.wn / 2 + 0.12), y: L.Y(-L.hn / 2 + 0.12), in: ['fade', 0.8], style: { size: 60, sub: null } });
    } },
  { id: 'bigword', name: 'Mot géant', cat: TITLE, slots: 1, dur: 7, bg: solid('#ff5a36'),
    build(L) {
      // le mot, énorme, passe derrière la photo
      const ty = L.pick(-0.3, -0.18, -0.16);
      L.text('PARIS', 'Grand titre', { y: L.Y(ty), in: ['fade', 0.5], keys: [[0, { scale: 1.12, y: L.Y(ty) }], [7, { scale: 1, y: L.Y(ty) }]], style: { size: L.pick(270, 300, 330), letterSpacing: -0.03, color: '#ffe8de', shadow: false, textAnim: 'none', sub: null } });
      const w = L.pick(0.5, 0.42, 0.34), cy = L.pick(0.16, 0.1, 0.1);
      L.media(0, { ...box(L, 0, cy, w, w * 1.3), r: 0.02, sh: 0.9, t0: 0.4, in: ['slideUp', 0.8] });
      L.text('carnet de voyage', 'Manuscrit', { t0: 1.3, y: L.Y(cy + w * 0.65 + 0.12), style: { color: '#2b0f08', shadow: false, size: 75 } });
    } },

  // ===================== RÉSEAUX SOCIAUX =====================
  { id: 'top3', name: 'Top 3', cat: SOC, slots: 3, dur: 9, bg: solid('#000'),
    build(L) {
      seq(3, 3).forEach(([a, b], i) => {
        L.media(i, { t0: a, t1: b, z: [1.1, 1], in: i ? ['zoomOut', 0.4] : null });
        L.text(`#${3 - i}`, 'Relief 3D', { t0: a + 0.2, t1: b, x: L.X(-L.wn / 2 + 0.25), y: L.Y(-L.hn / 2 + L.pick(0.36, 0.25, 0.25)), in: ['pop', 0.5], style: { size: 190, color: ['#ffd23f', '#e8e8e8', '#ff9f43'][i] } });
        L.text(['Le troisième', 'Le deuxième', 'Le numéro un'][i], 'Pastille', { t0: a + 0.45, t1: b, y: L.Y(L.hn / 2 - L.pick(0.4, 0.2, 0.2)), in: ['slideUp', 0.45] });
      });
    } },
  { id: 'product', name: 'Produit star', cat: SOC, slots: 1, dur: 7, bg: all(blobs('#0e1a2b', [['#2f6bff', 0.25, 0.25, 0.8], ['#00d1b2', 0.85, 0.85, 0.7]]), grain(0.05)),
    build(L) {
      const w = L.pick(0.74, 0.5, 0.42), d = L.pick(0.33, 0.27, 0.26);
      L.media(0, { ...box(L, 0, L.pick(-0.05, -0.02, -0.03), w, w * 1.15), r: 0.06, sh: 1, in: ['pop', 0.7], loop: 'float', loopSpeed: 0.8 });
      L.text('NOUVEAU', 'Étiquette', { t0: 0.6, y: L.Y(-w * 0.58 - 0.12), in: ['pop', 0.4], style: { bgColor: '#00e0b8', textAnim: 'none' } });
      L.text('29,90 €', 'Bloc blanc', { t0: 1, y: L.Y(w * 0.55 + 0.14), rot: -3, in: ['pop', 0.5], style: { size: 110, textAnim: 'none' } });
      L.text('Disponible en ligne', 'Discret', { t0: 1.5, y: L.Y(w * 0.55 + d), in: ['fade', 0.5] });
    } },
  { id: 'recipe', name: 'Recette en 3 étapes', cat: SOC, slots: 3, dur: 9, bg: solid('#000'),
    build(L) {
      const segs = seq(3, 3, 0.4);
      segs.forEach(([a, b], i) => L.media(i, { t0: a, t1: b, in: i ? ['fade', 0.4] : null, z: [1, 1.12], filter: 'naturel' }));
      L.deco(shade(0.5, 0.85), { name: 'Ombre' });
      const steps = ['Couper les légumes', 'Faire revenir à feu vif', 'Servir bien chaud'];
      segs.forEach(([a], i) => {
        const b = i < 2 ? a + 3 : 9;
        L.text(`ÉTAPE ${i + 1}`, 'Étiquette', { t0: a + 0.2, t1: b, y: L.Y(L.hn / 2 - L.pick(0.5, 0.36, 0.32)), in: ['pop', 0.4], style: { bgColor: '#ffb020', textAnim: 'none' } });
        L.text(steps[i], 'Présentation', { t0: a + 0.4, t1: b, y: L.Y(L.hn / 2 - L.pick(0.32, 0.2, 0.17)), style: { align: 'center', deco: 'none', sub: null } });
      });
    } },
  { id: 'postcard', name: 'Carte postale', cat: SOC, slots: 2, dur: 8, bg: all(solid('#dfeef2'), dots('rgba(20,70,90,.12)', 0.04, 0.003)),
    build(L) {
      const w = L.pick(0.82, 0.66, 1.0), h = L.pick(0.6, 0.48, 0.62);
      L.media(0, { ...box(L, 0, L.pick(-0.1, -0.06, -0.05), w, h), bw: 18, bc: '#fffdf7', sh: 0.6, rot: -3, in: ['zoomOut', 0.7] });
      L.deco(stamp('#e85d3a'), { x: L.X(w / 2 - 0.08), y: L.Y(-h / 2 - 0.12), rot: 8, t0: 0.8, in: ['pop', 0.5], name: 'Timbre' });
      polaroid(L, 1, { cx: L.land ? 0.62 : -0.22, cy: L.pick(0.48, 0.32, 0.25), size: L.pick(0.36, 0.3, 0.32), rot: 7, t0: 1.3 });
      L.text('Bons baisers de', 'Manuscrit', { t0: 1.8, y: L.Y(L.pick(0.4, 0.3, 0.35)), x: L.X(L.land ? -0.35 : 0.18), style: { color: '#1f4e5f', shadow: false, size: 60 } });
      L.text('LISBONNE', 'Grand titre', { t0: 2.1, y: L.Y(L.pick(0.52, 0.4, 0.45)), x: L.X(L.land ? -0.35 : 0.18), in: ['fade', 0.5], style: { color: '#e85d3a', shadow: false, size: 90, sub: null, textAnim: 'none' } });
    } },
  { id: 'birthday', name: 'Anniversaire', cat: SOC, slots: 2, dur: 8, bg: all(lin(['#ffe5ec', '#ffc2d1'], 90), confetti(['#ff5d8f', '#ffd23f', '#3a86ff', '#06d6a0'], 90, 3)),
    build(L) {
      const s = L.pick(0.5, 0.42, 0.42);
      polaroid(L, 0, { cx: L.land ? -0.45 : -0.15, cy: L.pick(-0.12, -0.05, 0.05), size: s, rot: -8 });
      polaroid(L, 1, { cx: L.land ? 0.45 : 0.17, cy: L.pick(0.38, 0.22, 0.05), size: s, rot: 6, t0: 0.6 });
      L.text('Joyeux\nanniversaire !', 'Rebond', { t0: 1, y: L.Y(L.pick(-0.66, -0.37, -0.36)), style: { font: 'Fredoka', weight: 700, upper: false, size: 105, color: '#ffffff', stroke: '#ff2d87', strokeW: 12, sub: { size: 78 } } });
      L.deco(confetti(['#ff5d8f', '#ffd23f', '#3a86ff', '#7b2ff7'], 60, 11), { keys: [[0, { y: -0.6 }], [8, { y: 0.15 }]], name: 'Confettis' });
    } },
  { id: 'event', name: 'Annonce événement', cat: SOC, slots: 1, dur: 7, bg: solid('#111111'),
    build(L) {
      const h = L.pick(0.95, 0.55, 0.62);
      L.media(0, L.land ? { x: 0.22, w: 0.56, h: 1, in: ['slideLeft', 0.8] } : { y: L.Y(-L.hn / 2 + h / 2), h: L.Y(h), in: ['slideDown', 0.8] });
      const tx = L.land ? -0.28 : 0, ty0 = L.land ? -0.22 : L.Y(-L.hn / 2 + h + 0.18);
      L.text('SAM. 14 JUIN', 'Grand titre', { t0: 0.6, x: tx, y: ty0, in: ['slideUp', 0.5], style: { size: 110, color: '#d4ff3f', shadow: false, sub: null, textAnim: 'none' } });
      L.text("Soirée d'ouverture", 'Présentation', { t0: 0.9, x: tx, y: ty0 + L.Y(0.17), style: { align: 'center', deco: 'none', size: 64, sub: null } });
      L.text('20 h, entrée libre', 'Discret', { t0: 1.2, x: tx, y: ty0 + L.Y(0.3), in: ['fade', 0.5] });
    } },
  { id: 'realestate', name: 'Visite immobilière', cat: SOC, slots: 4, dur: 10, bg: solid('#f5f5f2'),
    build(L) {
      seq(4, 2.5, 0.5).forEach(([a, b], i) => L.media(i, { t0: a, t1: b, in: i ? ['slideRight', 0.5] : ['fade', 0.5], z: [1, 1.12], filter: 'lumineux' }));
      L.deco(block('rgba(255,255,255,.94)', 0.06, L.pick(0.74, 0.68, 0.66), 0.88, L.pick(0.19, 0.25, 0.27), 0.03), { t0: 0.5, in: ['slideUp', 0.6], name: 'Encart' });
      const y0 = L.pick(0.74 + 0.095, 0.68 + 0.125, 0.66 + 0.135) - 0.5;
      L.text('À VENDRE', 'Étiquette', { t0: 0.8, y: y0 - L.Y(0.09), style: { bgColor: '#1b4332', color: '#fff', textAnim: 'none', size: 44 } });
      L.text('320 000 €', 'Grand titre', { t0: 1, y: y0 + L.Y(0.03), in: ['fade', 0.5], style: { color: '#1b4332', shadow: false, size: 90, sub: null, textAnim: 'none' } });
      L.text('3 pièces, 68 m², balcon', 'Discret', { t0: 1.2, y: y0 + L.Y(0.12), style: { color: '#444', shadow: false, size: 44 } });
    } },
  { id: 'sport', name: 'Énergie sport', cat: SOC, slots: 2, dur: 7, bg: all(solid('#101010'), stripes('rgba(212,255,63,.13)', 0.05, -25)),
    build(L) {
      const c = cells(L, 2, { gap: 0.05, pad: 0.06 });
      c.forEach((b, i) => L.media(i, { ...b, rot: -5, bw: 9, bc: '#d4ff3f', t0: i * 0.3, in: [i ? 'slideRight' : 'slideLeft', 0.5], loop: 'shake', loopSpeed: 0.25 }));
      L.text('SANS LIMITES', 'Grand titre', { t0: 0.9, rot: -5, in: ['pop', 0.4], style: { font: 'Anton', size: 150, italic: true, color: '#d4ff3f', stroke: '#000', strokeW: 12, sub: null, textAnim: 'none' } });
    } },
  { id: 'lookbook', name: 'Lookbook', cat: SOC, slots: 3, dur: 9, bg: solid('#efebe4'),
    build(L) {
      const c = cells(L, 3, { gap: 0.04, pad: 0.07, dir: L.port ? 'cols' : 'cols' });
      c.forEach((b, i) => L.media(i, { ...b, h: b.h * L.pick(0.62, 0.72, 0.78), y: L.Y(0.06), bw: 3, bc: '#1a1a1a', t0: i * 0.35, in: ['slideUp', 0.7], z: [1.08, 1] }));
      L.text('Lookbook\nNouvelle collection', 'Élégant', { t0: 1.2, y: L.Y(L.pick(-0.6, -0.4, -0.38)), style: { color: '#1a1a1a', shadow: false, size: 100, deco: 'none', sub: { color: '#555' } } });
    } },
  { id: 'interview', name: 'Interview à deux', cat: SOC, slots: 2, dur: 8, bg: solid('#17171c'),
    build(L) {
      const c = cells(L, 2, { gap: 0.03, pad: 0.04 });
      c.forEach((b, i) => {
        L.media(i, { ...b, r: 0.05, t0: i * 0.2, in: ['fade', 0.5], volume: 1 });
        L.text(i ? 'Hugo\nInvité' : 'Camille\nAnimatrice', 'Présentation', { t0: 0.8 + i * 0.2, x: b.x, y: b.y + b.h / 2 - L.Y(0.16), style: { size: 52, align: 'center', deco: 'none', bg: true, bgShape: 'block', bgColor: '#000', bgOpacity: 0.55, sub: { size: 34 } } });
      });
    } },
  { id: 'vlog', name: 'Vlog du jour', cat: SOC, slots: 3, dur: 9, bg: all(solid('#f6efe4'), gridLines('rgba(80,60,40,.08)', 0.06, 0.002)),
    build(L) {
      const s = L.pick(0.5, 0.4, 0.42);
      const P = L.land ? [[-0.65, 0, -6], [0, 0.05, 4], [0.65, -0.02, -3]] : [[-0.12, -0.42, -6], [0.14, 0.05, 5], [-0.08, 0.5, -3]];
      P.forEach(([cx, cy, r], i) => polaroid(L, i, { cx, cy, size: s, rot: r, t0: i * 0.9 }));
      L.text('Mon dimanche', 'Manuscrit', { t0: 0.3, y: L.Y(-L.hn / 2 + L.pick(0.14, 0.1, 0.1)), style: { color: '#4a3424', shadow: false } });
      L.text('DIM. 10:42', 'Terminal', { t0: 0.6, y: L.Y(L.hn / 2 - 0.08), style: { size: 38, glow: 0, color: '#c0563a', stroke: '#000', strokeW: 0, textAnim: 'none' } });
    } },

  // ===================== AMBIANCES =====================
  { id: 'neon', name: 'Néon de nuit', cat: MOOD, slots: 2, dur: 8, bg: all(solid('#07060d'), gridLines('rgba(255,43,214,.14)', 0.08, 0.002)),
    build(L) {
      const c = cells(L, 2, { gap: 0.12, pad: L.pick(0.16, 0.12, 0.12) });
      c.forEach((b, i) => L.media(i, { ...b, r: 0.06, bw: 6, bc: i ? '#c9f7ff' : '#ffd6f7', gc: i ? '#00d0ff' : '#ff2bd6', sh: 1, t0: i * 0.4, in: ['fade', 0.5], filter: 'neonnuit' }));
      L.text('Ce soir', 'Néon bleu', { t0: 1, style: { size: 110 } });
    } },
  { id: 'vhs', name: 'Cassette vidéo', cat: MOOD, slots: 2, dur: 8, bg: solid('#000'),
    build(L) {
      seq(2, 4, 0.3).forEach(([a, b], i) => L.media(i, { t0: a, t1: b, filter: 'camescope', z: [1.02, 1.08], in: i ? ['blur', 0.3] : null }));
      L.deco(scanlines(0.16), { name: 'Lignes' });
      L.text('REC ●', 'VHS', { x: L.X(-L.wn / 2 + 0.2), y: L.Y(-L.hn / 2 + L.pick(0.2, 0.12, 0.12)), style: { size: 48, textAnim: 'none', color: '#ff3b3b' } });
      L.text('LECTURE ▶', 'VHS', { x: L.X(L.wn / 2 - 0.26), y: L.Y(-L.hn / 2 + L.pick(0.2, 0.12, 0.12)), style: { size: 40, textAnim: 'none' } });
      L.text('14 AOÛT 1996', 'VHS', { y: L.Y(L.hn / 2 - L.pick(0.22, 0.12, 0.12)), style: { size: 44, textAnim: 'none' } });
    } },
  { id: 'minimal', name: 'Galerie blanche', cat: MOOD, slots: 2, dur: 8, bg: solid('#fafafa'),
    build(L) {
      const w = L.pick(0.76, 0.62, 0.95), h = L.pick(1.0, 0.68, 0.62);
      seq(2, 4, 0.7).forEach(([a, b], i) => L.media(i, { ...box(L, 0, -0.03, w, h), t0: a, t1: b, r: 0.015, in: ['fade', 0.7], out: i ? null : ['fade', 0.7], z: [1, 1.08] }));
      L.text('Lumière d’hiver', 'Minimal', { t0: 0.8, y: L.Y(h / 2 + L.pick(0.12, 0.09, 0.08)), style: { color: '#111', size: 52, deco: 'none', font: 'Playfair Display', italic: true, weight: 700 } });
      L.text('Série n°1', 'Discret', { t0: 1.1, y: L.Y(h / 2 + L.pick(0.21, 0.16, 0.15)), style: { color: '#777', shadow: false, size: 34 } });
    } },
  { id: 'aurora', name: 'Aurore', cat: MOOD, slots: 2, dur: 8, bg: all(blobs('#0b1026', [['#5f2eea', 0.2, 0.25, 0.8], ['#00c2a8', 0.8, 0.7, 0.8], ['#ff4fa3', 0.6, 0.15, 0.5]]), grain(0.05)),
    build(L) {
      const w = L.pick(0.7, 0.55, 0.55), h = w * 1.25;
      L.media(0, { ...box(L, L.land ? -0.38 : -0.08, L.land ? 0 : -0.28, w, h), r: 0.12, sh: 0.8, in: ['blur', 0.8], loop: 'float', loopSpeed: 0.6 });
      L.media(1, { ...box(L, L.land ? 0.38 : 0.1, L.land ? 0.05 : 0.32, w * 0.8, h * 0.8), r: 0.5, sh: 0.8, t0: 0.6, in: ['blur', 0.8], loop: 'float', loopSpeed: 0.8 });
      L.text('Respire', 'Lueur douce', { t0: 1.4, y: L.Y(L.pick(L.hn / 2 - 0.14, L.hn / 2 - 0.1, L.hn / 2 - 0.1)), style: { size: 100 } });
    } },
  { id: 'noir', name: 'Film noir', cat: MOOD, slots: 2, dur: 8, bg: solid('#000'),
    build(L) {
      seq(2, 4, 0.8).forEach(([a, b], i) => L.media(i, { t0: a, t1: b, filter: 'filmnoir', in: ['fade', 0.8], out: i ? null : ['fade', 0.8], z: [1.15, 1], pan: [0.3, 0, -0.3, 0] }));
      L.deco(bars(L.pick(0.12, 0.1, 0.1)), { name: 'Bandes cinéma' });
      L.text('Minuit\nquelque part', 'Vintage', { t0: 1, t1: 3.6, in: ['fade', 0.8], out: ['fade', 0.5], style: { color: '#f1f1f1', hardShadowColor: '#000', size: 100, sub: { color: '#cfcfcf' } } });
    } },
  { id: 'summer', name: 'Été solaire', cat: MOOD, slots: 3, dur: 9, bg: lin(['#ffe29f', '#ffa99f', '#ff719a'], 160),
    build(L) {
      const s = L.pick(0.5, 0.46, 0.46);
      const P = L.land ? [[-0.62, 0.17], [0, 0.12], [0.62, 0.17]] : L.sq ? [[-0.3, -0.12], [0.02, 0.2], [0.33, -0.05]] : [[0, -0.24], [0, 0.21], [0, 0.66]];
      P.forEach(([cx, cy], i) => L.media(i, { ...box(L, cx, cy, s * (L.land ? 1 : 1.25), s * (L.land ? 1.2 : 0.8)), r: 0.5, sh: 0.5, t0: i * 0.35, in: ['pop', 0.6], filter: 'ete' }));
      L.text('Summer\ntime', 'Coucher de soleil', { t0: 1.3, y: L.Y(L.land ? -0.36 : L.sq ? -0.36 : -0.68), style: { size: L.port ? 120 : 90, sub: null } });
    } },
  { id: 'retro80', name: 'Années 80', cat: MOOD, slots: 2, dur: 8, bg: all(lin(['#1a0533', '#7b2ff7', '#ff6b9d'], 90), gridLines('rgba(255,230,109,.18)', 0.07, 0.003)),
    build(L) {
      const c = cells(L, 2, { gap: 0.08, pad: 0.1 });
      c.forEach((b, i) => L.media(i, { ...b, bw: 10, bc: '#ffe66d', sh: 0.8, t0: i * 0.4, in: ['zoomIn', 0.5], filter: '70s', rot: i ? 2 : -2 }));
      L.text('RETRO', 'Années 80', { t0: 1, in: ['pop', 0.5], style: { size: 140 } });
    } },
  { id: 'arcade', name: 'Niveau suivant', cat: MOOD, slots: 2, dur: 8, bg: all(solid('#0d0221'), dots('rgba(0,255,200,.18)', 0.05, 0.005)),
    build(L) {
      seq(2, 4, 0.3).forEach(([a, b], i) => L.media(i, { ...box(L, 0, 0.05, L.pick(0.86, 0.74, 1.3), L.pick(1.15, 0.7, 0.74)), t0: a, t1: b, bw: 12, bc: '#00ffc8', in: ['zoomIn', 0.3], filter: 'pop' }));
      L.text('NIVEAU 1', 'Pixel', { t1: 4, y: L.Y(-L.hn / 2 + L.pick(0.22, 0.1, 0.1)) });
      L.text('NIVEAU 2', 'Pixel', { t0: 4, y: L.Y(-L.hn / 2 + L.pick(0.22, 0.1, 0.1)) });
      L.text('PRESS START', 'Arcade', { t0: 6, y: L.Y(L.hn / 2 - L.pick(0.22, 0.1, 0.1)), style: { size: 48 } });
    } },
  { id: 'gold', name: 'Soirée dorée', cat: MOOD, slots: 2, dur: 8, bg: all(rad('#2a1d0a', '#050402'), confetti(['rgba(245,197,66,.55)', 'rgba(255,247,194,.45)'], 70, 5)),
    build(L) {
      const w = L.pick(0.62, 0.48, 0.5), h = w * 1.3;
      const P = L.land ? [[-0.42, 0.04], [0.42, 0.04]] : [[-0.17, -0.18], [0.18, 0.34]];
      P.forEach(([cx, cy], i) => L.media(i, { ...box(L, cx, cy, w, h), bw: 7, bc: '#e6be5a', sh: 0.9, t0: i * 0.5, in: ['fade', 0.8], rot: i ? 3 : -3 }));
      L.text('Édition\nspéciale', 'Or massif', { t0: 1.2, y: L.Y(L.pick(-0.72, -0.4, 0)), style: { size: 110 } });
    } },
  { id: 'spotlight', name: 'Projecteur', cat: MOOD, slots: 1, dur: 7, still: 2.4, bg: solid('#000'),
    build(L) {
      const s = L.pick(0.86, 0.62, 0.6);
      L.media(0, { ...box(L, 0, 0, s, s), r: 0.5, z: [1.2, 1], in: ['zoomIn', 1], keys: [[0, { scale: 0.6 }], [2.5, { scale: 1 }], [5, { scale: 3.2 }]] });
      L.text('Sous les projecteurs', 'Lettres en fondu', { t0: 0.8, t1: 4.6, y: L.Y(s / 2 + L.pick(0.15, 0.1, 0.1)), out: ['fade', 0.4], style: { size: 70 } });
    } },
  { id: 'swipeup', name: 'Défilement vertical', cat: SEQ, slots: 4, dur: 9, bg: solid('#0a0a0a'),
    build(L) {
      const w = L.pick(0.86, 0.7, 0.7), h = L.pick(0.62, 0.42, 0.42), step = h + 0.06;
      // les cartes montent comme un fil d'actualité : chacune passe au centre
      for (let i = 0; i < 4; i++) {
        L.media(i, { ...box(L, 0, i * step, w, h), r: 0.04, keys: [[0, { y: L.Y(i * step) }], [9, { y: L.Y(i * step - 3 * step) }]] });
      }
      L.text('Fil du jour', 'Pastille', { t0: 0.3, y: L.Y(-L.hn / 2 + 0.12) });
    } },
];
