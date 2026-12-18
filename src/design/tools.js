// Outils du mode Image : dessin, QR code, détourage, gomme magique, agrandissement, contour d'autocollant,
// déformation en perspective et maquettes. Tout tourne sur l'appareil, sans envoi des photos.
import { stickyNote, tableGroup, pageNumberLayer, NOTE_COLORS } from './extras.js';
import { ICONS } from './icons.js';
import { qrLayer, addLayer, group, layerById } from './model.js';
import { removeColor, inpaint, growMask, warpCorners } from './pixels.js';
import { MOCKUPS, mockupLayers } from './presets.js';
import { ART, deviceLayers } from './art.js';
import { imageLayer } from './model.js';
export { inpaint, warpCorners };
import { qrMatrix, wifiText } from './qr.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const toBlob = (c, type = 'image/png', q) => new Promise((r) => c.toBlob(r, type, q));

export function renderTools(body, E, opts = {}) {
  const l = E.selected[0];
  const photo = l?.type === 'image' && l.media ? l : null;
  if (opts.run === 'qr-edit') return qrEditor(body, E, opts.layer ? layerById(E.page, opts.layer) : l);
  if (opts.run === 'cutout' && photo) return cutoutPanel(body, E, photo);
  const tile = (t, icon, label, color, disabled = false) => `<button class="sp-tool" data-t="${t}" ${disabled ? 'disabled' : ''} title="${label}"><span class="ico" style="background:${color}">${ICONS[icon]}</span>${label}</button>`;
  body.innerHTML = `<h3>Créer</h3><div class="sp-tools">
      ${tile('draw', 'pen', 'Dessin', 'linear-gradient(135deg,#ff9a9e,#ff5757)')}
      ${tile('qr', 'qr', 'QR code', 'linear-gradient(135deg,#4b5563,#111827)')}
      ${tile('mockup', 'mockup', 'Maquettes', 'linear-gradient(135deg,#667eea,#764ba2)')}
      ${tile('chart', 'chart', 'Graphique', 'linear-gradient(135deg,#43e97b,#0ea5e9)')}
      ${tile('frames', 'frame', 'Cadres photo', 'linear-gradient(135deg,#f6d365,#fda085)')}
      ${tile('grid', 'grid', 'Grilles', 'linear-gradient(135deg,#a18cd1,#fbc2eb)')}
      ${tile('note', 'note', 'Note autocollante', 'linear-gradient(135deg,#fde047,#f59e0b)')}
      ${tile('table', 'table', 'Tableau', 'linear-gradient(135deg,#38bdf8,#6366f1)')}
      ${tile('pageno', 'hash', 'Numéro de page', 'linear-gradient(135deg,#94a3b8,#475569)')}</div>
    <h3>Retouche photo ${photo ? '' : '<small>(sélectionne une photo)</small>'}</h3><div class="sp-tools">
      ${tile('cutout', 'cutout', 'Détourer', 'linear-gradient(135deg,#7c5cff,#c792ff)', !photo)}
      ${tile('eraser', 'eraser', 'Gomme magique', 'linear-gradient(135deg,#ff66c4,#ff9a9e)', !photo)}
      ${tile('upscale', 'upscale', 'Agrandir ×2', 'linear-gradient(135deg,#0ea5e9,#22d3ee)', !photo)}
      ${tile('sticker', 'sticker', 'Contour autocollant', 'linear-gradient(135deg,#f59e0b,#fde047)', !photo)}
      ${tile('warp', 'warp', 'Déformer', 'linear-gradient(135deg,#10b981,#84cc16)', !photo)}
      ${tile('filters', 'filter', 'Filtres', 'linear-gradient(135deg,#ef4444,#f97316)', !photo)}
      ${tile('adjust', 'sliders', 'Réglages', 'linear-gradient(135deg,#64748b,#94a3b8)', !photo)}
      ${tile('crop', 'crop', 'Recadrer', 'linear-gradient(135deg,#0f766e,#14b8a6)', !photo)}
      ${tile('mask', 'mask', 'Forme', 'linear-gradient(135deg,#9333ea,#ec4899)', !photo)}</div>
    <p class="sp-hint">Les retouches créent une nouvelle version de la photo : l’originale reste dans « Importer », et tout s’annule avec Ctrl+Z.</p>`;
  body.onclick = (e) => {
    const t = e.target.closest('[data-t]')?.dataset.t;
    if (!t) return;
    if (t === 'draw') { E.tool = { kind: 'draw', color: '#1b1a22', width: Math.round(Math.min(E.d.w, E.d.h) / 120), pen: 'pen' }; E.select([]); E.openPanel(null); return; }
    if (t === 'qr') { const q = E.addLayer(qrLayer(E.d, 'https://')); return qrEditor(body, E, q); }
    if (t === 'mockup') return mockupPanel(body, E);
    if (t === 'cutout') return cutoutPanel(body, E, photo);
    if (t === 'eraser') return eraserDialog(E, photo);
    if (t === 'upscale') return run(E, photo, upscale, 'Photo agrandie ×2');
    if (t === 'sticker') return run(E, photo, (img) => stickerOutline(img, Math.max(6, Math.round(Math.max(img.width, img.height) / 60))), 'Contour ajouté');
    if (t === 'warp') return warpPanel(body, E, photo);
    if (t === 'chart' || t === 'frames' || t === 'grid') return E.openPanel('elements');
    if (t === 'note') return E.addLayer(stickyNote(E.d, NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)]));
    if (t === 'table') return E.addLayer(tableGroup(E.d, 3, 3));
    if (t === 'pageno') return E.addLayer(pageNumberLayer(E.d));
    if (['filters', 'adjust', 'crop', 'mask'].includes(t)) return E.openPanel(t);
  };
}

// ---------- QR code ----------
function qrEditor(body, E, l) {
  if (!l || l.type !== 'qr') { body.innerHTML = '<p class="sp-hint">Sélectionne un QR code.</p>'; return; }
  const wifi = /^WIFI:/.test(l.value);
  body.innerHTML = `<h3>Contenu du QR code</h3><div class="sp-chips"><button class="sp-chip${wifi ? '' : ' on'}" data-mode="url">Lien ou texte</button><button class="sp-chip${wifi ? ' on' : ''}" data-mode="wifi">Wi-Fi</button></div>
    ${wifi ? `<div class="sp-fields"><label>Nom du réseau<input data-ssid value=""></label><label>Mot de passe<input data-pass value=""></label></div>`
      : `<textarea class="sp-area" data-value rows="3">${esc(l.value)}</textarea>`}
    <button class="sp-primary" data-ok="1">Mettre à jour</button><p class="sp-hint" data-msg>Teste toujours le QR code avec ton téléphone avant d’imprimer.</p>`;
  body.onclick = (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) { E.change(() => { l.value = m.dataset.mode === 'wifi' ? 'WIFI:T:WPA;S:;P:;;' : 'https://'; }); return qrEditor(body, E, l); }
    if (!e.target.closest('[data-ok]')) return;
    const value = body.querySelector('[data-value]') ? body.querySelector('[data-value]').value.trim()
      : wifiText({ ssid: body.querySelector('[data-ssid]').value, password: body.querySelector('[data-pass]').value });
    if (!value) return;
    if (!qrMatrix(value)) { body.querySelector('[data-msg]').textContent = 'Texte trop long pour un QR code.'; return; }
    E.change(() => { l.value = value; l.name = `QR · ${value.slice(0, 30)}`; });
    body.querySelector('[data-msg]').textContent = 'QR code mis à jour.';
  };
}

// ---------- retouches : appliquées sur une copie de la photo ----------
async function run(E, l, fn, done) {
  const img = E.images.get(l.media);
  if (!img) return;
  E.toast('Traitement en cours…');
  try {
    const out = await fn(img);
    if (!out) return;
    const { storeImage } = await import('./store.js');
    const m = await storeImage(await toBlob(out), `${E.media.find((x) => x.id === l.media)?.name || 'Photo'} (retouchée)`);
    await E.addMedia(m);
    E.change(() => { l.media = m.id; });
    E.toast(done);
  } catch (err) {
    E.toast(`Retouche impossible : ${err.message}`, 'error');
  }
}
function cutoutPanel(body, E, l) {
  body.innerHTML = `<h3>Détourer</h3>
    <button class="sp-row" data-c="person">${ICONS.cutout}<span><b>Garder la personne</b><small>Reconnaît les personnes (portrait, selfie, sport)</small></span></button>
    <button class="sp-row" data-c="color">${ICONS.picker}<span><b>Supprimer un fond uni</b><small>Pour un produit ou un logo sur fond simple</small></span></button>
    <label class="sp-range"><span>Tolérance du fond uni<b>18</b></span><input type="range" min="2" max="60" value="18" data-tol></label>
    <p class="sp-hint">Le premier détourage télécharge le modèle (quelques Mo) ; ensuite il fonctionne hors ligne.</p>`;
  body.oninput = (e) => { if (e.target.dataset.tol !== undefined) e.target.previousElementSibling.querySelector('b').textContent = e.target.value; };
  body.onclick = (e) => {
    const c = e.target.closest('[data-c]')?.dataset.c;
    if (c === 'person') run(E, l, cutPerson, 'Arrière-plan supprimé');
    if (c === 'color') run(E, l, (img) => cutColor(img, +body.querySelector('[data-tol]').value), 'Fond supprimé');
  };
}
async function cutPerson(img) {
  const { loadSegmenter, personMask } = await import('../vision.js');
  await loadSegmenter();
  const mask = personMask(img, img.width, img.height);
  if (!mask) throw new Error('modèle indisponible');
  const out = canvasOf(img.width, img.height), g = out.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  g.imageSmoothingQuality = 'high';
  g.drawImage(mask, 0, 0, out.width, out.height);
  return out;
}
/** Supprime la couleur des coins (fond uni), avec un bord adouci. tol : 2 à 60. */
export function cutColor(img, tol = 18) {
  const out = canvasOf(img.width, img.height), g = out.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, out.width, out.height);
  removeColor(data.data, out.width, out.height, tol);
  g.putImageData(data, 0, 0);
  return out;
}
export function upscale(img) {
  const max = 8000;
  const k = Math.min(2, max / Math.max(img.width, img.height));
  if (k <= 1.01) throw new Error('la photo est déjà très grande');
  const out = canvasOf(img.width * k, img.height * k), g = out.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, out.width, out.height);
  // netteté (masque flou) pour compenser l'agrandissement
  const src = g.getImageData(0, 0, out.width, out.height);
  const blur = canvasOf(out.width, out.height), bg = blur.getContext('2d', { willReadFrequently: true });
  bg.filter = 'blur(1.2px)';
  bg.drawImage(out, 0, 0);
  const soft = bg.getImageData(0, 0, out.width, out.height).data, p = src.data;
  for (let i = 0; i < p.length; i += 4) for (let c = 0; c < 3; c++) p[i + c] = Math.max(0, Math.min(255, p[i + c] + (p[i + c] - soft[i + c]) * 0.7));
  g.putImageData(src, 0, 0);
  return out;
}
/** Contour blanc autour des zones opaques (autocollant). */
export function stickerOutline(img, r, color = '#ffffff') {
  const pad = r * 2;
  const out = canvasOf(img.width + pad * 2, img.height + pad * 2), g = out.getContext('2d');
  for (let a = 0; a < 360; a += 12) {
    const rad = a * Math.PI / 180;
    g.drawImage(img, pad + Math.cos(rad) * r, pad + Math.sin(rad) * r);
  }
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, out.width, out.height);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(img, pad, pad);
  return out;
}

// ---------- gomme magique ----------
function eraserDialog(E, l) {
  const img = E.images.get(l.media);
  if (!img) return;
  const k = Math.min(1, 1400 / Math.max(img.width, img.height));
  const W = Math.round(img.width * k), H = Math.round(img.height * k);
  const dlg = document.createElement('dialog');
  dlg.className = 'st-dialog eraser';
  dlg.innerHTML = `<header><h2>Gomme magique</h2><button data-x aria-label="Fermer">${ICONS.close}</button></header>
    <p class="sp-hint">Peins sur ce que tu veux effacer, puis valide. Idéal pour une petite tache, un passant au loin, un fil électrique.</p>
    <div class="er-wrap"><canvas class="er-img"></canvas><canvas class="er-mask"></canvas></div>
    <footer><label class="sp-range"><span>Taille du pinceau</span><input type="range" min="4" max="120" value="${Math.round(Math.max(W, H) / 30)}" data-brush></label>
      <button class="sp-chip" data-clear>Effacer la sélection</button><button class="sp-primary" data-ok>Effacer la zone</button></footer>`;
  document.body.append(dlg);
  dlg.showModal();
  const view = dlg.querySelector('.er-img'), paint = dlg.querySelector('.er-mask');
  for (const c of [view, paint]) { c.width = W; c.height = H; }
  const vg = view.getContext('2d', { willReadFrequently: true }), pg = paint.getContext('2d');
  vg.drawImage(img, 0, 0, W, H);
  pg.strokeStyle = 'rgba(255,60,120,.55)'; pg.lineCap = 'round'; pg.lineJoin = 'round';
  let last = null;
  const pos = (e) => { const r = paint.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  paint.onpointerdown = (e) => { paint.setPointerCapture(e.pointerId); last = pos(e); pg.lineWidth = +dlg.querySelector('[data-brush]').value; pg.beginPath(); pg.moveTo(...last); pg.lineTo(last[0] + 0.1, last[1]); pg.stroke(); };
  paint.onpointermove = (e) => { if (!last) return; const p = pos(e); pg.beginPath(); pg.moveTo(...last); pg.lineTo(...p); pg.stroke(); last = p; };
  paint.onpointerup = () => { last = null; };
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.querySelector('[data-x]').onclick = close;
  dlg.querySelector('[data-clear]').onclick = () => pg.clearRect(0, 0, W, H);
  dlg.querySelector('[data-ok]').onclick = async () => {
    const m = pg.getImageData(0, 0, W, H).data;
    const mask = new Uint8Array(W * H);
    let any = 0;
    for (let i = 0; i < mask.length; i++) if (m[i * 4 + 3] > 10) { mask[i] = 1; any++; }
    if (!any) return;
    const grown = growMask(mask, W, H);
    const data = vg.getImageData(0, 0, W, H);
    data.data.set(inpaint(data.data, W, H, grown));
    vg.putImageData(data, 0, 0);
    close();
    await run(E, l, () => {
      // on recompose à la taille d'origine : la zone retouchée vient de la version réduite, le reste de l'original
      const out = canvasOf(img.width, img.height), g = out.getContext('2d');
      g.drawImage(img, 0, 0);
      const patch = canvasOf(W, H), pc = patch.getContext('2d');
      pc.drawImage(view, 0, 0);
      pc.globalCompositeOperation = 'destination-in';
      pc.filter = 'blur(2px)';
      pc.drawImage(paint, 0, 0);
      g.drawImage(patch, 0, 0, out.width, out.height);
      return out;
    }, 'Zone effacée');
  };
}

// ---------- déformation ----------
function warpPanel(body, E, l) {
  const v = l.warpValues || { h: 0, v: 0, skew: 0 };
  body.innerHTML = `<h3>Déformer</h3>
    <label class="sp-range"><span>Perspective horizontale<b>${v.h}</b></span><input type="range" min="-60" max="60" value="${v.h}" data-w="h"></label>
    <label class="sp-range"><span>Perspective verticale<b>${v.v}</b></span><input type="range" min="-60" max="60" value="${v.v}" data-w="v"></label>
    <label class="sp-range"><span>Inclinaison<b>${v.skew}</b></span><input type="range" min="-40" max="40" value="${v.skew}" data-w="skew"></label>
    <button class="sp-chip" data-reset>Réinitialiser</button>`;
  body.oninput = (e) => {
    const k = e.target.dataset.w;
    if (!k) return;
    e.target.previousElementSibling.querySelector('b').textContent = e.target.value;
    const vals = { ...v, ...Object.fromEntries([...body.querySelectorAll('[data-w]')].map((i) => [i.dataset.w, +i.value])) };
    E.live(() => { l.warpValues = vals; l.warp = warpCorners(vals); });
  };
  body.onclick = (e) => { if (e.target.closest('[data-reset]')) { E.change(() => { l.warp = null; l.warpValues = null; }); warpPanel(body, E, l); } };
}
// ---------- maquettes ----------
function mockupPanel(body, E) {
  const photo = E.selected[0]?.type === 'image' && E.selected[0].media ? E.selected[0] : null;
  const devices = Object.entries(ART).filter(([, a]) => a.screen);
  body.innerHTML = `<h3>Maquettes</h3><p class="sp-hint">${photo ? 'La photo sélectionnée sera placée dans l’écran.' : 'L’écran est un cadre : dépose ensuite une capture ou une photo dessus.'}</p>
    <div class="sp-grid art">${devices.map(([id, a]) => `<button class="sp-el art" data-art="${id}" title="${a.name}"><canvas width="88" height="88"></canvas></button>`).join('')}</div>`;
  body.querySelectorAll('[data-art]').forEach((b) => {
    const a = ART[b.dataset.art], g = b.querySelector('canvas').getContext('2d');
    const box = 76, w = a.ratio >= 1 ? box : box * a.ratio, h = a.ratio >= 1 ? box / a.ratio : box;
    g.save(); g.translate((88 - w) / 2, (88 - h) / 2); a.draw(g, w, h, a.colors); if (a.top) a.draw(g, w, h, a.colors, 'top'); g.restore();
  });
  body.onclick = (e) => {
    const id = e.target.closest('[data-art]')?.dataset.art;
    if (!id) return;
    const media = photo ? E.media.find((x) => x.id === photo.media) : null;
    const parts = deviceLayers(E.d, id, media, null, imageLayer);
    E.change((d, p) => parts.forEach((l) => addLayer(p, l)));
    E.select([parts[1].id]);
  };
}
function addMockup(E, id, media) {
  const { parts, screen, name } = mockupLayers(E.d, id, media);
  E.change((dd, p) => parts.forEach((l) => addLayer(p, l)));
  // écran vide : on ne groupe pas, pour pouvoir y déposer une photo ensuite
  if (!media) return E.select([screen.id]);
  const g = E.change((dd, p) => group(p, parts.map((l) => l.id)), { history: false });
  if (g) { g.name = `Maquette ${name}`; E.select([g.id]); }
}
