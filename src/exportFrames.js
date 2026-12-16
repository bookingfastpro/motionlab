// Une lecture séquentielle par clip visible. L'image courante et la suivante
// suffisent aussi pour les sources à cadence variable, ralentis et raccords.
export async function openFrames(url,start,end,signal){
  const {Input,UrlSource,ALL_FORMATS,VideoSampleSink}=await import('mediabunny');
  signal?.throwIfAborted();
  const input=new Input({source:new UrlSource(url,{maxCacheSize:16*1024*1024,getRetryDelay:()=>null}),formats:ALL_FORMATS});
  let iterator,current,next,frame,closed=false;
  function close(){
    if(closed)return;
    closed=true;
    signal?.removeEventListener('abort',close);
    current?.close();next?.close();frame?.close();
    iterator?.return()?.catch(()=>{});
    input.dispose();
  }
  async function read(){
    const {value}=await iterator.next();
    if(closed){value?.close();throw Error('Décodage interrompu');}
    return value;
  }
  try{
    signal?.addEventListener('abort',close,{once:true});
    const track=await input.getPrimaryVideoTrack();
    if(!track||!await track.canDecode())throw Error('Format non décodable');
    signal?.throwIfAborted();
    iterator=new VideoSampleSink(track).samples(Math.max(0,start-.25),end);
    current=await read();
    if(!current||current.rotation)throw Error('Décodage par le lecteur');
    next=await read();
    return {close,async at(t){
      if(t<current.timestamp-.002)throw Error('Recherche arrière');
      while(next&&next.timestamp<=t+.000002){
        current.close();frame?.close();frame=null;
        current=next;next=undefined;next=await read();
      }
      if(!next&&t>current.timestamp+current.duration+.1)throw Error('Source incomplète');
      return frame??=current.toVideoFrame();
    }};
  }catch(error){close();throw error;}
}
