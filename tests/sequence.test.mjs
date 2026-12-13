import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { sequencePlan, sequenceCache, previewPlans } from '../src/sequence.js';
import { exportPlan } from '../src/exportPlan.js';
import { state, setClipVolume } from '../src/state.js';

function project() {
  const clip = { mediaId: 'v', start: 0, track: 1, in: 1, out: 3, speed: 1, volume: 1, opacity: 1, scale: 1 };
  return {
    background: '#000000', tracks: [{ id: 2 }, { id: 1 }],
    media: [{ id: 'v', type: 'video', native: true, file: '4k.mov', proxyFile: 'low.mp4', previewUrl: 'url', width: 3840 }],
    clips: [clip, { ...clip, start: 2, trans: { type: 'fade', dur: 0.5 } }],
  };
}
const plan = p => sequencePlan(p, 360, 640);

function withMusic() {
  const p = project();
  p.media.push({ id: 'song', native: true, file: 'music.mp3', type: 'audio' });
  p.clips.push({ mediaId: 'song', track: 3, start: 0.5, in: 8, out: 188, speed: 1, volume: 0.6 });
  return p;
}

function withModel(start = 180.5) {
  const p = withMusic();
  Object.assign(p.media[0], { height: 2160, duration: 30 });
  p.media.push({ id: 'bg', type: 'image', gen: true });
  p.tracks.unshift({ id: 5 }, { id: 4 });
  const a = { ...p.clips[0], id: 'a', frame: { w: 0.5 }, start, track: 4, in: 0, out: 8 };
  p.clips.push({ ...a, id: 'bg', frame: null, track: 1, mediaId: 'bg', volume: 0 },
    a, { ...a, id: 'b', track: 5, start: start + 2, out: 3, speed: 0.5, volume: 0 });
  return p;
}

test('Le modèle muet conserve le MP3, puis un seul rush au choix', () => {
  const p = withModel(4);
  const [a, b] = p.clips.slice(-2);
  const detached = { ...a, audioOnly: true, volume: 0.8 };
  const other = { ...a, modelId: 'other' };
  state.clips = [...p.clips, detached, other];
  for (const modelId of [undefined, 'duo']) {
    a.modelId = b.modelId = detached.modelId = modelId;
    setClipVolume(a, 0);
    setClipVolume(b, 0);
    const model = previewPlans(p, 360, 640)[1];
    assert.equal(model.request.video.length, 2);
    assert.deepEqual(model.request.audio.map(c => c.file), ['music.mp3']);
    setClipVolume(a, 0.4);
    setClipVolume(b, 1);
    assert.deepEqual([a.volume, a.prevVolume, b.volume, detached.volume, other.volume], [0, 0.4, 1, 0.8, 1]);
    assert.equal(previewPlans(p, 360, 640)[1].request.audio.length, 2);
  }
});

test('Les aperçus de secours des transitions et modèles conservent 60 i/s', () => {
  const p = withModel(4);
  p.media[0].fps = 60;
  assert.deepEqual(previewPlans(p,360,640).map(x => x.request.fps),[60,60]);
});

test('Un modèle décalé après le MP3 conserve le cache des rushs et leurs transitions', () => {
  const p = withModel();
  const [base, model] = previewPlans(p, 360, 640);
  assert.equal(base.key, plan(withMusic()).key);
  assert.equal(model.start, 180.5);
  assert.equal(model.end, 188.5);
  assert.deepEqual(model.request.video.map(c => [c.tile, c.start, c.speed]), [[0, 0, 1], [1, 2, 0.5]]);
  assert.deepEqual(model.visual.map(c => c.id), ['bg', 'a', 'b']);
  assert.equal(model.request.audio.length, 1);
  assert.equal(model.tiles.get('b').x, 448);
  p.clips.at(-1).x = 0.2;
  const [sameBase, moved] = previewPlans(p, 360, 640);
  assert.equal(sameBase.key, base.key);
  assert.notEqual(moved.key, model.key, 'le déplacement modifie la vidéo préparée');
  p.clips.splice(-3);
  const [restored, removed] = previewPlans(p, 360, 640);
  assert.equal(restored.key, base.key);
  assert.equal(removed, null);
});

test('La musique à cheval sur le modèle garde sa position et aucune piste muette ne la double', () => {
  const p = withModel(4);
  const [base, model] = previewPlans(p, 360, 640);
  assert.equal(base.end, 4);
  const music = model.request.audio.find(c => c.file === 'music.mp3');
  assert.deepEqual([music.start, music.from, music.to], [0, 11.5, 19.5]);
  assert.equal(model.request.audio.length, 2);
  p.clips.at(-1).removeBg = true;
  const [stillReady, fallback] = previewPlans(p, 360, 640);
  assert.equal(stillReady.key, base.key);
  assert.equal(fallback, null);
});

test('Un MP3 plus long que les images reste mixé au lecteur continu sans raccourcir la piste', () => {
  const p = withMusic(), before = structuredClone(p);
  const preview = plan(p);
  assert.equal(preview.end, 4);
  assert.deepEqual(preview.request.audio.find(a => a.file === 'music.mp3'),
    { file: 'music.mp3', track: 3, start: 0.5, from: 8, to: 11.5, speed: 1, volume: 0.6 });
  assert.deepEqual(p, before);
  p.clips.at(-1).out = 100;
  assert.equal(plan(p).key, preview.key);
  p.clips.at(-1).volume = 0.2;
  assert.notEqual(plan(p).key, preview.key);
});

test('Un seul rush avec musique bénéficie aussi du lecteur continu', () => {
  const p = withMusic();
  p.clips.splice(1, 1);
  assert.equal(plan(p).request.audio[1].to, 9.5);
  p.clips[1].out = 9;
  assert.equal(plan(p).request.audio[1].to, 9);
  p.clips[1].start = 2;
  assert.equal(plan(p), null);
});

test('Une musique postérieure au dernier plan ne désactive pas les transitions', () => {
  const p = withMusic();
  p.clips.at(-1).start = 5;
  assert.equal(plan(p).key, plan(project()).key);
});

test('La séquence utilise les copies pour le son et la vidéo et préserve le montage exporté', () => {
  const p = project(), before = structuredClone(p);
  const a = plan(p);
  assert.deepEqual(p, before);
  assert.equal(exportPlan(p), null);
  assert.deepEqual(a.request.video.map(c => c.file), ['low.mp4', 'low.mp4']);
  assert.deepEqual(a.request.audio.map(c => c.start), [0, 2]);
  assert.equal(a.request.audio[1].file, 'low.mp4');
  p.clips[1].trans = { type: 'slideLeft', dur: 1 };
  p.clips.push({ track: 2, text: 'Titre', start: 0, in: 0, out: 2, speed: 1 });
  assert.equal(plan(p).key, a.key);
  p.clips[1].out = 2.5;
  assert.notEqual(plan(p).key, a.key);
});

test('Retour au rendu complet pour 4K sans copie, trou, superposition, effet et son nettoyé', () => {
  for (const change of [
    p => delete p.media[0].previewUrl, p => p.clips[1].start++,
    p => p.clips[1].start--, p => p.clips[0].opacity = 0.5,
    p => p.clips[0].denoise = 1, p => p.clips[1].out = 100,
  ]) {
    const p = project();
    change(p);
    assert.equal(plan(p), null);
  }
});

test('Une coupe pendant la préparation annule et libère le résultat périmé', async () => {
  let finish, releases = 0, notified = 0;
  const cache = sequenceCache(() => new Promise(resolve => { finish = resolve; }), () => notified++, 0);
  const p = project();
  const a = cache.update(plan(p));
  await wait(10);
  p.clips[1].trans.type = 'slideLeft';
  assert.equal(cache.update(plan(p)), a);
  p.clips[1].out = 2;
  assert.notEqual(cache.update(plan(p)), a);
  assert.ok(a.controller.signal.aborted);
  finish({ release: () => releases++ });
  cache.clear();
  await wait(5);
  assert.equal(releases, 1);
  assert.equal(notified, 0);
});

test('Aucun lancement en pleine lecture et pas de boucle après erreur native', async () => {
  let calls = 0, idle = false;
  const cache = sequenceCache(async () => { calls++; throw Error(); }, () => {}, 1, () => idle);
  const p = project();
  cache.update(plan(p));
  await wait(10);
  assert.equal(calls, 0);
  idle = true;
  await wait(10);
  assert.equal(cache.update(plan(p)).status, 'indisponible');
  assert.equal(calls, 1);
  cache.clear();
});

test('Lecture immédiate : préparer une seule fois même si le lecteur est déjà en marche', async () => {
  let calls = 0;
  const cache = sequenceCache(async () => { calls++; return { release() {} }; }, () => {}, 5, () => false);
  const entry = cache.update(previewPlans(withModel(), 360, 640)[1]);
  entry.start();
  entry.start();
  await wait(15);
  assert.equal(calls, 1);
  assert.equal(entry.status, 'prêt');
  cache.clear();
});
