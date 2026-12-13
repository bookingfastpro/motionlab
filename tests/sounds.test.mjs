import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { livePlan } from '../src/liveplan.js';

const sounds = JSON.parse(readFileSync(new URL('../src/soundCatalog.json', import.meta.url)));

test('100 MP3 distincts, dont 50 musiques et 10 whooshes', () => {
  assert.equal(sounds.length, 100);
  assert.equal(sounds.filter(s => s.bpm).length, 50);
  assert.equal(sounds.filter(s => s.group === 'Whoosh').length, 10);
  assert.equal(new Set(sounds.map(s => s.title)).size, 100);
  const hashes = new Set();
  for (const s of sounds) {
    assert.match(s.id, s.bpm ? /^music-\d\d$/ : /^fx-\d\d$/);
    assert.ok(s.seconds > 0 && s.group);
    const folder = s.bpm ? 'scripts/legacy-music' : 'public/sounds';
    const data = readFileSync(new URL('../' + folder + '/' + s.id + '.mp3', import.meta.url));
    assert.equal(data.toString('ascii', 0, 3), 'ID3');
    assert.ok(Math.abs(data.length / 16000 - s.seconds) < .15);
    hashes.add(createHash('sha256').update(data).digest('hex'));
  }
  assert.equal(hashes.size, 100);
});

test('musique et bruitage superposés restent compatibles avec le lecteur natif', () => {
  const pair = [sounds[0], sounds[50]];
  const media = pair.map(s => ({ id: s.id, native: true, file: 'ml-v1-' + s.id + '.mp3', type: 'audio', hasAudio: true }));
  const clips = pair.map((s, i) => ({ mediaId: s.id, track: i, start: .8, in: 0, out: s.seconds, speed: 1, volume: 1 }));
  const plan = livePlan({ media, clips, tracks: [{ id: 0 }, { id: 1 }], background: '#000000' }, 720, 1280);
  assert.deepEqual(plan.audio.map(a => a.file), media.map(m => m.file));
});
