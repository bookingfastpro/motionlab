// Même tolérance que le bouton de raccord de la timeline. Une transition
// conservée après un rognage reste inactive tant que les plans sont séparés.
export function transitionSource(clips, clip) {
  if (!clip.trans || clip.trans.type === 'none' || clip.audioOnly) return null;
  return clips.find(prev => prev !== clip && !prev.audioOnly && prev.track === clip.track &&
    prev.start < clip.start &&
    Math.abs(prev.start + (prev.out - prev.in) / prev.speed - clip.start) <= 0.05) || null;
}
