// « Animer en vidéo » : transforme un design en projet vidéo. Chaque calque devient une image transparente
// (rendu identique au design) posée sur sa propre piste, avec une animation d'entrée en cascade.
// Les pages se suivent dans le temps. On retrouve ensuite tout l'éditeur vidéo (musique, transitions, export MP4).
import { ICONS } from './icons.js';
import { drawLayer, drawBackground, ensureFonts } from './render.js';
import { nearestAspect } from './model.js';
import { videoPlan } from './videoPlan.js';
export { videoPlan, entryFor } from './videoPlan.js';

const STYLES = {
  cascade: { name: 'Cascade', hint: 'Les éléments arrivent l’un après l’autre' },
  pop: { name: 'Rebond', hint: 'Chaque élément surgit avec un petit rebond' },
  fade: { name: 'Fondu', hint: 'Tout apparaît en douceur' },
  none: { name: 'Sans animation', hint: 'Une image fixe par page' },
};
export function renderVideoPanel(body, E) {
  const d = E.d;
  body.innerHTML = `<p class="sp-hint">Ton design devient un projet vidéo : chaque élément apparaît avec une animation, et tu retrouves tout l’éditeur (musique, transitions, sous-titres, export MP4).</p>
    <h3>Animation</h3><div class="sp-formats">${Object.entries(STYLES).map(([id, s], i) => `<label class="sp-fmt"><input type="radio" name="vs" value="${id}" ${i === 0 ? 'checked' : ''}><span><b>${s.name}</b><small>${s.hint}</small></span></label>`).join('')}</div>
    <label class="sp-range"><span>Durée ${d.pages.length > 1 ? 'de chaque page' : ''}<b>5 s</b></span><input type="range" min="2" max="20" value="5" data-dur></label>
    <p class="sp-hint">Format vidéo : ${nearestAspect(d.w, d.h)}${d.pages.length > 1 ? ` · ${d.pages.length} pages à la suite` : ''}.</p>
    <button class="sp-primary" data-go>${ICONS.play}<span>Créer la vidéo</span></button><p class="sp-hint" data-status></p>`;
  body.oninput = (e) => { if (e.target.matches('[data-dur]')) e.target.previousElementSibling.querySelector('b').textContent = `${e.target.value} s`; };
  body.onclick = async (e) => {
    if (!e.target.closest('[data-go]')) return;
    const status = body.querySelector('[data-status]');
    const btn = e.target.closest('[data-go]');
    btn.disabled = true;
    try {
      status.textContent = 'Préparation des calques…';
      const style = body.querySelector('[name="vs"]:checked').value;
      const duration = +body.querySelector('[data-dur]').value;
      await createVideo(E, { style, duration }, (t) => { status.textContent = t; });
    } catch (err) {
      status.textContent = `Impossible : ${err.message}`;
      btn.disabled = false;
    }
  };
}

async function createVideo(E, opts, report) {
  const d = E.d;
  await ensureFonts(d);
  const plan = videoPlan(d, opts);
  const [aw, ah] = plan.aspect.split(':').map(Number);
  // images rendues au format vidéo (petit côté 1080), le design centré
  const short = 1080;
  const W = aw >= ah ? Math.round(short * aw / ah) : short, H = aw >= ah ? short : Math.round(short * ah / aw);
  const k = Math.min(W / d.w, H / d.h), ox = (W - d.w * k) / 2, oy = (H - d.h * k) / 2;
  const { saveBlob, newProject, saveNow } = await import('../storage.js');
  const { state, emit, newId, resetHistory } = await import('../state.js');
  const layerImage = async (draw) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, ox, oy);
    draw(g);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const id = newId('m');
    await saveBlob(id, blob);
    const url = URL.createObjectURL(blob);
    return { id, type: 'image', name: 'Calque', url, thumb: url, duration: Infinity, width: W, height: H };
  };
  const media = [], clips = [];
  const trackIds = Array.from({ length: plan.tracks }, (_, i) => `V${i + 1}`);
  for (const [pi, p] of plan.pages.entries()) {
    report(`Page ${pi + 1} sur ${plan.pages.length}…`);
    const page = d.pages[pi];
    const bg = await layerImage((g) => drawBackground(g, d, page, E.images));
    bg.name = `Fond page ${pi + 1}`;
    media.push(bg);
    clips.push({ id: newId('c'), mediaId: bg.id, track: 'V1', start: p.start, in: 0, out: p.end - p.start, speed: 1, volume: 0, scale: 1, x: 0, y: 0, opacity: 1 });
    for (const [i, it] of p.items.entries()) {
      const m = await layerImage((g) => it.layers.forEach((l) => drawLayer(g, l, E.images, { quality: 'export', placeholders: false })));
      m.name = it.layers.length > 1 ? `Calques ${i + 1}` : (it.layers[0].type === 'text' ? it.layers[0].text.slice(0, 30) : it.layers[0].name);
      media.push(m);
      clips.push({ id: newId('c'), mediaId: m.id, track: trackIds[i + 1], start: it.start, in: 0, out: it.end - it.start, speed: 1, volume: 0,
        scale: 1, x: 0, y: 0, opacity: 1, ...(it.anim ? { animIn: it.anim } : {}) });
    }
  }
  report('Création du projet vidéo…');
  await E.saveNow();
  await newProject(`${E.rec.name} (vidéo)`);
  const bgColor = d.pages[0].bg?.type === 'color' ? d.pages[0].bg.color : '#000000';
  Object.assign(state, {
    aspect: plan.aspect, background: bgColor,
    // pistes affichées de haut en bas : la plus haute est dessinée en dernier
    tracks: [...trackIds].reverse().map((id) => ({ id, kind: 'video' })).concat([{ id: 'A1', kind: 'audio' }]),
    media, clips, time: 0, selectedId: null,
  });
  resetHistory();
  emit('media');
  emit();
  await saveNow();
  E.close({ openEditor: true });
}
