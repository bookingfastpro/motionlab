// Préparer les affiches au build. Aucun montage ni décodage vidéo dans la grille.
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs'
import CanvasKitInit from 'canvaskit-wasm'
import {JsiSkApi} from './node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'
import {render} from './art.mjs'
import {MONTAGES,layersOf,drawMontage,drawPlaceholder} from '../src/montages.js'
const K=JsiSkApi(await CanvasKitInit())
const faces=new Map([['Montserrat',K.Typeface.MakeFreeTypeFaceFromData(K.Data.fromBytes(new Uint8Array(readFileSync('generated/montserrat.ttf'))))]])
const table=[]
const w=216,h=320
function raster(width,height,fn){
  const bytes=render(K,faces,width,height,fn)
  const data=K.Data.fromBytes(bytes)
  const img=K.Image.MakeImageFromEncoded(data)
  data.dispose()
  return {img,width,height}
}
const slots=Array.from({length:6},(_,i)=>raster(320,320,(g,w,h)=>drawPlaceholder(g,i,w,h)))
for(const model of MONTAGES){
  const layers=layersOf(model,w/h)
  const decos=new Map()
  const file='montage-'+model.id+'.png'
  const bytes=render(K,faces,w,h,(g)=>{
    drawMontage(g,layers,model.dur*.44,w,h,i=>slots[i%slots.length],l=>{
      if(!decos.has(l))decos.set(l,raster(Math.round(w*l.wide),h,l.fn))
      return decos.get(l)
    })
  })
  for(const d of decos.values())d.img.dispose()
  writeFileSync('generated/'+file,bytes)
  table.push(JSON.stringify(model.id)+":require('./"+file+"')")
}
for(const s of slots)s.img.dispose()
appendFileSync('generated/library.js','export const posters={'+table.join(',')+'}\n')
console.log(table.length+' affiches de modèles')
