import test from 'node:test';
import assert from 'node:assert/strict';
import { exportPlan } from '../src/exportPlan.js';

function project() {
  const base = { track: 'V1', start: 0, in: 1, out: 3, opacity: 1, speed: 1, volume: 1, x: 0, y: 0, scale: 1 };
  return {
    background: '#ffee00',
    media: [
      { id: 'a', type: 'video', file: 'a.mov', native: true, previewUrl: 'a.proxy.mp4' },
      { id: 'b', type: 'video', file: 'b.mp4', native: true, hasAudio: false },
      { id: 'song', type: 'audio', file: 'song.mp3', native: true },
    ],
    clips: [
      { ...base, mediaId: 'b', start: 2, fit: 'cover', rot: 90, scale: 1.2 },
      { ...base, mediaId: 'a' },
      { ...base, mediaId: 'song', track: 'A1', volume: 0.3 },
    ],
  };
}

test('Le plan iOS suit les coupes, les originaux, la géométrie et les pistes sonores', () => {
  const p = exportPlan(project());
  assert.deepEqual(p.video.map(v => [v.file, v.start, v.from, v.to]), [['a.mov', 0, 1, 3], ['b.mp4', 2, 1, 3]]);
  assert.deepEqual([p.video[1].rot, p.video[1].scale, p.video[1].cover], [90, 1.2, true]);
  assert.deepEqual(p.audio.map(a => [a.file, a.volume]), [['a.mov', 1], ['song.mp3', 0.3]]);
  assert.equal(p.mix, false);
});

test('Une voix traitée garde le mixage complet sans doubler le son des rushs', () => {
  const s = project();
  s.clips[1].denoise = 0.7;
  assert.equal(exportPlan(s).mix, true);
  assert.deepEqual(exportPlan(s).audio, []);
});

test('Les calques, transitions, trous, effets et sources web gardent le rendu complet', () => {
  for (const edit of [{ start: 1 }, { start: 3 }, { text: 'Titre' }, { opacity: 0.5 },
    { trans: { type: 'fade', dur: 0.5 } }, { color: { contrast: 0.5 } }, { frame: {} }, { keys: [{}] }]) {
    const s = project();
    Object.assign(s.clips[0], edit);
    assert.equal(exportPlan(s), null, JSON.stringify(edit));
  }
  const s = project();
  s.media[0].native = false;
  assert.equal(exportPlan(s), null);
});

test('Un son plus long que le montage conserve sa fin avec le rendu complet', () => {
  const s = project();
  s.clips[2].out = 20;
  assert.equal(exportPlan(s), null);
});
