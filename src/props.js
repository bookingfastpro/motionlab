import {defaultDamping,followsZoom,subjectSize} from './sceneDamping.js';
import {LUTS,lutControls,lutSettings} from './luts.js';
import {drawDemo} from './demoArt.js';
import {postProcess} from './effects.js';
// Panneau « Réglages » du clip sélectionné : en-tête avec aperçu, onglets à icônes, réglages groupés en cartes.
import { adjacentBlock } from './cut.js';
import { toast, icon } from './ui.js';
import { elementOf, cropAvatar } from './elements.js';
import { editorialOf, motions } from './editorial.js';
import { accentOf } from './accents.js';
import { labelsForWidget } from './elementFields.js';
import { widgetOf } from './widgets.js';
import { chooseFont } from './fontPicker.js';
import { settingsHtml } from './projectsettings.js';
import {
  state, emit, checkpoint, selectedClip, clipType, clipLabel, clipEnd, clipDuration, setClipText, mediaOf, linkedClips, unlinkSelected,
  extractAudio, fitToBeats, importFiles, replaceMedia, deleteSelected, pasteClip, setClipVolume,
} from './state.js';
import { detectBeats } from './audio.js';
import { SPEED_CURVES, curveSamples, applySpeedCurve, removeSpeedCurve, speedCurveOf } from './capcut.js';
import { PRESETS, DEFAULT_STYLE, saveCustomPreset, TEXT_TEMPLATES, CAPTION_TEMPLATES, TEXT_ANIMS, DECOS, BG_SHAPES, customPresets } from './text.js';
import { TILES } from './textMotion.js';
import {
  propsAt, valueAt, setKeyed, toggleKey, keyAt, keyNav, canSmoothPositions, smoothPositions, ANIMS, LOOPS, COLOR_DEF, MASKS, BLENDS, filterById,
} from './effects.js';
import * as player from './player.js';
import { cleanStatus } from './audiomix.js';
import { upscaleImage, autoReframe } from './ai.js';
import { selectSubject } from './subjectDialog.js';
import {withoutTracking} from './subject.js';
import { autoAdjust, stabilize, hasAnalysis, STAB_LEVELS, smoothSlowmo, SMOOTH_MODES } from './quality.js';
import { loadSegmenter } from './vision.js';
import * as timeline from './timeline.js';
import { TRANS, TRANS_CATS } from './transitions.js';
import {
  animPreview, loopPreview, maskPreview, textAnimPreview, templateThumb, animateTile, showTransitions, clearTransitions,
} from './previews.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const opts = (o) => Object.entries(o);

// ---------- accesseurs ----------
const st = (key) => ({ get: (c) => c.style[key], set: (c, v) => { c.style[key] = v; } });
const prop = (key, def) => ({ get: (c) => c[key] ?? def, set: (c, v) => { c[key] = v; } });
const kprop = (key) => ({ get: (c) => valueAt(c, key, state.time), set: (c, v) => setKeyed(c, key, v, state.time), keyed: true });
const sub = (obj, field, defaults) => ({
  get: (c) => (c[obj] ?? defaults)[field] ?? defaults[field],
  set: (c, v) => { c[obj] = { ...defaults, ...c[obj], [field]: v }; },
});
const col = (key) => sub('color', key, COLOR_DEF);
const CHROMA_DEF = { on: false, color: '#00ff00', similarity: 40, smooth: 20, spill: 50 };
const ch = (key) => sub('chroma', key, CHROMA_DEF);

// ---------- fabriques de contrôles ----------
/** Curseur. `k` = facteur d'affichage, `unit` = unité, `dec` = décimales, `track` = dégradé de fond. */
const rng = (label, acc, min, max, step, o = {}) => ({
  type: 'range', label, ...acc, min, max, step, k: o.k ?? 1, unit: o.unit ?? '', dec: o.dec ?? 0,
  reset: o.reset, track: o.track, center: o.center ?? (min < 0 && max > 0), when: o.when,
});
const sw = (label, acc, o = {}) => ({ type: 'switch', label, ...acc, when: o.when, hint: o.hint });
const seg = (label, acc, options, o = {}) => ({ type: 'seg', label, ...acc, options, when: o.when });
const colr = (label, acc, o = {}) => ({ type: 'color', label, ...acc, when: o.when });
const tiles = (label, acc, options, preview, o = {}) => ({ type: 'tiles', label, ...acc, options, preview, cols: o.cols || 4, pw: o.pw || 64, ph: o.ph || 48, when: o.when });
const sel = (label, acc, options, o = {}) => ({ type: 'select', label, ...acc, options, when: o.when });
const card = (title, o = {}) => ({ section: title, when: o.when, aside: o.aside });

function prevAdjacent(c) {
  return adjacentBlock(state,c)?.prev;
}
const isVisual = (t) => t === 'video' || t === 'image' || t === 'text';
const TYPE_INFO = {
  video: ['Vidéo', '--video'], image: ['Photo', '--image'], text: ['Texte', '--txt'], audio: ['Audio', '--audio'],
};

// noms courts pour les tuiles (le nom complet s'affiche au survol)
const SHORT = {
  none: 'Aucun', fade: 'Fondu', zoomIn: 'Zoom +', zoomOut: 'Zoom −', pop: 'Rebond', slideLeft: '← Gauche', slideRight: 'Droite →',
  slideUp: '↑ Du bas', slideDown: '↓ Du haut', spin: 'Tourbillon', blur: 'Flou',
  kenburns: 'Zoom lent', pulse: 'Pulsation', shake: 'Secousse', swing: 'Balancier', float: 'Flottement',
  black: 'Noir', white: 'Flash', zoom: 'Zoom', wipe: 'Rideau', circle: 'Cercle',
  typewriter: 'Machine', letters: 'Lettres', words: 'Mots', bounce: 'Rebond', wave: 'Vague', rise: 'Montée', spread: 'Cinéma', flicker: 'Néon', glitch: 'Glitch',
  rounded: 'Arrondi', square: 'Carré',
};
const shortOpts = (dict) => Object.entries(dict).map(([k, full]) => [k, SHORT[k] && SHORT[k].length < full.length ? SHORT[k] : full, full]);

// ---------- contenu des onglets ----------
const BASE = [
  card('Position et taille', { aside: 'keyframes' }),
  { type: 'xy' },
  { type:'button', id:'smoothKeys', label:'Lisser les positions rapprochées', when:(_,c)=>canSmoothPositions(c) },
  rng('Taille', kprop('scale'), 0.1, 4, 0.01, { k: 100, unit: '%', reset: 1 }),
  rng('Rotation', kprop('rot'), -180, 180, 1, { unit: '°', reset: 0 }),
  rng('Opacité', kprop('opacity'), 0, 1, 0.01, { k: 100, unit: '%', reset: 1 }),
  card('Vitesse', { when: (t) => t === 'video' }),
  rng('Vitesse de lecture', prop('speed', 1), 0.25, 4, 0.05, { unit: '×', dec: 2, reset: 1, center: false, when: (t) => t === 'video' }),
  tiles('Courbe de vitesse', { get: (c) => speedCurveOf(c) || 'none', set: (c, v) => (v === 'none' ? removeSpeedCurve(c, false) : applySpeedCurve(c, v, 12, false)) },
    [['none', 'Aucune', 'Vitesse constante'], ...Object.entries(SPEED_CURVES).map(([k, d]) => [k, d.name, `${d.name} : ${d.hint}`])], curvePreview,
    { cols: 3, pw: 72, ph: 40, when: (t, c) => t === 'video' && !c?.linkId }),
];
/** Aperçu d'une courbe de vitesse : la vitesse au fil du plan, avec un point qui la parcourt. */
function curvePreview(ctx, id, t, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#1d1c25'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#ffffff22'; ctx.lineWidth = 1;
  const mid = h - (0.75 / 3.75) * (h - 12) - 6; // vitesse normale (×1)
  ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
  const pts = id === 'none' ? Array(24).fill((1 - 0.25) / 3.75) : curveSamples(id);
  const at = (i) => [6 + (i / (pts.length - 1)) * (w - 12), h - 6 - pts[i] * (h - 12)];
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); pts.forEach((_, i) => { const [x, y] = at(i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
  const k = Math.min(pts.length - 1, Math.floor(((t % 2) / 2) * pts.length));
  const [x, y] = at(k);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
}

const ANIM_DEF = { type: 'none', dur: 0.5 };
const LOOP_DEF = { type: 'none', speed: 1 };
const ANIMATION = [
  card('Entrée'),
  tiles('', sub('animIn', 'type', ANIM_DEF), shortOpts(ANIMS), animPreview('in'), { cols: 3, pw: 76, ph: 52 }),
  rng('Durée', sub('animIn', 'dur', ANIM_DEF), 0.1, 3, 0.1, { unit: 's', dec: 1, when: (t, c) => c.animIn?.type && c.animIn.type !== 'none' }),
  card('Sortie'),
  tiles('', sub('animOut', 'type', ANIM_DEF), shortOpts(ANIMS), animPreview('out'), { cols: 3, pw: 76, ph: 52 }),
  rng('Durée', sub('animOut', 'dur', ANIM_DEF), 0.1, 3, 0.1, { unit: 's', dec: 1, when: (t, c) => c.animOut?.type && c.animOut.type !== 'none' }),
  card('En continu'),
  tiles('', sub('animLoop', 'type', LOOP_DEF), shortOpts(LOOPS), loopPreview, { cols: 3, pw: 76, ph: 52 }),
  rng('Vitesse', sub('animLoop', 'speed', LOOP_DEF), 0.25, 3, 0.05, { unit: '×', dec: 2, center: false, when: (t, c) => c.animLoop?.type && c.animLoop.type !== 'none' }),
];

const TRANS_DEF = { type: 'none', dur: 0.5 };
const TRANSITION = [
  card('Transition avec le clip précédent'),
  { type: 'transGallery' },
  rng('Durée', sub('trans', 'dur', TRANS_DEF), 0.1, 2, 0.05, { unit: 's', dec: 2, when: (t, c) => c.trans?.type && c.trans.type !== 'none' }),
  { type: 'button', id: 'transAll', label: 'Appliquer à toutes les coupes' },
];

const lutDefaults=Object.fromEntries(lutControls.map(([key,,,,initial])=>[key,initial]));
const hasLut=(_,c)=>!!lutSettings(c.lut);
const LUT_PANEL=[
  {type:'lutGallery'},
  card('Réglages de la LUT',{when:hasLut}),
  ...lutControls.map(([key,label,min,max,reset])=>rng(label,sub('lut',key,lutDefaults),min,max,1,{reset,unit:'%',when:hasLut})),
  {type:'button',id:'lutOriginal',label:'Retirer la LUT',when:hasLut}
];
const COLOR = [
  { type: 'filterInfo' },
  card('Lumière'),
  rng('Luminosité', col('brightness'), -100, 100, 1, { reset: 0, track: 'bright' }),
  rng('Contraste', col('contrast'), -100, 100, 1, { reset: 0, track: 'contrast' }),
  rng('Vignette', col('vignette'), 0, 100, 1, { reset: 0 }),
  card('Couleur'),
  rng('Saturation', col('saturation'), -100, 100, 1, { reset: 0, track: 'sat' }),
  rng('Température', col('temperature'), -100, 100, 1, { reset: 0, track: 'temp' }),
  rng('Teinte', col('hue'), -100, 100, 1, { reset: 0, track: 'hue' }),
  card('Détails'),
  rng('Netteté', col('sharpen'), 0, 100, 1, { reset: 0 }),
  rng('Flou', col('blur'), 0, 20, 0.5, { dec: 1, reset: 0 }),
];

const EFFECTS = [
  card('Cadrage'),
  seg('Remplissage', prop('fit', 'contain'), [['contain', 'Ajuster'], ['cover', 'Remplir l\'écran']]),
  sw('Fond flou derrière', { get: (c) => c.bgFill === 'blur', set: (c, v) => { c.bgFill = v ? 'blur' : null; } }),
  sw('Miroir', prop('flip', false)),
  card('Masque'),
  tiles('', prop('mask', 'none'), shortOpts(MASKS), maskPreview),
  card('Incrustation'),
  sel('Mode de fusion', prop('blend', 'source-over'), opts(BLENDS)),
  card('Fond vert'),
  sw('Enlever le fond vert', ch('on')),
  colr('Couleur à enlever', ch('color'), { when: (t, c) => c.chroma?.on }),
  { type: 'button', id: 'pickColor', label: 'Choisir la couleur dans l\'aperçu', when: (t, c) => c.chroma?.on },
  rng('Tolérance', ch('similarity'), 0, 100, 1, { when: (t, c) => c.chroma?.on }),
  rng('Adoucissement', ch('smooth'), 1, 100, 1, { when: (t, c) => c.chroma?.on }),
  rng('Anti-reflet vert', ch('spill'), 0, 100, 1, { when: (t, c) => c.chroma?.on }),
];

const Q_DEF = { enhance: 0, denoise: 0 };
const hasAuto = (t, c) => !!c.quality?.auto;
const autoAcc = (field, def) => ({
  get: (c) => c.quality?.auto?.[field] ?? def,
  set: (c, v) => { c.quality = { ...c.quality, auto: { ...c.quality.auto, [field]: v } }; },
});
const QUALITY = [
  card('Réglage automatique'),
  { type: 'button', id: 'autoAdj', label: 'Ajuster automatiquement', primary: true, when: (t, c) => !hasAuto(t, c) },
  { type: 'hint', text: 'Corrige l\'exposition, le contraste et les dominantes de couleur. Tu pourras le désactiver ou le doser.', when: (t, c) => !hasAuto(t, c) },
  sw('Ajustement automatique', { get: (c) => c.quality?.auto?.on !== false, set: (c, v) => { c.quality.auto = { ...c.quality.auto, on: v }; } }, { when: hasAuto }),
  rng('Intensité', autoAcc('amount', 100), 0, 100, 1, { unit: '%', reset: 100, when: (t, c) => hasAuto(t, c) && c.quality.auto.on !== false }),
  { type: 'autoSummary', when: hasAuto },
  card('Image'),
  rng('Amélioration', sub('quality', 'enhance', Q_DEF), 0, 100, 1, { reset: 0 }),
  rng('Réduction du bruit', sub('quality', 'denoise', Q_DEF), 0, 100, 1, { reset: 0 }),
  card('Stabilisation', { when: (t) => t === 'video' }),
  { type: 'stab', when: (t) => t === 'video' },
  card('Ralenti fluide', { when: (t) => t === 'video' }),
  { type: 'smooth', when: (t) => t === 'video' },
  { type: 'qstatus' },
];

const AI = [
  card('Supprimer le fond'),
  sw('Détourer la personne', prop('removeBg', false), { hint: 'Garde uniquement les personnes. Mets un décor sur la piste du dessous.' }),
  card('Recadrage auto'),
  { type:'button', id:'resetTracking', label:'Retirer le suivi', when:(_,c)=>!!c?.tracking },
  { type:'button', id:'trackTitle', label:'Texte avec suivi', when:t=>t==='video' },
  { type:'button', id:'subjectBtn', label:'Suivre un sujet', when:t=>t==='video' },
  { type: 'button', id: 'reframeBtn', label: 'Suivre le visage' },
  { type: 'hint', text: 'Remplit l\'écran et garde le visage au centre. Idéal pour passer du 16:9 au 9:16.' },
  card('Agrandir', { when: (t) => t === 'image' }),
  { type: 'button', id: 'upscaleBtn', label: 'Agrandir ×2 (IA)', when: (t) => t === 'image' },
  { type: 'status' },
];

const SOUND = [
  card('Volume'),
  rng('Volume', { get: c => c.volume ?? 1, set: setClipVolume }, 0, 2, 0.01, { k: 100, unit: '%', reset: 1 }),
  rng('Fondu en entrée', prop('fadeIn', 0), 0, 5, 0.1, { unit: 's', dec: 1, reset: 0 }),
  rng('Fondu en sortie', prop('fadeOut', 0), 0, 5, 0.1, { unit: 's', dec: 1, reset: 0 }),
  sw('Baisser sous la voix', { get: (c) => c.duck > 0, set: (c, v) => { c.duck = v ? 0.75 : 0; } }, { when: (t) => t === 'audio', hint: 'La musique baisse toute seule quand une voix ou le son d’une vidéo joue.' }),
  rng('Force de la baisse', prop('duck', 0), 0, 1, 0.05, { k: 100, unit: '%', reset: 0.75, when: (t, c) => t === 'audio' && c?.duck > 0 }),
  card('Voix et bruit'),
  rng('Réduction du bruit', prop('denoise', 0), 0, 1, 0.01, { k: 100, unit: '%', reset: 0 }),
  sw('Isoler la voix', prop('isolate', false), { hint: 'Garde la voix et baisse fortement la musique, le vent et le brouhaha autour.' }),
  sw('Améliorer la voix', prop('enhance', false), { hint: 'Enlève les basses parasites et rend la voix plus claire.' }),
  { type: 'cleanStatus' },
  card('Vitesse', { when: (t) => t === 'audio' }),
  rng('Vitesse de lecture', prop('speed', 1), 0.25, 4, 0.05, { unit: '×', dec: 2, reset: 1, center: false, when: (t) => t === 'audio' }),
  { type: 'audioTools' },
];

const gradStop = (i) => ({
  get: (c) => (c.style.grad || DEFAULT_STYLE.grad)[i] || '#ffffff',
  set: (c, v) => { const g = [...(c.style.grad || DEFAULT_STYLE.grad)]; g[i] = v; c.style.grad = g; },
});
function elementControls(item) {
  if(item.widget){
    const labels=labelsForWidget(item);
    return [
      card(item.name),
      ...['text','detail','extra'].flatMap((key,i)=>i && !item.style[key]?[]:
        [{type:'elementField',key,label:labels[i]||['Texte','Détail','Complément'][i]}]),
      ...(item.family===10?[sw('Afficher la légende',st('showLabel'))]:[]),
      ...(item.style.value!=null?[rng(labels[3]||'Niveau',st('value'),0,100,1,{unit:'%',reset:item.style.value})]:[]),
      card('Style et animation'),
      colr('Couleur',st('color')),
      ...(item.design?[colr('Seconde couleur',st('secondary')),colr('Texte',st('ink')),colr('Fond',st('panel'))]:[]),
      {type:'font',field:'font',label:'Police'},
      rng('Vitesse',st('animSpeed'),.5,3,.05,{unit:'×',dec:2,reset:1,center:false}),
    ];
  }
  if(item.accent) return [
    card(item.name),colr('Couleur',st('color')),
    ...(item.overlay?[colr('Seconde couleur',st('secondary'))]:[]),
    rng('Vitesse',st('animSpeed'),.5,3,.05,{unit:'×',dec:2,reset:1,center:false}),
    rng('Opacité',prop('opacity',1),0,1,.01,{unit:'%',k:100,reset:1}),
  ];
  if(item.key) return [
    card(item.name),
    {type:'elementField',key:'text',label:'Titre'},
    ...(item.agenda ? [sw('Afficher les horaires',st('showTimes')),{type:'agenda'}] : [
      {type:'elementField',key:'subtitle',label:'Deuxième ligne'},
      {type:'elementField',key:'number',label:'Numéro ou repère'},
      sw('Afficher le numéro',st('showNumber'))
    ]),
    card('Typographie et couleurs'),
    {type:'font',field:'font',label:'Police'},
    {type:'font',field:'detailFont',label:item.agenda?'Horaires':'Deuxième ligne'},
    sw('Majuscules',st('uppercase')),
    colr('Texte',st('ink')),colr('Accent',st('color')),colr('Fond',st('panel')),
    rng('Opacité du fond',st('panelAlpha'),0,1,.01,{unit:'%',k:100,reset:item.style.panelAlpha}),
    card('Apparition'),
    ...(!item.agenda?[sw('Reflet coloré',{get:c=>c.style.sweep!==false,set:(c,v)=>{c.style.sweep=v;}})]:[]),
    sel('Mouvement',st('entry'),motions.map((m,i)=>[String(i),m])),
    rng('Vitesse',st('animSpeed'),.5,3,.05,{unit:'×',dec:2,reset:1,center:false}),
  ];
  const profile = !!item.style.button;
  const numeric = item.family===2 && item.id!=='count';
  return [
    card(item.name),
    {type:'elementField',key:'text',label:profile?'Nom du profil':numeric?'Valeur finale':'Texte'},
    ...(profile ? [
      {type:'photo'},
      {type:'elementField',key:'handle',label:'Pseudo'},
      {type:'elementField',key:'button',label:'Bouton'},
      ...(item.id==='live'?[]:[{type:'elementField',key:'confirmed',label:'Après le clic'}])
    ] : []),
    ...([1,3,5].includes(item.family) && item.id!=='underline' ? [sw('Afficher le texte',st('showLabel'))] : []),
    colr('Couleur',st('color')),
    rng('Vitesse',st('animSpeed'),.5,3,.05,{unit:'×',dec:2,reset:1,center:false}),
  ];
}
const TEXT = [
  rng('Suivi de la taille',{get:subjectSize,set:(c,v)=>{c.sceneSizeGain=v;c.sceneZoom=v>0;}},0,200,1,
    {unit:'%',reset:100,when:(_,c)=>!!c?.sceneSource}),
  {type:'hint',text:'0 % garde la taille à l’écran. 100 % suit le repère. Au-delà, le texte réagit davantage à la perspective.',when:(_,c)=>!!c?.sceneSource},
  sw('Suivre la rotation',{get:c=>!c.sceneLocked,set:(c,v)=>{c.sceneZoom=followsZoom(c);c.sceneLocked=!v;}},{
    when:(_,c)=>!!c?.sceneSource}),
  rng('Stabilité du suivi',{get:c=>c.sceneDamping??defaultDamping,set:(c,v)=>{c.sceneDamping=v;}},0,100,1,
    {unit:'%',reset:defaultDamping,when:(_,c)=>!!c?.sceneSource}),
  { type:'button', id:'retryScene', label:'Refaire le suivi du titre', when:(_,c)=>!!c?.sceneSource },
  { type:'button', id:'freezeScene', label:'Retirer le suivi à cette position', when:(_,c)=>!!c?.sceneSource },
  { type: 'textarea' },
  { type: 'templateStrip' },
  card('Police'),
  {type:'font',field:'font',label:'Police'},
  rng('Taille', st('size'), 20, 260, 1, {}),
  rng('Inclinaison du plan', st('planeTilt'), 0, 78, 1, {unit:'°',reset:0}),
  { type: 'textToggles' },
  seg('Alignement', st('align'), [['left', icon('al-left')], ['center', icon('al-center')], ['right', icon('al-right')]]),
  rng('Espacement', st('letterSpacing'), -0.1, 0.6, 0.01, { k: 100, reset: 0, center: false }),
  card('Couleur'),
  seg('Remplissage', st('fill'), [['solid', 'Couleur'], ['gradient', 'Dégradé']]),
  colr('Couleur du texte', st('color'), { when: (t, c) => c.style.fill !== 'gradient' }),
  colr('Début du dégradé', gradStop(0), { when: (t, c) => c.style.fill === 'gradient' }),
  colr('Fin du dégradé', gradStop(1), { when: (t, c) => c.style.fill === 'gradient' }),
  seg('Sens', st('gradDir'), [['v', 'Vertical'], ['h', 'Horizontal']], { when: (t, c) => c.style.fill === 'gradient' }),
  sw('Bandes nettes', st('gradHard'), { when: (t, c) => c.style.fill === 'gradient' }),
  sw('Contour seul', st('hollow')),
  sw('Lettres multicolores', st('multi')),
  card('Composition'),
  sel('Mot mis en valeur', st('mixWord'), [['none', 'Aucun'], ['last', 'Dernier mot'], ['first', 'Premier mot'], ['odd', 'Un mot sur deux']]),
  colr('Couleur de ce mot', st('mixColor'), { when: (t, c) => (c.style.mixWord || 'none') !== 'none' }),
  sel('Tuiles derrière les lettres', st('tile'), opts(TILES)),
  colr('Couleur des tuiles', st('tileColor'), { when: (t, c) => (c.style.tile || 'none') !== 'none' && !c.style.multi }),
  rng('Courbe', st('arc'), -180, 180, 5, { unit: '°', reset: 0 }),
  rng('Lettres de travers', st('jiggle'), 0, 100, 1, { reset: 0, unit: '%' }),
  rng('Échos en contour', st('echo'), 0, 3, 1, { reset: 0 }),
  card('Contours et relief'),
  colr('Contour', st('stroke')),
  rng('Épaisseur', st('strokeW'), 0, 30, 1, { reset: 0 }),
  colr('Second contour', st('stroke2')),
  rng('Épaisseur du second', st('stroke2W'), 0, 30, 1, { reset: 0 }),
  rng('Relief 3D', st('extrude'), 0, 40, 1, { reset: 0 }),
  colr('Couleur du relief', st('extrudeColor'), { when: (t, c) => c.style.extrude > 0 }),
  rng('Ombre dure', st('hardShadow'), 0, 30, 1, { reset: 0 }),
  colr('Couleur de l\'ombre', st('hardShadowColor'), { when: (t, c) => c.style.hardShadow > 0 }),
  sw('Ombre douce', st('shadow')),
  card('Lumière'),
  rng('Lueur néon', st('glow'), 0, 100, 1, { reset: 0 }),
  colr('Couleur de la lueur', st('glowColor'), { when: (t, c) => c.style.glow > 0 }),
  rng('Décalage rouge / bleu', st('rgbSplit'), 0, 100, 1, { reset: 0 }),
  card('Fond et décor'),
  sw('Fond', st('bg')),
  sel('Forme', st('bgShape'), opts(BG_SHAPES), { when: (t, c) => c.style.bg }),
  colr('Couleur du fond', st('bgColor'), { when: (t, c) => c.style.bg }),
  rng('Opacité du fond', st('bgOpacity'), 0, 1, 0.01, { k: 100, unit: '%', when: (t, c) => c.style.bg }),
  sel('Décor', st('deco'), opts(DECOS)),
  colr('Couleur du décor', st('decoColor'), { when: (t, c) => c.style.deco !== 'none' || c.style.bg }),
  card('Animation du texte'),
  tiles('', st('textAnim'), shortOpts(TEXT_ANIMS), null, { cols: 3, pw: 84, ph: 48 }),
  rng('Vitesse', st('animSpeed'), 0.3, 3, 0.05, { unit: '×', dec: 2, reset: 1, center: false, when: (t, c) => c.style.textAnim !== 'none' }),
  card('Mots des sous-titres', { when: (t, c) => !!c.words }),
  seg('Affichage', st('mode'), [['phrase', 'Phrase'], ['karaoke', 'Karaoké'], ['mot', 'Un mot']], { when: (t, c) => !!c.words }),
  seg('Mise en avant', st('highlightMode'), [['color', 'Couleur'], ['box', 'Bulle'], ['scale', 'Agrandi']], { when: (t, c) => !!c.words && c.style.mode === 'karaoke' }),
  colr('Mot prononcé', st('highlight'), { when: (t, c) => !!c.words && c.style.mode === 'karaoke' }),
  colr('Couleur de la bulle', st('highlightBg'), { when: (t, c) => !!c.words && c.style.mode === 'karaoke' && c.style.highlightMode === 'box' }),
  { type: 'captionTools', when: (t, c) => c.caption },
  { type: 'button', id: 'savePreset', label: 'Enregistrer ce style dans mes modèles' },
];

const TABS = [
  { id: 'text', label: 'Texte', icon: 'text', when: (t) => t === 'text', controls: TEXT },
  { id: 'base', label: 'Base', icon: 'move', when: (t) => isVisual(t), controls: BASE },
  { id: 'anim', label: 'Animer', icon: 'anim', when: (t) => isVisual(t), controls: ANIMATION },
  { id: 'trans', label: 'Transition', icon: 'trans', when: (t, c) => isVisual(t) && !!prevAdjacent(c), controls: TRANSITION },
  { id: 'lut', label: 'LUT', icon: 'tpl', when: (t) => t==='video'||t==='image', controls:LUT_PANEL },
  { id: 'color', label: 'Couleur', icon: 'filter', when: (t) => t === 'video' || t === 'image', controls: COLOR },
  { id: 'fx', label: 'Effets', icon: 'fx', when: (t) => t === 'video' || t === 'image', controls: EFFECTS },
  { id: 'quality', label: 'Qualité', icon: 'hd', when: (t) => t === 'video' || t === 'image', controls: QUALITY },
  { id: 'ai', label: 'IA', icon: 'spark', when: (t) => t === 'video' || t === 'image', controls: AI },
  { id: 'sound', label: 'Son', icon: 'audio', when: (t) => t === 'video' || t === 'audio', controls: SOUND },
];
const lastTab = {};
const lastSub = {};
/** Réglages regroupés comme dans les éditeurs mobiles : un rail d'icônes, des sous-onglets dans chaque groupe. */
const GROUPS = [
  { id: 'text', label: 'Texte', icon: 'text', tabs: ['text'] },
  { id: 'basic', label: 'Basique', icon: 'move', tabs: ['base'] },
  { id: 'anim', label: 'Animation', icon: 'anim', tabs: ['anim'] },
  { id: 'trans', label: 'Transition', icon: 'trans', tabs: ['trans'] },
  { id: 'look', label: 'Couleur', icon: 'filter', tabs: ['color', 'lut'] },
  { id: 'fx', label: 'Effets', icon: 'fx', tabs: ['fx'] },
  { id: 'smart', label: 'Outils IA', icon: 'spark', tabs: ['ai', 'quality'] },
  { id: 'sound', label: 'Audio', icon: 'audio', tabs: ['sound'] },
];
const SUBLABEL = { color: 'Réglages', lut: 'LUT', ai: 'Intelligence', quality: 'Qualité' };
const groupOfTab = (id) => GROUPS.find((g) => g.tabs.includes(id));
let transCat = 'Tous';
timeline.setTabOpener((id) => { for (const k of ['video', 'image', 'text', 'model']) lastTab[k] = id; });

// ---------- rendu ----------
const disp = (ctl, v) => (v * ctl.k).toFixed(ctl.dec);
const near = (a, b) => Math.abs(a - b) < 1e-6;

function rangeFill(inp, ctl) {
  const p = ((+inp.value - ctl.min) / (ctl.max - ctl.min)) * 100;
  const c0 = ctl.center ? ((0 - ctl.min) / (ctl.max - ctl.min)) * 100 : 0;
  inp.style.setProperty('--a', `${Math.min(c0, p)}%`);
  inp.style.setProperty('--b', `${Math.max(c0, p)}%`);
}

function controlHtml(ctl, i, c, type) {
  switch (ctl.type) {
    case 'range': {
      const v = ctl.get(c);
      const isKeyed = ctl.keyed && c.keys?.length;
      return `<div class="ctl ctl-range" data-i="${i}">
        <div class="ctl-head"><span class="ctl-label">${isKeyed ? '<i class="kdot" title="Animé par des images clés"></i>' : ''}${ctl.label}</span>
          ${ctl.reset != null ? `<button class="reset-btn" data-reset title="Valeur par défaut" ${near(v, ctl.reset) ? 'hidden' : ''}>${icon('reset')}</button>` : ''}
          <label class="num"><input type="number" class="num-in" value="${disp(ctl, v)}" step="${(ctl.step * ctl.k).toFixed(ctl.dec)}" />${ctl.unit ? `<span>${ctl.unit}</span>` : ''}</label></div>
        <input type="range" class="slider${ctl.track ? ` track-${ctl.track}` : ''}" min="${ctl.min}" max="${ctl.max}" step="${ctl.step}" value="${v}" aria-label="${esc(ctl.label)}" />
      </div>`;
    }
    case 'switch': {
      const on = !!ctl.get(c);
      return `<label class="ctl ctl-switch" data-i="${i}"><span><span class="ctl-label">${ctl.label}</span>${ctl.hint ? `<small>${ctl.hint}</small>` : ''}</span>
        <input type="checkbox" class="switch" ${on ? 'checked' : ''} /></label>`;
    }
    case 'seg': {
      const v = ctl.get(c);
      return `<div class="ctl" data-i="${i}"><div class="ctl-label">${ctl.label}</div><div class="seg">${ctl.options
        .map(([val, lab]) => `<button data-v="${val}" class="${String(val) === String(v) ? 'on' : ''}" title="${typeof lab === 'string' && !lab.startsWith('<') ? esc(lab) : val}">${lab}</button>`).join('')}</div></div>`;
    }
    case 'font': {
      const family=c.style[ctl.field];
      return `<div class="ctl" data-i="${i}"><div class="ctl-label">${ctl.label}</div>
        <button class="font-trigger" aria-haspopup="dialog" aria-label="${ctl.label} · ${esc(family)}"><span>${esc(family)}</span></button></div>`;
    }
    case 'select': {
      const v = ctl.get(c);
      return `<div class="ctl" data-i="${i}"><div class="ctl-label">${ctl.label}</div><select>${ctl.options
        .map(([val, lab]) => `<option value="${val}" ${val === v ? 'selected' : ''}>${lab}</option>`).join('')}</select></div>`;
    }
    case 'color': {
      const v = ctl.get(c);
      return `<label class="ctl ctl-color" data-i="${i}"><input type="color" value="${v}" /><span class="ctl-label">${ctl.label}</span><code>${String(v).toUpperCase()}</code></label>`;
    }
    case 'tiles': {
      const v = ctl.get(c);
      return `<div class="ctl" data-i="${i}">${ctl.label ? `<div class="ctl-label">${ctl.label}</div>` : ''}<div class="tile-grid cols-${ctl.cols}">${ctl.options
        .map(([val, lab, full]) => `<button class="tile-opt${val === v ? ' on' : ''}" data-v="${val}" title="${esc(full || lab)}"><canvas width="${ctl.pw * 2}" height="${ctl.ph * 2}"></canvas><span>${esc(lab)}</span></button>`).join('')}</div></div>`;
    }
    case 'transGallery': {
      const cur = c.trans?.type || 'none';
      const cats = ['Tous', ...TRANS_CATS.filter((x) => x !== 'Basique' || true)];
      const sel = transCat;
      const list = Object.entries(TRANS).filter(([, d]) => sel === 'Tous' || d.cat === sel);
      return `<div class="cat-chips in-card" id="transCats">${cats.map((k) => `<button data-tcat="${k}" class="${k === sel ? 'active' : ''}">${k}</button>`).join('')}</div>
        <div class="ctl" id="transGrid"><div class="tile-grid cols-3">${list.map(([id, d]) =>
          `<button class="tile-opt${id === cur ? ' on' : ''}" data-tr="${id}" title="${esc(d.name)}"><canvas width="168" height="100"></canvas><span>${esc(d.name)}</span></button>`).join('')}</div></div>`;
    }
    case 'xy': {
      const x = valueAt(c, 'x', state.time), y = valueAt(c, 'y', state.time);
      const [aw, ah] = state.aspect.split(':').map(Number);
      return `<div class="ctl xy-wrap">
        <div class="xy-pad" id="xyPad" style="aspect-ratio:${aw} / ${ah}" title="Glisse pour déplacer, double-clic pour recentrer">
          <i class="xy-h"></i><i class="xy-v"></i><span class="xy-dot" id="xyDot" style="left:${50 + x * 50}%;top:${50 + y * 50}%"></span></div>
        <div class="xy-fields">
          <label class="num"><b>X</b><input type="number" id="xIn" value="${Math.round(x * 100)}" step="1" /></label>
          <label class="num"><b>Y</b><input type="number" id="yIn" value="${Math.round(y * 100)}" step="1" /></label>
          <button class="chip-btn" id="xyCenter">Centrer</button>
        </div></div>`;
    }
    case 'keyframes': {
      const on = !!keyAt(c, state.time);
      const {times, previous, next}=keyNav(c,state.time);
      const n=times.length;
      return `<span class="key-ctl">
        ${n?'<button id="keyPrev" class="icon-btn" title="Image clé précédente" '+(previous==null?'disabled':'')+'>‹</button>':''}
        <button id="keyBtn" class="key-btn${on ? ' on' : ''}" title="${on ? 'Retirer l\'image clé au curseur' : 'Ajouter une image clé au curseur : la position, la taille et l\'opacité s\'animent entre les images clés'}">${icon('diamond')}${n ? `<b>${n}</b>` : ''}</button>
        ${n ? `<button id="keyNext" class="icon-btn" title="Image clé suivante" ${next==null?'disabled':''}>›</button>
        ${n>1?'<button id="keyPlay" class="icon-btn" title="Revoir le mouvement">'+icon('play')+'</button>':''}
        <button id="keyClear" class="icon-btn" title="Supprimer toutes les images clés">${icon('close')}</button>` : ''}</span>`;
    }
    case 'hint': return `<p class="hint">${ctl.text}</p>`;
    case 'button': return `<button class="btn-block${ctl.primary ? ' btn-primary' : ''}" id="${ctl.id}">${ctl.label}</button>`;
    case 'elementField': return `<label class="element-field">${ctl.label}<input type="text" maxlength="60" data-element-field="${ctl.key}" value="${esc(ctl.key==='text'?c.text:c.style[ctl.key])}"></label>`;
    case 'agenda': return `<div class="agenda-rows">${c.style.rows.map(({title,time},i)=>`
      <div class="agenda-row" data-row="${i}">
        <input aria-label="Horaire ${i+1}" maxlength="8" data-part="time" value="${esc(time)}">
        <button data-shift="-1" aria-label="Monter le chapitre ${i+1}" ${i===0?'disabled':''}>↑</button>
        <button data-shift="1" aria-label="Descendre le chapitre ${i+1}" ${i===c.style.rows.length-1?'disabled':''}>↓</button>
        <button data-shift="0" aria-label="Retirer le chapitre ${i+1}" ${c.style.rows.length===1?'disabled':''}>${icon('trash')}</button>
        <input aria-label="Chapitre ${i+1}" maxlength="80" data-part="title" value="${esc(title)}">
      </div>`).join('')}
      <button class="btn-block" id="agendaAdd" ${c.style.rows.length>=12?'disabled':''}>+ Ajouter un chapitre · ${c.style.rows.length}/12</button></div>`;
    case 'photo': return `<div class="row"><label class="btn-like">${icon('upload')} Photo de profil<input type="file" id="avatarFile" accept="image/*" hidden></label>${c.style.avatar?'<button id="clearAvatar">Retirer</button>':''}</div>`;
    case 'textarea':
      return `<div class="text-edit"><textarea id="textInput" rows="2" placeholder="Ton texte">${esc(c.text)}</textarea>
        ${c.style.sub && !c.words ? '<p class="hint">Va à la ligne : la deuxième ligne prend le style du sous-titre.</p>' : ''}</div>`;
    case 'templateStrip': {
      const templates = c.caption ? CAPTION_TEMPLATES : TEXT_TEMPLATES;
      const custom = Object.keys(customPresets());
      return `<div class="tpl-strip-head"><span class="ctl-label">Modèles</span><select id="tplPick" class="mini-select"><option value="">Tous les modèles…</option>
        ${[...new Set(templates.map((t) => t.cat))].map((cat) => `<optgroup label="${cat}">${templates.filter((t) => t.cat === cat).map((t) => `<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('')}</optgroup>`).join('')}
        ${custom.length ? `<optgroup label="Mes modèles">${custom.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</optgroup>` : ''}</select></div>
        <div class="tpl-strip">${templates.map((t) => `<button class="tpl-mini" data-tpl="${esc(t.name)}" title="${esc(t.name)}"><img alt="" src="${templateThumb(t.name)}" /></button>`).join('')}</div>`;
    }
    case 'textToggles':
      return `<div class="ctl"><div class="toggles">
        <button data-tog="bold" class="${c.style.bold ? 'on' : ''}" title="Gras"><b>G</b></button>
        <button data-tog="italic" class="${c.style.italic ? 'on' : ''}" title="Italique"><i>I</i></button>
        <button data-tog="upper" class="${c.style.upper ? 'on' : ''}" title="Majuscules">AA</button></div></div>`;
    case 'autoSummary': {
      const a = c.quality.auto;
      const parts = [];
      if (a.brightness) parts.push(`exposition ${a.brightness > 0 ? '+' : ''}${a.brightness}`);
      if (a.contrast) parts.push(`contraste ${a.contrast > 0 ? '+' : ''}${a.contrast}`);
      if (a.saturation) parts.push(`saturation +${a.saturation}`);
      if (a.wb) parts.push('dominante de couleur corrigée');
      return `<p class="hint">${parts.length ? `Appliqué : ${parts.join(', ')}.` : 'L\'image était déjà bien réglée.'}</p>
        <div class="row"><button id="autoAdj" class="chip-btn">Recalculer</button><button id="autoRemove" class="chip-btn">Retirer</button></div>`;
    }
    case 'qstatus': return '<div class="progress" id="qProg" hidden><div id="qBar"></div></div><p class="status" id="qMsg"></p>';
    case 'stab': {
      const lv = c.stab?.level || 'forte';
      return `<div class="ctl"><div class="ctl-label">Intensité</div><div class="seg" id="stabSeg">${Object.entries(STAB_LEVELS)
        .map(([k, [lab]]) => `<button data-v="${k}" class="${k === lv ? 'on' : ''}">${lab}</button>`).join('')}</div></div>
        <div class="row"><button id="stabBtn" class="btn-primary">${c.stab ? 'Restabiliser' : 'Stabiliser'}</button><button id="stabCancel" hidden>Annuler</button>${c.stab ? '<button id="stabRemove">Retirer</button>' : ''}</div>
        <p class="hint">${c.stab ? `Zoom de stabilisation · ${Math.round(c.stab.zoom * 100)} %` : 'Forte pour la marche, Fixe pour un cadrage immobile. Les panoramiques sont mieux préservés en mode Normale.'}</p>`;
    }
    case 'smooth': {
      if (c.smooth) return `<p class="hint">Ce clip est un ralenti fluide (${c.smooth.factor}×, ${c.smooth.mode === 'flow' ? 'flux optique' : 'fondu d\'images'}). Le son d'origine ralenti est sur une piste audio.</p>`;
      const def = c.speed < 0.4 ? '0.25' : c.speed < 0.75 ? '0.5' : '0.25';
      return `<div class="ctl"><div class="ctl-label">Vitesse</div><div class="seg" id="smoothFactor">${[['0.5', '0,5×'], ['0.25', '0,25×'], ['0.1', '0,1×']]
        .map(([v, l]) => `<button data-v="${v}" class="${v === def ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="ctl"><div class="ctl-label">Méthode</div><div class="seg" id="smoothMode">${Object.entries(SMOOTH_MODES)
        .map(([k, l], j) => `<button data-v="${k}" class="${j === 0 ? 'on' : ''}">${l.split(' (')[0]}</button>`).join('')}</div></div>
        <button id="smoothBtn" class="btn-block">Créer le ralenti fluide</button>
        <p class="hint">Calcule les images manquantes pour un ralenti sans saccades. Crée une nouvelle version du clip.</p>`;
    }
    case 'lutGallery': return '<div id="lutGallery" class="card"></div>';
    case 'filterInfo': {
      const f = c.filter?.id ? filterById(c.filter.id) : null;
      return `<div class="card"><div class="card-head"><span>Filtre</span></div>
        <div class="filter-info"><strong>${f ? esc(f.name) : 'Aucun filtre'}</strong><button id="openFilters" class="chip-btn">${f ? 'Changer' : 'Choisir'}</button></div>
        ${f ? `<div class="ctl ctl-range"><div class="ctl-head"><span class="ctl-label">Intensité</span><label class="num"><input type="number" class="num-in" id="filterAmtNum" value="${c.filter.amount ?? 100}" /><span>%</span></label></div>
          <input type="range" class="slider" id="filterAmt" min="0" max="100" step="1" value="${c.filter.amount ?? 100}" style="--a:0%;--b:${c.filter.amount ?? 100}%" /></div>` : ''}</div>`;
    }
    case 'audioTools': {
      const t = clipType(c);
      return `<div class="card"><div class="card-head"><span>Outils audio</span></div>
        <button class="btn-block" id="derushBtn">Dérush automatique · Détecter la voix</button>
        ${t === 'video' ? '<button class="btn-block" id="extractBtn">Extraire l\'audio</button>' : ''}
        ${t === 'audio' ? `<button class="btn-block" id="beatBtn">${c.beats ? 'Re-détecter' : 'Détecter'} le rythme</button>` : ''}
        ${c.beats ? `<div class="ctl"><div class="ctl-label">Un plan tous les</div><div class="seg" id="beatSeg">
          <button data-v="1">1 temps</button><button data-v="2" class="on">2</button><button data-v="4">4</button><button data-v="8">8</button></div></div>
          <button class="btn-block" id="fitBtn">Caler les clips vidéo sur le rythme</button>` : ''}
        <p class="hint" id="audioMsg"></p></div>`;
    }
    case 'cleanStatus': return `<p class="hint clean-msg" id="cleanMsg">${cleanText(mediaOf(c), c)}</p>`;
    case 'status': return '<p class="status" id="aiMsg"></p>';
    case 'captionTools':
      return `<div class="card"><div class="card-head"><span>Tous les sous-titres</span></div>
        <div class="row"><button id="styleAll" class="chip-btn">Même style pour tous</button><button id="posAll" class="chip-btn">Même position</button></div></div>`;
  }
  return '';
}

/** Regroupe les contrôles en cartes (une carte par section). */
function buildBody(controls, c, type) {
  let html = '';
  let open = false;
  controls.forEach((ctl, i) => {
    if (ctl.section !== undefined) {
      if (open) html += '</div>';
      html += `<div class="card"><div class="card-head"><span>${ctl.section}</span>${ctl.aside ? controlHtml({ type: ctl.aside }, -1, c, type) : ''}</div>`;
      open = true;
      return;
    }
    const standalone = ['lutGallery','filterInfo', 'audioTools', 'cleanStatus', 'captionTools', 'textarea', 'templateStrip', 'qstatus', 'status'].includes(ctl.type);
    if (standalone && open) { html += '</div>'; open = false; }
    if (!standalone && !open) { html += '<div class="card">'; open = true; }
    html += controlHtml(ctl, i, c, type);
  });
  if (open) html += '</div>';
  return html;
}

function thumbHtml(c, type) {
  const m = mediaOf(c);
  if ((type === 'video' || type === 'image') && m?.thumb) return `<img src="${m.thumb}" alt="" />`;
  if (type === 'text') return '<span class="thumb-text">Aa</span>';
  return icon(type === 'audio' ? 'audio' : 'media');
}

async function replaceFromFile(e, c) {
  const f = e.target.files[0];
  if (!f) return;
  const [id] = await importFiles([f]);
  if (id && state.clips.includes(c)) { replaceMedia(c, id); toast('Média remplacé'); }
}

export function renderProps() {
  const body = $('propsBody');
  clearTransitions(body);
  const c = selectedClip();
  if (!c) {
    body.innerHTML = `<div class="empty-inspector">
      <div class="card proj-card"><div class="card-head"><span>Projet</span></div>${settingsHtml()}</div>
      <h2>Réglages d'un clip</h2>
      <p>Sélectionne un clip sur la timeline ou dans l'aperçu pour régler sa taille, ses couleurs, ses animations ou son son.</p>
      <ul>
        <li><kbd>Espace</kbd><span>lecture ou pause</span></li>
        <li><kbd>S</kbd><span>couper au curseur</span></li>
        <li><kbd>T</kbd><span>ajouter un texte</span></li>
        <li><kbd>?</kbd><span>tous les raccourcis</span></li>
      </ul>
    </div>`;
    return;
  }
  const linkedJoin = c.linkId && adjacentBlock(state,c);
  if (c.linkId && !(linkedJoin && lastTab.model === 'trans')) {
    const parts = linkedClips(c);
    const slots = parts.filter(p => p.frame);
    body.innerHTML = `<div class="empty-inspector">
      <h2>${esc(c.modelName || 'Modèle lié')} · ${parts.length} éléments</h2>
      <p>Déplace le modèle en entier sur la timeline. Délie ses éléments pour les modifier séparément.</p>
      ${linkedJoin ? '<button class="btn-wide" id="modelJoin">Transition d’entrée</button>' : ''}
      <button id="unlinkModel" class="btn-primary btn-wide">${icon('unlink')}Délier</button>
      <h3>Médias du modèle</h3>
      ${slots.map((p, i) => `<div class="model-slot">
        <label class="btn-like" title="Remplacer le média ${i + 1}">${icon('upload')}
          <span>${i + 1} · ${esc(clipLabel(p))}</span>
          <input type="file" data-replace-slot="${i}" accept="video/*,image/*" hidden />
        </label>
        ${clipType(p) === 'video' && mediaOf(p)?.hasAudio !== false
          ? `<button data-slot-sound="${i}" aria-label="${p.volume ? 'Couper' : 'Activer'} le son du média ${i + 1}">${icon(p.volume ? 'vol-mid' : 'vol-off')}</button>` : ''}
      </div>`).join('')}
      <button class="text-btn danger" id="delClip">${icon('trash')}Supprimer le modèle</button>
    </div>`;
    if (linkedJoin) $('modelJoin').onclick = () => setPropsTab(c,'trans');
    $('unlinkModel').onclick = unlinkSelected;
    $('delClip').onclick = deleteSelected;
    body.querySelectorAll('[data-replace-slot]').forEach(input => {
      input.onchange = e => replaceFromFile(e, slots[input.dataset.replaceSlot]);
    });
    body.querySelectorAll('[data-slot-sound]').forEach(button => {
      button.onclick = () => {
        const part = slots[button.dataset.slotSound];
        checkpoint();
        setClipVolume(part, part.volume ? 0 : part.prevVolume || 1);
        emit();
      };
    });
    return;
  }
  const type = clipType(c);
  if (type === 'text') c.style = { ...DEFAULT_STYLE, ...c.style };
  const tabs = TABS.filter((tb) => (!c.linkId || tb.id === 'trans') && tb.when(type, c));
  const tab = tabs.find((tb) => tb.id === lastTab[type]) || tabs[0];
  const item = tab.id==='text' && (widgetOf(c)||accentOf(c)||editorialOf(c)||elementOf(c));
  const controls = (item ? elementControls(item) : tab.controls).filter((ctl) => !ctl.when || ctl.when(type, c));
  const [typeLabel, typeColor] = TYPE_INFO[type];
  const canReplace = !c.linkId && type !== 'text';
  const name = c.linkId ? c.modelName || 'Modèle lié' : clipLabel(c);

  const scroll = body.parentElement.scrollTop;
  body.innerHTML = `
    <div class="insp-hero">
      <div class="insp-thumb" style="--tc:var(${typeColor})">${thumbHtml(c, type)}</div>
      <div class="insp-title">
        <div class="insp-name" title="${esc(name)}">${esc(name.split('\n')[0])}</div>
        <div class="insp-meta"><span class="type-chip" style="--tc:var(${typeColor})">${c.linkId ? 'Modèle' : typeLabel}</span><span>${timeline.fmt(clipDuration(linkedJoin?.block || c))}</span>
      <div class="insp-actions">
        ${canReplace ? `<label class="icon-btn" title="Remplacer le média">${icon('upload')}<input type="file" id="replaceInput" accept="${type === 'audio' ? 'audio/*' : 'video/*,image/*'}" hidden /></label>` : ''}
        ${c.linkId ? '' : `<button class="icon-btn" id="dupClip" title="Dupliquer (Ctrl+D)">${icon('copy')}</button>`}
        <button class="icon-btn danger" id="delClip" title="Supprimer (Suppr)">${icon('trash')}</button>
      </div></div>
      </div>
    </div>
    ${(() => {
      // rail d'icônes (groupes) + sous-onglets du groupe ouvert
      const groups = GROUPS.map((g) => ({ ...g, list: g.tabs.map((id) => tabs.find((tb) => tb.id === id)).filter(Boolean) })).filter((g) => g.list.length);
      const cur = groupOfTab(tab.id);
      const rail = `<nav class="irail" role="tablist" aria-label="Réglages du clip">${c.linkId ? '<button data-tab="model"><span>Modèle</span></button>' : ''}${groups.map((g) => {
        const on = g.id === cur?.id;
        const go = on ? tab.id : (g.list.find((tb) => tb.id === lastSub[g.id]) || g.list[0]).id;
        return `<button role="tab" data-tab="${go}" class="${on ? 'on' : ''}" aria-selected="${on}" title="${esc(g.label)}">${icon(g.icon)}<span>${esc(g.label)}</span></button>`;
      }).join('')}</nav>`;
      const subs = cur && cur.tabs.length > 1 ? `<div class="isub" role="tablist">${groups.find((g) => g.id === cur.id).list.map((tb) => `<button role="tab" data-tab="${tb.id}" class="${tb === tab ? 'on' : ''}" aria-selected="${tb === tab}">${esc(SUBLABEL[tb.id] || tb.label)}</button>`).join('')}</div>` : '';
      return rail + subs;
    })()}
    <div class="insp-body">${buildBody(controls, c, type)}
      <button class="text-btn" id="resetTab">${icon('reset')}Réinitialiser « ${tab.label} »</button>
    </div>`;
  body.parentElement.scrollTop = scroll;
  const activeTab = body.querySelector('.itabs .on');
  activeTab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });

  body.querySelectorAll('[data-tab]').forEach((b) => {
    b.onclick = () => {
      lastTab[c.linkId ? 'model' : type] = b.dataset.tab;
      const g = groupOfTab(b.dataset.tab);
      if (g) lastSub[g.id] = b.dataset.tab;
      body.parentElement.scrollTop = 0; renderProps();
    };
  });

  // --- liaisons ---
  const live = (textChanged) => { if (textChanged) timeline.render(); player.refresh(); };
  let started = false;
  const begin = (keyed=false) => {
    if(started)return;
    if(keyed && c.keys?.length && state.playing){
      // Garder le contrôle sous le pointeur pendant la pause.
      pausingForKey=true;
      try{player.pause();}finally{pausingForKey=false;}
    }
    checkpoint();started=true;
  };
  const end = () => { started = false; emit('props'); };

  body.querySelectorAll('.ctl[data-i]').forEach((el) => {
    const ctl = controls[+el.dataset.i];
    if (!ctl) return;
    if (ctl.type === 'range') {
      const r = el.querySelector('.slider'), n = el.querySelector('.num-in'), rb = el.querySelector('[data-reset]');
      rangeFill(r, ctl);
      const sync = (v) => {
        r.value = v; n.value = disp(ctl, v); rangeFill(r, ctl);
        if (rb) rb.hidden = near(v, ctl.reset);
      };
      r.oninput = () => { begin(ctl.keyed); ctl.set(c, +r.value); sync(+r.value); live(false); };
      r.onchange = end;
      r.ondblclick = () => { if (ctl.reset != null) { begin(); ctl.set(c, ctl.reset); sync(ctl.reset); end(); } };
      n.onchange = () => {
        const v = Math.max(ctl.min, Math.min(ctl.max, (+n.value || 0) / ctl.k));
        begin(); ctl.set(c, v); sync(v); end();
      };
      n.onkeydown = (e) => { if (e.key === 'Enter') n.blur(); };
      if (rb) rb.onclick = () => { begin(); ctl.set(c, ctl.reset); sync(ctl.reset); end(); };
    } else if (ctl.type === 'switch') {
      const inp = el.querySelector('input');
      inp.onchange = () => { begin(); ctl.set(c, inp.checked); end(); };
    } else if (ctl.type === 'seg' || ctl.type === 'tiles') {
      el.querySelectorAll('[data-v]').forEach((b) => {
        b.onclick = () => {
          const raw = b.dataset.v;
          const opt = ctl.options.find(([v]) => String(v) === raw);
          begin(); ctl.set(c, opt ? opt[0] : raw); end();
        };
      });
      if (ctl.type === 'tiles') {
        const prev = ctl.preview || (ctl === TEXT.find((x) => x.type === 'tiles') ? textAnimPreview(c.style) : null);
        if (prev) el.querySelectorAll('.tile-opt').forEach((b) => {
          const cv = b.querySelector('canvas');
          animateTile(cv, (ctx, t) => prev(ctx, b.dataset.v, t, cv.width, cv.height));
        });
      }
    } else if (ctl.type === 'font') {
      const button=el.querySelector('button');
      const current=c.style[ctl.field];
      button.querySelector('span').style.fontFamily='"'+current+'",sans-serif';
      button.onclick=()=>{
        player.pause();
        chooseFont(c,ctl.field,current,family=>{
          if(!state.clips.includes(c))return;
          checkpoint();
          c.style[ctl.field]=family;
          emit('props');
        });
      };
    } else if (ctl.type === 'select') {
      const s = el.querySelector('select');
      s.onchange = () => { begin(); ctl.set(c, s.value); end(); };
    } else if (ctl.type === 'color') {
      const inp = el.querySelector('input');
      inp.oninput = () => { begin(); ctl.set(c, inp.value); el.querySelector('code').textContent = inp.value.toUpperCase(); live(false); };
      inp.onchange = end;
    }
  });

  // pavé de position
  const pad = $('xyPad');
  if (pad) {
    const dot = $('xyDot');
    const setXY = (x, y, final) => {
      setKeyed(c, 'x', x, state.time);
      setKeyed(c, 'y', y, state.time);
      dot.style.left = `${50 + x * 50}%`; dot.style.top = `${50 + y * 50}%`;
      $('xIn').value = Math.round(x * 100); $('yIn').value = Math.round(y * 100);
      if (final) end(); else live(false);
    };
    pad.onpointerdown = (e) => {
      pad.setPointerCapture(e.pointerId);
      begin(true);
      const move = (ev) => {
        const r = pad.getBoundingClientRect();
        let x = ((ev.clientX - r.left) / r.width - 0.5) * 2, y = ((ev.clientY - r.top) / r.height - 0.5) * 2;
        x = Math.max(-1, Math.min(1, Math.abs(x) < 0.04 ? 0 : x)); y = Math.max(-1, Math.min(1, Math.abs(y) < 0.04 ? 0 : y));
        setXY(x, y, false);
      };
      move(e);
      pad.onpointermove = move;
      pad.onpointercancel = pad.onpointerup = () => { pad.onpointermove = pad.onpointerup = pad.onpointercancel = null; end(); };
    };
    pad.ondblclick = () => { begin(); setXY(0, 0, true); };
    $('xyCenter').onclick = () => { begin(); setXY(0, 0, true); };
    $('xIn').onchange = () => { begin(); setXY(Math.max(-1, Math.min(1, +$('xIn').value / 100)), valueAt(c, 'y', state.time), true); };
    $('yIn').onchange = () => { begin(); setXY(valueAt(c, 'x', state.time), Math.max(-1, Math.min(1, +$('yIn').value / 100)), true); };
  }

  // en-tête
  if ($('dupClip')) $('dupClip').onclick = () => pasteClip(c, clipEnd(c));
  $('delClip').onclick = () => deleteSelected();
  if ($('replaceInput')) $('replaceInput').onchange = e => replaceFromFile(e, c);

  // texte
  body.querySelectorAll('[data-element-field]').forEach(input=>{
    const key=input.dataset.elementField;
    input.oninput=()=>{
      begin();
      if(key==='text') c.text=input.value;
      else c.style[key]=input.value;
      live(key==='text');
    };
    input.onchange=end;
  });
  const photo=$('avatarFile');
  if($('agendaAdd')){
    const changeRows=(edit,focus)=>{
      checkpoint();
      const rows=c.style.rows.slice();
      edit(rows);
      c.style.rows=rows;
      emit();
      body.querySelector(`[data-row="${focus}"]`)?.scrollIntoView({block:'nearest'});
    };
    $('agendaAdd').onclick=()=>changeRows(rows=>rows.push({time:'00:00',title:'Nouveau chapitre'}),c.style.rows.length);
    body.querySelectorAll('.agenda-row').forEach(row=>{
      const i=+row.dataset.row;
      row.querySelectorAll('[data-part]').forEach(input=>{
        input.oninput=()=>{
          begin();
          c.style.rows=c.style.rows.map((r,j)=>i===j?{...r,[input.dataset.part]:input.value}:r);
          live(false);
        };
        input.onchange=end;
      });
      row.querySelectorAll('[data-shift]').forEach(button=>button.onclick=()=>{
        const shift=+button.dataset.shift;
        changeRows(rows=>{
          const [current]=rows.splice(i,1);
          if(shift) rows.splice(i+shift,0,current);
        },shift?i+shift:Math.max(i-1,0));
      });
    });
  }
  if(photo) photo.onchange=async()=>{
    if(!photo.files[0]) return;
    try {
      const src=await cropAvatar(photo.files[0]);
      if(!state.clips.includes(c)) return;
      checkpoint(); c.style.avatar=src; emit();
    } catch { toast('Impossible de lire la photo. Essaie un JPEG ou un PNG.','error'); }
  };
  if($('clearAvatar')) $('clearAvatar').onclick=()=>{checkpoint(); delete c.style.avatar; emit();};
  const ta = $('textInput');
  if (ta) {
    ta.oninput = () => { begin(); setClipText(c, ta.value); live(true); };
    ta.onchange = end;
  }
  body.querySelectorAll('[data-tog]').forEach((b) => {
    b.onclick = () => { begin(); c.style[b.dataset.tog] = !c.style[b.dataset.tog]; end(); };
  });
  const applyTemplate = (name) => {
    if (!name || !PRESETS[name]) return;
    checkpoint();
    const keep = c.words && !c.caption ? { mode: c.style.mode } : {};
    c.style = { ...DEFAULT_STYLE, ...keep, ...JSON.parse(JSON.stringify(PRESETS[name])) };
    emit();
    toast(`Modèle « ${name} » appliqué`);
  };
  if ($('tplPick')) $('tplPick').onchange = (e) => applyTemplate(e.target.value);
  body.querySelectorAll('[data-tpl]').forEach((b) => { b.onclick = () => applyTemplate(b.dataset.tpl); });
  if ($('savePreset')) $('savePreset').onclick = () => {
    const name = prompt('Nom de ce style :');
    if (!name || !name.trim()) return;
    saveCustomPreset(name.trim(), c.style);
    renderProps();
    toast(`Style « ${name.trim()} » ajouté à tes modèles`);
  };
  if ($('styleAll')) {
    $('styleAll').onclick = () => { checkpoint(); for (const o of state.clips) if (o.caption) o.style = { ...c.style }; emit(); toast('Style appliqué à tous les sous-titres'); };
    $('posAll').onclick = () => { checkpoint(); for (const o of state.clips) if (o.caption) Object.assign(o, { x: c.x, y: c.y }); emit(); toast('Position appliquée à tous les sous-titres'); };
  }

  // filtre
  if ($('openFilters')) $('openFilters').onclick = () => window.dispatchEvent(new CustomEvent('studio:tool', { detail: 'filters' }));
  if ($('filterAmt')) {
    const r = $('filterAmt'), n = $('filterAmtNum');
    let s0 = false;
    const set = (v) => { c.filter.amount = v; r.value = v; n.value = v; r.style.setProperty('--b', `${v}%`); };
    r.oninput = () => { if (!s0) { checkpoint(); s0 = true; } set(+r.value); player.refresh(); };
    r.onchange = () => { s0 = false; emit('props'); };
    n.onchange = () => { checkpoint(); set(Math.max(0, Math.min(100, +n.value || 0))); emit('props'); };
  }

  // images clés
  if($('smoothKeys')) $('smoothKeys').onclick=()=>{
    player.pause();
    checkpoint();
    c.keys=smoothPositions(c);
    emit();
    toast('Positions lissées · Annuler pour rétablir');
  };
  if ($('keyBtn')) $('keyBtn').onclick = () => {
    player.pause();
    if(state.time<c.start||state.time>=clipEnd(c))player.seek(c.start);
    checkpoint();
    const added = toggleKey(c, state.time);
    emit();
    toast(added ? 'Image clé ajoutée : déplace le curseur et change un réglage pour animer' : 'Image clé retirée');
  };
  for(const [id,direction] of [['keyPrev','previous'],['keyNext','next']]){
    if($(id)) $(id).onclick=()=>{
      const t=keyNav(c,state.time)[direction];
      if(t!=null){player.pause();player.seek(t);}
    };
  }
  if($('keyPlay')) $('keyPlay').onclick=()=>{
    const {times}=keyNav(c,state.time);
    if(times.length>1)player.playRange(times[0],times.at(-1));
  };
  if ($('keyClear')) $('keyClear').onclick = () => {
    checkpoint();
    const vals = { x: valueAt(c, 'x', state.time), y: valueAt(c, 'y', state.time), scale: valueAt(c, 'scale', state.time), rot: valueAt(c, 'rot', state.time), opacity: valueAt(c, 'opacity', state.time) };
    c.keys = null;
    Object.assign(c, vals);
    emit();
  };

  if ($('lutGallery')) renderLuts($('lutGallery'),c);
  // galerie des transitions
  body.querySelectorAll('[data-tcat]').forEach((b) => { b.onclick = () => { transCat = b.dataset.tcat; renderProps(); }; });
  showTransitions(body);
  body.querySelectorAll('[data-tr]').forEach((b) => {
    b.onclick = () => {
      checkpoint();
      const id = b.dataset.tr;
      // chaque transition a sa durée idéale ; on la reprend sauf si tu l'avais changée
      const prevDef = TRANS[c.trans?.type]?.dur ?? 0.5;
      const keepDur = c.trans && Math.abs((c.trans.dur ?? 0.5) - prevDef) > 0.01;
      c.trans = id === 'none' ? null : { type: id, dur: keepDur ? c.trans.dur : (TRANS[id].dur ?? 0.5) };
      emit();
      // l'aperçu joue tout de suite le passage, pour voir la transition en direct
      const block = adjacentBlock(state,c)?.block || c;
      const d = c.trans ? Math.min(c.trans.dur, clipDuration(block)) : 0;
      player.playRange(block.start - d - 0.7, block.start + 0.7);
    };
  });

  // transitions
  if ($('transAll')) $('transAll').onclick = () => {
    checkpoint();
    const tr = { ...TRANS_DEF, ...c.trans };
    let n = 0;
    for (const o of state.clips) if (o.text == null && clipType(o) !== 'audio' && prevAdjacent(o)) { o.trans = { ...tr }; n++; }
    emit();
    toast(`Transition appliquée à ${n} coupe${n > 1 ? 's' : ''}`);
  };

  // pipette fond vert
  if ($('pickColor')) $('pickColor').onclick = () => {
    const cv = $('canvas');
    $('pickColor').textContent = 'Clique sur la couleur du fond dans l\'aperçu…';
    const was = c.chroma.on;
    c.chroma.on = false;
    player.draw();
    const pick = (e) => {
      e.stopImmediatePropagation();
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      const x = Math.floor(((e.clientX - r.left) / r.width) * cv.width);
      const y = Math.floor(((e.clientY - r.top) / r.height) * cv.height);
      const [pr, pg, pb] = cv.getContext('2d').getImageData(x, y, 1, 1).data;
      checkpoint();
      c.chroma = { ...CHROMA_DEF, ...c.chroma, on: was, color: '#' + [pr, pg, pb].map((v) => v.toString(16).padStart(2, '0')).join('') };
      emit();
    };
    cv.addEventListener('pointerdown', pick, { once: true, capture: true });
  };

  // choix segmentés « locaux » (stabilisation, ralenti, rythme)
  for (const id of ['stabSeg', 'smoothFactor', 'smoothMode', 'beatSeg']) {
    const g = $(id);
    if (!g) continue;
    g.querySelectorAll('[data-v]').forEach((b) => {
      b.onclick = () => {
        g.querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('on', x === b));
        if(id==='stabSeg' && c.stab && hasAnalysis(c) && c.stab.level!==b.dataset.v) $('stabBtn').click();
      };
    });
  }
  const segVal = (id) => $(id)?.querySelector('.on')?.dataset.v;

  // qualité
  const qMsg = (t) => { const el = $('qMsg'); if (el) el.textContent = t; };
  const qProg = (p) => { const pr = $('qProg'); if (!pr) return; pr.hidden = p == null; if (p != null) $('qBar').style.width = `${Math.round(p * 100)}%`; };
  const qRun = async (fn) => {
    document.querySelectorAll('#stabBtn, #smoothBtn, #autoAdj').forEach((b) => { b.disabled = true; });
    try { await fn(); } catch (err) { console.error(err); toast(`Erreur : ${err.message}`, 'error'); qMsg(''); qProg(null); }
    finally { document.querySelectorAll('#stabBtn, #smoothBtn, #autoAdj').forEach((b) => { if (b.isConnected) b.disabled = false; }); }
  };
  if ($('autoAdj')) $('autoAdj').onclick = () => qRun(async () => {
    qMsg('Analyse de l\'image…');
    await autoAdjust(c);
    qMsg('');
    toast('Ajustement automatique appliqué. Désactive-le ou dose-le ici, ou fais Ctrl+Z.');
  });
  if ($('autoRemove')) $('autoRemove').onclick = () => {
    checkpoint();
    delete c.quality.auto;
    emit();
    toast('Ajustement automatique retiré');
  };
  if ($('stabBtn')) $('stabBtn').onclick = () => qRun(async () => {
    qMsg('Analyse du mouvement de la caméra…');
    qProg(0);
    player.pause();
    const controller=new AbortController(),cancel=$('stabCancel');
    cancel.hidden=false;
    cancel.onclick=()=>controller.abort();
    const buttons=document.querySelectorAll('#stabSeg button,#stabRemove');
    buttons.forEach(b=>b.disabled=true);
    try {
      const r=await stabilize(c,segVal('stabSeg')||'forte',p=>{
        if(cancel.isConnected){qProg(p);qMsg(`Analyse du mouvement… ${Math.round(p*100)} %`);}
      },controller.signal);
      toast(`Stabilisation ${STAB_LEVELS[r.level][0]} · Zoom ${Math.round(r.zoom*100)} %`);
    }catch(error){
      if(!controller.signal.aborted)throw error;
    }finally{
      buttons.forEach(b=>b.disabled=false);
      if(cancel.isConnected){cancel.hidden=true;qProg(null);qMsg('');}
    }
  });
  if ($('stabRemove')) $('stabRemove').onclick = () => { checkpoint(); c.stab = null; emit(); toast('Stabilisation retirée'); };
  if ($('smoothBtn')) $('smoothBtn').onclick = () => qRun(async () => {
    const factor = +(segVal('smoothFactor') || 0.25), mode = segVal('smoothMode') || 'flow';
    qProg(0);
    const t0 = performance.now();
    const r = await smoothSlowmo(c, factor, mode, (p) => {
      qProg(p);
      const el = (performance.now() - t0) / 1000, left = p > 0.03 ? Math.round((el / p) * (1 - p)) : null;
      qMsg(`Calcul des images… ${Math.round(p * 100)} %${left != null ? ` (encore ~${left} s)` : ''}`);
    });
    qProg(null);
    toast(`Ralenti fluide créé : ${r.frames} images, ${r.duration.toFixed(1)} s`);
  });

  // IA
  const aiMsg = (t) => { const el = $('aiMsg'); if (el) el.textContent = t; };
  const aiRun = async (btn, fn) => {
    btn.disabled = true;
    try { await fn((t) => aiMsg(t)); } catch (err) { console.error(err); aiMsg(`Erreur : ${err.message}. Vérifie ta connexion (le modèle se télécharge la première fois).`); }
    finally { if (btn.isConnected) btn.disabled = false; }
  };
  if ($('retryScene')) $('retryScene').onclick = () => import('./sceneDialog.js').then(m=>m.sceneDialog(c));
  if ($('freezeScene')) $('freezeScene').onclick = () => {
    checkpoint();
    Object.assign(c,propsAt(c,state.time),{keys:null,sceneSource:null});
    emit();toast('Position du titre conservée');
  };
  if ($('trackTitle')) $('trackTitle').onclick = () => $('sceneTextBtn').click();
  if ($('subjectBtn')) $('subjectBtn').onclick = () => selectSubject(c);
  if ($('resetTracking')) $('resetTracking').onclick = () => {
    checkpoint();Object.assign(c,withoutTracking(c));emit();toast('Cadrage initial restauré');
  };
  if ($('reframeBtn')) $('reframeBtn').onclick = () => aiRun($('reframeBtn'), (s) => autoReframe(c, (t) => { s(t); setTimeout(() => aiMsg(t), 0); }));
  if ($('upscaleBtn')) $('upscaleBtn').onclick = () => aiRun($('upscaleBtn'), (s) => upscaleImage(c, (t) => { s(t); setTimeout(() => aiMsg(t), 0); }));
  if (c.removeBg && tab.id === 'ai') {
    aiMsg('Chargement du détourage… (≈ 16 Mo la première fois)');
    loadSegmenter(() => { aiMsg('Détourage prêt.'); player.refresh(); }).catch((e) => aiMsg(`Erreur de chargement du détourage : ${e.message}`));
  }

  // outils audio
  const msg = (t) => { const el = $('audioMsg'); if (el) el.textContent = t; };
  const busyBtn = async (btn, label, fn) => {
    const old = btn.textContent;
    btn.disabled = true; btn.textContent = label;
    try { await fn(); } catch (err) { console.error(err); msg(`Erreur : ${err.message}`); }
    finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = old; } }
  };
  if ($('derushBtn')) $('derushBtn').onclick = () => window.dispatchEvent(new CustomEvent('studio:derush'));
  if ($('extractBtn')) $('extractBtn').onclick = () => { extractAudio(c); toast('Le son est maintenant sur sa propre piste'); };
  if ($('beatBtn')) $('beatBtn').onclick = () => busyBtn($('beatBtn'), 'Analyse du rythme…', async () => {
    const res = await detectBeats(mediaOf(c));
    if (!res) return msg("Ce clip n'a pas de son.");
    checkpoint();
    c.beats = res.beats;
    c.bpm = res.bpm;
    emit();
    toast(`${res.bpm} BPM, ${res.beats.length} temps forts détectés`);
  });
  if ($('fitBtn')) $('fitBtn').onclick = () => {
    const n = fitToBeats(c, +(segVal('beatSeg') || 2));
    toast(n ? `${n} clips calés sur le rythme` : 'Aucun clip vidéo ou photo sur la piste principale (V1)', n ? 'ok' : 'error');
  };

  // réinitialiser l'onglet courant
  $('resetTab').onclick = () => {
    checkpoint();
    switch (tab.id) {
      case 'text': {
        const keep = {};
        if(item?.key) for(const key of ['rows','number','subtitle','detail','extra','value']) if(key in c.style) keep[key]=c.style[key];
        c.style = { ...DEFAULT_STYLE, ...(item?.style || {}), ...keep };
        break;
      }
      case 'base': Object.assign(c, { x: 0, y: c.caption ? c.y : 0, scale: 1, rot: 0, opacity: 1, keys: null }); if (type === 'video') c.speed = 1; break;
      case 'anim': c.animIn = c.animOut = c.animLoop = c.motion = null; break;
      case 'trans': c.trans = null; break;
      case 'lut': c.lut=c.lut?{id:c.lut.id}:null; break;
      case 'color': c.color = null; c.filter = null; break;
      case 'ai': c.removeBg = false; break;
      case 'quality': c.quality = null; c.stab = null; break;
      case 'fx': Object.assign(c, { fit: 'contain', bgFill: null, flip: false, blend: 'source-over', mask: 'none', chroma: null }); break;
      case 'sound': Object.assign(c, { volume: c.frame && !c.audioOnly ? 0 : 1, fadeIn: 0, fadeOut: 0, duck: 0, enhance: false, denoise: 0, isolate: false }); if (type === 'audio') c.speed = 1; break;
    }
    emit();
    toast(`Onglet « ${tab.label} » réinitialisé`);
  };
}

/** Les réglages animés changent avec le temps : on rafraîchit le panneau quand le curseur bouge. */
let pausingForKey=false;
export function refreshIfKeyed() {
  if(pausingForKey)return;
  const c = selectedClip();
  if (!c?.linkId && c?.keys?.length && propsTabOf(c) === 'base') renderProps();
}

/** Onglets de réglages disponibles pour un clip (barre d'outils du bas sur téléphone). */
export function propsTabs(c) {
  if (!c) return [];
  const type = clipType(c);
  return TABS.filter((tb) => tb.when(type, c)).map(({ id, label, icon: ic }) => ({ id, label, icon: ic }));
}
/** Onglet affiché pour ce clip. */
export function propsTabOf(c) {
  if (c?.linkId) return prevAdjacent(c) && lastTab.model === 'trans' ? 'trans' : 'model';
  const tabs = propsTabs(c);
  return (tabs.find((tb) => tb.id === lastTab[clipType(c)]) || tabs[0])?.id;
}
/** Affiche un onglet précis des réglages du clip. */
export function setPropsTab(c, id) {
  lastTab[c.linkId ? 'model' : clipType(c)] = id;
  const scroller = $('propsBody')?.parentElement;
  if (scroller) scroller.scrollTop = 0;
  renderProps();
}

/** Texte d'état du son nettoyé (réduction du bruit, isolation de la voix). */
export function cleanText(m, c) {
  const e = cleanStatus(m, c);
  if (!e) return '';
  if (e.state === 'wait') return 'Préparation du son…';
  if (e.state === 'busy') return `Nettoyage du son… ${e.pct || 0} %`;
  if (e.state === 'ready') return 'Son nettoyé : c\'est lui que tu entends et qui sera exporté.';
  if (e.state === 'none') return 'Ce clip n\'a pas de son à nettoyer.';
  return 'Nettoyage du son impossible sur ce clip.';
}

function renderLuts(host,c) {
  const cats=[...new Set(LUTS.map(p=>p.cat))];
  const active=LUTS.find(p=>p.id===c.lut?.id);
  const base=document.createElement('canvas');
  base.width=184;base.height=136;
  const g=base.getContext('2d');
  const apply=id=>{
    if(id===c.lut?.id)return;
    player.pause();
    if(state.time<c.start||state.time>=clipEnd(c))player.seek(c.start);
    checkpoint();
    c.lut=id?{...lutSettings(c.lut),id}:null;
    emit();
  };
  if($('lutOriginal'))$('lutOriginal').onclick=()=>apply(null);
  const title=document.createElement('div');
  title.className='card-head';
  title.innerHTML='<span>'+(active?.name||'Choisir une LUT')+'</span><small>'+LUTS.length+' LUT · SDR</small>';
  const bar=document.createElement('div'),grid=document.createElement('div');
  bar.className='cat-chips in-card';grid.className='tile-grid cols-3';
  host.append(title,bar,grid);
  function paint(){
    const tiles=[...grid.querySelectorAll('canvas')];
    function next(){
      const canvas=tiles.shift();
      if(!canvas?.isConnected)return;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(base,0,0);
      postProcess(ctx,base.width,base.height,{lut:{id:canvas.parentNode.dataset.lut}});
      if(tiles.length)requestAnimationFrame(next);
    }
    requestAnimationFrame(next);
  }
  function select(cat){
    for(const button of bar.children)button.classList.toggle('active',button.textContent===cat);
    grid.replaceChildren();
    for(const p of LUTS.filter(p=>p.cat===cat)){
      const tile=document.createElement('button');
      tile.className='tile-opt'+(active===p?' on':'');
      tile.dataset.lut=p.id;tile.title=p.name;
      tile.setAttribute('aria-pressed',String(active===p));
      tile.innerHTML='<canvas width="184" height="136"></canvas><span>'+p.name+'</span>';
      tile.onclick=()=>apply(p.id);
      grid.append(tile);
    }
    paint();
  }
  for(const name of cats){
    const button=document.createElement('button');
    button.textContent=name;button.onclick=()=>select(name);bar.append(button);
  }
  function capture(img){
    const w=img.videoWidth||img.naturalWidth||img.width,h=img.videoHeight||img.naturalHeight||img.height;
    if(!w||!h)return false;
    const k=Math.max(base.width/w,base.height/h);
    g.drawImage(img,(base.width-w*k)/2,(base.height-h*k)/2,w*k,h*k);
    return true;
  }
  const frame=player.clipFrame(c);
  if(!frame||!capture(frame)){
    drawDemo(g,base.width,base.height);
    const thumb=mediaOf(c)?.thumb;
    if(thumb){
      const img=new Image();
      img.onload=()=>{if(host.isConnected&&capture(img))paint()};
      img.src=thumb;
    }
  }
  select(active?.cat||cats[0]);

}
