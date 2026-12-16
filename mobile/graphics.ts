import {cleaned} from './speech'
import {Skia} from '@shopify/react-native-skia'
import {Asset} from 'expo-asset'
import {File,Directory,Paths} from 'expo-file-system'
import {artworkSequence,render,titleSample} from './art.mjs'
import {fonts} from './generated/library'
import {regular} from './generated/regular'
import {newId} from '../src/state.js'
import {modelDraft,acceptModel} from './lanes.mjs'
import {gradeValues} from '../src/movieComposition.js'
import {layersOf} from '../src/montages.js'
import {engine,root,s} from './projects'
import {texturePlan,textureIndex,writeFrames,overlayCache} from './textures.mjs'
import {aspect} from './model.mjs'

import {cubeGrade} from './look.mjs'
import {scene} from './scene.mjs'
import {analyze} from './analysisJob'
import {useRetimedFile} from './smart.mjs'
import {detailPlan,useDetail} from './detail.mjs'
const faces=new Map(Object.keys(regular).map(name=>[name+'@hasRegular',true] as [string,any]))
export async function modelScene(model:any,ratio:number){
  await font('Montserrat')
  return scene(Skia,faces,model,Math.round(480*Math.min(1,ratio)),Math.round(480/Math.max(1,ratio)))
}
const cache=new Directory(Paths.cache,'motion-graphics')
cache.create({idempotent:true})
const prepared=new Map<string,string>()
export async function prepareDetails(raw:string,clips:any[],media:any[],live:()=>boolean,report:(s:string)=>void){
  if(!engine.prepareDetail)return
  const plan=JSON.parse(raw)
  const jobs=plan.visual.flatMap((item:any,index:number)=>{
    if(item.detailReady)return []
    const clip=clips.find(c=>c.id===item.clipId)
    if(!clip?.quality||clip.retime&&clip.speed<1)return []
    const source=media.find(m=>m.id===clip.mediaId)
    const task=detailPlan(item,clip,source,plan.fps)
    return task?[{...task,index,clip}]:[]
  })
  if(!jobs.length)return
  const names=await engine.findLayers(jobs.map((j:any)=>j.key)).catch(()=>[])
  let changed=false
  for(const [i,job] of jobs.entries()){
    if(!live())return
    const {index,clip,key}=job
    let name=names[i]||prepared.get(key)
    if(!name||!new File(cache,name).exists){
      const request=JSON.stringify({...job.plan,workspace:cache.uri,root:root.uri})
      name=await analyze<string>(id=>engine.prepareDetail(id,request),live,
        p=>report('Pré-rendu de l’image · '+(i+1)+'/'+jobs.length+' · '+p+' %'))
      const file=new File(cache,name)
      if(!live()){file.delete();return}
      const stored=await engine.keepLayer(key,name,[0],file.size).catch(()=>false)
      if(!stored)prepared.set(key,name)
    }
    plan.visual[index]=useDetail(plan.visual[index],clip,name)
    changed=true
  }
  if(changed&&live())return JSON.stringify(plan)
}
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
  const details=new Map<any,string>()
  const needsVoice=(c:any)=>c&&(c.enhance||c.denoise||c.isolate)&&!plan.warnings.includes('traitement de voix')
  if(store)for(const part of plan.audio){
    const c=byId.get(part.clipId)
    if(needsVoice(c))keys.add(voiceKey(part,c))
  }
  for(const item of plan.visual){
    if(preview&&engine.prepareDetail&&item.file&&!item.imageFile){
      const clip=byId.get(item.clipId)
      const task=detailPlan(item,clip,media.find((m:any)=>m.file===item.file),plan.fps)
      if(task){details.set(item,task.key);if(store)keys.add(task.key)}
    }
    if(item.grade){
      const cube=cubeGrade(item.grade)
      if(cube){
        const key=JSON.stringify(['grade-v1',cube])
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
    const detailKey=details.get(item)
    if(detailKey){
      const file=available.get(detailKey)??prepared.get(detailKey)
      if(file&&new File(cache,file).exists){
        Object.assign(item,useDetail(item,byId.get(item.clipId),file),{detailReady:true})
      }
    }
    if(preview&&engine.proxy&&item.file&&!item.imageFile&&!item.detailReady){
      const m=media.find((a:any)=>a.file===item.file)
      if(m&&Math.max(m.width,m.height)>1280){
        const name='source-preview-'+plan.fps+'-'+item.file+'.mp4'
        const proxy=new File(cache,name)
        if(!proxy.exists){
          if(!jobs.has(name))jobs.set(name,engine.proxy(new File(root,item.file).uri,cache.uri,name,plan.fps)
            .finally(()=>jobs.delete(name)))
          try{await jobs.get(name)}catch{ /* lecture de l’original si le format refuse la conversion */ }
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
        const bytes=new Uint8Array(gradeValues(cube).buffer)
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
