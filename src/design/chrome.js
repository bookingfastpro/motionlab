// Habillage de l'éditeur d'image : menus (Fichier, « … », clic droit), notes de page, vue des pages
// en grille et présentation plein écran. Agit sur le design par l'objet `E` de editor.js.
import { ICONS } from './icons.js';
import { fitText } from './toolbar.js';
import { copyLayerStyle, pasteLayerStyle, canCopyStyle, styleFits } from './style.js';
import { removeLayers, duplicateLayers, reorder, align, group, ungroup, addPage, duplicatePage, removePage, movePage } from './model.js';
import { renderPage } from './render.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

// ---------- menus ----------
let menuEl = null;
function outside(e) { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }
export function closeMenu() {
  menuEl?.remove();
  menuEl = null;
  removeEventListener('pointerdown', outside, true);
}
export const menuOpen = () => !!menuEl;
/**
 * Menu flottant au point (x, y). `items` : { label, icon, key, run, disabled } ; { sep: true } ;
 * { label, row: [{ label, icon, run }] } pour une rangée de boutons (alignement).
 */
export function showMenu(host, x, y, items) {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'st-menu';
  m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => {
    if (it.sep) return '<hr>';
    if (it.row) return `<div class="st-menu-row" role="group" aria-label="${esc(it.label)}"><span>${esc(it.label)}</span><div>${it.row.map((r, j) => `<button role="menuitem" data-i="${i}" data-j="${j}" title="${esc(r.label)}" aria-label="${esc(it.label)} : ${esc(r.label)}">${r.icon}</button>`).join('')}</div></div>`;
    return `<button role="menuitem" data-i="${i}"${it.disabled ? ' disabled' : ''}>${it.icon || '<i></i>'}<span>${esc(it.label)}</span>${it.key ? `<kbd>${esc(it.key)}</kbd>` : ''}</button>`;
  }).join('');
  host.append(m);
  const r = m.getBoundingClientRect();
  m.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  m.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  m.onclick = (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    const it = items[+b.dataset.i];
    const fn = b.dataset.j != null ? it.row[+b.dataset.j].run : it.run;
    closeMenu();
    fn?.();
  };
  m.onkeydown = (e) => {
    const list = [...m.querySelectorAll('button:not([disabled])')];
    const i = list.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
    }
  };
  setTimeout(() => addEventListener('pointerdown', outside, true));
  m.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
  menuEl = m;
}

let styleClip = null; // style copié d'un élément
/** Actions sur la sélection (menu « … » et clic droit). Sans sélection : actions de la page. */
export function selectionItems(E) {
  const sel = E.selected, l = sel[0];
  if (!l) return pageItems(E);
  const locked = sel.every((x) => x.locked);
  const order = (mode) => () => E.change((d, p) => reorder(p, E.sel, mode));
  const aligns = [['left', 'Gauche', ICONS.alignL], ['center', 'Centre', ICONS.alignC], ['right', 'Droite', ICONS.alignR], ['top', 'Haut', ICONS.up], ['middle', 'Milieu', ICONS.spacing], ['bottom', 'Bas', ICONS.down]];
  return [
    { label: 'Copier', icon: ICONS.copy, key: 'Ctrl+C', run: () => E.copy() },
    { label: 'Coller', icon: ICONS.paste, key: 'Ctrl+V', run: () => E.paste(), disabled: !E.canPaste },
    { label: 'Dupliquer', icon: ICONS.copy, key: 'Ctrl+D', run: () => { const c = E.change((d, p) => duplicateLayers(p, E.sel)); E.select(c.map((x) => x.id)); } },
    { label: 'Supprimer', icon: ICONS.trash, key: 'Suppr', run: () => E.change((d, p) => removeLayers(p, E.sel)) },
    { sep: true },
    sel.length === 1 && canCopyStyle(l) ? { label: 'Copier le style', icon: ICONS.palette, run: () => { styleClip = copyLayerStyle(l); E.toast('Style copié'); } } : null,
    sel.some((x) => styleFits(x, styleClip)) ? { label: 'Coller le style', icon: ICONS.palette, run: () => E.change(() => pasteLayerStyle(sel, styleClip).forEach(fitText)) } : null,
    { sep: true },
    { label: sel.length > 1 ? 'Aligner entre eux' : 'Aligner sur la page', row: aligns.map(([m, n, icon]) => ({ label: n, icon, run: () => E.change((d, p) => align(p, E.sel, m, E.d)) })) },
    { label: 'Premier plan', icon: ICONS.front, key: 'Ctrl+Maj+]', run: order('front') },
    { label: 'Avancer', icon: ICONS.up, key: 'Ctrl+]', run: order('forward') },
    { label: 'Reculer', icon: ICONS.down, key: 'Ctrl+[', run: order('backward') },
    { label: 'Arrière-plan', icon: ICONS.back, key: 'Ctrl+Maj+[', run: order('back') },
    { sep: true },
    sel.length > 1 ? { label: 'Grouper', icon: ICONS.group, key: 'Ctrl+G', run: () => { const g = E.change((d, p) => group(p, E.sel)); if (g) E.select([g.id]); } } : null,
    sel.length === 1 && l.type === 'group' ? { label: 'Dégrouper', icon: ICONS.ungroup, key: 'Ctrl+Maj+G', run: () => { const k = E.change((d, p) => ungroup(p, l.id)); E.select(k.map((x) => x.id)); } } : null,
    { label: locked ? 'Déverrouiller' : 'Verrouiller', icon: locked ? ICONS.unlock : ICONS.lock, run: () => E.change(() => sel.forEach((x) => { x.locked = !locked; })) },
    { label: 'Masquer', icon: ICONS.eyeOff, run: () => { E.change(() => sel.forEach((x) => { x.hidden = true; })); E.select([]); E.toast('Élément masqué : il reste dans Position › Calques'); } },
    sel.length === 1 && l.type === 'text' ? { label: 'Modifier le texte', icon: ICONS.text, key: 'Entrée', run: () => E.startEdit(l) } : null,
    { label: 'Effets', icon: ICONS.effects, run: () => E.openPanel('effects') },
    { label: 'Position et calques', icon: ICONS.position, run: () => E.openPanel('position') },
  ].filter(Boolean);
}
/** Actions de la page (clic droit sur une zone vide). */
export function pageItems(E) {
  const i = E.pageIndex, n = E.d.pages.length;
  return [
    { label: 'Coller', icon: ICONS.paste, key: 'Ctrl+V', run: () => E.paste(), disabled: !E.canPaste },
    { label: 'Tout sélectionner', icon: ICONS.layers, key: 'Ctrl+A', run: () => E.select(E.page.layers.filter((l) => !l.locked && !l.hidden).map((l) => l.id)) },
    { sep: true },
    { label: 'Ajouter une page', icon: ICONS.plus, run: () => { E.change((d) => addPage(d, i)); E.setPage(i + 1); } },
    { label: 'Dupliquer la page', icon: ICONS.copy, run: () => { E.change((d) => duplicatePage(d, i)); E.setPage(i + 1); } },
    { label: 'Supprimer la page', icon: ICONS.trash, disabled: n < 2, run: () => { if (confirm(`Supprimer la page ${i + 1} ?`)) { E.change((d) => removePage(d, i)); E.setPage(Math.min(i, n - 2)); } } },
    { sep: true },
    { label: 'Arrière-plan', icon: ICONS.bg, run: () => E.openPanel('background') },
    { label: 'Notes de la page', icon: ICONS.notes, run: () => E.toggleNotes(true) },
    { label: 'Pages en grille', icon: ICONS.grid, run: () => openGrid(E) },
  ];
}
/** Menu Fichier. */
export function fileItems(E) {
  return [
    { label: 'Créer un nouveau design', icon: ICONS.plus, run: () => E.close({ newDesign: true }) },
    { label: 'Importer des fichiers', icon: ICONS.upload, run: () => E.pickImages() },
    { label: 'Dupliquer ce design', icon: ICONS.copy, run: () => E.duplicateDesign() },
    { sep: true },
    { label: 'Redimensionner', icon: ICONS.resize, run: () => E.openPanel('resize') },
    { label: 'Chercher et remplacer du texte', icon: ICONS.search, key: 'Ctrl+F', run: () => E.openPanel('replace') },
    { label: 'Notes de la page', icon: ICONS.notes, run: () => E.toggleNotes(true) },
    { label: 'Pages en grille', icon: ICONS.grid, run: () => openGrid(E) },
    { label: 'Présenter en plein écran', icon: ICONS.expand, run: () => present(E) },
    { sep: true },
    { label: 'Télécharger', icon: ICONS.download, run: () => E.openPanel('download') },
    { label: 'Animer en vidéo', icon: ICONS.play, run: () => E.openPanel('video') },
    { label: 'Raccourcis clavier', icon: ICONS.keyboard, key: '?', run: () => E.openPanel('shortcuts') },
    { sep: true },
    { label: 'Revenir à l’accueil', icon: ICONS.home, run: () => E.close() },
  ];
}

// ---------- vue des pages en grille ----------
export function openGrid(E) {
  const stage = E.root.querySelector('.st-stage');
  stage.querySelector('.st-gridview')?.remove();
  const box = document.createElement('div');
  box.className = 'st-gridview';
  const draw = () => {
    const ratio = E.d.w / E.d.h;
    box.innerHTML = `<header><h2>${E.d.pages.length} page${E.d.pages.length > 1 ? 's' : ''}</h2><span class="sp-hint">Glisse une page pour la déplacer.</span><span class="st-spacer"></span>
      <button class="st-btn icon" data-g="close" aria-label="Fermer la vue en grille">${ICONS.close}</button></header>
      <div class="st-grid-pages">${E.d.pages.map((p, i) => `<figure draggable="true" data-p="${i}" class="${i === E.pageIndex ? 'on' : ''}">
        <button class="st-grid-pg" data-g="open" data-i="${i}" aria-label="Ouvrir la page ${i + 1}" style="aspect-ratio:${ratio}"><canvas></canvas></button>
        <figcaption><b>${i + 1}</b>${p.notes ? `<span title="${esc(p.notes)}">${ICONS.notes}</span>` : ''}<span class="st-spacer"></span>
        <button data-g="dup" data-i="${i}" aria-label="Dupliquer la page ${i + 1}">${ICONS.copy}</button>
        <button data-g="del" data-i="${i}" aria-label="Supprimer la page ${i + 1}"${E.d.pages.length < 2 ? ' disabled' : ''}>${ICONS.trash}</button></figcaption></figure>`).join('')}
        <button class="st-grid-add" data-g="add" style="aspect-ratio:${ratio}">${ICONS.plus}<span>Ajouter une page</span></button></div>`;
    box.querySelectorAll('canvas').forEach((c, i) => {
      const k = 260 / Math.max(E.d.w, E.d.h);
      c.width = Math.round(E.d.w * k); c.height = Math.round(E.d.h * k);
      renderPage(c.getContext('2d'), E.d, E.d.pages[i], E.images, { scale: k, quality: 'preview' });
    });
  };
  draw();
  box.onclick = (e) => {
    const b = e.target.closest('[data-g]');
    if (!b) return;
    const i = +b.dataset.i, g = b.dataset.g;
    if (g === 'close') return box.remove();
    if (g === 'open') { E.setPage(i); return box.remove(); }
    if (g === 'dup') E.change((d) => duplicatePage(d, i));
    if (g === 'del' && confirm(`Supprimer la page ${i + 1} ?`)) { E.change((d) => removePage(d, i)); E.setPage(Math.min(E.pageIndex, E.d.pages.length - 1)); }
    if (g === 'add') E.change((d) => addPage(d, d.pages.length - 1));
    draw();
  };
  let from = null;
  box.ondragstart = (e) => { from = +e.target.closest('[data-p]')?.dataset.p; e.dataTransfer.effectAllowed = 'move'; };
  box.ondragover = (e) => { if (from != null) e.preventDefault(); };
  box.ondrop = (e) => {
    const to = e.target.closest('[data-p]');
    if (from == null || !to) return;
    e.preventDefault();
    E.change((d) => movePage(d, from, +to.dataset.p));
    E.setPage(+to.dataset.p);
    from = null;
    draw();
  };
  box.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); box.remove(); } };
  stage.append(box);
  box.querySelector('[data-g="close"]').focus();
}

// ---------- présentation plein écran ----------
export function present(E, start = E.pageIndex) {
  const box = document.createElement('div');
  box.className = 'st-present';
  box.tabIndex = -1;
  box.innerHTML = `<canvas></canvas><div class="st-present-bar"><button data-p="prev" aria-label="Page précédente">‹</button><span></span><button data-p="next" aria-label="Page suivante">›</button><button data-p="exit" aria-label="Quitter la présentation">${ICONS.close}</button></div>`;
  document.body.append(box);
  let i = start;
  const show = () => {
    const c = box.querySelector('canvas');
    const k = Math.min(innerWidth / E.d.w, innerHeight / E.d.h) * Math.min(2, devicePixelRatio || 1);
    c.width = Math.round(E.d.w * k); c.height = Math.round(E.d.h * k);
    c.style.width = `${E.d.w * k / Math.min(2, devicePixelRatio || 1)}px`;
    c.style.height = `${E.d.h * k / Math.min(2, devicePixelRatio || 1)}px`;
    renderPage(c.getContext('2d'), E.d, E.d.pages[i], E.images, { scale: k, quality: 'export', placeholders: false });
    box.querySelector('span').textContent = `${i + 1} / ${E.d.pages.length}`;
  };
  const go = (n) => { i = Math.max(0, Math.min(E.d.pages.length - 1, n)); show(); };
  const exit = () => {
    removeEventListener('resize', show);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    box.remove();
  };
  box.onclick = (e) => {
    const p = e.target.closest('[data-p]')?.dataset.p;
    if (p === 'exit') return exit();
    if (p === 'prev') return go(i - 1);
    go(i + 1);
  };
  box.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') exit();
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') go(i + 1);
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(i - 1);
  };
  document.addEventListener('fullscreenchange', function off() {
    if (!document.fullscreenElement) { document.removeEventListener('fullscreenchange', off); if (box.isConnected) exit(); }
  });
  addEventListener('resize', show);
  box.requestFullscreen?.().catch(() => {});
  show();
  box.focus();
}
