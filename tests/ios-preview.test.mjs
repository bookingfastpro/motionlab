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

test('Export : tolérer les arrondis sans valider une image entière de décalage', () => {
  assert.equal(player.coversFrame(.202, .033, .2008, 30), true);
  assert.equal(player.coversFrame(.135, .033, .167466, 30), true);
  assert.equal(player.coversFrame(.1, .033, .134133, 30), false);
  assert.equal(player.coversFrame(1 / 120, 1 / 120, 0, 120), false);
  assert.equal(player.coversFrame(0, null, .016, 60), true);
});

test('Aperçu natif à 540 pixels sur le petit côté, sans changer la résolution de sortie', () => {
  assert.deepEqual(player.liveSize('9:16'), [540,960]);
  assert.deepEqual(player.liveSize('16:9'), [960,540]);
  assert.deepEqual(player.liveSize('1:1'), [540,540]);
  assert.deepEqual(player.liveSize('4:5'), [540,676]);
  assert.deepEqual(player.canvasSize('9:16',2160), [2160,3840]);
});

test('Le préroll du modèle reste muet et ne peut pas interrompre la reprise', async () => {
  for (const takeover of [false, true]) {
    let finish, pauses = 0;
    const el = Object.assign(new EventTarget(), {
      currentTime: 0.1, pause() { pauses++; },
      play() { return new Promise(resolve => { finish = resolve; }); },
    });
    const cancel = player.primeModel(el);
    assert.equal(el.muted, true);
    if (takeover) cancel();
    el.dispatchEvent(new Event('playing'));
    finish();
    await Promise.resolve();
    assert.equal(pauses, takeover ? 0 : 1);
    assert.equal(el.currentTime, takeover ? 0.1 : 0);
  }
});
document.addEventListener = () => {};
player.init({ getContext: () => null });

function playback(t) {
  let now = 1000, next;
  t.mock.method(performance, 'now', () => now);
  t.mock.method(globalThis, 'requestAnimationFrame', fn => { next = fn; return 1; });
  appendClips(['rush']);
  player.play();
  t.after(() => player.pause());
  return { video: created[0], frame(ms) { now += ms; next(now); } };
}

test('MP3 seul : le fond reste fixe, le son pilote la timeline même après un retard', t => {
  let paints = 0;
  player.init({ getContext: () => ({ fillRect() { paints++; } }) });
  Object.assign(state.media[0], { type: 'audio', url: 'music.mp3' });
  const { video: audio, frame } = playback(t);
  t.after(() => player.init({ getContext: () => null }));
  paints = 0; // exclure le dessin initial du projet à l'arrêt
  audio.readyState = 4;
  for (let i = 1; i <= 60; i++) {
    audio.currentTime = i / 60;
    frame(1000 / 60);
  }
  assert.equal(player.debugState().mode, 'audio seul');
  assert.equal(paints, 1);
  assert.ok(Math.abs(state.time - 1) < 0.02);
  for (let i = 0; i < 40; i++) frame(16);
  assert.equal(audio.currentTime, 1);
  assert.ok(state.time <= 1.1);
  player.setPreviewVolume(0);
  frame(16);
  assert.equal(audio.muted, true);
  player.setPreviewVolume(1);
  player.seek(3);
  assert.equal(audio.currentTime, 3);
  assert.equal(audio.muted, false);
});

test('Le son seul rend la main avant le prochain rush', t => {
  state.media.push({ id: 'song', type: 'audio', duration: 10, url: 'music.mp3' });
  appendClips(['song']);
  const { video: audio, frame } = playback(t);
  state.clips[1].start = 4;
  player.refresh();
  audio.readyState = 4;
  audio.currentTime = 0.02;
  frame(20);
  assert.equal(player.debugState().mode, 'audio seul');
  audio.currentTime = 1.6;
  frame(1580);
  assert.notEqual(player.debugState().mode, 'audio seul');
  assert.ok(created.some(el => el.kind === 'video' && !el.removed));
});

test('La timeline suit la première image même si WebKit tarde à terminer la recherche', t => {
  const { video, frame } = playback(t);
  Object.assign(video, { seeking: true, readyState: 1, currentTime: 0.016 });
  frame(16);
  assert.ok(state.time >= 0.015);
  video.dispatchEvent(new Event('waiting'));
  frame(16);
  assert.ok(state.time >= 0.031);
});

test('Un média prêt sans événement playing libère la timeline en moins de 100 ms', t => {
  const { video, frame } = playback(t);
  video.readyState = 4;
  for (let i = 0; i < 6; i++) frame(16);
  assert.ok(state.time > 0);
});

test('Un véritable chargement retient la timeline, y compris après une recherche', t => {
  const { video, frame } = playback(t);
  frame(200);
  assert.equal(state.time, 0);
  video.dispatchEvent(new Event('playing'));
  frame(16);
  assert.ok(state.time > 0);
  video.seeking = true;
  player.seek(2);
  frame(200);
  assert.equal(state.time, 2);
});

test('Une image figée légèrement en avance après un glissement ne lance pas le défilement', t => {
  const { video, frame } = playback(t);
  player.pause();
  Object.assign(video, { seeking: true, readyState: 1, currentTime: 0.02 });
  player.play();
  frame(32);
  assert.equal(state.time, 0);
  video.currentTime = 0.05;
  frame(16);
  assert.ok(state.time > 0);
});

test.beforeEach(() => {
  state.playing = false;
  player.resetAll();
  created.length = 0;
  state.clips = [];
  state.time = 0;
  state.media = [{ id: 'rush', type: 'video', duration: 5, url: 'rush.mp4' }];
});

test('Un navigateur avec un agent iPhone garde la vidéo HTML même avec une copie native', () => {
  Object.assign(state.media[0], { native: true, file: 'rush.mp4', proxyFile: 'low.mp4', previewUrl: 'low.mp4' });
  appendClips(['rush']);
  player.seek(2);
  assert.equal(created[0].kind, 'video');
  assert.equal(created[0].src, 'low.mp4');
  assert.equal(created[0].currentTime, 2);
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

test('Le plan entrant avance pendant le raccord et son audio démarre à la coupe', () => {
  appendClips(['rush']);
  player.seek(1);
  splitSelected();
  state.clips[1].trans = { type: 'slideLeft', dur: 0.5 };
  state.playing = true;
  state.time = 0.98;
  player.refresh();
  const [, incoming, sound] = created;
  assert.equal(incoming.paused, false);
  assert.equal(incoming.playbackRate, 0.5);
  assert.equal(incoming.currentTime, 1.24);
  assert.equal(incoming.muted, true);
  assert.equal(sound.kind, 'audio');
  assert.equal(sound.paused, true);
  player.seek(1);
  assert.equal(incoming.currentTime, 1.25);
  assert.equal(sound.paused, false);
  assert.equal(sound.currentTime, 1);
  player.seek(1.5);
  assert.equal(incoming.playbackRate, 1);
  assert.equal(incoming.currentTime, 1.5);
  assert.equal(sound.currentTime, 1.5);
});

test('Défilement du raccord sans retour arrière, même sur un rush court et accéléré', () => {
  appendClips(['rush', 'rush']);
  Object.assign(state.clips[1], { in: 2, out: 3, speed: 2, volume: 0, trans: { type: 'fade', dur: 1 } });
  const times = [4.5, 4.75, 5, 5.25, 5.45].map(t => {
    player.seek(t);
    return created[1].currentTime;
  });
  assert.deepEqual(times, [2, 2.25, 2.5, 2.75, 2.95]);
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
