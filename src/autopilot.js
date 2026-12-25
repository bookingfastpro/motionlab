// Montage automatique : ce que Claude Desktop peut faire dans l'éditeur (voir, écouter, monter, relire).
// Chaque commande renvoie { texte, images? } ; les images sont des planches JPEG réduites, en base64.
import * as store from './state.js';
import { state, emit, checkpoint, newId, importFiles, mediaOf, clipType, clipEnd, projectDuration } from './state.js';
import { current, saveNow } from './storage.js';
import { closeHome, isHomeOpen } from './home.js';
import { decodeMono, detectBeats } from './audio.js';
import { DEFAULT_STYLE, PRESETS, CAPTION_TEMPLATES, TEXT_TEMPLATES, TEXT_ANIMS, FONTS, groupWords } from './text.js';
import { projectFonts } from './fontLibrary.js';
import { motionArt } from './motionArt.js';
import { widgets } from './widgets.js';
import { elements } from './elements.js';
import { TRANSITIONS } from './transitions.js';
import { ANIMS, LOOPS, FILTERS } from './effects.js';
import { STYLES, TYPES, METHODE } from './autoStyles.js';
import { compile, phrases, tightenWords, FORMATS, LAYOUTS, MOVES, ratioOf } from './autoPlan.js';
import { transcribeMedia } from './captions.js';
import { bankSounds, bankMedia } from './sounds.js';
import { detectSpeech } from './derush.js';
import { musicIndex } from './music.js';
import * as player from './player.js';
import { toast } from './ui.js';

const items = new Map([...elements, ...widgets, ...motionArt].map((x) => [x.key || x.id, x]));
const captionStyles = Object.fromEntries(CAPTION_TEMPLATES.map((t) => [t.name, t.style]));
const filters = new Map(FILTERS.map((f) => [f.id, f]));
const heard = new Map(); // média → { words, scores, bpm, beats }
const drawings = new Map(); // code SVG → identifiant du média
// Dernier montage de chaque projet : { plan, key }. Gardé d'une ouverture à l'autre pour pouvoir le retoucher.
const MEMO = 'ml.claude.montages';
const memory = () => { try { return JSON.parse(localStorage.getItem(MEMO)) || []; } catch { return []; } };
const built = {
  get: (id) => memory().find((m) => m.id === id),
  set(id, m) {
    try { localStorage.setItem(MEMO, JSON.stringify([{ id, ...m }, ...memory().filter((x) => x.id !== id)].slice(0, 8))); }
    catch { localStorage.setItem(MEMO, JSON.stringify([{ id, ...m }])); }
  },
};
const secs = (v) => (Math.round(v * 100) / 100).toString();
const visible = () => state.media.filter((m) => !m.gen && !m.pending && (!m.soundId || m.duration > 20));
const pick = (ref) => {
  const m = state.media.find((x) => x.id === ref) || state.media.find((x) => x.name === ref);
  if (!m) throw Error(`Média introuvable : « ${ref} ». Utilise les identifiants donnés par « etat ».`);
  return m;
};
/** Empreinte de la timeline : change dès que l'utilisateur modifie un clip. */
const timelineKey = () => {
  const text = JSON.stringify([state.aspect, state.tracks.map((t) => [t.id, t.kind]), state.clips.map((c) => [c.track, c.mediaId, c.start, c.in, c.out, c.speed, c.volume, c.scale, c.x, c.y, c.opacity, c.rot, c.text, c.keys, c.filter, c.trans, c.animIn, c.animOut, c.animLoop, c.style, c.frame, c.fadeIn, c.fadeOut, c.duck].map((v) => v ?? 0))]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33 ^ text.charCodeAt(i)) >>> 0;
  return `${text.length}.${h}`;
};
const nameOf = (list) => Object.entries(list).map(([k, v]) => `${k} (${v})`).join(', ');

// ---------- images ----------
function jpeg(canvas, q = 0.72) { return canvas.toDataURL('image/jpeg', q).split(',')[1]; }

/** Planche d'images légendées, en lignes de même hauteur. cells : [{ source, w, h, label }] */
function sheet(cells) {
  const W = 1400, gap = 6, bar = 24;
  const layout = (h) => {
    const rows = [[]];
    let x = gap;
    for (const c of cells) {
      const w = Math.max(96, Math.round(Math.min(h * c.w / c.h, W - 2 * gap)));
      if (x + w + gap > W && rows.at(-1).length) { rows.push([]); x = gap; }
      rows.at(-1).push({ c, x, w });
      x += w + gap;
    }
    return rows;
  };
  // la plus grande hauteur d'image qui garde la planche sous 1400 px
  let h = 460;
  while (h > 150 && layout(h).length * (h + bar + gap) + gap > W) h -= 10;
  const rows = layout(h), cv = document.createElement('canvas');
  cv.width = Math.max(...rows.map((r) => r.at(-1).x + r.at(-1).w)) + gap; cv.height = rows.length * (h + bar + gap) + gap;
  const g = cv.getContext('2d');
  g.fillStyle = '#101014'; g.fillRect(0, 0, cv.width, cv.height);
  g.font = '600 14px Onest, sans-serif'; g.textBaseline = 'middle';
  rows.forEach((row, i) => row.forEach(({ c, x, w }) => {
    const y = gap + i * (h + bar + gap), k = Math.min(w / c.w, h / c.h);
    g.fillStyle = '#ffd54a'; g.fillText(c.label, x + 2, y + bar / 2, w - 4);
    g.drawImage(c.source, x + (w - c.w * k) / 2, y + bar + (h - c.h * k) / 2, c.w * k, c.h * k);
  }));
  return jpeg(cv);
}

/** Luminosité et netteté d'une image réduite, pour repérer les plans ratés. */
function measure(source, w, h) {
  const W = 128, H = Math.max(2, Math.round(W * h / w)), cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, l = new Float32Array(W * H);
  let sum = 0, edge = 0;
  for (let i = 0; i < l.length; i++) sum += l[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; edge += Math.abs(4 * l[i] - l[i - 1] - l[i + 1] - l[i - W] - l[i + W]); }
  return { light: sum / l.length, sharp: edge / l.length };
}

/** Le décodeur peut être réinitialisé par le système (pilote graphique) : une seconde tentative suffit alors. */
async function videoFrames(m, times) {
  try { return await readFrames(m, times); } catch { await new Promise((r) => setTimeout(r, 1200)); return readFrames(m, times); }
}
async function readFrames(m, times) {
  const v = document.createElement('video');
  v.muted = true; v.preload = 'auto'; v.src = m.url || m.previewUrl;
  const wait = (ev) => new Promise((ok, ko) => {
    const timer = setTimeout(() => ko(Error(`Lecture bloquée : « ${m.name} »`)), 12000);
    v.addEventListener(ev, () => { clearTimeout(timer); ok(); }, { once: true });
    v.addEventListener('error', () => { clearTimeout(timer); ko(Error(`Vidéo illisible sur ce PC : « ${m.name} »`)); }, { once: true });
  });
  try {
    if (v.readyState < 2) await wait('loadeddata');
    const out = [];
    for (const t of times) {
      const target = Math.min(Math.max(0.01, t), Math.max(0.01, m.duration - 0.05));
      if (Math.abs(v.currentTime - target) > 0.001) { const done = wait('seeked'); v.currentTime = target; await done; }
      const k = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight)), cv = document.createElement('canvas');
      cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
      cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
      out.push({ source: cv, w: cv.width, h: cv.height, t });
    }
    return out;
  } finally { v.removeAttribute('src'); v.load(); }
}

// ---------- commandes ----------
const describe = (m) => {
  const kind = { video: 'vidéo', image: 'photo', audio: 'son' }[m.type];
  const shape = m.width ? `, ${m.width}×${m.height}${m.width > m.height ? ' (horizontal)' : m.width < m.height ? ' (vertical)' : ''}` : '';
  return `- ${m.id} · ${m.name} · ${kind}${isFinite(m.duration) && m.type !== 'image' ? `, ${secs(m.duration)} s` : ''}${shape}${heard.has(m.id) ? ' · déjà écouté' : ''}`;
};

function etat() {
  const list = visible(), auto = built.get(current.id);
  const own = state.clips.length && auto?.key !== timelineKey();
  return { texte: [
    `Projet « ${current.name} », format ${state.aspect}.`,
    list.length ? `Médias (${list.length}) :\n${list.map(describe).join('\n')}` : 'Aucun média : demande à l’utilisateur de glisser ses vidéos, photos et sons dans MotionLab.',
    state.media.some((m) => m.pending) ? 'Des fichiers sont encore en cours d’import : rappelle « etat » dans quelques secondes.' : '',
    !state.clips.length ? 'La timeline est vide.' : `La timeline contient ${state.clips.length} clips, ${secs(projectDuration())} s. ${own ? 'Elle contient un travail de l’utilisateur (ou des retouches faites à la main) : demande-lui avant de le remplacer.' : 'C’est ton dernier montage, tu peux le retoucher.'}`,
  ].filter(Boolean).join('\n\n') };
}

function guide({ type, style } = {}) {
  const st = STYLES.filter((s) => !style || s.id === style), ty = TYPES.filter((x) => !type || x.id === type);
  const kit = {};
  for (const [key, x] of items) (kit[x.cat] ??= []).push(`${key} : ${x.name}${x.detail || x.style?.detail ? ' [texte + détail]' : ''}${x.value != null || x.style?.value != null ? ' [valeur 0-100]' : ''}`);
  const sounds = {};
  for (const s of bankSounds) if (s.id.startsWith('fx-')) (sounds[s.group] ??= []).push(`${s.id} ${s.title}`);
  const lines = (o) => Object.entries(o).map(([k, v]) => `${k} — ${v.join(' ; ')}`).join('\n');
  const fonts = ['Montserrat', 'Bebas Neue', 'Anton', 'Oswald', 'Poppins', 'Space Grotesk', 'Syne', 'Unbounded', 'Playfair Display', 'DM Serif Display', 'Fredoka', 'Onest', 'Space Mono', 'Bricolage Grotesque'].filter((f) => FONTS.includes(f));
  return { texte: [
    '# MÉTHODE\n' + METHODE.map((m, i) => `${i + 1}. ${m}`).join('\n'),
    '# TYPES DE VIDÉO\n' + ty.map((x) => `- ${x.id} · ${x.nom} — reconnaître : ${x.indices}. Durée ${x.duree.join('–')} s. Styles : ${x.styles.join(', ')}. Structure : ${x.structure}`).join('\n'),
    '# STYLES (remplissent ce que tu ne précises pas)\n' + st.map((s) => `- ${s.id} · ${s.nom} — ${s.pour}. Plans ${s.plan.join('–')} s. Motion conseillé : ${s.motion.join(', ')}. Musiques : ${s.musiques.join(', ')}. Couleurs : ${s.couleurs.join(' ')}`).join('\n'),
    '# MOTION DESIGN PRÊT À PERSONNALISER (clé : effet)\n' + lines(kit),
    `# SCÈNES SUR MESURE\nUne scène = calques superposés, du fond vers l’avant. Calque « svg » : un <svg viewBox="…" xmlns="http://www.w3.org/2000/svg"> autonome, sans <text>, image externe ni script (utilise un calque « texte » pour écrire). Sans « largeur », le dessin occupe toute l’image : prends un viewBox au format de la vidéo. Avec « largeur » (part de la largeur de l’image), il devient un objet placé par x / y et animé autour de son centre. Un calque par partie mobile. x / y vont de -0.5 (gauche, haut) à 0.5 (droite, bas), 0 = centre. « cles » anime dans le temps du calque : [{t, x, y, echelle, rotation, opacite}].`,
    `# TEXTES\nRôles : accroche, titre, info, appel (le style choisit le modèle). Modèles : ${TEXT_TEMPLATES.map((t) => t.name).join(', ')}\nPolices conseillées : ${fonts.join(', ')}\nAnimations de lettres : ${nameOf(TEXT_ANIMS)}`,
    `# SOUS-TITRES\n${Object.keys(captionStyles).join(', ')}`,
    `# TRANSITIONS\n${nameOf(TRANSITIONS)}`,
    `# ENTRÉES ET SORTIES\n${nameOf(ANIMS)}\nBoucles : ${nameOf(LOOPS)}`,
    `# MOUVEMENTS DE CAMÉRA\n${MOVES.join(', ')}\nDispositions des superpositions : ${Object.keys(LAYOUTS).join(', ')}`,
    `# FILTRES\n${FILTERS.map((f) => `${f.id} (${f.name})`).join(', ')}`,
    `# MUSIQUES (libres de droits, téléchargées à la demande)\nIndique le titre. Conseillées pour chaque style ci-dessus ; tout autre titre de la bibliothèque MotionLab convient aussi. Une musique fournie par l’utilisateur passe en premier.`,
    `# BRUITAGES INCLUS\n${lines(sounds)}`,
  ].join('\n\n') };
}

async function voir({ media, de, a, images } = {}) {
  const list = (media == null ? visible() : [].concat(media).map(pick)).filter((m) => m.type !== 'audio');
  if (!list.length) throw Error('Aucune vidéo ni photo à regarder.');
  if (list.length > 24) throw Error('24 médias au plus par appel : donne une liste dans « media ».');
  const videos = list.filter((m) => m.type === 'video').length, room = 24 - (list.length - videos);
  const cells = [], notes = [];
  for (const m of list) {
    if (m.type === 'image') {
      const img = new Image(); img.src = m.url; await img.decode();
      cells.push({ source: img, w: img.naturalWidth, h: img.naturalHeight, label: `${m.id} · photo` });
      const q = measure(img, img.naturalWidth, img.naturalHeight);
      notes.push(`- ${m.id} ${m.name} : photo${q.light < 40 ? ', sombre' : ''}`);
      continue;
    }
    const from = Math.max(0, +de || 0), to = Math.min(m.duration, +a || m.duration);
    const n = Math.max(1, Math.min(Math.floor(room / videos), Math.round(+images) || (list.length === 1 ? Math.min(24, Math.max(6, Math.ceil((to - from) / 1.5))) : 4)));
    const frames = await videoFrames(m, Array.from({ length: n }, (_, i) => from + (to - from) * (i + 0.5) / n));
    const q = frames.map((f) => ({ t: f.t, ...measure(f.source, f.w, f.h) })), mid = [...q].sort((x, y) => x.sharp - y.sharp)[Math.floor(n / 2)].sharp;
    const flag = (name, test) => { const hit = q.filter(test).map((x) => secs(x.t)); return hit.length ? `${name} vers ${hit.join(', ')} s` : ''; };
    notes.push(`- ${m.id} ${m.name} : ${[flag('sombre', (x) => x.light < 40), flag('surexposé', (x) => x.light > 225), n > 3 && flag('moins net', (x) => x.sharp < mid * 0.5)].filter(Boolean).join(' ; ') || 'rien à signaler'}`);
    frames.forEach((f) => cells.push({ ...f, label: `${m.id} · ${secs(f.t)} s` }));
  }
  return { texte: `Planche dans l’ordre de lecture, chaque vignette porte l’identifiant du média et son temps.\nContrôle automatique :\n${notes.join('\n')}`, images: [sheet(cells)] };
}

async function listen(m, langue, progress) {
  if (m.type === 'image') throw Error('Une photo n’a pas de son.');
  const info = heard.get(m.id) || {};
  if (!info.scores) {
    progress('recherche de la voix');
    const sound = await decodeMono(m, 16000);
    if (!sound?.length) return heard.set(m.id, { words: [], scores: new Float32Array(), silent: true });
    // la piste son s'arrête souvent un peu avant l'image : la fin compte comme du silence
    const mono = new Float32Array(Math.max(sound.length, Math.ceil(m.duration * 16000)));
    mono.set(sound);
    info.scores = await detectSpeech(mono);
  }
  const talk = info.scores.reduce((n, p) => n + (p > 0.5), 0) * 0.032;
  if (talk > 0.6 && (!info.words || info.langue !== langue)) {
    progress('transcription des paroles (le modèle se télécharge la première fois)');
    info.words = tightenWords(await transcribeMedia(m, langue), info.scores);
    info.langue = langue;
  }
  info.words ??= [];
  info.talk = talk;
  if (m.type === 'audio' && talk < m.duration * 0.3) { progress('recherche du tempo'); Object.assign(info, await detectBeats(m)); }
  heard.set(m.id, info);
}

const jobs = new Map();
async function ecouter({ media, langue = 'french' }) {
  const m = pick(media), key = m.id + langue;
  let job = jobs.get(key);
  if (!job) {
    job = { step: 'préparation' };
    job.run = listen(m, langue, (s) => { job.step = s; });
    job.run.catch(() => {}).finally(() => jobs.delete(key));
    jobs.set(key, job);
  }
  const done = await Promise.race([job.run.then(() => true), new Promise((r) => setTimeout(r, 40000, false))]);
  if (!done) return { texte: `Écoute de « ${m.name} » en cours : ${job.step}. Rappelle ecouter_media avec les mêmes paramètres pour avoir le résultat.` };
  const i = heard.get(m.id);
  if (i.silent) return { texte: `« ${m.name} » n’a pas de piste son lisible.` };
  const rows = phrases(i.words).map((p) => `${secs(p.de)} → ${secs(p.a)} : ${p.texte}${p.notes ? `  [${p.notes.join(' ; ')}]` : ''}`);
  return { texte: [`« ${m.name} » : ${secs(m.duration)} s, environ ${Math.round(i.talk)} s de voix.`,
    i.bpm ? `Musique à ${Math.round(i.bpm)} bpm.` : '',
    rows.length ? `Paroles (secondes dans le fichier). Pour garder une phrase, commence 0,1 s avant et finis 0,15 s après. Un mot absurde est sûrement mal entendu : corrige-le avec sousTitres.corrections :\n${rows.join('\n')}` : 'Aucune parole reconnue.'].filter(Boolean).join('\n\n') };
}

async function drawSvg(sc, l, aspect) {
  const code = String(l.svg).trim();
  if (drawings.has(code) && state.media.some((m) => m.id === drawings.get(code))) return;
  if (code.length > 200000) throw Error('Dessin SVG trop lourd (200 000 caractères au plus).');
  const root = new DOMParser().parseFromString(code, 'image/svg+xml').documentElement;
  if (root.nodeName !== 'svg' || root.querySelector('parsererror')) throw Error(`Scène « ${sc.nom || ''} » : SVG mal formé.`);
  if (root.querySelector('script,foreignObject,image,text')) throw Error(`Scène « ${sc.nom || ''} » : un calque SVG ne peut contenir ni texte, ni image, ni script. Écris avec un calque « texte ».`);
  const box = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (box.length !== 4 || !(box[2] > 0 && box[3] > 0)) throw Error(`Scène « ${sc.nom || ''} » : viewBox manquant.`);
  root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  // assez de détails pour un export 1080p, même agrandi par l'animation
  const grow = Math.max(1, ...(l.cles || []).map((k) => +k.echelle || 1)), A = ratioOf(aspect), frame = 1080 * Math.max(1, A);
  const width = l.largeur ? frame * Math.min(1.5, +l.largeur) * Math.min(2, grow) : Math.min(frame, 1080 * Math.max(1, 1 / A) * box[2] / box[3]);
  const k = Math.min(width / box[2], 2560 / Math.max(box[2], box[3])), W = Math.max(2, Math.round(box[2] * k)), H = Math.max(2, Math.round(box[3] * k));
  root.setAttribute('width', W); root.setAttribute('height', H);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    cv.getContext('2d').drawImage(img, 0, 0, W, H);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const [id] = await importFiles([new File([blob], `${sc.nom || 'Motion design'}.png`, { type: 'image/png' })]);
    const m = state.media.find((x) => x.id === id);
    if (!m) throw Error('Dessin non enregistré');
    m.gen = true; // caché de la bibliothèque, comme les décors des modèles
    drawings.set(code, id);
  } catch { throw Error(`Scène « ${sc.nom || ''} » : ce SVG ne peut pas être dessiné.`); } finally { URL.revokeObjectURL(url); }
}

// Un bruitage est livré avec l'application ; une musique se télécharge depuis la bibliothèque libre de droits.
let songs;
const downloads = new Map();
async function bank(ref) {
  if (state.media.some((m) => m.id === ref || m.name === ref)) return ref;
  const fx = bankSounds.find((s) => s.id === ref && ref.startsWith('fx-'));
  if (fx) return bankMedia(fx, () => true);
  songs ??= musicIndex((await import('./freepd.json')).default);
  const wanted = String(ref).trim().toLowerCase(), song = songs.find((s) => s.title.toLowerCase() === wanted);
  if (!song) throw Error(`Musique ou bruitage introuvable : « ${ref} ». Prends un titre du guide ou un son du projet.`);
  if (!downloads.has(song.id)) {
    const project = current.id, run = bankMedia(song, () => current.id === project, AbortSignal.timeout(150000)).finally(() => downloads.delete(song.id));
    run.catch(() => {});
    downloads.set(song.id, run);
  }
  const id = await Promise.race([downloads.get(song.id), new Promise((r) => setTimeout(r, 40000, null))]);
  if (id === null) throw Object.assign(Error(`« ${song.title} » se télécharge encore. Rien n’a été modifié : rappelle la même commande dans quelques secondes.`), { later: true });
  if (!id) throw Error('Le projet a changé pendant le téléchargement de la musique.');
  return id;
}

async function monter({ plan, ecraser = false }) {
  if (!plan || typeof plan !== 'object') throw Error('« plan » est obligatoire.');
  const auto = built.get(current.id);
  if (state.clips.length && auto?.key !== timelineKey() && !ecraser)
    return { texte: 'Rien n’a été modifié : la timeline contient un travail de l’utilisateur ou des retouches faites à la main. Demande-lui s’il veut le remplacer, puis rappelle avec « ecraser »: true. (Il pourra revenir en arrière avec Ctrl+Z.)' };
  const saved = structuredClone(plan), work = structuredClone(plan), aspect = work.format ||= state.aspect;
  if (!FORMATS.includes(aspect)) throw Error(`Format inconnu « ${aspect} » (${FORMATS.join(', ')}).`);
  // une voix gardée doit avoir été écoutée : sous-titres, silences et « mot » en dépendent
  for (const p of [...(work.plans || []).filter((x) => +x.son > 0), ...(work.voix || [])]) {
    const m = pick(p.media);
    if (m.type === 'image' || heard.has(m.id)) continue;
    await ecouter({ media: m.id, langue: work.langue });
    if (!heard.has(m.id)) return { texte: `Rien n’a encore été modifié : « ${m.name} » est en cours d’écoute. Rappelle la même commande dans quelques secondes.` };
  }
  const style = STYLES.find((s) => s.id === work.style);
  const notes = [];
  if (work.musique) {
    try { work.musique.media = await bank(work.musique.media); } catch (e) {
      if (e.later || /introuvable|projet/.test(e.message)) throw e;
      notes.push('musique non téléchargée (connexion Internet ?), montage posé sans elle');
      delete work.musique;
    }
  }
  for (const b of work.bruitages || []) b.media = await bank(b.media);
  const autoSounds = style && work.bruitagesAuto !== false ? await Promise.all(style.sons.map((s) => s && bank(s))) : null;
  const beatsOf = new Map();
  if (work.musique && work.caleRythme) { const m = pick(work.musique.media); if (!heard.get(m.id)?.beats) heard.set(m.id, { ...heard.get(m.id), ...await detectBeats(m) }); beatsOf.set(m.id, heard.get(m.id).beats || []); }
  for (const sc of work.scenes || []) for (const l of sc.calques || []) if (l.svg) await drawSvg(sc, l, aspect);
  const result = compile(work, {
    media: state.media.filter((m) => !m.pending), newId, group: groupWords, items, filters, autoSounds,
    words: new Map([...heard].map(([id, i]) => [id, i.words || []])), scores: new Map([...heard].filter(([, i]) => i.scores?.length).map(([id, i]) => [id, i.scores])),
    beats: (id, from) => (beatsOf.get(id) || []).map((b) => b - from).filter((b) => b > 0),
    presets: PRESETS, captions: captionStyles, defaults: DEFAULT_STYLE, transitions: TRANSITIONS, anims: ANIMS, loops: LOOPS, textAnims: TEXT_ANIMS, fonts: new Set(FONTS),
    svg: (sc, l) => state.media.find((m) => m.id === drawings.get(String(l.svg).trim())),
  });
  result.warnings.push(...notes);
  if (!plan.musique) result.warnings.push('aucune musique : ajoute « musique » si elle sert la vidéo');
  checkpoint();
  emit('media'); // la bibliothèque cache les dessins de la scène
  Object.assign(state, { aspect: result.aspect, background: result.background, tracks: result.tracks, clips: result.clips, selectedId: null, soundSel: null, time: 0 });
  emit();
  player.seek(0);
  built.set(current.id, { plan: saved, key: timelineKey() });
  await projectFonts(state.clips);
  await store.waitForMediaWrites();
  await saveNow();
  toast('Montage de Claude posé sur la timeline');
  return { texte: [`Montage posé : ${secs(result.duration)} s, ${result.clips.length} clips sur ${result.tracks.length} pistes.`,
    result.plans.map((p) => `plan ${p.n} : ${secs(p.debut)} → ${secs(p.fin)} s · ${p.media}${p.voice ? ' · voix' : ''}`).join('\n'),
    result.warnings.length ? `À corriger ou à vérifier :\n- ${result.warnings.join('\n- ')}` : 'Aucune alerte automatique.',
    'Appelle maintenant regarder_montage.'].join('\n\n') };
}

async function retoucher({ changements, ecraser = false }) {
  const auto = built.get(current.id);
  if (!auto) throw Error('Aucun montage de Claude dans ce projet : utilise « monter » avec un plan complet.');
  if (!changements || typeof changements !== 'object') throw Error('« changements » est obligatoire.');
  const plan = structuredClone(auto.plan);
  for (const [k, v] of Object.entries(changements)) {
    // { "textes": { "2": {…} } } ne remplace que le deuxième texte ; null le retire
    if (Array.isArray(plan[k]) && v && typeof v === 'object' && !Array.isArray(v)) {
      const next = plan[k].map((x, i) => (String(i + 1) in v ? v[i + 1] && { ...x, ...v[i + 1] } : x));
      for (const n of Object.keys(v)) if (!(+n >= 1 && +n <= plan[k].length + 1)) throw Error(`« ${k} » ${n} n’existe pas (il y en a ${plan[k].length}).`);
      if (v[plan[k].length + 1]) next.push(v[plan[k].length + 1]);
      plan[k] = next.filter(Boolean);
    } else if (v === null) delete plan[k]; else plan[k] = v;
  }
  return monter({ plan, ecraser });
}

async function regarder({ temps, images } = {}) {
  const total = projectDuration();
  if (!total) throw Error('La timeline est vide.');
  // au milieu de chaque élément important plutôt qu'à intervalles réguliers
  let times = [].concat(temps ?? []).map(Number).filter((t) => t >= 0 && t < total);
  if (!times.length) {
    const n = Math.max(4, Math.min(20, Math.round(+images) || Math.ceil(total / 1.6)));
    times = Array.from({ length: n }, (_, i) => total * (i + 0.5) / n);
  }
  times = times.slice(0, 20);
  const back = state.time, cells = [];
  player.pause();
  await projectFonts(state.clips);
  try {
    for (const t of times) {
      await player.renderAt(t);
      const src = player.canvasEl(), k = Math.min(1, 640 / Math.max(src.width, src.height)), cv = document.createElement('canvas');
      cv.width = Math.round(src.width * k); cv.height = Math.round(src.height * k);
      cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
      cells.push({ source: cv, w: cv.width, h: cv.height, label: `${secs(t)} s` });
    }
  } finally { player.endPrecise(); player.seek(Math.min(back, total)); }
  const row = (c) => `${secs(c.start)} → ${secs(clipEnd(c))} · ${c.track} · ${clipType(c) === 'text' ? `« ${c.text.replace(/\n/g, ' ')} »` : mediaOf(c)?.name}${c.modelName ? ` (${c.modelName})` : ''}`;
  const shown = state.clips.filter((c) => !c.caption && clipType(c) !== 'audio').sort((x, y) => x.start - y.start);
  return { texte: `Rendu réel du montage (${secs(total)} s). Vérifie : accroche, lisibilité, visages et sous-titres dégagés, rien de coupé au bord, rythme, cohérence des couleurs.\n\n${shown.slice(0, 80).map(row).join('\n')}`, images: [sheet(cells)] };
}

const commands = { etat, guide_montage: guide, voir_media: voir, ecouter_media: ecouter, monter, retoucher, regarder_montage: regarder };
let queue = Promise.resolve();
/** Point d'entrée : une commande à la fois, jamais pendant un export. */
export function runCommand(name, args = {}) {
  const run = async () => {
    if (!Object.hasOwn(commands, name)) throw Error(`Commande inconnue : ${name}`);
    if (!document.getElementById('exportModal').hidden) throw Error('Un export est ouvert dans MotionLab : attends qu’il soit terminé.');
    if (document.body.classList.contains('studio-open')) throw Error('L’éditeur d’images est ouvert dans MotionLab : demande à l’utilisateur de revenir au montage vidéo.');
    if (!current.id) throw Error('MotionLab n’a pas fini de démarrer, réessaie.');
    if (isHomeOpen()) {
      if (!visible().length) throw Error('MotionLab affiche l’accueil et le projet ouvert est vide. Demande à l’utilisateur de créer une vidéo et d’y glisser ses médias.');
      closeHome();
    }
    return commands[name](args);
  };
  const result = queue.then(run);
  queue = result.catch(() => {});
  return result;
}
