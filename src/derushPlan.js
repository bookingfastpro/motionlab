// Silero v5 produit une probabilité de parole par fenêtre de 512 échantillons.
export const hop = 512 / 16000;
export const presets = {
  Souple: { sensitivity: 75, pause: 850, before: 200, after: 300 },
  Auto: { sensitivity: 60, pause: 500, before: 120, after: 180 },
  Dynamique: { sensitivity: 50, pause: 270, before: 60, after: 90 },
};

// Hystérésis et seuil court pour ne pas perdre les réponses brèves.
// Les réglages sont exprimés en temps de montage, les coupes en temps source.
export function planCuts(scores, clip, settings) {
  const high = .8 - .006 * settings.sensitivity;
  const low = Math.max(.07, high - .16);
  const runs = [];
  const {in:from, out:to, speed} = clip;
  const scale = speed / 1000;
  let start = -1, peak = 0;
  for (let i = 0; i <= scores.length; i++) {
    const p = scores[i] || 0;
    if (start < 0 && p >= high) start = i;
    if (start < 0) continue;
    peak = Math.max(peak, p);
    if (p >= low) continue;
    if (i - start >= 3 || (i - start >= 2 && peak >= .8)) {
      const a = from + start * hop, b = Math.min(to, from + i * hop);
      const prev = runs.at(-1);
      if (prev && a - prev[1] < settings.pause * scale) prev[1] = b;
      else runs.push([a,b]);
    }
    start = -1;
    peak = 0;
  }
  if (!runs.length) return null;
  const cuts = [];
  let cursor = from;
  for (const [a,b] of runs) {
    const end = a - settings.before * scale;
    if (end - cursor >= .075 * speed && (cursor > from || a - from >= settings.pause * scale))
      cuts.push([cursor,end]);
    cursor = Math.min(to, b + settings.after * scale);
  }
  if (to - cursor >= .075 * speed && to - runs.at(-1)[1] >= settings.pause * scale)
    cuts.push([cursor,to]);
  return cuts;
}

export function keptRanges(clip, cuts) {
  const ranges = [];
  let cursor = clip.in;
  for (const [a,b] of cuts) {
    if (a > cursor) ranges.push([cursor,a]);
    cursor = b;
  }
  if (cursor < clip.out) ranges.push([cursor,clip.out]);
  return ranges;
}
