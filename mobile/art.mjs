import {TEXT_TEMPLATES,CAPTION_TEMPLATES,drawText} from '../src/text.js'
import {elements} from '../src/elements.js'
import {widgets} from '../src/widgets.js'
import {editorial} from '../src/editorial.js'
import {accents} from '../src/accents.js'
import {painter} from './paint.js'
import {elementPose} from './elementOptions.mjs'
import {animFx} from '../src/effects.js'
import {stillTime} from './styling.mjs'
import {motionArt} from '../src/motionArt.js'
export const collection={'Texte':TEXT_TEMPLATES,'Éléments':[...motionArt,...elements,...widgets,...editorial,...accents],'Sous-titres':CAPTION_TEMPLATES}
function surfaceRenderer(K,faces,width,height){
  const surface=K.Surface.Make(width,height)
  if(!surface)throw Error('Mémoire insuffisante pour ce calque')
  const canvas=surface.getCanvas()
  const clear=K.Color('transparent')
  return {
    frame(draw){
      canvas.clear(clear)
      const g=painter(K,canvas,faces)
      canvas.save()
      try{
        draw(g,width,height,surface)
        surface.flush()
        const img=surface.makeImageSnapshot()
        try{return img.encodeToBytes()}finally{img.dispose()}
      }finally{canvas.restore();g.dispose()}
    },
    dispose(){surface.dispose()}
  }
}
export function render(K,faces,width,height,draw){
  const renderer=surfaceRenderer(K,faces,width,height)
  try{return renderer.frame(draw)}finally{renderer.dispose()}
}
// Garder une seule surface pleine résolution par séquence, sans garder ses images en mémoire.
export function artworkSequence(K,faces,w,h,c){
  const renderer=surfaceRenderer(K,faces,w,h)
  const centered={...c,x:0,y:0,scale:1,opacity:1,rot:0}
  return {frame:t=>renderer.frame(g=>drawText(g,centered,t,w,h)),dispose:renderer.dispose}
}
export const artwork=(K,faces,w,h,c,t)=>render(K,faces,w,h,g=>drawText(g,{...c,x:0,y:0,scale:1,opacity:1,rot:0},t,w,h))

// Brouillon vectoriel par-dessus l'image en pause. Aucun PNG à recréer
// entre deux frappes, ni de remontage des pistes audio et vidéo.
export function elementPicture(K,faces,w,h,c,time,elapsed){
  const recorder=K.PictureRecorder()
  const canvas=recorder.beginRecording(K.XYWHRect(0,0,w,h))
  const g=painter(K,canvas,faces)
  try{
    const pose=elementPose(c,elapsed==null?time:c.start+elapsed)
    const fx=elapsed==null?null:animFx(c,c.start+elapsed)
    g.translate(w*(.5+pose.x+(fx?.dx||0)),h*(.5+pose.y+(fx?.dy||0)))
    g.rotate((pose.rot+(fx?.rot||0))*Math.PI/180)
    const scale=pose.scale*(fx?.scale??1)
    // Même espace de tracé pour la vignette et le moniteur, notamment pour le relief.
    const unit=720/Math.min(w,h)
    g.scale(scale/unit*(fx?.sx??1),scale/unit*(fx?.sy??1))
    g.translate(-w*unit/2,-h*unit/2)
    const local=elapsed==null?stillTime(c,time):c.in+elapsed*c.speed
    if(fx?.blur)g.filter='blur('+(fx.blur*.72)+'px)'
    drawText(g,{...c,x:0,y:0,scale:1,opacity:pose.opacity*(fx?.alpha??1)},local,w*unit,h*unit)
    return recorder.finishRecordingAsPicture()
  }finally{g.dispose();recorder.dispose()}
}

// Agrandir uniquement la vignette du catalogue, sans modifier la taille du titre inséré.
export function titleSample(K,faces,c){
  const w=480,h=300
  return render(K,faces,w,h,(g,_,__,surface)=>{
    drawText(g,{...c,x:0,y:0,scale:1,opacity:1,rot:0},1.6,w,h)
    surface.flush()
    const img=surface.makeImageSnapshot(),paint=K.Paint()
    try{
      const data=img.readPixels(0,0,{width:w,height:h,colorType:4,alphaType:1})
      if(!data)return
      let left=w,top=h,right=0,bottom=0
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        if(data[(y*w+x)*4+3]<8)continue
        left=Math.min(left,x);right=Math.max(right,x)
        top=Math.min(top,y);bottom=Math.max(bottom,y)
      }
      if(right<=left||bottom<=top)return
      const dx=right-left+1,dy=bottom-top+1
      const k=Math.min(3,.91*w/dx,.88*h/dy)
      const canvas=surface.getCanvas()
      canvas.clear(K.Color('transparent'))
      canvas.drawImageRect(img,K.XYWHRect(0,0,w,h),K.XYWHRect((w-dx*k)/2-left*k,(h-dy*k)/2-top*k,w*k,h*k),paint)
    }finally{paint.dispose();img.dispose()}
  })
}
