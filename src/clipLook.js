// Copier les réglages d'un plan vers d'autres, et donner la même durée à des photos.
import { state, checkpoint, emit, clipType, clipEnd } from './state.js';
import { ripple } from './capcut.js';

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const VISUAL = ['filter', 'lut', 'color', 'quality', 'chroma', 'blend', 'mask', 'bgFill', 'fit', 'opacity', 'animIn', 'animOut', 'animLoop', 'motion'];
const TEXT = ['animIn', 'animOut', 'animLoop', 'opacity'];
const SOUND = ['volume', 'fadeIn', 'fadeOut', 'denoise', 'isolate', 'enhance', 'duck'];
// Le contenu d'un titre ou d'un élément animé reste celui du bloc d'arrivée.
const CONTENT = ['rows', 'number', 'subtitle', 'detail', 'extra', 'value', 'handle', 'button', 'confirmed', 'avatar'];
/** Morceaux d'une même courbe de vitesse, dans l'ordre : ils se règlent comme un seul plan. */
const pieces = (c) => (c.curve ? state.clips.filter((x) => x.curve?.group === c.curve.group).sort((a, b) => a.curve.i - b.curve.i) : [c]);
const elementOf = (c) => c.style?.element || '';
const family = (c) => { const t = clipType(c); return t === 'image' ? 'video' : t; };

/** Réglages copiables d'un plan (sans sa position, sa durée, ses images clés ni sa stabilisation). */
export function copyLook(c) {
  if (!c || c.linkId) return null;
  const kind = family(c);
  const keys = kind === 'text' ? TEXT : kind === 'audio' ? SOUND : VISUAL;
  const look = { kind, values: Object.fromEntries(keys.map((k) => [k, clone(c[k])])) };
  const run = pieces(c);
  if (run.length > 1) { look.values.animIn = clone(run[0].animIn); look.values.animOut = clone(run.at(-1).animOut); }
  if (kind === 'text') { look.style = clone(c.style) || {}; look.element = elementOf(c); look.caption = !!c.caption; }
  return look;
}
export const canPasteLook = (c, look) => !!(c && look && !c.linkId && family(c) === look.kind && (look.kind !== 'text' || elementOf(c) === look.element));
/** Clips du montage qui peuvent recevoir ces réglages. */
export const lookTargets = (look, except) => {
  const own = except ? pieces(except) : [];
  return state.clips.filter((c) => !own.includes(c) && canPasteLook(c, look) && (look.kind !== 'text' || !!c.caption === look.caption));
};

/**
 * Colle les réglages sur des plans, en une seule étape d'annulation. Renvoie le nombre de plans modifiés.
 * `many` : collage sur tout le montage ; la baisse automatique reste alors propre à la musique (sinon la voix
 * serait elle aussi « baissée » et ne ferait plus baisser la musique).
 */
export function pasteLook(clips, look, many = false) {
  const targets = [...new Set(clips.filter((c) => canPasteLook(c, look)).flatMap(pieces))];
  if (!targets.length) return 0;
  checkpoint();
  for (const c of targets) {
    const first = !(c.curve?.i > 0), last = !c.curve || c.curve.i === c.curve.n - 1;
    for (const [k, v] of Object.entries(look.values)) {
      if (many && k === 'duck') continue;
      // l'entrée et la sortie ne jouent qu'aux deux bouts d'un plan à vitesse variable
      const mine = k === 'animIn' && !first || k === 'animOut' && !last ? null : v;
      for (const [o, value] of c.curve?.src ? [[c, mine], [c.curve.src, v]] : [[c, mine]]) {
        if (value === undefined) delete o[k];
        else o[k] = clone(value);
      }
    }
    if (look.style) {
      const own = c.style || {};
      const style = clone(look.style);
      for (const k of CONTENT) { delete style[k]; if (k in own) style[k] = clone(own[k]); }
      c.style = style;
    }
  }
  emit();
  return targets.length;
}

/** Photos et titres libres : leur durée se choisit. */
export const canSetDuration = (c) => !!c && !c.linkId && !c.caption && ['image', 'text'].includes(clipType(c));
/** Donne la durée `seconds` à ces blocs. La suite de chaque piste avance ou recule d'autant. */
export function setDurations(clips, seconds) {
  const list = clips.filter(canSetDuration).sort((a, b) => a.start - b.start);
  if (!list.length || !(seconds >= 0.1)) return 0;
  checkpoint();
  for (const c of list) {
    const end = clipEnd(c), out = c.in + seconds * c.speed;
    const delta = c.start + seconds - end;
    c.out = out;
    // un titre posé seul sur sa piste ne décale rien d'autre que ses voisins de piste
    ripple(c.track, end, delta, new Set([c]));
  }
  emit();
  return list.length;
}
