import {Input,BlobSource,ALL_FORMATS,VideoSampleSink} from 'mediabunny';
import {Muxer,ArrayBufferTarget} from 'mp4-muxer';
import {colorOf,cssFilter,postProcess} from './effects.js';

// Le fichier ne contient que les pixels corrigés. Son, titres, transformations
// et raccords restent pilotés par la timeline originale.
self.onmessage=async({data:{blob,start,end,quality,fps}})=>{
  let input,encoder,error;
  try{
    input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
    const track=await input.getPrimaryVideoTrack();
    const w=await track.getDisplayWidth(),h=await track.getDisplayHeight();
    const factor=Math.min(1,1920/Math.max(w,h));
    const width=Math.max(2,2*Math.round(w*factor/2)),height=Math.max(2,2*Math.round(h*factor/2));
    const canvas=new OffscreenCanvas(width,height);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const clip={quality,id:'preview'};
    const filter=cssFilter(colorOf(clip),0,Math.min(width,height));
    const target=new ArrayBufferTarget();
    const mux=new Muxer({target,video:{codec:'avc',width,height},fastStart:'in-memory'});
    const cfg={codec:'avc1.640034',width,height,framerate:fps,bitrate:Math.round(Math.min(24000000,Math.max(3000000,width*height*fps*.16))),latencyMode:'realtime'};
    encoder=new VideoEncoder({output:(chunk,meta)=>mux.addVideoChunk(chunk,meta),error:e=>{error=e;}});
    encoder.configure(cfg);
    const sink=new VideoSampleSink(track);
    let count=0,last=-1,percent=-1;
    function push(timestamp,duration,keyFrame){
      const out=new VideoFrame(canvas,{timestamp,duration:Math.max(1,duration)});
      try{encoder.encode(out,{keyFrame});}finally{out.close();}
    }
    for await(const sample of sink.samples(Math.max(0,start-.25),end)){
      try{
        if(error)throw error;
        if(sample.timestamp+sample.duration<=start||sample.timestamp>=end)continue;
        const time=Math.max(start,sample.timestamp),stamp=Math.round(time*1e6);
        if(stamp<=last)continue;
        ctx.filter=filter;sample.draw(ctx,0,0,width,height);ctx.filter='none';
        postProcess(ctx,width,height,clip,time);
        // Une seule image tenue avant le point d'entrée conserve l'horloge
        // source, sans décoder ou traiter toute la partie coupée.
        if(!count&&stamp>0)push(0,stamp,true);
        push(stamp,Math.round((sample.timestamp+sample.duration-time)*1e6),count%5===0);
        last=stamp;count++;
        if(encoder.encodeQueueSize>=6)await encoder.flush();
        const p=Math.floor(99*(time-start)/(end-start));
        if(p>percent){percent=p;self.postMessage({progress:p});}
      }finally{sample.close();}
    }
    await encoder.flush();
    if(error||!count)throw error||Error('Extrait vide');
    mux.finalize();
    self.postMessage({buffer:target.buffer},[target.buffer]);
  }catch(e){self.postMessage({error:e.message});}
  finally{if(encoder?.state==='configured')encoder.close();input?.dispose();}
};
