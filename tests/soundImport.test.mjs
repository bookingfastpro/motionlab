import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { importBankSound, soundError } from '../src/soundImport.js';
import { musicIndex } from '../src/music.js';
import { state, importNative, addClip } from '../src/state.js';

const json = name => JSON.parse(readFileSync(new URL('../src/'+name+'.json', import.meta.url)));
const effects = json('soundCatalog').filter(s=>s.id.startsWith('fx-'));
const songs = musicIndex(json('freepd'));
const file = { path:'/media/ml-v1-fx-01.mp3', url:'capacitor://localhost/_capacitor_file_/media/ml-v1-fx-01.mp3', duration:1.75 };
const active = () => true;

test('Les références du catalogue correspondent aux sources autorisées sur iOS', () => {
  assert.equal(effects.length, 50);
  for (const fx of effects) {
    assert.match(fx.id, /^fx-(0[1-9]|[1-4][0-9]|50)$/);
    assert.ok(statSync(new URL('../public/sounds/'+fx.id+'.mp3', import.meta.url)).size > 0);
  }
  for (const song of songs) {
    assert.match(song.id, /^pd-[a-f0-9]{40}$/);
    assert.match(decodeURIComponent(song.url), /^https:\/\/raw\.githubusercontent\.com\/0lhi\/FreePD\/[a-f0-9]{40}\/[A-Za-z]+\/[^/]+\.mp3$/i);
  }
});

test('Bruitage sans réseau, durée native et insertion au curseur', async () => {
  const bridge = { async importSound({token, ...opts}) {
    assert.ok(token);
    assert.deepEqual(opts, {id:effects[0].id});
    return file;
  }};
  const id = await importBankSound(effects[0], new AbortController().signal, active, bridge, importNative);
  const media = state.media.find(m => m.id === id);
  assert.equal(media.file, 'ml-v1-fx-01.mp3');
  assert.equal(media.duration, 1.75);
  assert.equal(media.native, true);
  assert.equal(media.type, 'audio');
  addClip(id, 'A1', 3.25);
  assert.equal(state.clips.at(-1).start, 3.25);
  assert.equal(state.clips.at(-1).track, 'A1');
});

test('Musique en ligne, annulation et changement de projet sans insertion tardive', async () => {
  const song = songs[0];
  for (const abort of [true,false]) {
    const controller = new AbortController();
    let token, cancelled, same = true;
    const bridge = {
      async importSound(opts) {
        assert.equal(opts.url, song.url);
        assert.equal(opts.bytes, song.bytes);
        token = opts.token;
        if (abort) controller.abort();
        else same = false;
        return file;
      },
      async cancelSound(opts) { cancelled = opts.token; },
    };
    assert.equal(await importBankSound(song, controller.signal, () => same, bridge, assert.fail), undefined);
    assert.equal(cancelled, abort ? token : undefined);
  }
});

test('Fichier invalide rejeté avant insertion et messages distincts', async () => {
  const {signal} = new AbortController();
  for (const duration of [0, NaN, Infinity]) {
    await assert.rejects(importBankSound(songs[0], signal, active,
      {importSound:async()=>({...file,duration})}, assert.fail), {code:'SOUND_INVALID'});
  }
  const codes = ['SOUND_STORAGE','SOUND_NETWORK','SOUND_INVALID','SOUND_MISSING'];
  assert.equal(new Set(codes.map(code=>soundError({code},signal))).size, codes.length);
});
