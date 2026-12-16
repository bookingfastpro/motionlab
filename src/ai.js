// Fonctions IA côté interface : voix de synthèse, agrandissement ×2, recadrage auto sur le visage.
import {
  state, emit, checkpoint, selectedClip, mediaOf, importFiles, addClip, addTrack, clipEnd,
} from './state.js';
import { canvasSize } from './player.js';
import { trackFace } from './vision.js';
import {withTracking} from './subject.js';

const $ = (id) => document.getElementById(id);

// ---------- worker ----------
let worker = null;
let seq = 0;
const jobs = new Map();
let onDownload = null;
function call(msg, transfer = [], onStep) {
  if (!worker) {
    worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.type === 'download') { onDownload?.(data); return; }
      const job = jobs.get(data.id);
      if (!job) return;
      if (data.type === 'step') job.onStep?.(data);
      else {
        jobs.delete(data.id);
        data.type === 'result' ? job.resolve(data) : job.reject(new Error(data.message));
      }
    };
  }
  const id = ++seq;
  return new Promise((resolve, reject) => {
    jobs.set(id, { resolve, reject, onStep });
    worker.postMessage({ ...msg, id }, transfer);
  });
}

function wavFile(samples, sr, name) {
  const v = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const w = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = peak > 0 ? Math.min(4, 0.9 / peak) : 1; // normalisation
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i] * gain)) * 32767, true);
  return new File([v.buffer], name, { type: 'audio/wav' });
}

// ---------- voix IA ----------
export const VOICES = {
  fr: ['Xenova/mms-tts-fra', 'Français'],
  en: ['Xenova/mms-tts-eng', 'Anglais'],
  es: ['Xenova/mms-tts-spa', 'Espagnol'],
  de: ['Xenova/mms-tts-deu', 'Allemand'],
};
let lastVoice = null; // { file, url }

function setVoiceStatus(text, p) {
  $('ttsStatus').textContent = text;
  if (p != null) $('ttsBar').style.width = `${Math.round(p * 100)}%`;
}

export function openVoice() {
  const c = selectedClip();
  if (c && c.text != null && !$('ttsText').value.trim()) $('ttsText').value = c.text;
}
$('ttsGen').onclick = async () => {
  const text = $('ttsText').value.trim();
  if (!text) return setVoiceStatus('Écris d\'abord le texte à dire.', 0);
  const lang = $('ttsLang').value;
  $('ttsGen').disabled = true;
  $('ttsAdd').disabled = true;
  onDownload = (d) => setVoiceStatus(`Téléchargement de la voix… ${Math.round(d.progress * 100)} % (${d.mb.toFixed(0)} Mo, une seule fois)`, d.progress * 0.4);
  try {
    setVoiceStatus('Préparation…', 0.02);
    const res = await call({ type: 'tts', text, model: VOICES[lang][0] }, [], (s) => setVoiceStatus(s.text, 0.4 + s.progress * 0.6));
    const n = state.media.filter((m) => m.name.startsWith('Voix IA')).length + 1;
    const file = wavFile(res.audio, res.sampling_rate, `Voix IA ${n}.wav`);
    if (lastVoice) URL.revokeObjectURL(lastVoice.url);
    lastVoice = { file, url: URL.createObjectURL(file) };
    $('ttsAudio').src = lastVoice.url;
    $('ttsAudio').hidden = false;
    $('ttsAdd').disabled = false;
    setVoiceStatus(`Voix prête (${(res.audio.length / res.sampling_rate).toFixed(1)} s). Écoute-la, puis ajoute-la à la timeline.`, 1);
  } catch (e) {
    console.error(e);
    setVoiceStatus(`Erreur : ${e.message}. Vérifie ta connexion (la voix se télécharge la première fois).`, 0);
  } finally {
    $('ttsGen').disabled = false;
  }
};
$('ttsAdd').onclick = async () => {
  if (!lastVoice) return;
  const at = state.time;
  const [id] = await importFiles([lastVoice.file]);
  lastVoice = null;
  $('ttsAdd').disabled = true;
  if (!id) return;
  let track = state.tracks.find((t) => t.kind === 'audio' &&
    !state.clips.some((c) => c.track === t.id && c.start < at + 1 && clipEnd(c) > at));
  if (!track) track = addTrack('audio', { manual: false });
  addClip(id, track.id, at);
  const sp = +$('ttsSpeed').value;
  const c = selectedClip();
  if (c && sp !== 1) { c.speed = sp; emit(); }
  $('ttsAudio').hidden = true;
  setVoiceStatus('Voix ajoutée à la timeline, au curseur.', 0);
};

// ---------- agrandissement ×2 ----------
export async function upscaleImage(c, status) {
  const m = mediaOf(c);
  if (Math.max(m.width, m.height) > 1024) {
    status('Cette image est déjà grande (plus de 1024 px) : l\'agrandir n\'apporterait pas grand-chose et serait très lent.');
    return;
  }
  onDownload = (d) => status(`Téléchargement du modèle… ${Math.round(d.progress * 100)} % (${d.mb.toFixed(0)} Mo, une seule fois)`);
  status('Préparation…');
  const blob = await (await fetch(m.url)).blob();
  const res = await call({ type: 'upscale', blob }, [], (s) => status(s.text));
  const name = m.name.replace(/(\.\w+)?$/, ' (x2).png');
  const [id] = await importFiles([new File([res.blob], name, { type: 'image/png' })]);
  if (!id) return;
  checkpoint();
  c.mediaId = id;
  emit();
  const nm = state.media.find((x) => x.id === id);
  status(`Terminé : ${m.width}×${m.height} → ${nm.width}×${nm.height}.`);
}

// ---------- recadrage auto sur le visage ----------
/**
 * Place des images clés pour que le visage principal reste au centre de l'image (mode « Remplir l'écran »).
 */
export async function autoReframe(c, status) {
  const m = mediaOf(c);
  status('Chargement de la détection de visage…');
  const track = await trackFace(m, c.in, c.out, 0.5, (p) => status(`Analyse du visage… ${Math.round(p * 100)} %`));
  if (!track.length) { status('Aucun visage trouvé dans ce clip.'); return; }
  const [W, H] = canvasSize(state.aspect, 1000);
  const k = Math.max(W / m.width, H / m.height); // remplir l'écran, taille 100 %
  const dw = m.width * k, dh = m.height * k;
  const maxX = Math.max(0, (dw - W) / (2 * W)), maxY = Math.max(0, (dh - H) / (2 * H));
  const toKey = (f) => ({
    x: Math.max(-maxX, Math.min(maxX, (dw * (0.5 - f.cx)) / W)),
    y: Math.max(-maxY, Math.min(maxY, (dh * (0.45 - f.cy)) / H)), // visage un peu au-dessus du centre
  });
  checkpoint();
  c.tracking=withTracking(c,{},'face').tracking;
  c.fit = 'cover';
  c.scale = 1;
  if (m.type === 'image' || track.length === 1) {
    Object.assign(c, toKey(track[0]));
    c.keys = null;
  } else {
    c.keys = track.map((f) => ({ t: f.t, ...toKey(f), scale: 1, rot: c.rot || 0, opacity: c.opacity ?? 1 }));
    // retire les images clés inutiles (mouvement < 1 %)
    c.keys = c.keys.filter((kf, i, a) => i === 0 || i === a.length - 1 ||
      Math.abs(kf.x - a[i - 1].x) > 0.01 || Math.abs(kf.y - a[i - 1].y) > 0.01);
  }
  emit();
  status(m.type === 'image' || track.length === 1 ? 'Cadré sur le visage.' : `Cadrage qui suit le visage : ${c.keys.length} images clés.`);
}
