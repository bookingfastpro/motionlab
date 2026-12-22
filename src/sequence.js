import { exportPlan } from './exportPlan.js';
import { previewRate } from './previewrate.js';

const endOf = c => c.start + (c.out - c.in) / c.speed;
function previewFile(m) {
  const small = m.proxyState === 'done' && Math.max(m.width, m.height) <= 1280;
  return m.previewUrl && m.proxyFile ? m.proxyFile : small ? m.file : null;
}

// Conserver la séquence déjà prête quand un modèle est ajouté après elle,
// même si le MP3 a repoussé le modèle bien après la dernière image.
export function previewPlans(state, width, height) {
  const { media, clips, tracks } = state;
  const sources = new Map(media.map(m => [m.id, m]));
  const sound = c => c.audioOnly || sources.get(c.mediaId)?.type === 'audio';
  const slots = clips.filter(c => !sound(c) && c.frame && sources.get(c.mediaId)?.type === 'video');
  if (!slots.length) return [sequencePlan(state, width, height), null];
  const start = Math.min(...slots.map(c => c.start));
  const end = Math.max(...slots.map(endOf));
  const before = clips.filter(c => !sound(c) && c.start < start && endOf(c) <= start && !c.frame);
  const boundary = Math.max(0, ...before.filter(c => sources.get(c.mediaId)?.type === 'video').map(endOf));
  const prefix = clips.filter(c => sound(c) || c.start < boundary);
  const first = sequencePlan({ ...state, clips: prefix }, width, height);
  const layers = clips.filter(c => c.start < end && endOf(c) > start);
  if (slots.length > 4 || end - start > 30 || start < (first?.end || 0) ||
      layers.some(c => !sound(c) && ((c.trans && c.trans.type !== 'none') || c.stab || c.removeBg ||
      (c.text == null && !slots.includes(c) && sources.get(c.mediaId)?.type !== 'image')))) return [first, null];

  // Le rendu natif lit les sources dans des zones fixes avant de les composer.
  const video = [], audio = [];
  for (const c of [...layers].sort((a,b) => a.start - b.start)) {
    const m = sources.get(c.mediaId);
    if (c.text != null || m?.type === 'image') continue;
    const file = m?.type === 'video' ? previewFile(m) : m?.file;
    if (sound(c) && !c.volume) continue;
    if (!m?.native || !file || m.missing || !(c.speed > 0) || c.out > m.duration + 0.001) return [first, null];
    const from = c.in + Math.max(0, start - c.start) * c.speed;
    const to = Math.min(c.out, c.in + (end - c.start) * c.speed);
    const part = { file, from, to, start: Math.max(0, c.start - start), speed: c.speed };
    if (!sound(c)) {
      if (!(m.width && m.height)) return [first, null];
      video.push({ ...part, tile: slots.indexOf(c) });
    }
    if (c.volume > 0 && m.hasAudio !== false) {
      if (c.fadeIn || c.fadeOut || c.enhance || c.denoise || c.isolate || c.duck > 0 || c.volume > 1) return [first, null];
      audio.push({ ...part, volume: c.volume });
    }
  }
  const side = slots.length <= 2 ? 448 : 352;
  const fps = previewRate(slots, sources);
  const request = { preview: true, tiled: true, video, audio, width: side * Math.min(2, slots.length),
    height: side * Math.ceil(slots.length / 2), fps, bitrate: fps === 60 ? 4500000 : 3000000, background: '#000000' };
  const order = c => tracks.findIndex(t => t.id === c.track);
  const visual = layers.filter(c => !sound(c)).sort((a,b) => order(b) - order(a) || a.start - b.start);
  const tiles = new Map(slots.map((c,i) => [c.id, { x: i % 2 * side, y: Math.floor(i / 2) * side,
    side, width: sources.get(c.mediaId).width, height: sources.get(c.mediaId).height }]));
  const size = [width, height];
  const images = new Map(media.filter(m => m.type === 'image').map(m => [m.id, m.url]));
  const key = JSON.stringify([request, size, state.background, visual.filter(c => c.text == null),
    visual.map(c => c.id), [...tiles]]);
  return [first, { request, key, start, end, tiles, visual, size, images, background: state.background }];
}

// Le fichier continu contient des coupes franches. L'effet et les titres
// restent modifiables pendant la lecture sans invalider ce fichier.
export function sequencePlan({ clips, tracks, media, background }, width, height) {
  const sources = new Map(media.map(m => [m.id, m]));
  const videos = clips.filter(c => !c.audioOnly && sources.get(c.mediaId)?.type === 'video')
    .sort((a, b) => a.start - b.start);
  // Borner les images de raccord décodées et le travail en arrière-plan.
  const fps = previewRate(videos, sources);
  if (!videos.length || videos.length > 24 ||
      videos.some(c => c.track !== videos[0].track || (c.out - c.in) / c.speed < 1 / fps)) return null;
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
      return { ...m, file: previewFile(m) };
    }),
  });
  if (!plan || plan.mix) return null;
  const request = { ...plan, width, height, fps, bitrate: fps === 60 ? 2700000 : 1800000, preview: true };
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
      if (current !== entry || entry.started) return;
      // Ne pas lancer un encodage en pleine lecture du premier raccord.
      if (!entry.priority && !idle()) { entry.timer = setTimeout(prepare, delay); return; }
      entry.started = true;
      try {
        const file = await make(plan.request, entry.controller.signal, plan);
        if (entry !== current) { file.release(); return; }
        entry.file = file;
        entry.status = 'prêt';
      } catch {
        if (entry !== current) return;
        entry.status = 'indisponible';
      }
      notify();
    }
    entry.start = () => { clearTimeout(entry.timer); entry.priority = true; prepare(); };
    entry.timer = setTimeout(prepare, delay);
    return entry;
  }
  return { update, clear, get current() { return current; } };
}
