import test from 'node:test';
import assert from 'node:assert/strict';
import { state, importNative, appendClips, splitSelected } from '../src/state.js';

// Lecteurs contrôlables pour simuler le retard des événements WebKit.
Object.defineProperty(navigator, 'userAgent', { value: 'iPhone' });
globalThis.localStorage = { getItem: () => null };
const created = [];
globalThis.document = {
  createElement(kind) {
    const el = Object.assign(new EventTarget(), {
      kind, currentTime: 0, paused: true, playbackRate: 1, readyState: 0,
      pause() { this.paused = true; }, async play() { this.paused = false; },
      removeAttribute() {}, load() {}, remove() { this.removed = true; },
    });
    created.push(el);
    return el;
  },
};
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
const player = await import('../src/player.js');

test.beforeEach(() => {
  state.playing = false;
  player.resetAll();
  created.length = 0;
  state.clips = [];
  state.time = 0;
  state.media = [{ id: 'rush', type: 'video', duration: 5, url: 'rush.mp4' }];
});

test('Fichiers iOS conserve la durée et le chemin du MP3', async () => {
  const ids = await importNative(async () => [{
    type: 'audio', name: 'Musique.mp3', duration: 25.3, hasAudio: true,
    path: '/media/music.mp3', url: 'music.mp3',
  }]);
  appendClips(ids);
  player.seek(1);
  assert.equal(state.media.at(-1).file, 'music.mp3');
  assert.equal(state.clips[0].out, 25.3);
  assert.equal(created[0].kind, 'audio');
  assert.equal(created[0].src, 'music.mp3');
});

test('Une coupe continue réutilise le lecteur, un raccord rogné en prépare un autre', () => {
  appendClips(['rush']);
  player.seek(1);
  splitSelected();
  player.seek(1.05);
  assert.equal(created.length, 1);
  assert.equal(created[0].currentTime, 1.05);
  state.clips[1].in = 2;
  player.seek(0.9);
  assert.equal(created.filter(el => !el.removed).length, 2);
  assert.equal(created[0].currentTime, 2);
});

test('Une transition garde ses deux sources et le plan entrant immobile', () => {
  appendClips(['rush']);
  player.seek(1);
  splitSelected();
  state.clips[1].trans = { type: 'slideLeft', dur: 0.5 };
  state.playing = true;
  state.time = 0.98;
  player.refresh();
  assert.equal(created.length, 2);
  assert.equal(created[1].paused, true);
  assert.equal(created[1].currentTime, 1);
});

test('Une rafale de coupes ne charge pas tous les plans à venir', () => {
  state.media[0].duration = 0.15;
  appendClips(Array(20).fill('rush'));
  player.seek(0);
  assert.equal(created.length, 2);
  player.seek(1.52);
  assert.ok(created.filter(el => !el.removed).length <= 3);
});

test('Un calque en retard ne rembobine pas la vidéo déjà en lecture', () => {
  appendClips(['rush', 'rush']);
  Object.assign(state.clips[1], { track: 'V2', start: 0 });
  state.playing = true;
  player.refresh();
  const leader = created[0];
  leader.currentTime = 0.48;
  leader.dispatchEvent(new Event('playing'));
  player.refresh();
  assert.equal(leader.currentTime, 0.48);
  player.seek(0.05);
  assert.equal(leader.currentTime, 0.05);
});
