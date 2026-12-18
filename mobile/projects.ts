import {Directory,File,FileMode,Paths} from 'expo-file-system'
import {requireNativeModule} from 'expo-modules-core'
import {newId,state,resetHistory} from '../src/state.js'
import {validate} from './model.mjs'

export const engine=requireNativeModule('MotionEngine')
export const root=new Directory(Paths.document,'library')
const records=new Directory(Paths.document,'projects')
for(const d of [root,records]) d.create({idempotent:true})
const blank=JSON.stringify(state)
export const s:any=state
export type Project={id:string,name:string}
export function activate(data=JSON.parse(blank)){
  resetHistory()
  const {aspect,background,tracks,clips,media,pps,markers}=data
  Object.assign(state,JSON.parse(blank),{aspect,background,tracks,clips,media,markers:markers||[],pps:Math.max(14,Math.min(240,Number(pps)||60)),soundSel:null})
}
function snapshot(){
  const {aspect,background,tracks,clips,media,pps,markers}=s
  return {aspect,background,tracks,clips,media,pps,markers:markers||[]}
}
function rows(){
  return records.list().filter((f):f is File=>f instanceof File&&f.name.endsWith('.json')).sort((a,b)=>b.name.localeCompare(a.name))
}
export async function projects(){
  const found=new Map()
  for(const f of rows()){
    const id=f.name.split('.')[1]
    if(found.has(id)) continue
    try{
      const {name,data}=JSON.parse(await f.text())
      const len=Math.ceil(data.clips.reduce((v:number,c:any)=>Math.max(v,c.start+(c.out-c.in)/c.speed),0))
      if(data.archived){found.set(id,{archived:true});continue}
      found.set(id,{id,name,duration:Math.floor(len/60)+':'+String(len%60).padStart(2,'0'),aspect:data.aspect,count:data.clips.length,cover:data.media.find((m:any)=>m.thumb)?.thumb})
    }catch{ /* la révision précédente reste lisible */ }
  }
  return [...found.values()].filter(x=>!x.archived)
}
export async function readProject(id:string){
  for(const f of rows().filter(f=>f.name.split('.')[1]===id)){
    try{
      const {data}=JSON.parse(await f.text())
      return data
    }catch{}
  }
  throw Error('Aucune révision lisible')
}
export async function load(id:string){activate(await readProject(id))}
export async function projectAction(p:Project,op:string,name=''){
  const data=await readProject(p.id)
  if(op==='duplicate')return save({id:newId('p'),name:p.name+' · copie'},data)
  if(op==='archive')data.archived=true
  await save({id:p.id,name:name||p.name},data)
}
let tail=Promise.resolve()
export function save(p:Project,data:any=snapshot()){
  const json=JSON.stringify({name:p.name,data})
  const task=tail.then(async()=>{
    const old=rows().filter(f=>f.name.split('.')[1]===p.id)
    const time=Math.max(Date.now(),Number(old[0]?.name.split('.')[0]||0)+1)
    const f=new File(records,time+'.'+p.id+'.tmp')
    f.create()
    await f.write(json)
    await f.move(new File(records,time+'.'+p.id+'.json'))
    for(const entry of old.slice(1))entry.delete()
  })
  tail=task.catch(()=>{})
  return task
}
function target(name:string,type:string){
  const ext=name?.match(/\.([a-z0-9]{1,6})$/i)?.[1]||({audio:'mp3',image:'jpg',video:'mp4'} as any)[type]
  return new File(root,newId('asset')+'.'+ext)
}
export async function importAsset(a:any,type:string){
  const name=a.fileName||a.name||a.uri.split('/').pop()
  const file=target(name,type)
  await new File(a.uri).copy(file)
  try{
    const info=type==='image'?{...(engine.photo?await engine.photo(file.uri):{}),duration:null,hasAudio:false}:await engine.probe(file.uri)
    if(type==='image'&&a.width&&a.height){info.width=a.width;info.height=a.height}
    if(type==='audio'&&info.hasAudio===false)throw Error('Ce fichier ne contient pas de piste audio lisible.')
    if(type!=='image'&&!(info.duration>0))throw Error('Durée inconnue')
    return {id:newId('m'),name,type,...info,file:file.name,mime:a.mimeType||file.type}
  }catch(e){file.delete();throw e}
}
type Handle=ReturnType<File['open']>
async function stream(src:Handle,dst:Handle,n:number){
  while(n>0){
    const b=await src.readBytes(Math.min(1048576,n))
    if(!b.length)throw Error('Archive tronquée')
    await dst.writeBytes(b)
    n-=b.length
  }
}
const magic='STUDIO1\n'
export async function readArchive(file:File){
  const src=file.open(FileMode.ReadOnly), created:File[]=[]
  try{
    const decode=new TextDecoder()
    const head=await src.readBytes(12)
    if(head.length!==12||decode.decode(head.slice(0,8))!==magic)throw Error('Fichier .motionlab attendu')
    const n=new DataView(head.buffer,head.byteOffset).getUint32(8,true)
    if(n>64*1024*1024||n>file.size-12)throw Error('En-tête illisible')
    const archive=JSON.parse(decode.decode(await src.readBytes(n)))
    validate(archive,file.size-12-n)
    const {data,files}=archive
    for(const f of files){
      const m=data.media.find((a:any)=>a.id===f.id)
      const out=target(String(m.name||''),m.type)
      out.create()
      created.push(out)
      const dst=out.open()
      try{await stream(src,dst,f.size)}finally{dst.close()}
      for(const field of ['url','previewUrl','audioUrl','native','proxyFile','proxyState','file']) delete m[field]
      if(!/^data:image\/(jpeg|png|webp);base64,/i.test(m.thumb))delete m.thumb
      m.file=out.name
      m.mime=f.type
      if(m.type!=='image')Object.assign(m,await engine.probe(out.uri))
    }
    const p={id:newId('p'),name:String(archive.name||'Import')+' · copie'}
    await save(p,data)
    activate(data)
    return p
  }catch(e){for(const f of created)if(f.exists)f.delete();throw e}
  finally{src.close()}
}
export async function archive(p:Project){
  const data=snapshot()
  const files=data.media.map((m:any)=>({id:m.id,size:new File(root,m.file).size,type:m.mime||''}))
  const header=new TextEncoder().encode(JSON.stringify({name:p.name,data:{...data,media:data.media.map(({file,...m}:any)=>m)},files}))
  const prefix=new Uint8Array(12)
  prefix.set(new TextEncoder().encode(magic))
  new DataView(prefix.buffer).setUint32(8,header.length,true)
  const out=new File(Paths.cache,newId('MotionLab')+'.motionlab')
  out.create()
  const dst=out.open()
  try{
    await dst.writeBytes(prefix)
    await dst.writeBytes(header)
    for(const m of data.media){
      const file=new File(root,m.file), src=file.open(FileMode.ReadOnly)
      try{await stream(src,dst,file.size)}finally{src.close()}
    }
    return out.uri
  }finally{dst.close()}
}
