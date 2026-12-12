// Nettoyage de la voix : réduction du bruit de fond et isolation de la voix, par analyse spectrale.
//
// Le son est découpé en tranches de 43 ms qui se chevauchent ; pour chaque fréquence, on estime le niveau
// du bruit de fond (ce qui reste quand personne ne parle : souffle, vent, ventilation, ronronnement…)
// puis on atténue ce qui ne dépasse pas ce niveau. « Isoler la voix » va plus loin : il ne garde que la bande
// de la voix et baisse fortement tout ce qui se passe entre les mots (musique de fond, brouhaha).
// Tout est calculé une fois par média et par réglage, puis réutilisé par l'aperçu et par l'export.

const N = 2048;      // taille d'une tranche (43 ms à 48 kHz)
const HOP = N / 4;   // chevauchement de 75 %
const BINS = N / 2 + 1;

/** Transformée de Fourier rapide en place (taille puissance de 2). `inv` : transformée inverse (non normalisée). */
function fft(re, im, inv = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inv ? 2 : -2) * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** Réglages d'un clip → paramètres du nettoyage (null : rien à faire). */
export function cleanParams(c) {
  const nr = Math.max(0, Math.min(1, c?.denoise || 0));
  const iso = !!c?.isolate;
  if (nr < 0.01 && !iso) return null;
  return { nr, iso, key: `${Math.round(nr * 100)}${iso ? 'i' : ''}` };
}

/**
 * Nettoie des canaux audio (Float32Array, même longueur). Renvoie de nouveaux canaux.
 * `onProgress(0..1)` ; rend la main régulièrement pour ne pas figer l'interface.
 */
export async function processVoice(chans, sr, { nr = 0, iso = false }, onProgress) {
  const len = chans[0].length;
  const C = chans.length;
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); // racine de Hann
  const frames = Math.ceil((len + N) / HOP);
  const startOf = (f) => f * HOP - (N - HOP);
  const re = new Float32Array(N), im = new Float32Array(N);

  // spectre (moyenne des canaux) d'une tranche
  const monoMag = (f, out) => {
    re.fill(0); im.fill(0);
    const s = startOf(f);
    for (let i = 0; i < N; i++) {
      const p = s + i;
      if (p < 0 || p >= len) continue;
      let v = 0;
      for (let ch = 0; ch < C; ch++) v += chans[ch][p];
      re[i] = (v / C) * win[i];
    }
    fft(re, im);
    for (let k = 0; k < BINS; k++) out[k] = Math.hypot(re[k], im[k]);
  };

  // 1) niveau du bruit de fond par fréquence : un faible percentile des tranches (les moments les plus calmes)
  const SAMPLE = Math.min(frames, 500);
  const mags = Array.from({ length: SAMPLE }, () => new Float32Array(BINS));
  for (let s = 0; s < SAMPLE; s++) {
    monoMag(Math.floor((s * frames) / SAMPLE), mags[s]);
    if (s % 100 === 99) await new Promise((r) => setTimeout(r, 0));
  }
  const noise = new Float32Array(BINS);
  const col = new Float32Array(SAMPLE);
  const pct = iso ? 0.3 : 0.2;
  for (let k = 0; k < BINS; k++) {
    for (let s = 0; s < SAMPLE; s++) col[s] = mags[s][k];
    col.sort();
    noise[k] = col[Math.floor(pct * (SAMPLE - 1))] * (1.5 + (iso ? 1 : nr)) + 1e-7; // marge : le bruit fluctue autour de son niveau
  }
  // niveau de bruit dans la bande de la voix (300–3400 Hz), pour savoir si quelqu'un parle
  const hz = (k) => (k * sr) / N;
  let noiseVoice = 0;
  for (let k = 0; k < BINS; k++) if (hz(k) >= 300 && hz(k) <= 3400) noiseVoice += noise[k] * noise[k];

  // 2) atténuation, tranche par tranche
  const alpha = Math.max(iso ? 4 : 0, 1 + 3 * nr);          // force de la soustraction
  const floor = Math.min(iso ? 0.05 : 1, Math.pow(10, (-24 * nr) / 20)); // ce qui reste du bruit au plus bas : -12 dB à 50 %, -24 dB à 100 %
  const out = Array.from({ length: C }, () => new Float32Array(len));
  const G = new Float32Array(BINS), Gs = new Float32Array(BINS), prev = new Float32Array(BINS).fill(1);
  const mag = new Float32Array(BINS);
  const cre = Array.from({ length: C }, () => new Float32Array(N));
  const cim = Array.from({ length: C }, () => new Float32Array(N));
  const t0 = performance.now();
  for (let f = 0; f < frames; f++) {
    const s = startOf(f);
    // spectres des canaux, et spectre moyen pour décider du gain (le même pour tous les canaux : l'image stéréo reste)
    for (let ch = 0; ch < C; ch++) {
      const r = cre[ch], i2 = cim[ch], x = chans[ch];
      i2.fill(0);
      for (let i = 0; i < N; i++) { const p = s + i; r[i] = p >= 0 && p < len ? x[p] * win[i] : 0; }
      fft(r, i2);
    }
    let voiceE = 0;
    for (let k = 0; k < BINS; k++) {
      let mr = 0, mi = 0;
      for (let ch = 0; ch < C; ch++) { mr += cre[ch][k]; mi += cim[ch][k]; }
      const m = Math.hypot(mr, mi) / C;
      mag[k] = m;
      if (iso && hz(k) >= 300 && hz(k) <= 3400) voiceE += m * m;
      const ratio = (noise[k] * noise[k]) / (m * m + 1e-12);
      G[k] = Math.sqrt(Math.max(floor * floor, 1 - alpha * ratio));
    }
    if (iso) {
      // hors de la bande de la voix : presque rien ; entre les mots (pas d'énergie vocale) : baissé fortement
      const speaking = voiceE > noiseVoice * 2.5;
      for (let k = 0; k < BINS; k++) {
        const f0 = hz(k);
        if (f0 < 85 || f0 > 8000) G[k] = floor;
        else if (!speaking) G[k] = Math.max(floor, G[k] * 0.25);
      }
    }
    // lissage : entre fréquences voisines, et dans le temps (descente progressive) pour éviter les « gargouillis »
    for (let k = 0; k < BINS; k++) {
      const a = G[Math.max(0, k - 1)], b = G[k], c2 = G[Math.min(BINS - 1, k + 1)];
      Gs[k] = Math.max((a + 2 * b + c2) / 4, prev[k] * 0.72);
      prev[k] = Gs[k];
    }
    for (let ch = 0; ch < C; ch++) {
      const r = cre[ch], i2 = cim[ch];
      for (let k = 0; k < BINS; k++) {
        r[k] *= Gs[k]; i2[k] *= Gs[k];
        if (k > 0 && k < N / 2) { r[N - k] *= Gs[k]; i2[N - k] *= Gs[k]; }
      }
      fft(r, i2, true);
      const o = out[ch];
      // fenêtre racine de Hann à l'analyse et à la synthèse, chevauchement 75 % : somme constante = 2
      for (let i = 0; i < N; i++) { const p = s + i; if (p >= 0 && p < len) o[p] += (r[i] / N) * win[i] * 0.5; }
    }
    if (f % 150 === 149) {
      onProgress?.(f / frames);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  onProgress?.(1);
  if (typeof console !== 'undefined') console.debug(`Voix nettoyée en ${Math.round(performance.now() - t0)} ms`);
  return out;
}
