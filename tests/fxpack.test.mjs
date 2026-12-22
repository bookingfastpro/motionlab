import test from 'node:test';
import assert from 'node:assert/strict';
import {movements,motionPose} from '../src/movements.js';
import {accents,accentIntro} from '../src/accents.js';
import {drawText} from '../src/text.js';
import {animFx} from '../src/effects.js';
import {livePlan,livePayload} from '../src/liveplan.js';
import {compositionPlan,compositionPayload,titleLayer} from '../src/movieComposition.js';
import {exportPlan} from '../src/exportPlan.js';
import {state,placePhotos,undo,redo} from '../src/state.js';

const clip={id:'a',track:'V1',mediaId:'v',start:0,in:0,out:2,speed:1,scale:1,x:0,y:0,volume:0,opacity:1};
test('96 trajectoires distinctes, intensité nulle neutre et valeurs bornées',()=>{
  const signatures=new Set();
  for(const m of movements){
    const sample=[0,.1,.4,.7,1.3,1.8,2].map(t=>motionPose(m,t,2));
    signatures.add(JSON.stringify(sample));
    for(const rate of [.5,1,2.5])for(const amount of [0,.5,1,1.5]){
      const c={...clip,motion:{id:m.id,amount,rate}};
      for(let f=0;f<=120;f++){
        const pose=animFx(c,f/60);
        assert.ok(Object.values(pose).every(Number.isFinite));
        assert.ok(pose.alpha>=0 && pose.alpha<=1 && pose.scale>0,m.id);
        if(!amount)assert.ok(pose.scale===1&&pose.sx===1&&pose.sy===1&&pose.alpha===1&&!pose.rot&&!pose.dx&&!pose.dy);
      }
    }
  }
  assert.equal(signatures.size,96);
});
test('Mêmes poses transmises à la lecture et à la composition iOS',async()=>{
  const media=[{id:'v',native:true,file:'a.mp4',proxyFile:'a.preview.mp4',previewUrl:'test',type:'video',width:1080,height:1920,duration:2,fps:30}];
  const signal=new AbortController().signal;
  for(const m of movements){
    const project={clips:[{...clip,motion:{id:m.id}}],media,background:'#000000',tracks:[{id:'V1',kind:'video'}]};
    assert.equal(exportPlan(project),null);
    const plan=livePlan(project,540,960);
    const live=await livePayload(plan,signal);
    const movie=await compositionPayload(compositionPlan(project,540,960,plan.fps),signal);
    assert.equal(live.visual[0].poses.length,2*plan.fps);
    assert.deepEqual(live.visual[0].poses,movie.composition.visual[0].poses,m.id);
  }
});
test('16 calques classiques et 100 superpositions animées distinctes',()=>{
  const shapes=new Set();
  for(const effect of accents){
    const c={...clip,...effect.clip,text:effect.name,style:effect.style};
    assert.equal(titleLayer(c,0,60).intro,effect.overlay?3:accentIntro);
    const sample=t=>{
      const ops=[];
      let depth=0;
      const g=new Proxy({globalAlpha:1,save(){depth++;},restore(){depth--;},createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
        {set(o,k,v){ops.push([k,v]);o[k]=v;return true;},get(o,k){return k in o?o[k]:(...args)=>{assert.ok(args.every(Number.isFinite));ops.push([k,...args]);};}});
      const box=drawText(g,c,t,540,960);
      assert.ok(box.w>0 && box.h>0 && !depth);
      return JSON.stringify(ops);
    };
    shapes.add(sample(.32));
    assert.notEqual(sample(.2),sample(.75),effect.name);
    if(effect.overlay)assert.notEqual(sample(1.48),sample(2),effect.name);
    else assert.equal(sample(1.48),sample(2));
  }
  assert.equal(shapes.size,116);
});
test('Insertion de plusieurs photos dans l’ordre au-dessus de la vidéo, puis annulation groupée',()=>{
  state.media=[{id:'v',type:'video'},{id:'a',type:'image'},{id:'b',type:'image'}];
  state.clips=[clip];
  const photos=placePhotos(['b','v','a'],.5,true);
  assert.deepEqual(photos.map(c=>[c.mediaId,c.start,c.scale]),[['b',.5,.55],['a',4.5,.55]]);
  assert.ok(photos.every(c=>c.track==='V2'));
  assert.equal(state.selectedId,photos[0].id);
  undo();assert.deepEqual(state.clips,[clip]);
  redo();assert.equal(state.clips.length,3);
});
