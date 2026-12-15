import {cleaned} from './speech'
import {Skia} from '@shopify/react-native-skia'
import {Asset} from 'expo-asset'
import {File,Directory,Paths} from 'expo-file-system'
import {artwork,render,titleSample} from './art.mjs'
import {fonts} from './generated/library'
import {newId,state,checkpoint,montageStart} from '../src/state.js'
import {gradeValues} from '../src/movieComposition.js'
import {layersOf,clipOf,tracksFor} from '../src/montages.js'
import {engine,root,s} from './projects'
import {texturePlan,textureIndex} from './textures.mjs'
import {aspect} from './model.mjs'

import {cubeGrade} from './look.mjs'
import {scene} from './scene.mjs'
const faces=new Map()
export async function modelScene(model:any,ratio:number){
  await font('Montserrat')
  return scene(Skia,faces,model,Math.round(480*Math.min(1,ratio)),Math.round(480/Math.max(1,ratio)))
}
const cache=new Directory(Paths.cache,'motion-graphics')
cache.create({idempotent:true})
const prepared=new Map<string,string>()
export async function font(name:string){
  const module=(fonts as any)[name]
  if(module&&!faces.has(name)){
    const asset=await Asset.fromModule(module).downloadAsync()
    const bytes=await new File(asset.localUri!).bytes()
    const face=Skia.Typeface.MakeFreeTypeFaceFromData(Skia.Data.fromBytes(bytes))
    if(face)faces.set(name,face)
  }
}
async function loadStyle(c:any){
  await font('Montserrat')
  await font(c.style?.font)
  await font(c.style?.sub?.font)
}
export async function thumbnail(item:any){
  await loadStyle(item)
  const f=new File(cache,newId('sample')+'.png')
  await f.write(titleSample(Skia,faces,{...item,...item.clip,in:0,out:4,speed:1,text:item.text||item.name}))
  return f.uri
}
const jobs=new Map<string,Promise<void>>()
export async function materialize(plan:any,clips:any[],active=()=>true,preview=false,temporary?:File[]){
  const {width,height}=plan
  for(const part of plan.audio){
    const c=clips.find(x=>x.id===part.clipId)
    if(!c||!(c.enhance||c.denoise||c.isolate)||plan.warnings.includes('traitement de voix'))continue
    const key=JSON.stringify([part.file,c.in,c.out,c.enhance,c.denoise,c.isolate])
    let name=prepared.get(key)
    if(!name||!new File(cache,name).exists){
      name=newId('source-')+'.wav'
      await cleaned(c,new File(cache,name))
      prepared.set(key,name)
    }
    part.file=name;part.from=0;part.to=c.out-c.in
  }
  for(const item of plan.visual){
    if(!active())return ''
    if(preview&&engine.proxy&&item.file&&!item.imageFile){
      const m=s.media.find((a:any)=>a.file===item.file)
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
    const cube=item.grade&&cubeGrade(item.grade)
    if(cube){
      const key=JSON.stringify(cube)
      let name=prepared.get(key)
      if(!name||!new File(cache,name).exists){
        name=newId('grade-')+'.bin'
        await new File(cache,name).write(new Uint8Array(gradeValues(cube).buffer))
        prepared.set(key,name)
      }
      item.cube=name
    }
    if(item.title==null)continue
    const c=clips.find(x=>x.id===item.clipId)
    await loadStyle(c)
    const {count,at,key,frames}=texturePlan(plan,item,c)
    let name=prepared.get(key)
    if(!name||!new File(cache,name+'.png').exists){
      name=newId('overlay-')
      const pending:File[]=[]
      let complete=false
      try{
        for(let i=0;i<count;i++){
          if(!active())return ''
          if(frames&&frames[i]!==i)continue
          const bytes=artwork(Skia,faces,width,height,c,at(i))
          const file=new File(cache,name+(i?'.'+i:'')+'.png')
          pending.push(file)
          await file.write(bytes)
          if(pending.length%3===0)await new Promise(r=>setTimeout(r,0))
        }
        if(temporary)temporary.push(...pending)
        else prepared.set(key,name)
        complete=true
      }finally{if(!complete)clearOverlays(pending)}
    }
    item.texture=name+'.png'
    item.textureRate=plan.fps
    item.textureFrames=frames
    item.textureCount=count
  }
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

export async function montage(model:any,media:any[]){
  const ratio=aspect(s.aspect),width=Math.round(1080*Math.max(1,ratio)),height=Math.round(1080*Math.max(1,1/ratio))
  const layers=layersOf(model,ratio), start=montageStart(),linkId=newId('model')
  const levels:number[]=[],decos:any[]=[]
  await font('Montserrat')
  for(const [i,l] of layers.entries()){
    let level=0
    for(let j=0;j<i;j++)if(l.t0<layers[j].t1&&l.t1>layers[j].t0)level=Math.max(level,levels[j]+1)
    levels.push(level)
    if(l.kind==='deco'){
      const file=new File(root,newId('dec')+'.png'),w=Math.round(width*l.wide)
      await file.write(render(Skia,faces,w,height,l.fn))
      decos[i]={id:newId('m'),name:l.name+'.png',gen:true,type:'image',file:file.name,mime:'image/png',width:w,height}
    }
  }
  checkpoint()
  const tracks=tracksFor(start,start+model.dur,Math.max(...levels)+1)
  s.media.push(...media.filter(m=>!s.media.some((old:any)=>old.id===m.id)),...decos.filter(Boolean))
  for(const [i,l] of layers.entries()){
    const m=decos[i]||media[l.slot]
    const speed=m?.type==='video'?Math.min(1,m.duration/(l.t1-l.t0)):1
    const c:any={...clipOf(l,start,speed),track:tracks[levels[i]],modelId:linkId,linkId,modelName:model.name,mediaId:m?.id||null,volume:0}
    if(l.kind==='text')Object.assign(c,{text:l.text,style:l.style})
    if(l.kind==='slot')c.frame=l.frame
    if(l.wide>1)c.fit='cover'
    s.clips.push(c)
  }
  state.selectedId=null
  state.time=start
}
