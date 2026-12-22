// Mode Image : amélioration automatique d'une photo, et copie du style d'un élément vers d'autres.
import { autoLook } from '../autoLook.js';

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Réglages conseillés pour une photo, à partir de ses pixels RGBA (une petite version suffit). */
export function enhanceAdjust(pixels, current = {}) {
  let opaque = pixels;
  // sujet détouré : les pixels transparents ne disent rien de la lumière
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 200) {
    const keep = [];
    for (let j = 0; j < pixels.length; j += 4) if (pixels[j + 3] >= 200) keep.push(pixels[j], pixels[j + 1], pixels[j + 2], 255);
    opaque = keep;
    break;
  }
  if (opaque.length < 400) return { ...current };
  const { auto } = autoLook([opaque]);
  const [r, g, b] = auto.wb || [1, 1, 1];
  // mêmes curseurs que le panneau Réglages : température (bleu ↔ orange) et teinte (vert ↔ magenta)
  const temperature = clamp(Math.round((r - b) / (0.18 * (r + b)) * 100), -60, 60);
  const tint = clamp(Math.round((1 - 2 * g / (r + b)) / 0.14 * 100), -40, 40);
  return { ...current, brightness: auto.brightness, contrast: auto.contrast, saturation: auto.saturation, temperature, tint, sharpen: Math.max(current.sharpen || 0, 12) };
}

const KEYS = {
  image: ['filter', 'lut', 'adjust', 'stroke', 'shadow', 'fade', 'opacity', 'radius'],
  text: ['font', 'color', 'gradient', 'weight', 'italic', 'underline', 'strike', 'upper', 'align', 'letter', 'lineHeight', 'effect', 'stroke', 'highlight', 'curve', 'shadow', 'opacity'],
  shape: ['fill', 'gradient', 'stroke', 'strokeWidth', 'dash', 'shadow', 'opacity'],
};
export const canCopyStyle = (l) => !!l && !!KEYS[l.type];
export function copyLayerStyle(l) {
  if (!canCopyStyle(l)) return null;
  return { type: l.type, values: Object.fromEntries(KEYS[l.type].map((k) => [k, clone(l[k])])) };
}
export const styleFits = (l, style) => !!l && !!style && l.type === style.type && !l.locked;
/** Applique un style copié. Le texte, la photo, la taille et la place ne changent pas. Renvoie les éléments modifiés. */
export function pasteLayerStyle(layers, style) {
  const list = layers.filter((l) => styleFits(l, style));
  for (const l of list) for (const [k, v] of Object.entries(style.values)) {
    if (v === undefined) delete l[k];
    else l[k] = clone(v);
  }
  return list;
}
