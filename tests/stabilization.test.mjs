import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateMotion,cameraTracker,stabilizeTrajectory,stabAt,cropFor} from '../src/stabilization.js';

function image(w,h,x=0,y=0,a=0,subject=false,seed=12){
  const pixels=new Float32Array(w*h),c=Math.cos(a),s=Math.sin(a);
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++){
    const u=i-w/2-x,v=j-h/2-y;
    const px=u*c+v*s,py=v*c-u*s;
    const hash=Math.sin(Math.floor(px/5.5)*12.9898+Math.floor(py/7.1)*78.233+seed)*43758.5453;
    pixels[k++]=subject && i>w*.28 && i<w*.70 && j>h*.25 && j<h*.85
      ? 127+100*Math.sin(i*j) : 180*(hash-Math.floor(hash))+30;
  }
  return pixels;
}
test('Estimation robuste en paysage et portrait malgré un sujet indépendant',()=>{
  for(const [w,h] of [[384,216],[216,384]]){
    const m=estimateMotion(image(w,h),image(w,h,17,-12,.027,true),w,h);
    assert.ok(Math.abs(m.dx-17)<.5 && Math.abs(m.dy+12)<.5,JSON.stringify(m));
    assert.ok(Math.abs(m.da-.027)<.003,JSON.stringify(m));
  }
});
test('Secousses à 60 Hz, mouvement fixe et détection de coupe',()=>{
  const tracker=cameraTracker(384,216);
  for(let i=0;i<60;i++)tracker.push(i/60,image(384,216,i%2?7:-7,i%3?-5:5));
  tracker.push(1,image(384,216,0,0,0,false,44));
  tracker.push(1.02,image(384,216,0,0,0,false,44));
  const result=stabilizeTrajectory(tracker.path,384,216,'forte');
  assert.equal(result.samples.filter(p=>p.cut).length,1);
  const x=result.samples.slice(0,60).map((s,i)=>s.dx*384+(i%2?7:-7));
  const rms=Math.sqrt(x.slice(1).reduce((s,v,i)=>s+(v-x[i])**2,0)/59);
  assert.ok(rms<.6,String(rms));
  assert.equal(stabAt(result,.999),result.samples[59]);
  assert.equal(stabAt({...result,exact:true},.024),result.samples[1]);
});
test('Aucun zoom forcé sur un panoramique uniforme ou une caméra immobile',()=>{
  for(const speed of [0,1.3]){
    const path=Array.from({length:140},(_,i)=>({t:i/60,x:i*speed,y:0,a:0,scene:0}));
    const r=stabilizeTrajectory(path,384,216,'forte');
    assert.equal(r.zoom,1);
    assert.ok(r.samples.every(p=>Math.abs(p.dx)<1e-8));
  }
});
test('Les coins restent couverts même après une grosse secousse en portrait',()=>{
  const path=Array.from({length:80},(_,i)=>({t:i/30,x:i===44?80:0,y:0,a:i===44?.14:0,scene:0}));
  const r=stabilizeTrajectory(path,216,384,'normale');
  assert.ok(r.zoom<=1.22 && r.zoom>1.2);
  assert.ok(r.samples.every(p=>cropFor(p.dx,p.dy,p.da,216/384)<=r.zoom+1e-8));
});
