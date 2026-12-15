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
  const key=JSON.stringify([width,height,c.text,c.style,c.words,c.speed,c.in,c.out,
    fps,count,phase,item.cutAt!=null?item.cutAt-c.start:null,item.cutDuration,item.overlap])
  return {count,at,key,frames}
}

export function textureIndex(item,clip,time){
  const index=item.firstFrame!=null?Math.round(time*item.textureRate)-item.firstFrame:
    Math.floor((time-clip.start)*item.textureRate)
  const i=Math.min(item.textureCount-1,Math.max(0,index))
  return item.textureFrames?.[i]??i
}
