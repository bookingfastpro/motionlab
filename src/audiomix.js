// Mixage audio hors temps réel pour l'export : tous les sons du projet, avec volumes, fondus,
// vitesse (sans changer la hauteur de la voix) et amélioration de la voix.
import { waitPreview, audioUrlOf } from './state.js';
import { state, mediaOf, clipType, clipEnd } from './state.js';
import { duckLevels } from './ducking.js';
import { cleanParams, processVoice } from './voiceclean.js';
import { audioBufferToWav } from './native.js';

export const SR = 48000;
const decoded = new Map(); // une seule lecture simultanée par média

function decodeStereo(media) {
  if (media.hasAudio === false) return null;
  if (!decoded.has(media.id)) decoded.set(media.id, readStereo(media));
  return decoded.get(media.id);
}

async function readStereo(media) {
  let buf = null;
  try {
    await waitPreview(media);
    const url = audioUrlOf(media);
    if (!url) throw new Error('pas de son léger disponible');
    const data = await (await fetch(url)).arrayBuffer();
    buf = await new OfflineAudioContext(2, 1, SR).decodeAudioData(data);
  } catch { buf = null; } // pas de piste son
  return buf;
}

// ---------- son nettoyé (réduction du bruit, isolation de la voix), partagé par l'aperçu et l'export ----------
const cleaned = new Map(); // « média|réglage » -> { state: 'wait'|'busy'|'ready'|'none'|'error', pct, chans, url, promise }
// Un même rush peut être découpé en plusieurs clips ayant chacun son réglage.
function inUse(media, key) {
  return state.clips.some(c => c.mediaId === media.id && cleanParams(c)?.key === key);
}

export function resetMix() {
  for (const e of cleaned.values()) {
    if (e.url) URL.revokeObjectURL(e.url);
    e.cancel?.();
  }
  cleaned.clear();
  decoded.clear();
}
let cleanQueue = Promise.resolve();
let cleanHooks = { ready: () => {}, progress: () => {} };
export const setCleanHooks = (h) => { cleanHooks = { ...cleanHooks, ...h }; };

/**
 * État du son nettoyé d'un clip (null si aucun nettoyage demandé). Lance le calcul si besoin, une demi-seconde
 * après le dernier changement de réglage (glisser le curseur ne lance pas un calcul à chaque cran).
 */
export function cleanStatus(media, c) {
  const p = cleanParams(c);
  if (!p || !media || media.hasAudio === false) return null;
  const k = `${media.id}|${p.key}`;
  let e = cleaned.get(k);
  if (e) return e;
  for (const [id, old] of cleaned) {
    if (old.media !== media || old.state === 'busy' || inUse(media, old.key)) continue;
    old.cancel?.();
    if (old.url) URL.revokeObjectURL(old.url);
    cleaned.delete(id);
  }
  e = { state: 'wait', pct: 0, media, key: p.key };
  cleaned.set(k, e);
  e.promise = new Promise((resolve) => {
    const timer = setTimeout(() => {
      cleanQueue = cleanQueue.then(async () => {
        if (cleaned.get(k) === e) await runClean(media, p, e, k);
      }).catch(err => console.warn('Traitement audio interrompu', err)).finally(() => resolve(e));
    }, 500);
    e.cancel = () => { clearTimeout(timer); resolve(e); };
  });
  return e;
}

async function runClean(media, p, e, k) {
  e.state = 'busy';
  cleanHooks.progress(media, e);
  try {
    const buf = await decodeStereo(media);
    if (cleaned.get(k) !== e) return;
    if (!buf) { e.state = 'none'; cleanHooks.ready(media, e); return; }
    const chans = [0, 1].map((ch) => buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1)));
    const out = await processVoice(chans, SR, p, (x) => { const pct = Math.round(x * 100); if (cleaned.get(k) === e && pct !== e.pct) { e.pct = pct; cleanHooks.progress(media, e); } });
    if (cleaned.get(k) !== e) return;
    e.chans = out;
    const ab = new AudioBuffer({ length: out[0].length, numberOfChannels: 2, sampleRate: SR });
    out.forEach((o, i) => ab.copyToChannel(o, i));
    e.url = URL.createObjectURL(audioBufferToWav(ab));
    e.state = 'ready';
  } catch (err) {
    console.warn('Nettoyage du son impossible', err);
    e.state = 'error';
    e.error = String(err?.message || err);
  }
  if (cleaned.get(k) === e) cleanHooks.ready(media, e);
}

/**
 * Change la durée d'un son sans changer sa hauteur (WSOLA) : utile pour les clips accélérés ou ralentis.
 * `rate` > 1 = plus rapide.
 */
function timeStretch(channels, rate) {
  const N = 1024, Hs = N / 2, Ha = Hs * rate, delta = 128;
  const len = channels[0].length;
  const outLen = Math.floor(len / rate);
  const out = channels.map(() => new Float32Array(outLen + N));
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const ref = channels[0];
  let prev = 0;
  for (let k = 0; k * Hs < outLen; k++) {
    const nominal = Math.round(k * Ha);
    let pos = Math.min(Math.max(0, nominal), Math.max(0, len - N));
    if (k > 0) {
      // on cherche, près de la position théorique, le morceau qui prolonge le mieux le précédent
      const nat = prev + Hs;
      let best = -Infinity;
      for (let d = -delta; d <= delta; d += 4) {
        const p = nominal + d;
        if (p < 0 || p + N >= len || nat + N >= len) continue;
        let c = 0;
        for (let i = 0; i < N; i += 8) c += ref[p + i] * ref[nat + i];
        if (c > best) { best = c; pos = p; }
      }
    }
    const o = k * Hs;
    for (let ch = 0; ch < channels.length; ch++) {
      const src = channels[ch], dst = out[ch];
      for (let i = 0; i < N && pos + i < len; i++) dst[o + i] += src[pos + i] * win[i];
    }
    prev = pos;
  }
  return out.map((a) => a.subarray(0, outLen));
}

/** Chaîne « Améliorer la voix » identique à celle de la lecture. */
function enhanceChain(ctx, input) {
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = 0.7;
  const mud = ctx.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 300; mud.gain.value = -3; mud.Q.value = 1;
  const pres = ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 3500; pres.gain.value = 4; pres.Q.value = 0.9;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 12000;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -26; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.15; comp.knee.value = 8;
  const makeup = ctx.createGain(); makeup.gain.value = 1.5;
  input.connect(hp).connect(mud).connect(pres).connect(lp).connect(comp).connect(makeup);
  return makeup;
}

/** Mixe tout le son du projet sur `duration` secondes. Retourne un AudioBuffer stéréo à 48 kHz (ou null si silence). */
export async function mixProject(duration, onProgress) {
  const clips = state.clips.filter((c) => {
    const t = clipType(c);
    return (t === 'video' || t === 'audio') && c.volume > 0;
  });
  if (!clips.length) return null;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * SR)), SR);
  let any = false;
  for (let i = 0; i < clips.length; i++) {
    const c = clips[i];
    onProgress?.(i / clips.length);
    const buf = await decodeStereo(mediaOf(c));
    if (!buf) continue;
    // extrait [in, out] du média, accéléré ou ralenti sans changer la hauteur
    const a = Math.floor(c.in * SR), b = Math.min(buf.length, Math.ceil(c.out * SR));
    if (b - a < 10) continue;
    let full = [0, 1].map((ch) => buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1)));
    const ce = cleanStatus(mediaOf(c), c);
    if (ce) { await ce.promise; if (ce.chans) full = ce.chans; } // réduction du bruit / isolation de la voix
    let chans = full.map((x) => x.subarray(a, b));
    if (Math.abs(c.speed - 1) > 0.01) chans = timeStretch(chans, c.speed);
    const seg = ctx.createBuffer(2, chans[0].length, SR);
    seg.copyToChannel(chans[0], 0);
    seg.copyToChannel(chans[1], 1);
    const src = ctx.createBufferSource();
    src.buffer = seg;
    const gain = ctx.createGain();
    const start = c.start, end = clipEnd(c), vol = c.volume;
    const g = gain.gain;
    const levels = duckLevels(c, state.clips, mediaOf);
    if (levels) levels.forEach(([t, v], k) => (k ? g.linearRampToValueAtTime(v, t) : g.setValueAtTime(v, start)));
    else if (c.fadeIn > 0) { g.setValueAtTime(0, start); g.linearRampToValueAtTime(vol, Math.min(end, start + c.fadeIn)); }
    else g.setValueAtTime(vol, start);
    if (!levels && c.fadeOut > 0) { g.setValueAtTime(vol, Math.max(start, end - c.fadeOut)); g.linearRampToValueAtTime(0, end); }
    const head = c.enhance ? enhanceChain(ctx, src) : src;
    head.connect(gain).connect(ctx.destination);
    src.start(start, 0, end - start);
    any = true;
  }
  if (!any) return null;
  onProgress?.(1);
  return ctx.startRendering();
}
