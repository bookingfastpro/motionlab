// Barre contextuelle du mode Image : elle change selon la sélection (texte, forme, photo, dessin, QR code, groupe).
import { ICONS } from './icons.js';
import { textHeight, fontOf } from './render.js';
import { removeLayers, duplicateLayers, group, ungroup } from './model.js';
import { chooseFont } from '../fontPicker.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const btn = (act, icon, label, { on = false, text = false, extra = '' } = {}) =>
  `<button class="st-tb${text ? ' txt' : ''}${on ? ' on' : ''}" data-tb="${act}" title="${esc(label)}" aria-label="${esc(label)}" aria-pressed="${on}" ${extra}>${icon}${text ? `<span>${esc(label)}</span>` : ''}</button>`;
const swatch = (act, color, label) => `<button class="st-tb sw" data-tb="${act}" title="${esc(label)}" aria-label="${esc(label)}"><i style="background:${typeof color === 'string' ? color : 'linear-gradient(135deg,#f6d365,#fda085)'}"></i></button>`;
const sep = '<span class="st-sep"></span>';

/** Recalcule la hauteur d'un texte en taille automatique, en gardant son centre. */
export function fitText(l) {
  if (l.type !== 'text' || l.autoSize === false) return;
  const h0 = l.h;
  l.h = textHeight(l);
  l.y -= (l.h - h0) / 2;
}

export function buildToolbar(box, E) {
  const sel = E.selected;
  const l = sel[0];
  let html = '';
  if (E.tool?.kind === 'draw') {
    html = `<span class="st-hint">${ICONS.pen} Dessine sur la page</span>${swatch('draw-color', E.tool.color, 'Couleur du crayon')}
      <label class="st-num">Épaisseur <input type="range" min="2" max="80" value="${E.tool.width}" data-tb-in="draw-width"></label>
      ${['pen', 'marker', 'neon'].map((p) => btn(`pen-${p}`, '', p === 'pen' ? 'Stylo' : p === 'marker' ? 'Surligneur' : 'Néon', { on: E.tool.pen === p, text: true })).join('')}
      ${btn('draw-done', ICONS.close, 'Terminer le dessin', { text: true })}`;
  } else if (!sel.length) {
    const bg = E.page.bg || {};
    html = `${swatch('bg', bg.type === 'gradient' ? bg : bg.color || '#ffffff', 'Couleur d’arrière-plan')}
      <span class="st-hint">Clique sur un élément pour le modifier, ou ajoute du contenu avec les outils à gauche.</span>`;
  } else if (sel.length > 1) {
    html = `<span class="st-hint">${sel.length} éléments</span>${btn('group', ICONS.group, 'Grouper', { text: true })}`;
  } else if (l.type === 'text') {
    html = `<button class="st-tb font" data-tb="font" title="Police" style="font-family:'${esc(l.font)}'">${esc(l.font)}</button>
      <span class="st-size-in"><button data-tb="size-" aria-label="Réduire la taille">−</button><input type="number" min="4" max="2000" value="${Math.round(l.size)}" data-tb-in="size" aria-label="Taille"><button data-tb="size+" aria-label="Augmenter la taille">+</button></span>
      ${swatch('color', l.gradient || l.color, 'Couleur du texte')}
      ${btn('bold', ICONS.bold, 'Gras', { on: (l.weight ?? 400) >= 700 })}${btn('italic', ICONS.italic, 'Italique', { on: l.italic })}
      ${btn('underline', ICONS.underline, 'Souligné', { on: l.underline })}${btn('strike', ICONS.strike, 'Barré', { on: l.strike })}
      ${btn('upper', ICONS.upper, 'Majuscules', { on: l.upper })}
      ${btn('align', l.align === 'left' ? ICONS.alignL : l.align === 'right' ? ICONS.alignR : ICONS.alignC, 'Alignement')}
      ${btn('list', ICONS.list, l.list === 'number' ? 'Liste numérotée' : l.list === 'bullet' ? 'Liste à puces' : 'Liste', { on: l.list !== 'none' })}
      ${btn('spacing', ICONS.spacing, 'Espacement')}${btn('effects', ICONS.effects, 'Effets', { text: true })}`;
  } else if (l.type === 'shape') {
    const line = ['line', 'dashed', 'arrowLine'].includes(l.shape);
    html = `${line ? '' : swatch('fill', l.gradient || l.fill || 'transparent', 'Couleur de remplissage')}
      ${swatch('stroke', l.stroke || 'transparent', 'Couleur du contour')}
      <label class="st-num">Contour <input type="range" min="0" max="${Math.max(40, Math.round(Math.min(l.w, l.h) / 4))}" value="${l.strokeWidth || 0}" data-tb-in="stroke-width"></label>
      ${btn('dash', '', l.dash === 'dash' ? 'Tirets' : l.dash === 'dot' ? 'Points' : 'Plein', { text: true })}
      ${['rect', 'rounded'].includes(l.shape) ? `<label class="st-num">Arrondi <input type="range" min="0" max="50" value="${Math.round((l.radius || 0) * 100)}" data-tb-in="radius"></label>` : ''}
      ${btn('effects', ICONS.effects, 'Effets', { text: true })}`;
  } else if (l.type === 'image') {
    html = `${btn('replace', ICONS.upload, l.media ? 'Remplacer' : 'Ajouter une photo', { text: true })}
      ${l.media ? `${btn('crop', ICONS.crop, 'Recadrer', { text: true })}${btn('filters', ICONS.filter, 'Filtres', { text: true })}${btn('adjust', ICONS.sliders, 'Réglages', { text: true })}` : ''}
      ${btn('mask', ICONS.mask, 'Forme', { text: true })}
      ${l.media ? `${btn('flipX', ICONS.flipH, 'Retourner horizontalement', { on: l.flipX })}${btn('flipY', ICONS.flipV, 'Retourner verticalement', { on: l.flipY })}
      ${btn('effects', ICONS.effects, 'Effets', { text: true })}${btn('cutout', ICONS.cutout, 'Détourer', { text: true })}${btn('ai', ICONS.magic, 'Retouche IA', { text: true })}` : ''}`;
  } else if (l.type === 'draw') {
    html = `${swatch('ink', l.color, 'Couleur du trait')}<label class="st-num">Épaisseur <input type="range" min="1" max="80" value="${l.width}" data-tb-in="ink-width"></label>`;
  } else if (l.type === 'qr') {
    html = `${btn('qr', ICONS.qr, 'Contenu du QR code', { text: true })}${swatch('qr-color', l.color, 'Couleur')}${swatch('qr-bg', l.bg, 'Fond')}`;
  } else if (l.type === 'art') {
    html = `${(l.colors || []).map((c, i) => swatch(`artc-${i}`, c, `Couleur ${i + 1}`)).join('')}${btn('effects', ICONS.effects, 'Effets', { text: true })}`;
  } else if (l.type === 'group') {
    html = btn('ungroup', ICONS.ungroup, 'Dégrouper', { text: true });
  }
  if (sel.length) {
    const locked = sel.every((x) => x.locked);
    html += `<span class="st-spacer"></span>${btn('opacity', ICONS.opacity, 'Transparence')}${btn('position', ICONS.position, 'Position', { text: true })}
      ${btn('lock', locked ? ICONS.lock : ICONS.unlock, locked ? 'Déverrouiller' : 'Verrouiller', { on: locked })}
      ${btn('duplicate', ICONS.copy, 'Dupliquer (Ctrl+D)')}${btn('delete', ICONS.trash, 'Supprimer (Suppr)')}`;
  }
  box.innerHTML = html;
  box.onclick = (e) => onTool(e, E, box);
  box.oninput = (e) => onInput(e, E);
  box.onchange = (e) => { if (e.target.dataset.tbIn === 'size') onInput(e, E, true); };
}

function onInput(e, E, commit = false) {
  const key = e.target.dataset.tbIn;
  if (!key) return;
  const v = +e.target.value;
  const l = E.selected[0];
  if (key === 'draw-width') { E.tool = { ...E.tool, width: v }; return; }
  if (!l) return;
  const apply = (fn) => (commit ? E.change(fn, { chrome: false }) : E.live(fn));
  if (key === 'size' && v >= 4) apply(() => { l.size = v; fitText(l); });
  if (key === 'stroke-width') apply(() => { l.strokeWidth = v; if (v && !l.stroke) l.stroke = '#1b1a22'; });
  if (key === 'radius') apply(() => { l.radius = v / 100; if (l.shape === 'rect' && v) l.shape = 'rounded'; });
  if (key === 'ink-width') apply(() => { l.width = v; });
}

function onTool(e, E, box) {
  const b = e.target.closest('[data-tb]');
  if (!b) return;
  const act = b.dataset.tb;
  const sel = E.selected, l = sel[0];
  const ch = (fn) => E.change(fn);
  const color = (title, get, set, gradient = false) => E.openPanel('color', { title, get, set, gradient });
  switch (act) {
    case 'bg': return E.openPanel('background');
    case 'draw-color': return color('Couleur du crayon', () => E.tool.color, (c) => { E.tool = { ...E.tool, color: c }; E.refresh(); });
    case 'pen-pen': case 'pen-marker': case 'pen-neon': E.tool = { ...E.tool, pen: act.slice(4) }; return E.refresh();
    case 'draw-done': E.tool = null; return E.refresh();
    case 'group': { const g = E.change((d, p) => group(p, E.sel)); return g && E.select([g.id]); }
    case 'ungroup': { const kids = E.change((d, p) => ungroup(p, l.id)); return E.select(kids.map((k) => k.id)); }
    case 'font': return chooseFont({ style: { font: l.font, weight: l.weight, italic: l.italic }, text: l.text }, 'font', l.font, async (f) => {
      await document.fonts?.load(fontOf({ ...l, font: f }, 40)).catch(() => {});
      ch(() => { l.font = f; fitText(l); });
    });
    case 'size-': case 'size+': return ch(() => { l.size = Math.max(4, Math.round(l.size * (act === 'size+' ? 1.1 : 1 / 1.1))); fitText(l); });
    case 'color': return color('Couleur du texte', () => l.gradient || l.color, (c) => E.change(() => { if (typeof c === 'string') { l.color = c; l.gradient = null; } else l.gradient = c; }), true);
    case 'bold': return ch(() => { l.weight = (l.weight ?? 400) >= 700 ? 400 : 800; fitText(l); });
    case 'italic': case 'underline': case 'strike': case 'upper': return ch(() => { l[act] = !l[act]; fitText(l); });
    case 'align': return ch(() => { l.align = { left: 'center', center: 'right', right: 'left' }[l.align] || 'center'; });
    case 'list': return ch(() => { l.list = { none: 'bullet', bullet: 'number', number: 'none' }[l.list || 'none']; if (l.list !== 'none') l.align = 'left'; fitText(l); });
    case 'spacing': return popover(b, box, `<label>Espacement des lettres <input type="range" min="-10" max="80" value="${l.letter || 0}" data-pop="letter"></label>
      <label>Interligne <input type="range" min="70" max="250" value="${Math.round((l.lineHeight || 1.2) * 100)}" data-pop="lineHeight"></label>`, (k, v) => E.live(() => { l[k] = k === 'lineHeight' ? v / 100 : v; fitText(l); }));
    case 'effects': return E.openPanel('effects');
    case 'fill': return color('Remplissage', () => l.gradient || l.fill, (c) => E.change(() => { if (typeof c === 'string') { l.fill = c; l.gradient = null; } else l.gradient = c; }), true);
    case 'stroke': return color('Contour', () => l.stroke, (c) => E.change(() => { l.stroke = c; if (!l.strokeWidth) l.strokeWidth = Math.max(4, Math.round(Math.min(l.w, l.h) / 30)); }));
    case 'dash': return ch(() => { l.dash = { solid: 'dash', dash: 'dot', dot: 'solid' }[l.dash || 'solid']; if (!l.strokeWidth) { l.strokeWidth = 6; l.stroke ??= '#1b1a22'; } });
    case 'replace': return E.pickImages(l);
    case 'crop': return E.openPanel('crop');
    case 'filters': return E.openPanel('filters');
    case 'adjust': return E.openPanel('adjust');
    case 'mask': return E.openPanel('mask');
    case 'flipX': case 'flipY': return ch(() => { l[act] = !l[act]; });
    case 'cutout': return E.openPanel('tools', { run: 'cutout' });
    case 'ai': return E.openPanel('tools');
    case 'ink': return color('Couleur du trait', () => l.color, (c) => E.change(() => { l.color = c; }));
    case 'qr': return E.openPanel('tools', { run: 'qr-edit' });
    case 'qr-color': return color('Couleur du QR code', () => l.color, (c) => E.change(() => { l.color = c; }));
    case 'qr-bg': return color('Fond du QR code', () => l.bg, (c) => E.change(() => { l.bg = c; }));
    default:
      if (act.startsWith('artc-')) {
        const i = +act.slice(5);
        return color(`Couleur ${i + 1}`, () => l.colors[i], (c) => E.change(() => { l.colors = l.colors.map((x, k) => (k === i ? c : x)); }));
      }
      break;
    case 'opacity': return popover(b, box, `<label>Transparence <input type="range" min="0" max="100" value="${Math.round((l.opacity ?? 1) * 100)}" data-pop="opacity"></label>`,
      (k, v) => E.live(() => sel.forEach((x) => { x.opacity = v / 100; })));
    case 'position': return E.openPanel('position');
    case 'lock': { const lock = !sel.every((x) => x.locked); return ch(() => sel.forEach((x) => { x.locked = lock; })); }
    case 'duplicate': { const c = E.change((d, p) => duplicateLayers(p, E.sel)); return E.select(c.map((x) => x.id)); }
    case 'delete': return ch((d, p) => removeLayers(p, E.sel));
  }
}

/** Petite fenêtre de réglages sous un bouton de la barre. */
function popover(anchor, box, html, onValue) {
  document.querySelector('.st-pop')?.remove();
  const pop = document.createElement('div');
  pop.className = 'st-pop';
  pop.innerHTML = html;
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = `${Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.left + r.width / 2 - pop.offsetWidth / 2))}px`;
  pop.style.top = `${r.bottom + 8}px`;
  pop.addEventListener('input', (e) => { const k = e.target.dataset.pop; if (k) onValue(k, +e.target.value); });
  const close = (e) => {
    if (pop.contains(e.target) || e.target === anchor) return;
    pop.remove();
    removeEventListener('pointerdown', close, true);
  };
  setTimeout(() => addEventListener('pointerdown', close, true));
}
