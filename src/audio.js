// Analyse audio : décodage, formes d'onde, détection du rythme.

import { state, waitPreview, audioUrlOf } from './state.js';
import { beatGrid } from './beats.js';
import { isIOS } from './native.js';

const cache = new Map(); // `${mediaId}@${sr}` -> Promise<Float32Array|null>

/** Son du média en mono, rééchantillonné à `sr` Hz. null si le fichier n'a pas de son. */
export function decodeMono(media, sr = 16000) {
  const key = `${media.id}@${sr}`;
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      try {
        // app iOS : on attend la copie de travail. Charger l'original 4K en entier bloquait toute l'app.
        await waitPreview(media);
        const url = audioUrlOf(media);
        if (!url) return null; // vidéo native sans copie ni son extrait : on ne charge pas l'original
        const buf = await (await fetch(url)).arrayBuffer();
        const ab = await new OfflineAudioContext(1, 1, sr).decodeAudioData(buf);
        const mono = new Float32Array(ab.length);
        for (let ch = 0; ch < ab.numberOfChannels; ch++) {
          const d = ab.getChannelData(ch);
          for (let i = 0; i < d.length; i++) mono[i] += d[i] / ab.numberOfChannels;
        }
        return mono;
      } catch {
        return null;
      }
    })());
  }
  return cache.get(key);
}

// Ne pas retenir une longue piste à 16 kHz après le dérush.
export async function speechSamples(media, from, to) {
  const sr = 16000;
  const mono = await decodeMono(media, sr);
  cache.delete(`${media.id}@${sr}`);
  if (!mono || mono.length < (to - .1)*sr) return null;
  return mono.slice(Math.floor(from*sr), Math.ceil(to*sr));
}

// ---------- formes d'onde ----------
const waves = new Map();
let waveQueue = Promise.resolve();
let generation = 0;
let waveStore;
export function setWaveStore(store) { waveStore = store; }
export function resetAnalysis() {
  generation++;
  cache.clear();
  waves.clear();
}

/**
 * Image de la forme d'onde de tout le média (une seule fois par média).
 * La timeline l'utilise en arrière-plan des clips, décalée selon le point d'entrée.
 */
export function waveform(media, onReady) {
  if (media.hasAudio === false) return { url: null, pxPerSec: 1 };
  const w = waves.get(media.id);
  if (w && w !== 'pending') return w;
  if (!w) {
    waves.set(media.id, 'pending');
    const session = generation;
    // Attendre la copie en dehors de la file pour ne pas bloquer les sons déjà prêts.
    waitPreview(media).then(async () => {
      if (session !== generation) return;
      const source = media.native && (media.proxyFile || media.audioFile || media.file);
      const store = source && waveStore;
      const saved = store && await store.read(media.id).catch(() => null);
      if (session !== generation) return;
      if (saved?.source === source && saved?.wave?.url && saved.wave.pxPerSec > 0) {
        waves.set(media.id, saved.wave);
        onReady?.(media, saved.wave);
        return;
      }
      waveQueue = waveQueue.then(async () => {
        // Ne pas lancer un décodage complet pour une miniature pendant la lecture.
        while (store && session === generation && (state.playing || document.hidden)) {
          await new Promise(resolve => setTimeout(resolve, 300));
        }
        if (session !== generation) return;
        const mono = await decodeMono(media, 8000);
        if (session !== generation) return;
        cache.delete(`${media.id}@8000`);
        let wave = { url: null, pxPerSec: 1 };
        try {
          if (mono?.length) wave = paintWave(mono);
        } catch (err) { console.warn('Onde indisponible', err); }
        waves.set(media.id, wave);
        if (store && wave.url) store.write(media.id, { source, wave }).catch(() => {});
        onReady?.(media, wave);
      }).catch((err) => console.warn('Affichage de l’onde impossible', err));
    });
  }
  return null;
}

function paintWave(mono) {
  const dur = mono.length / 8000;
  // Limiter la texture de fond que WebKit doit déplacer avec une longue musique.
  const maxWidth = isIOS ? 4096 : 16384;
  const pxPerSec = Math.min(100, maxWidth / dur);
  const width = Math.min(maxWidth, Math.max(1, Math.ceil(dur * pxPerSec)));
  const H = 64;
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = H;
  const g = cv.getContext('2d');
  const per = mono.length / width;
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let x = 0; x < width; x++) {
    let peak = 0;
    const a = Math.floor(x * per), b = Math.floor((x + 1) * per);
    for (let i = a; i < b; i++) { const v = Math.abs(mono[i]); if (v > peak) peak = v; }
    const h = Math.max(1, Math.min(1, peak * 1.4) * (H - 4));
    g.fillRect(x, (H - h) / 2, 1, h);
  }
  const url = cv.toDataURL('image/png');
  cv.width = 0;
  return { url: url === 'data:,' ? null : url, pxPerSec };
}

// ---------- rythme ----------
/**
 * Détecte le tempo et la grille des temps forts d'une musique.
 * Retourne { bpm, beats: [secondes dans le média] }.
 */
export async function detectBeats(media) {
  const sr = 11025;
  const raw = await decodeMono(media, sr);
  if (!raw) return null;
  return beatGrid(raw, sr, () => new Promise((r) => setTimeout(r, 0)));
}
