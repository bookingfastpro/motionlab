import test from 'node:test';
import assert from 'node:assert/strict';
import { state, deleteSelected, deleteMedia, undo, redo, resetHistory } from '../src/state.js';

function setup(starts) {
  resetHistory();
  state.media = starts.map((_, id) => ({ id: 'm' + id, type: 'video' }));
  state.clips = starts.map((start, id) => ({
    id: 'v' + id, mediaId: 'm' + id, track: 'V1', start, in: 0, out: 4, speed: 1,
  }));
  state.selectedId = 'v0';
  state.time = 2.28;
}

test('Le plan suivant et le curseur reviennent à zéro, même après annulation et rétablissement', () => {
  setup([0, 4.68863, 9.37726]);
  state.clips[0].out = 4.68863;
  deleteSelected();
  assert.deepEqual(state.clips.map(c => c.start), [0, 4.68863]);
  assert.equal(state.time, 0);
  undo();
  assert.deepEqual(state.clips.map(c => c.start), [0, 4.68863, 9.37726]);
  redo();
  assert.deepEqual(state.clips.map(c => c.start), [0, 4.68863]);
});

test('Le premier rush est déterminé par sa position, les autres pistes et les intervalles sont préservés', () => {
  setup([8, 1, 13]);
  state.selectedId = 'v1';
  state.clips[1].speed = 2;
  state.clips.push({ track: 'A1', id: 'son', start: 5 }, { track: 'V2', id: 'titre', text: 'Titre', start: 3 });
  deleteSelected();
  assert.deepEqual(state.clips.map(c => c.start), [0, 5, 5, 3]);
});

test('Supprimer un média utilisé plusieurs fois recale la piste et reste annulable', () => {
  setup([0, 4, 8, 12]);
  state.clips[2].mediaId = 'm0';
  assert.equal(deleteMedia('m0'), 2);
  assert.deepEqual(state.clips.map(c => c.start), [0, 4]);
  undo();
  assert.deepEqual(state.clips.map(c => c.start), [0, 4, 8, 12]);
  assert.ok(state.media.some(m => m.id === 'm0'));
});
