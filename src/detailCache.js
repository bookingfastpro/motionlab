// Une tâche de fond à la fois. Les URL restent privées à la session et ne
// passent jamais dans les données du projet ni dans le moteur d'export.
const records=new Map();
let active,timer;
function key(c,m){
  const q=c.quality;
  if(!(q?.enhance||q?.denoise)||c.audioOnly||m?.type!=='video'||!m.url?.startsWith('blob:'))return '';
  return JSON.stringify([m.url,c.in,c.out,q]);
}
export function detailFor(c,m){
  const entry=records.get(c.id);
  return entry&&entry.key===key(c,m)?entry:null;
}
export function invalidateDetail(entry){
  if(entry.url)URL.revokeObjectURL(entry.url);
  entry.url=null;entry.failed=true;
}
export function prepareDetails(clips,mediaOf,notify){
  if(typeof VideoEncoder==='undefined'||typeof VideoDecoder==='undefined'||typeof OffscreenCanvas==='undefined')return;
  const live=new Set();
  for(const c of clips){
    if(!c.quality)continue;
    const m=mediaOf(c),id=key(c,m);
    if(!id)continue;
    live.add(c.id);
    const old=records.get(c.id);
    if(old?.key===id)continue;
    if(old)drop(old);
    records.set(c.id,{key:id,clipId:c.id,progress:0,src:m.url,start:c.in,end:c.out,
      quality:structuredClone(c.quality),fps:Math.min(120,Math.max(1,m.fps||60))});
  }
  for(const [id,entry] of records)if(!live.has(id))drop(entry);
  clearTimeout(timer);
  if(!active&&records.size)timer=setTimeout(()=>next(notify),450);
}
function drop(entry){
  if(active===entry){entry.worker?.terminate();entry.controller?.abort();active=null;}
  if(entry.url)URL.revokeObjectURL(entry.url);
  records.delete(entry.clipId);
}
async function next(notify){
  if(active)return;
  const job=[...records.values()].find(e=>!e.url&&!e.failed);
  if(!job)return;
  active=job;
  function finish(buffer,error){
    if(active!==job)return;
    job.worker?.terminate();job.worker=null;active=null;
    if(error){job.failed=true;console.warn('Pré-rendu vidéo',error);}
    else job.url=URL.createObjectURL(new Blob([buffer],{type:'video/mp4'}));
    notify(true);
    next(notify);
  }
  try{
    const {src,start,end,quality,fps}=job;
    job.controller=new AbortController();
    const blob=await (await fetch(src,{signal:job.controller.signal})).blob();
    if(active!==job)return;
    const worker=job.worker=new Worker(new URL('./detail-worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
      if(data.progress!=null){job.progress=data.progress;notify(false);}
      else finish(data.buffer,data.error);
    };
    worker.onerror=e=>finish(null,e.message||'Traitement indisponible');
    worker.postMessage({blob,start,end,quality,fps});
  }catch(error){finish(null,error);}
}
