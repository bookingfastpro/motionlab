// Inclut 59,94 i/s et plafonne les ralentis 120/240 à 60 en lecture.
export const proxyRate = m => m?.fps >= 55 ? 60 : 30;

// Une seule horloge pour le montage. Ne pas accélérer les sources à 30 i/s.
export function previewRate(clips, sources) {
  return clips.some(c => {
    const m = sources.get(c.mediaId);
    return !c.audioOnly && m?.type === 'video' && (m.previewUrl && m.proxyFps ? m.proxyFps : proxyRate(m)) >= 55;
  }) ? 60 : 30;
}
