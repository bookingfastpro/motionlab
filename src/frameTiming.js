// Une seule grille pour le fichier, même quand les coupes tombent entre deux images.
export const firstFrameAt = (seconds, fps) => Math.max(0, Math.ceil(seconds * fps - 1e-7));

export function videoFrameTiming(index, fps) {
  const timestamp = Math.round(index * 1e6 / fps);
  return { timestamp, duration: Math.round((index + 1) * 1e6 / fps) - timestamp };
}

// Le début du plan entrant est étiré sur le raccord. Évaluer la courbe
// à chaque image de sortie, sans arrondir le temps source à une image entière.
export function incomingTime(t, start, overlap) {
  return overlap > 0 && t < start + overlap ? (t + start + overlap) / 2 : t;
}

export function layerFrames(item, fps) {
  const start = item.poseStart ?? item.start;
  const first = firstFrameAt(item.start - (item.overlap || 0), fps);
  const count = Math.max(1, firstFrameAt(item.end, fps) - first);
  // Si toute la plage tombe entre deux images, garder une pose valide au début.
  const at = i => {
    const time = (first + i) / fps;
    return time >= item.end ? start : Math.max(start,
      incomingTime(time, item.cutAt ?? start, item.cutDuration ?? item.overlap));
  };
  return { first, count, at };
}
