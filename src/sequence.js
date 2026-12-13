import { exportPlan } from './exportPlan.js';

// Le fichier continu contient des coupes franches. L'effet et les titres
// restent modifiables pendant la lecture sans invalider ce fichier.
export function sequencePlan({ clips, tracks, media, background }, width, height) {
  const sources = new Map(media.map(m => [m.id, m]));
  const videos = clips.filter(c => !c.audioOnly && sources.get(c.mediaId)?.type === 'video')
    .sort((a, b) => a.start - b.start);
  // Borner les images de raccord décodées et le travail en arrière-plan.
  if (!videos.length || videos.length > 24 ||
      videos.some(c => c.track !== videos[0].track || (c.out - c.in) / c.speed < 1 / 30)) return null;
  const last = videos.at(-1);
  const end = last.start + (last.out - last.in) / last.speed;
  if (end > 90) return null;
  const soundOnly = c => c.audioOnly || sources.get(c.mediaId)?.type === 'audio';
  if (videos.length === 1 && !clips.some(c => soundOnly(c) && c.start < end && c.volume > 0)) return null;
  const z = id => tracks.findIndex(t => t.id === id);
  const titles = clips.filter(c => c.text != null).sort((a, b) => z(b.track) - z(a.track) || a.start - b.start);
  if (titles.some(c => z(c.track) >= z(last.track) || (c.trans && c.trans.type !== 'none') ||
      c.start + (c.out - c.in) / c.speed > end)) return null;
  // Le lecteur continu couvre uniquement la durée des images. Ne jamais
  // modifier les points d'entrée et de sortie du montage ou de l'export.
  const parts = [];
  for (const c of clips) {
    if (c.text != null) continue;
    if (!soundOnly(c)) { parts.push({ ...c, trans: null }); continue; }
    if (c.start >= end || c.volume === 0) continue;
    parts.push({ ...c, out: Math.min(c.out, c.in + (end - c.start) * c.speed) });
  }
  const plan = exportPlan({
    background,
    clips: parts,
    media: media.map(m => {
      if (m.type !== 'video') return m;
      const small = m.proxyState === 'done' && Math.max(m.width, m.height) <= 1280;
      const file = m.previewUrl && m.proxyFile ? m.proxyFile : small ? m.file : null;
      return { ...m, file };
    }),
  });
  if (!plan || plan.mix) return null;
  const request = { ...plan, width, height, fps: 30, bitrate: 1800000, preview: true };
  return { request, key: JSON.stringify(request), videos, titles, end };
}

// Un seul travail par projet. Un résultat livré après annulation est libéré
// même si le pont natif avait déjà terminé au moment de l'annulation.
export function sequenceCache(make, notify, delay = 350, idle = () => true) {
  let current;
  function clear() {
    const old = current;
    current = null;
    if (!old) return;
    clearTimeout(old.timer);
    old.controller.abort();
    old.file?.release();
  }
  function update(plan) {
    if (!plan) { clear(); return; }
    if (current?.key === plan.key) {
      current.plan = plan;
      return current;
    }
    clear();
    const entry = current = { key: plan.key, plan, controller: new AbortController(), status: 'préparation' };
    async function prepare() {
      // Ne pas lancer un encodage en pleine lecture du premier raccord.
      if (!idle()) { entry.timer = setTimeout(prepare, delay); return; }
      try {
        const file = await make(plan.request, entry.controller.signal);
        if (entry !== current) { file.release(); return; }
        entry.file = file;
        entry.status = 'prêt';
      } catch {
        if (entry !== current) return;
        entry.status = 'indisponible';
      }
      notify();
    }
    entry.timer = setTimeout(prepare, delay);
    return entry;
  }
  return { update, clear, get current() { return current; } };
}
