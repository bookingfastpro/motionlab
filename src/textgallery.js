// Galerie des modèles de texte : aperçus dessinés avec le vrai moteur de rendu, animés au survol.
import { TEXT_TEMPLATES as TEMPLATES, drawText, DEFAULT_STYLE } from './text.js';

const PW = 320, PH = 180;
const STATIC_T = 2.2; // instant montré quand on ne survole pas (animations terminées)
const CATS = [...new Set(TEMPLATES.map((t) => t.cat))];
let current = 'Tous';
let onPick = () => {};
export const setOnPick = (fn) => { onPick = fn; };

/** Clip fictif pour l'aperçu (avec des mots horodatés pour montrer le karaoké). */
function fakeClip(tpl) {
  const st = { ...DEFAULT_STYLE, ...tpl.style };
  const c = { text: tpl.text, style: JSON.parse(JSON.stringify(st)), words: null, in: 0, out: 4, x: 0, y: 0, scale: 1.25, opacity: 1, speed: 1 };
  if (tpl.caption && st.mode !== 'phrase') {
    const toks = tpl.text.split(/\s+/);
    c.words = toks.map((t, i) => ({ text: t, start: 0.15 + i * 0.45, end: 0.15 + (i + 1) * 0.45 }));
  }
  // taille d'aperçu : le texte remplit la vignette sans déborder
  const probe = document.createElement('canvas').getContext('2d');
  probe.canvas.width = PW; probe.canvas.height = PH;
  const box = drawText(probe, { ...c, scale: 1 }, STATIC_T, PW, PH);
  if (box) c.scale = Math.min(3.2, (PW * 0.8) / box.w, (PH * 0.72) / box.h);
  return c;
}

function paint(canvas, tpl, t) {
  const g = canvas.getContext('2d');
  const grd = g.createLinearGradient(0, 0, PW, PH);
  grd.addColorStop(0, '#34334a');
  grd.addColorStop(1, '#1d1c25');
  g.fillStyle = grd;
  g.fillRect(0, 0, PW, PH);
  const c = canvas._clip || (canvas._clip = fakeClip(tpl));
  let local = t;
  if (c.words) local = 0.15 + (t % (c.words.length * 0.45)); // le karaoké tourne en boucle
  g.save();
  if (tpl.clip?.rot) { g.translate(PW / 2, PH / 2); g.rotate((tpl.clip.rot * Math.PI) / 180); g.translate(-PW / 2, -PH / 2); }
  drawText(g, c, local, PW, PH);
  g.restore();
}


// Une seule animation courte à la fois, y compris au toucher sur iOS.
let captionFrame = 0;
export function renderCaptionGallery(host, templates, selected, pick) {
  cancelAnimationFrame(captionFrame);
  host.replaceChildren();
  for (const tpl of templates) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'tpl-card';
    card.setAttribute('aria-pressed', String(tpl === selected));
    const cv = document.createElement('canvas');
    cv.width = PW;
    cv.height = PH;
    cv._template = tpl;
    const label = document.createElement('span');
    label.textContent = tpl.name;
    card.append(cv, label);
    host.append(card);
    paint(cv, tpl, STATIC_T);
    card.onclick = () => {
      cancelAnimationFrame(captionFrame);
      const old = host.querySelector('[aria-pressed="true"]');
      if (old) {
        old.setAttribute('aria-pressed', 'false');
        const previous = old.querySelector('canvas');
        paint(previous, previous._template, STATIC_T);
      }
      card.setAttribute('aria-pressed', 'true');
      pick(tpl);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const start = performance.now();
      const tick = now => {
        const t = (now - start) / 1000;
        if (t >= 2.2 || !cv.isConnected || host.closest('[hidden]')) {
          paint(cv, tpl, STATIC_T);
          return;
        }
        paint(cv, tpl, t);
        captionFrame = requestAnimationFrame(tick);
      };
      captionFrame = requestAnimationFrame(tick);
    };
  }
}

export function renderGallery() {
  const chips = document.getElementById('textCats');
  chips.innerHTML = ['Tous', ...CATS].map((c) => `<button data-cat="${c}" class="${c === current ? 'active' : ''}">${c}</button>`).join('');
  chips.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = () => { current = b.dataset.cat; renderGallery(); }; });

  const host = document.getElementById('textStyles');
  const cats = current === 'Tous' ? CATS : [current];
  host.innerHTML = cats.map((cat) => `
    <h3 class="gallery-h">${cat}</h3>
    <div class="tpl-grid">${TEMPLATES.filter((t) => t.cat === cat).map((t) => `
      <button class="tpl-card" data-name="${t.name}" title="Ajouter « ${t.name} »">
        <canvas width="${PW}" height="${PH}"></canvas><span>${t.name}</span>
      </button>`).join('')}</div>`).join('');

  host.querySelectorAll('.tpl-card').forEach((card) => {
    const tpl = TEMPLATES.find((t) => t.name === card.dataset.name);
    const cv = card.querySelector('canvas');
    paint(cv, tpl, STATIC_T);
    let raf = 0;
    const start = () => {
      const t0 = performance.now();
      const loop = () => {
        const t = ((performance.now() - t0) / 1000) % 3.4;
        paint(cv, tpl, t);
        raf = requestAnimationFrame(loop);
      };
      cancelAnimationFrame(raf);
      loop();
    };
    const stop = () => { cancelAnimationFrame(raf); paint(cv, tpl, STATIC_T); };
    card.onpointerenter = start;
    card.onpointerleave = stop;
    card.onfocus = start;
    card.onblur = stop;
    card.onclick = () => onPick(tpl);
  });
}

/** Redessine les aperçus (après le chargement des polices). */
export function repaintGallery() {
  document.querySelectorAll('#textStyles .tpl-card, #capStyles .tpl-card').forEach((card) => {
    const tpl = card.querySelector('canvas')._template || TEMPLATES.find((t) => t.name === card.dataset.name);
    if (!tpl) return;
    const cv = card.querySelector('canvas');
    cv._clip = null; // les mesures changent quand la police arrive
    paint(cv, tpl, STATIC_T);
  });
}
