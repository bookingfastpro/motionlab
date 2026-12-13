import test from 'node:test';
import assert from 'node:assert/strict';
import { state, closeFirstTrim } from '../src/state.js';
import { livePlan, livePayload } from '../src/liveplan.js';
import { compositionPlan } from '../src/movieComposition.js';

function setup() {
  state.media = [1, 2, 3].map(id => ({
    id, type: 'video', width: 3840, height: 2160, fps: 60, native: true,
    file: id + '.mov', proxyFile: id + '.mp4', previewUrl: 'local',
  }));
  state.media.push({ id: 'm', type: 'audio', native: true, file: 'musique.mp3' });
  state.clips = [1, 2, 3].map((id, i) => ({
    id, mediaId: id, track: 'V1', start: i * 7, in: 0, out: 7, speed: 1, volume: 1,
    x: 0, y: 0, opacity: 1, scale: 1, trans: i ? { type: 'fade', dur: .6 } : null,
  }));
  state.clips.push({ id: 'm', mediaId: 'm', track: 'A1', start: 0, in: 0, out: 30, volume: .5, speed: 1 });
}

for (const index of [0, 1, 2]) {
  for (const left of [true, false]) {
    test('Trois rushs et MP3 : lecture native après rognage ' + (left ? 'gauche' : 'droit') + ' du rush ' + (index + 1), async () => {
      setup();
      const clip = state.clips[index], original = { ...clip };
      if (left) { clip.in += 3; clip.start += 3; }
      else clip.out -= 3;
      closeFirstTrim(clip, original);
      const before = JSON.stringify(state.clips);
      const live = livePlan(state, 540, 960);
      assert.ok(live);
      const { visual, audio } = await livePayload(live, new AbortController().signal);
      assert.deepEqual(visual.map(c => c.file), ['1.mp4', '2.mp4', '3.mp4']);
      assert.deepEqual(visual.map(c => c.start), state.clips.slice(0, 3).map(c => c.start));
      assert.equal(visual[index].from, left ? 3 : 0);
      assert.equal(visual[index].to, left ? 7 : 4);
      const song = audio.find(c => c.file === 'musique.mp3');
      assert.deepEqual([song.start, song.end, song.volume], [0, 30, .5]);
      const joins = [undefined, 'fade', 'fade'];
      if (index && (left || index === 1)) joins[left ? index : index + 1] = undefined;
      assert.deepEqual(visual.map(c => c.transition), joins);
      const movie = compositionPlan(state, 1080, 1920, 60);
      assert.deepEqual(movie.layers.map(l => l.item.transition), joins);
      assert.equal(JSON.stringify(state.clips), before);
    });
  }
}

test('Un raccord séparé puis recollé retrouve son effet sans modifier le projet', () => {
  setup();
  const second = state.clips[1];
  second.start += 3;
  second.in += 3;
  state.clips.push({ ...state.clips[0], id: 4, track: 'V2', start: 3 });
  const layer = () => livePlan(state, 540, 960).layers.find(l => l.clip === second).item;
  assert.equal(layer().transition, undefined);
  second.start -= 3;
  assert.equal(layer().transition, 'fade');
  assert.equal(layer().overlap, .6);
  assert.equal(layer().from, 3);
});
