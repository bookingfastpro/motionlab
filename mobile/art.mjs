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
    draw(g,width,height)
    surface.flush()
    const img=surface.makeImageSnapshot()
    try{return img.encodeToBytes()}finally{img.dispose()}
  }finally{g.dispose();surface.dispose()}
}
export const artwork=(K,faces,w,h,c,t)=>render(K,faces,w,h,g=>drawText(g,{...c,x:0,y:0,scale:1,opacity:1,rot:0},t,w,h))
