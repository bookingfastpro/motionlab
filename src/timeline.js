// Timeline multipiste : règle, pistes, clips (déplacer, rogner), tête de lecture, dépôt de médias.
import { haptic } from './native.js';
import {
  state, emit, checkpoint, mediaOf, clipDuration, clipEnd, projectDuration, trackOf, kindFor, addClip, removeTrack,
  clipType, sourceDuration, clipLabel, beatTimes,
} from './state.js';
import * as player from './player.js';
import { waveform } from './audio.js';
import { keyTimes } from './effects.js';
import { TRANSITIONS } from './transitions.js';

const $ = (id) => document.getElementById(id);
let labelsEl, scrollEl, contentEl, playheadEl;
const TRACK_TOP = 26; // hauteur de la règle

export function fmt(t, withCs = true) {
  t = Math.max(0, t);
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const cs = Math.floor((t % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` + (withCs ? `.${String(cs).padStart(2, '0')}` : '');
}

let openTab = () => {};
export const setTabOpener = (fn) => { openTab = fn; };

export function init() {
  labelsEl = $('tlLabels');
  scrollEl = $('tlScroll');
  contentEl = $('tlContent');
  render();
}

function tickStep(pps) {
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  return steps.find((s) => s * pps >= 70) || 600;
}

export function render() {
  const pps = state.pps;
  const total = Math.max(projectDuration() + 10, scrollEl.clientWidth / pps);
  const width = Math.ceil(total * pps);

  // libellés
  labelsEl.innerHTML = '<div class="tl-ruler-spacer"></div>' + state.tracks.map((t) => {
    const removable = state.tracks.filter((x) => x.kind === t.kind).length > 1;
    const empty = !state.clips.some((c) => c.track === t.id) ? ' empty' : '';
    return `<div class="tl-label${empty}"><svg><use href="#i-${t.kind === 'video' ? 'layer-video' : 'audio'}"/></svg><span>${t.id}</span>${removable ? `<button data-remove="${t.id}" title="Supprimer la piste ${t.id} et ses clips" aria-label="Supprimer la piste">×</button>` : ''}</div>`;
  }).join('');
  labelsEl.querySelectorAll('[data-remove]').forEach((b) => (b.onclick = () => removeTrack(b.dataset.remove)));

  // règle
  const step = tickStep(pps);
  let ticks = '';
  for (let s = 0; s <= total; s += step) {
    ticks += `<div class="tick" style="left:${s * pps}px">${fmt(s, false)}</div>`;
    ticks += `<div class="tick minor" style="left:${(s + step / 2) * pps}px"></div>`;
  }

  // pistes + clips
  const rows = state.tracks.map((t) => {
    const clips = state.clips.filter((c) => c.track === t.id).map((c) => {
      const type = clipType(c);
      const m = mediaOf(c);
      const sel = c.id === state.selectedId ? ' selected' : '';
      let bg = type !== 'audio' && m && m.thumb ? `background-image:url('${m.thumb}')` : '';
      if (type === 'audio' && m) {
        const w = waveform(m, () => render());
        if (w && w.url) {
          const k = pps / c.speed; // pixels par seconde de média
          bg = `background-image:url('${w.url}');background-size:${m.duration * k}px 70%;background-position:${-c.in * k}px 60%;background-repeat:no-repeat`;
        }
      }
      const beats = c.beats ? beatTimes(c).map((b) => `<i class="beat" style="left:${(b - c.start) * pps}px"></i>`).join('') : '';
      const keys = c.keys?.length ? keyTimes(c).map((k) => `<i class="kf" style="left:${(k - c.start) * pps}px">◆</i>`).join('') : '';
      const fx = '';
      const fades = (c.fadeIn > 0 ? `<i class="fade in" style="width:${(c.fadeIn * pps)}px"></i>` : '') +
        (c.fadeOut > 0 ? `<i class="fade out" style="width:${(c.fadeOut * pps)}px"></i>` : '');
      const badge = c.speed !== 1 ? `<span class="badge">${c.speed}×</span>` : '';
      const icon = '';
      return `<div class="clip ${type}${sel}" data-id="${c.id}" style="left:${c.start * pps}px;width:${Math.max(4, clipDuration(c) * pps)}px;${bg}">
        ${fades}${beats}${keys}<div class="h l"></div><span class="name">${fx ? fx + ' ' : ''}${icon}${escapeHtml(clipLabel(c))}${c.bpm ? ` · ${c.bpm} BPM` : ''}</span>${badge}<div class="h r"></div></div>`;
    }).join('');
    let joins = '';
    if (t.kind === 'video') {
      const list = state.clips.filter((c) => c.track === t.id).sort((a, b) => a.start - b.start);
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1], b = list[i];
        if (Math.abs(clipEnd(a) - b.start) > 0.05) continue;
        const has = b.trans && b.trans.type !== 'none';
        joins += `<button class="join${has ? ' has' : ''}" data-join="${b.id}" style="left:${b.start * pps}px" title="${has ? TRANSITIONS[b.trans.type] : 'Ajouter une transition'}">${has ? '⧓' : '+'}</button>`;
      }
    }
    return `<div class="track-row ${t.kind}${clips ? '' : ' empty'}" data-track="${t.id}">${clips}${joins}</div>`;
  }).join('');

  contentEl.style.width = width + 'px';
  contentEl.innerHTML = `<div class="ruler" id="ruler">${ticks}</div>${rows}<div class="playhead" id="playhead"><div class="ph-grab" title="Glisse pour déplacer la tête de lecture"></div></div>`;
  playheadEl = $('playhead');
  updatePlayhead();
  bind();
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function updatePlayhead(follow = false) {
  if (!playheadEl) return;
  const x = state.time * state.pps;
  playheadEl.style.left = x + 'px';
  if (follow) {
    const { scrollLeft, clientWidth } = scrollEl;
    if (x > scrollLeft + clientWidth - 40 || x < scrollLeft) scrollEl.scrollLeft = x - 60;
  }
}

const timeFromEvent = (e) => {
  const r = contentEl.getBoundingClientRect();
  return Math.max(0, (e.clientX - r.left) / state.pps);
};

function snapPoints(excludeId) {
  const pts = [0, state.time];
  for (const c of state.clips) {
    if (c.id !== excludeId) pts.push(c.start, clipEnd(c));
    if (c.beats) pts.push(...beatTimes(c)); // aimant sur les temps forts de la musique
  }
  return pts;
}
function snap(t, pts) {
  const th = 8 / state.pps;
  let best = null;
  for (const p of pts) if (Math.abs(p - t) < th && (best === null || Math.abs(p - t) < Math.abs(best - t))) best = p;
  // petite vibration (app iOS) quand le clip s'aimante sur un nouveau point
  if (best !== null && best !== lastSnap && performance.now() - lastBuzz > 120) { haptic('select'); lastBuzz = performance.now(); }
  if (best !== null) lastSnap = best;
  return best;
}
let lastSnap = null, lastBuzz = 0;

function bind() {
  // règle : déplacer la tête de lecture (clic ou glisser)
  // Au doigt (iOS), la règle et la poignée jaune ne doivent jamais faire défiler la timeline :
  // touch-action: none en CSS, et défilement automatique quand on approche d'un bord.
  const dragPlayhead = (el, e) => {
    e.preventDefault();
    e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    if (state.playing) player.pause();
    let lastX = e.clientX, raf = 0;
    const seekAt = (x) => player.seek(timeFromEvent({ clientX: x }));
    const edgeScroll = () => {
      const r = scrollEl.getBoundingClientRect();
      const edge = 36;
      const v = lastX < r.left + edge ? -(r.left + edge - lastX) : lastX > r.right - edge ? lastX - (r.right - edge) : 0;
      if (v) { scrollEl.scrollLeft += v * 0.35; seekAt(lastX); }
      raf = requestAnimationFrame(edgeScroll);
    };
    seekAt(e.clientX);
    playheadEl?.classList.add('dragging');
    raf = requestAnimationFrame(edgeScroll);
    el.onpointermove = (ev) => { lastX = ev.clientX; seekAt(ev.clientX); };
    el.onpointerup = el.onpointercancel = () => {
      el.onpointermove = el.onpointerup = el.onpointercancel = null;
      cancelAnimationFrame(raf);
      playheadEl?.classList.remove('dragging');
      haptic('select');
    };
  };
  const ruler = $('ruler');
  ruler.onpointerdown = (e) => dragPlayhead(ruler, e);
  const grab = playheadEl?.querySelector('.ph-grab');
  if (grab) grab.onpointerdown = (e) => dragPlayhead(grab, e);

  // clic sur une zone vide d'une piste : désélectionne et place le curseur
  contentEl.querySelectorAll('.track-row').forEach((row) => {
    row.onpointerdown = (e) => {
      if (e.target !== row) return;
      state.selectedId = null;
      player.seek(timeFromEvent(e));
      emit('selection');
    };
    // dépôt depuis la bibliothèque
    row.ondragover = (e) => {
      if (!e.dataTransfer.types.includes('text/media-id')) return;
      e.preventDefault();
      row.classList.add('drop-target');
    };
    row.ondragleave = () => row.classList.remove('drop-target');
    row.ondrop = (e) => {
      e.preventDefault();
      row.classList.remove('drop-target');
      const id = e.dataTransfer.getData('text/media-id');
      if (id) addClip(id, row.dataset.track, timeFromEvent(e));
    };
  });

  contentEl.querySelectorAll('[data-join]').forEach((b) => {
    b.onpointerdown = (e) => e.stopPropagation();
    b.onclick = () => {
      const c = state.clips.find((x) => x.id === b.dataset.join);
      if (!c) return;
      if (!c.trans || c.trans.type === 'none') { checkpoint(); c.trans = { type: 'fade', dur: 0.5 }; }
      state.selectedId = c.id;
      openTab('trans');
      emit();
    };
  });
  contentEl.querySelectorAll('.clip').forEach((el) => {
    el.onpointerdown = (e) => startDrag(e, el);
  });
}

function startDrag(e, el) {
  e.preventDefault();
  e.stopPropagation();
  const clip = state.clips.find((c) => c.id === el.dataset.id);
  if (!clip) return;
  if (state.selectedId !== clip.id) { state.selectedId = clip.id; emit('selection'); }
  const mode = e.target.classList.contains('l') ? 'trimL' : e.target.classList.contains('r') ? 'trimR' : 'move';
  const type = clipType(clip);
  const maxOut = sourceDuration(clip);
  const o = { start: clip.start, in: clip.in, out: clip.out };
  const x0 = e.clientX;
  const pts = snapPoints(clip.id);
  let changed = false;
  const minLen = 0.1 * clip.speed;

  const onMove = (ev) => {
    const dt = (ev.clientX - x0) / state.pps;
    if (!changed) {
      if (Math.abs(ev.clientX - x0) < 3) return;
      checkpoint();
      changed = true;
    }
    if (mode === 'move') {
      let s = Math.max(0, o.start + dt);
      const dur = clipDuration(clip);
      const sStart = snap(s, pts);
      const sEnd = snap(s + dur, pts);
      if (sStart !== null) s = sStart;
      else if (sEnd !== null) s = sEnd - dur;
      clip.start = Math.max(0, s);
      // changer de piste
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.track-row');
      const tr = under && trackOf(under.dataset.track);
      if (tr && tr.kind === kindFor(type)) clip.track = tr.id;
    } else if (mode === 'trimR') {
      let endT = o.start + (o.out - o.in) / clip.speed + dt;
      const s = snap(endT, pts);
      if (s !== null) endT = s;
      clip.out = Math.min(maxOut, Math.max(o.in + minLen, o.in + (endT - o.start) * clip.speed));
    } else {
      let startT = o.start + dt;
      const s = snap(startT, pts);
      if (s !== null) startT = s;
      let newIn = o.in + (startT - o.start) * clip.speed;
      newIn = Math.max(0, Math.min(newIn, o.out - minLen));
      let newStart = o.start + (newIn - o.in) / clip.speed;
      if (newStart < 0) { newIn -= newStart * clip.speed; newStart = 0; }
      clip.in = newIn;
      clip.start = newStart;
    }
    render();
    player.refresh();
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    if (changed) emit();
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}
