import {mobileLook} from './look.mjs'

const channels=['brightness','contrast','saturation','hue','sepia','blur']
function paint(item,clip){
  const grade=mobileLook(clip)
  for(const key of channels)item[key]=grade[key]
  item.grade={...grade,chroma:clip.chroma?.on?clip.chroma:undefined}
}
// Préparer seulement la plage source utile, indépendamment du montage.
// Les positions, raccords et pistes son continuent de vivre dans le plan.
export function detailPlan(item,clip,media,fps){
  const {enhance=0,denoise=0}=clip?.quality||{}
  if(!(enhance||denoise)||media?.type!=='video'||item.retime||!media.file)return null
  const factor=Math.min(1,1920/Math.max(media.width,media.height))
  const width=2*Math.round(media.width*factor/2),height=2*Math.round(media.height*factor/2)
  const length=clip.out-clip.in
  if(!width||!height||length<=0)return null
  const key=JSON.stringify(['detail-v1',media.file,clip.in,clip.out,width,height,fps,enhance,denoise])
  const rect=[-width/2,-height/2,width,height]
  const layer={file:media.file,start:0,end:length,from:clip.in,to:clip.out,speed:1,
    poses:[[1,width/2,height/2,0,1,1,...rect,0,...rect]]}
  paint(layer,{quality:{enhance,denoise}})
  const plan={width,height,fps,length,bitrate:fps>=50?16000000:10000000,
    background:'#000000',audio:[],visual:[layer]}
  return {key,plan}
}
export function useDetail(item,clip,file){
  const next={...item,file,from:0,to:clip.out-clip.in,sourceDuration:clip.out-clip.in}
  paint(next,{...clip,quality:{...clip.quality,enhance:0,denoise:0}})
  return next
}
