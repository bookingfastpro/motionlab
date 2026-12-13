import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../src/state.js';

globalThis.document = {
  hidden:false,
  createElement:()=>({getContext:()=>({fillRect(){}}),toDataURL:()=> 'data:image/png;base64,abc'}),
};
const { waveform, resetAnalysis, setWaveStore } = await import('../src/audio.js');

test('Réouverture iOS : réutiliser l’onde et différer les analyses manquantes pendant la lecture', async () => {
  let reads = 0;
  const store = new Map();
  setWaveStore({ read:async id=>store.get(id), write:async (id,value)=>store.set(id,value) });
  globalThis.fetch = async () => { reads++; return {arrayBuffer:async()=>new ArrayBuffer(4)}; };
  globalThis.OfflineAudioContext = class {
    async decodeAudioData() { return { length:8000, numberOfChannels:1, getChannelData:()=>new Float32Array(8000) }; }
  };
  const media = {id:'m',native:true,type:'video',proxyFile:'a.mp4',previewUrl:'local'};
  const load = () => new Promise(resolve=>waveform(media, (_,wave)=>resolve(wave)));
  const first = await load();
  assert.ok(first.url);
  resetAnalysis();
  state.playing = true;
  assert.deepEqual(await load(),first);
  resetAnalysis();
  media.proxyFile = 'b.mp4';
  const next = load();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(reads,1);
  state.playing = false;
  await next;
  assert.equal(reads,2);
});
