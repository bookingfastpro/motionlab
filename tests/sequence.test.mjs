import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { sequencePlan, sequenceCache } from '../src/sequence.js';
import { exportPlan } from '../src/exportPlan.js';

function project() {
  const clip = { mediaId: 'v', start: 0, track: 1, in: 1, out: 3, speed: 1, volume: 1, opacity: 1, scale: 1 };
  return {
    background: '#000000', tracks: [{ id: 2 }, { id: 1 }],
    media: [{ id: 'v', type: 'video', native: true, file: '4k.mov', proxyFile: 'low.mp4', previewUrl: 'url', width: 3840 }],
    clips: [clip, { ...clip, start: 2, trans: { type: 'fade', dur: 0.5 } }],
  };
}
const plan = p => sequencePlan(p, 360, 640);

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
