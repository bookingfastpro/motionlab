import test from 'node:test';
import assert from 'node:assert/strict';
import {ffmpegArgs,validatePlan} from '../scripts/desktopExport.mjs';
import {directClip} from '../src/desktopExport.js';

const plan={width:3840,height:2160,frames:60,fps:60,bitrate:81000000,start:0,direct:true,crop:[3840,2160,0,0]};
test('NVENC • Vulkan applique la LUT en RVB avant les marges, sans second étalonnage',()=>{
  const args=ffmpegArgs({...plan,content:[1920,1080]},true,true,true);
  const filter=args[args.indexOf('-vf')+1];
  assert.ok(args.includes('vulkan=vk:NVIDIA'));
  assert.match(filter,/scale=1920:1080.*format=bgra,libplacebo=lut=look.cube:lut_type=normalized.*pad=3840:2160/);
  assert.ok(!filter.includes('lut3d='));
  assert.ok(!ffmpegArgs(plan,true,false,true).includes('-init_hw_device'));
  assert.throws(()=>validatePlan({...plan,content:[4000,2160]}));
  assert.throws(()=>validatePlan({...plan,content:[1920,'1080']}));
});
test('NVENC • un plan horizontal centré sur fond noir reste natif en portrait',()=>{
  const c={start:0,in:0,out:1,scale:1,speed:1,x:0,y:0,opacity:1,lut:{id:'nature-punch'}};
  const media={name:'rush.mp4',url:'blob:test',width:3840,height:2160};
  const pick=(clip,bg='#000000')=>directClip([clip],()=>media,()=>'video',2160,3840,1,bg);
  assert.deepEqual(pick(c).content,[2160,1216]);
  assert.equal(pick(c,'#ffffff'),null);
  assert.equal(pick({...c,x:.2}),null);
  assert.equal(pick({...c,rot:3}),null);
});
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
test('NVENC • nettoyage temporel et amélioration avant la LUT, profils non pris en charge exclus',()=>{
  const media={name:'rush.mp4',url:'blob:test',width:3840,height:2160};
  const clip={start:0,in:2,out:3,x:0,y:0,scale:1,speed:1,opacity:1,quality:{enhance:75,denoise:65}};
  const select=c=>directClip([c],()=>media,()=>'video',3840,2160,1);
  const source=select(clip);
  assert.deepEqual(source.detail,clip.quality);
  assert.equal(select({...clip,quality:{...clip.quality,auto:{on:true}}}),null);
  assert.equal(select({...clip,keys:[{t:0}]}),null);
  const args=ffmpegArgs({...plan,detail:source.detail},true,true);
  assert.match(args[args.indexOf('-vf')+1],/hqdn3d=.*lutyuv=.*unsharp=.*lut3d=/);
  for(const denoise of [101,-1,NaN,'5,scale=10:10']){
    assert.throws(()=>validatePlan({...plan,detail:{denoise,enhance:50}}));
  }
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
