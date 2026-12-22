import {cleaned} from './speech'
import {AppState} from 'react-native'
import {Skia} from '@shopify/react-native-skia'
import {Asset} from 'expo-asset'
import {File,Directory,Paths} from 'expo-file-system'
import {artworkSequence,render,titleSample} from './art.mjs'
import {fonts} from './generated/library'
import {regular} from './generated/regular'
import {newId} from '../src/state.js'
import {modelDraft,acceptModel} from './lanes.mjs'
import {layersOf} from '../src/montages.js'
import {engine,root,s} from './projects'
import {texturePlan,textureIndex,writeFrames,overlayCache} from './textures.mjs'
import {aspect} from './model.mjs'

import {cubeGrade,videoCube} from './look.mjs'
import {scene} from './scene.mjs'
import {analyze} from './analysisJob'
import {useRetimedFile} from './smart.mjs'
export const faces=new Map(Object.keys(regular).map(name=>[name+'@hasRegular',true] as [string,any]))
export async function modelScene(model:any,ratio:number){
  await font('Montserrat')
  return scene(Skia,faces,model,Math.round(480*Math.min(1,ratio)),Math.round(480/Math.max(1,ratio)))
}
const cache=new Directory(Paths.cache,'motion-graphics')
cache.create({idempotent:true})
const prepared=new Map<string,string>()
const loadingFonts=new Map<string,Promise<void>>()
export async function font(name:string,light=false){
  const module=((light?regular:fonts) as any)[name]
  const key=light?name+'@400':name
  if(!module||faces.has(key))return
  if(!loadingFonts.has(key))loadingFonts.set(key,(async()=>{
    const asset=await Asset.fromModule(module).downloadAsync()
    const bytes=await new File(asset.localUri!).bytes()
    const data=Skia.Data.fromBytes(bytes)
    try{
      const face=Skia.Typeface.MakeFreeTypeFaceFromData(data)
      if(face)faces.set(key,face)
    }finally{data.dispose()}
  })().finally(()=>loadingFonts.delete(key)))
  return loadingFonts.get(key)
}
export async function loadStyle(c:any){
  await font('Montserrat')
  await font(c.style?.font)
  await font(c.style?.mixFont)
  await font(c.style?.detailFont)
  await font(c.style?.sub?.font)
  if(!c.style?.element){
    for(const st of [c.style,c.style?.sub].filter(Boolean)){
      if((st.weight??(st.bold===false?400:800))<600)await font(st.font||c.style.font||'Montserrat',true)
    }
  }
  return faces
}
export async function thumbnail(item:any){
  await loadStyle(item)
  const f=new File(cache,newId('sample')+'.png')
  await f.write(titleSample(Skia,faces,{...item,...item.clip,in:0,out:4,speed:1,text:item.text||item.name}))
  return f.uri
}
const jobs=new Map<string,Promise<void>>()
// Copies légères refusées par iOS : l'original reste lu, sans relancer la conversion à chaque aperçu.
const refused=new Set<string>()
const proxyListeners=new Set<(name:string)=>void>()
/** Prévient quand une copie légère vient d'être terminée en arrière-plan. */
export function onProxyReady(fn:(name:string)=>void){
  proxyListeners.add(fn)
  return ()=>{proxyListeners.delete(fn)}
}
// iOS coupe l'encodeur en arrière-plan. Un tel échec ne dit rien du format : réessayer plus tard.
let away=0
AppState.addEventListener('change',value=>{if(value!=='active')away++})
const retries=new Map<string,number>()
// Une copie à la fois, et seulement pour le projet ouvert : dix vidéos 4K importées
// ne laissent pas dix conversions derrière un projet refermé.
const queued:{file:string,run:()=>Promise<void>,drop:(e:Error)=>void}[]=[]
let converting=false
export const proxiesPending=()=>converting||queued.length>0
async function convertNext(){
  if(converting)return
  converting=true
  try{
    for(let next=queued.shift();next;next=queued.shift()){
      if(!s.media.some((m:any)=>m.file===next!.file))next.drop(Error('Copie abandonnée'))
      else if((Paths.availableDiskSpace??Infinity)<1.5e9)next.drop(Error('Espace insuffisant pour la copie légère'))
      else await next.run()
    }
  }finally{converting=false}
}
/** Libère les copies légères des autres projets. Elles sont refaites à la demande. */
export function trimProxies(){
  try{
    const files=cache.list().filter((f):f is File=>f instanceof File&&f.name.startsWith('source-preview-'))
    const other=files.filter(f=>!s.media.some((m:any)=>m.file&&f.name.endsWith('-'+m.file+'.mp4')))
      .sort((a,b)=>(a.modificationTime||0)-(b.modificationTime||0))
    let total=files.reduce((n,f)=>n+(f.size||0),0)
    const limit=(Paths.availableDiskSpace??Infinity)<4e9?0:3e9
    for(const f of other){
      if(total<=limit)break
      total-=f.size||0
      f.delete()
    }
  }catch{ /* cache déjà purgé par iOS */ }
}
function makeProxy(file:string,name:string,fps:number){
  let before=away
  if(!jobs.has(name))jobs.set(name,new Promise<void>((resolve,drop)=>{
    queued.push({file,drop,run:async()=>{
      before=away
      try{
        await engine.proxy(new File(root,file).uri,cache.uri,name,fps)
        resolve()
        setTimeout(()=>{for(const fn of proxyListeners)fn(name)},0)
      }catch(e:any){convertFailed(e);drop(e)}
    }})
  })
    .finally(()=>jobs.delete(name)))
  // Prévenir une fois la file avancée : « reste-t-il des copies ? » donne alors la bonne réponse.
  function convertFailed(_:any){
    const count=(retries.get(name)||0)+1
    retries.set(name,count)
    if(count>3||before===away&&AppState.currentState==='active')refused.add(name)
  }
  convertNext()
  return jobs.get(name)!
}
export async function materialize(plan:any,clips:any[],active=()=>true,preview=false,batch?:ReturnType<typeof overlayCache>,report?:(label:string)=>void,media:any[]=s.media,idle=()=>false){
  const {width,height}=plan
  const byId=new Map(clips.map(c=>[c.id,c]))
  // Un seul aller-retour vers le disque pour tous les titres. Le cache persistant
  // ne possède que des séquences complètes et garde la définition exacte.
  const store=!!engine.findLayers&&!!engine.keepLayer
  const plans=new Map<any,ReturnType<typeof texturePlan>>()
  const available=new Map<string,string>()
  const keys=new Set<string>()
  const voiceKey=(part:any,c:any)=>JSON.stringify(['voice-v1',part.file,c.in,c.out,c.enhance,c.denoise,c.isolate])
  const grades=new Map<any,any>()
  const needsVoice=(c:any)=>c&&(c.enhance||c.denoise||c.isolate)&&!plan.warnings.includes('traitement de voix')
  if(store)for(const part of plan.audio){
    const c=byId.get(part.clipId)
    if(needsVoice(c))keys.add(voiceKey(part,c))
  }
  for(const item of plan.visual){
    if(item.grade){
      const cube=cubeGrade(item.grade)
      if(cube){
        const key=JSON.stringify(['grade-v2',cube])
        grades.set(item,{cube,key})
        if(store)keys.add(key)
      }
    }
    if(item.title==null)continue
    const texture=texturePlan(plan,item,byId.get(item.clipId))
    plans.set(item,texture)
    const name=batch?.find(texture.key)??prepared.get(texture.key)
    if(name&&new File(cache,name+'.png').exists)available.set(texture.key,name)
    else if(store)keys.add(texture.key)
  }
  if(keys.size){
    const unique=[...keys]
    const names:string[]=await engine.findLayers(unique).catch(()=>[])
    if(!active())return ''
    names.forEach((name,i)=>{if(name)available.set(unique[i],name)})
  }
  for(const part of plan.audio){
    if(!active())return ''
    const c=byId.get(part.clipId)
    if(!needsVoice(c))continue
    const key=voiceKey(part,c)
    let name=available.get(key)??prepared.get(key)
    if(!name||!new File(cache,name).exists){
      name=newId(store?'source-cache-':'source-')+'.wav'
      report?.('Préparation du son…')
      const output=new File(cache,name)
      await cleaned(c,output,p=>report?.('Traitement de la voix · '+Math.floor(p*100)+' %'))
      if(store)await engine.keepLayer(key,name,[0],output.size).catch(()=>false)
      prepared.set(key,name)
    }
    part.file=name;part.from=0;part.to=c.out-c.in
  }
  for(const [index,item] of plan.visual.entries()){
    if(!active())return ''
    const label='Calque '+(index+1)+' sur '+plan.visual.length
    report?.(label)
    if(preview&&engine.proxy&&item.file&&!item.imageFile){
      const m=media.find((a:any)=>a.file===item.file)
      if(m&&Math.max(m.width,m.height)>1280){
        const name='source-preview-'+plan.fps+'-'+item.file+'.mp4'
        const proxy=new File(cache,name)
        // Lecture immédiate de l'original (décodage matériel d'AVPlayer) pendant que la copie se prépare
        // en arrière-plan : convertir une 4K 60 longue bloquait l'ouverture plusieurs minutes.
        // Seul le ralenti attend la copie, car il recalcule des images à partir du fichier.
        if(!proxy.exists&&!refused.has(name)){
          const job=makeProxy(item.file,name,plan.fps)
          if(item.retime){try{await job}catch{ /* lecture de l’original si le format refuse la conversion */ }}
          else job.catch(()=>{})
        }
        if(proxy.exists&&proxy.size>0)item.file=name
      }
    }
    if(!active())return ''
    if(item.retime){
      const range=[item.from,item.to,item.speed,plan.fps]
      const optical=item.retime==='flow'
      const key=JSON.stringify(['slow',item.file,range,optical])
      let file=prepared.get(key)
      if(!file||!new File(cache,file).exists){
        const label=optical?'Flux optique':'Fondu d’images'
        report?.(label+'…')
        file=await analyze<string>(id=>engine.retime(id,new File(item.file.startsWith('source-preview-')?cache:root,item.file).uri,cache.uri,range,optical),
          active,p=>report?.(label+' · '+p+' %'))
        if(!active())return ''
        prepared.set(key,file)
      }
      Object.assign(item,useRetimedFile(item,file))
    }
    if(grades.has(item)){
      const {cube,key}=grades.get(item)
      let name=available.get(key)??prepared.get(key)
      if(!name||!new File(cache,name).exists){
        name=newId(store?'grade-cache-':'grade-')+'.bin'
        const bytes=new Uint8Array(videoCube(cube).buffer)
        await new File(cache,name).write(bytes)
        if(store)await engine.keepLayer(key,name,[0],bytes.byteLength).catch(()=>false)
        prepared.set(key,name)
      }
      item.cube=name
    }
    if(item.title==null)continue
    const c=byId.get(item.clipId)
    const {count,at,key,frames}=plans.get(item)!
    let name=available.get(key)
    if(!name){
      await loadStyle(c)
      if(!active())return ''
      name=newId(store?'overlay-cache-':'overlay-')
      const prefix=name
      const pending:File[]=[]
      const indices:number[]=[]
      let complete=false,size=0
      const sequence=artworkSequence(Skia,faces,width,height,c)
      try{
        const ok=await writeFrames(count,frames,async(i:number)=>{
          const bytes=sequence.frame(at(i))
          size+=bytes.byteLength
          const file=new File(cache,prefix+(i?'.'+i:'')+'.png')
          indices.push(i)
          pending.push(file)
          await file.write(bytes)
        },active,(n:number,total:number)=>report?.(label+'  ·  '+Math.floor(100*n/total)+' %'),idle)
        if(!ok)return ''
        const kept=store&&await engine.keepLayer(key,name,indices,size).catch(()=>false)
        if(!kept&&idle())return ''
        if(!kept){
          if(batch)batch.add(key,name,pending,size)
          else prepared.set(key,name)
        }
        available.set(key,name)
        complete=true
      }finally{sequence.dispose();if(!complete)clearOverlays(pending)}
    }
    item.texture=name+'.png'
    item.textureRate=plan.fps
    item.textureFrames=frames
    item.textureCount=count
  }
  report?.('Assemblage du montage…')
  return JSON.stringify({...plan,workspace:cache.uri,root:root.uri})
}

export function clearOverlays(files:File[]){
  for(const file of files)try{file.delete()}catch{ /* cache déjà purgé par iOS */ }
}

export function titleStill(item:any,clip:any,time:number){
  const n=textureIndex(item,clip,time)
  const name=n?item.texture.replace(/\.png$/,'.'+n+'.png'):item.texture
  return new File(cache,name).uri
}

export async function montage(model:any,media:any[],preview=false){
  const ratio=aspect(s.aspect),width=Math.round(1080*Math.max(1,ratio)),height=Math.round(1080*Math.max(1,1/ratio))
  const layers=layersOf(model,ratio),decos:any[]=[]
  await font('Montserrat')
  for(const [i,l] of layers.entries()){
    if(l.kind==='deco'){
      const file=new File(root,newId('dec')+'.png'),w=Math.round(width*l.wide)
      await file.write(render(Skia,faces,w,height,l.fn))
      decos[i]={id:newId('m'),name:l.name+'.png',gen:true,type:'image',file:file.name,mime:'image/png',width:w,height}
    }
  }
  const draft=modelDraft(model,layers,media,decos)
  if(!preview)acceptModel(draft)
  return draft
}
