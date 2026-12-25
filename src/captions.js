// Sous-titres automatiques : extrait l'audio des clips, transcrit avec Whisper, crée les clips de sous-titres.
import { state, mediaOf, clipType, setCaptions } from './state.js';
import { DEFAULT_STYLE, groupWords, CAPTION_TEMPLATES, customPresets } from './text.js';
import { renderCaptionGallery } from './textgallery.js';
import * as player from './player.js';
import { decodeMono } from './audio.js';

const $ = (id) => document.getElementById(id);
const SR = 16000;
let worker = null;
let busy = false;
let reqId = 0;
const pending = new Map();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./whisper-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.type === 'download') {
      setStatus(`Téléchargement du modèle… ${Math.round(data.progress * 100)} % (${data.mb.toFixed(0)} Mo, une seule fois)`, data.progress * 0.3);
    } else if (data.type === 'ready') {
      setStatus(`Modèle prêt (${data.device === 'webgpu' ? 'carte graphique' : 'processeur'}).`);
    } else if (data.type === 'result' || data.type === 'error') {
      const p = pending.get(data.id);
      pending.delete(data.id);
      if (!p) return;
      data.type === 'result' ? p.resolve(data.words) : p.reject(new Error(data.message));
    }
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'Erreur du moteur de transcription'));
    pending.clear();
  };
  return worker;
}

function transcribe(audio, model, language) {
  const id = ++reqId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ type: 'run', id, audio, model, language }, [audio.buffer]);
  });
}


/** Recolle les morceaux que Whisper sépare : « Aujourd » + « 'hui », « l' » + « école », ponctuation seule. */
function mergeFragments(words) {
  const out = [];
  for (const w of words) {
    const prev = out[out.length - 1];
    const glueToPrev = /^['’\-]/.test(w.text) || /^[.,!?;:…»)%]+$/.test(w.text);
    if (prev && (glueToPrev || /['’]$/.test(prev.text))) {
      prev.text += w.text;
      prev.end = Math.max(prev.end, w.end);
    } else {
      out.push({ ...w });
    }
  }
  return out;
}

/** Mots d'un média entier, avec leurs temps dans le fichier (montage automatique). */
export async function transcribeMedia(media, language = 'french') {
  const mono = await decodeMono(media, SR);
  if (!mono) return [];
  return mergeFragments(await transcribe(mono.slice(), $('capModel').value, language))
    .map((w) => ({ ...w, end: Math.max(w.end, w.start + 0.05) }));
}

function setStatus(text, progress) {
  $('capStatus').textContent = text;
  if (progress != null) $('capBar').style.width = `${Math.round(progress * 100)}%`;
}

let selectedStyle = CAPTION_TEMPLATES.find(t => t.name === 'TikTok') || CAPTION_TEMPLATES[0];
function chooseStyle(tpl) {
  selectedStyle = tpl;
  $('capStyle').textContent = tpl.name;
}

export function openCaptions() {
  if (busy) return;
  const saved = Object.entries(customPresets()).map(([name, style]) => ({
    name, style, caption: true, custom: true, text: 'Voici mon style',
  }));
  const choices = [...CAPTION_TEMPLATES, ...saved];
  chooseStyle(choices.find(t => t.name === selectedStyle.name && t.custom === selectedStyle.custom) || choices[0]);
  renderCaptionGallery($('capStyles'), choices, selectedStyle, chooseStyle);
}

$('capStart').onclick = run;
// Sous-titres déjà écrits (SRT ou WebVTT) : posés avec le style choisi, aux horaires du fichier.
$('capImport').onclick = () => $('capFile').click();
$('capFile').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const { parseCaptions } = await import('./capcut.js');
    const segments = parseCaptions(await file.text());
    if (state.clips.some((c) => c.caption) && !confirm('Remplacer les sous-titres existants ?')) return;
    setCaptions(segments, { ...DEFAULT_STYLE, ...selectedStyle.style }, state.aspect === '9:16' ? 0.18 : 0.32);
    setStatus(`${segments.length} sous-titre${segments.length > 1 ? 's importés' : ' importé'} depuis « ${file.name} ».`, 1);
  } catch (err) {
    setStatus(`Import impossible : ${err.message}. Choisis un fichier .srt ou .vtt.`, 0);
  }
};

async function run() {
  if (busy) return;
  const source = $('capSource').value;
  const clips = state.clips
    .filter((c) => {
      const t = clipType(c);
      if (t !== 'video' && t !== 'audio') return false;
      if (c.volume <= 0 || c.out - c.in < 0.3) return false;
      return source === 'all' || t === source;
    })
    .sort((a, b) => a.start - b.start);
  if (!clips.length) {
    setStatus(source === 'audio' ? "Aucun clip sur les pistes audio." : "Aucun clip vidéo avec du son sur la timeline.", 0);
    return;
  }
  busy = true;
  $('capStart').disabled = true;
  player.pause();
  const model = $('capModel').value;
  const language = $('capLang').value;
  const style = { ...DEFAULT_STYLE, ...selectedStyle.style };
  $('capStyles').inert = true;
  const maxWords = Math.max(1, Math.min(12, +$('capWords').value || 3));

  try {
    setStatus('Préparation du modèle…', 0.02);
    const all = [];
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i];
      const base = 0.3 + (0.7 * i) / clips.length;
      setStatus(`Extraction du son (${i + 1}/${clips.length})…`, base);
      const mono = await decodeMono(mediaOf(c), SR);
      if (!mono) continue;
      const slice = mono.slice(Math.floor(c.in * SR), Math.ceil(c.out * SR));
      if (slice.length < SR * 0.3) continue;
      setStatus(`Transcription (${i + 1}/${clips.length})… ça peut prendre un moment.`, base + 0.02);
      const words = mergeFragments(await transcribe(slice, model, language));
      for (const w of words) {
        const start = c.start + w.start / c.speed;
        const end = c.start + Math.min(w.end, c.out - c.in) / c.speed;
        if (start < c.start + (c.out - c.in) / c.speed) all.push({ text: w.text, start, end: Math.max(end, start + 0.05) });
      }
    }
    all.sort((a, b) => a.start - b.start);
    if (!all.length) {
      setStatus("Aucune parole détectée. Vérifie que la voix est bien audible et la langue choisie.", 1);
      return;
    }
    const segments = groupWords(all, { maxWords, maxDur: maxWords <= 1 ? 1.5 : 3 });
    const y = state.aspect === '9:16' ? 0.18 : 0.32;
    setCaptions(segments, style, y);
    setStatus(`${segments.length} sous-titre${segments.length > 1 ? 's générés' : ' généré'}. Sélectionne un sous-titre pour le corriger.`, 1);
  } catch (e) {
    console.error(e);
    setStatus(`Erreur : ${e.message}. Vérifie ta connexion (le modèle doit être téléchargé la première fois).`, 0);
  } finally {
    busy = false;
    $('capStyles').inert = false;
    $('capStart').disabled = false;
  }
}
