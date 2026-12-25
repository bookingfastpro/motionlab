import { initClaude, openClaude } from './claudePanel.js';
import {
  state, onChange, emit, checkpoint, undo, redo, canUndo, canRedo, importFiles, addClip,
  splitSelected, deleteSelected, addTrack, selectedClip, projectDuration, clipEnd, addText, pasteClip,
  clipSoundsMuted, toggleClipSounds,
} from './state.js';
import { copyLook, pasteLook, canPasteLook, lookTargets } from './clipLook.js';
import * as player from './player.js';
import * as timeline from './timeline.js';
import { openExport } from './export.js';
import { renderProps, refreshIfKeyed, propsTabs, propsTabOf, setPropsTab, cleanText } from './props.js';
import { valueAt, placeInScene } from './effects.js';
import { openVoice } from './ai.js';
import { initSounds, stopSoundPreview } from './sounds.js';
import { boot, scheduleSave, current, onSaved, saveNow, renameProject, setPlayerReset } from './storage.js';
import { openProjects, setOnOpened } from './projects.js';
import { initHome, openHome, closeHome } from './home.js';
import { initMontages, openMontages, montageMediaChanged } from './montagepanel.js';
import { resetAnalysis, setWaveStore } from './audio.js';
import { setCleanHooks, resetMix } from './audiomix.js';
import * as storage from './storage.js';
import * as stateMod from './state.js';
import { openCaptions } from './captions.js';
import { preloadFonts } from './text.js';
import { renderGallery, repaintGallery, setOnPick } from './textgallery.js';
import { initFxPack } from './fxpack.js';
import { renderFilters, refreshFilters } from './filtergallery.js';
import { icon, toast } from './ui.js';
import { settingsHtml } from './projectsettings.js';
import { initNative, isIOS, haptic, hasNativeImport, nativePick, nativeFiles, nativeProxy, nativeExtractAudio, mediaFilePath } from './native.js';
import { onLayoutChange, placeGutters } from './layout.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const isPhone = () => matchMedia('(max-width: 900px)').matches;

initNative();
player.init($('canvas'));
timeline.init();
preloadFonts(() => { player.draw(); repaintGallery(); });

// ---------- téléphone : ouverture et fermeture fluides des panneaux ----------
// Le panneau glisse depuis le bas (CSS). L'aperçu, lui, change de taille quand le panneau prend la place de la
// timeline : au lieu de sauter, il glisse et se redimensionne au même rythme (technique « FLIP » : on mesure
// avant et après, puis on anime l'écart, en transform seulement, donc fluide aussi sur iPhone).
const SHEET_EASE = 'cubic-bezier(.32, .72, 0, 1)'; // courbe des feuilles d'iOS
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function sheetChange(fn) {
  if (!isPhone() || reduceMotion()) { fn(); return; }
  const cv = $('canvas'), tr = document.querySelector('.transport');
  const b0 = cv.getBoundingClientRect(), t0 = tr?.getBoundingClientRect();
  const wasOpen = document.body.classList.contains('sheet-open');
  fn();
  const isOpen = document.body.classList.contains('sheet-open');
  if (wasOpen === isOpen) return; // simple changement de panneau : l'aperçu ne bouge pas
  const b1 = cv.getBoundingClientRect(), t1 = tr?.getBoundingClientRect();
  if (!b1.width || !b0.width) return;
  const k = b0.width / b1.width;
  const dx = b0.left + b0.width / 2 - (b1.left + b1.width / 2), dy = b0.top + b0.height / 2 - (b1.top + b1.height / 2);
  const opts = { duration: isOpen ? 380 : 300, easing: SHEET_EASE };
  const from = `translate(${dx}px, ${dy}px) scale(${k})`;
  cv.animate([{ transform: from }, { transform: 'none' }], opts);
  const layer = $('videoLayer');
  if (layer) layer.animate([{ transform: from }, { transform: 'none' }], opts);
  if (tr && t0 && t1) tr.animate([{ transform: `translateY(${t0.top - t1.top}px)` }, { transform: 'none' }], opts);
  // la timeline réapparaît en fondu à la fermeture (le panneau descend devant elle)
  if (!isOpen) document.querySelector('.timeline')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
}
/** Referme le panneau du bas (téléphone), en douceur. */
export function closeSheet() {
  stopSoundPreview();
  sheetChange(() => document.body.classList.remove('sheet-open'));
}

// ---------- barre d'outils (rail) ----------
let tool = 'media';
function openTool(name) {
  stopSoundPreview();
  const body = document.body;
  if (isPhone()) {
    const sheet = name === 'props' ? 'sheet-props' : 'sheet-tool';
    const isOpen = body.classList.contains('sheet-open') && tool === name;
    sheetChange(() => {
      body.classList.remove('sheet-tool', 'sheet-props');
      body.classList.toggle('sheet-open', !isOpen);
      if (!isOpen) body.classList.add(sheet);
    });
  } else {
    if (name === 'props') return;
    if (tool === name && !body.classList.contains('drawer-closed')) { body.classList.add('drawer-closed'); return; }
    body.classList.remove('drawer-closed');
  }
  tool = name;
  document.querySelectorAll('.rail [data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === (name === 'audio' ? 'sounds' : name)));
  if (name !== 'props') {
    document.querySelectorAll('.tool-panel').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  }
  if (name === 'captions') openCaptions();
  if (name === 'audio') openVoice();
  if (name === 'filters') renderFilters();
  if (name === 'montages') openMontages();
  if (name === 'elements' && !$('elementStyles').childElementCount) renderGallery(true);
  if (name === 'fxpack') fxPack.open();
}
/** Ouvre un panneau sans le refermer s'il est déjà ouvert (barre d'outils du clip). */
function showTool(name) {
  const classes = document.body.classList;
  const open = tool === name && (isPhone() ? classes.contains('sheet-open') : !classes.contains('drawer-closed'));
  if (!open) openTool(name);
}

// ---------- téléphone : barre d'outils du clip sélectionné ----------
// Quand un clip est sélectionné, la barre du bas montre SES outils (vidéo, son, texte…), à faire glisser s'il y en a
// beaucoup. Toucher un outil ouvre le panneau correspondant ; le retoucher le referme. La flèche « ← » (ou toucher le vide de la timeline) revient aux outils généraux.
let ctxKey = '';
function renderCtxBar() {
  const bar = $('ctxBar');
  const c = state.clips.find((x) => x.id === state.selectedId);
  const body = document.body;
  if (!c) {
    if (ctxKey) {
      ctxKey = ''; bar.hidden = true; bar.innerHTML = ''; body.classList.remove('ctx-on');
      // plus rien de sélectionné (toucher dans le vide) : les réglages du clip se referment
      if (tool === 'props' || tool === 'filters') closeSheet();
    }
    return;
  }
  let type = stateMod.clipType(c);
  const soundOnly = state.soundSel === c.id && type === 'video';
  const tabs = propsTabs(c);
  const open = body.classList.contains('sheet-open');
  const active = !open ? '' : tool === 'props' ? `tab:${propsTabOf(c)}` : ['filters','fxpack'].includes(tool) ? tool : '';
  const T = (id) => tabs.find((tb) => tb.id === id);
  const items = [];
  const tab = (id, label) => { const tb = T(id); if (tb) items.push({ act: `tab:${id}`, icon: tb.icon, label: label || tb.label }); };
  const action = (act, ic, label, cls = '') => items.push({ act, icon: ic, label, cls });
  const detached = type === 'video' && state.clips.some((x) => x.audioOnly && x.extractedFrom === c.id);
  const toggleSound = () => action('mute', c.volume <= 0.001 ? 'vol-mid' : 'vol-off',
    c.volume <= 0.001 ? (c.frame ? 'Activer le son' : 'Rétablir le son') : 'Couper le son');
  if (c.linkId) {
    tab('trans', 'Transition');
    action('unlink', 'unlink', 'Délier');
    action('modelMedia', 'upload', 'Médias du modèle');
    action('del', 'trash', 'Supprimer le modèle', 'danger');
  } else if (soundOnly) {
    // son d'une vidéo (ligne sous la vidéo)
    tab('sound', 'Volume');
    if (!detached) action('detach', 'audio', 'Séparer le son');
    toggleSound();
    action('split', 'cut', 'Couper');
  } else {
    if (type === 'text') tab('text', 'Modifier');
    action('split', 'cut', 'Couper');
    if (type === 'video' || type === 'image') {
      if (type === 'video' && c.frame && stateMod.mediaOf(c)?.hasAudio !== false) {
        toggleSound();
        tab('sound', 'Volume');
      }
      action('fxpack','fx','Effets +');
      tab('base', 'Ajuster'); tab('anim'); tab('trans'); tab('color'); tab('lut');
      items.push({ act: 'filters', icon: 'filter', label: 'Filtres' });
      tab('fx'); tab('quality'); tab('ai');
      if (type === 'video') action('freeze', 'freeze', 'Figer');
      if (type === 'video' && !detached) action('detach', 'audio', 'Séparer le son');
    } else if (type === 'audio') {
      tab('sound', 'Volume');
    } else {
      tab('base', 'Ajuster'); tab('anim'); tab('trans');
    }
    for (const tb of tabs) if (tb.id !== 'sound' && !items.some((it) => it.act === `tab:${tb.id}`)) tab(tb.id);
    action('dup', 'copy', 'Dupliquer');
    action('del', 'trash', 'Supprimer', 'danger');
  }
  if (!c.linkId && ['audio','video'].includes(type) && stateMod.mediaOf(c)?.hasAudio !== false) {
    items.splice(1,0,{act:'derush',icon:'cut',label:'Dérush'});
  }
  const key = `${c.id}|${type}|${soundOnly}|${active}|${items.map((it) => it.act + it.label).join(',')}`;
  if (key === ctxKey) return;
  const sameClip = ctxKey.split('|').slice(0, 3).join('|') === `${c.id}|${type}|${soundOnly}`;
  const scroll = sameClip ? bar.scrollLeft : 0;
  ctxKey = key;
  bar.innerHTML = '<button class="ctx-back" data-act="back" aria-label="Revenir aux outils" title="Revenir aux outils"><svg><use href="#i-back"/></svg></button>'
    + items.map((it) => `<button data-act="${it.act}" class="${it.cls || ''}${it.act === active ? ' on' : ''}"><svg><use href="#i-${it.icon}"/></svg><span>${it.label}</span></button>`).join('');
  bar.classList.toggle('sound', soundOnly || type === 'audio');
  bar.scrollLeft = scroll;
  bar.hidden = false;
  body.classList.add('ctx-on');
}
async function openDerush() {
  const clip = stateMod.selectedClip();
  if (!clip) return;
  player.pause();
  try {
    const { showDerush } = await import('./derush.js');
    if (clip === stateMod.selectedClip()) showDerush(clip,closeSheet);
  } catch (error) {
    console.warn(error);
    toast('Impossible d’ouvrir le dérush.', 'error');
  }
}
window.addEventListener('studio:derush',openDerush);
$('ctxBar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  const c = state.clips.find((x) => x.id === state.selectedId);
  if (act === 'back') { closeSheet(); state.selectedId = null; state.soundSel = null; emit('selection'); return; }
  if (!c) return;
  if (act === 'unlink') { haptic('light'); stateMod.unlinkSelected(); toast('Éléments du modèle déliés'); return; }
  if (act === 'modelMedia') { setPropsTab(c,'model'); openTool('props'); return; }
  if (act === 'split') { $('splitBtn').click(); return; }
  if (act === 'derush') return openDerush();
  if (act === 'freeze') { $('freezeBtn').click(); return; }
  if (act === 'dup') { $('dupBtn').click(); return; }
  if (act === 'del') { closeSheet(); $('deleteBtn').click(); return; }
  if (act === 'detach') {
    haptic('medium');
    stateMod.extractAudio(c); // le son passe sur sa propre piste, et c'est lui qui est sélectionné
    state.soundSel = null;
    toast('Son séparé : il est maintenant sur sa propre piste');
    return;
  }
  if (act === 'mute') {
    haptic('light');
    stateMod.checkpoint();
    if (!c.frame && c.volume > 0.001) c.prevVolume = c.volume;
    stateMod.setClipVolume(c, c.volume <= 0.001 ? c.prevVolume || 1 : 0);
    emit();
    return;
  }
  if (b.classList.contains('on')) { closeSheet(); renderCtxBar(); return; } // retoucher = refermer
  if (act === 'filters') { showTool('filters'); renderCtxBar(); return; }
  if (act === 'fxpack') { showTool('fxpack'); renderCtxBar(); return; }
  if (act.startsWith('tab:')) { setPropsTab(c, act.slice(4)); showTool('props'); renderCtxBar(); }
});
new MutationObserver(() => renderCtxBar()).observe(document.body, { attributes: true, attributeFilter: ['class'] });

window.addEventListener('studio:tool', (e) => {
  if (tool !== e.detail || document.body.classList.contains('drawer-closed') || (isPhone() && !document.body.classList.contains('sheet-open'))) openTool(e.detail);
});
document.querySelectorAll('.rail [data-tool]').forEach((b) => { b.onclick = () => openTool(b.dataset.tool); });
$('scrim').onclick = () => closeSheet();

// ---------- volume d'écoute de l'aperçu (n'influence pas l'export) ----------
{
  const VOL_KEY = 'ml.previewVol';
  const slider = $('pvolSlider'), muteBtn = $('pvolMute'), val = $('pvolVal');
  let vol = Number(localStorage.getItem(VOL_KEY) ?? 100);
  if (!Number.isFinite(vol)) vol = 100;
  let muted = false, beforeMute = vol || 100;
  const apply = () => {
    const v = muted ? 0 : vol;
    player.setPreviewVolume(v / 100);
    slider.value = v;
    slider.style.setProperty('--fill', `${(v / 150) * 100}%`);
    val.textContent = v;
    const name = v === 0 ? 'vol-off' : v < 50 ? 'vol-low' : 'vol-mid';
    muteBtn.querySelector('use').setAttribute('href', `#i-${name}`);
    muteBtn.setAttribute('aria-label', v === 0 ? "Remettre le son de l'aperçu" : "Couper le son de l'aperçu");
    muteBtn.classList.toggle('off', v === 0);
  };
  slider.oninput = () => {
    vol = Math.round(+slider.value); muted = false;
    if (Math.abs(vol - 100) <= 3) vol = 100; // petit aimant sur 100 %
    apply();
  };
  slider.onchange = () => { localStorage.setItem(VOL_KEY, vol); };
  slider.ondblclick = () => { vol = 100; muted = false; apply(); localStorage.setItem(VOL_KEY, vol); };
  const box = muteBtn.closest('.pvol');
  const compact = () => getComputedStyle(box).getPropertyValue('--compact-volume').trim() === '1';
  document.addEventListener('pointerdown', (e) => { if (box.classList.contains('open') && !box.contains(e.target)) box.classList.remove('open'); }, true);
  muteBtn.onclick = () => {
    if (compact()) { box.classList.toggle('open'); return; } // place réduite : le bouton ouvre le slider flottant
    if (muted || vol === 0) { muted = false; if (vol === 0) vol = beforeMute || 100; }
    else { beforeMute = vol; muted = true; }
    apply();
  };
  apply();
}

// ---------- téléphone : poignée des panneaux (glisser = hauteur, toucher = fermer) ----------
const SHEET_KEY = 'ml.sheetH3'; // (v3 : nouvelle hauteur par défaut, ~60 %)
const savedSheet = +localStorage.getItem(SHEET_KEY);
if (savedSheet) document.body.style.setProperty('--sheet-h', `${savedSheet}px`);
for (const host of [$('drawer'), $('inspector')]) {
  const grab = document.createElement('div');
  grab.className = 'sheet-grab';
  grab.title = 'Glisse pour agrandir ou réduire, touche pour fermer';
  host.prepend(grab);
  grab.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    grab.setPointerCapture(e.pointerId);
    const startY = e.clientY, startH = host.getBoundingClientRect().height;
    let moved = false;
    document.body.classList.add('sheet-resizing');
    grab.onpointermove = (ev) => {
      const dy = ev.clientY - startY;
      if (Math.abs(dy) > 4) moved = true;
      if (!moved) return;
      const h = Math.max(innerHeight * 0.28, Math.min(innerHeight * 0.72, startH - dy));
      document.body.style.setProperty('--sheet-h', `${Math.round(h)}px`);
    };
    grab.onpointerup = () => {
      grab.onpointermove = null; grab.onpointerup = null;
      document.body.classList.remove('sheet-resizing');
      if (!moved) { closeSheet(); return; }
      localStorage.setItem(SHEET_KEY, parseInt(getComputedStyle(document.body).getPropertyValue('--sheet-h'), 10) || '');
    };
  });
}
export { openTool };

// ---------- déplacer / agrandir un élément directement dans l'aperçu ----------
// Un doigt : toucher sélectionne, glisser déplace. Deux doigts (élément sélectionné) : écarter ou rapprocher
// change sa taille, et le déplacement des deux doigts le déplace en même temps.
const cv = $('canvas');
const touchPts = new Map(); // pointeurs posés sur l'aperçu
const placePreview=(c,key,v,t)=>placeInScene(c,key,v,t,cv.width/cv.height);
let cvDrag = null, cvPinch = null;
const cvScale = () => { const r = cv.getBoundingClientRect(); return { r, kx: cv.width / r.width, ky: cv.height / r.height }; };
const twoPts = () => { const [a, b] = [...touchPts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
const snap = (v) => (Math.abs(v) < 0.015 ? 0 : v); // aimant au centre

function startPinch() {
  let c = selectedClip();
  const p = twoPts();
  if (!c) {
    // rien de sélectionné : on prend l'élément sous les deux doigts
    const { r, kx, ky } = cvScale();
    const id = player.hitTest((p.mx - r.left) * kx, (p.my - r.top) * ky);
    if (!id) return;
    state.selectedId = id; state.soundSel = null; emit('selection');
    c = selectedClip();
  }
  if (!c || c.linkId || p.d < 10) return;
  if (!cvDrag?.moved) checkpoint(); // (un déplacement en cours a déjà son point d'annulation)
  cvDrag = null;
  if (state.playing) player.pause();
  const t=state.time;
  cvPinch = { c, t, d0: p.d, mx0: p.mx, my0: p.my, s0: valueAt(c, 'scale', t), x0: valueAt(c, 'x', t), y0: valueAt(c, 'y', t) };
}

cv.addEventListener('pointerdown', (e) => {
  touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { cv.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
  if (touchPts.size === 2) { startPinch(); return; }
  if (touchPts.size > 2) return;
  const { r, kx, ky } = cvScale();
  const id = player.hitTest((e.clientX - r.left) * kx, (e.clientY - r.top) * ky);
  if (!id) { cvDrag = null; if (state.selectedId) { state.selectedId = null; emit('selection'); } return; }
  if (state.selectedId !== id || state.soundSel) { state.selectedId = id; state.soundSel = null; emit('selection'); }
  const c = selectedClip();
  if (c?.linkId) { cvDrag = null; return; }
  if(c.keys?.length && state.playing)player.pause();
  const t=state.time;
  cvDrag = { id: e.pointerId, c, t, x0: e.clientX, y0: e.clientY, cx: valueAt(c, 'x', t), cy: valueAt(c, 'y', t), moved: false };
});
cv.addEventListener('pointermove', (e) => {
  if (!touchPts.has(e.pointerId)) return;
  touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const { kx, ky } = cvScale();
  if (cvPinch && touchPts.size >= 2) {
    const p = twoPts(), c = cvPinch.c;
    const s = Math.max(0.05, Math.min(8, cvPinch.s0 * (p.d / cvPinch.d0)));
    placePreview(c, 'scale', Math.abs(s - 1) < 0.02 ? 1 : s, cvPinch.t); // aimant à la taille d'origine
    placePreview(c, 'x', snap(cvPinch.x0 + ((p.mx - cvPinch.mx0) * kx) / cv.width), cvPinch.t);
    placePreview(c, 'y', snap(cvPinch.y0 + ((p.my - cvPinch.my0) * ky) / cv.height), cvPinch.t);
    player.draw();
    updateSel();
    return;
  }
  const d = cvDrag;
  if (!d || e.pointerId !== d.id) return;
  if (!d.moved) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 3) return; checkpoint(); d.moved = true; }
  placePreview(d.c, 'x', snap(d.cx + ((e.clientX - d.x0) * kx) / cv.width), d.t);
  placePreview(d.c, 'y', snap(d.cy + ((e.clientY - d.y0) * ky) / cv.height), d.t);
  player.draw();
  updateSel();
});
const cvRelease = (e) => {
  if (!touchPts.delete(e.pointerId)) return;
  if (cvPinch && touchPts.size < 2) { cvPinch = null; cvDrag = null; emit('props'); return; } // le doigt restant ne déplace pas
  if (touchPts.size === 0 && cvDrag) { if (cvDrag.moved) emit('props'); cvDrag = null; }
};
cv.addEventListener('pointerup', cvRelease);
cv.addEventListener('pointercancel', cvRelease);

// ---------- cadre de sélection sur l'aperçu (façon CapCut) ----------
// Quatre points d'angle pour agrandir ou réduire, une poignée pour pivoter, une barre d'options au-dessus.
const selBox = document.createElement('div');
selBox.className = 'stage-sel';
selBox.hidden = true;
selBox.innerHTML = '<i class="ss-h" data-h="nw"></i><i class="ss-h" data-h="ne"></i><i class="ss-h" data-h="se"></i><i class="ss-h" data-h="sw"></i>'
  + `<button class="ss-rot" data-h="rot" aria-label="Pivoter (Maj : par pas de 15°)" title="Pivoter (Maj : par pas de 15°)">${icon('reset')}</button><span class="ss-angle" hidden></span>`;
const selBar = document.createElement('div');
selBar.className = 'stage-bar';
selBar.setAttribute('role', 'toolbar');
selBar.setAttribute('aria-label', 'Options du clip');
selBar.hidden = true;
cv.parentElement.append(selBox, selBar);
const SEL_ACTIONS = {
  replace: ['upload', 'Remplacer le média'], fit: ['layer-video', 'Remplir ou ajuster au cadre'], flip: ['move', 'Retourner'],
  center: ['al-center', 'Recentrer'], freeze: ['freeze', 'Figer l’image (3 s)'], dup: ['copy', 'Dupliquer'], del: ['trash', 'Supprimer'], more: ['dots', 'Plus d’options'],
};
let selGeom = null, selKey = '';
function selClipOnStage() {
  const c = selectedClip();
  if (!c || c.linkId || state.soundSel || state.playing || stateMod.clipType(c) === 'audio') return null;
  const b = player.boxOf?.(c.id);
  return b ? { c, b } : null;
}
function updateSel() {
  const hit = selClipOnStage();
  if (!hit) { selBox.hidden = true; selBar.hidden = true; selGeom = null; return; }
  const { c, b } = hit, t = state.time;
  const r = cv.getBoundingClientRect(), host = cv.parentElement.getBoundingClientRect();
  const k = r.width / cv.width;
  const rot = valueAt(c, 'rot', t) || 0;
  const cx = r.left - host.left + (b.x + b.w / 2) * k, cy = r.top - host.top + (b.y + b.h / 2) * k;
  const w = b.w * k, h = b.h * k;
  selGeom = { c, cx, cy, w, h, rot, k, r };
  selBox.hidden = false;
  selBox.style.cssText = `left:${cx - w / 2}px;top:${cy - h / 2}px;width:${w}px;height:${h}px;transform:rotate(${rot}deg)`;
  // la barre reste droite, au-dessus de la boîte (ou dessous si elle sort de l'aperçu)
  const a = (rot * Math.PI) / 180, ext = Math.abs(w / 2 * Math.sin(a)) + Math.abs(h / 2 * Math.cos(a));
  const type = stateMod.clipType(c);
  const key = `${c.id}|${type}|${c.fit}|${c.flip}`;
  if (key !== selKey) {
    selKey = key;
    const list = type === 'text' ? ['center', 'dup', 'del', 'more'] : ['replace', 'fit', 'flip', 'center', ...(type === 'video' ? ['freeze'] : []), 'dup', 'del', 'more'];
    selBar.innerHTML = list.map((id) => {
      const [ic, label] = SEL_ACTIONS[id];
      const on = (id === 'fit' && c.fit === 'cover') || (id === 'flip' && c.flip);
      return `<button data-sa="${id}" class="${on ? 'on' : ''}${id === 'del' ? ' danger' : ''}" title="${label}" aria-label="${label}"${id === 'fit' || id === 'flip' ? ` aria-pressed="${on}"` : ''}>${icon(ic)}</button>`;
    }).join('');
  }
  selBar.hidden = false;
  const bw = selBar.offsetWidth, top = cy - ext - 52;
  selBar.style.left = `${Math.max(4, Math.min(host.width - bw - 4, cx - bw / 2))}px`;
  // pas de place au-dessus (clip plein cadre) : la barre se pose dans le haut du clip, comme sur CapCut
  selBar.style.top = `${top < 4 ? Math.max(4, cy - ext + 10) : top}px`;
  // poignée de rotation dans le clip quand elle sortirait de l'aperçu
  selBox.classList.toggle('rot-in', cy + ext + 44 > host.height);
}
const selDo = {
  replace: () => { const i = $('replaceInput'); if (i) i.click(); else toast('Ouvre les réglages du clip pour remplacer le média.'); },
  fit: (c) => { checkpoint(); c.fit = c.fit === 'cover' ? 'contain' : 'cover'; emit(); toast(c.fit === 'cover' ? 'Remplit le cadre' : 'Ajusté au cadre'); },
  flip: (c) => { checkpoint(); c.flip = !c.flip; emit(); },
  center: (c) => { checkpoint(); placePreview(c, 'x', 0, state.time); placePreview(c, 'y', 0, state.time); emit(); },
  freeze: () => $('freezeBtn').click(),
  dup: () => $('dupBtn').click(),
  del: () => $('deleteBtn').click(),
  more: (c, b) => openSelMenu(c, b),
};
selBar.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sa]');
  const c = selectedClip();
  if (b && c) { haptic('light'); selDo[b.dataset.sa](c, b); }
});
let lookClipboard = null; // réglages copiés d'un plan
// menu « … » : les mêmes actions que CapCut, plus nos raccourcis
function openSelMenu(c, anchor) {
  document.querySelector('.stage-menu')?.remove();
  const type = stateMod.clipType(c), t = state.time;
  const items = [
    ['copy', 'Copier', 'Ctrl+C', () => { clipboard = JSON.parse(JSON.stringify(c)); toast('Clip copié'); }],
    ['plus', 'Coller au curseur', 'Ctrl+V', () => clipboard && pasteClip(clipboard, state.time), !clipboard],
    ['copy', 'Dupliquer', 'Ctrl+D', () => $('dupBtn').click()],
    null,
    ['palette', 'Copier les réglages', '', () => { lookClipboard = copyLook(c); toast('Réglages copiés : choisis un autre plan, puis « Coller les réglages »'); }],
    ['palette', 'Coller les réglages', '', () => { if (pasteLook([c], lookClipboard)) toast('Réglages appliqués'); }, !canPasteLook(c, lookClipboard)],
    ['palette', 'Même style pour tous les plans', '', () => {
      const n = pasteLook(lookTargets(copyLook(c), c), copyLook(c), true);
      toast(n ? `Réglages appliqués à ${n} autre${n > 1 ? 's' : ''} plan${n > 1 ? 's' : ''}. Ctrl+Z pour annuler.` : 'Aucun autre plan du même type');
    }],
    null,
    ['cut', 'Couper au curseur', 'S', () => $('splitBtn').click(), $('splitBtn').disabled],
    ['trash', 'Supprimer', 'Suppr', () => $('deleteBtn').click()],
    null,
    type !== 'text' && ['upload', 'Remplacer le média', '', selDo.replace],
    type === 'video' && ['freeze', 'Figer l’image (3 s)', '', () => $('freezeBtn').click(), $('freezeBtn').disabled],
    type !== 'text' && ['move', c.flip ? 'Annuler le retournement' : 'Retourner horizontalement', '', () => selDo.flip(c)],
    type !== 'text' && ['layer-video', c.fit === 'cover' ? 'Ajuster au cadre' : 'Remplir le cadre', '', () => selDo.fit(c)],
    ['al-center', 'Recentrer', '', () => selDo.center(c)],
    ['reset', 'Taille, position et rotation d’origine', '', () => { checkpoint(); for (const [k, v] of [['x', 0], ['y', 0], ['scale', 1], ['rot', 0]]) placePreview(c, k, v, t); emit(); }],
    null,
    ['sliders', 'Réglages du clip', '', () => openTool('props')],
  ].filter((x) => x !== false);
  const m = document.createElement('div');
  m.className = 'stage-menu';
  m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => it ? `<button role="menuitem" data-i="${i}"${it[4] ? ' disabled' : ''}>${icon(it[0])}<span>${it[1]}</span>${it[2] ? `<kbd>${it[2]}</kbd>` : ''}</button>` : '<hr>').join('');
  document.body.append(m);
  const r = anchor.getBoundingClientRect(), mr = m.getBoundingClientRect();
  m.style.left = `${Math.max(8, Math.min(innerWidth - mr.width - 8, r.right - mr.width))}px`;
  m.style.top = `${r.bottom + 6 + mr.height > innerHeight ? Math.max(8, r.top - mr.height - 6) : r.bottom + 6}px`;
  const close = () => { m.remove(); removeEventListener('pointerdown', outside, true); removeEventListener('keydown', esc, true); };
  const outside = (e) => { if (!m.contains(e.target)) close(); };
  const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  m.onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; close(); items[+b.dataset.i][3](); };
  setTimeout(() => { addEventListener('pointerdown', outside, true); addEventListener('keydown', esc, true); });
  m.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
}
// poignées : taille (coins), rotation (en bas)
let selDrag = null;
selBox.addEventListener('pointerdown', (e) => {
  const h = e.target.closest('[data-h]')?.dataset.h;
  if (!h || !selGeom) return;
  e.preventDefault(); e.stopPropagation();
  selBox.setPointerCapture(e.pointerId);
  const host = cv.parentElement.getBoundingClientRect();
  const { c, cx, cy } = selGeom, t = state.time;
  const px = e.clientX - host.left - cx, py = e.clientY - host.top - cy;
  checkpoint();
  if (state.playing) player.pause();
  selDrag = { h, c, t, host, cx, cy, d0: Math.hypot(px, py) || 1, a0: Math.atan2(py, px), s0: valueAt(c, 'scale', t), r0: valueAt(c, 'rot', t) || 0 };
  document.body.classList.add('stage-dragging');
});
selBox.addEventListener('pointermove', (e) => {
  const d = selDrag;
  if (!d) return;
  const px = e.clientX - d.host.left - d.cx, py = e.clientY - d.host.top - d.cy;
  if (d.h === 'rot') {
    let a = d.r0 + ((Math.atan2(py, px) - d.a0) * 180) / Math.PI;
    a = ((a + 540) % 360) - 180;
    if (e.shiftKey) a = Math.round(a / 15) * 15;
    else for (const m of [-180, -90, 0, 90, 180]) if (Math.abs(a - m) < 4) a = m; // aimant aux angles droits
    placePreview(d.c, 'rot', Math.round(a * 10) / 10, d.t);
    const lab = selBox.querySelector('.ss-angle');
    lab.hidden = false; lab.textContent = `${Math.round(a)}°`;
  } else {
    let sc = d.s0 * (Math.hypot(px, py) / d.d0);
    if (Math.abs(sc - 1) < 0.03) sc = 1; // aimant à la taille d'origine
    placePreview(d.c, 'scale', Math.max(0.05, Math.min(8, sc)), d.t);
  }
  player.draw();
  updateSel();
});
const selUp = () => {
  if (!selDrag) return;
  selDrag = null;
  selBox.querySelector('.ss-angle').hidden = true;
  document.body.classList.remove('stage-dragging');
  emit('props');
};
selBox.addEventListener('pointerup', selUp);
selBox.addEventListener('pointercancel', selUp);
addEventListener('resize', () => requestAnimationFrame(updateSel));

// format du projet en coin d'aperçu (comme CapCut) : un toucher pour passer en 9:16, 16:9, 1:1 ou 4:5
const ratioBox = document.createElement('div');
ratioBox.className = 'stage-ratio';
const RATIOS = [['9:16', 'TikTok, Reels, Shorts'], ['16:9', 'YouTube, écran'], ['1:1', 'Carré'], ['4:5', 'Portrait Instagram']];
ratioBox.innerHTML = `<button class="sr-cur" aria-haspopup="true" aria-expanded="false" title="Format de la vidéo"></button><div class="sr-list" role="menu" hidden>${RATIOS.map(([a, n]) =>
  `<button role="menuitemradio" data-aspect="${a}"><i class="sr-shape" style="aspect-ratio:${a.replace(':', '/')}"></i><b>${a}</b><span>${n}</span></button>`).join('')}</div>`;
cv.parentElement.append(ratioBox);
const ratioCur = ratioBox.querySelector('.sr-cur'), ratioList = ratioBox.querySelector('.sr-list');
function updateRatio() {
  if (ratioCur.textContent !== state.aspect) ratioCur.textContent = state.aspect;
  ratioList.querySelectorAll('[data-aspect]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.aspect === state.aspect)));
}
ratioCur.onclick = (e) => { e.stopPropagation(); ratioList.hidden = !ratioList.hidden; ratioCur.setAttribute('aria-expanded', String(!ratioList.hidden)); };
ratioList.addEventListener('click', () => { ratioList.hidden = true; ratioCur.setAttribute('aria-expanded', 'false'); });
document.addEventListener('pointerdown', (e) => { if (!ratioBox.contains(e.target)) ratioList.hidden = true; }, true);
updateRatio();

// grand écran : la lecture passe au centre de la barre de la timeline (plus de hauteur pour l'aperçu)
const transportEl = document.querySelector('.transport'), transportHome = transportEl.parentElement;
const tlBar = document.querySelector('.tl-toolbar'), tlSpacer = tlBar.querySelector('.spacer');
const transportSpot = document.createElement('div');
transportSpot.className = 'spacer';
const wide = matchMedia('(min-width: 901px)');
function placeTransport() {
  if (wide.matches && transportEl.parentElement !== tlBar) { tlSpacer.after(transportEl, transportSpot); document.body.classList.add('transport-in-tl'); }
  else if (!wide.matches && transportEl.parentElement === tlBar) { transportHome.append(transportEl); transportSpot.remove(); document.body.classList.remove('transport-in-tl'); }
}
wide.addEventListener('change', placeTransport);
placeTransport();

// ---------- médias ----------
let lastLibKey = '';
document.addEventListener('error', event => {
  if(event.target instanceof HTMLImageElement && event.target.hasAttribute('data-hide-broken'))event.target.remove();
}, true);
function renderLibrary() {
  // Préparer le lot sans reconstruire la bibliothèque pour chaque vidéo.
  for (const m of state.media) stateMod.queueProxy(m, false);
  lastLibKey = state.media.map((m) => m.id + (m.pending ? '…' : '')).join(',');
  const list = $('mediaList');
  // les images générées par les modèles (fonds, décors) restent cachées de la bibliothèque
  list.innerHTML = state.media.filter((m) => !m.gen).map((m) => {
    if (m.pending) {
      return `<div class="media-item pending" data-id="${m.id}" title="${esc(m.name)}" aria-busy="true">
        <div class="thumb"><span class="spinner" aria-hidden="true"></span><span class="dur">Import…</span></div>
        <div class="name">${esc(m.name)}</div></div>`;
    }
    // l'icône reste dessous : si la vignette manque ou ne se charge pas, on ne voit jamais d'image cassée
    const vis = m.type === 'audio' ? icon('audio') : icon(m.type === 'image' ? 'media' : 'layer-video') + (m.thumb ? `<img src="${esc(m.thumb)}" alt="" data-hide-broken />` : '');
    const dur = m.type === 'image' ? 'Photo' : timeline.fmt(m.duration, false);
    return `<div class="media-item${m.missing ? ' missing' : ''}" draggable="true" data-id="${m.id}" title="${esc(m.name)}">
      <div class="thumb">${vis}<span class="dur">${dur}</span>${m.proxyState === 'making' ? `<span class="opt" data-opt="${m.id}" title="Préparation d'une copie légère pour un montage fluide">${optLabel(m)}</span>` : m.proxyState === 'failed' ? `<span class="opt fail" title="${esc('Copie légère impossible, aperçu en image fixe (l\'export reste complet). ' + (m.proxyError || ''))}">Aperçu limité</span>` : ''}</div>
      <div class="name">${esc(m.name)}</div>
      <button class="del" data-del="${m.id}" title="Supprimer ce média" aria-label="Supprimer ${esc(m.name)}">${icon('trash')}</button>
      <button class="add" data-add="${m.id}" title="Ajouter à la fin de la timeline" aria-label="Ajouter ${esc(m.name)}">${icon('plus')}</button></div>`;
  }).join('');
  $('mediaHint').hidden = !state.media.length;
  stateMod.repairThumbs(); // vignettes manquantes : refaites en arrière-plan
  list.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const id = b.dataset.del;
      const m = state.media.find((x) => x.id === id);
      const used = state.clips.filter((c) => c.mediaId === id).length;
      if (state.clips.some(c => c.mediaId === id && c.linkId)) {
        toast('Délie le modèle avant de supprimer ce média.');
        return;
      }
      if (used && !confirm(`« ${m.name} » est utilisé par ${used} clip${used > 1 ? 's' : ''} sur la timeline. Supprimer le média et ${used > 1 ? 'ces clips' : 'ce clip'} ?`)) return;
      haptic('medium');
      stateMod.deleteMedia(id);
      toast(used ? `Média et ${used} clip${used > 1 ? 's' : ''} supprimés. Annuler pour revenir en arrière.` : 'Média supprimé. Annuler pour revenir en arrière.');
    };
  });
  list.querySelectorAll('.media-item:not(.pending)').forEach((el) => {
    el.ondragstart = (e) => {
      e.dataTransfer.setData('text/media-id', el.dataset.id);
      e.dataTransfer.effectAllowed = 'copy';
    };
    el.ondblclick = () => addClip(el.dataset.id);
  });
  list.querySelectorAll('[data-add]').forEach((b) => {
    b.onclick = () => { addClip(b.dataset.add); if (isPhone()) closeSheet(); };
  });
}

async function importAndReport(files) {
  const ids = await importFiles(files);
  if (ids.length) toast(ids.length > 1 ? `${ids.length} fichiers importés` : 'Fichier importé');
  return ids;
}
$('fileInput').onchange = (e) => { importAndReport([...e.target.files]); e.target.value = ''; };

// ---------- diagnostic (5 appuis rapides sur le minuteur) : état réel des vidéos, utile sur iPhone ----------
{
  let taps = [], diag = null, timer = 0;
  $('timecode').addEventListener('click', () => {
    const now = Date.now();
    taps = taps.filter((t) => now - t < 2000).concat(now);
    if (taps.length < 5) return;
    taps = [];
    if (diag) { clearInterval(timer); diag.remove(); diag = null; return; }
    diag = document.createElement('pre');
    diag.className = 'diag';
    diag.title = 'Diagnostic : 5 appuis sur le minuteur pour fermer';
    document.body.appendChild(diag);
    const paint = () => {
      const d = player.debugState();
      const version = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev';
      const lines = [`version ${version}`, `lecture:${d.playing ? 'oui' : 'non'}  ${d.fps} i/s  aperçu ${d.canvas} ${d.mode}  t=${d.time}  son:${d.audio}  lecteurs:${d.players}`];
      if (d.sequence) lines.push('Aperçu continu : ' + d.sequence);
      if (d.metrics) {
        const { latency, stalls, drops, reason, cold } = d.metrics;
        lines.push(`AVPlayer · démarrage${cold ? ' à froid' : ''} ${latency ?? '…'} ms · attentes ${stalls} · pertes signalées ${drops}`);
        if (reason) lines.push('Retour au lecteur web · ' + reason);
      }
      for (const e of d.els) {
        lines.push(`${e.active ? '▶' : '·'} ${e.name} [${e.kind}] prêt:${e.ready} réseau:${e.net} ${e.paused ? 'pause' : 'lit'} t=${e.t} l=${e.w} err:${e.err ?? '-'} copie:${e.proxy} son:${e.sound} ${e.view}`);
        if (e.msg) lines.push(`   erreur iOS : ${e.msg}`);
        lines.push(`   ${e.src}`);
        if (e.why) lines.push(`   copie impossible : ${e.why}`);
      }
      diag.textContent = lines.join('\n');
    };
    paint();
    timer = setInterval(paint, 400);
  });
}

// Le « + » de fin de piste donne accès aux médias du projet et à l'import.
timeline.setQuickAdd(() => showTool('media'));

function optLabel(m) { return m.proxyPct > 0 ? `Optimisation ${m.proxyPct} %` : 'Optimisation…'; }

// ---------- app iOS : import natif (sans conversion) + copies de travail ----------
if (hasNativeImport) {
  stateMod.setProxyMaker(
    async (m, opts) => nativeProxy(await mediaFilePath(m.file), opts),
    async (m) => nativeExtractAudio(await mediaFilePath(m.file)),
  );
  const nativeImport = async (toTimeline) => {
    try {
      const ids = await stateMod.importNative(nativePick);
      if (ids.length) toast(ids.length > 1 ? `${ids.length} médias importés` : 'Média importé');
      if (toTimeline) stateMod.appendClips(ids);
    } catch (err) {
      toast(`Import impossible : ${err.message}`, 'error');
    }
  };
  $('dropzone').addEventListener('click', (e) => {
    if (e.target.closest('.from-files')) return;
    e.preventDefault();
    nativeImport(false);
  }, true);
  $('fileInput2').closest('label').addEventListener('click', (e) => { e.preventDefault(); nativeImport(true); }, true);
  // Les vidéos de Fichiers doivent bénéficier des mêmes copies légères que celles de Photos.
  const pickFiles = async (audioOnly) => {
    player.pause();
    const at = state.time;
    const project = current.id;
    try {
      const { items, failed } = await nativeFiles(audioOnly);
      if (!items.length || current.id !== project) return;
      const ids = await stateMod.importNative(async () => items);
      if (audioOnly) addMusic(ids[0], at);
      else toast(`${ids.length} média(s) importé(s)${failed ? `, ${failed} illisible(s)` : ''}`);
    } catch (err) {
      toast(`Import impossible : ${err.message}`, 'error');
    }
  };
  $('musicInput').closest('label').onclick = e => { e.preventDefault(); pickFiles(true); };
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'link-btn from-files';
  more.textContent = 'Depuis Fichiers (musique, autres)';
  more.onclick = (e) => { e.preventDefault(); e.stopPropagation(); pickFiles(false); };
  $('dropzone').after(more);
}
$('fileInput2').onchange = async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  const ids = await importAndReport(files);
  stateMod.appendClips(ids); // depuis l'écran d'accueil : directement sur la timeline
};
$('musicInput').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  player.pause();
  const at = state.time;
  const [id] = await importFiles([f]);
  if (id) addMusic(id, at);
};
initSounds({ pause: player.pause, add: addMusic, projectId: () => current.id });
const fxPack=initFxPack({player,projectId:()=>current.id,edit:()=>{
  setPropsTab(selectedClip(),'text');
  if(isPhone()) showTool('props');
}});
function addMusic(id, at, fx = false) {
  const item = state.media.find(m => m.id === id);
  if (!item || item.type !== 'audio' || !Number.isFinite(item.duration) || item.duration <= 0) {
    toast('Impossible de lire la durée de cette musique.', 'error');
    return;
  }
  let track = state.tracks.find((t) => t.kind === 'audio' &&
    !state.clips.some((c) => c.track === t.id && c.start < at + item.duration && clipEnd(c) > at));
  if (!track) track = addTrack('audio', { manual: false });
  addClip(id, track.id, at);
  if (isPhone()) closeSheet();
  toast(fx ? 'Bruitage ajouté au curseur' : 'Musique ajoutée au curseur');
}

// glisser des fichiers depuis l'ordinateur
let dragDepth = 0;
const isFileDrag = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('dragenter', (e) => { if (isFileDrag(e)) { dragDepth++; $('dropOverlay').hidden = false; } });
window.addEventListener('dragleave', (e) => { if (isFileDrag(e) && --dragDepth <= 0) { dragDepth = 0; $('dropOverlay').hidden = true; } });
window.addEventListener('dragover', (e) => { if (isFileDrag(e)) e.preventDefault(); });
window.addEventListener('drop', (e) => {
  if (!isFileDrag(e)) return;
  e.preventDefault();
  dragDepth = 0;
  $('dropOverlay').hidden = true;
  importAndReport([...e.dataTransfer.files]);
});

// ---------- texte : galerie de modèles ----------
setOnPick((tpl) => {
  const left = tpl.agenda && state.aspect==='16:9';
  addText(tpl.text, tpl.style, { ...(tpl.clip || {}), ...(left ? {x:-.235} : {}) });
  if (tpl.style.element) setPropsTab(selectedClip(),'text');
  toast(`Modèle « ${tpl.name} » ajouté`);
  if (isPhone()) openTool('props'); // téléphone : on passe directement aux réglages du texte pour l'éditer
});
renderGallery();
$('sceneTextBtn').onclick=()=>import('./sceneDialog.js').then(m=>m.sceneDialog());
$('addTextBtn').onclick = () => { addText(); if (isPhone()) openTool('props'); };

// ---------- barre du haut / transport ----------
function updateSplitButton() {
  const c = selectedClip();
  const disabled = !c || !!c.linkId || !(state.time > c.start && state.time < clipEnd(c));
  if ($('splitBtn').disabled !== disabled) $('splitBtn').disabled = disabled;
  // figer : une vidéo sous la tête de lecture (sélectionnée ou non)
  const t = state.time;
  const video = (x) => stateMod.clipType(x) === 'video' && t >= x.start && t < clipEnd(x);
  const freeze = !(c ? video(c) : state.clips.some(video));
  if ($('freezeBtn').disabled !== freeze) $('freezeBtn').disabled = freeze;
}
function updateButtons() {
  $('undo').disabled = !canUndo();
  $('redo').disabled = !canRedo();
  const c = selectedClip();
  $('deleteBtn').disabled = !c;
  $('dupBtn').disabled = !c || !!c.linkId;
  $('deleteBtn').title = c?.linkId ? 'Supprimer le modèle entier' : 'Supprimer (Suppr)';
  updateClipSoundsButton();
  updateSplitButton();
  $('stillBtn').disabled = projectDuration() <= 0;
  $('exportBtn').disabled = projectDuration() <= 0;
  // Les deux icônes restent en place pendant la transition lecture/pause.
  const pb = $('playBtn');
  if (pb.dataset.state !== String(state.playing)) {
    pb.dataset.state = String(state.playing);
    pb.title = state.playing ? 'Pause (Espace)' : 'Lecture (Espace)';
    pb.setAttribute('aria-label', state.playing ? 'Pause' : 'Lecture');
  }
  document.querySelectorAll('[data-aspect]').forEach((b) => {
    b.classList.toggle('on', b.dataset.aspect === state.aspect);
    b.setAttribute('aria-pressed', b.dataset.aspect === state.aspect);
  });
  document.querySelectorAll('.bg-input').forEach((i) => { if (document.activeElement !== i) i.value = state.background; });
  document.querySelectorAll('[data-bg]').forEach((b) => b.classList.toggle('on', b.dataset.bg === state.background.toLowerCase()));
  const empty = state.clips.length === 0;
  $('stageEmpty').hidden = !empty;
  document.body.classList.toggle('is-empty', empty);
  $('playBtn').disabled = projectDuration() <= 0;
  $('toStart').disabled = projectDuration() <= 0;
  $('toLastFrame').disabled = projectDuration() <= 0;
}
function updateTimecode(positionOnly = false) {
  const el = $('timecode');
  const label = timeline.fmt(state.time);
  if (el.firstElementChild.textContent !== label) el.firstElementChild.textContent = label;
  if (!positionOnly) el.lastElementChild.textContent = timeline.fmt(projectDuration());
}

// réglages du projet : format et fond (fenêtre ⚙ et onglet Réglages), gérés par délégation
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-aspect]');
  if (a) {
    if (state.aspect !== a.dataset.aspect) { checkpoint(); state.aspect = a.dataset.aspect; emit(); toast(`Format ${a.dataset.aspect}`); }
    return;
  }
  const sw = e.target.closest('[data-bg]');
  if (sw) { checkpoint(); state.background = sw.dataset.bg; emit(); }
});
document.addEventListener('input', (e) => {
  if (e.target.classList?.contains('bg-input')) { state.background = e.target.value; player.draw(); }
});
document.addEventListener('change', (e) => {
  if (e.target.classList?.contains('bg-input')) { checkpoint(); state.background = e.target.value; emit(); }
});
// fenêtre ⚙ sous le bouton
function openProjPopover(show = $('projPopover').hidden) {
  const pop = $('projPopover');
  if (!show) { pop.hidden = true; return; }
  pop.querySelector('.proj-settings').innerHTML = settingsHtml();
  pop.hidden = false;
  if (!isPhone()) {
    const r = $('projSettingsBtn').getBoundingClientRect();
    pop.style.top = `${r.bottom + 8}px`;
    pop.style.right = `${Math.max(8, innerWidth - r.right - 6)}px`;
  } else { pop.style.top = ''; pop.style.right = ''; }
}
$('projSettingsBtn').onclick = (e) => { e.stopPropagation(); openProjPopover(); };
$('projPopClose').onclick = () => openProjPopover(false);
// phase de capture : la timeline bloque la propagation des clics (glisser des clips)
document.addEventListener('pointerdown', (e) => {
  const pop = $('projPopover');
  if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('#projSettingsBtn')) pop.hidden = true;
}, true);
$('undo').onclick = undo;
$('redo').onclick = redo;
$('playBtn').onclick = player.toggle;
$('toStart').onclick = () => player.seek(0);
$('toLastFrame').onclick = () => {
  player.pause();
  player.seek(Math.max(0, projectDuration() - 0.001));
};
$('splitBtn').onclick = () => { haptic('medium'); splitSelected(); };
$('freezeBtn').onclick = () => import('./capcutTools.js').then((m) => m.freezeFrame());
$('markerBtn').onclick = () => import('./capcutTools.js').then((m) => m.marker());
$('stillBtn').onclick = () => import('./capcutTools.js').then((m) => m.exportStill());
$('deleteBtn').onclick = () => { haptic('medium'); deleteSelected(); };
$('dupBtn').onclick = () => { const c = selectedClip(); if (c) { haptic('light'); pasteClip(c, clipEnd(c)); } };
// « Désactiver son des clips » : coupe ou rétablit en un clic le son de toutes les vidéos (pas la musique).
function updateClipSoundsButton() {
  const b = $('clipSoundsBtn');
  const muted = clipSoundsMuted();
  if (b.dataset.muted === String(muted) && b.disabled === !state.clips.some((x) => stateMod.clipType(x) === 'video')) return;
  b.dataset.muted = String(muted);
  b.disabled = !state.clips.some((x) => stateMod.clipType(x) === 'video');
  const label = muted ? 'Réactiver le son des clips' : 'Désactiver son des clips';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.setAttribute('aria-pressed', String(muted));
  b.querySelector('use').setAttribute('href', muted ? '#i-vol-off' : '#i-vol-mid');
}
$('clipSoundsBtn').onclick = () => {
  checkpoint();
  const muted = toggleClipSounds();
  haptic('light');
  emit();
  toast(muted ? 'Son des clips désactivé' : 'Son des clips réactivé');
};
$('addVideoTrack').onclick = () => addTrack('video');
$('addAudioTrack').onclick = () => addTrack('audio');
$('zoomIn').onclick = () => setZoom(state.pps * 1.3);
// tout le montage dans la largeur de la timeline
function fitTimeline() { const w = $('tlScroll').clientWidth - 60; setZoom(w / Math.max(1, projectDuration())); $('tlScroll').scrollLeft = 0; }
$('fitTl').onclick = fitTimeline;
// « Audio » regroupe la bibliothèque (musiques, bruitages) et l'import, la voix off, la voix IA
document.querySelectorAll('.audio-switch [data-go]').forEach((b) => { b.onclick = () => openTool(b.dataset.go); });
$('zoomOut').onclick = () => setZoom(state.pps / 1.3);

// ---------- voix off ----------
let rec = null;
$('voiceBtn').onclick = async () => {
  const btn = $('voiceBtn');
  if (rec) { rec.stop(); return; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch {
    toast("Le micro n'est pas autorisé. Autorise-le pour ce site dans les réglages du navigateur.", 'error');
    return;
  }
  const startAt = state.time;
  const chunks = [];
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop());
    player.pause();
    btn.classList.remove('recording');
    $('voiceLabel').textContent = 'Enregistrer une voix off';
    rec = null;
    const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' });
    if (blob.size < 1000) return;
    const n = state.media.filter((m) => m.name.startsWith('Voix off')).length + 1;
    const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
    const [id] = await importFiles([new File([blob], `Voix off ${n}.${ext}`, { type: blob.type })]);
    if (!id) return;
    const track = state.tracks.find((t) => t.kind === 'audio' &&
      !state.clips.some((c) => c.track === t.id && c.start < startAt + 1 && clipEnd(c) > startAt));
    const free = track || addTrack('audio', { manual: false });
    addClip(id, free.id, startAt);
    const c = selectedClip();
    if (c) { c.enhance = true; emit(); }
    toast('Voix off ajoutée');
  };
  rec.start(250);
  btn.classList.add('recording');
  $('voiceLabel').textContent = 'Arrêter l\'enregistrement';
  if (projectDuration() > state.time) player.play(); // on parle sur la vidéo
};
$('zoom').oninput = (e) => setZoom(+e.target.value);
$('exportBtn').onclick = openExport;

player.onTick((ended) => {
  if (!selBox.hidden || !state.playing) updateSel();
  timeline.updatePlayhead(state.playing);
  if (!state.playing) refreshIfKeyed();
  updateTimecode(true);
  updateSplitButton();
  if (ended) emit('transport');
});

// ---------- clavier ----------
window.addEventListener('keydown', (e) => {
  if (!$('exportModal').hidden) {
    if (e.key === 'Escape' && !$('exportStart').disabled) $('exportCancel').click();
    return;
  }
  if (e.target.matches?.('input, select, textarea') && e.target.type !== 'range') return;
  if (e.target.matches?.('#propsBody input[type=range]') && /^(Home|End|ArrowLeft|ArrowRight|ArrowUp|ArrowDown)$/.test(e.key)) return;
  const mod = e.ctrlKey || e.metaKey;
  if (e.code === 'Space') { e.preventDefault(); player.toggle(); }
  else if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (!mod && e.key.toLowerCase() === 's') { e.preventDefault(); splitSelected(); }
  else if (!mod && e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); fitTimeline(); }
  else if (!mod && !e.altKey && e.key.toLowerCase() === 'm') { e.preventDefault(); import('./capcutTools.js').then((m) => m.marker()); }
  else if (!mod && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); import('./capcutTools.js').then((m) => m.jumpMarker(e.key === 'ArrowRight' ? 1 : -1)); }
  else if (!mod && e.key.toLowerCase() === 't') { e.preventDefault(); addText(); }
  else if (mod && ['c', 'd'].includes(e.key.toLowerCase()) && selectedClip()?.linkId) {
    e.preventDefault(); toast('Délie le modèle pour copier un seul élément.');
  }
  else if (mod && e.key.toLowerCase() === 'c') { const c = selectedClip(); if (c) { clipboard = JSON.parse(JSON.stringify(c)); e.preventDefault(); toast('Clip copié'); } }
  else if (mod && e.key.toLowerCase() === 'v') { if (clipboard) { e.preventDefault(); pasteClip(clipboard, state.time); } }
  else if (mod && e.key.toLowerCase() === 'd') { const c = selectedClip(); if (c) { e.preventDefault(); pasteClip(c, clipEnd(c)); } }
  else if (!mod && (e.key === '+' || e.key === '=')) { e.preventDefault(); setZoom(state.pps * 1.25); }
  else if (!mod && (e.key === '-' || e.key === '_')) { e.preventDefault(); setZoom(state.pps / 1.25); }
  else if (e.key === '?') { e.preventDefault(); $('helpModal').hidden = false; }
  else if (e.key === 'Escape') { document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; }); $('projPopover').hidden = true; closeSheet(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); player.seek(state.time - (e.shiftKey ? 1 : 1 / 30)); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); player.seek(state.time + (e.shiftKey ? 1 : 1 / 30)); }
  else if (e.key === 'Home') { e.preventDefault(); player.seek(0); }
  else if (e.key === 'End') { e.preventDefault(); player.seek(projectDuration()); }
});

let dirty = false;
window.addEventListener('beforeunload', (e) => { if (dirty) { saveNow(); e.preventDefault(); } });
let clipboard = null;
function setZoom(pps) {
  state.pps = Math.max(10, Math.min(300, pps));
  $('zoom').value = state.pps;
  timeline.render();
}

// ---------- projet : nom, état de sauvegarde, projets ----------
onSaved((ok) => {
  dirty = !ok;
  $('saveState').textContent = ok ? 'Enregistré' : 'Enregistrement…';
  $('saveState').classList.toggle('pending', !ok);
});
$('projectName').onchange = (e) => {
  const name = e.target.value.trim() || 'Projet sans titre';
  e.target.value = name;
  renameProject(current.id, name);
};
$('projectName').onkeydown = (e) => { if (e.key === 'Enter') e.target.blur(); };
$('projectsBtn').onclick = openProjects;
setOnOpened(() => { $('projectName').value = current.name; $('zoom').value = state.pps; });
if (hasNativeImport) setWaveStore(storage.waveStore);
setPlayerReset(() => { player.resetAll(); resetAnalysis(); resetMix(); });
$('helpBtn').onclick = () => { $('helpModal').hidden = false; };
$('helpClose').onclick = () => { $('helpModal').hidden = true; };
document.querySelectorAll('.modal').forEach((m) => {
  m.addEventListener('pointerdown', (e) => { if (e.target === m && m.id !== 'exportModal') m.hidden = true; });
});
window.addEventListener('resize', () => timeline.render());
// panneaux redimensionnés : la timeline recalcule sa largeur visible
onLayoutChange(() => timeline.render());

// ---------- réaction aux changements ----------
let lastSelected = null;
onChange((what, detail) => {
  if (what !== 'proxy') requestAnimationFrame(updateSel);
  if (what !== 'proxy') updateRatio();
  if (state.playing) stopSoundPreview();
  if (what !== 'proxy' && what !== 'transport' && what !== 'selection' && current.id) scheduleSave();
  const nameInput = $('projectName');
  if (document.activeElement !== nameInput && nameInput.value !== current.name) nameInput.value = current.name;
  if (what === 'transport' && !state.playing) refreshIfKeyed();
  if (what === 'transport' && !state.playing && isIOS) timeline.updatePlayhead();
  if (what === 'proxy') {
    const id = CSS.escape(detail.id);
    const badge = document.querySelector(`[data-opt="${id}"]`);
    if (badge) badge.textContent = optLabel(detail);
    const labels = document.querySelectorAll(`[data-prep="${id}"]`);
    for (const el of labels) el.lastChild.textContent = `${detail.proxyPct} %`;
    if (!labels.length && state.clips.some(c => c.mediaId === detail.id)) timeline.render();
    player.updatePreparation();
    return;
  }
  if (what === 'previewReady') {
    renderLibrary();
    // La lecture en cours conserve son fichier. La suivante prendra la nouvelle copie.
    if (detail?.upgrade && state.playing) return;
    timeline.render();
    player.refreshPreview();
    return;
  }
  if (what === 'media') { renderLibrary(); montageMediaChanged(); return; }
  if (what === 'thumbs') { renderLibrary(); timeline.render(); return; } // vignette refaite (iPhone)
  // suppression d'un média, annuler / rétablir : la bibliothèque suit
  const libKey = state.media.map((m) => m.id + (m.pending ? '…' : '')).join(',');
  if (libKey !== lastLibKey) renderLibrary();
  if (what !== 'transport') {
    if (what === 'remove' && state.playing) player.seek(state.time);
    else if (!(what === 'selection' && state.playing && hasNativeImport)) player.refreshPreview(player.PREVIEW_SHORT);
    timeline.render();
    if (what === 'remove' && state.time === 0) timeline.updatePlayhead(true);
    renderProps();
  }
  // sur téléphone, on montre le bouton Réglages actif quand un clip est sélectionné
  if (state.selectedId !== lastSelected) {
    lastSelected = state.selectedId;
    document.querySelector('.rail [data-tool="props"]')?.classList.toggle('has-sel', !!state.selectedId);
  }
  renderCtxBar();
  updateButtons();
  updateTimecode();
  if (what !== 'transport') refreshFilters();
  if (what !== 'transport' && !$('projPopover').hidden && !$('projPopover').contains(document.activeElement)) $('projPopover').querySelector('.proj-settings').innerHTML = settingsHtml();
});

renderLibrary();
emit();
initMontages({ closeSheet, isPhone, seek: (t) => player.seek(t) });
// son nettoyé : progression affichée dans le panneau, puis l'aperçu passe au son nettoyé
setCleanHooks({
  progress: (m) => { const el = $('cleanMsg'); const c = selectedClip(); if (el && c && c.mediaId === m.id) el.textContent = cleanText(m, c); },
  ready: () => { player.refreshPreview(); renderProps(); },
});
initHome({
  openTool: (name) => showTool(name),
  onOpened: () => { $('projectName').value = current.name; $('zoom').value = state.pps; player.seek(0); },
});
$('brandHome').addEventListener('click', (e) => { e.preventDefault(); openHome(); });
boot().then(() => {
  $('projectName').value = current.name;
  $('zoom').value = state.pps;
  openHome({ save: false }); // au lancement : la page d'accueil (projets, nouvelle vidéo)
  navigator.storage?.persist?.(); // demande au navigateur de ne pas effacer les projets
}).catch((e) => {
  console.error(e);
  toast(`Le stockage du navigateur est indisponible (${e.message}) : les projets ne seront pas sauvegardés.`, 'error', 8000);
});

// accès pour le débogage depuis la console
window.studio = { state, player, emit, importFiles, addClip, addTrack, storage, stateMod };

initClaude();
if (window.motionLabWindows) {
  const flush = async () => {
    await stateMod.waitForMediaWrites();
    if ($('home').hidden) await saveNow();
  };
  window.motionLabWindows.onClose(flush);
  window.motionLabWindows.onCommand(async command => {
    if (document.querySelector('.modal:not([hidden])')) return;
    try {
      if (command === 'home') return await openHome();
      if (command === 'claude') { closeHome(); return await openClaude(); }
      if (command === 'export') { closeHome(); openExport(); return; }
      await flush();
      if (command === 'save') toast('Projet enregistré sur ce PC');
      if (command === 'backup') await storage.exportProjectFile();
    } catch (error) { toast(error.message, 'error'); }
  });
}
