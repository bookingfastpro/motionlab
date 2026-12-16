import test from 'node:test';
import assert from 'node:assert/strict';
import {videoChoices,selectEncoder} from '../src/videoEncoder.js';

const choices=videoChoices(1920,1080,60,20000000);
const support=async config=>({supported:true,config});

test('Compare les encodeurs matériels à format et débit constants',async()=>{
  for(const [times,winner] of [[[100,50,80,60],'hevc'],[[100,90,95,98],'hevc'],[[100,70,30,50],'av1']]){
    const seen=[];
    const selected=await selectEncoder(choices,new AbortController().signal,support,async ({cfg})=>{
      seen.push([cfg.width,cfg.height,cfg.framerate,cfg.bitrate,cfg.hardwareAcceleration]);
      return times.shift();
    });
    assert.equal(selected.mux,winner);
    assert.deepEqual(seen,Array(4).fill([1920,1080,60,20000000,'prefer-hardware']));
  }
});

test('Un échec de démarrage ou un MP4 invalide ne bloque pas le choix suivant',async()=>{
  const selected=await selectEncoder(choices,new AbortController().signal,support,async ({mux})=>{
    if(mux==='avc')throw Error('Pilote indisponible');
    return mux==='hevc'?Infinity:10;
  });
  assert.equal(selected.mux,'av1');
});

test('Repli automatique si la préférence matérielle est ignorée ou refusée',async()=>{
  for(const check of [async()=>({supported:true}),async config=>({supported:config.hardwareAcceleration==='no-preference',config})]){
    const selected=await selectEncoder(choices,new AbortController().signal,check,async()=>10);
    assert.equal(selected.cfg.hardwareAcceleration,'no-preference');
    assert.equal(selected.mux,'hevc');
  }
  assert.equal(await selectEncoder(choices,new AbortController().signal,support,async()=>Infinity),null);
});

test('Annulation du test sans démarrer le codec suivant',async()=>{
  const ctrl=new AbortController();
  let n=0;
  await assert.rejects(selectEncoder(choices,ctrl.signal,support,async()=>{n++;ctrl.abort();return 5}),{name:'AbortError'});
  assert.equal(n,1);
});

test('Le choix H.265 ne bascule jamais sur un autre codec',async()=>{
  for (const available of [true,false]){
    const seen=[];
    const selected=await selectEncoder(choices,new AbortController().signal,support,async ({mux,cfg})=>{
      seen.push(mux);
      return available && cfg.hardwareAcceleration==='no-preference'?7:Infinity;
    },'hevc');
    assert.deepEqual(seen,['hevc','hevc']);
    assert.equal(selected?.mux,available?'hevc':undefined);
  }
});

test('Le mode navigateur compare tous les codecs, même après un succès H.264',async()=>{
  const selected=await selectEncoder(choices,new AbortController().signal,
    async config=>({supported:config.hardwareAcceleration==='no-preference',config}),
    async ({mux})=>mux==='av1'?4:12);
  assert.equal(selected.mux,'av1');
});
