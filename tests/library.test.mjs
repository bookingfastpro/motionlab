import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {musicIndex} from '../src/music.js';
import {kineticTemplates, animateUnit, introLength, motionUnit} from '../src/kinetic.js';

const archive = JSON.parse(readFileSync(new URL('../src/freepd.json', import.meta.url)));
test('FreePD : index de secours, genres et dédoublonnage par contenu', () => {
  const music = musicIndex(archive);
  assert.equal(music.length,1042);
  assert.equal(new Set(music.map(s=>s.id)).size,music.length);
  assert.equal(new Set(music.map(s=>s.group)).size,10);
  for (const song of music) {
    const url = new URL(song.url);
    assert.equal(url.origin,'https://raw.githubusercontent.com');
    assert.equal(decodeURIComponent(url.pathname.split('/').pop()),song.title+'.mp3');
  }
});
test('FreePD : refuser les index incomplets ou sans licence reconnue', () => {
  assert.throws(()=>musicIndex({...archive,truncated:true}));
  assert.throws(()=>musicIndex({...archive,tree:archive.tree.filter(f=>f.path!=='LICENSE')}));
  assert.throws(()=>musicIndex({...archive,sha:'../main'}));
});
function sample(key,t,i) {
  const ops = [];
  const ctx = new Proxy({globalAlpha:1},{get(o,p){
    return p in o ? o[p] : (...args)=>{
      assert.ok(args.every(Number.isFinite),key);
      ops.push([p,...args]);
    };
  }});
  animateUnit(ctx,key,t,i,4,50,50,100,60,45);
  assert.ok(ctx.globalAlpha>=0 && ctx.globalAlpha<=1,key);
  return [ctx.globalAlpha,ops];
}
test('50 animations distinctes, reproductibles et stables après leur entrée',()=>{
  assert.equal(kineticTemplates.length,50);
  const signatures = new Set();
  for (const {style:{textAnim:key}} of kineticTemplates) {
    assert.ok(motionUnit(key));
    const frames = ()=>[0,0.2,0.46,0.8,1.1].map(t=>[0,1,3].map(i=>sample(key,t,i)));
    const signature = JSON.stringify(frames());
    assert.equal(JSON.stringify(frames()),signature);
    assert.ok(!signatures.has(signature),key);
    signatures.add(signature);
    assert.deepEqual(sample(key,introLength,3),[1,[]]);
  }
});
