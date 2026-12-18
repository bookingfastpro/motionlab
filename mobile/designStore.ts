// Mode Image sur iPhone : designs enregistrés (un fichier JSON chacun), photos copiées dans la bibliothèque
// de l'app, et passage d'un design en projet vidéo.
import {Directory,File,Paths} from 'expo-file-system'
import {root,save,activate} from './projects'
import {newId,resetHistory} from '../src/state.js'
import {usedMedia,nearestAspect} from '../src/design/model.js'
import {videoPlan} from '../src/design/videoPlan.js'
import {layerPNG,coverOf,type Picture} from './designPlatform'

const dir=new Directory(Paths.document,'designs')
dir.create({idempotent:true})
export type DesignRec={id:string,name:string}
const fileOf=(id:string)=>new File(dir,id+'.json')

export async function listDesigns(){
  const out:any[]=[]
  for(const f of dir.list()){
    if(!(f instanceof File)||!f.name.endsWith('.json'))continue
    try{
      const {rec,design,cover,updatedAt}=JSON.parse(await f.text())
      const layers=design.pages.reduce((n:number,p:any)=>n+p.layers.length,0)
      if(layers)out.push({...rec,w:design.w,h:design.h,pages:design.pages.length,cover,updatedAt:updatedAt||0,kind:'design'})
    }catch{ /* fichier en cours d'écriture */ }
  }
  return out.sort((a,b)=>b.updatedAt-a.updatedAt)
}
export async function loadDesign(id:string){
  const {rec,design}=JSON.parse(await fileOf(id).text())
  return {rec:rec as DesignRec,design}
}
let tail=Promise.resolve()
export function saveDesign(rec:DesignRec,design:any,images:Map<string,Picture>){
  const keep=usedMedia(design)
  design.media=design.media.filter((m:any)=>keep.has(m.id))
  const json=JSON.stringify({rec,design,cover:coverOf(design,images),updatedAt:Date.now()})
  const task=tail.then(async()=>{
    // écriture atomique : fichier temporaire puis renommage
    const tmp=new File(dir,rec.id+'.tmp')
    tmp.create({overwrite:true})
    await tmp.write(json)
    const f=fileOf(rec.id)
    if(f.exists)f.delete()
    await tmp.move(f)
  })
  tail=task.catch(()=>{})
  return task
}
export function deleteDesign(id:string){const f=fileOf(id);if(f.exists)f.delete()}
export const newDesignId=()=>newId('d')

/** Copie une photo choisie (Photos ou Fichiers) dans l'app et renvoie son média. */
export async function importPhoto(a:any){
  const name=(a.fileName||a.name||'Photo').replace(/\.[^.]+$/,'')
  const ext=(a.fileName||a.uri).match(/\.([a-z0-9]{1,5})$/i)?.[1]?.toLowerCase()||'jpg'
  const file=new File(root,newId('asset')+'.'+ext)
  await new File(a.uri).copy(file)
  return {id:newId('m'),name,file:file.name,w:a.width||1000,h:a.height||1000,mime:a.mimeType||'image/'+ext}
}
/** Image produite sur l'appareil (retouche, maquette) enregistrée comme nouvelle photo. */
export async function storeBytes(bytes:Uint8Array,name:string,w:number,h:number){
  const file=new File(root,newId('asset')+'.png')
  file.create()
  await file.write(bytes)
  return {id:newId('m'),name,file:file.name,w,h,mime:'image/png'}
}

/**
 * « Animer en vidéo » : chaque calque devient une image transparente au format vidéo, sur sa propre piste,
 * avec une animation d'entrée en cascade (même plan que sur le web). Renvoie le projet vidéo créé.
 */
export async function designToVideo(rec:DesignRec,d:any,images:Map<string,Picture>,opts:{style:string,duration:number},report:(t:string)=>void){
  const plan=videoPlan(d,opts)
  const [aw,ah]=String(plan.aspect).split(':').map(Number)
  const short=1080,W=aw>=ah?Math.round(short*aw/ah):short,H=aw>=ah?short:Math.round(short*ah/aw)
  const media:any[]=[],clips:any[]=[]
  const trackIds=Array.from({length:plan.tracks},(_,i)=>`V${i+1}`)
  const add=async(bytes:Uint8Array,name:string)=>{
    const file=new File(root,newId('asset')+'.png')
    file.create()
    await file.write(bytes)
    const m={id:newId('m'),name,type:'image',file:file.name,mime:'image/png',width:W,height:H,duration:null,hasAudio:false}
    media.push(m)
    return m
  }
  for(const [pi,p] of plan.pages.entries()){
    report(`Page ${pi+1} sur ${plan.pages.length}…`)
    const page=d.pages[pi]
    const bg=await add(layerPNG(d,page,null,images,W,H),`Fond page ${pi+1}`)
    clips.push({id:newId('c'),mediaId:bg.id,track:'V1',start:p.start,in:0,out:p.end-p.start,speed:1,volume:0,scale:1,x:0,y:0,opacity:1})
    for(const [i,it] of p.items.entries()){
      const first=it.layers[0]
      const m=await add(layerPNG(d,page,it.layers,images,W,H),it.layers.length>1?`Calques ${i+1}`:first.type==='text'?String(first.text).slice(0,30):first.name)
      clips.push({id:newId('c'),mediaId:m.id,track:trackIds[i+1],start:it.start,in:0,out:it.end-it.start,speed:1,volume:0,scale:1,x:0,y:0,opacity:1,...(it.anim?{animIn:it.anim}:{})})
    }
  }
  report('Création du projet vidéo…')
  const background=d.pages[0].bg?.type==='color'?d.pages[0].bg.color:'#000000'
  const data={aspect:plan.aspect,background,tracks:[...trackIds].reverse().map(id=>({id,kind:'video'})).concat([{id:'A1',kind:'audio'}]),clips,media,pps:60}
  const p={id:newId('p'),name:`${rec.name} (vidéo)`}
  await save(p,data)
  activate(data)
  resetHistory()
  return p
}

// ---------- kit de marque (fichier sur l'iPhone, même format que le web) ----------
import {setBrandStore} from '../src/design/brand.js'
const brandFile=new File(Paths.document,'brand.json')
let brandCache:string|null=null
/** Lit le kit de marque une fois (au premier passage dans le mode Image). */
export async function loadBrand(){
  try{brandCache=brandFile.exists?await brandFile.text():null}catch{brandCache=null}
  setBrandStore({get:()=>brandCache,set:(v:string)=>{
    brandCache=v
    try{if(!brandFile.exists)brandFile.create();brandFile.write(v)}catch{ /* la marque reste en mémoire */ }
  }})
}
