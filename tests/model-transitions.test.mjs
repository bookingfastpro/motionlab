import test from 'node:test';
import assert from 'node:assert/strict';
import { adjacentBlock, blockRows, modelCuts, modelTime, modelTiming } from '../src/cut.js';
import { livePlan, livePayload } from '../src/liveplan.js';
import { compositionPlan, compositionPayload } from '../src/movieComposition.js';
import { MONTAGES, layersOf } from '../src/montages.js';

function fixture() {
  const clip = { track:'base', mediaId:'v', start:0, in:0, out:4, speed:1,
    volume:1, x:0, y:0, opacity:1, scale:1 };
  return {
    background:'#000000', tracks:['top','middle','base','sound'].map(id=>({id,kind:id==='sound'?'audio':'video'})),
    media:[{id:'v',type:'video',native:true,width:1920,height:1080,file:'v.mov',previewUrl:'local',proxyFile:'proxy.mp4'},
      {id:'music',type:'audio',native:true,file:'music.mp3'}],
    clips:[
      {...clip,id:'intro'},
      {...clip,id:'background',linkId:'duo',start:4,volume:0},
      {...clip,id:'cover',linkId:'duo',track:'middle',start:4.2,out:3.8,volume:0,frame:{w:0.5,h:1},trans:{type:'slideLeft',dur:0.6}},
      {...clip,id:'last',start:8,trans:{type:'fade',dur:0.5}},
      {...clip,id:'audio',track:'sound',mediaId:'music',out:20},
    ],
  };
}

test('Vidéo → modèle → vidéo : deux raccords, sans modifier les calques ou le mixage', async () => {
  const s = fixture();
  const before = JSON.stringify(s);
  const blocks = blockRows(s).find(r=>r.track.id==='base').clips;
  assert.deepEqual(blocks.map(c=>c.id),['intro','last','cover']);
  assert.equal(adjacentBlock(s,s.clips[2]).block.start,4);
  assert.equal(adjacentBlock(s,s.clips[3]).prev.linkId,'duo');
  const {cuts} = modelCuts(s);
  assert.equal(cuts.length,2);
  const signal = new AbortController().signal;
  const live = await livePayload(livePlan(s,540,960),signal);
  const movie = await compositionPayload(compositionPlan(s,1080,1920,30),signal);
  for (const visual of [live.visual,movie.composition.visual]) {
    const entering = visual.filter(v=>v.cutAt===4);
    assert.equal(entering.length,2);
    assert.ok(entering.every(v=>v.transition==='slideLeft'));
    assert.deepEqual(entering.map(v=>Number(v.overlap.toFixed(3))),[0.6,0.4]);
    assert.equal(visual.find(v=>v.cutAt===8).transition,'fade');
  }
  assert.equal(live.audio[0].file,'proxy.mp4');
  assert.equal(movie.audio[0].file,'v.mov');
  const timing = ({file,...rest})=>rest;
  assert.deepEqual(live.audio.map(timing),movie.audio.map(timing));
  assert.equal(live.length,20);
  assert.equal(JSON.stringify(s),before);
});

test('Raccord suspendu dans le vide, réactivé une fois les blocs recollés', () => {
  const s = fixture();
  s.clips[0].out = 3;
  assert.equal(modelCuts(s).cuts.length,1);
  assert.equal(adjacentBlock(s,s.clips[2]),undefined);
  s.clips[0].out = 4;
  assert.equal(modelCuts(s).cuts.length,2);
});

test('Les calques décalés du catalogue gardent leurs bornes en entrée de modèle', () => {
  for (const model of MONTAGES) for (const ratio of [9/16,1,16/9,4/5]) {
    const cut = {at:4,d:2,type:'fade'};
    for (const l of layersOf(model,ratio)) {
      const item = {start:4+l.t0,end:4+l.t1};
      modelTiming(item,cut);
      assert.ok(item.end>item.start,model.name);
      const first = item.start-(item.overlap||0);
      assert.ok(Math.abs(modelTime(cut,first)-4-l.t0)<1e-6,model.name);
      assert.ok(Math.abs(modelTime(cut,item.end)-4-l.t1)<1e-6,model.name);
    }
  }
});
