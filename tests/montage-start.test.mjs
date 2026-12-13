import test from 'node:test';
import assert from 'node:assert/strict';
import { state, montageStart, projectDuration } from '../src/state.js';

const clip = (mediaId, start, out, opts = {}) => ({ mediaId, start, in: 0, out, speed: 1, ...opts });
state.media = ['video', 'audio', 'image'].map(type => ({ id: type, type }));

test('Le modèle suit les deux rushs, même si la musique continue et le curseur est à 0,8 s', () => {
  state.time = 0.8;
  state.clips = [clip('video', 0, 4), clip('video', 4, 8, { in: 2, speed: 2 }), clip('audio', 0, 90)];
  assert.equal(montageStart(), 7);
  assert.equal(projectDuration(), 90);
});

test('Un son séparé ou un sous-titre seul laisse le début libre', () => {
  state.clips = [clip('video', 1, 25, { audioOnly: true }), clip(null, 4, 5, { text: 'Titre' })];
  assert.equal(montageStart(), 0);
});

test('Le dernier plan compte aussi sur une autre piste et dans un modèle photo', () => {
  state.clips = [clip('image', 5, 6, { track: 'V2', modelId: 'm' }), clip('video', 0, 5, { track: 'V1' })];
  assert.equal(montageStart(), 11);
});
