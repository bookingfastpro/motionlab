import test from 'node:test';
import assert from 'node:assert/strict';
import { state, setProxyMaker, queueProxy, onChange } from '../src/state.js';
import { proxyRate } from '../src/previewrate.js';

test('La migration conserve la copie existante jusqu’à la validation et ne touche pas les 30 i/s', async () => {
  const ordinary = { native:true, type:'video', proxyV:2, proxyOk:true, previewUrl:'old', proxyFile:'old.mp4', fps:30 };
  const high = {...ordinary, fps:59.94};
  state.media = [ordinary,high];
  assert.equal(proxyRate({fps:120}),60);
  globalThis.document = {
    body:{appendChild(){}},
    createElement() {
      return Object.assign(new EventTarget(), {
        setAttribute(){},style:{},remove(){},async play(){this.dispatchEvent(new Event('loadeddata'));},
      });
    },
  };
  const requests = [];
  setProxyMaker(async (m,options) => {
    requests.push([m,options.fps,options.force]);
    return {path:'media/new.proxy60.mp4',url:'new'};
  });
  const done = new Promise(resolve => onChange((what,detail) => {
    if (what === 'previewReady') resolve(detail);
  }));
  queueProxy(ordinary,false);
  queueProxy(high,false);
  assert.equal(high.previewUrl,'old');
  assert.equal(high.proxyFps,30);
  assert.equal((await done).upgrade,true);
  assert.deepEqual(requests,[[high,60,false]]);
  assert.equal(high.previewUrl,'new');
  assert.equal(high.proxyFps,60);
  assert.equal(high.proxyV,3);
  assert.equal(ordinary.previewUrl,'old');
  assert.equal(ordinary.proxyV,2);
});
