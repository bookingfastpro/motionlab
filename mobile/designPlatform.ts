// Mode Image sur iPhone : le moteur de rendu partagé (src/design/render.js) dessine avec Skia
// grâce à l'adaptateur Canvas 2D de paint.js. Ce fichier fournit les surfaces, la mesure du texte,
// les filtres des photos (traitement au pixel partagé avec le web), le rendu écran et les exports.
import {Skia,AlphaType,ColorType,ImageFormat} from '@shopify/react-native-skia'
import {File,Paths} from 'expo-file-system'
import {painter} from './paint.js'
import {faces,font} from './graphics'
import {root} from './projects'
import {setPlatform,renderPage,drawLayer,drawBackground,buildPDFBytes,pdfPageSize} from '../src/design/render.js'
import {lookOf,processPixels,needsPixels} from '../src/effects.js'
import {cssLike,matrixOnly,lookMatrices,skiaMatrix} from '../src/design/pixels.js'
import {newId} from '../src/state.js'
import {recordError} from './safety'

export type Picture={img:any,width:number,height:number}
const K:any=Skia

function surface(w:number,h:number){
  const s=K.Surface.Make(Math.max(1,Math.round(w)),Math.max(1,Math.round(h)))
  if(!s)throw Error('Mémoire insuffisante pour cette image')
  return s
}
/** Surface temporaire au format attendu par render.js (fondus, déformations). */
function makeCanvas(w:number,h:number){
  const s=surface(w,h)
  let g:any,snap:any
  // render.js dessine entièrement la surface avant de la lire : une seule capture suffit
  return {width:Math.round(w),height:Math.round(h),getContext:()=>(g??=painter(K,s.getCanvas(),faces)),
    get img(){if(!snap){s.flush();snap=s.makeImageSnapshot()}return snap}}
}
let measureCtx:any=null
const measure=()=>(measureCtx??=painter(K,surface(4,4).getCanvas(),faces))

// ---------- photos ----------
/** Pixels RGBA non prémultipliés d'une image Skia, mise à l'échelle k. */
export function readRGBA(img:any,k=1){
  const W=Math.max(1,Math.round(img.width()*k)),H=Math.max(1,Math.round(img.height()*k))
  const s=surface(W,H)
  s.getCanvas().drawImageRect(img,K.XYWHRect(0,0,img.width(),img.height()),K.XYWHRect(0,0,W,H),K.Paint())
  s.flush()
  const snap=s.makeImageSnapshot()
  const px=snap.readPixels(0,0,{width:W,height:H,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul})
  snap.dispose?.();s.dispose?.() // mémoire native rendue tout de suite (pas d'attente du ramasse-miettes)
  if(!px)throw Error('Lecture de la photo impossible')
  return {data:new Uint8ClampedArray(px as Uint8Array),width:W,height:H}
}
export function imageFromRGBA(data:Uint8ClampedArray,W:number,H:number):Picture{
  const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength)
  const img=K.Image.MakeImage({width:W,height:H,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul},K.Data.fromBytes(bytes),W*4)
  if(!img)throw Error('Image impossible à créer')
  return {img,width:W,height:H}
}
const filtered=new WeakMap<any,{key:string,out:Picture}>()
// pendant un réglage au curseur, les effets calculés au pixel (LUT, vignette, grain…) se font en petit
let live=false
export function setLiveEditing(on:boolean){live=on}
/** Filtres et réglages d'une photo : mêmes calculs que le web. Les réglages de couleur passent par une
 *  matrice appliquée par Skia en natif (rapide, peu de mémoire) ; le reste est calculé au pixel. */
function filterImage(src:Picture,l:any,quality:string):Picture{
  // mémoire insuffisante ou image illisible : la photo s'affiche sans son réglage plutôt que de planter
  try{return applyLook(src,l,quality)}catch(e){recordError(e,'réglage photo');return src}
}
function applyLook(src:Picture,l:any,quality:string):Picture{
  const c={filter:l.filter,color:l.adjust,lut:l.lut}
  const L:any=lookOf(c)
  const plain=!L.brightness&&!L.contrast&&!L.saturation&&!L.sepia&&!L.hue&&!L.blur
  if(plain&&!needsPixels(c))return src
  const gpu=matrixOnly(L,c)
  const max=quality==='export'?3000:gpu?1600:live?480:1200
  const k=Math.min(1,max/Math.max(src.width,src.height))
  const key=JSON.stringify([l.filter,l.adjust,l.lut,k])
  const hit=filtered.get(src)
  if(hit?.key===key)return hit.out
  let out:Picture
  const W=Math.max(1,Math.round(src.width*k)),H=Math.max(1,Math.round(src.height*k))
  const blurOf=(w:number,h:number)=>{const r=L.blur*2*Math.min(w,h)/1000/2;return K.ImageFilter.MakeBlur(r,r,0,null)}
  if(gpu){
    const s=surface(W,H),p=K.Paint(),M=lookMatrices(L)
    if(M)p.setColorFilter(K.ColorFilter.MakeCompose(K.ColorFilter.MakeMatrix(skiaMatrix(M[1])),K.ColorFilter.MakeMatrix(skiaMatrix(M[0]))))
    if(L.blur>0)p.setImageFilter(blurOf(W,H))
    s.getCanvas().drawImageRect(src.img,K.XYWHRect(0,0,src.width,src.height),K.XYWHRect(0,0,W,H),p)
    s.flush()
    out={img:s.makeImageSnapshot(),width:W,height:H}
    s.dispose?.()
  }else{
    const px=readRGBA(src.img,k)
    cssLike(px.data,L)
    processPixels(px,c,L)
    out=imageFromRGBA(px.data,px.width,px.height)
    if(L.blur>0){
      const s=surface(out.width,out.height),p=K.Paint()
      p.setImageFilter(blurOf(out.width,out.height))
      s.getCanvas().drawImage(out.img,0,0,p)
      s.flush()
      out.img.dispose?.()
      out={img:s.makeImageSnapshot(),width:out.width,height:out.height}
      s.dispose?.()
    }
  }
  // l'ancienne version n'est plus utile : la libérer évite d'accumuler des centaines de Mo pendant un réglage
  if(hit&&hit.out!==src)hit.out.img.dispose?.()
  filtered.set(src,{key,out})
  return out
}

let ready=false
export function initDesignPlatform(){
  if(ready)return
  ready=true
  setPlatform({makeCanvas,measure,filterImage})
  // autocollants : la police emoji du système (les polices de texte n'ont pas ces dessins)
  try{
    const mgr=K.FontMgr?.System?.()
    const emoji=mgr?.matchFamilyStyle('Apple Color Emoji',{})
    if(emoji)faces.set('Emoji',emoji)
  }catch{ /* police emoji indisponible : repli sur Montserrat */ }
}

/** Charge les polices utilisées par les textes du design (graisse normale comprise). */
export async function loadDesignFonts(d:any){
  const jobs:Promise<any>[]=[]
  const walk=(list:any[])=>list.forEach(l=>{
    if(l.type==='text'&&l.font!=='Emoji'){jobs.push(font(l.font));if((l.weight??400)<600)jobs.push(font(l.font,true))}
    if(l.type==='group')walk(l.children)
  })
  d.pages.forEach((p:any)=>walk(p.layers))
  jobs.push(font('Montserrat'))
  await Promise.allSettled(jobs)
}
/** Photo du design en mémoire, réduite à 2 600 px au plus (mémoire de l'iPhone). */
export async function loadPicture(file:string):Promise<Picture|null>{
  try{
    const data=await K.Data.fromURI(new File(root,file).uri)
    const img=K.Image.MakeImageFromEncoded(data)
    if(!img)return null
    const max=2600,w=img.width(),h=img.height()
    if(Math.max(w,h)<=max)return {img,width:w,height:h}
    const k=max/Math.max(w,h),s=surface(w*k,h*k)
    s.getCanvas().drawImageRect(img,K.XYWHRect(0,0,w,h),K.XYWHRect(0,0,Math.round(w*k),Math.round(h*k)),K.Paint())
    s.flush()
    return {img:s.makeImageSnapshot(),width:Math.round(w*k),height:Math.round(h*k)}
  }catch{return null}
}
export async function loadPictures(d:any,cache:Map<string,Picture>){
  await Promise.all(d.media.map(async(m:any)=>{
    if(cache.has(m.id)||!m.file)return
    const pic=await loadPicture(m.file)
    if(pic)cache.set(m.id,pic)
  }))
  return cache
}

// ---------- rendu ----------
/** Page enregistrée en image vectorielle Skia, à l'échelle de l'écran. */
export function pagePicture(d:any,page:any,images:Map<string,Picture>,scale:number,opts:any={}){
  const rec=K.PictureRecorder()
  const canvas=rec.beginRecording(K.XYWHRect(0,0,d.w*scale,d.h*scale))
  const g=painter(K,canvas,faces)
  try{renderPage(g,d,page,images,{scale,quality:'preview',...opts})}finally{g.dispose()}
  return rec.finishRecordingAsPicture()
}
function pageImage(d:any,page:any,images:Map<string,Picture>,scale:number,transparent=false,quality='export'){
  const s=surface(d.w*scale,d.h*scale)
  const g=painter(K,s.getCanvas(),faces)
  try{renderPage(g,d,page,images,{scale,quality,placeholders:false,transparent})}finally{g.dispose()}
  s.flush()
  return s.makeImageSnapshot()
}
/** Fichiers d'export (dans le cache de l'app), prêts pour la feuille Partager. */
export async function exportFiles(d:any,images:Map<string,Picture>,{type='png',scale=1,quality=92,pages}:{type?:string,scale?:number,quality?:number,pages?:any[]}={}){
  const list=pages||d.pages
  const base=(d.name||'design').replace(/[\\/:*?"<>|]/g,'_')
  if(type==='pdf'){
    const jpegs=list.map((p:any)=>{
      const img=pageImage(d,p,images,scale)
      return {bytes:img.encodeToBytes(ImageFormat.JPEG,quality),w:img.width(),h:img.height()}
    })
    const [w,h]=pdfPageSize(d)
    const f=new File(Paths.cache,newId('design')+'.pdf')
    f.create();await f.write(buildPDFBytes(jpegs,w,h))
    return [f.uri]
  }
  const uris:string[]=[]
  for(const [i,p] of list.entries()){
    const img=pageImage(d,p,images,scale,type==='png-t')
    const jpg=type==='jpg'
    const f=new File(Paths.cache,`${base}${list.length>1?'-'+(i+1):''}-${newId('x')}.${jpg?'jpg':'png'}`)
    f.create();await f.write(img.encodeToBytes(jpg?ImageFormat.JPEG:ImageFormat.PNG,quality))
    uris.push(f.uri)
  }
  return uris
}
/** Miniature JPEG (accueil) : qualité écran, les photos filtrées viennent du cache de l'aperçu. */
export function coverOf(d:any,images:Map<string,Picture>){
  try{
    const k=360/Math.max(d.w,d.h)
    return 'data:image/jpeg;base64,'+pageImage(d,d.pages[0],images,k,false,'preview').encodeToBase64(ImageFormat.JPEG,75)
  }catch{return null}
}
/** Un calque (ou le fond) seul, sur une image transparente au format vidéo : passage en vidéo. */
export function layerPNG(d:any,page:any,layers:any[]|null,images:Map<string,Picture>,W:number,H:number){
  const s=surface(W,H)
  const g=painter(K,s.getCanvas(),faces)
  const k=Math.min(W/d.w,H/d.h)
  try{
    g.translate((W-d.w*k)/2,(H-d.h*k)/2)
    g.scale(k,k)
    if(layers)layers.forEach(l=>drawLayer(g,l,images,{quality:'export',placeholders:false}))
    else drawBackground(g,d,page,images)
  }finally{g.dispose()}
  s.flush()
  return s.makeImageSnapshot().encodeToBytes(ImageFormat.PNG,100)
}
