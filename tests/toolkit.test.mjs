import test from 'node:test';
import assert from 'node:assert/strict';
import { duckLevels, duckAt, voiceSpans } from '../src/ducking.js';
import { beatGrid } from '../src/beats.js';
import { applySpeedCurve, removeSpeedCurve } from '../src/capcut.js';
import { replaceMedia, state, fitToBeats, undo, resetHistory, clipEnd } from '../src/state.js';
import { copyLook, pasteLook, canPasteLook, lookTargets, setDurations } from '../src/clipLook.js';
import { enhanceAdjust, copyLayerStyle, pasteLayerStyle } from '../src/design/style.js';
import { exportPlan } from '../src/exportPlan.js';

const clip = (o) => ({ start: 0, in: 0, out: 10, speed: 1, volume: 1, scale: 1, x: 0, y: 0, opacity: 1, ...o });
function project(media, clips) {
  resetHistory();
  Object.assign(state, { media, clips, tracks: [{ id: 'V2', kind: 'video' }, { id: 'V1', kind: 'video' }, { id: 'A1', kind: 'audio' }], markers: [], time: 0, selectedId: null });
}
const media = [{ id: 'music', type: 'audio', duration: 60 }, { id: 'voice', type: 'audio', duration: 60 }, { id: 'film', type: 'video', duration: 60 }, { id: 'photo', type: 'image' }];
const mediaOf = (c) => media.find((m) => m.id === c.mediaId);

test('Musique : baisse sous la voix, remonte ensuite, fondus conservés', () => {
  const music = clip({ id: 'm', mediaId: 'music', out: 30, volume: 0.8, duck: 0.75, fadeIn: 2, fadeOut: 2 });
  const voice = clip({ id: 'v', mediaId: 'voice', start: 10, out: 5 });
  const levels = duckLevels(music, [music, voice], mediaOf);
  const at = (t) => { const i = levels.findIndex((p) => p[0] >= t), [b, y] = levels[i], [a, x] = levels[i - 1] || levels[i]; return b === a ? y : x + (y - x) * (t - a) / (b - a); };
  for (let i = 1; i < levels.length; i++) assert.ok(levels[i][0] > levels[i - 1][0]);
  assert.equal(levels[0][0], 0); assert.equal(levels.at(-1)[0], 30);
  assert.ok(Math.abs(at(5) - 0.8) < 1e-6 && Math.abs(at(12) - 0.2) < 1e-6 && Math.abs(at(20) - 0.8) < 1e-6);
  assert.ok(at(0) < 1e-6 && at(30) < 1e-6);
  assert.equal(duckAt(music, [[10, 15]], 12), 0.25);
});
test('Musique : bruitages courts, plans muets et autres musiques ne la font pas baisser', () => {
  const music = clip({ id: 'm', mediaId: 'music', out: 30, duck: 0.5 });
  const others = [clip({ id: 'fx', mediaId: 'voice', out: 0.5 }), clip({ id: 'mute', mediaId: 'film', volume: 0 }), clip({ id: 'm2', mediaId: 'music', duck: 0.5 }), clip({ id: 'p', mediaId: 'photo' })];
  assert.equal(duckLevels(music, [music, ...others], mediaOf), null);
  // deux phrases rapprochées : pas de remontée entre les deux
  const say = [clip({ id: 'a', mediaId: 'voice', start: 2, out: 2 }), clip({ id: 'b', mediaId: 'voice', start: 4.5, out: 2 })];
  assert.deepEqual(voiceSpans(music, say, mediaOf), [[2, 6.5]]);
});
test('Export rapide : une musique baissée passe par le mixage', () => {
  const m = [{ id: 'film', type: 'video', native: true, file: 'a.mp4', duration: 60 }, { id: 'music', type: 'audio', native: true, file: 'b.mp3', duration: 60 }];
  const make = (duck) => exportPlan({ media: m, background: '#000000', clips: [clip({ id: 'c', mediaId: 'film', track: 'V1' }), clip({ id: 'm', mediaId: 'music', track: 'A1', duck })] });
  assert.equal(make(0).mix, false);
  assert.equal(make(0.75).mix, true);
});
for (const bpm of [90, 120, 128]) test(`Rythme : ${bpm} BPM reconnu à 8 kHz`, async () => {
  const sr = 8000, raw = new Float32Array(sr * 40), step = 60 / bpm;
  for (let t = 0.3; t < 39.5; t += step) for (let i = 0; i < sr * 0.12; i++) raw[Math.round(t * sr) + i] += Math.sin(2 * Math.PI * 60 * i / sr) * Math.exp(-i / (sr * 0.03)) * 0.8;
  const found = await beatGrid(raw, sr);
  assert.ok(Math.abs(found.bpm - bpm) <= 1, String(found.bpm));
  const off = found.beats.slice(2, 30).map((b) => { const k = (b - 0.3) / step; return Math.abs(k - Math.round(k)) * step; });
  assert.ok(Math.max(...off) < 0.05, String(Math.max(...off)));
  assert.equal(await beatGrid(new Float32Array(sr * 10), sr), null);
});
test('Calage : les plans se suivent sans trou et changent sur les temps', () => {
  const music = clip({ id: 'm', mediaId: 'music', track: 'A1', out: 30, beats: Array.from({ length: 60 }, (_, i) => 0.3 + i * 0.5) });
  project(media, [music, ...[0, 10, 20].map((start, i) => clip({ id: 'c' + i, mediaId: 'film', track: 'V1', start }))]);
  assert.equal(fitToBeats(music, 4), 3);
  const plans = state.clips.filter((c) => c.track === 'V1');
  assert.equal(plans[0].start, 0);
  plans.slice(1).forEach((c, i) => assert.ok(Math.abs(c.start - clipEnd(plans[i])) < 1e-9));
  assert.ok(Math.abs(plans[1].start - 2.3) < 1e-9);
});
test('Réglages copiés : couleurs et effets collés, place, durée et son inchangés, une annulation', () => {
  const a = clip({ id: 'a', mediaId: 'film', track: 'V1', filter: { id: 'x', amount: 50 }, color: { brightness: 12 }, x: 0.4, stab: { samples: [1] } });
  const b = clip({ id: 'b', mediaId: 'photo', track: 'V1', start: 10, out: 4, volume: 0.3, blend: 'screen' });
  const t = clip({ id: 't', text: 'Bonjour', style: { font: 'A' }, track: 'V2' }), snd = clip({ id: 's', mediaId: 'music', track: 'A1' });
  project(media, [a, b, t, snd]);
  const look = copyLook(a);
  assert.deepEqual(lookTargets(look, a), [b]);
  assert.ok(!canPasteLook(t, look) && !canPasteLook(snd, look));
  assert.equal(pasteLook([b, t], look), 1);
  assert.deepEqual([b.filter, b.color, b.blend, b.x, b.out, b.volume, b.stab], [a.filter, a.color, undefined, 0, 4, 0.3, undefined]);
  assert.notEqual(b.filter, a.filter);
  undo();
  assert.equal(state.clips.find((c) => c.id === 'b').blend, 'screen');
});
test('Style de titre collé : le texte et les champs du bloc restent les siens', () => {
  const a = clip({ id: 'a', text: 'Un', style: { font: 'Anton', color: '#ff0000', subtitle: 'source' }, track: 'V2' });
  const b = clip({ id: 'b', text: 'Deux', style: { font: 'Inter', subtitle: 'gardé' }, track: 'V2', start: 10 });
  project(media, [a, b]);
  pasteLook([b], copyLook(a));
  assert.deepEqual([b.text, b.style], ['Deux', { font: 'Anton', color: '#ff0000', subtitle: 'gardé' }]);
});
test('Durée des photos : la suite de la piste se décale, les vidéos gardent la leur', () => {
  project(media, [clip({ id: 'p1', mediaId: 'photo', track: 'V1', out: 5 }), clip({ id: 'f', mediaId: 'film', track: 'V1', start: 5, out: 6 }), clip({ id: 'p2', mediaId: 'photo', track: 'V1', start: 11, out: 5 }), clip({ id: 'end', mediaId: 'film', track: 'V1', start: 16, out: 3 })]);
  assert.equal(setDurations(state.clips, 2), 2);
  assert.deepEqual(state.clips.map((c) => [c.id, c.start, clipEnd(c)]), [['p1', 0, 2], ['f', 2, 8], ['p2', 8, 10], ['end', 10, 13]]);
});
test('Amélioration auto : éclaircit une photo sombre, corrige une dominante, ignore le vide détouré', () => {
  const make = (r, g, b, alpha = () => 255) => { const px = new Uint8ClampedArray(4 * 4000); for (let i = 0; i < 4000; i++) { const v = (i % 100) / 100; px.set([r * v, g * v, b * v, alpha(i)], i * 4); } return px; };
  const dark = enhanceAdjust(make(110, 110, 110), { vignette: 20 });
  assert.ok(dark.brightness > 0 || dark.contrast > 0);
  assert.equal(dark.vignette, 20);
  assert.ok(enhanceAdjust(make(230, 205, 180)).temperature < 0);
  assert.ok(enhanceAdjust(make(180, 205, 230)).temperature > 0);
  assert.deepEqual(enhanceAdjust(make(0, 0, 0, () => 0), { sepia: 5 }), { sepia: 5 });
});
test('Mode Image : style copié entre éléments du même type, verrouillés exclus', () => {
  const a = { id: '1', type: 'text', text: 'A', font: 'Anton', color: '#f00', size: 90, x: 1 }, b = { id: '2', type: 'text', text: 'B', font: 'Inter', color: '#000', size: 20, x: 50, stroke: { width: 3 } };
  const locked = { ...b, id: '3', locked: true }, photo = { id: '4', type: 'image' };
  assert.deepEqual(pasteLayerStyle([b, locked, photo], copyLayerStyle(a)), [b]);
  assert.deepEqual([b.text, b.font, b.color, b.size, b.x, b.stroke], ['B', 'Anton', '#f00', 20, 50, undefined]);
  assert.equal(locked.font, 'Inter');
  assert.equal(copyLayerStyle({ type: 'qr' }), null);
});

test('Remplacer : les images clés gardent leur place, une photo garde la durée du plan', () => {
  const keys = [{ t: 10, scale: 1 }, { t: 14, scale: 2 }];
  const c = clip({ id: 'c', mediaId: 'film', track: 'V1', in: 10, out: 14, keys });
  const fast = clip({ id: 'f', mediaId: 'film', track: 'V1', start: 4, in: 0, out: 8, speed: 2 });
  project([...media, { id: 'film2', type: 'video', duration: 60 }], [c, fast]);
  replaceMedia(c, 'film2');
  assert.deepEqual(c.keys.map((k) => k.t), [0, 4]);
  replaceMedia(fast, 'photo');
  assert.equal(clipEnd(fast) - fast.start, 4);
  assert.equal(fast.speed, 1);
});
test('Même style partout : la voix ne devient pas une musique baissée, un titre ne devient pas un élément', () => {
  const music = clip({ id: 'm', mediaId: 'music', track: 'A1', volume: 0.4, duck: 0.75 }), voice = clip({ id: 'v', mediaId: 'voice', track: 'A1' });
  const title = clip({ id: 't', text: 'Bonjour', style: { color: '#fff' }, track: 'V2' }), caption = clip({ id: 's', text: 'a', caption: true, style: {}, track: 'V2' });
  const podium = clip({ id: 'p', text: 'x', style: { element: 'podium', color: '#f00' }, track: 'V2' });
  project(media, [music, voice, title, caption, podium]);
  pasteLook(lookTargets(copyLook(music), music), copyLook(music), true);
  assert.ok(!voice.duck);
  assert.equal(lookTargets(copyLook(podium), podium).length, 0);
  assert.equal(lookTargets(copyLook(title), title).length, 0);
  assert.ok(canPasteLook(caption, copyLook(title)));
});
test('Durée : un modèle lié et le son séparé suivent d’un bloc', () => {
  const photo = clip({ id: 'a', mediaId: 'photo', track: 'V1', out: 5 });
  const parts = [clip({ id: 'x', mediaId: 'photo', track: 'V1', start: 5, out: 3, linkId: 'k' }), clip({ id: 'y', text: 'b', track: 'V2', start: 5, out: 3, linkId: 'k' })];
  const film = clip({ id: 'f', mediaId: 'film', track: 'V1', start: 8, out: 4, volume: 0 }), sound = clip({ id: 'g', mediaId: 'film', track: 'A1', start: 8, out: 4, audioOnly: true, extractedFrom: 'f' });
  project(media, [photo, ...parts, film, sound]);
  assert.equal(setDurations([photo], 2), 1);
  assert.deepEqual(state.clips.map((c) => c.start), [0, 2, 2, 5, 5]);
});
test('Courbe de vitesse : l’entrée ne se rejoue pas à chaque morceau et survit au retrait de la courbe', () => {
  const c = clip({ id: 'c', mediaId: 'film', track: 'V1', animIn: { type: 'zoom', dur: 0.5 } }), other = clip({ id: 'o', mediaId: 'film', track: 'V1', start: 10 });
  project(media, [c, other]);
  const parts = applySpeedCurve(other, 'montage');
  const n = pasteLook(lookTargets(copyLook(c), c), copyLook(c), true);
  assert.equal(n, parts.length);
  assert.equal(state.clips.filter((x) => x.curve && x.animIn).length, 1);
  assert.equal(removeSpeedCurve(state.clips.find((x) => x.curve)).animIn.type, 'zoom');
});
