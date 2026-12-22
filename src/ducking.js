// Baisse automatique de la musique : elle s'efface quand une voix ou le son d'une vidéo joue.
// Une seule courbe de volume (fondus compris), lue par l'aperçu, l'export web et l'iPhone.
const ATTACK = 0.25, RELEASE = 0.5, GAP = 1, SHORT = 0.8;
const endOf = (c) => c.start + (c.out - c.in) / c.speed;

/** Moments où un autre son du montage joue. Les bruitages très courts et les autres musiques baissées ne comptent pas. */
export function voiceSpans(clip, clips, mediaOf) {
  const a = clip.start, b = endOf(clip);
  const spans = [];
  for (const o of clips) {
    if (o === clip || o.id === clip.id || o.duck > 0 || !(o.volume > 0) || o.text != null) continue;
    const m = mediaOf(o);
    if (!m || m.type === 'image' || m.hasAudio === false) continue;
    const start = o.start, end = endOf(o);
    if (end - start < SHORT || end <= a || start >= b) continue;
    spans.push([start, end]);
  }
  spans.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s[0] - last[1] < GAP) last[1] = Math.max(last[1], s[1]);
    else merged.push([...s]);
  }
  return merged;
}
/** Part du volume gardée au temps `t` (1 = plein volume). */
export function duckAt(clip, spans, t) {
  const low = 1 - Math.max(0, Math.min(1, clip.duck || 0));
  let v = 1;
  for (const [a, b] of spans) {
    const k = t < a ? 1 - (a - t) / ATTACK : t > b ? 1 - (t - b) / RELEASE : 1;
    if (k > 0) v = Math.min(v, 1 - (1 - low) * k);
  }
  return v;
}
/** Courbe complète [[temps, volume], …] d'une musique, ou null si rien ne la fait baisser. */
export function duckLevels(clip, clips, mediaOf) {
  if (!(clip.duck > 0)) return null;
  const spans = voiceSpans(clip, clips, mediaOf);
  if (!spans.length) return null;
  const start = clip.start, end = endOf(clip), fi = clip.fadeIn || 0, fo = clip.fadeOut || 0;
  const times = new Set([start, end, start + fi, end - fo]);
  for (const [a, b] of spans) for (const t of [a - ATTACK, a, b, b + RELEASE]) times.add(t);
  const steps = [...times].filter((t) => t >= start && t <= end).sort((x, y) => x - y);
  const at = (t) => {
    let f = 1;
    if (fi > 0) f = Math.min(f, (t - start) / fi);
    if (fo > 0) f = Math.min(f, (end - t) / fo);
    return clip.volume * Math.max(0, Math.min(1, f)) * duckAt(clip, spans, t);
  };
  const out = [];
  steps.forEach((t, i) => {
    const prev = steps[i - 1];
    if (i && t - prev < 0.002) return;
    // un fondu et une baisse au même moment donnent une courbe : un point au milieu suffit à l'oreille
    if (i && t - prev < 6) out.push([(prev + t) / 2, at((prev + t) / 2)]);
    out.push([t, at(t)]);
  });
  return out;
}
