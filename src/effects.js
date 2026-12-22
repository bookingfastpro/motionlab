import {sceneKeys,invalidateScene,followsZoom} from './sceneDamping.js';
import {lutSettings,lutCube,sampleLut} from './luts.js';
// Effets visuels : images clés, animations, transitions, filtres couleur, fond vert, masques.
import { FILTERS } from './filters.js';
import { motionPose } from './movements.js';

// ---------- outils ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ease = {
  linear: (p) => p,
  out: (p) => 1 - Math.pow(1 - p, 3),
  in: (p) => p * p * p,
  inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
  back: (p) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
};
const local = (c, t) => c.in + (t - c.start) * c.speed; // temps « source » du clip
const clipLen = (c) => (c.out - c.in) / c.speed;

// ---------- images clés ----------
export const KEYED = ['x', 'y', 'scale', 'rot', 'opacity'];
const DEF = { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 };
const KEY_EPS = 1 / 60;

// Tangente monotone commune aux deux segments. La vitesse s'annule à un
// changement de direction, sans dépasser les positions choisies.
function tangent(a,b,c,key) {
  if (!a || !c) return 0;
  const left=b.t-a.t, right=c.t-b.t;
  if (!(left>0 && right>0)) return 0;
  const u=(b[key]-a[key])/left, v=(c[key]-b[key])/right;
  if (!(u*v>0)) return 0;
  return 3*(left+right)/((2*right+left)/u+(right+2*left)/v);
}

/** Valeur d'une propriété animable à l'instant t (timeline). */
export function valueAt(c, key, t) {
  const keys = c.sceneSource?sceneKeys(c):c.keys;
  if (!keys || !keys.length) return c[key] ?? DEF[key];
  const lt = local(c, t);
  if (lt <= keys[0].t) return keys[0][key];
  const last = keys[keys.length - 1];
  if (lt >= last.t) return last[key];
  let i = 0, hi = keys.length - 1;
  while (i+1<hi) {
    const mid=(i+hi)>>1;
    if(keys[mid].t<lt)i=mid;
    else hi=mid;
  }
  const a=keys[i],b=keys[hi],p=(lt-a.t)/(b.t-a.t);
  if (keys.length>2 && (key==='x'||key==='y') && !c.sceneSource && !c.tracking && !c.frame && !c.linkId) {
    const m=tangent(keys[i-1],a,b,key),n=tangent(a,b,keys[hi+1],key);
    return a[key]+(b[key]-a[key])*p*p*(3-2*p)+(b.t-a.t)*p*(1-p)*((1-p)*m-p*n);
  }
  return a[key]+(b[key]-a[key])*(c.sceneSource?p:ease.inOut(p));
}
export const propsAt = (c, t) => Object.fromEntries(KEYED.map((k) => [k, valueAt(c, k, t)]));
export function keyAt(c,t) {
  const at=local(c,t);
  let nearest=null,distance=KEY_EPS;
  for(const k of c.keys||[]){
    const d=Math.abs(k.t-at);
    if(d<distance){ nearest=k;distance=d; }
    if(k.t>=at)break;
  }
  return nearest;
}

// Correction explicite des anciens gestes enregistrés pendant la lecture.
// Les extrémités, les pauses entre gestes et les autres propriétés restent intactes.
function closeKeys(c,a,k,b){
  return a&&b&&a.t>=c.in&&b.t<=c.out&&k.t>a.t&&b.t>k.t&&
    Math.max(k.t-a.t,b.t-k.t)<=.1*c.speed+1e-8;
}
export function canSmoothPositions(c){
  return !c.sceneSource&&!c.tracking&&!c.frame&&!c.linkId&&
    !!c.keys?.some((k,i,ks)=>closeKeys(c,ks[i-1],k,ks[i+1]));
}
export function smoothPositions(c){
  if(!canSmoothPositions(c))return c.keys;
  const keys=c.keys;
  let path=keys.map(k=>({...k}));
  // Une alternance rapide de petites corrections peut laisser un rebond
  // aux extrémités d'un filtre centré. Rejoindre les deux bornes dans ce
  // seul cas, axe par axe, en conservant les grands allers-retours.
  for(const axis of ['x','y']){
    let start=0;
    for(let i=1;i<keys.length;i++){
      const a=keys[i-1],k=keys[i],b=keys[i+1];
      if(closeKeys(c,a,k,b)&&(k[axis]-a[axis])*(b[axis]-k[axis])<0)continue;
      if(i-start>=5){
        const first=keys[start];
        const line=t=>first[axis]+(k[axis]-first[axis])*(t-first.t)/(k.t-first.t);
        let small=true;
        for(let j=start+1;j<i;j++)if(Math.abs(keys[j][axis]-line(keys[j].t))>.015){small=false;break;}
        if(small)for(let j=start+1;j<i;j++)path[j][axis]=line(keys[j].t);
      }
      start=i;
    }
  }
  for(let pass=0;pass<2;pass++){
    path=path.map((k,i)=>{
      const a=path[i-1],b=path[i+1];
      if(!closeKeys(c,a,k,b))return k;
      const p=(k.t-a.t)/(b.t-a.t);
      const mid=key=>(k[key]+a[key]*(1-p)+b[key]*p)/2;
      return {...k,x:mid('x'),y:mid('y')};
    });
  }
  return path;
}

/** Change une propriété ; si le clip a des images clés, crée/modifie celle du curseur. */
export function setKeyed(c, key, v, t) {
  if (!c.keys || !c.keys.length) { c[key] = v; return; }
  if(c.sceneSource&&((key==='scale'&&!followsZoom(c))||(key==='rot'&&c.sceneLocked))){
    placeInScene(c,key,v,t,c.sceneAspect||1);
    return;
  }
  let k = keyAt(c, t);
  if (!k) {
    k = { t: local(c, t), ...propsAt(c, t) };
    c.keys.push(k);
    c.keys.sort((a, b) => a.t - b.t);
  }
  k[key] = v;
  if(c.sceneSource)invalidateScene(c.keys);
}

// Un geste sur un titre suivi déplace son ancrage dans le plan du décor.
// Les commandes d'images clés explicites continuent d'éditer un seul instant.
export function placeInScene(c,key,value,time,aspect){
  if(!c.sceneSource||!c.keys?.length||!['x','y','scale','rot'].includes(key)){
    setKeyed(c,key,value,time);return;
  }
  const base=propsAt(c,time);
  const delta=value-base[key];
  if(Math.abs(delta)<1e-10)return;
  invalidateScene(c.keys);
  for(const k of c.keys){
    if(key==='scale')k.scale*=value/Math.max(.001,base.scale);
    else if(key==='rot')k.rot+=delta;
    else{
      const angle=c.sceneLocked&&!c.sceneOrigin?0:(k.rot-base.rot)*Math.PI/180;
      const d=!followsZoom(c)&&!c.sceneOrigin?delta:delta*k.scale/Math.max(.001,base.scale);
      if(key==='x'){k.x+=d*Math.cos(angle);k.y+=d*Math.sin(angle)*aspect;}
      else{k.x-=d*Math.sin(angle)/aspect;k.y+=d*Math.cos(angle);}
    }
  }
}

/** Ajoute une image clé au curseur, ou la retire si elle existe déjà. */
export function toggleKey(c, t) {
  const k = keyAt(c, t);
  if (k) {
    const vals = propsAt(c, t);
    c.keys = c.keys.filter((x) => x !== k);
    if (!c.keys.length) { Object.assign(c, vals); c.keys = null; }
    return false;
  }
  const vals = propsAt(c, t);
  c.keys = [...(c.keys || []), { t: local(c, t), ...vals }].sort((a, b) => a.t - b.t);
  return true;
}
/** Temps (timeline) des images clés du clip. */
export const keyTimes = (c) => (c.keys || []).map((k) => c.start + (k.t - c.in) / c.speed).filter((x) => x >= c.start - 1e-6 && x <= c.start + clipLen(c) + 1e-6);
export function visibleKeys(c,px){
  const times=keyTimes(c);
  if(!c.sceneSource)return times;
  let previous=-Infinity;
  return times.filter((t,i)=>{
    if(i===times.length-1)return true;
    if((t-previous)*px<15)return false;
    previous=t;return true;
  });
}
export function keyNav(c,time) {
  const times = keyTimes(c);
  const on = !!keyAt(c,time);
  const margin = KEY_EPS / c.speed;
  const previous = times.filter(t => t <= time - margin).pop();
  const next = times.find(t => t >= time + margin);
  return {times, on, previous, next};
}


// ---------- animations d'entrée / sortie / en boucle ----------
export const ANIMS = {
  none: 'Aucune', fade: 'Fondu', zoomIn: 'Zoom avant', zoomOut: 'Zoom arrière', pop: 'Rebond',
  slideLeft: 'Glisser depuis la gauche', slideRight: 'Glisser depuis la droite', slideUp: 'Monter depuis le bas',
  slideDown: 'Descendre depuis le haut', spin: 'Tourbillon', blur: 'Flou',
  flipX: 'Carte retournée', flipY: 'Bascule verticale', elastic: 'Élastique', stretch: 'Étirement', drop: 'Chute avec rebond',
  roll: 'Roulade', stamp: 'Coup de tampon', fold: 'Dépliage', whip: 'Coup de fouet', hang: 'Panneau suspendu',
};
export const LOOPS = { none: 'Aucune', kenburns: 'Zoom lent (Ken Burns)', pulse: 'Pulsation', shake: 'Secousse', swing: 'Balancement', float: 'Flottement',
  jelly: 'Gelée', heart: 'Battement de cœur', metronome: 'Métronome', stopmo: 'Image par image', orbit: 'Orbite', turn: 'Tourniquet', hop: 'Petits sauts' };

const neutral = () => ({ alpha: 1, dx: 0, dy: 0, scale: 1, rot: 0, blur: 0, sx: 1, sy: 1 });
// une image vue exactement par la tranche n'aurait plus de matrice inversible
const axis = (v) => (Math.abs(v) < 0.02 ? (v < 0 ? -0.02 : 0.02) : v);
const bounceOut = (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
function merge(a, b) {
  return { alpha: a.alpha * b.alpha, dx: a.dx + b.dx, dy: a.dy + b.dy, scale: a.scale * b.scale, rot: a.rot + b.rot, blur: a.blur + b.blur, sx: a.sx * (b.sx ?? 1), sy: a.sy * (b.sy ?? 1) };
}

/** Effet d'une animation à l'avancement q (0 = invisible/au départ, 1 = en place). */
export function animShape(type, q) {
  const f = neutral();
  const e = ease.out(q);
  switch (type) {
    case 'fade': f.alpha = q; break;
    case 'zoomIn': f.scale = 0.4 + 0.6 * e; f.alpha = Math.min(1, q * 2); break;
    case 'zoomOut': f.scale = 1.6 - 0.6 * e; f.alpha = Math.min(1, q * 2); break;
    case 'pop': f.scale = Math.max(0.01, ease.back(q)); f.alpha = Math.min(1, q * 3); break;
    case 'slideLeft': f.dx = -(1 - e); f.alpha = Math.min(1, q * 3); break;
    case 'slideRight': f.dx = 1 - e; f.alpha = Math.min(1, q * 3); break;
    case 'slideUp': f.dy = 1 - e; f.alpha = Math.min(1, q * 3); break;
    case 'slideDown': f.dy = -(1 - e); f.alpha = Math.min(1, q * 3); break;
    case 'spin': f.rot = -180 * (1 - e); f.scale = 0.3 + 0.7 * e; f.alpha = Math.min(1, q * 2); break;
    case 'blur': f.blur = 30 * (1 - e); f.alpha = q; break;
    case 'flipX': f.sx = axis(Math.cos(Math.PI * 1.5 * (1 - e))); f.alpha = Math.min(1, q * 4); break;
    case 'flipY': f.sy = axis(Math.cos(Math.PI * 1.5 * (1 - e))); f.alpha = Math.min(1, q * 4); break;
    case 'elastic': { const w = Math.sin(q * Math.PI * 5) * (1 - q) ** 2; f.scale = Math.max(0.02, e); f.sx = 1 + 0.45 * w; f.sy = 1 - 0.45 * w; f.alpha = Math.min(1, q * 5); break; }
    case 'stretch': { const u = (1 - q) ** 3; f.sx = 1 + 1.8 * u; f.sy = axis(1 - 0.85 * u); f.alpha = Math.min(1, q * 4); break; }
    case 'drop': f.dy = -(1 - bounceOut(q)); f.alpha = Math.min(1, q * 6); break;
    case 'roll': f.dx = -(1 - e); f.rot = -270 * (1 - e); f.alpha = Math.min(1, q * 4); break;
    case 'stamp': { const k = Math.min(1, q * 1.8); f.scale = 1 + 1.6 * (1 - k) ** 2 - (k === 1 ? 0.07 * Math.sin((q - 0.556) * 21) * (1 - q) * 2 : 0); f.rot = -14 * (1 - k); f.alpha = Math.min(1, q * 3); break; }
    case 'fold': f.sx = axis(ease.out(Math.min(1, q * 1.7))); f.sy = axis(0.06 + 0.94 * ease.out(Math.max(0, q * 1.9 - 0.9))); f.alpha = Math.min(1, q * 6); break;
    case 'whip': { const u = (1 - q) ** 4; f.dx = 1.3 * u; f.sx = 1 + 0.9 * u; f.alpha = Math.min(1, q * 5); break; }
    case 'hang': f.rot = -58 * (1 - q) ** 3 + 9 * Math.sin(q * Math.PI * 4) * (1 - q); f.dy = -0.3 * (1 - q) ** 3; f.alpha = Math.min(1, q * 4); break;
  }
  return f;
}

/** Transformation due aux animations à l'instant t. dx/dy en fraction de l'image, rot en degrés, blur en px (sur 1000). */
export function animFx(c, t) {
  let f = neutral();
  const since = t - c.start;
  const until = c.start + clipLen(c) - t;
  if(c.motion){
    const pose=motionPose(c.motion,since,clipLen(c));
    if(pose) f=merge(f,pose);
  }
  if (c.animIn && c.animIn.type !== 'none' && since < c.animIn.dur) f = merge(f, animShape(c.animIn.type, clamp(since / c.animIn.dur, 0, 1)));
  if (c.animOut && c.animOut.type !== 'none' && until < c.animOut.dur) f = merge(f, animShape(c.animOut.type, clamp(until / c.animOut.dur, 0, 1)));
  const loop = c.animLoop?.type;
  if (loop && loop !== 'none') {
    const sp = c.animLoop.speed || 1;
    const g = neutral();
    const s = since * sp;
    if (loop === 'kenburns') g.scale = 1 + 0.18 * clamp(since / clipLen(c), 0, 1);
    if (loop === 'pulse') g.scale = 1 + 0.05 * Math.sin(s * Math.PI * 3);
    if (loop === 'shake') { g.dx = 0.008 * Math.sin(s * 53) + 0.005 * Math.sin(s * 31); g.dy = 0.008 * Math.cos(s * 47); g.rot = 0.8 * Math.sin(s * 41); }
    if (loop === 'swing') g.rot = 6 * Math.sin(s * Math.PI * 1.6);
    if (loop === 'float') g.dy = 0.015 * Math.sin(s * Math.PI * 1.2);
    if (loop === 'jelly') { const w = Math.sin(s * Math.PI * 3); g.sx = 1 + 0.045 * w; g.sy = 1 - 0.045 * w; g.rot = 1.2 * Math.sin(s * Math.PI * 1.1); }
    if (loop === 'heart') { const w = (x) => Math.max(0, Math.cos(s * Math.PI * 1.8 - x)) ** 12; g.scale = 1 + 0.11 * w(0) + 0.07 * w(1.15); }
    if (loop === 'metronome') g.rot = 7 * Math.tanh(3 * Math.sin(s * Math.PI * 2)) / Math.tanh(3);
    if (loop === 'stopmo') { const n = Math.floor(s * 8), h = (k) => { const v = Math.sin((n + 1) * k) * 4375.5; return v - Math.floor(v) - 0.5; }; g.rot = 4 * h(78.2); g.dx = 0.012 * h(37.7); g.dy = 0.012 * h(91.3); g.scale = 1 + 0.03 * h(12.9); }
    if (loop === 'orbit') { g.dx = 0.022 * Math.cos(s * Math.PI * 1.1); g.dy = 0.022 * Math.sin(s * Math.PI * 1.1); }
    if (loop === 'turn') g.sx = axis(Math.cos(s * Math.PI * 1.1));
    if (loop === 'hop') { const j = Math.abs(Math.sin(s * Math.PI * 1.5)), k = (1 - j) ** 5; g.dy = 0.02 - 0.06 * j; g.sx = 1 + 0.1 * k; g.sy = 1 - 0.13 * k; }
    f = merge(f, g);
  }
  return f;
}

// ---------- transitions ----------
export const TRANSITIONS = {
  none: 'Aucune', fade: 'Fondu enchaîné', black: 'Fondu au noir', white: 'Flash blanc', slideLeft: 'Glissement ←',
  slideRight: 'Glissement →', slideUp: 'Glissement ↑', zoom: 'Zoom', blur: 'Flou', wipe: 'Rideau', circle: 'Cercle',
};
/**
 * Pour l'avancement p (0→1) d'une transition : effets à appliquer au plan sortant, au plan entrant,
 * et éventuel voile de couleur par-dessus.
 */
export function transitionFx(type, p) {
  const out = neutral(), inn = neutral();
  let overlay = null, clipIn = null;
  const e = ease.inOut(p);
  switch (type) {
    case 'fade': inn.alpha = e; break;
    case 'black': case 'white':
      out.alpha = p < 0.5 ? 1 : 0;
      inn.alpha = p < 0.5 ? 0 : 1;
      overlay = { color: type === 'black' ? '#000' : '#fff', alpha: (1 - Math.abs(p * 2 - 1)) ** (type === 'white' ? 1.5 : 1) };
      break;
    case 'slideLeft': out.dx = -e; inn.dx = 1 - e; break;
    case 'slideRight': out.dx = e; inn.dx = -(1 - e); break;
    case 'slideUp': out.dy = -e; inn.dy = 1 - e; break;
    case 'slideDown': out.dy = e; inn.dy = -(1 - e); break;
    case 'zoom': out.scale = 1 + e * 1.5; out.alpha = 1 - e; inn.scale = 0.6 + 0.4 * e; inn.alpha = e; break;
    case 'blur': out.blur = 40 * Math.min(1, p * 2); out.alpha = p < 0.5 ? 1 : 2 - p * 2; inn.blur = 40 * Math.max(0, 1 - (p - 0.5) * 2); inn.alpha = p < 0.5 ? 0 : p * 2 - 1; break;
    case 'wipe': clipIn = { kind: 'rect', p: e }; break;
    case 'circle': clipIn = { kind: 'circle', p: e }; break;
  }
  return { out, inn, overlay, clipIn };
}

// ---------- couleur et filtres ----------
export { FILTERS };
const FILTER_MAP = Object.fromEntries(FILTERS.map((f) => [f.id, f]));
export const filterById = (id) => FILTER_MAP[id] || null;

/** Réglages manuels de l'onglet Couleur (s'ajoutent au filtre). */
export const COLOR_DEF = { brightness: 0, contrast: 0, saturation: 0, temperature: 0, hue: 0, vignette: 0, blur: 0, sharpen: 0 };
// réglages numériques qu'un filtre peut utiliser (0 = neutre), mis à l'échelle par l'intensité
const LOOK_NUM = ['brightness', 'contrast', 'saturation', 'temperature', 'tint', 'hue', 'sepia', 'fade', 'vignette', 'blur', 'sharpen',
  'clarity', 'grain', 'bloom', 'scanlines', 'rgbShift', 'shadowAmt', 'highlightAmt', 'duoAmt', 'leak'];
export const FILTER_PRESETS = {}; // ancien nom, gardé pour compatibilité

/** Rendu final d'un clip : filtre (× intensité) + réglages manuels. */
export function lookOf(c) {
  const f = c.filter?.id ? FILTER_MAP[c.filter.id] : null;
  const k = f ? (c.filter.amount ?? 100) / 100 : 0;
  const col = c.color || {};
  const L = {};
  const lut = lutSettings(c.lut);
  if (lut?.amount) L.lut = lut;
  for (const key of LOOK_NUM) L[key] = (f?.p[key] || 0) * k + (col[key] || 0);
  // onglet Qualité : réduction du bruit et amélioration (netteté + clarté dosées)
  const q = c.quality || {};
  L.denoise = q.denoise || 0;
  L.wb = null;
  const au = q.auto;
  if (au && au.on !== false) { // ajustement automatique, dosé par son intensité
    const a = (au.amount ?? 100) / 100;
    L.brightness += (au.brightness || 0) * a;
    L.contrast += (au.contrast || 0) * a;
    L.saturation += (au.saturation || 0) * a;
    if (au.wb) L.wb = au.wb.map((g) => 1 + (g - 1) * a);
  }
  const e = q.enhance || 0;
  if (e) { L.sharpen += e * 0.45; L.clarity += e * 0.35; L.saturation += e * 0.06; L.contrast += e * 0.04; }
  if (f) {
    L.posterize = k > 0.3 ? f.p.posterize || 0 : 0;
    L.shadowColor = f.p.shadowColor; L.highlightColor = f.p.highlightColor;
    L.duo = f.p.duo; L.leakColor = f.p.leakColor;
  }
  return L;
}
export const colorOf = lookOf;

/** Filtre CSS du canvas (rapide) : luminosité, contraste, saturation, teinte, sépia, flou. */
export function cssFilter(col, extraBlur, S) {
  const parts = [];
  if (col.brightness) parts.push(`brightness(${Math.max(0, 1 + col.brightness / 100)})`);
  if (col.contrast) parts.push(`contrast(${Math.max(0, 1 + col.contrast / 100)})`);
  if (col.saturation) parts.push(`saturate(${Math.max(0, 1 + col.saturation / 100)})`);
  if (col.sepia) parts.push(`sepia(${Math.min(1, col.sepia / 100)})`);
  if (col.hue) parts.push(`hue-rotate(${col.hue * 1.8}deg)`);
  const blur = ((col.blur || 0) * 2 + (extraBlur || 0)) * (S / 1000);
  if (blur > 0.3) parts.push(`blur(${blur.toFixed(1)}px)`);
  return parts.length ? parts.join(' ') : 'none';
}

/** Ce clip a-t-il besoin d'un traitement pixel par pixel ? */
export const needsPixels = (c) => {
  const L = lookOf(c);
  return !!(L.lut || L.wb || L.denoise || L.temperature || L.tint || L.vignette || L.sharpen || L.clarity || L.fade || L.grain || L.bloom || L.scanlines
    || L.rgbShift || L.shadowAmt || L.highlightAmt || L.duoAmt || L.leak || L.posterize || c.chroma?.on);
};

const rgbOf = (hex) => { const n = parseInt(String(hex || '#000000').slice(1), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
let tmp = null, tmpCtx = null;
function tmpCanvas(w, h) {
  if (!tmp) { tmp = typeof document==='undefined'?new OffscreenCanvas(w,h):document.createElement('canvas'); tmpCtx = tmp.getContext('2d', { willReadFrequently: true }); }
  if (tmp.width !== w || tmp.height !== h) { tmp.width = w; tmp.height = h; }
  tmpCtx.clearRect(0, 0, w, h);
  return tmpCtx;
}

/**
 * Applique au contenu du canvas `ctx` (déjà filtré en CSS) les effets avancés du clip :
 * fond vert, clarté, netteté, couleurs, grain, lignes VHS, halo, fuite de lumière.
 * `time` sert à animer le grain.
 */
export function postProcess(ctx, w, h, c, time = 0) {
  const L = lookOf(c);
  let blurred = null;
  if (L.clarity > 0) { // flou large pour le contraste local
    const t = tmpCanvas(w, h);
    t.filter = `blur(${claritySigma(w).toFixed(1)}px)`;
    t.drawImage(ctx.canvas, 0, 0);
    t.filter = 'none';
    blurred = t.getImageData(0, 0, w, h).data;
  }
  const img = ctx.getImageData(0, 0, w, h);
  if (L.denoise > 0) denoise(ctx, img, w, h, c.id, L.denoise / 100, time);
  processPixels(img, c, L, blurred, time);
  ctx.putImageData(img, 0, 0);
  if (L.bloom > 0) { // halo : copie floutée et éclaircie, en mode « écran »
    const t = tmpCanvas(w, h);
    t.filter = `blur(${bloomSigma(w).toFixed(1)}px) brightness(1.15)`;
    t.drawImage(ctx.canvas, 0, 0);
    t.filter = 'none';
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(1, L.bloom / 100) * 0.75;
    ctx.drawImage(tmp, 0, 0);
    ctx.restore();
  }
  if (L.leak > 0 && L.leakColor) { // fuite de lumière depuis un coin
    const [r, g, b] = rgbOf(L.leakColor);
    const grd = ctx.createRadialGradient(w * 0.95, h * 0.05, 0, w * 0.95, h * 0.05, Math.hypot(w, h) * 0.75);
    grd.addColorStop(0, `rgba(${r},${g},${b},${Math.min(1, L.leak / 100) * 0.85})`);
    grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

// Rayons des flous du post-traitement (écart type en px, pour une image de largeur w) : partagés avec l'iPhone.
export const claritySigma = (w) => Math.max(2, w * 0.014);
export const bloomSigma = (w) => Math.max(2, w * 0.025);
export const denoiseSigma = (w, k) => Math.max(1, w * 0.0025 * (1 + k * 1.5));
/** Réduction du bruit spatiale : tire `d` vers sa version floutée `b` là où ils se ressemblent. */
export function denoiseSpatial(d, b, k) {
  const thr = 10 + k * 26;
  for (let i = 0; i < d.length; i += 4) {
    const diff = Math.abs(d[i] - b[i]) + Math.abs(d[i + 1] - b[i + 1]) + Math.abs(d[i + 2] - b[i + 2]);
    const wgt = diff >= thr * 3 ? 0 : (1 - diff / (thr * 3)) * k;
    d[i] += (b[i] - d[i]) * wgt;
    d[i + 1] += (b[i + 1] - d[i + 1]) * wgt;
    d[i + 2] += (b[i + 2] - d[i + 2]) * wgt;
  }
}

// images précédentes, par clip, pour la réduction du bruit dans le temps
const prevFrames = new Map();

/**
 * Réduction du bruit : lissage qui épargne les contours (spatial), puis moyenne avec l'image précédente
 * là où rien ne bouge (temporel). Le grain des vidéos sombres disparaît sans flouter les détails.
 */
function denoise(ctx, img, w, h, id, k, time) {
  const d = img.data;
  // spatial : on tire chaque pixel vers une version floutée, seulement là où il ressemble à ses voisins
  const t = tmpCanvas(w, h);
  t.filter = `blur(${denoiseSigma(w, k).toFixed(1)}px)`;
  t.drawImage(ctx.canvas, 0, 0);
  t.filter = 'none';
  denoiseSpatial(d, t.getImageData(0, 0, w, h).data, k);
  // temporel : moyenne avec l'image précédente là où l'écart est faible (pas de mouvement)
  const prev = prevFrames.get(id);
  if (prev && prev.w === w && prev.h === h && Math.abs(time - prev.t) < 0.2 && time !== prev.t) {
    const p = prev.data;
    const tt = 8 + k * 20, kt = 0.25 + k * 0.45;
    for (let i = 0; i < d.length; i += 4) {
      const diff = Math.abs(d[i] - p[i]) + Math.abs(d[i + 1] - p[i + 1]) + Math.abs(d[i + 2] - p[i + 2]);
      if (diff >= tt * 3) continue;
      const wgt = (1 - diff / (tt * 3)) * kt;
      d[i] += (p[i] - d[i]) * wgt;
      d[i + 1] += (p[i + 1] - d[i + 1]) * wgt;
      d[i + 2] += (p[i + 2] - d[i + 2]) * wgt;
    }
  }
  if (prev && prev.w === w && prev.h === h && time === prev.t) return;
  prevFrames.set(id, { data: new Uint8ClampedArray(d), w, h, t: time });
  if (prevFrames.size > 8) prevFrames.delete(prevFrames.keys().next().value);
}

/**
 * Traitement pixel, modifie `img` sur place.
 * `L` = rendu du clip (lookOf), `blurred` = version floutée pour la clarté.
 */
export function processPixels(img, c, L = lookOf(c), blurred = null, time = 0) {
  const d = img.data;
  const { width: w, height: h } = img;
  const ck = c.chroma?.on ? c.chroma : null;
  let kcb = 0, kcr = 0, sim = 0, smooth = 0, spill = 0;
  if (ck) {
    const [r, g, b] = rgbOf(ck.color);
    kcb = -0.168736 * r - 0.331264 * g + 0.5 * b;
    kcr = 0.5 * r - 0.418688 * g - 0.081312 * b;
    sim = (ck.similarity ?? 40) * 1.6; // distance chromatique
    smooth = Math.max(1, (ck.smooth ?? 20) * 1.2);
    spill = (ck.spill ?? 50) / 100;
  }
  if (blurred && L.clarity > 0) { // clarté : renforce le contraste local (textures, détails)
    const k = (L.clarity / 100) * 1.1;
    for (let i = 0; i < d.length; i += 4) {
      d[i] += (d[i] - blurred[i]) * k;
      d[i + 1] += (d[i + 1] - blurred[i + 1]) * k;
      d[i + 2] += (d[i + 2] - blurred[i + 2]) * k;
    }
  }
  if (L.sharpen > 0) sharpen(d, w, h, L.sharpen / 100);
  if (L.rgbShift > 0) { // décalage des couches rouge et bleue
    const src = new Uint8ClampedArray(d);
    const n = Math.max(1, Math.round((L.rgbShift / 100) * w * 0.012));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        d[i] = src[(y * w + Math.min(w - 1, x + n)) * 4];
        d[i + 2] = src[(y * w + Math.max(0, x - n)) * 4 + 2];
      }
    }
  }
  const lut = L.lut && lutCube(L.lut);
  const pixel = lut && [0,0,0];
  const temp = (L.temperature || 0) / 100; // -1..1
  const tr = 1 + 0.18 * temp, tb = 1 - 0.18 * temp, tg = 1 + 0.03 * temp;
  const tint = (L.tint || 0) / 100; // + magenta, − vert
  const wb = L.wb;
  const vig = (L.vignette || 0) / 100;
  const fade = (L.fade || 0) / 100;
  const grain = (L.grain || 0) / 100;
  const scan = (L.scanlines || 0) / 100;
  const sa = (L.shadowAmt || 0) / 100, ha = (L.highlightAmt || 0) / 100;
  const [sr, sg, sb] = rgbOf(L.shadowColor), [hr, hg, hb] = rgbOf(L.highlightColor);
  const da = (L.duoAmt || 0) / 100;
  const [d1r, d1g, d1b] = rgbOf(L.duo?.[0]), [d2r, d2g, d2b] = rgbOf(L.duo?.[1]);
  const post = L.posterize > 1 ? L.posterize : 0;
  const cx = w / 2, cy = h / 2, maxD = Math.hypot(cx, cy);
  let seed = (Math.round(time * 1e6) * 9301 + 49297) % 233280 || 1;
  const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let y = 0, i = 0; y < h; y++) {
    const scanK = scan && (y % 3 === 0) ? 1 - scan * 0.45 : 1;
    for (let x = 0; x < w; x++, i += 4) {
      let r = d[i], g = d[i + 1], b = d[i + 2];
      if (ck) {
        const cb = -0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 0.5 * r - 0.418688 * g - 0.081312 * b;
        const dist = Math.hypot(cb - kcb, cr - kcr);
        let a = (dist - sim) / smooth;
        a = a <= 0 ? 0 : a >= 1 ? 1 : a * a * (3 - 2 * a);
        d[i + 3] = d[i + 3] * a;
        if (a < 1 && spill > 0) { // enlève le reflet vert sur les bords
          const lim = (r + b) / 2;
          if (g > lim) g = g - (g - lim) * spill * (1 - a * 0.5);
        }
      }
      if (wb) { r *= wb[0]; g *= wb[1]; b *= wb[2]; }
      if (temp) { r *= tr; g *= tg; b *= tb; }
      if (tint) g *= 1 - tint * 0.14;
      if (sa || ha || da) {
        const lum = Math.max(0, Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255));
        if (sa) { const k = (1 - lum) * (1 - lum) * sa * 0.6; r += (sr - r) * k; g += (sg - g) * k; b += (sb - b) * k; }
        if (ha) { const k = lum * lum * ha * 0.5; r += (hr - r) * k; g += (hg - g) * k; b += (hb - b) * k; }
        if (da) { r += (d1r + (d2r - d1r) * lum - r) * da; g += (d1g + (d2g - d1g) * lum - g) * da; b += (d1b + (d2b - d1b) * lum - b) * da; }
      }
      if (fade) { const lift = 255 * fade * 0.16, k = 1 - fade * 0.22; r = lift + r * k; g = lift + g * k; b = lift + b * k; }
      if (lut) {
        sampleLut(lut,r,g,b,pixel);
        r=pixel[0]; g=pixel[1]; b=pixel[2];
      }
      if (post) {
        const q = 255 / (post - 1);
        r = Math.round(r / q) * q; g = Math.round(g / q) * q; b = Math.round(b / q) * q;
      }
      if (vig) {
        const k = 1 - vig * Math.pow(Math.hypot(x - cx, y - cy) / maxD, 2.2) * 1.1;
        r *= k; g *= k; b *= k;
      }
      if (grain) { const n = (rand() - 0.5) * grain * 42; r += n; g += n; b += n; }
      if (scanK !== 1) { r *= scanK; g *= scanK; b *= scanK; }
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return img;
}

/** Netteté (masque flou classique, 3×3) : accentue les contours. */
function sharpen(d, w, h, amount) {
  const src = new Uint8ClampedArray(d);
  const k = amount * 1.2;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const v = src[i + ch];
        const blur = (src[i + ch - 4] + src[i + ch + 4] + src[i + ch - w * 4] + src[i + ch + w * 4]) / 4;
        d[i + ch] = v + (v - blur) * k;
      }
    }
  }
}

// ---------- masques ----------
export const MASKS = { none: 'Aucun', circle: 'Cercle', rounded: 'Rectangle arrondi', square: 'Carré' };
export function maskPath(ctx, type, x, y, w, h) {
  ctx.beginPath();
  if (type === 'circle') {
    const r = Math.min(w, h) / 2;
    ctx.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2);
  } else if (type === 'square') {
    const s = Math.min(w, h);
    ctx.rect(x + (w - s) / 2, y + (h - s) / 2, s, s);
  } else {
    const r = Math.min(w, h) * 0.12;
    ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
  }
}

export const BLENDS = {
  'source-over': 'Normal', screen: 'Écran (éclaircir)', multiply: 'Produit (assombrir)', overlay: 'Incrustation',
  lighten: 'Éclaircir', darken: 'Obscurcir', 'soft-light': 'Lumière douce', difference: 'Différence', color: 'Couleur',
};

// ---------- cadres (modèles multi-vidéos) ----------
// Un clip avec `frame` est recadré dans une zone : { w, h } (fractions de la largeur / hauteur de l'image),
// r (arrondi, fraction du petit côté du cadre, 0,5 = pastille), z0 → z1 (zoom intérieur du début à la fin
// du clip), px0/py0 → px1/py1 (cadrage intérieur, -1 à 1), bc / bw (bordure : couleur, épaisseur en millièmes),
// sh (ombre portée, 0 à 1). Le cadre suit la position, l'échelle, la rotation et les animations du clip.
export function frameGeom(c, t, W, H, v, mw, mh) {
  const fr = c.frame;
  const fw = fr.w * W * v.scale, fh = fr.h * H * v.scale;
  const cx = W / 2 + v.x * W, cy = H / 2 + v.y * H;
  const p = ease.inOut(clamp((t - c.start) / Math.max(0.01, clipLen(c)), 0, 1));
  const lerp = (a = 0, b = a) => a + (b - a) * p;
  const z = Math.max(1, lerp(fr.z0 ?? 1, fr.z1 ?? fr.z0 ?? 1));
  const k = Math.max(fw / mw, fh / mh) * z;
  const dw = mw * k, dh = mh * k;
  const ox = ((dw - fw) / 2) * clamp(lerp(fr.px0, fr.px1 ?? fr.px0), -1, 1);
  const oy = ((dh - fh) / 2) * clamp(lerp(fr.py0, fr.py1 ?? fr.py0), -1, 1);
  const R = clamp(fr.r || 0, 0, 0.5) * Math.min(fw, fh);
  return { fx: cx - fw / 2, fy: cy - fh / 2, fw, fh, R, x: cx - dw / 2 - ox, y: cy - dh / 2 - oy, dw, dh };
}
export function framePath(ctx, g) {
  ctx.beginPath();
  if (g.R > 0.5 && ctx.roundRect) ctx.roundRect(g.fx, g.fy, g.fw, g.fh, g.R);
  else ctx.rect(g.fx, g.fy, g.fw, g.fh);
}
/** Ombre portée du cadre (à dessiner avant la vidéo). */
export function frameShadow(ctx, c, g, S) {
  const sh = c.frame.sh || 0;
  if (sh <= 0) return;
  ctx.save();
  const gc = c.frame.gc; // lueur colorée (néon) au lieu d'une ombre
  ctx.shadowColor = gc || `rgba(0,0,0,${0.55 * sh})`;
  ctx.shadowBlur = S * (gc ? 0.06 : 0.05) * sh;
  ctx.shadowOffsetY = gc ? 0 : S * 0.018 * sh;
  ctx.fillStyle = '#000';
  framePath(ctx, g);
  ctx.fill();
  ctx.restore();
}
/** Bordure du cadre (à dessiner après la vidéo). */
export function frameBorder(ctx, c, g, S) {
  const bw = ((c.frame.bw || 0) / 1000) * S;
  if (bw <= 0) return;
  ctx.save();
  ctx.lineWidth = bw;
  ctx.strokeStyle = c.frame.bc || '#ffffff';
  const half = { ...g, fx: g.fx + bw / 2, fy: g.fy + bw / 2, fw: g.fw - bw, fh: g.fh - bw, R: Math.max(0, g.R - bw / 2) };
  framePath(ctx, half);
  ctx.stroke();
  ctx.restore();
}
