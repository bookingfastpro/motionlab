// Timeline multipiste : règle, pistes, clips (déplacer, rogner), tête de lecture, dépôt de médias.
import { haptic, isIOS } from './native.js';
import {
  state, emit, checkpoint, mediaOf, clipDuration, clipEnd, projectDuration, trackOf, kindFor, addClip, removeTrack,
  clipType, sourceDuration, clipLabel, beatTimes, closeFirstTrim, clipGroup,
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
    if (isIOS && state.playing) return;
    if (!scrollEl.clientWidth || pinchActive || Math.abs(scrollEl.scrollLeft - appScroll) < 1.5) return;
    appScroll = scrollEl.scrollLeft;
    const t = Math.max(0, Math.min(projectDuration(), scrollEl.scrollLeft / state.pps));
    if (Math.abs(t - state.time) > 1e-4) player.seek(t);
  }, { passive: true });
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
      if (w > 0) raf = requestAnimationFrame(() => { if (isCentered()) render(); else { updatePlayhead(); updateRuler(); } });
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
  const showSound = videoSoundClips(mainV).length > 0;
  labelsEl.innerHTML = '<div class="tl-ruler-spacer"></div>' + state.tracks.map((t) => {
    const removable = state.tracks.filter((x) => x.kind === t.kind).length > 1 &&
      !state.clips.some(c => c.track === t.id && c.linkId);
    const empty = !state.clips.some((c) => c.track === t.id) ? ' empty' : '';
    const label = `<div class="tl-label${empty}"><svg><use href="#i-${t.kind === 'video' ? 'layer-video' : 'audio'}"/></svg><span>${t.id}</span>${removable ? `<button data-remove="${t.id}" title="Supprimer la piste ${t.id} et ses clips" aria-label="Supprimer la piste">×</button>` : ''}</div>`;
    return label + (showSound && t.id === mainV?.id ? '<div class="tl-label vsound" title="Son des vidéos"><svg><use href="#i-vol-mid"/></svg></div>' : '');
  }).join('');
  // Compter aussi la ligne de son intégrée, sans mesurer le DOM pendant les gestes.
  const visibleRows = Array.from(labelsEl.children).slice(1, 6);
  const heights = visibleRows.map(row => row.classList.contains('vsound') ? 'var(--sound-h)'
    : row.classList.contains('empty') ? 'var(--empty-h)' : 'var(--track-h)');
  labelsEl.parentElement.style.setProperty('--visible-tracks-h', `calc(${['var(--ruler-h)', ...heights].join(' + ')})`);
  labelsEl.querySelectorAll('[data-remove]').forEach((b) => (b.onclick = () => removeTrack(b.dataset.remove)));

  // pistes + clips
  const selected = state.clips.find(c => c.id === state.selectedId && c.id !== state.soundSel);
  const hideJoins = selected && (selected.linkId || ['video', 'image'].includes(clipType(selected)));
  const rows = state.tracks.map((t) => {
    const clips = state.clips.filter((c) => c.track === t.id).map((c) => {
      const type = clipType(c);
      const m = mediaOf(c);
      const active = c === selected || (c.linkId && c.linkId === selected?.linkId);
      const sel = (active ? ' selected' : '') + (c.linkId ? ' linked' : '');
      let bg = type !== 'audio' && m && m.thumb ? `background-image:url('${m.thumb}')` : '';
      if (type === 'audio' && m) {
        const w = waveform(m, applyWave);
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
      const prep = m && m.native && m.type === 'video' && (m.proxyState === 'making' || m.proxyState === 'checking');
      const badge = (c.speed !== 1 ? `<span class="badge">${c.speed}×</span>` : '')
        + (prep ? `<span class="prep" data-prep="${m.id}"><i class="spin"></i>${m.proxyPct > 0 ? `${m.proxyPct} %` : 'Préparation…'}</span>` : '');
      const icon = c.linkId ? '<svg aria-hidden="true"><use href="#i-linked"/></svg>' : '';
      return `<div class="clip ${type}${sel}${c.id === liftedId ? ' lifted' : ''}" data-id="${c.id}" style="left:${c.start * pps}px;width:${Math.max(4, clipDuration(c) * pps)}px;${bg}">
        ${fades}${beats}${keys}<div class="h l"></div><span class="name">${fx ? fx + ' ' : ''}${icon}${escapeHtml(clipLabel(c))}${c.bpm ? ` · ${c.bpm} BPM` : ''}</span>${badge}<div class="h r"></div></div>`;
    }).join('');
    let joins = '';
    if (t.kind === 'video' && !hideJoins) {
      const list = state.clips.filter((c) => c.track === t.id).sort((a, b) => a.start - b.start);
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1], b = list[i];
        if (b.linkId || Math.abs(clipEnd(a) - b.start) > 0.05) continue;
        const has = b.trans && b.trans.type !== 'none';
        joins += `<button class="join${has ? ' has' : ''}" data-join="${b.id}" style="left:${b.start * pps}px" title="${has ? TRANSITIONS[b.trans.type] : 'Ajouter une transition'}">${has ? '⧓' : '+'}</button>`;
      }
    }
    // Bouton « + » au bout de la piste vidéo principale.
    let add = '';
    if (t.id === mainVideoTrack()?.id) {
      const end = state.clips.filter((c) => c.track === t.id).reduce((m, c) => Math.max(m, clipEnd(c)), 0);
      add = `<button class="track-end-add" data-quickadd style="left:${end * pps + 8}px" title="Ouvrir les médias" aria-label="Ouvrir les médias pour ajouter un rush en fin de piste"><svg><use href="#i-plus"/></svg></button>`;
    }
    const row = `<div class="track-row ${t.kind}${clips ? '' : ' empty'}" data-track="${t.id}">${clips}${joins}${add}</div>`;
    return row + (showSound && t.id === mainV?.id ? videoSoundRow(mainV, pps) : '');
  }).join('');

  contentEl.style.width = width + 2 * pad + 'px';
  contentEl.style.paddingLeft = pad + 'px';
  contentEl.style.paddingRight = pad + 'px';
  contentEl.innerHTML = `<div class="ruler" id="ruler"></div>${rows}<div class="playhead" id="playhead"><div class="ph-grab" title="Glisse pour déplacer la tête de lecture"></div></div>`;
  playheadEl = $('playhead');
  if (centerLine) {
    centerLine.hidden = !centered;
    centerLine.style.left = `${scrollEl.offsetLeft + scrollEl.clientWidth / 2}px`;
  }
  updatePlayhead();
  rulerWindow = { el: $('ruler'), step: tickStep(pps), pps, total };
  updateRuler();
  bind();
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

/** Clips de la piste vidéo principale qui ont un son à montrer. */
function videoSoundClips(track) {
  if (!track) return [];
  return state.clips.filter((c) => c.track === track.id && clipType(c) === 'video' && !c.audioOnly);
}

/**
 * Ligne « son des vidéos » : l'onde sonore de chaque vidéo, juste sous elle, pour voir le son.
 * Elle suit la vidéo (déplacer, couper, raccourcir la vidéo agit aussi sur son son). Toucher = réglages du son.
 */
function videoSoundRow(track, pps) {
  const linkId = state.clips.find(c => c.id === state.selectedId)?.linkId;
  const blocks = videoSoundClips(track).map((c) => {
    const m = mediaOf(c);
    const w = c.frame && !c.volume ? { url: null } : m && waveform(m, applyWave);
    const k = pps / c.speed; // pixels par seconde de média
    const muted = c.volume <= 0.001 || state.clips.some((x) => x.audioOnly && x.mediaId === c.mediaId && x.extractedFrom === c.id);
    let bg = '';
    let cls = '';
    if (w && w.url) bg = `background-image:url('${w.url}');background-size:${m.duration * k}px 80%;background-position:${-c.in * k}px 50%;background-repeat:no-repeat`;
    else if (w && !w.url) cls = ' silent';   // la vidéo n'a pas de son
    else cls = ' loading';                    // onde en cours de calcul
    const sel = (linkId && linkId === c.linkId) || (c.id === state.selectedId && state.soundSel === c.id) ? ' selected' : '';
    return `<div class="vwave${cls}${muted ? ' muted' : ''}${sel}" data-clip="${c.id}" style="left:${c.start * pps}px;width:${Math.max(4, clipDuration(c) * pps)}px;${bg}" title="Son de « ${escapeHtml(clipLabel(c))} »">${muted ? '<span>muet</span>' : cls === ' silent' ? '<span>pas de son</span>' : ''}</div>`;
  }).join('');
  return `<div class="track-row vsound" aria-label="Son des vidéos">${blocks}</div>`;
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
    el.onpointerdown = (e) => { if (!centered) { e.stopPropagation(); selectSound(el.dataset.clip); } };
  });
  contentEl.querySelectorAll('.clip').forEach((el) => {
    // mode centré : seules les poignées agissent tout de suite ; glisser fait défiler, appui long déplace
    el.onpointerdown = (e) => { if (!centered || e.target.classList.contains('h')) startDrag(e, el); };
  });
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
  const RUSH_HOLD = 1000, LONG_PRESS = 380, SLOP = 7;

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
        startDrag({ clientX: g.lx, clientY: g.y0, target: clipEl, preventDefault() {}, stopPropagation() {} }, clipEl);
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
        startDrag({ clientX: g.x0, clientY: g.y0, target: g.clipEl, preventDefault() {}, stopPropagation() {} }, g.clipEl);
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

function startDrag(e, el) {
  e.preventDefault();
  e.stopPropagation();
  const clip = state.clips.find((c) => c.id === el.dataset.id);
  if (!clip) return;
  if (state.selectedId !== clip.id || state.soundSel) { state.selectedId = clip.id; state.soundSel = null; emit('selection'); }
  const mode = clip.linkId ? 'move' : e.target.classList.contains('l') ? 'trimL' : e.target.classList.contains('r') ? 'trimR' : 'move';
  const type = clipType(clip);
  const maxOut = sourceDuration(clip);
  const o = { start: clip.start, in: clip.in, out: clip.out };
  const x0 = e.clientX;
  const group = clipGroup(clip);
  const pts = snapPoints(group);
  let changed = false;
  const minLen = 0.1 * clip.speed;
  let dragFrame = 0;
  const paintDrag = () => {
    dragFrame = 0;
    if (mode === 'move') {
      render();
      player.refreshPreview();
      return;
    }
    // Garder les poignées, la règle et les autres pistes en place pendant le rognage.
    const node = contentEl.querySelector(`.clip[data-id="${clip.id}"]`);
    const wave = contentEl.querySelector(`.vwave[data-clip="${clip.id}"]`);
    for (const target of [node, wave]) {
      if (!target) continue;
      target.style.left = `${clip.start * state.pps}px`;
      target.style.width = `${Math.max(4, clipDuration(clip) * state.pps)}px`;
      if (target === wave || type === 'audio') target.style.backgroundPositionX = `${-clip.in * state.pps / clip.speed}px`;
    }
    // Tant que le curseur reste dans le plan, son image ne change pas.
    const visible = state.time >= clip.start && state.time < clipEnd(clip);
    if (visible !== wasVisible || clip.trans || type === 'text' || clip.keys?.length ||
        clip.animIn || clip.animOut || clip.fadeIn || clip.fadeOut) player.refreshPreview();
    wasVisible = visible;
  };
  let wasVisible = state.time >= clip.start && state.time < clipEnd(clip);

  const onMove = (ev) => {
    const dt = (ev.clientX - x0) / state.pps;
    if (!changed) {
      if (Math.abs(ev.clientX - x0) < 3) return;
      if (state.playing) player.pause();
      checkpoint();
      changed = true;
    }
    if (mode === 'move') {
      let s = Math.max(0, group.start + dt);
      const dur = group.end - group.start;
      const sStart = snap(s, pts);
      const sEnd = snap(s + dur, pts);
      if (sStart !== null) s = sStart;
      else if (sEnd !== null) s = sEnd - dur;
      group.moveTo(s);
      // changer de piste
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.track-row');
      const tr = under && trackOf(under.dataset.track);
      if (!clip.linkId && tr && tr.kind === kindFor(type)) clip.track = tr.id;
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
    if (!dragFrame) dragFrame = requestAnimationFrame(paintDrag);
  };
  const onUp = () => {
    cancelAnimationFrame(dragFrame);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (liftedId) { liftedId = null; contentEl.querySelector('.clip.lifted')?.classList.remove('lifted'); }
    if (changed) {
      if (mode !== 'move') closeFirstTrim(clip, o);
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
