import test from 'node:test';
import assert from 'node:assert/strict';
import {ffmpegArgs,validatePlan} from '../scripts/desktopExport.mjs';
import {directClip} from '../src/desktopExport.js';

const plan={width:3840,height:2160,frames:60,fps:60,bitrate:81000000,start:0,direct:true,crop:[3840,2160,0,0]};
test('NVENC • source 4K60, LUT, durée exacte et son AAC',()=>{
  const args=ffmpegArgs(plan,true,true);
  for(const [key,val] of [['-c:v','hevc_nvenc'],['-b:v','81000000'],['-c:a','aac'],['-t','1'],['-tag:v','hvc1']])
    assert.equal(args[args.indexOf(key)+1],val);
  assert.match(args[args.indexOf('-vf')+1],/fps=60,.*lut3d=file=look.cube:interp=tetrahedral/);
});
test('NVENC • composition image par image sans son ni double LUT',()=>{
  const args=ffmpegArgs({...plan,direct:false},false,false);
  assert.ok(args.includes('pipe:0') && args.includes('-an'));
  assert.equal(args[args.indexOf('-framerate')+1],'60');
  assert.ok(!args.join(' ').includes('lut3d'));
});
test('NVENC • les dimensions et paramètres sont bornés',()=>{
  for(const patch of [{width:4097},{height:1},{fps:45},{bitrate:1},{frames:0},{start:-1},{crop:[1,2,3,'invalid']}])
    assert.throws(()=>validatePlan({...plan,...patch}));
  validatePlan({...plan,width:2160,height:3840});
});
test('NVENC • zoom fixe accepté, montage et animations conservés par le compositeur',()=>{
  const video={start:0,in:1,out:3,scale:2,speed:1,x:0,y:0,opacity:1};
  const media={name:'rush.mp4',url:'blob:test',width:3840,height:2160};
  const select=(clip,...extra)=>directClip([clip,...extra],()=>media,c=>c.kind||'video',3840,2160,2);
  assert.deepEqual(select(video,{kind:'audio'}).crop,[1920,1080,960,540]);
  assert.equal(select(video,{kind:'text'}),null);
  assert.equal(select(video,video),null);
  for(const patch of [{scale:.8},{keys:{}},{filter:{id:'test'}},{rot:3},{trans:{}},{x:1}])
    assert.equal(select({...video,...patch}),null);
});
