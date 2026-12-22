// Crayon commun aux nouvelles collections du mode Image (objets 3D, illustrations, autocollants, décors, maquettes).
// Tout se dessine dans un repère de 100 unités de large, avec des tracés au format SVG (M L H V C Q Z, relatifs compris).
// Uniquement des primitives reprises par l'adaptateur Skia de l'iPhone ; aucune ombre floue native, dont l'échelle
// diffère d'un moteur à l'autre : les ombres douces sont faites de contours superposés.

const parsed = new Map();
export function parse(d) {
  let out = parsed.get(d);
  if (out) return out;
  out = [];
  const tk = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  let i = 0, op = '', x = 0, y = 0, sx = 0, sy = 0;
  const n = () => parseFloat(tk[i++]);
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) op = tk[i++];
    const rel = op === op.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    switch (op.toUpperCase()) {
      case 'M': x = ox + n(); y = oy + n(); sx = x; sy = y; out.push(['M', x, y]); op = rel ? 'l' : 'L'; break;
      case 'L': x = ox + n(); y = oy + n(); out.push(['L', x, y]); break;
      case 'H': x = ox + n(); out.push(['L', x, y]); break;
      case 'V': y = oy + n(); out.push(['L', x, y]); break;
      case 'C': { const a = [ox + n(), oy + n(), ox + n(), oy + n()]; x = ox + n(); y = oy + n(); out.push(['C', ...a, x, y]); break; }
      case 'Q': { const a = [ox + n(), oy + n()]; x = ox + n(); y = oy + n(); out.push(['Q', ...a, x, y]); break; }
      case 'Z': out.push(['Z']); x = sx; y = sy; if (i < tk.length && !/[a-zA-Z]/.test(tk[i])) throw Error(`Tracé incorrect après Z : ${d.slice(0, 60)}`); break;
      default: throw Error(`Tracé inconnu : ${op}`);
    }
  }
  if (parsed.size > 4000) parsed.clear();
  parsed.set(d, out);
  return out;
}
const f2 = (v) => Math.round(v * 100) / 100;

// ---------- couleurs ----------
export const hex = (c) => { const n = parseInt(String(c).slice(1), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** Éclaircit (k > 0) ou assombrit (k < 0) en gardant la couleur vive : les ombres des tons chauds restent chaudes, les gris restent gris. */
export function tone(c, k) {
  const [r, g, b] = hex(c), a = Math.abs(k), warm = Math.max(0, Math.min(1, (r - b) / 130)), t = k > 0 ? [255, 255, 255] : [r * (0.12 + 0.28 * warm), g * 0.1, b * 0.2 + 14];
  return `#${[r, g, b].map((v, i) => Math.round(v + (t[i] - v) * a).toString(16).padStart(2, '0')).join('')}`;
}
export const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
export const alpha = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
export const inkOn = (c) => { const [r, g, b] = hex(c); return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#1b1a22' : '#ffffff'; };

// ---------- tracés courants (texte SVG) ----------
const K = 0.5523;
/** Ellipse ; `rev` : sens inverse, pour percer un trou dans la forme qui la contient. */
export function ci(x, y, r, ry = r, rev = false) {
  const a = r * K, b = ry * K;
  return rev
    ? `M${f2(x + r)} ${f2(y)}C${f2(x + r)} ${f2(y - b)} ${f2(x + a)} ${f2(y - ry)} ${f2(x)} ${f2(y - ry)}C${f2(x - a)} ${f2(y - ry)} ${f2(x - r)} ${f2(y - b)} ${f2(x - r)} ${f2(y)}C${f2(x - r)} ${f2(y + b)} ${f2(x - a)} ${f2(y + ry)} ${f2(x)} ${f2(y + ry)}C${f2(x + a)} ${f2(y + ry)} ${f2(x + r)} ${f2(y + b)} ${f2(x + r)} ${f2(y)}Z`
    : `M${f2(x + r)} ${f2(y)}C${f2(x + r)} ${f2(y + b)} ${f2(x + a)} ${f2(y + ry)} ${f2(x)} ${f2(y + ry)}C${f2(x - a)} ${f2(y + ry)} ${f2(x - r)} ${f2(y + b)} ${f2(x - r)} ${f2(y)}C${f2(x - r)} ${f2(y - b)} ${f2(x - a)} ${f2(y - ry)} ${f2(x)} ${f2(y - ry)}C${f2(x + a)} ${f2(y - ry)} ${f2(x + r)} ${f2(y - b)} ${f2(x + r)} ${f2(y)}Z`;
}
export function re(x, y, w, h, r = 0) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  const o = r * (1 - K), X = x + w, Y = y + h;
  if (!r) return `M${x} ${y}H${X}V${Y}H${x}Z`;
  return `M${f2(x + r)} ${y}H${f2(X - r)}C${f2(X - o)} ${y} ${X} ${f2(y + o)} ${X} ${f2(y + r)}V${f2(Y - r)}C${X} ${f2(Y - o)} ${f2(X - o)} ${Y} ${f2(X - r)} ${Y}H${f2(x + r)}C${f2(x + o)} ${Y} ${x} ${f2(Y - o)} ${x} ${f2(Y - r)}V${f2(y + r)}C${x} ${f2(y + o)} ${f2(x + o)} ${y} ${f2(x + r)} ${y}Z`;
}
export const pg = (...p) => p.reduce((s, v, i) => s + (i % 2 ? ` ${f2(v)}` : `${i ? 'L' : 'M'}${f2(v)}`), '') + 'Z';
export function st(cx, cy, r, inner = 0.45, n = 5, rot = 0) {
  const p = [];
  for (let i = 0; i < n * 2; i++) { const a = rot - Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r * inner : r; p.push(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
  return pg(...p);
}
/** Courbe fermée passant par les points (Catmull-Rom). */
export function sm(pts, tension = 1) {
  const n = pts.length, t = tension / 6;
  let d = `M${f2(pts[0][0])} ${f2(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n], e = pts[(i + 2) % n];
    d += `C${f2(b[0] + (c[0] - a[0]) * t)} ${f2(b[1] + (c[1] - a[1]) * t)} ${f2(c[0] - (e[0] - b[0]) * t)} ${f2(c[1] - (e[1] - b[1]) * t)} ${f2(c[0])} ${f2(c[1])}`;
  }
  return d + 'Z';
}
/** Forme polaire lissée : r(angle) autour de (cx, cy). */
export const polar = (cx, cy, n, r) => sm(Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n - Math.PI / 2, q = r(a, i); return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; }));
/** Bord festonné (badge, fleur) à n arrondis. */
export const scallop = (cx, cy, r, n = 12, k = 0.09) => polar(cx, cy, n * 4, (a, i) => r * (1 - k + k * Math.cos(i * Math.PI / 2)));
export const heartD = (x, y, w, h = w * 0.92) => `M${f2(x + w / 2)} ${f2(y + h * 0.25)}C${f2(x + w * 0.42)} ${f2(y)} ${f2(x)} ${f2(y - h * 0.06)} ${f2(x)} ${f2(y + h * 0.33)}C${f2(x)} ${f2(y + h * 0.62)} ${f2(x + w * 0.32)} ${f2(y + h * 0.8)} ${f2(x + w / 2)} ${f2(y + h)}C${f2(x + w * 0.68)} ${f2(y + h * 0.8)} ${f2(x + w)} ${f2(y + h * 0.62)} ${f2(x + w)} ${f2(y + h * 0.33)}C${f2(x + w)} ${f2(y - h * 0.06)} ${f2(x + w * 0.58)} ${f2(y)} ${f2(x + w / 2)} ${f2(y + h * 0.25)}Z`;
/** Suite pseudo-aléatoire stable. */
export function rng(seed = 7) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// ---------- crayon ----------
export function pencil(ctx) {
  const trace = (d) => {
    ctx.beginPath();
    for (const c of parse(d)) {
      if (c[0] === 'M') ctx.moveTo(c[1], c[2]);
      else if (c[0] === 'L') ctx.lineTo(c[1], c[2]);
      else if (c[0] === 'C') ctx.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
      else if (c[0] === 'Q') ctx.quadraticCurveTo(c[1], c[2], c[3], c[4]);
      else ctx.closePath();
    }
  };
  const stops = (g, list) => { list.forEach((v, i) => (Array.isArray(v) ? g.addColorStop(v[0], v[1]) : g.addColorStop(list.length > 1 ? i / (list.length - 1) : 0, v))); return g; };
  const k = {
    ctx,
    /** Remplit un tracé. */
    p(d, fill) { trace(d); ctx.fillStyle = fill; ctx.fill(); },
    /** Contour arrondi. */
    s(d, color, width = 2, cap = 'round') { trace(d); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.stroke(); },
    c(x, y, r, fill, ry) { k.p(ci(x, y, r, ry), fill); },
    r(x, y, w, h, r, fill) { k.p(re(x, y, w, h, r), fill); },
    /** Dégradés : linéaire et radial, couleurs réparties également ou [position, couleur]. */
    l: (x0, y0, x1, y1, ...list) => stops(ctx.createLinearGradient(x0, y0, x1, y1), list),
    g: (x, y, r, ...list) => stops(ctx.createRadialGradient(x, y, 0, x, y, Math.max(0.01, r)), list),
    at(x, y, rot, scale, fn) { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot * Math.PI / 180); if (Array.isArray(scale)) ctx.scale(...scale); else if (scale !== 1) ctx.scale(scale, scale); fn(); ctx.restore(); },
    a(v, fn) { ctx.save(); ctx.globalAlpha *= v; fn(); ctx.restore(); },
    clip(d, fn) { ctx.save(); trace(d); ctx.clip(); fn(); ctx.restore(); },
    /** Texte centré, réduit s'il dépasse `max`. */
    t(text, x, y, size, color, max = 0, weight = 800, stroke = null, sw = 0) {
      ctx.save();
      ctx.translate(x, y);
      // taille de police constante : l'échelle est portée par le repère, donc même chasse partout
      ctx.font = `${weight} 40px "Montserrat", sans-serif`;
      let s = size / 40;
      const w = ctx.measureText(text).width * s;
      if (max && w > max) s *= max / w;
      ctx.scale(s, s);
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      if (stroke) { ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.lineWidth = sw / s; ctx.strokeText(text, 0, 14.3); }
      if (color) { ctx.fillStyle = color; ctx.fillText(text, 0, 14.3); }
      ctx.restore();
    },
    /** Ombre douce autour d'un tracé. */
    soft(d, a = 0.22, spread = 7, dx = 0, dy = 2.5) {
      ctx.save(); ctx.translate(dx, dy);
      const n = 6;
      for (let i = n; i > 0; i--) k.s(d, `rgba(20,14,40,${(a / n * 0.62).toFixed(3)})`, spread * 2 * i / n);
      k.p(d, `rgba(20,14,40,${(a * 0.6).toFixed(3)})`);
      ctx.restore();
    },
    /** Ombre au sol. */
    floor(cx = 50, y = 92, rx = 34, a = 0.3, ry = rx * 0.17) { ctx.save(); ctx.translate(cx, y); ctx.scale(1, ry / rx); k.c(0, 0, rx, k.g(0, 0, rx, [0, `rgba(24,16,48,${a})`], [0.55, `rgba(24,16,48,${a * 0.45})`], [1, 'rgba(24,16,48,0)'])); ctx.restore(); },
    /** Liseré clair en haut à gauche, sombre en bas à droite : donne du bombé à la face. */
    bevel(d, w = 2.4, hi = 0.55, lo = 0.28) {
      k.clip(d, () => {
        for (const [j, q] of [[1, 0.4], [0.5, 0.6]]) {
          ctx.save(); ctx.translate(-w * j * 0.5, -w * j * 0.7); k.s(d, `rgba(20,8,50,${lo * q})`, w * j * 1.7); ctx.restore();
          ctx.save(); ctx.translate(w * j * 0.5, w * j * 0.7); k.s(d, `rgba(255,255,255,${hi * q})`, w * j * 1.7); ctx.restore();
        }
      });
    },
    /** Objet épais : tranche extrudée, face éclairée, liseré et reflet. (dx, dy) : direction de la tranche. */
    ex(d, c, { dx = 3.5, dy = 6, box = [10, 10, 80, 80], side = tone(c, -0.42), gloss = 0.28, w = 2.6, face = null } = {}) {
      const n = Math.max(6, Math.ceil(Math.hypot(dx, dy) / 0.55));
      const deep = tone(side, -0.35);
      for (let i = n; i > 0; i--) { ctx.save(); ctx.translate(dx * i / n, dy * i / n); k.p(d, mix(side, deep, i / n)); ctx.restore(); }
      const [x, y, W, H] = box;
      k.p(d, face || k.l(x, y, x + W * 0.55, y + H, tone(c, 0.34), c, tone(c, -0.16)));
      if (gloss) k.clip(d, () => k.p(ci(x + W * 0.32, y + H * 0.05, W * 0.72, H * 0.42), k.l(0, y, 0, y + H * 0.46, `rgba(255,255,255,${gloss})`, 'rgba(255,255,255,0.02)')));
      if (w) k.bevel(d, w);
    },
    /** Solide de révolution : profil [[rayon, y], …] de haut en bas, éclairé comme un cylindre. */
    lathe(cx, prof, c, { flat = 0.16, top = true, metal = false, smooth = true, topColor = null } = {}) {
      const R = Math.max(...prof.map((v) => v[0])), a = prof[0], b = prof.at(-1);
      let d = `M${f2(cx - a[0])} ${a[1]}`;
      const side = (list, sgn) => {
        for (let i = 1; i < list.length; i++) {
          const p = list[i - 1], q = list[i];
          if (!smooth) { d += `L${f2(cx + sgn * q[0])} ${q[1]}`; continue; }
          const my = (p[1] + q[1]) / 2;
          d += `C${f2(cx + sgn * p[0])} ${f2(my)} ${f2(cx + sgn * q[0])} ${f2(my)} ${f2(cx + sgn * q[0])} ${q[1]}`;
        }
      };
      side(prof, -1);
      const e = b[0] * flat;
      d += `C${f2(cx - b[0])} ${f2(b[1] + e * 1.33)} ${f2(cx + b[0])} ${f2(b[1] + e * 1.33)} ${f2(cx + b[0])} ${b[1]}`;
      side([...prof].reverse(), 1);
      d += `C${f2(cx + a[0])} ${f2(a[1] - a[0] * flat * 1.33)} ${f2(cx - a[0])} ${f2(a[1] - a[0] * flat * 1.33)} ${f2(cx - a[0])} ${a[1]}Z`;
      const g = metal
        ? k.l(cx - R, 0, cx + R, 0, [0, tone(c, -0.5)], [0.12, tone(c, 0.2)], [0.24, tone(c, 0.75)], [0.36, c], [0.55, tone(c, -0.35)], [0.74, tone(c, 0.25)], [0.88, tone(c, -0.3)], [1, tone(c, -0.55)])
        : k.l(cx - R, 0, cx + R, 0, [0, tone(c, -0.28)], [0.2, tone(c, 0.12)], [0.36, tone(c, 0.42)], [0.55, c], [0.85, tone(c, -0.36)], [1, tone(c, -0.26)]);
      k.p(d, g);
      if (top) { k.c(cx, a[1], a[0], topColor || k.l(cx - a[0], 0, cx + a[0], 0, tone(c, 0.5), tone(c, 0.12)), a[0] * flat); }
      return d;
    },
    /** Boule éclairée. */
    ball(x, y, r, c, { shine = true, metal = false } = {}) {
      k.c(x, y, r, metal
        ? k.l(x, y - r, x, y + r, [0, tone(c, 0.7)], [0.38, tone(c, 0.15)], [0.5, tone(c, -0.6)], [0.62, tone(c, -0.1)], [1, tone(c, 0.45)])
        : k.g(x - r * 0.32, y - r * 0.38, r * 1.5, [0, tone(c, 0.62)], [0.35, tone(c, 0.12)], [0.62, c], [1, tone(c, -0.58)]));
      if (shine) k.at(x - r * 0.38, y - r * 0.5, -32, 1, () => k.c(0, 0, r * 0.3, k.g(0, 0, r * 0.3, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)'), r * 0.18));
      // lumière rebondie en bas à droite
      k.clip(ci(x, y, r), () => k.s(ci(x - r * 0.1, y - r * 0.12, r * 1.02), 'rgba(255,255,255,0.16)', r * 0.09));
    },
    /** Tube arrondi éclairé (anneaux, câbles, ressorts, anses). */
    tube(d, c, w) {
      k.s(d, tone(c, -0.45), w);
      ctx.save(); ctx.translate(-w * 0.05, -w * 0.07); k.s(d, tone(c, -0.12), w * 0.84); ctx.restore();
      ctx.save(); ctx.translate(-w * 0.1, -w * 0.13); k.s(d, tone(c, 0.16), w * 0.56); ctx.restore();
      ctx.save(); ctx.translate(-w * 0.15, -w * 0.19); k.s(d, tone(c, 0.55), w * 0.2); ctx.restore();
    },
  };
  return k;
}

/**
 * Fabrique une entrée du catalogue. `fn(k, c, H, part)` dessine dans 100 × H unités (H = 100 / ratio).
 * La boîte peut être étirée librement : le dessin suit.
 */
export function make(name, ratio, colors, fn, more = {}) {
  const H = 100 / ratio;
  return {
    name, ratio, colors, ...more,
    draw(ctx, w, h, c, part) {
      ctx.save();
      ctx.scale(w / 100, h / H);
      fn(pencil(ctx), colors.map((v, i) => c?.[i] || v), H, part);
      ctx.restore();
    },
  };
}
