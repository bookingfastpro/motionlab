import test from 'node:test';
import assert from 'node:assert/strict';
import { iosExport } from '../src/iosExport.js';
import { compositionPlan, mergeFrames, gradeCube } from '../src/movieComposition.js';
import { FILTERS } from '../src/filters.js';
import { TRANSITIONS } from '../src/transitions.js';

const opt={width:1080,height:1920,fps:30,bitrate:12000000};
const clip={track:'v',mediaId:'m',start:0,in:0,out:8,speed:1,volume:1,opacity:1,scale:1,x:0,y:0};
function project() {
  return {clips:[{...clip}],tracks:[{id:'v',kind:'video'},{id:'a',kind:'audio'}],background:'#000000',
    media:[{id:'m',type:'video',file:'rush.mov',native:true,width:2160,height:3840,proxyFile:'proxy.mp4'}]};
}
function setup() {
  const calls=[], patches=[];
  let releases=0;
  const io={
    workspace:async()=>({path:'test',release:async()=>{releases++},original:async()=>'source-1.mov',cube:async()=>'grade-1.lut'}),
    encode:async p=>{calls.push(p);return {uri:'file:///test.mp4'}},
    effects:async ranges=>patches.push(...ranges),status:()=>{},mix:async()=>assert.fail('mixage non prévu'),
  };
  return {io,calls,patches,releases:()=>releases,run:(s,signal=new AbortController().signal)=>iosExport(s,opt,signal,io)};
}

test('iOS : l’original simple reste éligible à la copie directe, sans calques',async()=>{
  const t=setup();
  await t.run(project());
  assert.equal(t.calls[0].video[0].file,'rush.mov');
  assert.equal(t.calls[0].allowCopy,true);
  assert.equal(t.releases(),0);
});
test('iOS : si le montage simple échoue, deuxième tentative native, sans export web',async()=>{
  const t=setup(), encode=t.io.encode;
  let attempt=0;
  t.io.encode=async p=>{if(!attempt++) throw Error('source refusée');return encode(p)};
  const result=await t.run(project());
  assert.equal(result.engine,'ios-composition');
  assert.equal(t.calls[0].composition.visual[0].file,'rush.mov');
  assert.equal(t.releases(),1);
});
test('iOS : signaler une erreur native définitive et nettoyer les fichiers',async()=>{
  const t=setup();
  t.io.encode=async()=>{throw Error('Espace insuffisant')};
  const s=project();s.clips[0].color={temperature:20};
  await assert.rejects(t.run(s),/Export iOS · Espace insuffisant/);
  assert.equal(t.releases(),1);
});
test('iOS : rush web, photo et piste musicale longue sans proxies ni perte de durée',async()=>{
  const t=setup(), s=project();
  Object.assign(s.media[0],{native:false,file:null,url:'blob:original'});
  s.media.push({id:'s',type:'audio',native:true,file:'song.mp3'});
  s.clips.push({...clip,track:'a',mediaId:'s',out:175});
  await t.run(s);
  assert.equal(t.calls[0].composition.length,175);
  assert.equal(t.calls[0].composition.visual[0].file,'source-1.mov');
  assert.equal(t.calls[0].audio[1].file,'song.mp3');
  assert.equal(s.media[0].file,null);
  Object.assign(s.media[0],{native:true,file:'image.jpg',type:'image',hasAudio:false});
  await t.run(s);
  assert.equal(t.calls[1].composition.visual[0].imageFile,'image.jpg');
  assert.deepEqual(t.patches,[]);
});
test('iOS : tous les filtres, masques et corrections colorimétriques utilisent Metal',async()=>{
  for (const {id} of FILTERS) {
    const s=project();
    Object.assign(s.clips[0],{filter:{id,amount:100},mask:'circle',blend:'screen',bgFill:'blur'});
    const p=compositionPlan(s,1080,1920,30,true);
    assert.deepEqual(p.patches,[],id);
    assert.equal(p.layers[0].item.blurFill,true);
  }
  const bytes=await gradeCube({chroma:{on:true,color:'#00ff00'}}).arrayBuffer();
  const colors=new Float32Array(bytes);
  assert.equal(colors.length,32**3*4);
  assert.equal(colors[4*31*32+3],0);
  assert.equal(colors[4*31+3],1);
});
test('iOS : une transition spéciale n’impose jamais le traitement du rush complet',async()=>{
  for(const type of Object.keys(TRANSITIONS)){
    const s=project();
    s.clips.push({...clip,start:8,trans:{type,dur:.5}});
    const t=setup();
    await t.run(s);
    assert.equal(t.calls[0].fps,30);
    assert.equal(t.calls[0].video.length,type==='none'?2:0,type);
    if(t.patches.length)assert.deepEqual(t.patches,[[225,240]],type);
    if(['fade','coverLeft','spin','slideUp','zoomOut','wipeDiag'].includes(type))assert.deepEqual(t.patches,[],type);
  }
  assert.deepEqual(mergeFrames([[1,2],[0,1.3],[2.5,4]],30,3),[[0,60],[75,90]]);
});
test('iOS : stabilisation et flou dynamique transmis au compositeur',async()=>{
  const t=setup(), s=project();
  Object.assign(s.clips[0],{animIn:{type:'blur',dur:1},stab:{samples:[{t:0,dx:.1,dy:0,da:.02}]}});
  await t.run(s);
  assert.deepEqual(t.patches,[]);
  const a=t.calls[0].composition.visual[0].adjustments;
  assert.equal(a.length,240);
  assert.equal(a[0][0],30);
  assert.equal(a.at(-1)[0],0);
  assert.equal(a.at(-1)[1],.1);
});
test('iOS : une annulation pendant les effets empêche l’encodage',async()=>{
  const t=setup(), s=project(), ctrl=new AbortController();
  t.io.effects=async()=>ctrl.abort();
  s.clips[0].removeBg=true;
  await assert.rejects(t.run(s,ctrl.signal),{name:'AbortError'});
  assert.equal(t.calls.length,0);
  assert.equal(t.releases(),1);
});
test('iOS : fondus et vitesses ne déclenchent pas le mélange intégral en WAV',async()=>{
  const t=setup(), s=project();
  Object.assign(s.clips[0],{speed:1.25,fadeIn:.25,fadeOut:.4});
  await t.run(s);
  assert.equal(t.calls[0].audio[0].speed,1.25);
  assert.equal(t.calls[0].audio[0].fadeOut,.4);
  assert.equal(t.calls[0].mix,false);
});
test('iOS : réutiliser la table de couleur pour toutes les coupes d’un même rush',async()=>{
  const t=setup(), s=project();
  s.clips[0].filter={id:'duojaune',amount:100};
  s.clips.push({...s.clips[0],start:8});
  let count=0;
  const original=t.io.workspace;
  t.io.workspace=async()=>({...await original(),cube:async()=> 'grade-'+(++count)+'.lut'});
  await t.run(s);
  assert.equal(count,1);
  assert.deepEqual(t.calls[0].composition.visual.map(l=>l.cube),['grade-1.lut','grade-1.lut']);
});
