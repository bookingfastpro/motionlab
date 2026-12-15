import { incomingTime } from './frameTiming.js';

// Même tolérance que le bouton de raccord de la timeline. Une transition
// conservée après un rognage reste inactive tant que les plans sont séparés.
export function transitionSource(clips, clip) {
  if (!clip.trans || clip.trans.type === 'none' || clip.audioOnly || clip.linkId) return null;
  return clips.find(prev => prev !== clip && !prev.linkId && !prev.audioOnly && prev.track === clip.track &&
    prev.start < clip.start &&
    Math.abs(prev.start + (prev.out - prev.in) / prev.speed - clip.start) <= 0.05) || null;
}

const clipEnd = c => c.start + (c.out - c.in) / c.speed;
// Vue de la timeline uniquement. Le lecteur et l'export gardent les calques réels.
export function blockRows(state) {
  const rows = new Map(state.tracks.map((track, index) =>
    [track.id, { track, index, clips: [] }]));
  const groups = new Map();
  for (const clip of state.clips) {
    const row = rows.get(clip.track);
    if (!row) continue;
    if (!clip.linkId) { row.clips.push(clip); continue; }
    let group = groups.get(clip.linkId);
    if (!group) {
      group = { row, cover: clip, start: clip.start, end: clipEnd(clip) };
      groups.set(clip.linkId, group);
    }
    // Utiliser la piste la plus basse du modèle, même si le fond est un décor.
    if (row.index > group.row.index) group.row = row;
    if (clip.frame && !group.cover.frame) group.cover = clip;
    group.start = Math.min(group.start, clip.start);
    group.end = Math.max(group.end, clipEnd(clip));
  }
  for (const { row, cover, start, end } of groups.values()) {
    row.clips.push({
      id: cover.id, trans: cover.trans, linkId: cover.linkId, mediaId: cover.mediaId,
      modelName: cover.modelName || 'Modèle lié', track: row.track.id,
      start, in: 0, out: end - start, speed: 1,
    });
  }
  // Les pistes internes restent disponibles pour le montage et l'annulation.
  // Seul le bouton d'ajout de piste réserve une ligne vide dans la timeline.
  return [...rows.values()].filter(row => row.clips.length || row.track.manual);
}

export function adjacentBlock(state, c) {
  for (const {clips} of blockRows(state)) {
    const block = clips.find(b => b.id === c.id);
    if (!block) continue;
    const prev = clips.find(b => b !== block && b.start < block.start &&
      Math.abs(clipEnd(b) - block.start) <= 0.05);
    if (prev) return { prev, block };
  }
}

// Un raccord par bloc visible. Les calques restent éditables et gardent leurs temps source.
export function modelCuts(state) {
  const cuts = [];
  const incoming = new Map();
  if (!state.clips.some(c => c.linkId)) return { cuts, incoming };
  const order = new Map(state.tracks.map((t,i) => [t.id,i]));
  const parts = b => b.linkId ? state.clips.filter(c => c.linkId === b.linkId)
    .sort((a,b) => order.get(b.track)-order.get(a.track)) : [b];
  for (const {clips,track} of blockRows(state)) {
    if (track.kind === 'audio') continue;
    for (const b of clips) {
      if (!b.trans?.type || b.trans.type === 'none') continue;
      const a = clips.find(x => x.start < b.start && Math.abs(clipEnd(x)-b.start) <= 0.05);
      if (!a || !(a.linkId || b.linkId)) continue;
      const d = Math.min(b.trans.dur,b.start-a.start,clipEnd(a)-a.start,clipEnd(b)-b.start);
      if (!(d > 0)) continue;
      const cut = { track:track.id, z:-order.get(track.id), at:b.start, d, type:b.trans.type, left:parts(a), right:parts(b) };
      cuts.push(cut);
      for (const c of cut.right) incoming.set(c,cut);
    }
  }
  return { cuts, incoming };
}

// Comme pour un rush, étirer les d premières secondes sur 2d. Un calque
// décalé dans le modèle démarre au bon instant, jamais avant son animation.
export function modelOverlap(c, cut) {
  return Math.max(0, cut.at + cut.d - c.start);
}
export function modelTime(cut, t) {
  return incomingTime(t, cut.at, cut.d);
}
export function modelTiming(item, cut) {
  const overlap = modelOverlap(item,cut);
  if (!overlap) return;
  item.transition = cut.type;
  item.cutAt = cut.at;
  item.cutZ = cut.z;
  item.cutFrom = cut.left?.[0]?.linkId;
  item.cutDuration = cut.d;
  item.overlap = overlap;
  // Calque très court, terminé pendant la première moitié de l'animation.
  const shift = Math.max(0,cut.at + cut.d - item.end);
  item.poseStart = item.start;
  item.start -= shift;
  item.end -= shift;
  item.overlap -= shift;
}
