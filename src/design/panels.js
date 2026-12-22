// Panneaux de gauche du mode Image : modèles, éléments, texte, importer, arrière-plan, marque, outils, calques,
// et réglages ouverts depuis la barre contextuelle (couleur, effets, position, recadrage, filtres, masque…).
import { ICONS } from './icons.js';
import { enhanceAdjust } from './style.js';
import {
  SHAPES, shapeLayer, textLayer, imageLayer, qrLayer, addLayer, reorder, align, distribute, moveLayerTo, FORMATS,
  formatOf, resizeDesign, customFormat, documentColors, sizeLabel, replaceColor,
} from './model.js';
import { shapePath, svgPath, MASKS, maskPath } from './shapes.js';
import { fitText } from './toolbar.js';
import { FILTERS } from '../filters.js';
import { LUTS } from '../luts.js';
import { chooseFont } from '../fontPicker.js';
import { exportImage, exportPDF, ensureFonts } from './render.js';
import { deliverFile } from '../native.js';
import { brand, saveBrand } from './brand.js';
import { ART, artLayer, deviceLayers, isDevice } from './art.js';
import { TEXT_STYLES_100, TEXT_CATS } from './textStyles.js';
import { TEXT_FX, applyTextFx, textFxOf, stickyNote, tableGroup, pageNumberLayer, NOTE_COLORS, replaceText, countText } from './extras.js';
import { renderPage as drawPage } from './render.js';
import { PALETTE, GRADIENTS, GRIDS, gridFrames, STYLE_NAMES, TEXT_STYLES, FONT_PAIRS, EMOJIS, hexA, isDark, parseChart, chartLayers } from './presets.js';
export { PALETTE, GRADIENTS, TEXT_STYLES };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export const PANELS = {
  templates: { title: 'Modèles' }, elements: { title: 'Éléments' }, text: { title: 'Texte' }, uploads: { title: 'Importer' },
  background: { title: 'Arrière-plan' }, brand: { title: 'Kit de marque' }, tools: { title: 'Outils et IA' }, layers: { title: 'Calques' },
  color: { title: 'Couleur' }, effects: { title: 'Effets' }, position: { title: 'Position' }, crop: { title: 'Recadrer' },
  filters: { title: 'Filtres' }, adjust: { title: 'Réglages' }, mask: { title: 'Forme de la photo' }, resize: { title: 'Redimensionner' },
  download: { title: 'Télécharger' }, video: { title: 'Animer en vidéo' }, replace: { title: 'Chercher et remplacer' }, shortcuts: { title: 'Raccourcis clavier' },
};
const gradCss = (g) => `linear-gradient(${g.angle ?? 90}deg, ${g.stops.map((s) => `${s.color} ${Math.round(s.at * 100)}%`).join(', ')})`;
const shapeSvg = (name, w = 44, h = 44) => {
  const line = ['line', 'dashed', 'arrowLine'].includes(name);
  const ph = line ? 10 : h;
  return `<svg viewBox="0 0 ${w} ${ph}" width="${w}" height="${ph}"><path d="${svgPath(shapePath(name, w, ph, 0.2))}" ${line ? `fill="none" stroke="currentColor" stroke-width="3"${name === 'dashed' ? ' stroke-dasharray="6 4"' : ''}` : 'fill="currentColor"'}/></svg>`;
};
const range = (label, key, min, max, value, step = 1) => `<label class="sp-range"><span>${label}<b>${Math.round(value * 100) / 100}</b></span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-k="${key}"></label>`;

/** Affiche le panneau `name` dans `body`. */
export function openPanel(name, body, E, opts = {}) {
  const fn = RENDER[name];
  body.onclick = null; body.oninput = null; body.onchange = null;
  if (!fn) { body.innerHTML = ''; return; }
  fn(body, E, opts);
}

const RENDER = {
  // ---------- modèles ----------
  async templates(body, E) {
    body.innerHTML = '<p class="sp-hint">Chargement des modèles…</p>';
    const { TEMPLATES, templatePage } = await import('./templates.js');
    const cats = [...new Set(TEMPLATES.map((t) => t.cat))];
    body.innerHTML = `<input type="search" class="sp-search" placeholder="Rechercher un modèle" aria-label="Rechercher un modèle">
      <p class="sp-hint">Adaptés à ton format (${esc(sizeLabel(E.d))}). Toucher un modèle remplace la page ; Maj + clic l’ajoute en nouvelle page.</p>
      ${cats.map((c) => `<h3>${esc(c)}</h3><div class="sp-tpls">${TEMPLATES.filter((t) => t.cat === c).map((t) => `<button class="sp-tpl" data-tpl="${t.id}" data-q="${esc(`${t.name} ${t.cat} ${t.tags || ''}`.toLowerCase())}" style="aspect-ratio:${E.d.w}/${E.d.h}"><canvas></canvas><span>${esc(t.name)}</span></button>`).join('')}</div>`).join('')}`;
    // vignettes dessinées au fil de l'eau
    const { renderPage } = await import('./render.js');
    const k = 150 / Math.max(E.d.w, E.d.h);
    for (const b of body.querySelectorAll('[data-tpl]')) {
      const t = TEMPLATES.find((x) => x.id === b.dataset.tpl);
      const page = templatePage(t, E.d);
      await ensureFonts({ pages: [page] });
      const c = b.querySelector('canvas');
      c.width = Math.round(E.d.w * k); c.height = Math.round(E.d.h * k);
      renderPage(c.getContext('2d'), E.d, page, E.images, { scale: k, quality: 'preview' });
      await new Promise((r) => setTimeout(r));
    }
    body.oninput = (e) => {
      const q = e.target.value.toLowerCase().trim();
      body.querySelectorAll('[data-tpl]').forEach((b) => { b.hidden = q && !b.dataset.q.includes(q); });
    };
    body.onclick = async (e) => {
      const b = e.target.closest('[data-tpl]');
      if (!b) return;
      const t = TEMPLATES.find((x) => x.id === b.dataset.tpl);
      const page = templatePage(t, E.d);
      await ensureFonts({ pages: [page] });
      if (e.shiftKey || E.page.layers.length && !confirm('Remplacer le contenu de cette page par le modèle ?\n(Annuler pour l’ajouter en nouvelle page)')) {
        E.change((d) => d.pages.splice(E.pageIndex + 1, 0, page));
        E.setPage(E.pageIndex + 1);
      } else E.change((d) => { d.pages[E.pageIndex] = { ...page, id: E.page.id }; });
      E.select([]);
    };
  },

  // ---------- éléments ----------
  elements(body, E) {
    const shapes = Object.keys(SHAPES).filter((s) => !['line', 'dashed', 'arrowLine'].includes(s));
    const emojis = EMOJIS;
    const artCats = [...new Set(Object.values(ART).map((a) => a.cat))];
    const cats = [['shapes', 'Formes', ICONS.shapes, '#22c1c3,#7c5cff'], ['art-1', 'Objets 3D', ICONS.sticker, '#c471f5,#fa71cd'], ['art-2', 'Illustrations', ICONS.palette, '#f6d365,#fd7043'],
      ['art-0', 'Maquettes', ICONS.mockup, '#4facfe,#2b5876'], ['frames', 'Cadres', ICONS.frame, '#43e97b,#38a169'], ['grids', 'Grilles', ICONS.grid, '#f093fb,#a18cd1'],
      ['art-3', 'Décors', ICONS.magic, '#ff9a9e,#ff5757'], ['stickers', 'Autocollants', ICONS.sticker, '#ffd54a,#f59e0b'], ['handy', 'Graphiques et tableaux', ICONS.chart, '#30cfd0,#330867']];
    const recent = recentElements();
    body.innerHTML = `<input type="search" class="sp-search" placeholder="Rechercher un élément" aria-label="Rechercher un élément">
      ${recent.length ? '<h3 data-cat-hide>Utilisés récemment</h3><div class="sp-recent" data-cat-hide></div>' : ''}
      <h3 data-cat-hide>Parcourir les catégories</h3><div class="sp-cats" data-cat-hide>${cats.map(([id, n, ic, g]) => `<button class="sp-cat" data-jump="${id}"><i style="background:linear-gradient(135deg,${g})">${ic}</i>${esc(n)}</button>`).join('')}</div>
      <h3 data-sec="shapes">Formes</h3><div class="sp-grid">${shapes.map((s) => `<button class="sp-el" data-shape="${s}" data-q="${esc(SHAPES[s].toLowerCase())}" title="${esc(SHAPES[s])}">${shapeSvg(s)}</button>`).join('')}</div>
      <h3>Lignes</h3><div class="sp-grid wide">${['line', 'dashed', 'arrowLine'].map((s) => `<button class="sp-el" data-shape="${s}" data-q="ligne trait ${esc(SHAPES[s].toLowerCase())}" title="${esc(SHAPES[s])}">${shapeSvg(s, 80)}</button>`).join('')}</div>
      <h3 data-sec="frames">Cadres photo</h3><p class="sp-hint">Glisse ou dépose une photo dedans : elle s’ajuste toute seule.</p>
      <div class="sp-grid">${Object.keys(MASKS).map((m) => `<button class="sp-el frame" data-frame="${m}" data-q="cadre ${esc(MASKS[m].toLowerCase())}" title="Cadre ${esc(MASKS[m])}">${m === 'none' ? '<svg viewBox="0 0 44 44" width="44" height="44"><rect width="44" height="44" fill="currentColor"/></svg>' : `<svg viewBox="0 0 44 44" width="44" height="44"><path d="${svgPath(maskPath(m, 44, 44, 0.2))}" fill="currentColor"/></svg>`}</button>`).join('')}</div>
      <h3 data-sec="grids">Grilles photo</h3><div class="sp-grid">${GRIDS.map((g, i) => `<button class="sp-el grid" data-grid="${i}" data-q="grille collage ${g.length} photos" title="Grille de ${g.length} photos"><svg viewBox="0 0 44 44" width="44" height="44">${g.map(([x, y, w, h]) => `<rect x="${x * 44 + 1}" y="${y * 44 + 1}" width="${w * 44 - 2}" height="${h * 44 - 2}" rx="2" fill="currentColor"/>`).join('')}</svg></button>`).join('')}</div>
      ${artCats.map((cat, ci) => `<h3 data-sec="art-${ci}">${esc(cat)}</h3>${cat.startsWith('Maquettes') ? '<p class="sp-hint">Dépose une capture ou une photo sur l’écran : elle s’ajuste toute seule.</p>' : ''}
        <div class="sp-grid art">${Object.entries(ART).filter(([, a]) => a.cat === cat).map(([id, a]) => `<button class="sp-el art" data-art="${id}" data-q="${esc(`${a.name} ${cat}`.toLowerCase())}" title="${esc(a.name)}"><canvas width="88" height="88"></canvas></button>`).join('')}</div>`).join('')}
      <h3 data-sec="stickers">Autocollants</h3><div class="sp-grid">${emojis.map((m) => `<button class="sp-el emoji" data-emoji="${m}" data-q="autocollant emoji">${m}</button>`).join('')}</div>
      <h3 data-sec="handy">Pratique</h3><div class="sp-list">
        <button class="sp-row" data-extra="table" data-q="tableau table cases">${ICONS.table}<span><b>Tableau</b><small>3 × 3 cases, en-tête en couleur, textes modifiables</small></span></button>
        <button class="sp-row" data-extra="note" data-q="note autocollante post-it">${ICONS.note}<span><b>Note autocollante</b><small>Un papier coloré où écrire</small></span></button>
        <button class="sp-row" data-extra="pageno" data-q="numéro de page numérotation">${ICONS.hash}<span><b>Numéro de page</b><small>Se met à jour tout seul</small></span></button>
        <button class="sp-row" data-extra="qr" data-q="qr code lien">${ICONS.qr}<span><b>QR code</b><small>Un lien, un Wi-Fi ou un texte à scanner</small></span></button>
        <button class="sp-row" data-extra="chart" data-q="graphique diagramme barres">${ICONS.chart}<span><b>Graphique</b><small>Barres à partir de tes chiffres</small></span></button>
      </div>`;
    const shelf = body.querySelector('.sp-recent');
    recent.forEach((sel) => { const src = body.querySelector(`.sp-grid ${sel}, .sp-list ${sel}`); if (src) shelf.append(src.cloneNode(true)); });
    drawArtPreviews(body);
    body.oninput = (e) => {
      const q = e.target.value.toLowerCase().trim();
      body.querySelectorAll('[data-q]').forEach((b) => { b.hidden = q && !b.dataset.q.includes(q); });
      body.querySelectorAll('[data-cat-hide]').forEach((b) => { b.hidden = !!q; });
    };
    body.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.jump) return body.querySelector(`[data-sec="${b.dataset.jump}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      rememberElement(b);
      if (b.dataset.extra === 'table') { const t = tableGroup(E.d, 3, 3, brand().colors[0] || '#7c5cff'); return E.addLayer(t); }
      if (b.dataset.extra === 'note') return E.addLayer(stickyNote(E.d, NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)]));
      if (b.dataset.extra === 'pageno') return E.addLayer(Object.assign(pageNumberLayer(E.d), { color: isDark(E.page.bg) ? '#ffffff' : '#1b1a22' }));
      if (b.dataset.art) {
        const id = b.dataset.art;
        if (!isDevice(id)) return E.addLayer(artLayer(E.d, id));
        // maquette : corps, écran (cadre photo) et dessus, séparés pour pouvoir changer l'image de l'écran
        const parts = deviceLayers(E.d, id, null, null, imageLayer);
        E.change((d, p) => parts.forEach((l) => addLayer(p, l)));
        return E.select([parts[1].id]);
      }
      if (b.dataset.shape) return E.addLayer(shapeLayer(E.d, b.dataset.shape, { fill: b.dataset.shape.includes('line') ? null : brand().colors[0] || '#7c5cff' }));
      if (b.dataset.frame) {
        const s = Math.round(Math.min(E.d.w, E.d.h) * 0.45);
        return E.addLayer(imageLayer(E.d, null, { w: s, h: s, x: (E.d.w - s) / 2, y: (E.d.h - s) / 2, mask: b.dataset.frame === 'none' ? 'none' : b.dataset.frame, radius: b.dataset.frame === 'rounded' ? 0.15 : 0 }));
      }
      if (b.dataset.grid) {
        const frames = gridFrames(E.d, +b.dataset.grid);
        E.change((d, p) => frames.forEach((f) => addLayer(p, f)));
        return E.select(frames.map((f) => f.id));
      }
      if (b.dataset.emoji) return E.addLayer(fitted(textLayer(E.d, 'title', { text: b.dataset.emoji, font: 'Emoji', size: Math.round(Math.min(E.d.w, E.d.h) * 0.18), w: Math.round(Math.min(E.d.w, E.d.h) * 0.25), name: 'Autocollant', x: E.d.w * 0.375, y: E.d.h * 0.4 })));
      if (b.dataset.extra === 'qr') { const l = E.addLayer(qrLayer(E.d, 'https://')); E.openPanel('tools', { run: 'qr-edit', layer: l.id }); return; }
      if (b.dataset.extra === 'chart') return addChart(E);
    };
  },

  // ---------- texte ----------
  text(body, E) {
    const b = brand();
    const pairs = FONT_PAIRS;
    const styles = [
      ['neon', 'Néon'], ['outline', 'Contour'], ['hollow', 'Creux'], ['shadow', 'Ombre'], ['highlight', 'Surligné'], ['gradient', 'Dégradé'], ['arc', 'En arc'], ['retro', 'Rétro'],
    ];
    body.innerHTML = `<button class="sp-add-text" data-add="body">${ICONS.text}Ajouter une zone de texte</button>
      <h3>Styles de texte par défaut</h3>
      <button class="sp-big" data-add="title"><b style="font-size:24px">Ajouter un titre</b></button>
      <button class="sp-big" data-add="subtitle"><b style="font-size:17px">Ajouter un sous-titre</b></button>
      <button class="sp-big" data-add="body"><span>Ajouter un peu de texte</span></button>
      ${b.titleFont ? `<h3>Ta marque</h3><button class="sp-big" data-brand="1"><b style="font-family:'${esc(b.titleFont)}';font-size:20px">Titre de marque</b></button>` : ''}
      <h3>Combinaisons de polices</h3><div class="sp-pairs">${pairs.map(([t, s, name], i) => `<button class="sp-pair" data-pair="${i}"><b style="font-family:'${esc(t)}'">${esc(name)}</b><small style="font-family:'${esc(s)}'">Texte d’accompagnement</small></button>`).join('')}</div>
      <h3>Texte automatique</h3><div class="sp-list"><button class="sp-row" data-auto="page">${ICONS.hash}<span><b>Numéro de page</b><small>Affiche le numéro de sa page et se met à jour tout seul</small></span></button></div>
      <h3>Effets rapides</h3><div class="sp-styles">${styles.map(([id, name]) => `<button class="sp-style st-${id}" data-style="${id}">${esc(name)}</button>`).join('')}</div>
      <input type="search" class="sp-search" placeholder="Rechercher parmi 100 styles" aria-label="Rechercher un style de texte">
      ${TEXT_CATS.map((cat) => `<h3>${esc(cat)}</h3><div class="sp-tstyles">${TEXT_STYLES_100.filter((t) => t.cat === cat).map((t) => `<button class="sp-ts" data-ts="${t.id}" data-q="${esc(`${t.name} ${cat}`.toLowerCase())}" title="${esc(t.name)}"><canvas width="150" height="100"></canvas><span>${esc(t.name)}</span></button>`).join('')}</div>`).join('')}`;
    drawTextPreviews(body, isDark(E.page.bg));
    body.oninput = (e) => {
      const q = e.target.value.toLowerCase().trim();
      body.querySelectorAll('[data-ts]').forEach((b) => { b.hidden = q && !b.dataset.q.includes(q); });
    };
    Promise.allSettled(pairs.flatMap(([t, s]) => [document.fonts?.load(`800 20px "${t}"`), document.fonts?.load(`400 14px "${s}"`)]));
    body.onclick = async (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const color = isDark(E.page.bg) ? '#ffffff' : '#1b1a22';
      if (btn.dataset.auto) return E.addLayer(Object.assign(pageNumberLayer(E.d), { color }));
      if (btn.dataset.add) return E.addLayer(fitted(textLayer(E.d, btn.dataset.add, { color, font: btn.dataset.add === 'title' ? b.titleFont || 'Montserrat' : b.bodyFont || 'Montserrat' })));
      if (btn.dataset.brand) return E.addLayer(fitted(textLayer(E.d, 'title', { color: b.colors[0] || color, font: b.titleFont })));
      if (btn.dataset.pair) {
        const [t, s] = pairs[+btn.dataset.pair];
        await Promise.allSettled([document.fonts?.load(`800 40px "${t}"`), document.fonts?.load(`400 40px "${s}"`)]);
        const title = fitted(textLayer(E.d, 'title', { font: t, color, text: 'Ton titre ici' }));
        const sub = fitted(textLayer(E.d, 'body', { font: s, color, text: 'Une phrase pour accompagner ton titre', y: title.y + title.h + E.d.h * 0.02 }));
        title.y -= sub.h / 2; sub.y -= sub.h / 2;
        E.change((d, p) => { addLayer(p, title); addLayer(p, sub); });
        return E.select([title.id, sub.id]);
      }
      if (btn.dataset.ts) {
        const st = TEXT_STYLES_100.find((t) => t.id === btn.dataset.ts);
        const layers = st.make(E.d, isDark(E.page.bg));
        await ensureFonts({ pages: [{ layers }] });
        layers.forEach((l) => fitted(l));
        E.change((d, p) => layers.forEach((l) => addLayer(p, l)));
        return E.select(layers.map((l) => l.id));
      }
      if (btn.dataset.style) {
        const l = textLayer(E.d, 'title', { text: 'Style', color });
        Object.assign(l, TEXT_STYLES[btn.dataset.style](color));
        return E.addLayer(fitted(l));
      }
    };
  },

  // ---------- importer ----------
  uploads(body, E) {
    const list = E.media;
    body.innerHTML = `<button class="sp-primary" data-pick="1">${ICONS.upload}<span>Importer des photos</span></button>
      <p class="sp-hint">Ou glisse tes images sur la page, ou colle-les (Ctrl+V). PNG, JPG, WebP, SVG.</p>
      ${list.length ? `<h3>Tes photos</h3><div class="sp-media">${list.map((m) => `<button class="sp-m" data-m="${m.id}" title="${esc(m.name)}"><img alt="" src="${E.images.get(m.id)?.src || ''}"></button>`).join('')}</div>` : ''}`;
    body.onclick = (e) => {
      if (e.target.closest('[data-pick]')) return E.pickImages();
      const m = e.target.closest('[data-m]');
      if (!m) return;
      const media = E.media.find((x) => x.id === m.dataset.m);
      const frame = E.selected[0];
      // un cadre vide sélectionné reçoit la photo ; sinon la photo est ajoutée
      if (frame?.type === 'image' && !frame.media) return E.change(() => { frame.media = media.id; frame.name = media.name; });
      E.addLayer(imageLayer(E.d, media));
    };
  },

  // ---------- arrière-plan ----------
  background(body, E) {
    const bg = E.page.bg || {};
    const patterns = [['', 'Aucun'], ['dots', 'Points'], ['grid', 'Grille'], ['stripes', 'Rayures'], ['checks', 'Damier']];
    body.innerHTML = `<h3>Couleur</h3>${colorGrid(E, true)}
      <h3>Motif</h3><div class="sp-chips">${patterns.map(([id, n]) => `<button class="sp-chip${(bg.pattern || '') === id ? ' on' : ''}" data-pattern="${id}">${n}</button>`).join('')}</div>
      <h3>Photo en arrière-plan</h3>
      ${E.media.length ? `<div class="sp-media">${E.media.map((m) => `<button class="sp-m${bg.media === m.id ? ' on' : ''}" data-bgm="${m.id}"><img alt="" src="${E.images.get(m.id)?.src || ''}"></button>`).join('')}</div>` : '<p class="sp-hint">Importe une photo pour l’utiliser en fond.</p>'}
      ${bg.type === 'image' ? `${range('Flou', 'blur', 0, 60, bg.blur || 0)}${range('Assombrir', 'dim', 0, 90, bg.dim || 0)}<button class="sp-chip" data-bg-none="1">Retirer la photo</button>` : ''}
      <label class="sp-check"><input type="checkbox" data-transparent ${bg.transparent ? 'checked' : ''}> Fond transparent à l’export PNG</label>`;
    bindColorGrid(body, E, (c) => E.change(() => {
      E.page.bg = typeof c === 'string' ? { ...E.page.bg, type: 'color', color: c } : { ...E.page.bg, type: 'gradient', ...c };
      RENDER.background(body, E);
    }));
    const prev = body.onclick;
    body.onclick = (e) => {
      const p = e.target.closest('[data-pattern]');
      if (p) return E.change(() => { E.page.bg = { ...E.page.bg, pattern: p.dataset.pattern || null, patternColor: isDark(E.page.bg) ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.1)' }; RENDER.background(body, E); });
      const m = e.target.closest('[data-bgm]');
      if (m) return E.change(() => { E.page.bg = { ...E.page.bg, type: 'image', media: m.dataset.bgm }; RENDER.background(body, E); });
      if (e.target.closest('[data-bg-none]')) return E.change(() => { E.page.bg = { type: 'color', color: E.page.bg.color || '#ffffff' }; RENDER.background(body, E); });
      prev?.(e);
    };
    body.oninput = (e) => {
      const k = e.target.dataset.k;
      if (k) E.live(() => { E.page.bg[k] = +e.target.value; e.target.previousElementSibling.querySelector('b').textContent = e.target.value; });
    };
    body.onchange = (e) => { if (e.target.matches('[data-transparent]')) E.change(() => { E.page.bg.transparent = e.target.checked; }); };
  },

  // ---------- marque ----------
  brand(body, E) {
    const b = brand();
    body.innerHTML = `<p class="sp-hint">Ta palette, tes polices et ton logo, réutilisables dans tous tes designs et tes vidéos.</p>
      <h3>Couleurs</h3><div class="sp-swatches">${b.colors.map((c, i) => `<button class="sp-sw" style="background:${c}" data-bc="${i}" title="${c} — clic pour l’appliquer, clic droit pour la retirer"></button>`).join('')}
        <label class="sp-sw add" title="Ajouter une couleur">+<input type="color" data-add-color hidden></label></div>
      <h3>Polices</h3>
      <button class="sp-row" data-bf="titleFont"><span><small>Titres</small><b style="font-family:'${esc(b.titleFont || 'Montserrat')}'">${esc(b.titleFont || 'Choisir')}</b></span></button>
      <button class="sp-row" data-bf="bodyFont"><span><small>Texte</small><b style="font-family:'${esc(b.bodyFont || 'Montserrat')}';font-weight:400">${esc(b.bodyFont || 'Choisir')}</b></span></button>
      <h3>Logo</h3>
      ${b.logo ? `<div class="sp-logo"><img alt="Logo" src="${b.logo.data}"><button class="sp-chip" data-logo-add="1">Ajouter à la page</button><button class="sp-chip" data-logo-del="1">Retirer</button></div>`
        : '<label class="sp-primary">Importer mon logo<input type="file" accept="image/*" data-logo hidden></label>'}
      <h3>Appliquer</h3><button class="sp-primary" data-apply="1">${ICONS.brand}<span>Appliquer ma marque à cette page</span></button>
      <p class="sp-hint">Remplace les couleurs principales par ta palette et met tes polices sur les titres et les textes.</p>`;
    body.onclick = async (e) => {
      const c = e.target.closest('[data-bc]');
      if (c) {
        const l = E.selected[0], color = b.colors[+c.dataset.bc];
        if (!l) return E.change(() => { E.page.bg = { ...E.page.bg, type: 'color', color }; });
        return E.change(() => { if (l.type === 'text' || l.type === 'draw' || l.type === 'qr') l.color = color; else if (l.type === 'shape') { l.fill = color; l.gradient = null; } });
      }
      const f = e.target.closest('[data-bf]');
      if (f) return chooseFont({ style: {}, text: 'Ma marque' }, 'font', b[f.dataset.bf], (font) => { saveBrand({ ...brand(), [f.dataset.bf]: font }); RENDER.brand(body, E); });
      if (e.target.closest('[data-logo-add]')) {
        const blob = await (await fetch(b.logo.data)).blob();
        await E.addImageFiles([new File([blob], 'Logo.png', { type: blob.type })]);
        return;
      }
      if (e.target.closest('[data-logo-del]')) { saveBrand({ ...brand(), logo: null }); return RENDER.brand(body, E); }
      if (e.target.closest('[data-apply]')) return applyBrand(E);
    };
    body.oncontextmenu = (e) => {
      const c = e.target.closest('[data-bc]');
      if (!c) return;
      e.preventDefault();
      const colors = brand().colors.filter((_, i) => i !== +c.dataset.bc);
      saveBrand({ ...brand(), colors });
      RENDER.brand(body, E);
    };
    body.onchange = async (e) => {
      if (e.target.matches('[data-add-color]')) { saveBrand({ ...brand(), colors: [...brand().colors, e.target.value] }); RENDER.brand(body, E); }
      if (e.target.matches('[data-logo]') && e.target.files[0]) {
        const data = await readDataUrl(e.target.files[0]);
        saveBrand({ ...brand(), logo: { data } });
        RENDER.brand(body, E);
      }
    };
  },

  // ---------- outils et IA ----------
  async tools(body, E, opts) {
    const { renderTools } = await import('./tools.js');
    renderTools(body, E, opts);
  },

  // ---------- calques ----------
  layers(body, E) {
    const list = [...E.page.layers].reverse();
    const kind = { text: 'text', shape: 'shapes', image: 'bg', draw: 'pen', qr: 'qr', group: 'group' };
    body.innerHTML = list.length ? `<p class="sp-hint">Du premier plan (en haut) à l’arrière-plan. Glisse pour réordonner, double-clic pour renommer.</p>
      <ol class="sp-layers">${list.map((l) => `<li draggable="true" data-l="${l.id}" class="${E.sel.includes(l.id) ? 'on' : ''}${l.hidden ? ' off' : ''}">
        <span class="sp-li-ico">${ICONS[kind[l.type]] || ''}</span><span class="sp-li-name">${esc(l.type === 'text' ? l.text.slice(0, 40) || 'Texte' : l.name)}</span>
        <button data-vis="${l.id}" aria-label="${l.hidden ? 'Afficher' : 'Masquer'}">${l.hidden ? ICONS.eyeOff : ICONS.eye}</button>
        <button data-lock="${l.id}" aria-label="${l.locked ? 'Déverrouiller' : 'Verrouiller'}">${l.locked ? ICONS.lock : ICONS.unlock}</button></li>`).join('')}</ol>`
      : '<p class="sp-hint">Cette page est vide. Ajoute du texte, une forme ou une photo.</p>';
    const byId = (id) => E.page.layers.find((l) => l.id === id);
    body.onclick = (e) => {
      const v = e.target.closest('[data-vis]'), k = e.target.closest('[data-lock]');
      if (v) return E.change(() => { const l = byId(v.dataset.vis); l.hidden = !l.hidden; });
      if (k) return E.change(() => { const l = byId(k.dataset.lock); l.locked = !l.locked; });
      const li = e.target.closest('[data-l]');
      if (li) E.select(e.shiftKey ? [...new Set([...E.sel, li.dataset.l])] : [li.dataset.l]);
    };
    body.ondblclick = (e) => {
      const li = e.target.closest('[data-l]');
      const l = li && byId(li.dataset.l);
      if (!l || l.type === 'text') return;
      const name = prompt('Nom du calque :', l.name);
      if (name?.trim()) E.change(() => { l.name = name.trim(); });
    };
    let dragId = null;
    body.ondragstart = (e) => { dragId = e.target.closest('[data-l]')?.dataset.l; e.dataTransfer.effectAllowed = 'move'; };
    body.ondragover = (e) => { if (dragId) e.preventDefault(); };
    body.ondrop = (e) => {
      const li = e.target.closest('[data-l]');
      if (!dragId || !li || li.dataset.l === dragId) return;
      e.preventDefault();
      const target = E.page.layers.findIndex((l) => l.id === li.dataset.l);
      E.change((d, p) => moveLayerTo(p, dragId, target));
      dragId = null;
    };
  },

  // ---------- couleur ----------
  color(body, E, opts) {
    body.innerHTML = `<h3>${esc(opts.title || 'Couleur')}</h3>${colorGrid(E, !!opts.gradient, opts.get?.())}`;
    bindColorGrid(body, E, (c) => { opts.set(c); RENDER.color(body, E, opts); });
  },

  // ---------- effets ----------
  effects(body, E) {
    const l = E.selected[0];
    if (!l) { body.innerHTML = '<p class="sp-hint">Sélectionne un élément.</p>'; return; }
    const sh = l.shadow;
    const blends = [['', 'Normal'], ['multiply', 'Produit'], ['screen', 'Superposition claire'], ['overlay', 'Incrustation'], ['soft-light', 'Lumière douce'], ['difference', 'Différence'], ['color', 'Couleur'], ['luminosity', 'Luminosité']];
    let html = '';
    if (l.type === 'text') {
      const cur = textFxOf(l);
      html += `<h3>Style</h3><div class="sp-fx">${TEXT_FX.map((f) => `<button data-fx="${f.id}" class="${f.id === cur ? 'on' : ''}" aria-pressed="${f.id === cur}"><canvas width="200" height="140"></canvas>${esc(f.name)}</button>`).join('')}</div>
        ${l.effect ? `${range('Intensité', 'fx-depth', 0, 30, l.effect.depth ?? 8)}<button class="sp-chip" data-color="fx">Couleur de l’effet</button>` : ''}
        <h3>Contour</h3>${range('Épaisseur', 'stroke', 0, 30, l.stroke?.width || 0)}<button class="sp-chip" data-color="stroke">Couleur du contour</button>
        <label class="sp-check"><input type="checkbox" data-hollow ${l.stroke?.hollow ? 'checked' : ''}> Lettres creuses</label>
        <h3>Surlignage</h3><label class="sp-check"><input type="checkbox" data-hl ${l.highlight ? 'checked' : ''}> Bandeau derrière le texte</label>${l.highlight ? '<button class="sp-chip" data-color="highlight">Couleur du bandeau</button>' : ''}
        <h3>Courbe</h3>${range('Arc', 'curve', -100, 100, l.curve || 0)}`;
    }
    if (l.type === 'image') {
      html += `<h3>Bordure</h3>${range('Épaisseur', 'border', 0, Math.round(Math.min(l.w, l.h) / 8), l.stroke?.width || 0)}<button class="sp-chip" data-color="border">Couleur de la bordure</button>
        <h3>Fondu</h3>${range('Fondu vers le bas', 'fade', 0, 100, l.fade ? Math.round((1 - l.fade.from) * 100) : 0)}`;
    }
    html += `<h3>Ombre</h3><label class="sp-check"><input type="checkbox" data-shadow ${sh ? 'checked' : ''}> Ombre portée</label>
      ${sh ? `${range('Flou', 'sh-blur', 0, 100, sh.blur ?? 12)}${range('Décalage', 'sh-y', -60, 60, sh.y ?? 6)}${range('Opacité', 'sh-a', 0, 100, sh.alpha ?? 45)}<button class="sp-chip" data-color="shadow">Couleur de l’ombre</button>` : ''}
      <h3>Mélange</h3><select class="sp-select" data-blend>${blends.map(([v, n]) => `<option value="${v}" ${(l.blend || '') === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    body.innerHTML = html;
    if (l.type === 'text') drawFxPreviews(body, l);
    const again = () => RENDER.effects(body, E);
    body.onclick = (e) => {
      const fx = e.target.closest('[data-fx]');
      if (fx) return E.change(() => applyTextFx(l, fx.dataset.fx)), again();
      const s = e.target.closest('[data-style]');
      if (s) return E.change(() => { Object.assign(l, s.dataset.style === 'none' ? { stroke: null, shadow: null, highlight: null, curve: 0, gradient: null } : TEXT_STYLES[s.dataset.style](l.color)); fitText(l); }), again();
      const c = e.target.closest('[data-color]');
      if (!c) return;
      const k = c.dataset.color;
      const get = { stroke: () => l.stroke?.color, highlight: () => l.highlight?.color, border: () => l.stroke?.color, shadow: () => sh?.color, fx: () => l.effect?.color }[k];
      E.openPanel('color', { title: c.textContent, get, set: (col) => E.change(() => {
        if (k === 'stroke' || k === 'border') l.stroke = { width: l.stroke?.width || 4, ...l.stroke, color: col };
        if (k === 'highlight') l.highlight = { ...l.highlight, color: col };
        if (k === 'fx') l.effect = { ...l.effect, color: col };
        if (k === 'shadow') l.shadow = { ...l.shadow, color: hexA(col, (l.shadow.alpha ?? 45) / 100), base: col };
      }) });
    };
    body.oninput = (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      const v = +e.target.value;
      e.target.previousElementSibling.querySelector('b').textContent = v;
      E.live(() => {
        if (k === 'stroke') l.stroke = v ? { color: '#000000', ...l.stroke, width: v } : (l.stroke?.hollow ? l.stroke : null);
        if (k === 'border') l.stroke = v ? { color: '#ffffff', ...l.stroke, width: v } : null;
        if (k === 'curve') l.curve = v;
        if (k === 'fx-depth' && l.effect) { l.effect = { ...l.effect, depth: v }; fitText(l); }
        if (k === 'fade') l.fade = v ? { angle: 180, from: 1 - v / 100 } : null;
        if (k === 'sh-blur') l.shadow.blur = v;
        if (k === 'sh-y') { l.shadow.y = v; l.shadow.x = v / 3; }
        if (k === 'sh-a') { l.shadow.alpha = v; l.shadow.color = hexA(l.shadow.base || '#000000', v / 100); }
      });
    };
    body.onchange = (e) => {
      if (e.target.matches('[data-hollow]')) E.change(() => { l.stroke = { width: Math.max(2, l.stroke?.width || 2), color: l.stroke?.color || l.color, hollow: e.target.checked }; }), again();
      if (e.target.matches('[data-hl]')) E.change(() => { l.highlight = e.target.checked ? { color: '#ffd54a' } : null; fitText(l); }), again();
      if (e.target.matches('[data-shadow]')) E.change(() => { l.shadow = e.target.checked ? { color: 'rgba(0,0,0,.45)', base: '#000000', alpha: 45, blur: 18, x: 2, y: 8 } : null; }), again();
      if (e.target.matches('[data-blend]')) E.change(() => { l.blend = e.target.value || null; });
    };
  },

  // ---------- position : organiser et calques ----------
  position(body, E) {
    const sel = E.selected, l = sel[0];
    const r = (v) => Math.round(v);
    const tabs = `<div class="sp-tabs" role="tablist"><button role="tab" data-tab="arrange" class="${posTab === 'arrange' ? 'on' : ''}" aria-selected="${posTab === 'arrange'}">Organiser</button><button role="tab" data-tab="layers" class="${posTab === 'layers' ? 'on' : ''}" aria-selected="${posTab === 'layers'}">Calques</button></div>`;
    if (posTab === 'layers') {
      body.innerHTML = `${tabs}<div class="sp-layers-tab"></div>`;
      RENDER.layers(body.querySelector('.sp-layers-tab'), E);
      body.querySelector('.sp-tabs').onclick = (e) => { const t = e.target.closest('[data-tab]'); if (t) { posTab = t.dataset.tab; RENDER.position(body, E); } };
      return;
    }
    if (!l) { body.innerHTML = `${tabs}<p class="sp-hint">Sélectionne un élément pour l’organiser, ou ouvre l’onglet Calques.</p>`; }
    else body.innerHTML = `${tabs}<h3>Ordre</h3><div class="sp-two">
        <button class="sp-chip" data-order="forward">${ICONS.up} Avancer</button><button class="sp-chip" data-order="backward">${ICONS.down} Reculer</button>
        <button class="sp-chip" data-order="front">${ICONS.front} Premier plan</button><button class="sp-chip" data-order="back">${ICONS.back} Arrière-plan</button></div>
      <h3>Aligner ${sel.length > 1 ? 'entre eux' : 'sur la page'}</h3><div class="sp-two three">
        ${[['top', 'Haut'], ['left', 'Gauche'], ['middle', 'Milieu'], ['center', 'Centre'], ['bottom', 'Bas'], ['right', 'Droite']].map(([m, n]) => `<button class="sp-chip" data-align="${m}">${n}</button>`).join('')}</div>
      ${sel.length > 2 ? `<h3>Répartir</h3><div class="sp-two"><button class="sp-chip" data-dist="x">Horizontalement</button><button class="sp-chip" data-dist="y">Verticalement</button></div>` : ''}
      ${sel.length === 1 ? `<h3>Avancé</h3><div class="sp-fields">
        <label>Largeur<input type="number" data-f="w" value="${r(l.w)}" min="4"></label><label>Hauteur<input type="number" data-f="h" value="${r(l.h)}" min="4"></label>
        <label class="sp-check"><input type="checkbox" data-ratio ${lockRatio ? 'checked' : ''}> Garder les proportions</label>
        <label>X<input type="number" data-f="x" value="${r(l.x)}"></label><label>Y<input type="number" data-f="y" value="${r(l.y)}"></label>
        <label>Rotation<input type="number" data-f="rot" value="${r(l.rot || 0)}"></label></div>` : ''}`;
    body.onclick = (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { posTab = t.dataset.tab; return RENDER.position(body, E); }
      const o = e.target.closest('[data-order]'), a = e.target.closest('[data-align]'), d = e.target.closest('[data-dist]');
      if (o) E.change((dd, p) => reorder(p, E.sel, o.dataset.order));
      if (a) E.change((dd, p) => align(p, E.sel, a.dataset.align, E.d));
      if (d) E.change((dd, p) => distribute(p, E.sel, d.dataset.dist));
      if (o || a || d) RENDER.position(body, E);
    };
    body.onchange = (e) => {
      if (e.target.matches('[data-ratio]')) { lockRatio = e.target.checked; return; }
      const f = e.target.dataset.f;
      if (!f || !l) return;
      const v = +e.target.value;
      E.change(() => {
        if (f === 'w' || f === 'h') {
          const k = Math.max(4, v) / l[f];
          if (lockRatio) {
            const cx = l.x + l.w / 2, cy = l.y + l.h / 2;
            l.w *= k; l.h *= k;
            if (l.type === 'text') l.size *= k;
            if (l.type === 'group') { l.ow ??= l.w / k; l.oh ??= l.h / k; }
            l.x = cx - l.w / 2; l.y = cy - l.h / 2;
          } else if (l.type === 'text' && f === 'h') { l.size *= k; fitText(l); }
          else l[f] = Math.max(4, v);
          fitText(l);
        } else l[f] = f === 'rot' ? ((v % 360) + 360) % 360 : v;
      });
      RENDER.position(body, E);
    };
  },

  // ---------- chercher et remplacer ----------
  replace(body, E) {
    body.innerHTML = `<p class="sp-hint">Dans tous les textes du design, sur toutes les pages.</p>
      <div class="sp-fields one"><label>Chercher<input type="search" data-find autocomplete="off"></label><label>Remplacer par<input data-repl autocomplete="off"></label></div>
      <p class="sp-hint" data-count></p><button class="sp-primary" data-go>Tout remplacer</button>`;
    const find = body.querySelector('[data-find]'), out = body.querySelector('[data-count]');
    const count = () => { const n = countText(E.d, find.value); out.textContent = find.value ? `${n} résultat${n > 1 ? 's' : ''}` : ''; };
    body.oninput = count;
    body.onclick = (e) => {
      if (!e.target.closest('[data-go]') || !find.value) return;
      let n = 0;
      E.change((d) => { n = replaceText(d, find.value, body.querySelector('[data-repl]').value); });
      E.toast(n ? `${n} remplacement${n > 1 ? 's' : ''}` : 'Aucun texte trouvé');
      count();
    };
    find.focus();
  },

  // ---------- raccourcis ----------
  shortcuts(body) {
    const keys = [['Annuler / Rétablir', 'Ctrl+Z · Ctrl+Y'], ['Copier / Coller / Couper', 'Ctrl+C · Ctrl+V · Ctrl+X'], ['Dupliquer', 'Ctrl+D'], ['Supprimer', 'Suppr'],
      ['Tout sélectionner', 'Ctrl+A'], ['Grouper / Dégrouper', 'Ctrl+G · Ctrl+Maj+G'], ['Avancer / Reculer', 'Ctrl+] · Ctrl+['], ['Premier plan / Arrière-plan', 'Ctrl+Maj+] · Ctrl+Maj+['],
      ['Déplacer de 1 px / 10 px', 'Flèches · Maj+Flèches'], ['Modifier le texte', 'Entrée ou double-clic'], ['Chercher et remplacer', 'Ctrl+F'], ['Zoomer', 'Ctrl+molette'],
      ['Sélection multiple', 'Maj+clic'], ['Menu de l’élément', 'Clic droit'], ['Désélectionner', 'Échap'], ['Cette aide', '?']];
    body.innerHTML = `<div class="sp-keys">${keys.map(([a, k]) => `<span>${esc(a)}</span><kbd>${esc(k)}</kbd>`).join('')}</div>`;
  },

  // ---------- photos : recadrer, filtres, réglages, forme ----------
  crop(body, E) {
    const l = E.selected[0];
    if (l?.type !== 'image' || !l.media) { body.innerHTML = '<p class="sp-hint">Sélectionne une photo.</p>'; return; }
    const m = E.media.find((x) => x.id === l.media);
    const c = l.crop || { x: 0, y: 0, w: 1, h: 1 };
    const zoom = Math.round(100 / Math.max(c.w, c.h) * Math.min(1, 1)) / 100;
    const ratios = [['free', 'Original'], ['1', '1:1'], ['0.8', '4:5'], ['1.7778', '16:9'], ['0.5625', '9:16'], ['1.5', '3:2']];
    body.innerHTML = `<h3>Proportions</h3><div class="sp-chips">${ratios.map(([v, n]) => `<button class="sp-chip" data-ratio="${v}">${n}</button>`).join('')}</div>
      ${range('Zoom', 'zoom', 1, 5, Math.max(1, zoom), 0.01)}
      ${range('Cadrage horizontal', 'cx', 0, 100, Math.round((c.x + c.w / 2) * 100))}
      ${range('Cadrage vertical', 'cy', 0, 100, Math.round((c.y + c.h / 2) * 100))}
      <button class="sp-chip" data-reset="1">Réinitialiser</button>`;
    // cadre : la zone de la photo visible garde les proportions du calque
    const fitCrop = (z, cx, cy) => {
      const r = (m.w / m.h) / (l.w / l.h);
      let w = r > 1 ? 1 / r : 1, h = r > 1 ? 1 : r;
      w /= z; h /= z;
      l.crop = { w, h, x: Math.max(0, Math.min(1 - w, cx - w / 2)), y: Math.max(0, Math.min(1 - h, cy - h / 2)) };
    };
    const vals = () => Object.fromEntries([...body.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, +i.value]));
    body.oninput = (e) => {
      if (!e.target.dataset.k) return;
      e.target.previousElementSibling.querySelector('b').textContent = e.target.value;
      const v = vals();
      E.live(() => fitCrop(v.zoom, v.cx / 100, v.cy / 100));
    };
    body.onclick = (e) => {
      const r = e.target.closest('[data-ratio]');
      if (r) return E.change(() => {
        const cx = l.x + l.w / 2, cy = l.y + l.h / 2;
        const ratio = r.dataset.ratio === 'free' ? m.w / m.h : +r.dataset.ratio;
        const area = l.w * l.h;
        l.w = Math.sqrt(area * ratio); l.h = l.w / ratio; l.x = cx - l.w / 2; l.y = cy - l.h / 2;
        fitCrop(1, 0.5, 0.5);
      }), RENDER.crop(body, E);
      if (e.target.closest('[data-reset]')) E.change(() => fitCrop(1, 0.5, 0.5)), RENDER.crop(body, E);
    };
  },
  filters(body, E) {
    const l = E.selected[0];
    if (l?.type !== 'image' || !l.media) { body.innerHTML = '<p class="sp-hint">Sélectionne une photo.</p>'; return; }
    const cats = [...new Set(FILTERS.map((f) => f.cat))];
    const lutCats = [...new Set(LUTS.map((f) => f.cat))];
    body.innerHTML = `${l.filter ? range('Intensité du filtre', 'amount', 0, 100, l.filter.amount ?? 100) : ''}
      ${l.lut ? range('Intensité de la LUT', 'lut', 0, 100, l.lut.amount ?? 100) : ''}
      <button class="sp-chip" data-f="">Aucun filtre</button>
      ${cats.map((c) => `<h3>${esc(c)}</h3><div class="sp-filters">${FILTERS.filter((f) => f.cat === c).map((f) => `<button class="sp-filter${l.filter?.id === f.id ? ' on' : ''}" data-f="${f.id}"><canvas width="76" height="76"></canvas><span>${esc(f.name)}</span></button>`).join('')}</div>`).join('')}
      <h3>LUT cinéma</h3><button class="sp-chip" data-lut="">Aucune LUT</button>
      ${lutCats.map((c) => `<h4>${esc(c)}</h4><div class="sp-chips">${LUTS.filter((f) => f.cat === c).map((f) => `<button class="sp-chip${l.lut?.id === f.id ? ' on' : ''}" data-lut="${f.id}">${esc(f.name)}</button>`).join('')}</div>`).join('')}`;
    // aperçus des filtres sur la photo
    (async () => {
      const { drawLayer } = await import('./render.js');
      const img = E.images.get(l.media);
      if (!img) return;
      for (const cv of body.querySelectorAll('.sp-filter canvas')) {
        const id = cv.closest('[data-f]').dataset.f;
        const tiny = { ...l, x: 0, y: 0, w: 76, h: 76, rot: 0, opacity: 1, mask: 'none', radius: 0, shadow: null, stroke: null, fade: null, warp: null, filter: { id, amount: 100 }, lut: null, crop: { x: 0, y: 0, w: 1, h: 1 } };
        drawLayer(cv.getContext('2d'), tiny, E.images, { quality: 'preview' });
        await new Promise((r) => setTimeout(r));
      }
    })();
    body.onclick = (e) => {
      const f = e.target.closest('[data-f]'), lut = e.target.closest('[data-lut]');
      if (f) E.change(() => { l.filter = f.dataset.f ? { id: f.dataset.f, amount: l.filter?.amount ?? 100 } : null; });
      if (lut) E.change(() => { l.lut = lut.dataset.lut ? { id: lut.dataset.lut, amount: 100 } : null; });
      if (f || lut) RENDER.filters(body, E);
    };
    body.oninput = (e) => {
      const k = e.target.dataset.k;
      e.target.previousElementSibling.querySelector('b').textContent = e.target.value;
      if (k === 'amount') E.live(() => { l.filter = { ...l.filter, amount: +e.target.value }; });
      if (k === 'lut') E.live(() => { l.lut = { ...l.lut, amount: +e.target.value }; });
    };
  },
  adjust(body, E) {
    const l = E.selected[0];
    if (l?.type !== 'image' || !l.media) { body.innerHTML = '<p class="sp-hint">Sélectionne une photo.</p>'; return; }
    const a = l.adjust || {};
    const rows = [['brightness', 'Luminosité'], ['contrast', 'Contraste'], ['saturation', 'Saturation'], ['temperature', 'Température'], ['tint', 'Teinte (vert ↔ magenta)'],
      ['hue', 'Couleurs'], ['sharpen', 'Netteté'], ['clarity', 'Clarté'], ['vignette', 'Vignette'], ['fade', 'Délavé'], ['grain', 'Grain'], ['sepia', 'Sépia'], ['blur', 'Flou']];
    body.innerHTML = '<button class="sp-primary" data-auto="1">Amélioration auto</button>' + rows.map(([k, n]) => range(n, k, ['sharpen', 'clarity', 'vignette', 'fade', 'grain', 'sepia', 'blur'].includes(k) ? 0 : -100, 100, a[k] || 0)).join('')
      + '<button class="sp-chip" data-reset="1">Réinitialiser les réglages</button>';
    body.oninput = (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      e.target.previousElementSibling.querySelector('b').textContent = e.target.value;
      E.live(() => { l.adjust = { ...l.adjust, [k]: +e.target.value }; });
    };
    body.onclick = (e) => {
      if (e.target.closest('[data-auto]')) {
        const img = E.images.get(l.media);
        if (!img) return;
        const k = 200 / Math.max(img.width, img.height), cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
        const g = cv.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, cv.width, cv.height);
        const { data } = g.getImageData(0, 0, cv.width, cv.height);
        E.change(() => { l.adjust = enhanceAdjust(data, l.adjust || {}); });
        RENDER.adjust(body, E);
        return;
      }
      if (e.target.closest('[data-reset]')) { E.change(() => { l.adjust = {}; }); RENDER.adjust(body, E); }
    };
  },
  mask(body, E) {
    const l = E.selected[0];
    if (l?.type !== 'image') { body.innerHTML = '<p class="sp-hint">Sélectionne une photo ou un cadre.</p>'; return; }
    body.innerHTML = `<div class="sp-grid">${Object.entries(MASKS).map(([m, n]) => `<button class="sp-el${(l.mask || 'none') === m ? ' on' : ''}" data-mask="${m}" title="${esc(n)}">${m === 'none' ? '<svg viewBox="0 0 44 44" width="40" height="40"><rect width="44" height="44" fill="currentColor"/></svg>' : `<svg viewBox="0 0 44 44" width="40" height="40"><path d="${svgPath(maskPath(m, 44, 44, 0.2))}" fill="currentColor"/></svg>`}</button>`).join('')}</div>
      ${(l.mask || 'none') === 'none' || l.mask === 'rounded' ? range('Coins arrondis', 'radius', 0, 50, Math.round((l.radius || 0) * 100)) : ''}`;
    body.onclick = (e) => {
      const m = e.target.closest('[data-mask]');
      if (!m) return;
      E.change(() => {
        l.mask = m.dataset.mask;
        if (['ellipse', 'heart', 'star', 'hexagon', 'diamond', 'triangle', 'blob'].includes(l.mask) && Math.abs(l.w - l.h) > 1) {
          // forme régulière : le cadre devient carré, la photo est recadrée au centre
          const s = Math.min(l.w, l.h), cx = l.x + l.w / 2, cy = l.y + l.h / 2;
          l.w = s; l.h = s; l.x = cx - s / 2; l.y = cy - s / 2;
          const media = E.media.find((x) => x.id === l.media);
          if (media) { const r = media.w / media.h; l.crop = r > 1 ? { x: (1 - 1 / r) / 2, y: 0, w: 1 / r, h: 1 } : { x: 0, y: (1 - r) / 2, w: 1, h: r }; }
        }
      });
      RENDER.mask(body, E);
    };
    body.oninput = (e) => {
      if (e.target.dataset.k !== 'radius') return;
      e.target.previousElementSibling.querySelector('b').textContent = e.target.value;
      E.live(() => { l.radius = +e.target.value / 100; if (l.mask === 'none' && l.radius) l.mask = 'none'; });
    };
  },

  // ---------- redimensionner ----------
  resize(body, E) {
    const cats = [...new Set(FORMATS.map((f) => f.cat))];
    body.innerHTML = `<p class="sp-hint">Format actuel : ${esc(sizeLabel(E.d))}. Les éléments sont replacés automatiquement.</p>
      ${cats.map((c) => `<h3>${esc(c)}</h3><div class="sp-formats">${FORMATS.filter((f) => f.cat === c).map((f) => `<label class="sp-fmt"><input type="radio" name="fmt" value="${f.id}" ${E.d.format === f.id ? 'checked' : ''}><i style="aspect-ratio:${f.w}/${f.h}"></i><span><b>${esc(f.name)}</b><small>${esc(sizeLabel({ ...f, dpi: 300, unit: f.unit || 'px' }))}</small></span></label>`).join('')}</div>`).join('')}
      <h3>Taille personnalisée</h3><div class="sp-fields"><label>Largeur<input type="number" data-cw value="${E.d.w}"></label><label>Hauteur<input type="number" data-ch value="${E.d.h}"></label>
        <label>Unité<select data-cu><option value="px">px</option><option value="mm">mm</option><option value="cm">cm</option></select></label></div>
      <label class="sp-check"><input type="radio" name="fmt" value="custom"> Utiliser la taille personnalisée</label>
      <div class="sp-two"><button class="sp-primary" data-do="copy">Copier et redimensionner</button><button class="sp-chip" data-do="here">Redimensionner ce design</button></div>`;
    body.onclick = async (e) => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      const v = body.querySelector('input[name="fmt"]:checked')?.value;
      let f;
      try { f = v === 'custom' ? customFormat(+body.querySelector('[data-cw]').value, +body.querySelector('[data-ch]').value, body.querySelector('[data-cu]').value) : formatOf(v); }
      catch (err) { return E.toast(err.message, 'error'); }
      if (!f) return E.toast('Choisis un format.', 'error');
      const next = resizeDesign(E.d, f);
      if (b.dataset.do === 'here') { E.replaceDesign(next); E.toast(`Design redimensionné : ${f.name}`); return; }
      const { saveDesign, newDesignId } = await import('./store.js');
      const { openStudio } = await import('./editor.js');
      const rec = { id: newDesignId(), name: `${E.rec.name} · ${f.name}` };
      await E.saveNow();
      await saveDesign(rec, next);
      const onClose = E.onCloseHook;
      await openStudio(rec.id, { onClose });
      E.toast('Copie redimensionnée ouverte');
    };
  },

  // ---------- télécharger ----------
  download(body, E) {
    const multi = E.d.pages.length > 1;
    body.innerHTML = `<h3>Type de fichier</h3><div class="sp-formats">
        ${[['png', 'PNG', 'Haute qualité, idéal pour le web'], ['jpg', 'JPG', 'Fichier léger, idéal pour partager'], ['png-t', 'PNG transparent', 'Sans fond, pour un logo ou un autocollant'], ['pdf', 'PDF', E.d.unit === 'mm' ? 'Pour l’impression, à la taille réelle' : 'Document, toutes les pages']]
          .map(([v, n, h], i) => `<label class="sp-fmt"><input type="radio" name="dl" value="${v}" ${i === 0 ? 'checked' : ''}><span><b>${n}</b><small>${h}</small></span></label>`).join('')}</div>
      <h3>Taille</h3><div class="sp-chips">${[1, 2, 3].map((k) => `<label class="sp-chip"><input type="radio" name="sc" value="${k}" ${k === 1 ? 'checked' : ''}> ×${k} · ${Math.round(E.d.w * k)} × ${Math.round(E.d.h * k)}</label>`).join('')}</div>
      ${range('Qualité JPG', 'q', 50, 100, 92)}
      ${multi ? `<h3>Pages</h3><label class="sp-check"><input type="radio" name="pg" value="all" checked> Toutes les pages (${E.d.pages.length})</label><label class="sp-check"><input type="radio" name="pg" value="one"> Page actuelle seulement</label>` : ''}
      <button class="sp-primary" data-go="1">${ICONS.download}<span>Télécharger</span></button><p class="sp-hint" data-status></p>`;
    body.oninput = (e) => { if (e.target.dataset.k) e.target.previousElementSibling.querySelector('b').textContent = e.target.value; };
    body.onclick = async (e) => {
      if (!e.target.closest('[data-go]')) return;
      const type = body.querySelector('[name="dl"]:checked').value;
      const scale = +body.querySelector('[name="sc"]:checked').value;
      const quality = +body.querySelector('[data-k="q"]').value / 100;
      const pages = multi && body.querySelector('[name="pg"]:checked').value === 'one' ? [E.page] : E.d.pages;
      const status = body.querySelector('[data-status]');
      const base = (E.rec.name || 'design').replace(/[\\/:*?"<>|]/g, '_');
      status.textContent = 'Préparation…';
      try {
        await ensureFonts(E.d);
        if (type === 'pdf') {
          const pdf = await exportPDF({ ...E.d, pages }, E.images, { scale, quality });
          await deliverFile(pdf, `${base}.pdf`);
        } else {
          for (const [i, p] of pages.entries()) {
            const blob = await exportImage(E.d, p, E.images, { format: type === 'jpg' ? 'jpg' : 'png', scale, quality, transparent: type === 'png-t' });
            await deliverFile(blob, `${base}${pages.length > 1 ? `-${i + 1}` : ''}.${type === 'jpg' ? 'jpg' : 'png'}`);
          }
        }
        status.textContent = 'Téléchargé.';
      } catch (err) {
        status.textContent = err.name === 'AbortError' ? 'Annulé.' : `Erreur : ${err.message}`;
      }
    };
  },

  // ---------- passage en vidéo ----------
  async video(body, E) {
    const { renderVideoPanel } = await import('./toVideo.js');
    renderVideoPanel(body, E);
  },
};

// ---------- utilitaires ----------
function fitted(l) { fitText(l); return l; }
const readDataUrl = (file) => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(file); });

/** Grille de couleurs : du document, de la marque, palette, dégradés, couleur libre et pipette. */
function colorGrid(E, gradients = false, current = null) {
  const doc = documentColors(E.d), b = brand().colors;
  const cur = typeof current === 'string' ? current : '#000000';
  return `${doc.length ? `<h4>Couleurs du document</h4><div class="sp-swatches">${doc.map((c) => `<button class="sp-sw${c === cur ? ' on' : ''}" style="background:${c}" data-c="${c}" title="${c}"></button>`).join('')}</div>` : ''}
    ${b.length ? `<h4>Ta marque</h4><div class="sp-swatches">${b.map((c) => `<button class="sp-sw" style="background:${c}" data-c="${c}" title="${c}"></button>`).join('')}</div>` : ''}
    <h4>Couleurs</h4><div class="sp-swatches">${PALETTE.map((c) => `<button class="sp-sw" style="background:${c}" data-c="${c}" title="${c}"></button>`).join('')}</div>
    ${gradients ? `<h4>Dégradés</h4><div class="sp-swatches">${GRADIENTS.map((g, i) => `<button class="sp-sw" style="background:${gradCss(g)}" data-g="${i}"></button>`).join('')}</div>` : ''}
    <div class="sp-custom"><input type="color" value="${/^#[0-9a-f]{6}$/i.test(cur) ? cur : '#000000'}" data-custom aria-label="Couleur libre"><input type="text" value="${esc(cur)}" data-hex aria-label="Code couleur" maxlength="7">
      ${'EyeDropper' in globalThis ? `<button class="sp-chip" data-eye="1" title="Prendre une couleur à l’écran">${ICONS.picker}</button>` : ''}</div>`;
}
function bindColorGrid(body, E, set) {
  body.onclick = async (e) => {
    const c = e.target.closest('[data-c]'), g = e.target.closest('[data-g]');
    if (c) return set(c.dataset.c);
    if (g) return set(JSON.parse(JSON.stringify(GRADIENTS[+g.dataset.g])));
    if (e.target.closest('[data-eye]')) {
      try { const r = await new globalThis.EyeDropper().open(); set(r.sRGBHex); } catch { /* annulé */ }
    }
  };
  body.onchange = (e) => {
    if (e.target.matches('[data-custom]')) set(e.target.value);
    if (e.target.matches('[data-hex]') && /^#[0-9a-f]{6}$/i.test(e.target.value)) set(e.target.value.toLowerCase());
  };
}
function applyBrand(E) {
  const b = brand();
  if (!b.colors.length && !b.titleFont && !b.bodyFont) return E.toast('Ajoute d’abord des couleurs ou des polices à ta marque.', 'error');
  E.change((d, p) => {
    const page = { ...d, pages: [p] };
    const used = documentColors(page).filter((c) => c !== '#ffffff' && c !== '#000000' && c !== '#1b1a22');
    used.forEach((c, i) => { if (b.colors[i]) replaceColor(page, c, b.colors[i]); });
    const walk = (list) => list.forEach((l) => {
      if (l.type === 'text') { const big = l.size >= Math.min(d.w, d.h) * 0.06; const f = big ? b.titleFont : b.bodyFont; if (f) { l.font = f; fitText(l); } }
      if (l.type === 'group') walk(l.children);
    });
    walk(p.layers);
  });
  ensureFonts(E.d).then(() => E.render());
  E.toast('Marque appliquée à la page');
}
function addChart(E) {
  const raw = prompt('Tes valeurs, séparées par des virgules (ex. : Lun 12, Mar 18, Mer 9)', 'Jan 12, Fév 18, Mar 9, Avr 22');
  if (!raw) return;
  const rows = parseChart(raw);
  if (!rows.length) return E.toast('Aucune valeur reconnue.', 'error');
  const layers = chartLayers(E.d, rows, brand().colors.length ? brand().colors : undefined);
  E.change((dd, p) => layers.forEach((l) => addLayer(p, l)));
  E.select(layers.map((l) => l.id));
}

// ---------- aperçus dessinés au fil de l'eau ----------
let posTab = 'arrange', lockRatio = true;
const RECENT_KEY = 'motionlab.design.recentElements';
function recentElements() { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } }
function rememberElement(b) {
  const attr = ['art', 'shape', 'frame', 'grid', 'emoji', 'extra'].find((a) => b.dataset[a] != null);
  if (!attr) return;
  const sel = `[data-${attr}="${CSS.escape(b.dataset[attr])}"]`;
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([sel, ...recentElements().filter((x) => x !== sel)].slice(0, 10))); } catch { /* stockage plein */ }
}
/** Aperçus « Ag » des effets de texte, dans la police et la couleur du texte choisi. */
async function drawFxPreviews(body, l) {
  const d = { kind: 'design', w: 200, h: 140, unit: 'px', media: [], pages: [] };
  const color = /^#f{6}$/i.test(l.color) || !l.color ? '#1b1a22' : l.color;
  for (const b of body.querySelectorAll('[data-fx]')) {
    if (!body.isConnected) return;
    const curve = b.dataset.fx === 'curve';
    const t = textLayer(d, 'title', { text: curve ? 'ABCDE' : 'Ag', font: l.font, weight: l.weight, italic: l.italic, size: curve ? 34 : 64, color, w: 180, x: 10, autoSize: true });
    applyTextFx(t, b.dataset.fx);
    t.y = (140 - t.h) / 2;
    const page = { bg: { type: 'color', color: b.dataset.fx === 'neon' ? '#17161d' : '#f4f3f8' }, layers: [t] };
    drawPage(b.querySelector('canvas').getContext('2d'), d, page, new Map(), { scale: 1, quality: 'preview' });
    await new Promise((r) => setTimeout(r));
  }
}
async function drawArtPreviews(body) {
  for (const b of body.querySelectorAll('[data-art]')) {
    if (!body.isConnected) return;
    const a = ART[b.dataset.art], c = b.querySelector('canvas'), g = c.getContext('2d');
    const box = 76, w = a.ratio >= 1 ? box : box * a.ratio, h = a.ratio >= 1 ? box / a.ratio : box;
    g.clearRect(0, 0, 88, 88);
    g.save(); g.translate((88 - w) / 2, (88 - h) / 2);
    a.draw(g, w, h, a.colors); if (a.top) a.draw(g, w, h, a.colors, 'top');
    g.restore();
    await new Promise((r) => setTimeout(r));
  }
}
const previewDesign = { kind: 'design', w: 1080, h: 720, unit: 'px', media: [], pages: [] };
async function drawTextPreviews(body, dark) {
  const { renderPage } = await import('./render.js');
  for (const b of body.querySelectorAll('[data-ts]')) {
    if (!body.isConnected) return;
    const st = TEXT_STYLES_100.find((t) => t.id === b.dataset.ts);
    const page = { bg: { type: 'color', color: dark ? '#17161d' : '#ffffff' }, layers: st.make(previewDesign, dark) };
    await ensureFonts({ pages: [page] });
    const c = b.querySelector('canvas');
    renderPage(c.getContext('2d'), previewDesign, page, new Map(), { scale: c.width / previewDesign.w, quality: 'preview' });
    await new Promise((r) => setTimeout(r));
  }
}
