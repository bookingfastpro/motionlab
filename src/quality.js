// Qualité vidéo : ajustement automatique, stabilisation, ralenti fluide (fondu d'images ou flux optique).
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { state, emit, checkpoint, mediaOf, importFiles, clipEnd, newId } from './state.js';
import { decodeMono } from './audio.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const once = (el, ev) => new Promise((res, rej) => {
  el.addEventListener(ev, res, { once: true });
  el.addEventListener('error', () => rej(new Error('Vidéo illisible')), { once: true });
});

async function openVideo(media) {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true; // iOS : jamais en plein écran
  v.preload = 'auto';
  v.src = media.previewUrl || media.url;
  await once(v, 'loadeddata');
  return v;
}
async function seek(v, t) {
  if (Math.abs(v.currentTime - t) < 1e-4) return;
  v.currentTime = t;
  await once(v, 'seeked');
}
const closeVideo = (v) => { v.removeAttribute('src'); v.load(); };

// ---------- ajustement automatique ----------
/** Analyse quelques images et règle exposition, contraste, balance des blancs et saturation. */
export async function autoAdjust(c) {
  const m = mediaOf(c);
  const W = 160;
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d', { willReadFrequently: true });
  const frames = [];
  if (m.type === 'image') {
    const img = new Image();
    img.src = m.url;
    await img.decode();
    cv.width = W; cv.height = Math.max(1, Math.round((W * img.naturalHeight) / img.naturalWidth));
    g.drawImage(img, 0, 0, cv.width, cv.height);
    frames.push(g.getImageData(0, 0, cv.width, cv.height).data);
  } else {
    const v = await openVideo(m);
    cv.width = W; cv.height = Math.max(1, Math.round((W * v.videoHeight) / v.videoWidth));
    for (const f of [0.2, 0.5, 0.8]) {
      await seek(v, c.in + (c.out - c.in) * f);
      g.drawImage(v, 0, 0, cv.width, cv.height);
      frames.push(g.getImageData(0, 0, cv.width, cv.height).data);
    }
    closeVideo(v);
  }
  const hist = new Uint32Array(256);
  let n = 0, ssat = 0, sl = 0;
  const px = []; // [saturation, r, g, b] des pixels ni trop sombres ni brûlés
  for (const d of frames) {
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      const l = Math.round(0.299 * r + 0.587 * gg + 0.114 * b);
      hist[l]++; sl += l; n++;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
      const sat = mx ? (mx - mn) / mx : 0;
      ssat += sat;
      if (l > 45 && mx < 245) px.push([sat, r, gg, b]);
    }
  }
  const pct = (p) => { let acc = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * p) return i; } return 255; };
  const lo = pct(0.01), hi = pct(0.99), mean = sl / n, sat = ssat / n;
  // niveaux : on étale doucement l'histogramme [lo, hi] vers [16, 235] (contraste qui pivote autour du gris moyen)
  const span = Math.max(20, hi - lo);
  const k = clamp((219 * lo / span + 112) / 128, 0.88, 1.35);
  const bm = clamp(219 / (k * span), 0.85, 1.6);
  // balance des blancs : on regarde seulement les pixels les moins colorés (blancs, gris, nuages),
  // supposés neutres. Un paysage plein de ciel ou d'eau n'est donc pas pris pour une « dominante bleue ».
  let wb = null;
  if (px.length > 200) {
    px.sort((p1, p2) => p1[0] - p2[0]);
    const take = px.slice(0, Math.max(50, Math.floor(px.length * 0.06)));
    let nr = 0, ng = 0, nb = 0;
    for (const [, r, gg, b] of take) { nr += r; ng += gg; nb += b; }
    nr /= take.length; ng /= take.length; nb /= take.length;
    const na = (nr + ng + nb) / 3;
    // on ne corrige que si ces pixels « neutres » ont vraiment une teinte, et jamais plus de ±15 %
    const g3 = [na / nr, na / ng, na / nb].map((x) => clamp(1 + (x - 1) * 0.7, 0.85, 1.15));
    if (Math.max(...g3.map((x) => Math.abs(x - 1))) > 0.025) wb = g3.map((x) => +x.toFixed(3));
  }
  const auto = {
    on: true,
    amount: 100,
    brightness: Math.round((bm - 1) * 100),
    contrast: Math.round((k - 1) * 100),
    saturation: sat < 0.15 ? 18 : sat < 0.25 ? 8 : 0,
    wb,
  };
  checkpoint();
  // réglage séparé : il ne touche pas à l'onglet Couleur et se désactive d'un clic
  c.quality = { ...(c.quality || {}), auto };
  delete c.quality.wb;
  emit();
  return { ...auto, mean: Math.round(mean) };
}

// ---------- stabilisation ----------
const SW = 192; // largeur d'analyse

export function grayOf(g, w, h) {
  const d = g.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return out;
}

/** Mouvement du contenu entre deux images (translation en px + rotation en radians), par blocs. */
export function estimateMotion(a, b, W, H) {
  const P = 12, R = 10, vectors = [];
  const nx = 6, ny = 4;
  for (let gy = 0; gy < ny; gy++) {
    for (let gx = 0; gx < nx; gx++) {
      const px = Math.round(R + ((W - 2 * R - P) * (gx + 0.5)) / nx);
      const py = Math.round(R + ((H - 2 * R - P) * (gy + 0.5)) / ny);
      // on ignore les zones unies (ciel, mur) : impossible d'y suivre un mouvement
      let mean = 0, varc = 0;
      for (let j = 0; j < P; j += 2) for (let i = 0; i < P; i += 2) mean += a[(py + j) * W + px + i];
      mean /= (P / 2) * (P / 2);
      for (let j = 0; j < P; j += 2) for (let i = 0; i < P; i += 2) varc += (a[(py + j) * W + px + i] - mean) ** 2;
      if (varc / ((P / 2) * (P / 2)) < 40) continue;
      const sad = (dx, dy) => {
        let s = 0;
        for (let j = 0; j < P; j += 2) {
          const ra = (py + j) * W + px, rb = (py + j + dy) * W + px + dx;
          for (let i = 0; i < P; i += 2) s += Math.abs(a[ra + i] - b[rb + i]);
        }
        return s;
      };
      let best = Infinity, bx = 0, by = 0;
      for (let dy = -R; dy <= R; dy++) {
        if (py + dy < 0 || py + dy + P >= H) continue;
        for (let dx = -R; dx <= R; dx++) {
          if (px + dx < 0 || px + dx + P >= W) continue;
          const s = sad(dx, dy) + (Math.abs(dx) + Math.abs(dy)) * 0.5;
          if (s < best) { best = s; bx = dx; by = dy; }
        }
      }
      // précision sous le pixel (parabole sur les voisins)
      let fx = bx, fy = by;
      if (Math.abs(bx) < R && Math.abs(by) < R) {
        const l = sad(bx - 1, by), r = sad(bx + 1, by), u = sad(bx, by - 1), d = sad(bx, by + 1), c0 = sad(bx, by);
        if (l + r - 2 * c0 > 0) fx += clamp((l - r) / (2 * (l + r - 2 * c0)), -0.5, 0.5);
        if (u + d - 2 * c0 > 0) fy += clamp((u - d) / (2 * (u + d - 2 * c0)), -0.5, 0.5);
      }
      vectors.push({ x: px + P / 2, y: py + P / 2, dx: fx, dy: fy });
    }
  }
  if (vectors.length < 3) return { dx: 0, dy: 0, da: 0 };
  const med = (arr) => { const s = [...arr].sort((p, q) => p - q); return s[s.length >> 1]; };
  const mx = med(vectors.map((v) => v.dx)), my = med(vectors.map((v) => v.dy));
  const inl = vectors.filter((v) => Math.abs(v.dx - mx) < 2.5 && Math.abs(v.dy - my) < 2.5);
  const tx = inl.reduce((s, v) => s + v.dx, 0) / inl.length, ty = inl.reduce((s, v) => s + v.dy, 0) / inl.length;
  const cx = W / 2, cy = H / 2;
  let num = 0, den = 0;
  for (const v of inl) {
    const rx = v.x - cx, ry = v.y - cy;
    num += rx * (v.dy - ty) - ry * (v.dx - tx);
    den += rx * rx + ry * ry;
  }
  return { dx: tx, dy: ty, da: den ? clamp(num / den, -0.05, 0.05) : 0 };
}

export const STAB_LEVELS = { legere: ['Légère', 0.5], normale: ['Normale', 1], forte: ['Forte', 2] };

/**
 * Analyse le tremblement d'un clip vidéo et enregistre la correction à appliquer (`c.stab`).
 * La correction est appliquée au rendu : rien n'est réencodé.
 */
export async function stabilize(c, level = 'normale', onProgress) {
  const m = mediaOf(c);
  const v = await openVideo(m);
  const H = Math.max(16, Math.round((SW * v.videoHeight) / v.videoWidth));
  const cv = document.createElement('canvas');
  cv.width = SW; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const fps = 30;
  const n = Math.max(2, Math.floor((c.out - c.in) * fps));
  const traj = [];
  let X = 0, Y = 0, A = 0, prev = null;
  for (let i = 0; i <= n; i++) {
    const t = Math.min(c.out - 0.01, c.in + i / fps);
    await seek(v, t);
    g.drawImage(v, 0, 0, SW, H);
    const cur = grayOf(g, SW, H);
    if (prev) {
      const mv = estimateMotion(prev, cur, SW, H);
      X += mv.dx; Y += mv.dy; A += mv.da;
    }
    traj.push({ t, X, Y, A });
    prev = cur;
    onProgress?.(i / n);
  }
  closeVideo(v);
  // trajectoire lissée (moyenne glissante gaussienne) : c'est le mouvement « voulu » de la caméra
  const rad = Math.max(1, Math.round(STAB_LEVELS[level][1] * fps));
  const samples = traj.map((p, i) => {
    let sx = 0, sy = 0, sa = 0, sw = 0;
    for (let j = Math.max(0, i - rad); j <= Math.min(traj.length - 1, i + rad); j++) {
      const w = Math.exp(-(((j - i) / (rad / 2)) ** 2));
      sx += traj[j].X * w; sy += traj[j].Y * w; sa += traj[j].A * w; sw += w;
    }
    return { t: p.t, dx: (sx / sw - p.X) / SW, dy: (sy / sw - p.Y) / H, da: sa / sw - p.A };
  });
  // agrandissement nécessaire pour ne jamais voir les bords (95e percentile)
  const need = samples.map((s) => 1 + 2 * Math.max(Math.abs(s.dx), Math.abs(s.dy)) + Math.abs(s.da) * 1.2).sort((a, b) => a - b);
  const zoom = clamp(need[Math.floor(need.length * 0.95)] || 1, 1.02, 1.3);
  checkpoint();
  c.stab = { level, zoom, samples };
  emit();
  const shake = samples.reduce((s, p) => s + Math.hypot(p.dx * 1000, p.dy * 1000), 0) / samples.length;
  return { zoom, shake };
}

/** Correction de stabilisation au temps `t` du média. */
export function stabAt(stab, t) {
  const s = stab.samples;
  if (!s.length) return { dx: 0, dy: 0, da: 0 };
  if (t <= s[0].t) return s[0];
  if (t >= s[s.length - 1].t) return s[s.length - 1];
  let i = 0;
  while (s[i + 1].t < t) i++;
  const a = s[i], b = s[i + 1], k = (t - a.t) / (b.t - a.t);
  return { dx: a.dx + (b.dx - a.dx) * k, dy: a.dy + (b.dy - a.dy) * k, da: a.da + (b.da - a.da) * k };
}

// ---------- ralenti fluide ----------
const FW = 240; // largeur de calcul du flux optique
const BS = 8; // taille des blocs

/** Flux optique par blocs entre deux images en niveaux de gris (déplacement de A vers B, en px de calcul). */
function opticalFlow(a, b, W, H) {
  const R = 10;
  const bw = Math.ceil(W / BS), bh = Math.ceil(H / BS);
  const fx = new Float32Array(bw * bh), fy = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const x0 = bx * BS, y0 = by * BS;
      const sad = (dx, dy) => {
        let s = 0;
        for (let j = 0; j < BS; j += 2) {
          const y = Math.min(H - 1, y0 + j), yb = Math.min(H - 1, Math.max(0, y + dy));
          for (let i = 0; i < BS; i += 2) {
            const x = Math.min(W - 1, x0 + i), xb = Math.min(W - 1, Math.max(0, x + dx));
            s += Math.abs(a[y * W + x] - b[yb * W + xb]);
          }
        }
        return s;
      };
      let best = sad(0, 0) - 8, mx = 0, my = 0; // préférence légère pour « rien ne bouge »
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          if (!dx && !dy) continue;
          const s = sad(dx, dy) + (Math.abs(dx) + Math.abs(dy)) * 0.6;
          if (s < best) { best = s; mx = dx; my = dy; }
        }
      }
      fx[by * bw + bx] = mx; fy[by * bw + bx] = my;
    }
  }
  // lissage : chaque bloc prend la médiane de ses voisins (enlève les vecteurs aberrants)
  const sx = new Float32Array(fx), sy = new Float32Array(fy);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const vx = [], vy = [];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const xx = x + i, yy = y + j;
        if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue;
        vx.push(fx[yy * bw + xx]); vy.push(fy[yy * bw + xx]);
      }
      vx.sort((p, q) => p - q); vy.sort((p, q) => p - q);
      sx[y * bw + x] = vx[vx.length >> 1]; sy[y * bw + x] = vy[vy.length >> 1];
    }
  }
  return { fx: sx, fy: sy, bw, bh };
}

/** Image intermédiaire entre A et B (ImageData de même taille) au temps α (0 = A, 1 = B). */
function interpolate(A, B, out, alpha, flow, scale) {
  const { width: W, height: H } = out;
  const a = A.data, b = B.data, o = out.data;
  if (!flow) {
    for (let i = 0; i < o.length; i++) o[i] = a[i] + (b[i] - a[i]) * alpha;
    return;
  }
  const { fx, fy, bw, bh } = flow;
  const k = scale; // px de sortie par px de calcul
  for (let y = 0; y < H; y++) {
    const gyf = (y / k) / BS - 0.5;
    const gy0 = Math.max(0, Math.min(bh - 1, Math.floor(gyf))), gy1 = Math.min(bh - 1, gy0 + 1), ty = clamp(gyf - gy0, 0, 1);
    for (let x = 0; x < W; x++) {
      const gxf = (x / k) / BS - 0.5;
      const gx0 = Math.max(0, Math.min(bw - 1, Math.floor(gxf))), gx1 = Math.min(bw - 1, gx0 + 1), tx = clamp(gxf - gx0, 0, 1);
      const i00 = gy0 * bw + gx0, i01 = gy0 * bw + gx1, i10 = gy1 * bw + gx0, i11 = gy1 * bw + gx1;
      const vx = ((fx[i00] * (1 - tx) + fx[i01] * tx) * (1 - ty) + (fx[i10] * (1 - tx) + fx[i11] * tx) * ty) * k;
      const vy = ((fy[i00] * (1 - tx) + fy[i01] * tx) * (1 - ty) + (fy[i10] * (1 - tx) + fy[i11] * tx) * ty) * k;
      const ax = clamp(Math.round(x - alpha * vx), 0, W - 1), ay = clamp(Math.round(y - alpha * vy), 0, H - 1);
      const bx = clamp(Math.round(x + (1 - alpha) * vx), 0, W - 1), by = clamp(Math.round(y + (1 - alpha) * vy), 0, H - 1);
      const ia = (ay * W + ax) * 4, ib = (by * W + bx) * 4, io = (y * W + x) * 4;
      o[io] = a[ia] + (b[ib] - a[ia]) * alpha;
      o[io + 1] = a[ia + 1] + (b[ib + 1] - a[ia + 1]) * alpha;
      o[io + 2] = a[ia + 2] + (b[ib + 2] - a[ia + 2]) * alpha;
      o[io + 3] = 255;
    }
  }
}

async function pickEncoder(w, h) {
  const fps = 30;
  for (const [codec, muxCodec] of [['avc1.640028', 'avc'], ['avc1.4d401f', 'avc'], ['vp09.00.31.08', 'vp9']]) {
    const cfg = { codec, width: w, height: h, bitrate: Math.round(w * h * fps * 0.15), framerate: fps };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, muxCodec }; } catch { /* suivant */ }
  }
  throw new Error('Ce navigateur ne sait pas encoder de vidéo (utilise Chrome ou Edge)');
}

export const SMOOTH_MODES = { flow: 'Flux optique (le plus fluide)', blend: 'Fondu d\'images (plus rapide)' };

/**
 * Crée une version ralentie et fluide du clip : de nouvelles images sont calculées entre les images d'origine.
 * Le clip utilise ensuite cette nouvelle vidéo ; le son d'origine, ralenti, est gardé sur une piste audio.
 */
export async function smoothSlowmo(c, factor, mode, onProgress) {
  if (!('VideoEncoder' in window)) throw new Error('Ce navigateur ne sait pas encoder de vidéo (utilise Chrome ou Edge)');
  const m = mediaOf(c);
  const v = await openVideo(m);
  const SRC_FPS = 30, OUT_FPS = 30;
  const k0 = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
  const W = Math.round((v.videoWidth * k0) / 2) * 2, H = Math.round((v.videoHeight * k0) / 2) * 2;
  const fh = Math.max(8, Math.round((FW * H) / W));
  const { cfg, muxCodec } = await pickEncoder(W, H);
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: muxCodec, width: W, height: H }, fastStart: 'in-memory' });
  let encErr = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { encErr = e; } });
  enc.configure(cfg);

  const big = document.createElement('canvas'); big.width = W; big.height = H;
  const bg = big.getContext('2d', { willReadFrequently: true });
  const small = document.createElement('canvas'); small.width = FW; small.height = fh;
  const sg = small.getContext('2d', { willReadFrequently: true });
  const grab = async (idx) => {
    await seek(v, Math.min(c.out - 0.001, (idx + 0.5) / SRC_FPS));
    bg.drawImage(v, 0, 0, W, H);
    sg.drawImage(v, 0, 0, FW, fh);
    return { idx, img: bg.getImageData(0, 0, W, H), gray: grayOf(sg, FW, fh) };
  };

  const srcDur = c.out - c.in;
  const total = Math.max(2, Math.round((srcDur / factor) * OUT_FPS));
  const out = new ImageData(W, H);
  let A = null, B = null, flow = null;
  for (let j = 0; j < total; j++) {
    if (encErr) throw encErr;
    const tSrc = c.in + (j / OUT_FPS) * factor;
    const f = tSrc * SRC_FPS - 0.5;
    const ia = Math.max(0, Math.floor(f)), alpha = clamp(f - ia, 0, 1);
    if (!A || A.idx !== ia) {
      A = B && B.idx === ia ? B : await grab(ia);
      B = null; flow = null;
    }
    if (alpha > 0.02 && !B) {
      B = await grab(ia + 1);
      if (mode === 'flow') flow = opticalFlow(A.gray, B.gray, FW, fh);
    }
    if (alpha <= 0.02 || !B) out.data.set(A.img.data);
    else interpolate(A.img, B.img, out, alpha, mode === 'flow' ? flow : null, W / FW);
    bg.putImageData(out, 0, 0);
    const frame = new VideoFrame(big, { timestamp: Math.round((j * 1e6) / OUT_FPS), duration: Math.round(1e6 / OUT_FPS) });
    enc.encode(frame, { keyFrame: j % 60 === 0 });
    frame.close();
    while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 5));
    onProgress?.(j / total);
  }
  await enc.flush();
  muxer.finalize();
  closeVideo(v);
  if (encErr) throw encErr;

  const name = `${m.name.replace(/\.\w+$/, '')} (ralenti ${factor}×).mp4`;
  const [id] = await importFiles([new File([target.buffer], name, { type: 'video/mp4' })]);
  if (!id) throw new Error('La vidéo créée est illisible');
  const nm = state.media.find((x) => x.id === id);

  const oldEnd = clipEnd(c);
  // le son d'origine, ralenti au même rythme, reste sur une piste audio
  const hasSound = c.volume > 0 && !!(await decodeMono(m, 8000));
  checkpoint();
  if (hasSound) {
    const newLen = srcDur / factor;
    let track = state.tracks.find((t) => t.kind === 'audio' &&
      !state.clips.some((o) => o.track === t.id && o.start < c.start + newLen && clipEnd(o) > c.start));
    if (!track) { track = { id: 'A' + (state.tracks.filter((t) => t.kind === 'audio').length + 1), kind: 'audio' }; state.tracks.push(track); }
    state.clips.push({ ...JSON.parse(JSON.stringify(c)), id: newId('c'), track: track.id, audioOnly: true, speed: factor, stab: null });
  }
  c.mediaId = id;
  c.in = 0;
  c.out = nm.duration;
  c.speed = 1;
  c.stab = null;
  c.smooth = { factor, mode };
  // les clips suivants de la piste se décalent
  const delta = clipEnd(c) - oldEnd;
  for (const o of state.clips) if (o !== c && o.track === c.track && o.start >= oldEnd - 1e-3) o.start += delta;
  emit();
  return { frames: total, duration: nm.duration, size: target.buffer.byteLength };
}
