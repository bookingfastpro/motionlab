// Timeline multipiste : règle, pistes, clips (déplacer, rogner), tête de lecture, dépôt de médias.
import { haptic, isIOS } from './native.js';
import {
  state, emit, checkpoint, mediaOf, clipDuration, clipEnd, projectDuration, trackOf, kindFor, addClip, removeTrack,
  clipType, sourceDuration, clipLabel, beatTimes, closeFirstTrim, clipGroup, timelineRows,
} from './state.js';
import * as player from './player.js';
import { waveform } from './audio.js';
import { visibleKeys } from './effects.js';
import { TRANSITIONS } from './transitions.js';
import { toggleMarker } from './capcut.js';
import { edgeSpeed, insertionPlan } from './reorder.js';
import { rowScroll } from './rowScroll.js';
import { selectedLane, blockAt, timeOnBlock } from './playheadSelection.js';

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

// ---------- tête de lecture centrée (téléphone et tablette) ----------
// La ligne jaune reste au milieu ; on fait glisser la timeline pour avancer ou reculer.
const coarse = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null;
const compact = typeof matchMedia === 'function' ? matchMedia('(max-width: 1024px)') : null; // téléphone et tablette
/** Tête de lecture centrée : téléphone et tablette (par la largeur d'écran), tout écran tactile, iPhone et iPad. */
export const isCentered = () => isIOS || !!coarse?.matches || !!compact?.matches;
let centerLine = null;
let pad = 0;           // marge avant 0 s et après la fin : permet de centrer n'importe quel instant
let appScroll = -1;    // dernière position imposée par l'app (lecture), à ne pas confondre avec le doigt
let glide = false;
let pinchActive = false;
let touching = false;  // un doigt fait défiler la timeline
let liftedId = null;   // clip soulevé par un appui long (garde son effet visuel pendant le déplacement)
let moving = false;

let onQuickAdd = () => {};
/** Action du bouton « + » au bout de la piste vidéo (branchée par main.js). */
export const setQuickAdd = (fn) => { onQuickAdd = fn; };

export function init() {
  labelsEl = $('tlLabels');
  scrollEl = $('tlScroll');
  contentEl = $('tlContent');
  centerLine = document.createElement('div');
  centerLine.className = 'center-playhead';
  centerLine.setAttribute('aria-hidden', 'true');
  scrollEl.parentElement.appendChild(centerLine);
  const apply = () => { document.body.classList.toggle('tl-centered', isCentered()); render(); };
  coarse?.addEventListener?.('change', apply);
  compact?.addEventListener?.('change', apply);
  document.body.classList.toggle('tl-centered', isCentered());
  // le doigt fait défiler : la position au centre devient le temps courant
  scrollEl.addEventListener('scroll', () => {
    updateRuler();
    if (!isCentered()) return;
    // Un dernier événement de défilement iOS peut arriver après le bouton Lecture.
    // Le glissement manuel met déjà le lecteur en pause avant de déplacer la piste.
    if (moving || (isIOS && state.playing)) return;
    if (!scrollEl.clientWidth || pinchActive || Math.abs(scrollEl.scrollLeft - appScroll) < 1.5) return;
    appScroll = scrollEl.scrollLeft;
    const t = Math.max(0, Math.min(projectDuration(), scrollEl.scrollLeft / state.pps));
    if (Math.abs(t - state.time) > 1e-4) player.seek(t);
  }, { passive: true });
  // La règle et la tête de lecture restent en haut quand on fait défiler les pistes.
  const body = scrollEl.parentElement;
  body.addEventListener('scroll', () => body.style.setProperty('--tl-y', `${body.scrollTop}px`), { passive: true });
  bindPan();
  // La timeline est cachée (largeur 0) quand un panneau prend sa place sur téléphone : à son retour, on
  // recalcule les marges et la ligne centrale, et on se replace sur le temps courant.
  if (typeof ResizeObserver === 'function') {
    let lastW = scrollEl.clientWidth, raf = 0;
    new ResizeObserver(() => {
      const w = scrollEl.clientWidth;
      if (w === lastW) return;
      lastW = w;
      cancelAnimationFrame(raf);
      if (w > 0) raf = requestAnimationFrame(() => { if (isCentered() || !shownRows.length) render(); else { updatePlayhead(); updateRuler(); } });
    }).observe(scrollEl);
  }
  render();
}

function tickStep(pps) {
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
  return steps.find((s) => s * pps >= 70) || 600;
}

// Conserver une largeur d'avance de chaque côté, même sur un montage de plusieurs heures.
let rulerWindow;
function updateRuler() {
  const r = rulerWindow;
  if (!r) return;
  const w = scrollEl.clientWidth;
  const x = scrollEl.scrollLeft - pad;
  if (!w || (r.w === w && x >= r.left && x <= r.right)) return;
  const { step, pps, total } = r;
  r.w = w;
  r.left = x - w / 2;
  r.right = x + w / 2;
  const start = Math.max(0, Math.floor((x - w) / (step * pps)) * step);
  const end = Math.min(total, (x + 2 * w) / pps);
  let ticks = '';
  for (let s = start; s <= end; s += step) {
    const label = fmt(s, false) + (s % 1 ? ',5' : '');
    ticks += `<div class="tick" style="left:${s * pps}px">${label}</div>`;
    ticks += `<div class="tick minor" style="left:${(s + step / 2) * pps}px"></div>`;
  }
  r.el.innerHTML = ticks;
}

let shownRows = [];
const rowBox = (id) => {
  const el = contentEl.querySelector(`.track-row[data-track="${id}"]`);
  return el && { id, top: el.offsetTop, height: el.offsetHeight };
};
/** Délier un modèle ajoute ses calques au-dessus des rushes : garder les vidéos et les sons à l'écran. */
function keepRows(ids, main, before) {
  const same = ids.length === shownRows.length && ids.every((id, i) => id === shownRows[i]);
  if (same || !main) return;
  const body = scrollEl.parentElement;
  if (!body.clientHeight) return; // timeline cachée : à refaire à son retour
  const added = ids.filter((id) => !shownRows.includes(id));
  const single = shownRows.length && added.length === 1 && ids.length === shownRows.length + 1;
  shownRows = ids;
  body.scrollTop = rowScroll({
    rows: ids.map(rowBox), main, added: single ? added[0] : null, before,
    view: body.clientHeight, ruler: $('ruler').offsetHeight,
  });
  body.style.setProperty('--tl-y', `${body.scrollTop}px`);
}

export function render() {
  if (glide) { glide = false; contentEl.style.transform = ''; }
  const pps = state.pps;
  const centered = isCentered();
  pad = centered ? Math.round(scrollEl.clientWidth / 2) : 0;
  // en mode centré, la timeline s'arrête à la fin du projet (+ place pour le bouton « + »)
  const total = centered ? projectDuration() + 1.5 : Math.max(projectDuration() + 10, scrollEl.clientWidth / pps);
  const width = Math.ceil(total * pps);

  // libellés
  const mainV = mainVideoTrack();
  const visible = timelineRows();
  // Le son d'une vidéo n'a pas de ligne à lui tant qu'il n'est pas séparé : une fois séparé,
  // c'est un clip audio ordinaire, sur une piste audio.
  labelsEl.innerHTML = '<div class="tl-ruler-spacer"></div>' + visible.map(({ track: t, clips }) => {
    const removable = state.tracks.filter((x) => x.kind === t.kind).length > 1 &&
      !state.clips.some(c => c.track === t.id && c.linkId);
    const empty = !clips.length ? ' empty' : '';
    const label = `<div class="tl-label${empty}"><svg><use href="#i-${t.kind === 'video' ? 'layer-video' : 'audio'}"/></svg><span>${t.id}</span>${removable ? `<button data-remove="${t.id}" title="Supprimer la piste ${t.id} et ses clips" aria-label="Supprimer la piste">×</button>` : ''}</div>`;
    return label;
  }).join('');
  labelsEl.querySelectorAll('[data-remove]').forEach((b) => (b.onclick = () => removeTrack(b.dataset.remove)));

  // pistes + clips
  const selected = state.clips.find(c => c.id === state.selectedId && c.id !== state.soundSel);
  const hideJoins = selected && (selected.linkId || ['video', 'image'].includes(clipType(selected)));
  const rows = visible.map(({ track: t, clips: blocks }) => {
    const clips = blocks.map((c) => {
      const type = clipType(c);
      const m = mediaOf(c);
      const active = c === selected || (c.linkId && c.linkId === selected?.linkId);
      const sel = (active ? ' selected' : '') + (c.linkId ? ' linked' : '');
      let bg = type !== 'audio' && m && m.thumb ? `background-image:url('${m.thumb}')` : '';
      if (c.linkId) {
        const name = escapeHtml(c.modelName);
        const duration = clipDuration(c);
        return `<div class="clip model${sel}${c.id === liftedId ? ' lifted' : ''}" data-id="${c.id}" title="${name}"
          style="left:${c.start * pps}px;width:${Math.max(4, duration * pps)}px;${bg}">
          <span class="name"><svg aria-hidden="true"><use href="#i-linked"/></svg>${name} · ${fmt(duration, false)}</span></div>`;
      }
      if (type === 'audio' && m) {
        const w = waveform(m, applyWave);
        if (w && w.url) {
          const k = pps / c.speed; // pixels par seconde de média
          bg = `background-image:url('${w.url}');background-size:${m.duration * k}px 70%;background-position:${-c.in * k}px 60%;background-repeat:no-repeat`;
        }
      }
      const beats = c.beats ? beatTimes(c).map((b) => `<i class="beat" style="left:${(b - c.start) * pps}px"></i>`).join('') : '';
      const keys = c.keys?.length ? visibleKeys(c,pps).map((k) => `<i class="kf" style="left:${(k - c.start) * pps}px">◆</i>`).join('') : '';
      const fx = '';
      const fades = (c.fadeIn > 0 ? `<i class="fade in" style="width:${(c.fadeIn * pps)}px"></i>` : '') +
        (c.fadeOut > 0 ? `<i class="fade out" style="width:${(c.fadeOut * pps)}px"></i>` : '');
      const prep = m && m.native && m.type === 'video' && (m.proxyState === 'making' || m.proxyState === 'checking');
      const badge = (c.speed !== 1 ? `<span class="badge">${c.speed}×</span>` : '')
        + (prep ? `<span class="prep" data-prep="${m.id}"><i class="spin"></i>${m.proxyPct > 0 ? `${m.proxyPct} %` : 'Préparation…'}</span>` : '');
      return `<div class="clip ${type}${sel}${c.id === liftedId ? ' lifted' : ''}" data-id="${c.id}" style="left:${c.start * pps}px;--grip-room:${pad + c.start * pps}px;width:${Math.max(4, clipDuration(c) * pps)}px;${bg}">
        ${fades}${beats}${keys}<div class="h l" title="Rogner le début"></div><span class="name">${fx ? fx + ' ' : ''}${escapeHtml(clipLabel(c))}${c.bpm ? ` · ${c.bpm} BPM` : ''}</span>${badge}<div class="h r" title="Rogner la fin"></div></div>`;
    }).join('');
    let joins = '';
    if (t.kind === 'video' && !hideJoins) {
      const list = blocks.slice().sort((a, b) => a.start - b.start);
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1], b = list[i];
        if (Math.abs(clipEnd(a) - b.start) > 0.05) continue;
        const has = b.trans && b.trans.type !== 'none';
        joins += `<button class="join${has ? ' has' : ''}" data-join="${b.id}" style="left:${b.start * pps}px" title="${has ? TRANSITIONS[b.trans.type] : 'Ajouter une transition'}">${has ? '⧓' : '+'}</button>`;
      }
    }
    // Bouton « + » au bout de la piste vidéo principale.
    let add = '';
    if (t.id === mainV?.id) {
      const end = blocks.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
      add = `<button class="track-end-add" data-quickadd style="left:${end * pps + 8}px" title="Ouvrir les médias" aria-label="Ouvrir les médias pour ajouter un rush en fin de piste"><svg><use href="#i-plus"/></svg></button>`;
    }
    const row = `<div class="track-row ${t.kind}${clips ? '' : ' empty'}" data-track="${t.id}">${clips}${joins}${add}</div>`;
    return row;
  }).join('');

  const ids = visible.map((r) => r.track.id);
  const anchor = ids.includes(mainV?.id) ? mainV.id : visible.filter((r) => r.track.kind === 'video').at(-1)?.track.id || ids[0];
  const old = shownRows.includes(anchor) && rowBox(anchor);
  const before = old ? old.top - scrollEl.parentElement.scrollTop : null;

  contentEl.style.width = width + 2 * pad + 'px';
  contentEl.style.paddingLeft = pad + 'px';
  contentEl.style.paddingRight = pad + 'px';
  const marks = (state.markers || []).map((m) => `<button class="tl-marker" data-mk="${m.id}" style="left:${pad + m.t * pps}px;--mk:${m.color}" title="Marqueur à ${fmt(m.t, false)} — clic : y aller, double-clic : retirer" aria-label="Marqueur à ${fmt(m.t, false)}"></button>`).join('');
  contentEl.innerHTML = `<div class="ruler" id="ruler"></div>${marks}${rows}<div class="playhead" id="playhead"><div class="ph-grab" title="Glisse pour déplacer la tête de lecture"></div></div>`;
  contentEl.querySelectorAll('.tl-marker').forEach((b) => {
    const m = state.markers.find((x) => x.id === b.dataset.mk);
    b.onpointerdown = (e) => e.stopPropagation();
    b.onclick = (e) => { e.stopPropagation(); player.seek(m.t); };
    b.ondblclick = (e) => { e.stopPropagation(); toggleMarker(m.t, 0.001); };
  });
  playheadEl = $('playhead');
  keepRows(ids, anchor, before);
  if (centerLine) {
    centerLine.hidden = !centered;
    centerLine.style.left = `${scrollEl.offsetLeft + scrollEl.clientWidth / 2}px`;
  }
  updatePlayhead();
  rulerWindow = { el: $('ruler'), step: tickStep(pps), pps, total };
  updateRuler();
  bind(visible);
}

// Une onde terminée ne doit pas reconstruire les pistes sous le doigt.
function applyWave(media, wave) {
  const clips = new Map(state.clips.filter(c => c.mediaId === media.id).map(c => [c.id, c]));
  for (const el of contentEl.querySelectorAll('.vwave, .clip.audio')) {
    const video = el.classList.contains('vwave');
    const c = clips.get(video ? el.dataset.clip : el.dataset.id);
    if (!c) continue;
    if (video) {
      el.classList.remove('loading');
      el.classList.toggle('silent', !wave.url);
      if (!wave.url && !el.firstElementChild) el.innerHTML = '<span>pas de son</span>';
    }
    if (!wave.url) continue;
    const k = state.pps / c.speed;
    Object.assign(el.style, {
      backgroundImage: `url("${wave.url}")`,
      backgroundSize: `${media.duration * k}px ${video ? 80 : 70}%`,
      backgroundPosition: `${-c.in * k}px ${video ? 50 : 60}%`,
      backgroundRepeat: 'no-repeat',
    });
  }
}

/** Piste vidéo principale : la plus basse des pistes vidéo (celle où arrivent les médias). */
function mainVideoTrack() {
  const v = state.tracks.filter((t) => t.kind === 'video');
  return v[v.length - 1];
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function updatePlayhead(follow = false) {
  if (!playheadEl) return;
  const x = state.time * state.pps;
  // Pendant la lecture, déplacer la piste sur le compositeur, au sous-pixel.
  // Recaler le scroll réel par petites sections pour garder la règle à jour.
  if (isIOS && state.playing && isCentered() && !pinchActive) {
    if (!glide || Math.abs(appScroll-x) > 64) {
      scrollEl.scrollLeft = Math.round(x);
      appScroll = scrollEl.scrollLeft;
      glide = true;
    }
    contentEl.style.transform = `translate3d(${appScroll-x}px,0,0)`;
    return;
  }
  if (glide) {
    glide = false;
    contentEl.style.transform = '';
    scrollEl.scrollLeft = Math.round(x);
    appScroll = scrollEl.scrollLeft;
  }
  if (isCentered()) {
    // la ligne reste au centre : c'est la timeline qui se déplace
    if (!touching || (isIOS && state.playing)) {
      const target = Math.round(x);
      if (Math.abs(scrollEl.scrollLeft - target) >= 1) { scrollEl.scrollLeft = target; appScroll = scrollEl.scrollLeft; }
    }
    return;
  }
  playheadEl.style.left = x + 'px';
  if (follow) {
    const { scrollLeft, clientWidth } = scrollEl;
    if (x > scrollLeft + clientWidth - 40 || x < scrollLeft) scrollEl.scrollLeft = x - 60;
  }
}

const timeFromEvent = (e) => {
  const r = contentEl.getBoundingClientRect();
  return Math.max(0, (e.clientX - r.left - pad) / state.pps);
};

function snapPoints(group) {
  const pts = [0, state.time];
  for (const c of state.clips) {
    if (group.parts.includes(c)) continue;
    pts.push(c.start, clipEnd(c));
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

function bind(visible) {
  // règle : déplacer la tête de lecture (clic ou glisser)
  // Au doigt (iOS), la règle et la poignée jaune ne doivent jamais faire défiler la timeline :
  // touch-action: none en CSS, et défilement automatique quand on approche d'un bord.
  const dragPlayhead = (el, e) => {
    e.preventDefault();
    e.stopPropagation();
    // La règle et la poignée sont recréées à chaque changement de sélection.
    // Capturer sur le conteneur persistant pour garder la main jusqu'au relâchement.
    scrollEl.setPointerCapture(e.pointerId);
    if (state.playing) player.pause();
    const selected = state.clips.find(c => c.id === state.selectedId);
    const soundOnly = !!selected && state.soundSel === selected.id;
    const lane = selectedLane(visible, selected, soundOnly, clipEnd);
    let lastX = e.clientX, raf = 0;
    const seekAt = (x) => {
      player.seek(timeFromEvent({ clientX: x }));
      const id = blockAt(lane, state.time, state.selectedId);
      if (id !== state.selectedId) {
        state.selectedId = id;
        state.soundSel = soundOnly ? id : null;
        emit('selection');
        playheadEl?.classList.add('dragging');
      }
    };
    const edgeScroll = () => {
      const r = scrollEl.getBoundingClientRect();
      const edge = 36;
      const v = lastX < r.left + edge ? -(r.left + edge - lastX) : lastX > r.right - edge ? lastX - (r.right - edge) : 0;
      if (v) {
        const before = scrollEl.scrollLeft;
        scrollEl.scrollLeft += v * 0.35;
        if (before !== scrollEl.scrollLeft) seekAt(lastX);
      }
      raf = requestAnimationFrame(edgeScroll);
    };
    seekAt(e.clientX);
    playheadEl?.classList.add('dragging');
    raf = requestAnimationFrame(edgeScroll);
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return;
      lastX = ev.clientX;
      seekAt(lastX);
    };
    const finish = ev => {
      if (ev.pointerId != null && ev.pointerId !== e.pointerId) return;
      scrollEl.removeEventListener('pointermove', move);
      scrollEl.removeEventListener('lostpointercapture', finish);
      window.removeEventListener('blur', finish);
      cancelAnimationFrame(raf);
      playheadEl?.classList.remove('dragging');
      haptic('select');
    };
    scrollEl.addEventListener('pointermove', move);
    scrollEl.addEventListener('lostpointercapture', finish);
    window.addEventListener('blur', finish);
  };
  const centered = isCentered();
  const ruler = $('ruler');
  // mode centré : la règle défile avec le reste (géré par bindPan), pas de tête de lecture à attraper
  ruler.onpointerdown = centered ? null : (e) => dragPlayhead(ruler, e);
  const grab = playheadEl?.querySelector('.ph-grab');
  if (grab) grab.onpointerdown = centered ? null : (e) => dragPlayhead(grab, e);
  contentEl.querySelectorAll('[data-quickadd]').forEach((b) => {
    b.onpointerdown = (e) => e.stopPropagation();
    b.onclick = () => onQuickAdd();
  });

  // clic sur une zone vide d'une piste : désélectionne et place le curseur
  contentEl.querySelectorAll('.track-row').forEach((row) => {
    row.onpointerdown = (e) => {
      if (e.target !== row || centered) return; // mode centré : toucher le vide désélectionne (bindPan)
      state.selectedId = null;
      state.soundSel = null;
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
      state.soundSel = null;
      openTab('trans');
      emit();
      // téléphone et tablette : le panneau de réglage de la transition s'ouvre directement
      window.dispatchEvent(new CustomEvent('studio:tool', { detail: 'props' }));
    };
  });
  contentEl.querySelectorAll('.vwave').forEach((el) => {
    el.onpointerdown = (e) => {
      if (centered) return;
      e.stopPropagation();
      const clip = state.clips.find(c => c.id === el.dataset.clip);
      if (!clip) return;
      selectSound(clip.id);
      seekToBlock(clip.start, clipEnd(clip));
    };
  });
  contentEl.querySelectorAll('.clip').forEach((el) => {
    // mode centré : seules les poignées agissent tout de suite ; glisser fait défiler, appui long déplace
    el.onpointerdown = (e) => { if (!centered || e.target.classList.contains('h')) startDrag(e, el); };
  });
}

function seekToBlock(start, end) {
  const t = timeOnBlock(state.time, start, end);
  if (t === state.time) return;
  if (state.playing) player.pause();
  player.seek(t);
  updatePlayhead(true);
}

/** Sélectionne la vidéo dont on a touché le son, et ouvre ses réglages de son. */
function selectSound(clipId) {
  if (state.clips.find(c => c.id === clipId)?.linkId) {
    state.selectedId = clipId;
    state.soundSel = null;
    emit('selection');
    return;
  }
  openTab('sound');
  state.selectedId = clipId;
  state.soundSel = clipId; // c'est le SON de cette vidéo qui est sélectionné, pas l'image
  emit('selection');
}

/**
 * Gestes du mode centré, sur toute la timeline :
 * - glisser : fait défiler (avec élan), le temps courant suit le centre ;
 * - toucher un clip : le sélectionne ; toucher le vide : désélectionne ;
 * - appui long sur un clip : on peut le déplacer (petite vibration au moment où il « se détache »).
 */
function bindPan() {
  let g = null; // geste en cours
  let inertia = 0;
  const body = scrollEl.parentElement; // .tl-body, défilement vertical des pistes
  const RUSH_HOLD = 300, LONG_PRESS = 380, SLOP = 7;

  // Deux doigts : écarter ou rapprocher zoome / dézoome la timeline (le temps sous la ligne centrale ne bouge pas)
  const pts = new Map();
  let pinch = null, pinchRaf = 0;
  const pinchDist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const track = (e) => { if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const release = (e) => {
    pts.delete(e.pointerId);
    if (pinch && pts.size < 2) { pinch = null; pinchActive = false; touching = false; cancelAnimationFrame(pinchRaf); render(); }
  };
  scrollEl.addEventListener('pointerdown', (e) => {
    if (!isCentered() || e.button > 0) return;
    cancelAnimationFrame(inertia);
    touching = false;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2) {
      // deuxième doigt : on abandonne le geste à un doigt (sauf un clip déjà en déplacement)
      if (g?.dragging) return;
      if (g) { clearTimeout(g.timer); g = null; }
      try { scrollEl.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
      const d = pinchDist();
      if (d > 10) { pinchActive = true; pinch = { d0: d, pps0: state.pps }; touching = false; if (state.playing) player.pause(); }
      return;
    }
    if (e.target.closest('.h, .join, [data-quickadd]')) return; // poignées, transitions, bouton « + »
    const clipEl = e.target.closest('.clip');
    const rush = !!clipEl?.matches('.video, .image, .linked');
    const waveEl = e.target.closest('.vwave');
    g = { waveEl, rush, id: e.pointerId, x0: e.clientX, y0: e.clientY, sl: scrollEl.scrollLeft, st: body.scrollTop, moved: false, clipEl, dragging: false, v: 0, lx: e.clientX, lt: performance.now() };
    try { scrollEl.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
    if (clipEl) {
      g.timer = setTimeout(() => {
        if (!g || g.moved) return;
        g.dragging = true;
        haptic('medium');
        clipEl.classList.add('lifted');
        liftedId = clipEl.dataset.id;
        // on bascule sur le déplacement classique d'un clip, à partir de la position actuelle du doigt
        startDrag({ pointerId: g.id, clientX: g.lx, clientY: g.y0, target: clipEl, preventDefault() {}, stopPropagation() {} }, clipEl);
      }, rush ? RUSH_HOLD : LONG_PRESS);
    }
  });

  scrollEl.addEventListener('pointermove', (e) => {
    track(e);
    if (pinch && pts.size >= 2) {
      const pps = Math.max(10, Math.min(300, pinch.pps0 * (pinchDist() / pinch.d0)));
      if (Math.abs(pps - state.pps) < 0.5) return;
      state.pps = pps;
      const zoomEl = document.getElementById('zoom');
      if (zoomEl) zoomEl.value = pps;
      cancelAnimationFrame(pinchRaf);
      pinchRaf = requestAnimationFrame(render); // render garde le temps courant sous la ligne centrale
      return;
    }
    if (!g || e.pointerId !== g.id || g.dragging) return;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.moved && Math.hypot(dx, dy) < (g.rush ? 4 : SLOP)) return;
    if (!g.moved) {
      g.moved = true;
      clearTimeout(g.timer);
      if (state.playing) {
        player.pause();
        if (isIOS) g.sl = scrollEl.scrollLeft;
      }
      // Sur un rush, même sélectionné, un glissement court sert à placer le curseur.
      if (!g.rush && g.clipEl && g.clipEl.dataset.id === state.selectedId) {
        g.dragging = true;
        liftedId = g.clipEl.dataset.id;
        haptic('light');
        startDrag({ pointerId: g.id, clientX: g.x0, clientY: g.y0, target: g.clipEl, preventDefault() {}, stopPropagation() {} }, g.clipEl);
        return;
      }
      touching = true;
    }
    const now = performance.now();
    g.v = (e.clientX - g.lx) / Math.max(1, now - g.lt); // px/ms, pour l'élan
    g.lx = e.clientX;
    g.lt = now;
    scrollEl.scrollLeft = g.sl - dx;
    body.scrollTop = g.st - dy;
  });

  const end = (e) => {
    const wasPinch = !!pinch || pts.size > 1;
    release(e);
    if (wasPinch) { if (g && e.pointerId === g.id) g = null; return; }
    if (!g || e.pointerId !== g.id) return;
    clearTimeout(g.timer);
    const gesture = g;
    g = null;
    touching = false;
    gesture.clipEl?.classList.remove('lifted');
    if (liftedId) { liftedId = null; contentEl.querySelector('.clip.lifted')?.classList.remove('lifted'); }
    if (gesture.dragging || e.type === 'pointercancel') return; // startDrag termine lui-même le déplacement
    if (!gesture.moved) {
      // simple toucher : sélection (toucher l'onde d'une vidéo ouvre ses réglages de son)
      if (gesture.waveEl) { selectSound(gesture.waveEl.dataset.clip); return; }
      const id = gesture.clipEl?.dataset.id || null;
      if (state.selectedId !== id || state.soundSel) { state.selectedId = id; state.soundSel = null; emit('selection'); }
      return;
    }
    // élan : la timeline continue un peu sur sa lancée
    if (gesture.rush && Math.abs(gesture.lx - gesture.x0) < 24) return;
    let v = Math.max(-2.5, Math.min(2.5, gesture.v)); // px/ms, plafonné : un lancer reste maîtrisable
    if (performance.now() - gesture.lt > 80) v = 0; // doigt arrêté avant d'être levé
    let last = performance.now();
    const step = (now) => {
      if (state.playing || document.hidden || !scrollEl.clientWidth) { touching = false; return; }
      const dt = Math.min(40, Math.max(0, now - last));
      last = now;
      v *= Math.pow(0.992, dt);
      if (Math.abs(v) < 0.02) { touching = false; return; }
      touching = true;
      scrollEl.scrollLeft -= v * dt;
      inertia = requestAnimationFrame(step);
    };
    if (Math.abs(v) > 0.05) inertia = requestAnimationFrame(step);
  };
  scrollEl.addEventListener('pointerup', end);
  scrollEl.addEventListener('pointercancel', end);
}

// Le déplacement est une prévisualisation DOM. Aucun déplacement de source,
// nouveau décodage ou changement d'historique avant le dépôt.
function moveBlock(e, clip, type) {
  const group = clipGroup(clip), pts = snapPoints(group);
  const duration = group.end - group.start;
  const row = timelineRows().find(r => r.clips.some(b => b.id === clip.id));
  if (!row || moving) return;
  const visual = clip.linkId || type === 'video' || type === 'image';
  const byId = new Map(state.clips.map(c => [c.id, c]));
  const blocks = row.clips.filter(b => b.linkId || ['video','image'].includes(clipType(b)))
    .map(b => ({ id: b.id, ...clipGroup(byId.get(b.id)) })).sort((a,b) => a.start-b.start);
  const pps = state.pps, initialScroll = scrollEl.scrollLeft;
  let x = e.clientX, y = e.clientY, frame = 0, last = 0, scroll = initialScroll;
  let ghost, slot, source, wave, bounds, limit, rows, lastIndex, plan, target = row.track, start = group.start;
  const reorder = visual && blocks.length > 1;
  const lastEnd = reorder ? blocks.at(-1).end : 0;
  const shifted = new Map();
  function begin() {
    if (state.playing) player.pause();
    source = contentEl.querySelector(`.clip[data-id="${clip.id}"]`);
    if (!source) return false;
    moving = true;
    bounds = scrollEl.getBoundingClientRect();
    limit = Math.max(0, scrollEl.scrollWidth - scrollEl.clientWidth);
    rows = [...contentEl.querySelectorAll('.track-row[data-track]')].map(node => ({
      node, track: trackOf(node.dataset.track), rect: node.getBoundingClientRect(),
    }));
    wave = contentEl.querySelector(`.vwave[data-clip="${clip.id}"]`);
    ghost = source.cloneNode(true);
    ghost.removeAttribute('data-id');
    ghost.classList.remove('lifted');
    ghost.classList.add('drag-ghost');
    ghost.style.width = Math.min(140, Math.max(68, duration * pps)) + 'px';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.insertAdjacentHTML('beforeend', '<span class="drag-tip">↔ Déplacer</span>');
    document.body.append(ghost);
    source.style.visibility = 'hidden';
    if (wave) wave.style.visibility = 'hidden';
    slot = document.createElement('div');
    slot.className = 'insert-slot';
    slot.style.width = Math.max(4, duration * pps) + 'px';
    for (const b of blocks) {
      if (b.id === clip.id) continue;
      const nodes = contentEl.querySelectorAll(`.clip[data-id="${b.id}"],.vwave[data-clip="${b.id}"]`);
      shifted.set(b.id, { nodes, start: b.start });
      for (const node of nodes) node.classList.add('insert-neighbor');
    }
    return true;
  }
  function preview() {
    const localX = x - bounds.left;
    const pointer = (scrollEl.scrollLeft + localX - pad) / pps;
    const proposed = Math.max(0, group.start + (x - e.clientX + scrollEl.scrollLeft - initialScroll) / pps);
    const over = !clip.linkId && rows.find(r => y >= r.rect.top && y < r.rect.bottom && r.track.kind === kindFor(type));
    const dest = over || rows.find(r => r.track.id === row.track.id);
    target = dest.track;
    if (slot.parentNode !== dest.node) dest.node.append(slot);
    // Au bord droit, viser la dernière jonction vidéo, même si le MP3 continue.
    const position = edgeSpeed(localX, bounds.width) > 0 ? Math.min(pointer, lastEnd) : pointer;
    plan = reorder && target.id === row.track.id ? insertionPlan(blocks, clip.id, position, proposed, 14 / pps) : null;
    if (lastIndex !== plan?.to) {
      lastIndex = plan?.to;
      for (const [id, b] of shifted) {
        const dx = ((plan?.positions.get(id) ?? b.start) - b.start) * pps;
        for (const node of b.nodes) node.style.transform = dx ? `translateX(${dx}px)` : '';
      }
      if (plan) haptic('select');
    }
    if (plan) start = plan.start;
    else {
      const left = snap(proposed, pts), right = left == null ? snap(proposed + duration, pts) : null;
      start = Math.max(0, left ?? (right == null ? proposed : right - duration));
    }
    slot.style.left = (start * pps) + 'px';
    ghost.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-85%)`;
  }
  function tick(now) {
    frame = 0;
    const speed = edgeSpeed(x - bounds.left, bounds.width);
    const end = speed > 0 && reorder && target.id === row.track.id
      ? Math.min(limit, Math.max(scroll, lastEnd * pps + pad - bounds.width + 20)) : limit;
    scroll = Math.max(0, Math.min(end, scroll + speed * Math.min(40, now - last) / 1000));
    last = now;
    scrollEl.scrollLeft = scroll;
    appScroll = scrollEl.scrollLeft;
    preview();
    if (speed < 0 ? scroll > 0 : speed > 0 && scroll < end) frame = requestAnimationFrame(tick);
  }
  function move(ev) {
    if (ev.pointerId !== e.pointerId) return;
    x = ev.clientX; y = ev.clientY;
    if (!ghost && (Math.hypot(x - e.clientX, y - e.clientY) < 3 || !begin())) return;
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }
  function finish(ev) {
    if (ev.pointerId != null && ev.pointerId !== e.pointerId) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', finish);
    window.removeEventListener('blur', finish);
    cancelAnimationFrame(frame);
    liftedId = null;
    if (!ghost) {
      if (!isCentered() && ev.type === 'pointerup' && state.selectedId === clip.id) {
        seekToBlock(group.start, group.end);
      }
      return;
    }
    const drop = ev.type === 'pointerup' && state.clips.includes(clip);
    if (drop) {
      x = ev.clientX; y = ev.clientY;
      preview();
      if (target.id !== row.track.id || Math.abs(start - group.start) > 1e-6) {
        checkpoint();
        if (plan) {
          for (const b of blocks) if (plan.positions.has(b.id)) b.moveTo(plan.positions.get(b.id));
        } else {
          group.moveTo(start);
          if (!clip.linkId) clip.track = target.id;
        }
      }
    }
    ghost.remove();
    slot.remove();
    moving = false;
    if (!drop) scrollEl.scrollLeft = initialScroll;
    appScroll = scrollEl.scrollLeft;
    const end = projectDuration();
    if (isCentered() && drop && Math.abs(appScroll - initialScroll) > 1) state.time = appScroll / pps;
    state.time = Math.min(state.time, Math.max(0, end - 0.001));
    emit();
  }
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  window.addEventListener('blur', finish);
}

function startDrag(e, el) {
  e.preventDefault();
  e.stopPropagation();
  const clip = state.clips.find((c) => c.id === el.dataset.id);
  if (!clip) return;
  if (state.selectedId !== clip.id || state.soundSel) { state.selectedId = clip.id; state.soundSel = null; emit('selection'); }
  const mode = clip.linkId ? 'move' : e.target.classList.contains('l') ? 'trimL' : e.target.classList.contains('r') ? 'trimR' : 'move';
  const type = clipType(clip);
  if (mode === 'move') return moveBlock(e, clip, type);
  const maxOut = sourceDuration(clip);
  const o = { start: clip.start, in: clip.in, out: clip.out };
  const x0 = e.clientX;
  const group = clipGroup(clip);
  const pts = snapPoints(group);
  let changed = false;
  const minLen = 0.1 * clip.speed;
  let dragFrame = 0;
  // Repères du rognage : contour de la longueur d'origine, poignée active en couleur et étiquette
  // « Rogner le début / la fin », pour ne jamais confondre avec un déplacement du clip.
  let outline = null, tip = null;
  const secs = (v) => v.toFixed(1).replace('.', ',') + ' s';
  const showTrim = () => {
    const node = contentEl.querySelector(`.clip[data-id="${clip.id}"]`);
    if (!node) return;
    node.classList.add('trimming', mode === 'trimL' ? 'trim-l' : 'trim-r');
    outline = document.createElement('div');
    outline.className = 'trim-outline';
    outline.style.left = `${o.start * state.pps}px`;
    outline.style.width = `${Math.max(4, (o.out - o.in) / clip.speed * state.pps)}px`;
    node.parentElement.append(outline);
    tip = document.createElement('div');
    tip.className = 'trim-tip';
    tip.setAttribute('role', 'status');
    document.body.append(tip);
  };
  const paintTip = () => {
    const node = contentEl.querySelector(`.clip[data-id="${clip.id}"]`);
    if (!tip || !node) return;
    const cut = mode === 'trimL' ? (clip.in - o.in) / clip.speed : (o.out - clip.out) / clip.speed;
    const side = mode === 'trimL' ? 'le début' : 'la fin';
    const what = Math.abs(cut) < 0.05 ? `Rogner ${side}` : cut > 0 ? `Rogner ${side} −${secs(cut)}` : `Rallonger ${side} +${secs(-cut)}`;
    tip.innerHTML = `<b>✂ ${what}</b><span>Durée ${secs(clipDuration(clip))}</span>`;
    const r = node.getBoundingClientRect();
    const x = mode === 'trimL' ? r.left : r.right;
    tip.style.transform = `translate3d(${Math.round(Math.max(8, Math.min(innerWidth - 8, x)))}px,${Math.round(r.top - 8)}px,0) translate(-50%,-100%)`;
  };
  const hideTrim = () => {
    outline?.remove();
    tip?.remove();
    contentEl.querySelector(`.clip[data-id="${clip.id}"]`)?.classList.remove('trimming', 'trim-l', 'trim-r');
  };
  const paintDrag = () => {
    dragFrame = 0;
    // Garder les poignées, la règle et les autres pistes en place pendant le rognage.
    const node = contentEl.querySelector(`.clip[data-id="${clip.id}"]`);
    const wave = contentEl.querySelector(`.vwave[data-clip="${clip.id}"]`);
    for (const target of [node, wave]) {
      if (!target) continue;
      target.style.left = `${clip.start * state.pps}px`;
      if (target === node) target.style.setProperty('--grip-room', `${pad + clip.start * state.pps}px`);
      target.style.width = `${Math.max(4, clipDuration(clip) * state.pps)}px`;
      if (target === wave || type === 'audio') target.style.backgroundPositionX = `${-clip.in * state.pps / clip.speed}px`;
    }
    // Tant que le curseur reste dans le plan, son image ne change pas.
    const visible = state.time >= clip.start && state.time < clipEnd(clip);
    if (visible !== wasVisible || clip.trans || type === 'text' || clip.keys?.length ||
        clip.motion || clip.animIn || clip.animOut || clip.fadeIn || clip.fadeOut) player.refreshPreview();
    wasVisible = visible;
    paintTip();
  };
  let wasVisible = state.time >= clip.start && state.time < clipEnd(clip);

  const onMove = (ev) => {
    const dt = (ev.clientX - x0) / state.pps;
    if (!changed) {
      if (Math.abs(ev.clientX - x0) < 3) return;
      if (state.playing) player.pause();
      checkpoint();
      changed = true;
      showTrim();
    }
    if (mode === 'trimR') {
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
    if (!dragFrame) dragFrame = requestAnimationFrame(paintDrag);
  };
  const onUp = () => {
    cancelAnimationFrame(dragFrame);
    hideTrim();
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (liftedId) { liftedId = null; contentEl.querySelector('.clip.lifted')?.classList.remove('lifted'); }
    if (changed) {
      closeFirstTrim(clip, o);
      const duration = projectDuration();
      if (duration && state.time >= duration) state.time = Math.max(0, duration - 0.001);
      emit();
      if (mode === 'trimL' && clip.start === 0 && state.time === 0) updatePlayhead(true);
    }
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  // iOS peut interrompre un geste (pointercancel) : on termine proprement le déplacement en cours
  window.addEventListener('pointercancel', onUp);
}
