import samples from './soundCatalog.json';
import { musicIndex, onlineMusic, audioDuration } from './music.js';
import { state, importFiles, importNative } from './state.js';
import { hasNativeImport, soundBankBridge } from './native.js';
import { icon, toast } from './ui.js';
import { importBankSound, soundError } from './soundImport.js';
import './sounds.css';

const local = sound => state.media.find(m => m.soundId === sound.id && m.url);
const url = sound => local(sound)?.url || sound.url || `${import.meta.env.BASE_URL}sounds/${sound.id}.mp3`;
const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim();
const duration = s => s < 10 ? s.toFixed(1).replace('.', ',') + ' s'
  : Math.floor(Math.round(s) / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');

let preview;
export function stopSoundPreview() {
  if (!preview) return;
  const { audio, button } = preview;
  preview = null;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  button.querySelector('use').setAttribute('href', '#i-play');
  button.setAttribute('aria-pressed', 'false');
  button.style.removeProperty('--progress');
}

async function listen(sound, button) {
  const same = preview?.button === button;
  stopSoundPreview();
  if (same) return;
  const audio = new Audio(url(sound));
  preview = { audio, button };
  button.querySelector('use').setAttribute('href', '#i-pause');
  button.setAttribute('aria-pressed', 'true');
  audio.ontimeupdate = () => {
    if (preview?.audio === audio) button.style.setProperty('--progress', (audio.currentTime / (audio.duration || sound.seconds || 1) * 100) + '%');
  };
  audio.onloadedmetadata = () => {
    if (sound.url && Number.isFinite(audio.duration)) button.querySelector('small').textContent = sound.group + ' · ' + duration(audio.duration);
  };
  audio.onended = () => { if (preview?.audio === audio) stopSoundPreview(); };
  audio.onerror = () => { if (preview?.audio === audio) { stopSoundPreview(); toast('Écoute indisponible. Vérifie ta connexion.', 'error'); } };
  try { await audio.play(); }
  catch {
    if (preview?.audio !== audio) return;
    stopSoundPreview();
    toast('Écoute indisponible pour ce son.', 'error');
  }
}

export const bankSounds = samples;
export { mediaFor as bankMedia };
async function mediaFor(sound, active, signal) {
  const found = local(sound);
  if (found) return found.id;
  const name = sound.title + '.mp3';
  let id;
  if (hasNativeImport) {
    id = await importBankSound(sound, signal, active, soundBankBridge, importNative);
  } else {
    const response = await fetch(url(sound), {signal});
    if (!response.ok) throw Error('MP3 indisponible');
    const blob = await response.blob();
    if (sound.bytes && blob.size !== sound.bytes) throw Error('Fichier incomplet');
    if (!active()) return;
    if (sound.url) {
      const src = URL.createObjectURL(blob);
      try { await audioDuration(src); } finally { URL.revokeObjectURL(src); }
    }
    if (!active()) return;
    [id] = await importFiles([new File([blob], name, { type: 'audio/mpeg' })]);
  }
  if (!id || !active()) return;
  const media = state.media.find(m => m.id === id);
  if (media) media.soundId = sound.id;
  return id;
}

const escape = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function initSounds({ pause, add, projectId }) {
  const panel = document.getElementById('soundBank');
  const search = panel.querySelector('input');
  const groups = panel.querySelector('.sound-groups');
  const list = panel.querySelector('.sound-list');
  const info = panel.querySelector('.sound-info');
  const status = panel.querySelector('.sound-status');
  const effects = samples.filter(s=>s.id.startsWith('fx-'));
  let songs = [], kind = 'music', group = '', limit = 30, busy, requested = false;
  const catalog = () => kind === 'music' ? songs : effects;
  function render(more = false) {
    if (!more) { stopSoundPreview(); limit = 30; list.replaceChildren(); }
    const query = normalize(search.value);
    const matches = catalog().filter(s => (!group || s.group === group) &&
      normalize(s.title + ' ' + s.group).includes(query));
    info.innerHTML = kind === 'music'
      ? matches.length + ' titres · <a target="_blank" rel="noopener" href="https://github.com/0lhi/FreePD">FreePD</a> · <a target="_blank" rel="noopener" href="https://creativecommons.org/publicdomain/zero/1.0/deed.fr">CC0</a>'
      : 'Bruitages MotionLab · Utilisation libre';
    list.querySelector('[data-more]')?.remove();
    const offset = more ? limit : 0;
    if (more) limit += 30;
    list.insertAdjacentHTML('beforeend', matches.slice(offset,limit).map(s => {
      const title = escape(s.title);
      const detail = local(s) ? 'Dans le projet' : s.bytes ? (s.bytes / 1e6).toFixed(1).replace('.',',') + ' Mo' : duration(s.seconds);
      return `<div class="sound-item" data-id="${s.id}">
        <button class="sound-play" aria-label="Écouter ${title}" aria-pressed="false">
          <span>${icon('play')}</span><strong title="${title}">${title}</strong>
          <small>${s.group} · ${detail}</small>
        </button>
        <button class="sound-add" title="Ajouter au curseur" aria-label="Ajouter ${title} au curseur">${icon('plus')}</button>
      </div>`;
    }).join(''));
    if (!matches.length) list.textContent = catalog().length ? 'Aucun résultat.' : 'Chargement du catalogue…';
    if (limit < matches.length) list.insertAdjacentHTML('beforeend','<button class="btn-wide" data-more>Afficher la suite</button>');
  }
  function select(next) {
    kind = next;
    group = '';
    search.value = '';
    panel.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === kind));
    const names = new Set(catalog().map(s=>s.group));
    groups.innerHTML = ['', ...names].map(g =>
      `<button data-group="${g}" aria-pressed="${!g}">${g || 'Tout'}</button>`).join('');
    groups.scrollLeft = 0;
    render();
  }
  async function load() {
    if (panel.hidden || requested) return;
    requested = true;
    const fallback = import('./freepd.json');
    const remote = onlineMusic().catch(()=>null);
    songs = musicIndex((await fallback).default);
    if (kind === 'music') select(kind);
    const fresh = await remote;
    if (fresh && !busy && !preview && !group && !search.value && limit === 30 &&
        fresh[0]?.url !== songs[0]?.url) {
      songs = fresh;
      if (kind === 'music') select(kind);
    }
  }
  new MutationObserver(load).observe(panel,{attributes:true,attributeFilter:['hidden']});
  search.oninput = () => render();
  panel.onclick = async e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-cancel')) return busy?.abort();
    if (button.hasAttribute('data-more')) return render(true);
    if (button.dataset.kind) return select(button.dataset.kind);
    if (button.hasAttribute('data-group')) {
      group = button.dataset.group;
      groups.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === button));
      return render();
    }
    const sound = catalog().find(s => s.id === button.closest('[data-id]')?.dataset.id);
    if (!sound) return;
    if (state.playing) pause();
    if (button.matches('.sound-play')) return listen(sound, button);
    if (busy) return;
    stopSoundPreview();
    const at = state.time, project = projectId();
    busy = new AbortController();
    const {signal} = busy;
    const active = () => project === projectId() && !signal.aborted;
    const timer = setTimeout(()=>busy?.abort('timeout'),90000);
    button.disabled = true;
    status.innerHTML = '<span>' + (local(sound) || !sound.url ? 'Ajout' : 'Téléchargement') + ' · ' + escape(sound.title) + '</span><button data-cancel>Annuler</button>';
    try {
      const id = await mediaFor(sound, active, signal);
      if (id && active()) {
        stopSoundPreview();
        add(id, at, !sound.url);
        button.closest('.sound-item')?.querySelector('small')?.replaceChildren(sound.group + ' · Dans le projet');
      }
    } catch (error) {
      if (project === projectId() && (!signal.aborted || signal.reason === 'timeout')) {
        console.warn('Ajout du son', sound.id, error.code || error.message);
        toast(soundError(error, signal), 'error');
      }
    } finally {
      clearTimeout(timer);
      status.replaceChildren();
      busy = null;
      button.disabled = false;
    }
  };
  for (const id of ['exportBtn','projectsBtn','brandHome']) {
    document.getElementById(id).addEventListener('click',()=>{ stopSoundPreview(); busy?.abort(); });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopSoundPreview(); });
  select(kind);
  load();
}
