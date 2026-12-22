// Liste volontairement fermée : un nouvel effet doit passer par le rendu complet
// tant que l'export natif ne sait pas le reproduire.
const supported = new Set(('id mediaId track start in out speed volume scale x y opacity fit rot flip ' +
  'fadeIn fadeOut enhance denoise isolate beats bpm trans audioOnly').split(' '));

export function exportPlan({ clips, media, background }) {
  if (!/^#[0-9a-f]{6}$/i.test(background)) return null;
  const sources = new Map(media.map(m => [m.id, m]));
  const video = [], audio = [];
  let mix = false, end = 0;
  for (const c of [...clips].sort((a, b) => a.start - b.start)) {
    const m = sources.get(c.mediaId);
    if (!m || m.missing || c.text != null || !(c.out > c.in && c.speed > 0)) return null;
    const soundOnly = c.audioOnly || m.type === 'audio';
    const part = { file: m.file, start: c.start, from: c.in, to: c.out, speed: c.speed };
    if (!soundOnly) {
      if (m.type !== 'video' || !m.native || !m.file || c.opacity !== 1 ||
          Math.abs(c.start - end) > 0.0001 || (c.trans && c.trans.type !== 'none') ||
          Object.keys(c).some(k => !supported.has(k) && c[k])) return null;
      video.push({ ...part, scale: c.scale, x: c.x, y: c.y, rot: c.rot || 0,
        flip: !!c.flip, cover: c.fit === 'cover' });
      end = c.start + (c.out - c.in) / c.speed;
    }
    if (c.volume > 0 && m.hasAudio !== false) {
      if (!m.native || !m.file || c.speed !== 1 || c.enhance || c.denoise || c.isolate ||
          c.fadeIn || c.fadeOut || c.duck > 0 || c.volume > 1) mix = true;
      audio.push({ ...part, track: c.track, volume: c.volume });
    }
  }
  if (!video.length || clips.some(c => c.start + (c.out - c.in) / c.speed > end + 0.0001)) return null;
  return { video, audio: mix ? [] : audio, mix, background };
}
