import catalog from './soundCatalog.json';
import { state, importFiles, importNative } from './state.js';
import { hasNativeImport, storeSound } from './native.js';
import { icon, toast } from './ui.js';
import './sounds.css';

const url = sound => `${import.meta.env.BASE_URL}sounds/${sound.id}.mp3`;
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
    if (preview?.audio === audio) button.style.setProperty('--progress', (audio.currentTime / sound.seconds * 100) + '%');
  };
  audio.onended = () => { if (preview?.audio === audio) stopSoundPreview(); };
  try { await audio.play(); }
  catch {
    if (preview?.audio !== audio) return;
    stopSoundPreview();
    toast('Écoute indisponible pour ce son.', 'error');
  }
}

async function mediaFor(sound, active) {
  const found = state.media.find(m => m.soundId === sound.id && m.url);
  if (found) return found.id;
  const response = await fetch(url(sound));
  if (!response.ok) throw new Error('MP3 indisponible');
  const blob = await response.blob();
  const name = sound.title + '.mp3';
  const location = hasNativeImport && await storeSound(blob, sound.id);
  if (!active()) return;
  const [id] = location
    ? await importNative(async () => [{ ...location, name, type: 'audio', duration: sound.seconds, hasAudio: true }])
    : await importFiles([new File([blob], name, { type: 'audio/mpeg' })]);
  const media = state.media.find(m => m.id === id);
  if (media) media.soundId = sound.id;
  return id;
}

export function initSounds({ pause, add, projectId }) {
  const panel = document.getElementById('soundBank');
  const search = panel.querySelector('input');
  const groups = panel.querySelector('.sound-groups');
  const list = panel.querySelector('.sound-list');
  let kind = 'music', group = '', busy = false;
  function render() {
    stopSoundPreview();
    const sounds = catalog.filter(s => s.id.startsWith(kind + '-'));
    const query = normalize(search.value);
    const matches = sounds.filter(s => (!group || s.group === group) &&
      normalize(`${s.title} ${s.group} ${s.bpm || ''}`).includes(query));
    list.innerHTML = matches.map(s => `
      <div class="sound-item" data-id="${s.id}">
        <button class="sound-play" aria-label="Écouter ${s.title}" aria-pressed="false">
          <span>${icon('play')}</span>
          <strong>${s.title}</strong>
          <small>${s.group} · ${s.bpm ? s.bpm + ' BPM · ' : ''}${duration(s.seconds)}</small>
        </button>
        <button class="sound-add" aria-label="Ajouter ${s.title} au curseur">${icon('plus')}</button>
      </div>`).join('') || '<p>Aucun son trouvé. Essaie un autre mot ou style.</p>';
  }
  function select(next) {
    kind = next;
    group = '';
    search.value = '';
    panel.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === kind));
    const names = new Set(catalog.filter(s => s.id.startsWith(kind + '-')).map(s => s.group));
    groups.innerHTML = ['', ...names].map(g =>
      `<button data-group="${g}" aria-pressed="${!g}">${g || 'Tout'}</button>`).join('');
    groups.scrollLeft = 0;
    render();
  }
  search.oninput = render;
  panel.onclick = async e => {
    const button = e.target.closest('button');
    if (!button || busy) return;
    if (button.dataset.kind) return select(button.dataset.kind);
    if (button.hasAttribute('data-group')) {
      group = button.dataset.group;
      groups.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === button));
      return render();
    }
    const sound = catalog.find(s => s.id === button.closest('[data-id]')?.dataset.id);
    if (!sound) return;
    if (state.playing) pause();
    if (button.matches('.sound-play')) return listen(sound, button);
    stopSoundPreview();
    const at = state.time, project = projectId();
    const active = () => project === projectId();
    busy = true;
    button.disabled = true;
    try {
      const id = await mediaFor(sound, active);
      if (id && active()) add(id, at, !sound.bpm);
    } catch {
      toast('Impossible d’ajouter ce son.', 'error');
    } finally {
      button.disabled = busy = false;
    }
  };
  for (const id of ['exportBtn', 'projectsBtn', 'brandHome']) {
    document.getElementById(id).addEventListener('click', stopSoundPreview);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopSoundPreview(); });
  select(kind);
}
