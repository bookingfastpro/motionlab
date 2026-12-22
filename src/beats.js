// Tempo et grille des temps forts d'une musique, à partir de ses échantillons mono.
// Aucun appel au navigateur : le même calcul sert au web, à Windows et à l'iPhone.
const FPS = 100; // enveloppe à 10 ms

/** `pause` rend la main entre deux tranches, pour ne pas figer l'interface. */
export async function beatGrid(raw, sr, pause = () => Promise.resolve()) {
  const hop = sr / FPS, n = Math.ceil(raw.length / hop);
  if (n < FPS * 2) return null;
  // passe-bas à 180 Hz : la grosse caisse
  const w = 2 * Math.PI * 180 / sr, alpha = Math.sin(w) / (2 * 10 ** (1 / 20)), cos = Math.cos(w), a0 = 1 + alpha;
  const b0 = (1 - cos) / 2 / a0, b1 = (1 - cos) / a0, a1 = -2 * cos / a0, a2 = (1 - alpha) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, total = 0;
  const onset = new Float32Array(n);
  let lastLow = 0, lastAll = 0;
  for (let f = 0; f < n; f++) {
    const a = Math.round(f * hop), b = Math.min(raw.length, Math.round((f + 1) * hop));
    let low = 0, all = 0;
    for (let i = a; i < b; i++) {
      const x = raw[i], y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      low += y * y; all += x * x;
    }
    total += all;
    const m = Math.max(1, b - a), l = Math.log1p(Math.sqrt(low / m) * 100), g = Math.log1p(Math.sqrt(all / m) * 100);
    // attaque : hausse d'énergie, basses favorisées
    if (f) onset[f] = Math.max(0, l - lastLow) * 1.5 + Math.max(0, g - lastAll);
    lastLow = l; lastAll = g;
    if (f % 1500 === 1499) await pause();
  }
  if (total / raw.length < 1e-8) return null; // silence
  // autocorrélation pour le tempo (70–180 BPM), avec une préférence douce autour de 120
  const minLag = Math.round(60 / 180 * FPS), maxLag = Math.round(60 / 70 * FPS);
  let best = minLag, top = -Infinity;
  const scores = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += onset[i] * onset[i - lag];
    const bpm = 60 * FPS / lag;
    scores[lag] = s * Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    if (scores[lag] > top) { top = scores[lag]; best = lag; }
    if (lag % 8 === 0) await pause();
  }
  if (!(top > 0)) return null;
  // précision sous l'échantillon (interpolation parabolique)
  let lag = best;
  const l = scores[best - 1], c = scores[best], r = scores[best + 1];
  if (l != null && r != null && l - 2 * c + r !== 0) lag = best + 0.5 * (l - r) / (l - 2 * c + r);
  // phase, et tempo affiné : une erreur infime se verrait au bout d'une minute, la grille est donc
  // essayée sur tout le morceau avec des tempos très proches
  let phase = 0, sum = -Infinity;
  const rough = lag, range = 0.6, step = Math.max(0.002, Math.min(0.05, rough / n));
  let turn = 0;
  for (let l2 = rough - range; l2 <= rough + range; l2 += step) {
    const count = Math.floor((n - Math.ceil(l2)) / l2);
    for (let ph = 0; ph < Math.ceil(l2); ph++) {
      let s = 0;
      for (let k = 0; k <= count; k++) { const t = ph + k * l2, f = Math.floor(t), q = t - f; s += onset[f] * (1 - q) + (onset[f + 1] || 0) * q; }
      s /= count + 1;
      if (s > sum) { sum = s; phase = ph; lag = l2; }
    }
    if (++turn % 8 === 0) await pause();
  }
  const beats = [];
  for (let t = phase; t < n; t += lag) beats.push(t / FPS);
  return { bpm: Math.round(60 * FPS / lag), beats };
}
