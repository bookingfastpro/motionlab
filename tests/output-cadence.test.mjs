import test from 'node:test';
import assert from 'node:assert/strict';
import { state } from '../src/state.js';
import { firstFrameAt, videoFrameTiming, layerFrames } from '../src/frameTiming.js';
import { modelTiming } from '../src/cut.js';
import { processPixels } from '../src/effects.js';

const rates = [24, 25, 30, 50, 60, 120];
test('Les LUT gardent les détails HD et 4K à la pause et à l’export', async()=>{
  globalThis.localStorage={getItem:()=>null};
  const {effectScale}=await import('../src/player.js');
  for(const [w,h] of [[1920,1080],[1080,1920],[3840,2160],[2160,3840]]){
    assert.equal(effectScale(w,h,w,h,w,h,false),1);
    assert.equal(effectScale(w,h,w,h,w,h,true)*Math.max(w,h),960);
    assert.equal(effectScale(w*8,h*8,w,h,w,h,false),1/8);
  }
});
test('Horodatages WebCodecs sans trou, sans chevauchement ni image en trop', () => {
  for (const fps of rates) {
    let end = 0;
    for (let i=0; i<fps*10; i++) {
      const { timestamp, duration } = videoFrameTiming(i, fps);
      assert.equal(timestamp, end);
      assert.equal(firstFrameAt(i/fps, fps), i);
      end += duration;
    }
    assert.equal(end, 10_000_000);
    assert.equal(firstFrameAt(.1+.2, fps), Math.ceil(.3*fps));
  }
});

test('Un calque court et décalé dans un modèle occupe chaque image du raccord', () => {
  assert.equal(layerFrames({start:.001,end:.002},120).at(0),.001);
  for (const fps of rates) {
    const item = { start: 4.113, end: 4.385 };
    modelTiming(item, { at:4, d:.6, type:'fade' });
    const grid = layerFrames(item,fps);
    assert.equal(grid.first,Math.ceil(3.626*fps));
    assert.equal(grid.first+grid.count,Math.ceil(4.17*fps));
    for (let i=1;i<grid.count;i++) {
      assert.ok(Math.abs((grid.at(i)-grid.at(i-1))*fps-.5)<1e-10);
    }
  }
});

test('Le grain varie à chaque image sur une source fixe', () => {
  for (const fps of rates) {
    const seen = new Set();
    for (let i=0;i<fps;i++) {
      const data = new Uint8ClampedArray(128).fill(127);
      processPixels({data,width:8,height:4},{color:{grain:80}},undefined,null,i/fps);
      seen.add(data.join());
    }
    assert.equal(seen.size,fps);
  }
});

test('Rendu web image par image : le calque entrant continue de bouger avant et après la coupe',async()=>{
  globalThis.localStorage={getItem:()=>null};
  const canvases=[];
  function canvas(){
    const calls=[];
    const ctx=new Proxy({globalAlpha:1},{
      get:(o,k)=>k in o?o[k]:(...args)=>{calls.push([k,...args]);}
    });
    const cv={getContext:()=>ctx,calls};
    canvases.push(cv);
    return cv;
  }
  globalThis.document={createElement:canvas};
  const player=await import('../src/player.js');
  const main=canvas();
  player.init(main);
  player.setExporting(true);
  const title={start:0,track:'v',text:'Titre',in:0,out:2,speed:1,
    style:{element:'accent-pulse',animSpeed:1,color:'#ffffff'}};
  state.tracks=[{id:'v',kind:'video'}];
  state.clips=[{...title,id:'a'},{...title,id:'b',start:2,trans:{type:'slideLeft',dur:1}}];
  for(const fps of rates){
    let previous=-1;
    const positions=new Set();
    for(let i=0;i<fps*2;i++){
      for(const cv of canvases)cv.calls.length=0;
      await player.renderAt(1+i/fps);
      const layer=i<fps?canvases[2]:main;
      const radius=layer.calls.find(([k])=>k==='arc')[3];
      assert.ok(radius>previous,`${fps} i/s, image ${i} : ${radius} après ${previous}`);
      previous=radius;
      if(i<fps)positions.add(main.calls.find(([k])=>k==='translate')[1]);
    }
    assert.equal(positions.size,fps);
  }

  // Le deuxième calque du modèle démarre pendant le raccord. Il doit rester
  // visible au passage de la coupe (t=2), même si son départ source est à 2,2.
  state.tracks.unshift({id:'overlay',kind:'video'});
  state.clips[1].linkId='duo';
  state.clips.push({...title,track:'overlay',id:'detail',linkId:'duo',start:2.2});
  player.refresh();
  main.calls.length=0;
  await player.renderAt(2);
  assert.equal(main.calls.filter(([k])=>k==='arc').length,8);
});
