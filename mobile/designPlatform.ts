// Mode Image sur iPhone : le moteur de rendu partagé (src/design/render.js) dessine avec Skia
// grâce à l'adaptateur Canvas 2D de paint.js. Ce fichier fournit les surfaces, la mesure du texte,
// les filtres des photos (traitement au pixel partagé avec le web), le rendu écran et les exports.
import {Skia,AlphaType,ColorType,ImageFormat} from '@shopify/react-native-skia'
import {File,Paths} from 'expo-file-system'
import {painter} from './paint.js'
import {faces,font} from './graphics'
import {root} from './projects'
import {setPlatform,renderPage,drawLayer,drawBackground,buildPDFBytes,pdfPageSize} from '../src/design/render.js'
import {makeLook,drawSmooth} from './photoLook.js'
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
  drawSmooth(K,s.getCanvas(),img,K.XYWHRect(0,0,img.width(),img.height()),K.XYWHRect(0,0,W,H),K.Paint())
  s.flush()
  const snap=s.makeImageSnapshot()
  const px=snap.readPixels(0,0,{width:W,height:H,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul})
  snap.dispose?.();s.dispose?.() // mémoire native rendue tout de suite (pas d'attente du ramasse-miettes)
  if(!px)throw Error('Lecture de la photo impossible')
  return {data:new Uint8ClampedArray(px as Uint8Array),width:W,height:H}
}
/** Vignette carrée d'une photo déjà chargée, pour essayer les filtres sans la décoder une seconde fois. */
export function squarePixels(pic:Picture,n=132){
  const s=surface(n,n),side=Math.min(pic.width,pic.height)
  drawSmooth(K,s.getCanvas(),pic.img,K.XYWHRect((pic.width-side)/2,(pic.height-side)/2,side,side),K.XYWHRect(0,0,n,n),K.Paint())
  s.flush()
  const snap=s.makeImageSnapshot()
  const px=snap.readPixels(0,0,{width:n,height:n,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul})
  snap.dispose?.();s.dispose?.()
  return px as Uint8Array|null
}
export function imageFromRGBA(data:Uint8ClampedArray,W:number,H:number):Picture{
  const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength)
  const img=K.Image.MakeImage({width:W,height:H,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Unpremul},K.Data.fromBytes(bytes),W*4)
  if(!img)throw Error('Image impossible à créer')
  return {img,width:W,height:H}
}
// par photo, les dernières versions traitées (page affichée, vignettes, export) : pas de recalcul en alternance
const filtered=new WeakMap<any,Map<string,any>>()
// pendant un réglage au curseur, les effets calculés au pixel (LUT, vignette, grain…) se font à mi-définition
let live=false
export function setLiveEditing(on:boolean){live=on}
export const isLiveEditing=()=>live
const look=makeLook(K,surface)
/** Filtres et réglages d'une photo : même chaîne que le web (look.js). `need` : définition affichée (px). */
function filterImage(src:Picture,l:any,quality:string,need=0):Picture{
  // mémoire insuffisante ou image illisible : la photo s'affiche sans son réglage plutôt que de planter
  try{
    const bucket=quality==='export'?0:Math.ceil((need||0)/256)
    const key=JSON.stringify([l.filter,l.adjust,l.lut,quality==='export',bucket,live])
    let versions=filtered.get(src)
    if(!versions)filtered.set(src,versions=new Map())
    const hit=versions.get(key)
    if(hit){versions.delete(key);versions.set(key,hit);return hit}
    const out=look(src,l,{quality,need:bucket*256,live})
    versions.set(key,out)
    // les versions anciennes ne servent plus : les libérer évite d'accumuler des centaines de Mo pendant un réglage
    while(versions.size>3){
      const [k0,old]=versions.entries().next().value as [string,any]
      versions.delete(k0)
      if(old.owned)old.img.dispose?.()
    }
    return out
  }catch(e){recordError(e,'réglage photo');return src}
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
    drawSmooth(K,s.getCanvas(),img,K.XYWHRect(0,0,w,h),K.XYWHRect(0,0,Math.round(w*k),Math.round(h*k)),K.Paint())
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
