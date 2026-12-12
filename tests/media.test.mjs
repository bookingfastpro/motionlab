import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { state, importNative, setProxyMaker, queueProxy, waitPreview, onChange, appendClips, undo } from '../src/state.js';
import { waveform, resetAnalysis } from '../src/audio.js';
import { cleanStatus, resetMix } from '../src/audiomix.js';

test('Un échec de la photothèque retire les cartes temporaires', async () => {
  const saved = { id: 'existing' };
  state.media = [saved];
  await assert.rejects(importNative(async start => {
    start(3);
    assert.equal(state.media.length, 4);
    throw new Error('interruption');
  }));
  assert.deepEqual(state.media, [saved]);
});

test('Un lot ne réentre pas dans la bibliothèque et utilise aussi le dernier profil iOS', async () => {
  let renders = 0;
  const attempts = [];
  globalThis.document = {
    body: { appendChild() {} },
    createElement: () => Object.assign(new EventTarget(), {
      style: {}, setAttribute() {}, removeAttribute() {}, remove() {}, videoWidth: 960,
      async play() { queueMicrotask(() => this.dispatchEvent(new Event(this.src === 'ok' ? 'loadeddata' : 'error'))); },
    }),
  };
  onChange(event => {
    if (event !== 'media') return;
    renders++;
    for (const media of state.media) queueProxy(media, false);
  });
  setProxyMaker(async (m, { startAttempt }) => {
    attempts.push(startAttempt);
    return { url: startAttempt === 3 ? 'ok' : 'bad', path: 'proxy.mp4', attempt: startAttempt + 1 };
  });
  state.media = [];
  await importNative(async start => {
    start(2);
    return [1, 2].map(n => ({ type: 'video', path: n + '.mov', hasAudio: false }));
  });
  await Promise.all(state.media.map(waitPreview));
  assert.equal(renders, 2);
  assert.deepEqual(attempts, [0, 1, 2, 3, 0, 1, 2, 3]);
  assert.ok(state.media.every(m => m.previewUrl === 'ok' && m.hasAudio === false));
});

test('Un seul rafraîchissement par ajout multiple, ordre et annulation conservés', () => {
  state.media = [1, 2, 3].map(id => ({ id, type: 'video', duration: id }));
  let updates = 0;
  onChange(event => { if (event === 'all') updates++; });
  appendClips([2, 3, 1]);
  assert.equal(updates, 1);
  assert.deepEqual(state.clips.map(c => c.start), [0, 2, 5]);
  undo();
  assert.deepEqual(state.clips.map(c => c.mediaId), [2, 3]);
});

test('Ondes en série, pistes silencieuses ignorées et aucun original 4K chargé', async () => {
  let active = 0, max = 0;
  const urls = [];
  globalThis.fetch = async url => {
    urls.push(url);
    max = Math.max(max, ++active);
    await delay(5);
    active--;
    throw new Error('piste absente');
  };
  assert.equal(waveform({ hasAudio: false }).url, null);
  const results = await Promise.all([1, 2, 3].map(id => new Promise(resolve => {
    waveform({ id, native: true, type: 'video', url: '4K', previewUrl: 'proxy' }, (_, w) => resolve(w));
  })));
  assert.deepEqual(urls, ['proxy', 'proxy', 'proxy']);
  assert.equal(max, 1);
  assert.ok(results.every(w => w.url === null));
  resetAnalysis();
});

test('Deux extraits du même rush gardent leurs réglages audio indépendants', { timeout: 3000 }, async () => {
  const m = { id: 'rush', url: 'test' };
  let reads = 0;
  globalThis.fetch = async () => { reads++; throw new Error('sans son'); };
  state.clips = [0.2, 0.8].map(denoise => ({ mediaId: m.id, denoise }));
  const entries = state.clips.map(c => cleanStatus(m, c));
  assert.notEqual(entries[0], entries[1]);
  await Promise.all(entries.map(e => e.promise));
  assert.equal(reads, 1);
  assert.ok(entries.every(e => e.state === 'none'));
  resetMix();
});

test('Un déplacement pendant le préchauffage annule le retour à l’ancienne position', async () => {
  globalThis.localStorage = { getItem: key => key === 'ml.warm' ? '1' : null };
  let sound;
  globalThis.document = { createElement: () => {
    sound = Object.assign(new EventTarget(), {
      currentTime: 0, paused: true, playbackRate: 1,
      async play() { this.paused = false; },
      pause() { this.paused = true; }, removeAttribute() {}, load() {},
    });
    return sound;
  } };
  const player = await import('../src/player.js');
  state.media = [{ id: 'a', type: 'audio', url: 'sound' }];
  state.clips = [{ id: 'clip', mediaId: 'a', start: 0, in: 0, out: 10, speed: 1, volume: 1 }];
  player.seek(1);
  await delay(400);
  assert.equal(sound.paused, false);
  player.seek(6);
  assert.equal(sound.currentTime, 6);
  await delay(180);
  assert.equal(sound.currentTime, 6);
  player.resetAll();
});
