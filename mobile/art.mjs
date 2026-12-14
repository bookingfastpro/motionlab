import {TEXT_TEMPLATES,CAPTION_TEMPLATES,drawText} from '../src/text.js'
import {elements} from '../src/elements.js'
import {widgets} from '../src/widgets.js'
import {editorial} from '../src/editorial.js'
import {accents} from '../src/accents.js'
import {painter} from './paint.js'
export const collection={'Texte':TEXT_TEMPLATES,'Éléments':[...elements,...widgets,...editorial,...accents],'Sous-titres':CAPTION_TEMPLATES}
export function render(K,faces,width,height,draw){
  const surface=K.Surface.Make(width,height)
  if(!surface)throw Error('Mémoire insuffisante pour ce calque')
  const canvas=surface.getCanvas()
  canvas.clear(K.Color('transparent'))
  const g=painter(K,canvas,faces)
  try{
    draw(g,width,height,surface)
    surface.flush()
    const img=surface.makeImageSnapshot()
    try{return img.encodeToBytes()}finally{img.dispose()}
  }finally{g.dispose();surface.dispose()}
}
export const artwork=(K,faces,w,h,c,t)=>render(K,faces,w,h,g=>drawText(g,{...c,x:0,y:0,scale:1,opacity:1,rot:0},t,w,h))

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
