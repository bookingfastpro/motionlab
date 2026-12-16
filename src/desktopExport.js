import { lutCube } from './luts.js';
import { firstFrameAt } from './frameTiming.js';

async function request(path,body,signal) {
  const response=await fetch('/__motionlab_nvenc/'+path,{
    method:'POST',headers:{'X-MotionLab':'desktop'},mode:'same-origin',body,signal
  });
  if(!response.ok) {
    const data=await response.json().catch(()=>({}));
    throw Error(data.error || 'Le moteur NVENC local ne répond pas.');
  }
  return response;
}

export async function desktopAvailable() {
  if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname) || location.protocol!=='http:')return false;
  try {return (await (await request('probe',null,AbortSignal.timeout(14000))).json()).available===true;}
  catch {return false;}
}

// Seuls les plans dont le rendu est intégralement reproductible par FFmpeg
// passent par la voie directe. Tout autre montage garde le compositeur de MotionLab.
const plain=new Set('id mediaId track start in out speed volume scale x y rot opacity lut fit'.split(' '));
export function directClip(clips,mediaOf,clipType,width,height,duration) {
  const visuals=clips.filter(c=>clipType(c)!=='audio');
  if(visuals.length!==1)return null;
  const c=visuals[0], m=mediaOf(c);
  if(!m || clipType(c)!=='video' || !m.url?.startsWith('blob:') || !/\.(mp4|mov|m4v)$/i.test(m.name) ||
    !m.width || !m.height ||
    c.start!==0 || c.speed!==1 || c.opacity!==1 || c.rot ||
    Math.abs(c.out-c.in-duration)>1e-6 || Object.keys(c).some(k=>!plain.has(k) && c[k]!=null))return null;
  const scale=(c.fit==='cover'?Math.max:Math.min)(width/m.width,height/m.height)*c.scale;
  const w=width/scale, h=height/scale;
  const x=(m.width-w)/2-c.x*w, y=(m.height-h)/2-c.y*h;
  if(!(x>=-1e-5 && y>=-1e-5 && x+w<=m.width+1e-5 && y+h<=m.height+1e-5 && w>=2 && h>=2))return null;
  const crop=[w,h,x,y].map(Math.round);
  return {url:m.url,start:c.in,lut:c.lut,crop};
}

export async function desktopEncode({width,height,fps,bitrate,duration,source,signal,mix,render,progress,save}) {
  const frames=Math.max(1,firstFrameAt(duration,fps));
  const plan={width,height,fps,bitrate,frames,direct:!!source,start:source?.start??0,crop:source?.crop};
  const {id}=await (await request('start',JSON.stringify(plan),signal)).json();
  const post=(action,body)=>request(action+'/'+id,body,signal);
  try {
    const wav=await mix();
    signal.throwIfAborted();
    if(wav)await post('audio',wav);
    if(source){
      progress(.045,'Lecture du rush original');
      const original=await fetch(source.url,{signal});
      if(!original.ok)throw Error('Rush original indisponible.');
      await post('source',await original.blob());
      const cube=source.lut && lutCube(source.lut);
      if(cube)await post('lut',cube);
    }
    await post('encode');
    const start=performance.now();
    if(!source){
      for(let i=0;i<frames;i++){
        signal.throwIfAborted();
        const pixels=await render(i/fps);
        await post('frame',pixels);
        progress(.06+.86*(i+1)/frames,'Composition et encodage NVENC');
      }
    }
    let previous=-1, lastUpdate=start;
    for(;;){
      const state=await (await post('status')).json();
      if(state.done)break;
      if(state.frame!==previous){previous=state.frame;lastUpdate=performance.now();}
      if(performance.now()-lastUpdate>120000)throw Error('Le moteur NVIDIA ne répond plus.');
      if(source)progress(.06+.86*Math.min(1,state.frame/frames),'Encodage NVENC');
      else progress(.93,'Finalisation du MP4');
      await new Promise(resolve=>setTimeout(resolve,200));
    }
    progress(.95,'Récupération du MP4');
    return await save(await post('result'));
  } finally {
    await request('cancel/'+id,null,AbortSignal.timeout(10000)).catch(()=>{});
  }
}
