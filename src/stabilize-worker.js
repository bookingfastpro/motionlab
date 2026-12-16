import { Input, BlobSource, ALL_FORMATS, VideoSampleSink } from 'mediabunny';
import { analysisSize, cameraTracker, grayOf } from './stabilization.js';
import {sceneSize} from './sceneTracker.js';
import { subjectTracker } from './subjectTracker.js';

self.onmessage=async({data:{blob,start,end,box}})=>{
  let input;
  try {
    input=new Input({source:new BlobSource(blob),formats:ALL_FORMATS});
    const track=await input.getPrimaryVideoTrack();
    if(!track || !await track.canDecode())throw Error('Décodage indisponible');
    const scene=Array.isArray(box?.[0]);
    const [w,h]=(scene?sceneSize:analysisSize)(await track.getDisplayWidth(),await track.getDisplayHeight());
    const tracker=box?subjectTracker(w,h,box):cameraTracker(w,h);
    const g=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
    g.imageSmoothingQuality='high';
    const sink=new VideoSampleSink(track);
    let last=-Infinity,progress=-1;
    // Inclure l’image déjà visible si le clip commence entre deux images.
    for await(const frame of sink.samples(Math.max(0,start-.25),end)){
      try{
        const t=frame.timestamp;
        if(t+frame.duration<=start && t<start || t<=last)continue;
        if(box&&!scene&&t-last<.031)continue;
        frame.draw(g,0,0,w,h);
        tracker.push(box?Math.max(t,start):t,grayOf(g,w,h));
        if(tracker.lost)break;
        last=t;
        const percent=Math.max(0,Math.floor(100*(t-start)/(end-start)));
        if(percent>progress){progress=percent;self.postMessage({progress:percent/100});}
      }finally{frame.close();}
    }
    if(!box&&tracker.path.length<2)throw Error('Décodage incomplet');
    self.postMessage({path:tracker.path,w,h,exact:true});
  }catch(error){self.postMessage({error:error.message});}
  finally{input?.dispose();}
};
