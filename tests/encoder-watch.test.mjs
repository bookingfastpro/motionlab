import test from 'node:test';
import assert from 'node:assert/strict';
import { encoderDeadline, waitForCapacity } from '../src/encoderWatch.js';

test('La file vidéo repart dès que le codec libère une place', async () => {
  const encoder = Object.assign(new EventTarget(), { encodeQueueSize: 5 });
  const result = waitForCapacity(encoder, new AbortController().signal, 1000);
  encoder.encodeQueueSize = 4;
  encoder.dispatchEvent(new Event('dequeue'));
  await result;
});

test('Un encodeur bloqué ne retient pas indéfiniment le rendu', async () => {
  const encoder = Object.assign(new EventTarget(), { encodeQueueSize: 5 });
  await assert.rejects(waitForCapacity(encoder, new AbortController().signal, 20), /sans réponse/);
});

test('Annuler interrompt aussi la finalisation du codec', async () => {
  const controller = new AbortController();
  const result = encoderDeadline(new Promise(() => {}), controller.signal, 1000);
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
});
