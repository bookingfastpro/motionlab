import {cleaned} from './speech'
import {Skia} from '@shopify/react-native-skia'
import {Asset} from 'expo-asset'
import {File,Directory,Paths} from 'expo-file-system'
import {artworkSequence,render,titleSample} from './art.mjs'
import {fonts} from './generated/library'
import {newId} from '../src/state.js'
import {insertModel} from './lanes.mjs'
import {gradeValues} from '../src/movieComposition.js'
import {layersOf} from '../src/montages.js'
import {engine,root,s} from './projects'
import {texturePlan,textureIndex,writeFrames,overlayCache} from './textures.mjs'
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
export async function loadStyle(c:any){
  await font('Montserrat')
  await font(c.style?.font)
  await font(c.style?.detailFont)
  await font(c.style?.sub?.font)
  return faces
}
export async function thumbnail(item:any){
  await loadStyle(item)
  const f=new File(cache,newId('sample')+'.png')
  await f.write(titleSample(Skia,faces,{...item,...item.clip,in:0,out:4,speed:1,text:item.text||item.name}))
  return f.uri
}
const jobs=new Map<string,Promise<void>>()
export async function materialize(plan:any,clips:any[],active=()=>true,preview=false,batch?:ReturnType<typeof overlayCache>,report?:(label:string)=>void){
  const {width,height}=plan
  const byId=new Map(clips.map(c=>[c.id,c]))
  for(const part of plan.audio){
    if(!active())return ''
    const c=byId.get(part.clipId)
    if(!c||!(c.enhance||c.denoise||c.isolate)||plan.warnings.includes('traitement de voix'))continue
    const key=JSON.stringify([part.file,c.in,c.out,c.enhance,c.denoise,c.isolate])
    let name=prepared.get(key)
    if(!name||!new File(cache,name).exists){
      name=newId('source-')+'.wav'
      report?.('Préparation du son…')
      await cleaned(c,new File(cache,name),p=>report?.('Traitement de la voix · '+Math.floor(p*100)+' %'))
      prepared.set(key,name)
    }
    part.file=name;part.from=0;part.to=c.out-c.in
  }
  for(const [index,item] of plan.visual.entries()){
    if(!active())return ''
    const label='Calque '+(index+1)+' sur '+plan.visual.length
    report?.(label)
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
    const c=byId.get(item.clipId)
    const {count,at,key,frames}=texturePlan(plan,item,c)
    let name=batch?.find(key)??prepared.get(key)
    if(!name||!new File(cache,name+'.png').exists){
      await loadStyle(c)
      if(!active())return ''
      name=newId('overlay-')
      const prefix=name
      const pending:File[]=[]
      let complete=false,size=0
      const sequence=artworkSequence(Skia,faces,width,height,c)
      try{
        const ok=await writeFrames(count,frames,async(i:number)=>{
          const bytes=sequence.frame(at(i))
          size+=bytes.byteLength
          const file=new File(cache,prefix+(i?'.'+i:'')+'.png')
          pending.push(file)
          await file.write(bytes)
        },active,(n:number,total:number)=>report?.(label+'  ·  '+Math.floor(100*n/total)+' %'))
        if(!ok)return ''
        if(batch)batch.add(key,name,pending,size)
        else prepared.set(key,name)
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

export async function montage(model:any,media:any[]){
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
  insertModel(model,layers,media,decos)
}
