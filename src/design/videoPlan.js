// Plan du passage d'un design en vidéo (sans rendu ni stockage) : partagé par le web et l'iPhone.
import { nearestAspect } from './model.js';

/** Animation d'entrée selon le type de calque et le style choisi. */
export function entryFor(layer, style) {
  if (style === 'none') return null;
  if (style === 'fade') return { type: 'fade', dur: 0.6 };
  if (style === 'pop') return { type: 'pop', dur: 0.5 };
  if (layer.type === 'text') return { type: 'slideUp', dur: 0.6 };
  if (layer.type === 'image') return { type: 'zoomOut', dur: 0.7 };
  return { type: 'pop', dur: 0.5 };
}
/**
 * Plan du montage (sans rendu) : pour chaque page, le fond puis les calques en ordre d'empilement,
 * avec leur début, leur fin et leur animation. Au-delà de `maxTracks` calques, les derniers sont fusionnés.
 */
export function videoPlan(d, { duration = 5, style = 'cascade', stagger = 0.25, maxTracks = 12 } = {}) {
  const pages = d.pages.map((page, pi) => {
    const start = pi * duration;
    const visible = page.layers.filter((l) => !l.hidden);
    const groups = [];
    visible.forEach((l, i) => {
      if (groups.length < maxTracks - 1 || i === 0) groups.push([l]);
      else groups.at(-1).push(l);
    });
    return {
      start, end: start + duration,
      items: groups.map((layers, i) => {
        const delay = style === 'cascade' || style === 'pop' ? Math.min(duration * 0.5, i * stagger) : 0;
        return { layers, start: start + delay, end: start + duration, anim: entryFor(layers[0], style) };
      }),
    };
  });
  const tracks = Math.max(1, ...pages.map((p) => p.items.length)) + 1; // + le fond
  return { pages, tracks, length: d.pages.length * duration, aspect: nearestAspect(d.w, d.h) };
}
