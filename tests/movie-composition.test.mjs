import test from 'node:test';
import assert from 'node:assert/strict';
import { compositionPlan, compositionPayload, copyCandidate } from '../src/movieComposition.js';
import { exportPlan } from '../src/exportPlan.js';

function project() {
  const clip = { track: 'V1', start: 0, in: 1, out: 4, speed: 1, volume: 1, opacity: 1, scale: 1, x: 0, y: 0 };
  const media = { type: 'video', width: 2160, height: 3840, native: true, proxyFile: 'tiny.mp4', previewUrl: 'proxy' };
  return {
    background: '#010203',
    tracks: [{ id: 'V2' }, { id: 'V1' }, { id: 'A1' }],
    media: [
      { ...media, id: 'a', file: 'a.mov' }, { ...media, id: 'b', file: 'b.mp4', hasAudio: false },
      { native: true, type: 'audio', id: 'music', file: 'music.mp3' },
    ],
    clips: [
      { ...clip, mediaId: 'a' },
      { ...clip, mediaId: 'b', start: 3, trans: { type: 'slideLeft', dur: 0.6 } },
      { ...clip, mediaId: 'music', track: 'A1', volume: 0.35, out: 16, fadeOut: 2 },
    ],
  };
}
const plan = s => compositionPlan(s, 1080, 1920, 60);
const payload = p => compositionPayload(p, new AbortController().signal);

test('La copie sans réencodage exclut un débit personnalisé, une coupe de début et toute transformation', () => {
  const s = project();
  s.clips = [{ ...s.clips[0], in: 0 }, { ...s.clips[2], out: 4, fadeOut: 0 }];
  const simple = exportPlan(s);
  assert.ok(copyCandidate(simple, false));
  assert.equal(copyCandidate(simple, true), false);
  assert.equal(copyCandidate(plan(project()), false), false);
  for (const edit of [{ from: 1 }, { speed: 2 }, { flip: true }, { rot: 180 }, { scale: 1.1 }, { y: 0.1 }]) {
    assert.equal(copyCandidate({ video: [{ ...simple.video[0], ...edit }] }, false), false);
  }
});

test('Transitions, MP3 et fin audio seule utilisent les originaux sans modifier le projet', async () => {
  const s = project(), before = JSON.stringify(s);
  assert.equal(exportPlan(s), null);
  const result = await payload(plan(s));
  assert.equal(result.composition.length, 15);
  const [a, b] = result.composition.visual;
  assert.deepEqual([a.file, b.file, b.transition, b.overlap], ['a.mov', 'b.mp4', 'slideLeft', 0.6]);
  assert.deepEqual(a.poses[0].slice(8,10), [1080,1920]);
  assert.deepEqual(result.audio.map(x => x.file), ['a.mov', 'music.mp3']);
  assert.equal(result.audio[1].fadeOut, 2);
  assert.equal(result.mix, false);
  assert.equal(JSON.stringify(s), before);
  assert.ok(!JSON.stringify(result).includes('tiny.mp4'));
});

test('Les calques animés suivent la cadence et la résolution de sortie, même à 120 i/s', async () => {
  const s = project();
  s.clips.push({ ...s.clips[0], start: 1, track: 'V2', frame: { w: 0.5, h: 0.5, z0: 1, z1: 1.3 }, volume: 0 });
  for (const fps of [24, 25, 30, 50, 60, 120]) {
    const result = await payload(compositionPlan(s, 2160, 3840, fps));
    const layer = result.composition.visual.find(v => v.start === 1);
    assert.equal(layer.poses.length, fps * 3);
    assert.equal(layer.poses[0][8], 1080);
    assert.ok(layer.poses.at(-1)[13] > layer.poses[0][13]);
    assert.equal(result.audio.length, 2);
  }
});

test('Photo native, fondus et son traité conservent leurs sources et leur synchronisation', async () => {
  const s = project();
  s.media.push({ id: 'pic', native: true, type: 'image', file: 'pic.jpg', width: 1000, height: 1000 });
  s.clips.push({ ...s.clips[0], mediaId: 'pic', track: 'V2', start: 7 });
  s.clips[0].isolate = true;
  s.clips[1].trans = { type: 'fade', dur: 1 };
  const result = await payload(plan(s));
  assert.ok(result.mix);
  assert.deepEqual(result.audio, []);
  assert.equal(result.composition.visual.at(-1).imageFile, 'pic.jpg');
  assert.equal(result.composition.visual[1].transition, 'fade');
});

test('Les effets non gérés et les vidéos non natives conservent le moteur complet', () => {
  for (const edit of [{ stab: true }, { removeBg: true }, { trans: { type: 'glitch', dur: 1 } },
    { color: { grain: 0.8 } }, { mask: 'circle' }, { text: 'Salut', style: { textAnim: 'typewriter' } }]) {
    const s = project();
    Object.assign(s.clips[1], edit);
    assert.equal(plan(s), null);
  }
  const s = project();
  s.media[0].native = false;
  assert.equal(plan(s), null);
});

test('L’annulation interrompt la préparation des calques', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(compositionPayload(plan(project()), controller.signal), { name: 'AbortError' });
});
