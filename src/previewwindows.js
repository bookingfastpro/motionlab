import { previewPlans, sequencePlan } from './sequence.js';

const endOf = c => c.start + (c.out - c.in) / c.speed;
const transition = c => c.trans?.type && c.trans.type !== 'none' ? c.trans.dur : 0;
const LIMIT = 12;

// Index temporel léger. Aucun fichier n'est ouvert ici. Ne jamais couper
// une animation de modèle ou la partie d'un plan utilisée par un raccord.
export function previewWindows(state) {
  const media = new Map(state.media.map(m => [m.id, m]));
  const videos = state.clips.filter(c => !c.audioOnly && media.get(c.mediaId)?.type === 'video')
    .sort((a,b) => a.start - b.start);
  const groups = [];
  for (const c of videos) {
    const tail = groups.at(-1);
    const end = endOf(c);
    if (!Number.isFinite(end) || end <= c.start) continue;
    if (tail && (c.start < tail.end - 0.0001 ||
        (Math.abs(c.start - tail.end) <= 0.0001 && !tail.model && !c.frame))) {
      tail.end = Math.max(end, tail.end);
      tail.model ||= !!c.frame;
      tail.clips.push(c);
    } else groups.push({ start: c.start, end, model: !!c.frame, clips: [c] });
  }
  const windows = [];
  for (const group of groups) {
    if (group.model) {
      windows.push({ start: group.start, end: group.end, model: true });
      continue;
    }
    let start = group.start, cursor = 0;
    // Préférer une coupe franche. Dans un long plan, placer la limite
    // en dehors du fondu et conserver au moins une seconde après la coupe.
    while (group.end - start > LIMIT + 2) {
      const target = start + LIMIT;
      while (cursor < group.clips.length && group.clips[cursor].start < start + 7) cursor++;
      let cut;
      for (let i = cursor; i < group.clips.length && group.clips[i].start <= target; i++) {
        if (!transition(group.clips[i])) cut = group.clips[i];
      }
      let end = cut?.start ?? target;
      if (!cut) {
        for (let i = cursor; i < group.clips.length; i++) {
          const c = group.clips[i];
          const begin = Math.max(group.clips[i-1]?.start ?? start, c.start - transition(c));
          if (begin > end + 0.001) break;
          if (c.start + 0.04 > end) {
            const following = group.clips[i+1];
            const free = following ? following.start - transition(following) - c.start : endOf(c) - c.start;
            end = c.start + Math.max(0.04, Math.min(1, free / 2));
          }
        }
      }
      if (end >= group.end - 1) break;
      windows.push({ start, end, model: false });
      start = end;
    }
    windows.push({ start, end: group.end, model: false });
  }
  return windows;
}

export function windowPlan(state, span, width, height) {
  const { start, end, model } = span;
  const clips = state.clips.filter(c => c.start < end - 1e-6 && endOf(c) > start + 1e-6);
  if (model) return previewPlans({ ...state, clips }, width, height)[1];
  // Temps locaux pour AVFoundation, temps projet pour l'animation et le texte.
  const local = clips.map(c => ({
    ...c, start: Math.max(0, c.start - start),
    in: c.in + Math.max(0, start - c.start) * c.speed,
    out: Math.min(c.out, c.in + (end - c.start) * c.speed),
  }));
  const plan = sequencePlan({ ...state, clips: local }, width, height);
  if (!plan) return null;
  const originals = new Map(local.map((c, i) => [c, clips[i]]));
  return { ...plan, start, end, key: start + '|' + plan.key,
    videos: plan.videos.map(c => originals.get(c)),
    titles: plan.titles.map(c => originals.get(c)) };
}

// Ne retenir que la portion visible et la suivante à l'approche du raccord.
export function nearby(windows, time, lead) {
  let lo = 0, hi = windows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (windows[mid].end <= time) lo = mid + 1;
    else hi = mid;
  }
  const current = windows[lo]?.start <= time ? windows[lo] : null;
  const next = windows[current ? lo + 1 : lo];
  return [current, next && next.start - time <= lead ? next : null];
}
