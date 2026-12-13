import test from 'node:test';
import assert from 'node:assert/strict';
import { scrubQueue } from '../src/scrub.js';

function harness() {
  const calls = [], displayed = [], errors = [];
  const queue = scrubQueue((file, time) => new Promise((resolve, reject) => {
    calls.push({ file, time, resolve, reject });
  }), () => displayed.push(true), entry => errors.push(entry.file));
  return { queue, calls, displayed, errors };
}

test('Défilement rapide : la recherche en cours et la dernière position suffisent', async () => {
  const { queue, calls, displayed } = harness();
  const entry = { file: 'a', el: 'vignette' };
  for (let i = 0; i < 100; i++) queue.seek(entry, i / 30);
  assert.equal(calls.length, 1);
  assert.equal(entry.el, 'vignette');
  calls[0].resolve('début');
  await Promise.resolve();
  assert.equal(entry.el, 'début');
  assert.equal(calls[1].time, 99 / 30);
  calls[1].resolve('fin');
  await Promise.resolve();
  assert.equal(entry.el, 'fin');
  assert.equal(displayed.length, 2);
  queue.seek(entry, 99 / 30);
  assert.equal(calls.length, 2);
});

test('Au changement de rush, une réponse tardive ne repeint pas le précédent', async () => {
  const { queue, calls, displayed } = harness();
  const a = { file: 'a' }, b = { file: 'b' };
  queue.seek(a, 1);
  queue.seek(a, 1.1);
  queue.remove(a);
  queue.seek(b, 0.2);
  calls[0].resolve('ancien');
  await Promise.resolve();
  assert.equal(displayed.length, 0);
  assert.equal(calls[1].file, 'b');
  calls[1].resolve('nouveau');
  await Promise.resolve();
  assert.equal(b.el, 'nouveau');
  assert.equal(displayed.length, 1);
});

test('Un échec périmé ne déclenche pas le secours, un échec final le déclenche', async () => {
  const { queue, calls, errors } = harness();
  const a = { file: 'a' };
  queue.seek(a, 0);
  queue.seek(a, 1);
  calls[0].reject();
  await Promise.resolve();
  assert.deepEqual(errors, []);
  calls[1].reject();
  await Promise.resolve();
  assert.deepEqual(errors, ['a']);
});
