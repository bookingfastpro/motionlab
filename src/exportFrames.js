// Une lecture séquentielle par clip visible. L'image courante et la suivante
// suffisent aussi pour les sources à cadence variable, ralentis et raccords.
// Part de l'image suivante à fondre dans l'image courante. Pendant un raccord,
// le plan entrant avance à demi-vitesse : sans ce fondu, un rush à 60 i/s
// ne donnerait que 30 images différentes par seconde dans un export à 60 i/s.
export function mixAt(t,current,next){
  const span=next-current;
  // Une pause d'un enregistrement d'écran n'est pas un mouvement à interpoler.
  if(!(span>0&&span<=.12))return 0;
  const part=(t-current)/span;
  return part>.04&&part<.96?part:0;
}

export async function openFrames(url,start,end,signal){
  const {Input,UrlSource,ALL_FORMATS,VideoSampleSink}=await import('mediabunny');
  signal?.throwIfAborted();
  const input=new Input({source:new UrlSource(url,{maxCacheSize:16*1024*1024,getRetryDelay:()=>null}),formats:ALL_FORMATS});
  let iterator,current,next,frame,mixed,board,closed=false;
  function close(){
    if(closed)return;
    closed=true;
    signal?.removeEventListener('abort',close);
    current?.close();next?.close();frame?.close();mixed?.close();
    if(board)board.width=board.height=0;
    iterator?.return()?.catch(()=>{});
    input.dispose();
  }
  // Le fondu et la rotation des vidéos de téléphone passent par une même surface.
  function paint(time,part=0){
    const w=current.displayWidth,h=current.displayHeight;
    board??=new OffscreenCanvas(w,h);
    if(board.width!==w||board.height!==h){board.width=w;board.height=h;}
    const g=board.getContext('2d');
    g.globalAlpha=1;
    current.draw(g,0,0,w,h);
    if(part){g.globalAlpha=part;next.draw(g,0,0,w,h);}
    return new VideoFrame(board,{timestamp:Math.round(time*1e6)});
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
    if(!current)throw Error('Décodage par le lecteur');
    next=await read();
    return {close,async at(t,smooth=false){
      if(t<current.timestamp-.002)throw Error('Recherche arrière');
      while(next&&next.timestamp<=t+.000002){
        current.close();frame?.close();frame=null;
        current=next;next=undefined;next=await read();
      }
      if(!next&&t>current.timestamp+current.duration+.1)throw Error('Source incomplète');
      mixed?.close();mixed=null;
      const part=smooth&&next?mixAt(t,current.timestamp,next.timestamp):0;
      if(part)return mixed=paint(t,part);
      return frame??=current.rotation||current.flip?paint(current.timestamp):current.toVideoFrame();
    }};
  }catch(error){close();throw error;}
}
