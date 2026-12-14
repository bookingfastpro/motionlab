import {drawMontage,drawPlaceholder,layersOf} from '../src/montages.js'
import {painter} from './paint.js'

// Les emplacements et les décors sont communs à toutes les images du modèle.
export function scene(K,faces,model,width,height){
  const layers=layersOf(model,width/height), cache=new Map()
  function raster(key,w,h,draw){
    if(cache.has(key))return cache.get(key)
    const surface=K.Surface.Make(w,h)
    if(!surface)throw Error('Mémoire insuffisante')
    const canvas=surface.getCanvas(),g=painter(K,canvas,faces)
    try{
      canvas.clear(K.Color('transparent'))
      draw(g,w,h)
      surface.flush()
      const entry={img:surface.makeImageSnapshot(),width:w,height:h}
      cache.set(key,entry)
      return entry
    }finally{g.dispose();surface.dispose()}
  }
  function frame(t,side=width){
    const recorder=K.PictureRecorder()
    const canvas=recorder.beginRecording(K.XYWHRect(0,0,side,side*height/width))
    const g=painter(K,canvas,faces)
    try{
      canvas.scale(side/width,side/width)
      drawMontage(g,layers,t,width,height,
        i=>raster(i,320,320,(g,w,h)=>drawPlaceholder(g,i%6,w,h)),
        l=>raster(l,Math.round(width*l.wide),height,l.fn))
      return recorder.finishRecordingAsPicture()
    }finally{g.dispose();recorder.dispose()}
  }
  return {frame,dispose(){for(const item of cache.values())item.img.dispose();cache.clear()}}
}
