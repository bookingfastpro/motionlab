// Outils du mode Image : dessin, QR code, détourage, gomme magique, agrandissement, contour d'autocollant,
// déformation en perspective et maquettes. Tout tourne sur l'appareil, sans envoi des photos.
import { ICONS } from './icons.js';
import { qrLayer, imageLayer, shapeLayer, addLayer, group, layerById } from './model.js';
import { qrMatrix, wifiText } from './qr.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const toBlob = (c, type = 'image/png', q) => new Promise((r) => c.toBlob(r, type, q));

export function renderTools(body, E, opts = {}) {
  const l = E.selected[0];
  const photo = l?.type === 'image' && l.media ? l : null;
  if (opts.run === 'qr-edit') return qrEditor(body, E, opts.layer ? layerById(E.page, opts.layer) : l);
  if (opts.run === 'cutout' && photo) return cutoutPanel(body, E, photo);
  body.innerHTML = `<h3>Créer</h3><div class="sp-list">
      <button class="sp-row" data-t="draw">${ICONS.pen}<span><b>Dessin</b><small>Stylo, surligneur et néon à main levée</small></span></button>
      <button class="sp-row" data-t="qr">${ICONS.qr}<span><b>QR code</b><small>Lien, Wi-Fi ou texte</small></span></button>
      <button class="sp-row" data-t="mockup">${ICONS.mockup}<span><b>Maquettes</b><small>Ton visuel dans un téléphone, un écran, un cadre</small></span></button></div>
    <h3>Retouche de la photo ${photo ? '' : '<small>(sélectionne une photo)</small>'}</h3><div class="sp-list">
      <button class="sp-row" data-t="cutout" ${photo ? '' : 'disabled'}>${ICONS.cutout}<span><b>Détourer</b><small>Supprimer l’arrière-plan</small></span></button>
      <button class="sp-row" data-t="eraser" ${photo ? '' : 'disabled'}>${ICONS.eraser}<span><b>Gomme magique</b><small>Effacer un petit objet ou une tache</small></span></button>
      <button class="sp-row" data-t="upscale" ${photo ? '' : 'disabled'}>${ICONS.upscale}<span><b>Agrandir ×2</b><small>Plus de pixels, bords lissés et netteté</small></span></button>
      <button class="sp-row" data-t="sticker" ${photo ? '' : 'disabled'}>${ICONS.sticker}<span><b>Contour autocollant</b><small>Bordure blanche autour d’un sujet détouré</small></span></button>
      <button class="sp-row" data-t="warp" ${photo ? '' : 'disabled'}>${ICONS.warp}<span><b>Déformer</b><small>Perspective et inclinaison</small></span></button></div>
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
  const data = g.getImageData(0, 0, out.width, out.height), px = data.data, W = out.width, H = out.height;
  const corners = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(([x, y]) => { const i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2]]; });
  const ref = corners.reduce((a, c) => a.map((v, k) => v + c[k] / 4), [0, 0, 0]);
  const t = tol * 2.55 * 1.7;
  // remplissage depuis les bords : seul le fond relié aux bords disparaît (le sujet garde ses zones de même couleur)
  const seen = new Uint8Array(W * H), stack = [];
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    const i = p * 4;
    const d = Math.hypot(px[i] - ref[0], px[i + 1] - ref[1], px[i + 2] - ref[2]);
    if (d > t * 1.4) continue;
    seen[p] = 1;
    px[i + 3] = d < t ? 0 : Math.round(255 * (d - t) / (t * 0.4));
    const x = p % W, y = (p / W) | 0;
    if (x > 0) stack.push(p - 1); if (x < W - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - W); if (y < H - 1) stack.push(p + W);
  }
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
/**
 * Remplit les pixels masqués (mask[i] = 1) à partir de leurs voisins, du plus grossier au plus fin
 * (pyramide d'images), puis lisse par quelques passes de diffusion. Efficace sur les petits objets et les fonds simples.
 */
export function inpaint(rgba, W, H, mask) {
  const levels = [{ px: Float32Array.from(rgba), m: Uint8Array.from(mask), W, H }];
  while (levels.at(-1).W > 8 && levels.at(-1).H > 8) {
    const a = levels.at(-1), w = Math.ceil(a.W / 2), h = Math.ceil(a.H / 2);
    const px = new Float32Array(w * h * 4), m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let n = 0; const s = [0, 0, 0, 0];
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const sx = Math.min(a.W - 1, x * 2 + dx), sy = Math.min(a.H - 1, y * 2 + dy), si = sy * a.W + sx;
        if (a.m[si]) continue;
        for (let c = 0; c < 4; c++) s[c] += a.px[si * 4 + c];
        n++;
      }
      const i = y * w + x;
      if (n) for (let c = 0; c < 4; c++) px[i * 4 + c] = s[c] / n; else m[i] = 1;
    }
    levels.push({ px, m, W: w, H: h });
  }
  // niveau le plus grossier : moyenne des pixels connus pour les trous restants
  const top = levels.at(-1);
  const mean = [0, 0, 0, 0]; let count = 0;
  for (let i = 0; i < top.W * top.H; i++) if (!top.m[i]) { for (let c = 0; c < 4; c++) mean[c] += top.px[i * 4 + c]; count++; }
  for (let i = 0; i < top.W * top.H; i++) if (top.m[i]) for (let c = 0; c < 4; c++) top.px[i * 4 + c] = count ? mean[c] / count : 128;
  for (let L = levels.length - 2; L >= 0; L--) {
    const a = levels[L], up = levels[L + 1];
    for (let y = 0; y < a.H; y++) for (let x = 0; x < a.W; x++) {
      const i = y * a.W + x;
      if (!a.m[i]) continue;
      const ui = Math.min(up.H - 1, y >> 1) * up.W + Math.min(up.W - 1, x >> 1);
      for (let c = 0; c < 4; c++) a.px[i * 4 + c] = up.px[ui * 4 + c];
    }
    for (let it = 0; it < 6; it++) {
      for (let y = 0; y < a.H; y++) for (let x = 0; x < a.W; x++) {
        const i = y * a.W + x;
        if (!a.m[i]) continue;
        for (let c = 0; c < 4; c++) {
          let s = 0, n = 0;
          if (x > 0) { s += a.px[(i - 1) * 4 + c]; n++; }
          if (x < a.W - 1) { s += a.px[(i + 1) * 4 + c]; n++; }
          if (y > 0) { s += a.px[(i - a.W) * 4 + c]; n++; }
          if (y < a.H - 1) { s += a.px[(i + a.W) * 4 + c]; n++; }
          a.px[i * 4 + c] = s / n;
        }
      }
    }
  }
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < out.length; i++) out[i] = levels[0].px[i];
  return out;
}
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
    // le pinceau déborde un peu : le remplissage n'aspire pas le contour de l'objet effacé
    const grown = new Uint8Array(mask);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (mask[y * W + x]) { grown[y * W + x - 1] = grown[y * W + x + 1] = grown[(y - 1) * W + x] = grown[(y + 1) * W + x] = 1; }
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
/** Coins (fractions de la boîte) à partir des réglages de perspective (−60..60) et d'inclinaison (−40..40). */
export function warpCorners({ h = 0, v = 0, skew = 0 }) {
  const a = Math.abs(h) / 200, b = Math.abs(v) / 200, s = skew / 200;
  const c = [[0, 0], [1, 0], [1, 1], [0, 1]];
  if (h > 0) { c[0][1] += a; c[3][1] -= a; } else if (h < 0) { c[1][1] += a; c[2][1] -= a; }
  if (v > 0) { c[0][0] += b; c[1][0] -= b; } else if (v < 0) { c[3][0] += b; c[2][0] -= b; }
  // inclinaison : le haut glisse d'un côté, le bas de l'autre
  c[0][0] += s; c[1][0] += s; c[2][0] -= s; c[3][0] -= s;
  return c.every(([x, y], i) => x === [0, 1, 1, 0][i] && y === [0, 0, 1, 1][i]) ? null : c;
}

// ---------- maquettes ----------
const MOCKUPS = {
  phone: { name: 'Téléphone', ratio: 0.49, screen: [0.06, 0.03, 0.88, 0.94], radius: 0.12, body: '#1b1a22' },
  tablet: { name: 'Tablette', ratio: 0.75, screen: [0.05, 0.04, 0.9, 0.92], radius: 0.05, body: '#2b2a35' },
  laptop: { name: 'Ordinateur', ratio: 1.6, screen: [0.1, 0.05, 0.8, 0.78], radius: 0.03, body: '#3b3a45', base: true },
  frame: { name: 'Cadre au mur', ratio: 0.8, screen: [0.1, 0.1, 0.8, 0.8], radius: 0, body: '#f4f1ea', border: '#5c4632' },
  poster: { name: 'Affiche', ratio: 0.71, screen: [0, 0, 1, 1], radius: 0, body: '#ffffff', shadow: true },
};
function mockupPanel(body, E) {
  const photo = E.selected[0]?.type === 'image' && E.selected[0].media ? E.selected[0] : null;
  body.innerHTML = `<h3>Maquettes</h3><p class="sp-hint">${photo ? 'La photo sélectionnée sera placée dans l’écran.' : 'Sans photo sélectionnée, l’écran affiche un cadre vide où déposer une image.'}</p>
    <div class="sp-list">${Object.entries(MOCKUPS).map(([id, m]) => `<button class="sp-row" data-mk="${id}">${ICONS.mockup}<span><b>${m.name}</b></span></button>`).join('')}</div>
    <button class="sp-chip" data-page="1">Placer une image de la page 1 dans un téléphone</button>`;
  body.onclick = async (e) => {
    const id = e.target.closest('[data-mk]')?.dataset.mk;
    if (e.target.closest('[data-page]')) {
      const c = E.canvasOf(E.d.pages[0], { scale: Math.min(1, 1600 / Math.max(E.d.w, E.d.h)) });
      const { storeImage } = await import('./store.js');
      const m = await storeImage(await toBlob(c), 'Page 1');
      await E.addMedia(m);
      return addMockup(E, 'phone', m);
    }
    if (id) addMockup(E, id, photo ? E.media.find((x) => x.id === photo.media) : null);
  };
}
function addMockup(E, id, media) {
  const m = MOCKUPS[id], d = E.d;
  let h = Math.min(d.h * 0.7, d.w * 0.7 / m.ratio), w = h * m.ratio;
  const x = (d.w - w) / 2, y = (d.h - h) / 2 - (m.base ? h * 0.05 : 0);
  const parts = [];
  parts.push(shapeLayer(d, 'rounded', { x, y, w, h, fill: m.body, radius: m.radius, name: `Maquette ${m.name}`,
    stroke: m.border || null, strokeWidth: m.border ? w * 0.04 : 0, shadow: { color: 'rgba(0,0,0,.35)', base: '#000000', alpha: 35, blur: 40, x: 0, y: 18 } }));
  const [sx, sy, sw, sh] = m.screen;
  const screen = imageLayer(d, media, { x: x + sx * w, y: y + sy * h, w: sw * w, h: sh * h, mask: 'none', radius: m.radius ? m.radius * 0.7 : 0, name: 'Écran' });
  if (media) { const r = (media.w / media.h) / (screen.w / screen.h); screen.crop = r > 1 ? { x: (1 - 1 / r) / 2, y: 0, w: 1 / r, h: 1 } : { x: 0, y: (1 - r) / 2, w: 1, h: r }; }
  parts.push(screen);
  if (m.base) parts.push(shapeLayer(d, 'rounded', { x: x - w * 0.08, y: y + h * 0.98, w: w * 1.16, h: h * 0.06, fill: '#5a5966', radius: 0.4, name: 'Socle' }));
  if (id === 'phone') parts.push(shapeLayer(d, 'rounded', { x: x + w * 0.38, y: y + h * 0.045, w: w * 0.24, h: h * 0.025, fill: '#000000', radius: 0.5, name: 'Encoche' }));
  E.change((dd, p) => parts.forEach((l) => addLayer(p, l)));
  // écran vide : on ne groupe pas, pour pouvoir y déposer une photo ensuite
  if (!media) return E.select([screen.id]);
  const g = E.change((dd, p) => group(p, parts.map((l) => l.id)), { history: false });
  if (g) { g.name = `Maquette ${m.name}`; E.select([g.id]); }
}
