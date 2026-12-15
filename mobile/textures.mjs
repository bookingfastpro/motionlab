import {layerFrames} from '../src/frameTiming.js'
import {titleIntro} from '../src/movieComposition.js'

// Les mouvements du calque sont appliqués par le compositeur. Ne recalculer
// le dessin lui-même que pendant son animation ou au changement de mot.
export function texturePlan(plan,item,c){
  const {width,height,fps}=plan
  const grid=item.firstFrame!=null?layerFrames(item,fps):null
  const intro=titleIntro(c)
  const timed=c.words?.length&&['mot','karaoke'].includes(c.style?.mode)
  const speed=c.style?.animSpeed||1
  const duration=(c.out-c.in)/c.speed
  const total=grid?.count??Math.max(1,Math.ceil(duration*fps-1e-7))
  const at=i=>c.in+(grid?grid.at(i)-c.start:i/fps)*c.speed
  let count=total
  if(!timed&&intro!=null){
    // Inclure la première image stabilisée même si l'entrée se termine entre deux images.
    count=1
    while(count<total&&(at(count-1)-c.in)*speed<intro)count++
  }
  if(duration>60&&count>60*fps&&(!grid||!timed||intro!==0))throw Error('Découpe les titres animés de plus de 60 secondes.')
  let frames
  if(grid&&timed&&intro===0){
    frames=[]
    let word=0,previous=0
    for(let i=0;i<count;i++){
      const time=at(i)
      if(word<c.words.length&&time>=c.words[word].start){
        do{word++}while(word<c.words.length&&time>=c.words[word].start)
        previous=i
      }
      frames.push(previous)
    }
  }
  // Un déplacement d'un nombre entier d'images conserve les mêmes dessins.
  const phase=grid?Math.round((grid.first-c.start*fps)*1e7):0
  const timing=intro===0&&!timed?null:[c.speed,c.in,c.out,fps,count,phase,
    item.cutAt!=null?item.cutAt-c.start:null,item.cutDuration,item.overlap]
  const key=JSON.stringify([width,height,c.text,c.style,c.words,timing])
  return {count,at,key,frames}
}

export function textureIndex(item,clip,time){
  const index=item.firstFrame!=null?Math.round(time*item.textureRate)-item.firstFrame:
    Math.floor((time-clip.start)*item.textureRate)
  const i=Math.min(item.textureCount-1,Math.max(0,index))
  return item.textureFrames?.[i]??i
}

// Recouvrir l'écriture d'un PNG par le dessin du suivant. Attendre toutes
// les écritures lancées avant de nettoyer après une erreur ou une annulation.
export async function writeFrames(count,frames,write,active,report,idle=()=>false){
  let last=performance.now()
  for(let i=0;i<count;){
    if(!active())return false
    const pending=[]
    const background=idle()
    while(i<count&&pending.length<(background?1:3)){
      const index=i++
      if(!frames||frames[index]===index)pending.push(write(index))
    }
    const results=await Promise.allSettled(pending)
    for(const result of results)if(result.status==='rejected')throw result.reason
    report?.(i,count)
    // Les écritures asynchrones rendent déjà la main au thread d'interface.
    if(i<count&&(background||performance.now()-last>80)){
      await new Promise(resolve=>setTimeout(resolve,background?24:0))
      last=performance.now()
    }
  }
  return active()
}

// Propriétaire uniquement des PNG d'export. Le projet et les textures de
// l'aperçu ont une durée de vie indépendante. Aucune éviction pendant le rendu.
export function overlayCache(discard,maxBytes=64*1024*1024,maxFiles=1200){
  const saved=new Map(),used=new Map()
  return {
    find(key){
      const current=used.get(key)
      if(current)return current.name
      const item=saved.get(key)
      if(!item||!item.files.every(file=>file.exists))return
      used.set(key,item)
      return item.name
    },
    add(key,name,files,bytes){used.set(key,{name,files,bytes})},
    finish(){
      for(const [key,item] of saved)if(used.get(key)!==item)discard(item.files)
      saved.clear()
      let bytes=0,count=0
      for(const [key,item] of used){
        if(bytes+item.bytes>maxBytes||count+item.files.length>maxFiles){
          discard(item.files)
          continue
        }
        saved.set(key,item)
        bytes+=item.bytes
        count+=item.files.length
      }
      used.clear()
    },
    clear(){
      for(const item of new Set([...saved.values(),...used.values()]))discard(item.files)
      saved.clear()
      used.clear()
    }
  }
}

// Seuls les titres autonomes sont anticipés. Leurs poses sont calculées
// normalement à l'export, le cache ne partage que les pixels du dessin.
export function warmPlan(settings,clips){
  const {fps,width,height}=settings
  let remaining=120
  const visual=[]
  for(const c of clips){
    if(c.text==null||c.linkId||c.trans?.dur||c.audioOnly)continue
    const item={clipId:c.id,title:c.text,start:c.start,end:c.start+(c.out-c.in)/c.speed,firstFrame:0}
    const {count,frames}=texturePlan(settings,item,c)
    const cost=frames?new Set(frames).size:count
    if(cost>remaining)continue
    remaining-=cost
    visual.push(item)
    if(!remaining)break
  }
  return {fps,width,height,visual,audio:[]}
}

// Une validation reprend le travail en cours. Un changement de réglage
// abandonne les calculs, sans supprimer les séquences déjà terminées.
export function exportWarmup(prepare){
  let cancelled=false,owner=null
  const active=()=>owner?owner.active():!cancelled
  const task=Promise.resolve().then(()=>prepare(active,()=>!owner,label=>owner?.report(label))).catch(()=>{})
  return {
    cancel(){cancelled=true},
    claim(active,report){owner={active,report};return task}
  }
}
