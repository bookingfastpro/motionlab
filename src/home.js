// Page d'accueil : nouvelle vidéo (avec son format), projets enregistrés, et raccourcis pour bien démarrer.
// Elle s'affiche au lancement ; le logo de l'éditeur y ramène.
import { icon, toast } from './ui.js';
import { state, emit, importFiles, appendClips, importNative } from './state.js';
import {
  current, listProjects, openProject, newProject, duplicateProject, renameProject, deleteProject,
  importProjectFile, saveNow,
} from './storage.js';
import { hasNativeImport, nativePick, haptic } from './native.js';
import { FORMATS } from './projectsettings.js';
import { fmt } from './timeline.js';
import * as player from './player.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const ratio = (a) => { const [w, h] = String(a || '9:16').split(':').map(Number); return w > 0 && h > 0 ? `${w} / ${h}` : '9 / 16'; };
const ASPECT_KEY = 'ml.newAspect';

function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'à l\'instant';
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  if (d < 7) return d === 1 ? 'hier' : `il y a ${d} jours`;
  return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

// Raccourcis : chacun crée un projet, puis ouvre directement l'outil utile.
const STARTERS = [
  { id: 'montages', icon: 'tpl', label: 'Modèles animés', hint: '60 mises en page prêtes pour tes vidéos', tool: 'montages' },
  { id: 'captions', icon: 'captions', label: 'Sous-titres auto', hint: 'Une vidéo, et le texte s\'écrit tout seul', pick: 'video/*', tool: 'captions' },
  { id: 'slides', icon: 'media', label: 'Diaporama photo', hint: 'Tes photos à la suite, en musique', pick: 'image/*', tool: 'audio' },
  { id: 'voice', icon: 'mic', label: 'Voix off', hint: 'Enregistre ou génère une voix', tool: 'audio' },
  { id: 'title', icon: 'text', label: 'Titre animé', hint: 'Un texte qui bouge, prêt en un geste', tool: 'text' },
];

let hooks = { openTool: () => {}, onOpened: () => {} };
let showAll = false;
let pending = null; // démarrage en attente du sélecteur de fichiers (web)

/** Branche l'accueil sur l'éditeur (outils et rafraîchissement après ouverture d'un projet). */
export function initHome(h) {
  hooks = { ...hooks, ...h };
  const home = $('home');
  home.addEventListener('click', onClick);
  home.addEventListener('scroll', () => closeMenu(), { capture: true, passive: true }); // le menu suit le doigt, pas le défilement
  $('homePick').addEventListener('change', onPicked);
  $('homePick').addEventListener('cancel', async () => {
    // sélecteur annulé : on retire le projet vide qui venait d'être créé
    const p = pending;
    pending = null;
    if (p) { await p.ready; await dropIfEmpty(p.prev); }
  });
}

export const isHomeOpen = () => !$('home').hidden;

export async function openHome({ save = true } = {}) {
  if (state.playing) player.pause();
  // (au lancement, rien n'est encore affiché : enregistrer maintenant remplacerait la miniature par une image vide)
  if (save) await saveNow().catch(() => {});
  $('home').hidden = false;
  document.body.classList.add('home-open');
  $('home').scrollTop = 0;
  await renderHome();
}

export function closeHome() {
  $('home').hidden = true;
  document.body.classList.remove('home-open', 'sheet-open');
}

async function renderHome() {
  const all = await listProjects();
  // les projets vides (jamais remplis) ne sont pas listés, sauf celui qui est ouvert
  // (un design vide, jamais rempli, n'est pas listé non plus)
  const projects = all.filter((p) => !p.template && (p.kind === 'design' ? p.layers > 0 : p.clips > 0));
  const templates = all.filter((p) => p.template);
  const aspect = localStorage.getItem(ASPECT_KEY) || '9:16';

  $('homeFormats').innerHTML = FORMATS.map(([id, name, , w, h]) => {
    const k = 18 / Math.max(w, h);
    return `<button class="hf${id === aspect ? ' on' : ''}" data-new-aspect="${id}" aria-pressed="${id === aspect}" title="${name} ${id}">
      <i style="width:${Math.round(w * k)}px;height:${Math.round(h * k)}px"></i><span>${id}</span></button>`;
  }).join('');

  $('homeStarters').innerHTML = STARTERS.map((s) => `<button class="starter" data-start="${s.id}">
      <span class="st-ico">${icon(s.icon)}</span><span class="st-txt"><b>${s.label}</b><small>${s.hint}</small></span></button>`).join('')
    + `<label class="starter"><input type="file" id="homeImport" accept=".motionlab,.studio,application/json,application/zip" hidden />
      <span class="st-ico">${icon('upload')}</span><span class="st-txt"><b>Ouvrir un fichier</b><small>Un projet .motionlab exporté</small></span></label>`;
  // (le champ est recréé à chaque rendu : on rebranche son écouteur)
  $('homeImport').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try { await importProjectFile(f); hooks.onOpened(); closeHome(); } catch (err) { toast(`Import impossible : ${err.message}`, 'error'); }
  });

  const list = $('homeProjects');
  list.classList.toggle('all', showAll);
  $('homeAll').hidden = projects.length < 4;
  $('homeAll').textContent = showAll ? 'Réduire' : `Tout voir (${projects.length})`;
  $('homeCount').textContent = projects.length ? `${projects.length} projet${projects.length > 1 ? 's' : ''}` : '';
  list.innerHTML = projects.length
    ? projects.map(card).join('')
    : `<div class="home-empty">${icon('layer-video')}<p>Tes projets apparaîtront ici.<br />Commence par une nouvelle vidéo.</p></div>`;
  $('homeTplWrap').hidden = !templates.length;
  $('homeTemplates').innerHTML = templates.map(card).join('');
}

function card(p) {
  const name = p.template ? p.name.replace(/^⭐\s*/, '') : p.name;
  const design = p.kind === 'design';
  return `<div class="hp" data-id="${p.id}">
    <button class="hp-thumb" data-open="${p.id}" style="aspect-ratio:${design ? `${p.w} / ${p.h}` : ratio(p.aspect)}" aria-label="${esc(p.template ? `Utiliser le modèle ${name}` : `Ouvrir ${name}`)}">
      ${p.thumb ? `<img src="${p.thumb}" alt="" loading="lazy" />` : icon(design ? 'media' : 'layer-video')}
      ${design ? `<span class="hp-kind">Image</span>${p.pages > 1 ? `<span class="hp-dur">${p.pages} pages</span>` : ''}` : `<span class="hp-dur">${fmt(p.duration, false)}</span>`}
    </button>
    <div class="hp-row">
      <div class="hp-txt"><b title="${esc(name)}">${esc(name)}</b><small>${p.template ? 'Modèle' : ago(p.updatedAt)}</small></div>
      <button class="hp-more" data-more="${p.id}" aria-label="Actions pour ${esc(name)}" aria-haspopup="menu">${icon('dots')}</button>
    </div>
  </div>`;
}

/** Crée un projet au format choisi, puis lance l'action (import, outil). */
async function start({ aspect, pick, tool }) {
  haptic('light');
  const prev = current.id;
  await newProject();
  state.aspect = aspect || localStorage.getItem(ASPECT_KEY) || '9:16';
  emit();
  hooks.onOpened();
  closeHome();
  if (pick && hasNativeImport) {
    try {
      const ids = await importNative(nativePick);
      if (!ids.length) { await dropIfEmpty(prev); return; }
      appendClips(ids);
      toast(ids.length > 1 ? `${ids.length} médias ajoutés` : 'Média ajouté');
    } catch (err) { toast(`Import impossible : ${err.message}`, 'error'); }
  }
  if (tool) hooks.openTool(tool);
}

/** Sélecteur annulé : le projet tout juste créé (vide) est retiré, on revient à l'accueil. */
async function dropIfEmpty(prev) {
  if (state.clips.length || state.media.length) return;
  const id = current.id;
  if (prev && prev !== id) await openProject(prev).catch(() => {});
  await deleteProject(id).catch(() => {});
  hooks.onOpened();
  openHome();
}

async function onPicked() {
  const input = $('homePick');
  const files = [...input.files];
  input.value = '';
  const p = pending;
  pending = null;
  if (!p || !files.length) return;
  await p.ready;
  const ids = await importFiles(files);
  appendClips(ids);
  if (ids.length) toast(ids.length > 1 ? `${ids.length} médias ajoutés` : 'Média ajouté');
  if (p.tool) hooks.openTool(p.tool);
}

/** Démarrage avec choix de fichiers : sur le web, le sélecteur doit s'ouvrir tout de suite (geste de l'utilisateur). */
function startWithPick(opts) {
  if (hasNativeImport) { start({ ...opts, pick: true }); return; }
  const input = $('homePick');
  input.accept = opts.pick || 'video/*,image/*';
  const { tool, ...rest } = opts;
  pending = { tool, prev: current.id, ready: start(rest) };
  input.click();
}

async function onClick(e) {
  const t = e.target;
  const fmtBtn = t.closest('[data-new-aspect]');
  if (fmtBtn) {
    localStorage.setItem(ASPECT_KEY, fmtBtn.dataset.newAspect);
    $('homeFormats').querySelectorAll('.hf').forEach((b) => { const on = b === fmtBtn; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    return;
  }
  if (t.closest('#homeNewImage')) { chooseDesignFormat(); return; }
  if (t.closest('#homeNew')) { startWithPick({ aspect: localStorage.getItem(ASPECT_KEY) || '9:16', pick: 'video/*,image/*' }); return; }
  const st = t.closest('[data-start]');
  if (st) {
    const s = STARTERS.find((x) => x.id === st.dataset.start);
    const aspect = localStorage.getItem(ASPECT_KEY) || '9:16';
    if (s.pick) startWithPick({ aspect, pick: s.pick, tool: s.tool });
    else start({ aspect, tool: s.tool });
    return;
  }
  if (t.closest('#homeAll')) { showAll = !showAll; renderHome(); return; }
  if (t.closest('#homeEditor')) { closeHome(); return; }
  const open = t.closest('[data-open]');
  if (open) {
    const all = await listProjects();
    const p = all.find((x) => x.id === open.dataset.open);
    if (!p) return;
    haptic('light');
    if (p.kind === 'design') return openDesign(p.id);
    if (p.template) {
      const nid = await duplicateProject(p.id, { name: `${p.name.replace(/^⭐\s*/, '')} – nouveau` });
      await openProject(nid);
    } else if (p.id !== current.id) {
      await openProject(p.id);
    }
    hooks.onOpened();
    closeHome();
    return;
  }
  const more = t.closest('[data-more]');
  if (more) { showMenu(more); return; }
  const act = t.closest('[data-menu-act]');
  if (act) { await menuAction(act.dataset.menuAct, act.closest('.hp-menu').dataset.id); return; }
  closeMenu();
}

function closeMenu() { document.querySelector('.hp-menu')?.remove(); }
function showMenu(btn) {
  const open = document.querySelector('.hp-menu');
  closeMenu();
  if (open && open.dataset.id === btn.dataset.more) return;
  const m = document.createElement('div');
  m.className = 'hp-menu';
  m.setAttribute('role', 'menu');
  m.dataset.id = btn.dataset.more;
  m.innerHTML = `<button role="menuitem" data-menu-act="rename">${icon('text')}Renommer</button>
    <button role="menuitem" data-menu-act="dup">${icon('copy')}Dupliquer</button>
    <button role="menuitem" data-menu-act="del" class="danger">${icon('trash')}Supprimer</button>`;
  // menu posé sur l'accueil (et non dans la carte) : sur téléphone, la bande des projets défile et le couperait
  $('home').appendChild(m);
  const r = btn.getBoundingClientRect();
  const w = m.offsetWidth, h = m.offsetHeight;
  const left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w));
  const below = r.bottom + 4 + h < innerHeight - 8;
  m.style.left = `${left}px`;
  m.style.top = `${below ? r.bottom + 4 : Math.max(8, r.top - h - 4)}px`;
}

async function menuAction(act, id) {
  closeMenu();
  const all = await listProjects();
  const p = all.find((x) => x.id === id);
  if (!p) return;
  try {
    if (act === 'rename') {
      const name = prompt('Nouveau nom :', p.name);
      if (name && name.trim()) { await renameProject(id, name.trim()); if (id === current.id) hooks.onOpened(); }
    } else if (act === 'dup') {
      await duplicateProject(id, { template: p.template });
      toast('Projet dupliqué');
    } else if (act === 'del') {
      if (!confirm(`Supprimer « ${p.name} » ? Cette action est définitive.`)) return;
      if (id === current.id) {
        const other = all.find((x) => !x.template && x.id !== id);
        if (other) await openProject(other.id); else await newProject();
        hooks.onOpened();
      }
      await deleteProject(id);
    }
  } catch (err) {
    toast(`Erreur : ${err.message}`, 'error');
  }
  renderHome();
}

// ---------- mode Image ----------
/** Ouvre l'éditeur d'image ; à sa fermeture, retour à l'accueil (ou à l'éditeur vidéo après « Animer en vidéo »). */
async function openDesign(target) {
  const { openStudio } = await import('./design/editor.js');
  await openStudio(target, {
    onClose: async (reason = {}) => {
      if (reason.openEditor) { hooks.onOpened(); closeHome(); return; }
      await renderHome();
      if (reason.newDesign) chooseDesignFormat();
    },
  });
}
/** Choix du format d'une nouvelle image (formats courants, impression, taille libre). */
async function chooseDesignFormat() {
  await import('./design/design.css');
  const { FORMATS, createDesign, customFormat, sizeLabel } = await import('./design/model.js');
  const { newDesignId } = await import('./design/store.js');
  const dlg = document.createElement('dialog');
  dlg.className = 'st-dialog fmt-dialog';
  const cats = [...new Set(FORMATS.map((f) => f.cat))];
  dlg.innerHTML = `<header><h2>Nouvelle image</h2><button data-x aria-label="Fermer">${icon('close')}</button></header>
    <div class="sp-formats">${cats.map((c) => `<h3>${esc(c)}</h3>${FORMATS.filter((f) => f.cat === c).map((f) => `<button class="sp-fmt" data-f="${f.id}"><i style="aspect-ratio:${f.w}/${f.h}"></i><span><b>${esc(f.name)}</b><small>${esc(sizeLabel({ ...f, dpi: 300, unit: f.unit || 'px' }))}</small></span></button>`).join('')}`).join('')}
      <h3>Taille personnalisée</h3><div class="sp-fields"><label>Largeur<input type="number" data-cw value="1080"></label><label>Hauteur<input type="number" data-ch value="1080"></label>
      <label>Unité<select data-cu><option value="px">px</option><option value="mm">mm</option><option value="cm">cm</option></select></label></div>
      <button class="sp-primary" data-custom>Créer à cette taille</button></div>`;
  document.body.append(dlg);
  dlg.showModal();
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('close', () => dlg.remove());
  dlg.onclick = async (e) => {
    if (e.target.closest('[data-x]') || e.target === dlg) return close();
    let format = null;
    const f = e.target.closest('[data-f]');
    if (f) format = FORMATS.find((x) => x.id === f.dataset.f);
    if (e.target.closest('[data-custom]')) {
      try { format = customFormat(+dlg.querySelector('[data-cw]').value, +dlg.querySelector('[data-ch]').value, dlg.querySelector('[data-cu]').value); }
      catch (err) { toast(err.message, 'error'); return; }
    }
    if (!format) return;
    close();
    haptic('light');
    await openDesign({ rec: { id: newDesignId(), name: `${format.name} sans titre` }, design: createDesign(format) });
  };
}
