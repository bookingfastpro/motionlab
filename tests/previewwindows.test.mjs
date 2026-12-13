import test from 'node:test';
import assert from 'node:assert/strict';
import { nearby, previewWindows, windowPlan } from '../src/previewwindows.js';

function montage(count = 60) {
  const clips = Array.from({length: count}, (_, i) => ({
    id: 'v'+i, track: 1, start: i*4, in: 1, out: 5, speed: 1, volume: 1,
    mediaId: 'v', opacity: 1, scale: 1,
  }));
  clips.push({ id: 'song', track: 2, start: 0.5, in: 8, out: 360, speed: 1, volume: 0.6, mediaId: 'a' });
  return { clips, tracks: [{id: 1}, {id: 2}], background: '#000000', media: [
    { id: 'v', type: 'video', native: true, proxyFile: 'small.mp4', previewUrl: 'small', duration: 360, width: 720, height: 1280 },
    { id: 'a', type: 'audio', native: true, file: 'music.mp3' },
  ] };
}

test('Quatre minutes de rushs : seule la zone du curseur puis sa voisine sont demandées', () => {
  const state = montage();
  const spans = previewWindows(state);
  assert.equal(spans.length, 20);
  assert.deepEqual(nearby(spans, 0, 4), [spans[0], null]);
  assert.deepEqual(nearby(spans, 8, 4), [spans[0], spans[1]]);
  assert.deepEqual(nearby(spans, 12, 4), [spans[1], null]);
  assert.deepEqual(nearby(spans, 231, 4), [spans[19], null]);
  assert.deepEqual(nearby(spans, 241, 4), [null, null]);
  assert.deepEqual(nearby(spans, 6, 7), [spans[0], spans[1]]);
});

test('Les positions locales conservent le découpage du son, les titres et les points d’entrée', () => {
  const state = montage();
  state.tracks.unshift({id: 0});
  const title = {id: 'title', text: 'Démo', track: 0, start: 10, speed: 1, in: 0, out: 7};
  state.clips.push(title);
  const before = structuredClone(state);
  const [a,b] = previewWindows(state).map(span => windowPlan(state, span, 360, 640));
  assert.equal(a.request.audio.find(c => c.file === 'music.mp3').to, 19.5);
  assert.equal(b.request.audio.find(c => c.file === 'music.mp3').from, 19.5);
  assert.deepEqual(b.request.video.map(c => c.start), [0,4,8]);
  assert.deepEqual(b.videos.map(c => c.start), [12,16,20]);
  assert.equal(b.titles[0], title);
  assert.deepEqual(before, state);
});

test('Les fenêtres ne changent pas de lecteur pendant un fondu', () => {
  const state = montage(8);
  state.clips[3].trans = { type: 'fade', dur: 1 };
  const spans = previewWindows(state);
  const [span] = nearby(spans, 11.6, 4);
  assert.ok(span.end > 12);
  const plan = windowPlan(state, span, 360, 640);
  assert.equal(plan.videos.find(c => c.start === 12).trans.type, 'fade');
});

test('Un long rush rogné est préparé par portions avec musique sans doublon à la jonction', () => {
  const state = montage(1);
  state.clips[0].out = 151;
  const spans = previewWindows(state);
  const plan = windowPlan(state, spans[3], 360, 640);
  assert.equal(plan.start, 36);
  assert.equal(plan.request.video[0].from, 37);
  assert.equal(plan.request.video[0].to, 49);
  assert.equal(plan.request.audio.find(c => c.file === 'music.mp3').from, 43.5);
});

test('Plusieurs modèles éloignés sont préparés séparément et seulement à proximité', () => {
  const state = montage(2);
  for (const start of [20, 200]) for (const track of [1,3]) {
    state.clips.push({...state.clips[0], start, track, id: start+'-'+track, frame: {w: 0.5, h: 1}});
  }
  const spans = previewWindows(state);
  assert.equal(spans.length, 3);
  assert.deepEqual(nearby(spans, 10, 4), [null,null]);
  assert.deepEqual(nearby(spans, 17, 4), [null,spans[1]]);
  assert.equal(windowPlan(state, spans[2], 360, 640).tiles.size, 2);
});
