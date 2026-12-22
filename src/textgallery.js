// Galerie des modèles de texte : aperçus dessinés avec le vrai moteur de rendu, animés au survol.
import { TEXT_TEMPLATES as TEMPLATES, drawText, DEFAULT_STYLE } from './text.js';
import { elements } from './elements.js';
import { editorial } from './editorial.js';
import { widgets } from './widgets.js';
import {motionArt} from './motionArt.js'
const library=[...motionArt,...widgets,...elements,...editorial];
const fold=str=>str.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();

const PW = 320, PH = 180;
const STATIC_T = 2.2; // instant montré quand on ne survole pas (animations terminées)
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
  if(!canvas.width){canvas.width=PW;canvas.height=PH;}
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

let stopPreview;
const observers = new Map();
export function renderGallery(pack=false,current='Tous') {
  stopPreview?.();
  const templates = pack ? library : TEMPLATES;
  const CATS = [...new Set(templates.map(t=>t.cat))];
  observers.get(pack)?.disconnect();
  const chips = document.getElementById(pack?'elementCats':'textCats');
  let query='';
  if(pack){
    const search=document.getElementById('elementSearch'),group=document.getElementById('elementGroup');
    if(!group.options.length){
      group.add(new Option('Tous ('+library.length+')','Tous'));
      group.add(new Option('Motion design ('+motionArt.length+')','Nouveaux'));
      for(const cat of CATS)group.add(new Option(cat,cat));
      group.onchange=()=>{search.value='';renderGallery(true,group.value);chips.closest('.drawer').scrollTop=0;};
      search.oninput=()=>{group.value='Tous';renderGallery(true);chips.closest('.drawer').scrollTop=0;};
    }
    query=fold(search.value);
  }else{
    chips.innerHTML = ['Tous', ...CATS].map((c) => `<button data-cat="${c}" class="${c === current ? 'active' : ''}">${c}</button>`).join('');
    chips.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = () => {
      const scroll=chips.scrollLeft;
      renderGallery(false,b.dataset.cat);
      chips.scrollLeft=scroll;
    }; });
  }

  const host = document.getElementById(pack?'elementStyles':'textStyles');
  const cats = current === 'Tous' ? CATS : current==='Nouveaux' ? [...new Set(motionArt.map(t=>t.cat))] : [current];
  const sections = cats.flatMap(cat => {
    const items = templates.filter(t=>t.cat===cat && (!query || fold([t.cat,t.name,t.text,t.style.detail,t.style.extra].join(' ')).includes(query)));
    if(!items.length)return [];
    if (cat !== 'Animés') return [[cat,items]];
    return ['Lettres en mouvement','Révélations','Rythme des mots','Électrique','Titres de cinéma','Autres animations']
      .map((label,i)=>[label,items.slice(i*10,i===5 ? undefined : (i+1)*10)]);
  });
  host.innerHTML = sections.map(([label,items]) => `
    <h3 class="gallery-h">${label}</h3>
    <div class="tpl-grid${items[0]?.widget?' widget-grid':pack && (items[0]?.key || [0,4].includes(items[0]?.family))?' wide-elements':''}">${items.map((t) => `
      <div class="text-tile"><button class="tpl-card" data-name="${t.name}" title="Ajouter « ${t.name} »">
        <canvas width="0" height="0"></canvas><span>${t.name}</span>
      </button>${pack || t.cat === 'Animés' || (t.style.textAnim || 'none') !== 'none' ? `<button class="text-demo" aria-label="Prévisualiser ${t.name}"><svg><use href="#i-play"/></svg></button>` : ''}</div>`).join('')}</div>`).join('');

  if(!sections.length)host.textContent='Aucun élément trouvé. Essaie un autre mot.';
  const still = tpl=>tpl.style.element && tpl.style.button ? .52 : STATIC_T;
  const visibleCards = new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) {
      target._visible=isIntersecting;
      if(isIntersecting)paint(target,target._template,still(target._template));
      else if(target.width){target.width=0;target.height=0;}
    }
  },{rootMargin:'140px'});
  observers.set(pack,visibleCards);
  host.querySelectorAll('.tpl-card').forEach((card) => {
    const tpl = templates.find((t) => t.name === card.dataset.name);
    const cv = card.querySelector('canvas');
    cv._template = tpl;
    visibleCards.observe(cv);
    let raf = 0;
    const start = () => {
      stopPreview?.();
      stopPreview = stop;
      const t0 = performance.now();
      const loop = () => {
        const t = (performance.now() - t0) / 1000;
        if (t > 2.5 || !cv.isConnected || !cv._visible || cv.closest('[hidden]')) return stop();
        paint(cv, tpl, t);
        raf = requestAnimationFrame(loop);
      };
      cancelAnimationFrame(raf);
      loop();
    };
    const stop = () => {
      if (stopPreview !== stop) return;
      stopPreview = null;
      cancelAnimationFrame(raf);
      if(cv._visible)paint(cv, tpl, still(tpl));
    };
    const auto = () => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) start(); };
    card.onpointerenter = e => { if (e.pointerType === 'mouse') auto(); };
    card.onpointerleave = stop;
    card.onfocus = () => { if (card.matches(':focus-visible')) auto(); };
    card.onblur = stop;
    card.onclick = () => { stopPreview?.(); onPick(tpl); };
    if (card.nextElementSibling) card.nextElementSibling.onclick = start;
  });
}

/** Redessine les aperçus (après le chargement des polices). */
export function repaintGallery() {
  document.querySelectorAll('#textStyles .tpl-card, #capStyles .tpl-card, #elementStyles .tpl-card').forEach((card) => {
    const tpl = card.querySelector('canvas')._template || TEMPLATES.find((t) => t.name === card.dataset.name);
    if (!tpl) return;
    const cv = card.querySelector('canvas');
    if (card.closest('#textStyles, #elementStyles') && !cv._visible) return;
    cv._clip = null; // les mesures changent quand la police arrive
    paint(cv, tpl, tpl.style.element && tpl.style.button ? .52 : STATIC_T);
  });
}
