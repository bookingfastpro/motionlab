import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMontage } from '../src/montages.js';
import {
  state, clipGroup, linkedClips, unlinkSelected, splitSelected, pasteClip, deleteSelected,
  closeFirstTrim, undo, redo, resetHistory, replaceMedia, clipDuration,
} from '../src/state.js';

const model = {
  dur: 6,
  build(L) {
    L.media(0);
    L.media(1, { t0: 1 });
    L.text('Titre', '', { t0: 2 });
  },
};

async function setup() {
  resetHistory();
  state.tracks = [{ id: 'V1', kind: 'video' }, { id: 'A1', kind: 'audio' }];
  state.media = [{ id: 'v', type: 'video', duration: 10 }, { id: 'short', type: 'video', duration: 2 }];
  state.clips = [
    { id: 'intro', track: 'V1', mediaId: 'v', start: 0, in: 0, out: 4, speed: 1 },
    { id: 'song', track: 'A1', start: 0, in: 0, out: 30, speed: 1 },
  ];
  const parts = await applyMontage(model, ['v', 'v'], 4);
  state.selectedId = parts[2].id;
  state.time = 7;
  return parts;
}

test('Déplacer depuis le titre conserve les décalages et respecte zéro', async () => {
  const parts = await setup();
  const group = clipGroup(parts[2]);
  assert.equal(group.parts.length, 3);
  assert.equal(group.end, 10);
  group.moveTo(-2);
  assert.deepEqual(parts.map(p => p.start), [0, 1, 2]);
  group.moveTo(12);
  assert.deepEqual(parts.map(p => p.start), [12, 13, 14]);
  assert.equal(state.clips[1].start, 0);
});

test('Délier est annulable et ne touche pas les autres modèles', async () => {
  const parts = await setup();
  const next = await applyMontage(model, ['v', 'v'], 10);
  state.selectedId = parts[2].id;
  assert.equal(splitSelected(), false);
  assert.equal(pasteClip(parts[0], 16), null);
  unlinkSelected();
  assert.ok(parts.every(c => !c.linkId));
  assert.equal(linkedClips(next[1]).length, 3);
  undo();
  assert.equal(linkedClips(state.clips[2]).length, 3);
  redo();
  assert.equal(splitSelected(), true);
});

test('Supprimer un modèle depuis son titre décale le suivant en entier', async () => {
  const parts = await setup();
  const next = await applyMontage(model, ['v', 'v'], 10);
  state.selectedId = parts[2].id;
  deleteSelected();
  assert.deepEqual(next.map(c => c.start), [4, 5, 6]);
  assert.equal(state.clips.length, 5);
  undo();
  assert.equal(state.clips.length, 8);
});

test('Rogner puis supprimer le premier rush conserve les liens', async () => {
  const parts = await setup();
  const first = state.clips[0];
  const original = { ...first };
  first.out = 3;
  closeFirstTrim(first, original);
  assert.deepEqual(parts.map(c => c.start), [3, 4, 5]);
  state.selectedId = first.id;
  deleteSelected();
  assert.deepEqual(parts.map(c => c.start), [0, 1, 2]);
  replaceMedia(parts[1], 'short');
  assert.equal(clipDuration(parts[1]), 5);
});
