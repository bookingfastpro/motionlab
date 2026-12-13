import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMontage } from '../src/montages.js';
import {
  state, clipGroup, linkedClips, unlinkSelected, splitSelected, pasteClip, deleteSelected,
  closeFirstTrim, undo, redo, resetHistory, replaceMedia, clipDuration, timelineRows, addClip,
  addTrack, removeTrack,
} from '../src/state.js';

const model = {
  name: 'Duo',
  dur: 6,
  build(L) {
    L.media(0);
    L.media(1, { t0: 1 });
    L.text('Titre', '', { t0: 2 });
  },
};

test('Supprimer un modèle ne révèle aucune ligne automatique, même sur une piste préexistante', async () => {
  await setup();
  const rows = () => timelineRows().map(r => r.track.id);
  const before = rows();
  deleteSelected();
  assert.deepEqual(rows(), before);
  undo();
  assert.deepEqual(rows(), before);
  redo();
  assert.deepEqual(rows(), before);
  const parts = await applyMontage(model, ['v', 'v'], 4);
  state.selectedId = parts[0].id;
  deleteSelected();
  assert.deepEqual(rows(), before);
  state.selectedId = 'song';
  deleteSelected();
  assert.deepEqual(rows(), ['V1']);
  state.selectedId = 'intro';
  deleteSelected();
  assert.deepEqual(rows(), []);
  addClip('v');
  assert.deepEqual(rows(), ['V1']);
});

test('Seules les pistes ajoutées manuellement restent visibles à vide', async () => {
  await setup();
  const video = addTrack('video');
  const audio = addTrack('audio');
  const auto = addTrack('audio', { manual: false });
  addClip('v', video.id, 0);
  deleteSelected();
  const empty = () => timelineRows().filter(r => !r.clips.length).map(r => r.track.id);
  assert.deepEqual(empty(), [video.id, audio.id]);
  undo();
  assert.deepEqual(empty(), [audio.id]);
  redo();
  assert.deepEqual(empty(), [video.id, audio.id]);
  removeTrack(audio.id);
  const other = addTrack('audio');
  assert.notEqual(other.id, auto.id);
  assert.deepEqual(empty(), [video.id, other.id]);
});

test('Un bloc par modèle, même avec deux modèles et une musique indépendante', async () => {
  const first = await setup();
  await applyMontage(model, ['v', 'v'], 10);
  const raw = JSON.stringify(state.clips);
  const rows = timelineRows();
  assert.deepEqual(rows.map(r => r.track.id), ['V1', 'A1']);
  assert.deepEqual(rows[0].clips.map(c => [c.start, clipDuration(c)]), [[0, 4], [4, 6], [10, 6]]);
  assert.equal(rows[0].clips[1].modelName, 'Duo');
  assert.equal(rows[1].clips[0].id, 'song');
  assert.equal(JSON.stringify(state.clips), raw);
  state.selectedId = first[2].id;
  unlinkSelected();
  assert.equal(timelineRows().flatMap(r => r.clips).filter(c => c.linkId).length, 1);
  assert.equal(timelineRows().length, 4);
  undo();
  assert.equal(timelineRows().length, 2);
});

test('Un décor plus court ne tronque pas le bloc et un texte indépendant reste visible', async () => {
  const parts = await setup();
  delete parts[0].frame;
  parts[0].out = 2;
  state.clips.push({ id: 'outside', track: parts[2].track, text: 'Autre', start: 0, in: 0, out: 1, speed: 1 });
  const rows = timelineRows();
  assert.deepEqual(rows[0].clips.map(c => c.id), ['outside']);
  const block = rows.find(r => r.track.id === 'V1').clips[1];
  assert.equal(block.id, parts[1].id);
  assert.equal(block.start, 4);
  assert.equal(clipDuration(block), 6);
  addClip('v');
  assert.equal(state.clips.at(-1).start, 10);
});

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
