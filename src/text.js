// Textes et sous-titres : styles, modèles et rendu sur le canvas (effets, fonds, décors, animations).
import { TEMPLATES as originals } from './templates.js';
import { studioTemplates } from './textStudio.js';
import { isMore, liveText, liveLetter, liveStops, textPasses, RAINBOW, MORE_BGS, MORE_DECOS, DECO_PAD, paintBg, paintDeco, paintTile, flipSeam } from './textMotion.js';
import { kineticTemplates, motionNames, motionUnit, animateUnit } from './kinetic.js';
import { elementOf, drawElement } from './elements.js';
import { editorialOf, drawEditorial } from './editorial.js';
import { accentOf, drawAccent } from './accents.js';
import { widgetOf, drawWidget } from './widgets.js';
const TEMPLATES = [...studioTemplates, ...kineticTemplates, ...originals];

export { FONTS } from './fontLibrary.js';

export const DEFAULT_STYLE = {
  planeTilt: 0,
  font: 'Montserrat',
  size: 70, // en millièmes du petit côté de l'image
  weight: null, // null : gras (800) ou normal (400) selon « bold »
  bold: true,
  italic: false,
  upper: false,
  letterSpacing: 0, // en fraction de la taille du texte
  lineHeight: 1.15,
  color: '#ffffff',
  fill: 'solid', // 'solid' | 'gradient'
  grad: ['#ffffff', '#9aa0ff'],
  gradDir: 'v', // 'v' (haut → bas) | 'h' (gauche → droite)
  gradHard: false, // dégradé en bandes nettes
  multi: false, // une couleur de `palette` par lettre
  palette: ['#ff5a6e', '#ffc23e', '#35c98f', '#4b8dff', '#a26bff'],
  tile: 'none', // forme derrière chaque lettre (voir TILES)
  tileColor: '#ffffff',
  jiggle: 0, // lettres posées de travers (0–100)
  arc: 0, // texte en arc (degrés, négatif : creux)
  echo: 0, // répétitions en contour au-dessus et au-dessous
  mixWord: 'none', // mot mis en valeur : 'last' | 'first' | 'odd'
  mixColor: '#ffd54a', mixFont: null, mixItalic: false, mixHollow: false, mixSize: 1, mixWeight: null,
  hollow: false, // contour seul
  stroke: '#000000',
  strokeW: 8, // en millièmes, 0 = pas de contour
  stroke2: '#ffffff', // second contour, à l'extérieur
  stroke2W: 0,
  shadow: true, // ombre douce
  hardShadow: 0, // ombre dure décalée (millièmes)
  hardShadowColor: '#000000',
  extrude: 0, // relief 3D (millièmes)
  extrudeColor: '#000000',
  glow: 0, // lueur (0–100)
  glowColor: '#ff3df2',
  rgbSplit: 0, // décalage rouge/cyan (0–100)
  bg: false,
  bgShape: 'box', // 'box' | 'pill' | 'block' | 'marker'
  bgColor: '#000000',
  bgOpacity: 0.6,
  highlight: '#ffd400',
  highlightMode: 'color', // 'color' | 'box' | 'scale'
  highlightBg: '#7c3aed',
  mode: 'phrase', // 'phrase' | 'karaoke' (mot actif mis en avant) | 'mot' (un mot à la fois)
  align: 'center',
  textAnim: 'none', // voir TEXT_ANIMS
  animSpeed: 1,
  deco: 'none', // voir DECOS
  decoColor: '#ffd54a',
  sub: null, // style des lignes après un retour à la ligne (titre + sous-titre)
};

export const TEXT_ANIMS = {
  none: 'Aucune', typewriter: 'Machine à écrire', letters: 'Lettres en fondu', words: 'Mot après mot',
  bounce: 'Lettres qui rebondissent', wave: 'Vague', rise: 'Montée ligne par ligne', spread: 'Espacement cinéma',
  blur: 'Flou vers net', flicker: 'Néon qui grésille', glitch: 'Glitch',
  ...motionNames,
};
export const DECOS = {
  none: 'Aucun', underline: 'Soulignement', bar: 'Barre à gauche', brackets: 'Crochets', lines: 'Lignes de chaque côté', frame: 'Cadre',
  ...MORE_DECOS,
};
export const BG_SHAPES = { box: 'Bandeau par ligne', pill: 'Pastille', block: 'Bloc', marker: 'Surligneur', ...MORE_BGS };

// ---------- modèles ----------
export const PRESETS = Object.fromEntries(TEMPLATES.map((t) => [t.name, t.style]));
export { TEMPLATES };
export const TEXT_TEMPLATES = TEMPLATES.filter(t => !t.caption);
export const CAPTION_TEMPLATES = TEMPLATES.filter(t => t.caption);
const CUSTOM_KEY = 'studio.textPresets';
export const customPresets = () => { try { return JSON.parse(localStorage.getItem(CUSTOM_KEY) || '{}'); } catch { return {}; } };
Object.assign(PRESETS, customPresets());
export function saveCustomPreset(name, style) {
  const custom = customPresets();
  custom[name] = { ...style };
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(custom));
  PRESETS[name] = { ...style };
}

const fontOf = (s, px) => `${s.italic ? 'italic ' : ''}${s.weight ?? (s.bold ? 800 : 400)} ${Math.max(1, px).toFixed(1)}px "${s.font}", sans-serif`;

/** Précharge les polices utilisées par les modèles pour que le canvas puisse les dessiner. */
export function preloadFonts(onReady) {
  if (!document.fonts) return;
  const wanted = new Set();
  for (const t of TEMPLATES) {
    const s = { ...DEFAULT_STYLE, ...t.style };
    wanted.add(fontOf(s, 40));
    if (s.sub) wanted.add(fontOf({ ...s, ...s.sub }, 40));
  }
  // Les autres familles restent sur disque tant qu'elles ne sont pas utilisées.
  for (const f of ['Onest','Space Mono','Space Grotesk']) wanted.add(`800 40px "${f}"`);
  Promise.allSettled([...wanted].map((f) => document.fonts.load(f))).then(onReady);
  let timer;
  document.fonts.addEventListener?.('loadingdone', ()=>{
    clearTimeout(timer);
    if(!document.querySelector('.font-browser[open]'))timer=setTimeout(onReady,70);
  });
}

// ---------- outils ----------
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (p) => 1 - Math.pow(1 - p, 3);
const easeBack = (p) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const hash = (n) => { const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

function hexToRgba(hex, a) {
  const n = parseInt(String(hex).slice(1), 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Paragraphes du clip : [{ st, tokens: [{ text, start, end }] }]. Les mots horodatés (sous-titres) forment un seul paragraphe. */
function paragraphsOf(c, st) {
  const up = (s, x) => (s.upper ? x.toUpperCase() : x);
  if (c.words && c.words.length) {
    const tokens = c.words
      .filter((w) => w.end > c.in - 0.001 && w.start < c.out + 0.001)
      .map((w) => ({ text: up(st, w.text), start: w.start, end: w.end }));
    return [{ st, tokens }];
  }
  return String(c.text).split('\n').map((line, i) => {
    const ps = i > 0 && st.sub ? { ...st, ...st.sub } : st;
    return { st: ps, tokens: line.split(/\s+/).filter(Boolean).map((t) => ({ text: up(ps, t), start: -1, end: -1 })) };
  });
}

/** Dessine un mot (ou une lettre) avec toutes les couches d'effets. */
function paint(ctx, text, x, y, s, u, fill, rgb) {
  const { px, S } = u;
  const sw = (s.strokeW / 1000) * S * u.k;
  const sw2 = (s.stroke2W / 1000) * S * u.k;
  // relief 3D : copies décalées vers le bas à droite
  if (s.extrude > 0) {
    const depth = Math.min(40, Math.round((s.extrude / 1000) * S * u.k));
    ctx.fillStyle = s.extrudeColor;
    ctx.strokeStyle = s.extrudeColor;
    ctx.lineWidth = Math.max(sw, sw2) * 2;
    for (let d = depth; d >= 1; d--) {
      if (ctx.lineWidth > 0) ctx.strokeText(text, x + d, y + d);
      ctx.fillText(text, x + d, y + d);
    }
  }
  // ombre dure
  if (s.hardShadow > 0) {
    const o = (s.hardShadow / 1000) * S * u.k;
    ctx.fillStyle = s.hardShadowColor;
    ctx.strokeStyle = s.hardShadowColor;
    ctx.lineWidth = Math.max(sw, sw2) * 2;
    if (ctx.lineWidth > 0) ctx.strokeText(text, x + o, y + o);
    ctx.fillText(text, x + o, y + o);
  }
  // second contour (extérieur), puis contour
  if (sw2 > 0) { ctx.strokeStyle = s.stroke2; ctx.lineWidth = (sw + sw2) * 2; ctx.strokeText(text, x, y); }
  if (s.glow > 0) {
    ctx.save();
    ctx.shadowColor = s.glowColor;
    ctx.shadowBlur = (s.glow / 100) * px * 0.9;
    ctx.strokeStyle = s.glowColor;
    ctx.lineWidth = Math.max(1, sw * 2 || px * 0.04);
    ctx.strokeText(text, x, y);
    ctx.shadowBlur = (s.glow / 100) * px * 0.35;
    ctx.strokeText(text, x, y);
    ctx.restore();
  }
  if (sw > 0) {
    if (s.shadow && !s.glow) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = px * 0.12; ctx.shadowOffsetY = px * 0.05; }
    ctx.strokeStyle = s.stroke;
    ctx.lineWidth = sw * 2;
    ctx.strokeText(text, x, y);
    ctx.shadowColor = 'transparent';
  }
  if (!s.hollow) {
    if (s.shadow && !s.glow && sw <= 0) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = px * 0.12; ctx.shadowOffsetY = px * 0.05; }
    if (s.glow > 0) { ctx.shadowColor = s.glowColor; ctx.shadowBlur = (s.glow / 100) * px * 0.25; }
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
    ctx.shadowColor = 'transparent';
  }
  // décalage rouge / cyan
  if (rgb > 0) {
    const o = rgb * px * 0.0012;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha *= 0.85;
    ctx.fillStyle = '#ff0040'; ctx.fillText(text, x - o, y);
    ctx.fillStyle = '#00e5ff'; ctx.fillText(text, x + o, y);
    ctx.restore();
  }
}

/**
 * Dessine un clip texte. `local` = temps dans le clip (mêmes unités que les mots).
 * Retourne la boîte englobante { x, y, w, h } en pixels du canvas.
 */
export function drawText(ctx, c, local, W, H) {
  // Un titre fixe suivi se déplace comme une texture. Redessiner les glyphes
  // à chaque zoom arrondirait leur position différemment d'une image à l'autre.
  const tracked=c.sceneSource&&!c.words?.length&&(!c.style?.textAnim||c.style.textAnim==='none')&&(!c.style?.deco||c.style.deco==='none');
  if((c.style?.planeTilt||tracked) && !c.style?.element && ctx.canvas && typeof document!=='undefined'){
    return projectedText(ctx,c,local,W,H);
  }
  return paintTitle(ctx,c,local,W,H);
}

// Une texture par titre fixe. La projection est calculée une fois, les
// déplacements et le zoom réutilisent ensuite la même image transparente.
const planes=new Map();
const slope=angle=>Math.sin(angle)*1.8;
function projectedText(ctx,c,local,W,H){
  const fixed=!c.words?.length&&(!c.style.textAnim||c.style.textAnim==='none')&&(!c.style.deco||c.style.deco==='none');
  const id=c.id||'demo';
  const key=fixed&&JSON.stringify([W,H,c.text,c.style,document.fonts?.status]);
  let plane=planes.get(id);
  if(!key||plane?.key!==key){
    const src=document.createElement('canvas'),g=src.getContext('2d');
    const flat={...c,x:0,y:0,scale:1,opacity:1,style:{...c.style,planeTilt:0}};
    const box=paintTitle(g,flat,local,W,H);
    if(!box)return null;
    const S=Math.min(W,H),pad=S*.095;
    const w=Math.min(8192,2*Math.ceil(box.w/2+pad)),h=Math.min(4096,2*Math.ceil(box.h/2+pad));
    const angle=Math.min(78,Math.abs(c.style.planeTilt||0))*Math.PI/180;
    const k=Math.cos(angle),q=Math.min(slope(angle)/S,.62/h);
    src.width=w;src.height=h;
    g.translate((w-W)/2,(h-H)/2);
    paintTitle(g,flat,local,W,H);
    const img=q?document.createElement('canvas'):src,d=img.getContext('2d');
    const half=Math.ceil(k*h/2/(1-q*h/2));
    if(q){img.width=Math.ceil(w/(1-q*h/2));img.height=2*half;}
    // Inversion de la projection y’ = k y / (1 - q y), ligne par ligne.
    for(let i=-half;q&&i<half;i++){
      const y=i/(k+q*i),next=(i+1)/(k+q*(i+1));
      if(next<=-h/2||y>=h/2)continue;
      const width=w/(1-q*(y+next)/2);
      d.drawImage(src,0,y+h/2,w,next-y,(img.width-width)/2,i+half,width,1);
    }
    if(q)src.width=0;
    plane={key,img,w:box.w/(1-q*box.h/2),h:box.h*k/(1-q*box.h/2)};
    if(key){
      planes.delete(id);
      let pixels=img.width*img.height;
      for(const a of planes.values())pixels+=a.img.width*a.img.height;
      while(planes.size&&(pixels>6000000||planes.size>=6)){
        const oldest=planes.keys().next().value,old=planes.get(oldest).img;
        pixels-=old.width*old.height;planes.delete(oldest);
      }
      planes.set(id,plane);
    }
  }
  const {img,w,h}=plane,x=W*(.5+c.x),y=H*(.5+c.y),s=c.scale;
  ctx.save();ctx.globalAlpha*=c.opacity;
  ctx.drawImage(img,x-img.width*s/2,y-img.height*s/2,img.width*s,img.height*s);
  ctx.restore();
  return {x:x-w*s/2,y:y-h*s/2,w:w*s,h:h*s};
}

function paintTitle(ctx, c, local, W, H) {
  if (widgetOf(c)) return drawWidget(ctx,c,local,W,H);
  if (accentOf(c)) return drawAccent(ctx,c,local,W,H);
  if (editorialOf(c)) return drawEditorial(ctx,c,local,W,H);
  if (elementOf(c)) return drawElement(ctx,c,local,W,H);
  const st = { ...DEFAULT_STYLE, ...c.style };
  c.style = st;
  const S = Math.min(W, H);
  const k = c.scale;
  const speed = st.animSpeed || 1;
  const since = Math.max(0, local - c.in) * speed;
  const anim = st.textAnim;
  const unit = motionUnit(anim);
  const live = liveText(anim);
  const palette = st.palette?.length ? st.palette : DEFAULT_STYLE.palette;
  const mixes = st.mixWord && st.mixWord !== 'none' && !(c.words && c.words.length);
  const mixed = new Map(); // styles des mots mis en valeur, un par paragraphe
  let rank = 0; // rang du mot dans le titre, toutes lignes confondues

  const paras = paragraphsOf(c, st);
  const mainWords = paras.reduce((n, p) => n + (p.st === paras[0].st ? p.tokens.length : 0), 0);
  const timed = !!(c.words && c.words.length);
  let activeIdx = -1;
  if (timed) paras[0].tokens.forEach((tk, i) => { if (local >= tk.start) activeIdx = i; });
  if (st.mode === 'mot' && timed) paras[0].tokens = activeIdx >= 0 ? [{ ...paras[0].tokens[activeIdx], gi: activeIdx }] : [];

  // ---- mise en page ----
  const maxW = W * 0.86;
  const lines = [];
  let gi = 0, ci = 0; // index global des mots et des lettres (pour les décalages d'animation)
  const spreadP = anim === 'spread' ? easeOut(clamp01(since / 1.4)) : 1;
  paras.forEach((p, pi) => {
    const s = p.st;
    const px = Math.max(4, (s.size / 1000) * S * k);
    const ls = (s.letterSpacing || 0) * px + (anim === 'spread' ? (1 - spreadP) * px * 0.5 : 0);
    ctx.font = fontOf(s, px);
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${ls.toFixed(2)}px`;
    const space = ctx.measureText(' ').width;
    let cur = { tokens: [], w: 0 };
    const push = () => { if (cur.tokens.length || !p.tokens.length) lines.push({ ...cur, s, px, ls, space, lh: Math.max(px, ...cur.tokens.map((t) => (t.px || 0) * 0.86)) * s.lineHeight, pi }); cur = { tokens: [], w: 0 }; };
    p.tokens.forEach((tk) => {
      const ti = s === paras[0].st ? rank++ : -1;
      const special = mixes && ti >= 0 && (st.mixWord === 'first' ? ti === 0 : st.mixWord === 'odd' ? ti % 2 === 1 : ti === mainWords - 1);
      let w;
      if (special) {
        if (!mixed.has(s)) mixed.set(s, { ...s, color: st.mixColor, fill: 'solid', font: st.mixFont || s.font, weight: st.mixWeight ?? s.weight, italic: st.mixItalic, hollow: st.mixHollow, upper: false });
        tk = { ...tk, s: mixed.get(s), px: px * (st.mixSize || 1) };
        ctx.font = fontOf(tk.s, tk.px);
        w = ctx.measureText(tk.text).width;
        ctx.font = fontOf(s, px);
      } else w = ctx.measureText(tk.text).width;
      const add = (cur.tokens.length ? space : 0) + w;
      if (cur.tokens.length && cur.w + add > maxW) push();
      cur.w += (cur.tokens.length ? space : 0) + w;
      cur.tokens.push({ ...tk, w, gi: tk.gi ?? gi, ci });
      gi++;
      ci += tk.text.length + 1;
    });
    push();
  });
  if (!lines.some((l) => l.tokens.length)) return null;

  const mainPx = lines[0].px;
  const paraGap = mainPx * 0.12;
  let totalH = 0;
  lines.forEach((l, i) => { totalH += l.lh + (i > 0 && l.pi !== lines[i - 1].pi ? paraGap : 0); });
  const blockW = Math.max(...lines.map((l) => l.w));
  const cx = W / 2 + c.x * W;
  const cy = H / 2 + c.y * H;
  const top = cy - totalH / 2;
  let yy = top;
  lines.forEach((l, i) => {
    if (i > 0 && l.pi !== lines[i - 1].pi) yy += paraGap;
    l.y = yy + l.lh / 2;
    l.x = st.align === 'left' ? cx - blockW / 2 : st.align === 'right' ? cx + blockW / 2 - l.w : cx - l.w / 2;
    yy += l.lh;
  });
  const padX = mainPx * 0.35, padY = mainPx * 0.18;
  const box = { x: cx - blockW / 2 - padX, y: top - padY, w: blockW + padX * 2, h: totalH + padY * 2 };

  // remplissage : couleur ou dégradé étalé sur tout le bloc
  const grads = new Map();
  const fillFor = (s) => {
    const moving = live && liveStops(live, since, s.fill === 'gradient' ? s.grad[0] : s.color, st.multi ? palette : RAINBOW);
    if (moving) {
      const g = ctx.createLinearGradient(cx - blockW / 2, 0, cx + blockW / 2, mainPx * 0.4);
      moving.forEach(([at, col]) => g.addColorStop(at, col));
      return g;
    }
    if (s.fill !== 'gradient') return s.color;
    if (!grads.has(s)) {
      const g = s.gradDir === 'h'
        ? ctx.createLinearGradient(cx - blockW / 2, 0, cx + blockW / 2, 0)
        : ctx.createLinearGradient(0, top, 0, top + totalH);
      const stops = s.grad || ['#fff', '#999'];
      if (s.gradHard) stops.forEach((col, i) => { g.addColorStop(i / stops.length, col); g.addColorStop((i + 1) / stops.length, col); });
      else stops.forEach((col, i) => g.addColorStop(stops.length === 1 ? 0 : i / (stops.length - 1), col));
      grads.set(s, g);
    }
    return grads.get(s);
  };

  ctx.save();
  ctx.globalAlpha *= c.opacity;
  if(st.planeTilt){
    const angle=Math.min(78,Math.abs(st.planeTilt))*Math.PI/180;
    ctx.translate(cx,cy);
    if(ctx.projectPlane)ctx.projectPlane(Math.cos(angle),Math.min(slope(angle)/S,.62/(box.h+.19*S)));
    else ctx.scale(1,Math.cos(angle));
    ctx.translate(-cx,-cy);
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  if (unit === 'mask') animateUnit(ctx,anim,since,0,1,cx,cy,box.w,box.h,mainPx);
  if (live === 'breathe') {
    const z = 1 + 0.045 * Math.sin(since * 3);
    ctx.translate(cx, cy); ctx.scale(z, z); ctx.rotate(0.012 * Math.sin(since * 1.9)); ctx.translate(-cx, -cy);
  }

  // ---- apparition globale (flou, grésillement, glitch) ----
  let rgb = st.rgbSplit;
  let jitter = 0;
  if (anim === 'blur') {
    const p = easeOut(clamp01(since / 0.9));
    if (p < 1) ctx.filter = `blur(${((1 - p) * mainPx * 0.35).toFixed(1)}px)`;
    ctx.globalAlpha *= clamp01(p * 1.4);
  }
  if (anim === 'flicker') {
    const n = Math.floor(since * 18);
    const on = since > 1.1 ? (hash(Math.floor(since * 6)) > 0.06) : hash(n) > 0.45;
    ctx.globalAlpha *= on ? 1 : 0.15;
  }
  if (anim === 'glitch') {
    const n = Math.floor(since * 12);
    const strong = since < 0.5 || hash(n) > 0.9;
    rgb = Math.max(rgb, strong ? 70 : 12);
    jitter = strong ? mainPx * 0.12 : 0;
  }

  // ---- fonds ----
  if (st.bg) {
    ctx.save();
    if (unit && isMore(anim)) {
      // le fond s'ouvre avant l'arrivée des lettres
      const q = clamp01(since / 0.36);
      if (q < 1) { const z = Math.max(0.01, easeBack(q)); ctx.globalAlpha *= clamp01(q * 4); ctx.translate(cx, cy); ctx.scale(z, 0.4 + 0.6 * z); ctx.translate(-cx, -cy); }
    }
    ctx.fillStyle = hexToRgba(st.bgColor, st.bgOpacity);
    if (MORE_BGS[st.bgShape]) {
      paintBg(ctx, st.bgShape, { lines: lines.filter((l) => l.tokens.length), box, em: mainPx, fill: ctx.fillStyle, second: st.decoColor, line: st.color });
    } else if (st.bgShape === 'block') {
      roundRect(ctx, box.x, box.y, box.w, box.h, mainPx * 0.25);
      ctx.fill();
    } else {
      for (const l of lines) {
        if (!l.tokens.length) continue;
        const ph = l.px * 0.35, pv = l.px * 0.12;
        if (st.bgShape === 'marker') {
          ctx.save();
          ctx.translate(l.x + l.w / 2, l.y);
          ctx.transform(1, 0, -0.12, 1, 0, 0);
          roundRect(ctx, -l.w / 2 - ph * 0.6, -l.lh * 0.3, l.w + ph * 1.2, l.lh * 0.72, l.px * 0.08);
          ctx.fill();
          ctx.restore();
        } else {
          const r = st.bgShape === 'pill' ? l.lh : l.px * 0.2;
          roundRect(ctx, l.x - ph, l.y - l.lh / 2 - pv / 2, l.w + ph * 2, l.lh + pv, r);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // ---- décors ----
  if (st.deco !== 'none') {
    const dp = easeOut(clamp01(since / 0.7));
    const th = Math.max(2, mainPx * 0.08);
    ctx.save();
    ctx.fillStyle = st.decoColor;
    ctx.strokeStyle = st.decoColor;
    ctx.lineWidth = th;
    const L = box.x + padX * 0.3, R = box.x + box.w - padX * 0.3;
    if (st.deco === 'underline') {
      const w = (R - L) * dp;
      const x0 = st.align === 'left' ? L : st.align === 'right' ? R - w : (L + R) / 2 - w / 2;
      roundRect(ctx, x0, box.y + box.h + th * 0.2, w, th, th / 2); ctx.fill();
    } else if (st.deco === 'bar') {
      const h = (box.h - padY) * dp;
      roundRect(ctx, box.x - th * 1.2, box.y + padY / 2, th * 1.4, h, th); ctx.fill();
    } else if (st.deco === 'brackets') {
      const len = mainPx * 0.55 * dp, x1 = box.x, y1 = box.y, x2 = box.x + box.w, y2 = box.y + box.h;
      ctx.beginPath();
      ctx.moveTo(x1, y1 + len); ctx.lineTo(x1, y1); ctx.lineTo(x1 + len, y1);
      ctx.moveTo(x2 - len, y1); ctx.lineTo(x2, y1); ctx.lineTo(x2, y1 + len);
      ctx.moveTo(x2, y2 - len); ctx.lineTo(x2, y2); ctx.lineTo(x2 - len, y2);
      ctx.moveTo(x1 + len, y2); ctx.lineTo(x1, y2); ctx.lineTo(x1, y2 - len);
      ctx.stroke();
    } else if (st.deco === 'lines') {
      const l0 = lines[0], gap = mainPx * 0.45, len = mainPx * 1.6 * dp;
      ctx.lineWidth = Math.max(1.5, th * 0.5);
      ctx.beginPath();
      ctx.moveTo(l0.x - gap, l0.y); ctx.lineTo(l0.x - gap - len, l0.y);
      ctx.moveTo(l0.x + l0.w + gap, l0.y); ctx.lineTo(l0.x + l0.w + gap + len, l0.y);
      ctx.stroke();
    } else if (st.deco === 'frame') {
      ctx.globalAlpha *= dp;
      ctx.lineWidth = Math.max(1.5, th * 0.6);
      roundRect(ctx, box.x, box.y, box.w, box.h, mainPx * 0.2); ctx.stroke();
    } else paintDeco(ctx, st.deco, dp, box, mainPx);
    ctx.restore();
  }

  // ---- texte ----
  const perLetter = unit === 'letter' || anim === 'typewriter' || anim === 'letters' || anim === 'bounce' || anim === 'wave'
    || (live && ['boil', 'hop', 'sway', 'floaty', 'colorstep'].includes(live)) || st.multi || st.tile !== 'none' || st.jiggle > 0 || !!st.arc;
  const blockColors = [st.decoColor, ...palette];
  const typed = anim === 'typewriter' ? Math.floor(since * 22) : Infinity;
  let cursorAt = null;
  const drawLines = (over) => lines.forEach((l, li) => {
    if (!l.tokens.length) return;
    const s = over ? { ...l.s, ...over } : l.s;
    const u = { px: l.px, S, k };
    ctx.save();
    ctx.font = fontOf(s, l.px);
    if (unit === 'line') animateUnit(ctx,anim,since,li,lines.length,l.x+l.w/2,l.y,l.w+padX*2,l.lh,l.px,blockColors);
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${l.ls.toFixed(2)}px`;
    let dy = 0;
    if (anim === 'rise') {
      const p = easeOut(clamp01((since - li * 0.12) / 0.55));
      ctx.beginPath();
      ctx.rect(box.x - W, l.y - l.lh / 2 - l.px * 0.1, box.w + W * 2, l.lh + l.px * 0.25);
      ctx.clip();
      dy = (1 - p) * l.lh;
    }
    const jx = jitter ? (hash(Math.floor(since * 12) + li * 7) - 0.5) * 2 * jitter : 0;
    let x = l.x + jx;
    for (const tk of l.tokens) {
      const isActive = timed && st.mode === 'karaoke' && tk.gi === activeIdx;
      const ts = tk.s ? (over ? { ...tk.s, ...over } : tk.s) : s;
      const tokFill = isActive && st.highlightMode !== 'scale' ? st.highlight : fillFor(tk.s || l.s);
      ctx.save();
      const tu = tk.s ? { ...u, px: tk.px } : u;
      if (tk.s) ctx.font = fontOf(tk.s, tk.px);
      if (unit === 'word') animateUnit(ctx,anim,since,tk.gi,gi,x+tk.w/2,l.y,tk.w,l.lh,l.px);
      let alpha = 1;
      if (anim === 'words') {
        const p = clamp01((since - tk.gi * 0.13) / 0.32);
        alpha = clamp01(p * 3);
        const sc = Math.max(0.01, easeBack(p));
        ctx.translate(x + tk.w / 2, l.y + dy);
        ctx.scale(sc, sc);
        ctx.translate(-(x + tk.w / 2), -(l.y + dy));
      }
      if (isActive && st.highlightMode === 'box') {
        ctx.fillStyle = st.highlightBg;
        roundRect(ctx, x - l.px * 0.14, l.y + dy - l.lh / 2 + l.px * 0.02, tk.w + l.px * 0.28, l.lh - l.px * 0.04, l.px * 0.18);
        ctx.fill();
      }
      if (isActive && st.highlightMode === 'scale') {
        ctx.translate(x + tk.w / 2, l.y + dy);
        ctx.scale(1.14, 1.14);
        ctx.translate(-(x + tk.w / 2), -(l.y + dy));
      }
      ctx.globalAlpha *= alpha;
      if (perLetter) {
        let lx = x;
        [...tk.text].forEach((ch, j) => {
          const idx = tk.ci + j;
          const cw = ctx.measureText(ch).width;
          if (idx < typed) {
            let a = 1, ly = l.y + dy;
            if (anim === 'letters') { const p = clamp01((since - idx * 0.035) / 0.3); a = p; ly += (1 - easeOut(p)) * l.px * 0.45; }
            if (anim === 'bounce') { const p = clamp01((since - idx * 0.045) / 0.45); a = clamp01(p * 4); ly += (1 - easeBack(p)) * l.px * 0.9; }
            if (anim === 'wave') ly += Math.sin(since * 5 + idx * 0.45) * l.px * 0.09;
            const mid = lx + (cw - l.ls) / 2;
            const order = st.mode === 'mot' && timed ? idx : idx - tk.gi; // sans compter les espaces
            const hue = st.multi || live === 'colorstep' ? palette[Math.max(0, order + (live === 'colorstep' ? Math.floor(since * 4) : 0)) % palette.length] : null;
            const tiled = st.tile !== 'none';
            if (a > 0.001) {
              ctx.save();
              ctx.globalAlpha *= a;
              if (st.arc) {
                // les lettres suivent un cercle dont la corde est la largeur de la ligne
                const R = l.w / (st.arc * Math.PI / 180), z = (mid - l.x - l.w / 2) / R;
                ctx.translate(l.x + l.w / 2 + R * Math.sin(z), ly + R * (1 - Math.cos(z)) - R * (1 - Math.cos(l.w / 2 / R)) / 2);
                ctx.rotate(z);
                ctx.translate(-mid, -ly);
              }
              if (unit === 'letter') animateUnit(ctx,anim,since,idx,ci-1,mid,ly,cw,l.lh,l.px,blockColors);
              const m = live && liveLetter(live, since, idx, l.px);
              if (m || st.jiggle > 0) {
                const g = (st.jiggle || 0) / 100;
                ctx.translate(mid + (m?.dx || 0), ly + (m?.dy || 0) + (hash(idx * 3 + 4) - 0.5) * g * l.px * 0.22);
                ctx.rotate((m?.rot || 0) + (hash(idx * 7 + 1) - 0.5) * g * 0.42);
                if (m) ctx.scale(m.s, m.s);
                ctx.translate(-mid, -ly);
              }
              if (tiled) paintTile(ctx, st.tile, mid, ly, cw - l.ls, tu.px, hue || st.tileColor, idx);
              paint(ctx, ch, lx, ly, ts, tu, hue && !tiled && !(isActive && st.highlightMode !== 'scale') ? hue : tokFill, rgb);
              if (tiled && st.tile === 'flip') flipSeam(ctx, mid, ly, cw - l.ls, tu.px);
              ctx.restore();
            }
            if (anim === 'typewriter') cursorAt = { x: lx + cw, y: l.y + dy, h: l.px };
          }
          lx += cw;
        });
      } else {
        paint(ctx, tk.text, x, l.y + dy, ts, tu, tokFill, rgb);
      }
      ctx.restore();
      x += tk.w + l.space;
    }
    ctx.restore();
  });
  const ghost = { hollow: true, shadow: false, glow: 0, extrude: 0, hardShadow: 0, stroke2W: 0, strokeW: Math.max(1.6, st.size * 0.012), stroke: st.fill === 'gradient' ? st.grad[0] : st.color };
  if (st.echo > 0) {
    // répétitions en contour, de plus en plus légères
    const q = unit && isMore(anim) ? easeOut(clamp01((since - 0.3) / 0.9)) : 1;
    for (let i = Math.round(st.echo); i > 0; i--) for (const side of [-1, 1]) {
      ctx.save();
      ctx.globalAlpha *= (0.8 - i * 0.18) * q;
      ctx.translate(0, side * i * (totalH * 0.8) * q);
      drawLines(ghost);
      ctx.restore();
    }
  }
  const passes = unit === 'pass' ? textPasses(anim, since, box, mainPx) : null;
  if (!passes) drawLines();
  else for (const o of passes) {
    if (!(o.alpha > 0.004)) continue;
    ctx.save();
    if (o.clip) { ctx.beginPath(); ctx.rect(...o.clip); ctx.clip(); }
    ctx.globalAlpha *= o.alpha;
    ctx.translate(o.dx || 0, o.dy || 0);
    drawLines(o.hollow ? ghost : null);
    ctx.restore();
  }
  // curseur clignotant de la machine à écrire
  if (anim === 'typewriter' && cursorAt && Math.floor(since * 2.5) % 2 === 0) {
    ctx.fillStyle = st.fill === 'gradient' ? st.grad[0] : st.color;
    ctx.fillRect(cursorAt.x + cursorAt.h * 0.05, cursorAt.y - cursorAt.h * 0.42, Math.max(2, cursorAt.h * 0.07), cursorAt.h * 0.84);
  }
  ctx.restore();
  if(st.planeTilt){
    const height=Math.cos(Math.min(78,Math.abs(st.planeTilt))*Math.PI/180);
    box.y=cy+(box.y-cy)*height;box.h*=height;
  }
  // tout ce qui dépasse du texte compte dans la zone à saisir et à enregistrer
  const bent = st.arc ? Math.abs(blockW * Math.tan(st.arc * Math.PI / 720)) / 2 : 0;
  const more = mainPx * Math.max(DECO_PAD[st.deco] || 0, st.bg && MORE_BGS[st.bgShape] ? 0.75 : 0, st.tile !== 'none' ? 0.3 : 0);
  const tall = bent + (st.echo > 0 ? Math.round(st.echo) * totalH * 0.8 : 0) + more;
  return more || tall ? { x: box.x - more, y: box.y - tall, w: box.w + more * 2, h: box.h + tall * 2 } : box;
}

/**
 * Regroupe des mots horodatés (temps de la timeline) en sous-titres.
 * Coupe après `maxWords` mots, sur une pause, une ponctuation forte ou au-delà de `maxDur` secondes.
 */
export function groupWords(words, { maxWords = 4, maxDur = 3, pause = 0.5 } = {}) {
  const segs = [];
  let cur = [];
  const flush = () => { if (cur.length) segs.push(cur); cur = []; };
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i + 1];
    const endsSentence = /[.!?…]$/.test(w.text);
    const tooLong = w.end - cur[0].start >= maxDur;
    const gap = next ? next.start - w.end : Infinity;
    if (cur.length >= maxWords || endsSentence || tooLong || gap > pause) flush();
  });
  flush();
  return segs.map((ws, i) => {
    const start = ws[0].start;
    let end = Math.max(ws[ws.length - 1].end, start + 0.3);
    const next = segs[i + 1];
    // pas de clignotement entre deux sous-titres proches, et jamais de chevauchement
    if (next && next[0].start - end < 0.3) end = Math.max(start + 0.05, next[0].start);
    return {
      start,
      end,
      words: ws.map((w) => ({ text: w.text, start: w.start - start, end: w.end - start })),
    };
  });
}
