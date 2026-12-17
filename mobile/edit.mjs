import {clipEnd,clipGroup,closeFirstTrim,sourceDuration,state,timelineRows,clipType,mediaOf} from '../src/state.js'

// Son des clips vidéo, y compris le son séparé d'une vidéo. Musiques, bruitages et voix off ne sont pas touchés.
function videoSounds(){
  return state.clips.filter(c=>(c.audioOnly?!!c.extractedFrom:clipType(c)==='video')&&mediaOf(c)?.hasAudio!==false)
}
/** Vrai si tous les clips vidéo sont muets. */
export function clipSoundsMuted(){
  const clips=videoSounds()
  return clips.length>0&&clips.every(c=>!c.volume)
}
/** Coupe le son de tous les clips vidéo, ou le rétablit à son niveau précédent. */
export function toggleClipSounds(){
  const clips=videoSounds()
  if(!clipSoundsMuted()){
    for(const c of clips)if(c.volume){c.soundBefore=c.volume;c.volume=0}
    return true
  }
  // Rétablir seulement les sons coupés par ce bouton ; s'il n'y en a aucun, tout remettre à 100 %.
  const saved=clips.filter(c=>c.soundBefore>0)
  for(const c of saved.length?saved:clips)c.volume=c.soundBefore>0?c.soundBefore:1
  for(const c of clips)delete c.soundBefore
  return false
}
import {insertionPlan} from '../src/reorder.js'
import {assignModelRow} from './lanes.mjs'
// Une tolérance en points garde le même toucher à chaque niveau de zoom.
// Une fois collé, il faut s'éloigner un peu plus pour libérer le bord.
function magnet(value,targets,previous,pps){
  let best=null, distance=Infinity
  for(const t of targets){
    if(!Number.isFinite(t.at))continue
    const d=Math.abs(t.at-value)*pps
    const held=t.edge===previous
    if(d>(held?18:12))continue
    // Dans un intervalle étroit, le bord opposé reste accessible.
    const score=held?Math.max(.5,d-5):d
    if(score<distance){best=t;distance=score}
  }
  return best
}

// Pendant le glissement les pistes et les points d'insertion sont immuables.
export function beginDrag(id,handle,rows=timelineRows()){
  const blocks=rows.find(r=>r.clips.some(x=>x.id===id))?.clips
  if(!blocks)return ()=>undefined
  const sorted=blocks.map(c=>({id:c.id,start:c.start,end:clipEnd(c)})).sort((a,b)=>a.start-b.start)
  const c=state.clips.find(x=>x.id===id)
  const index=sorted.findIndex(x=>x.id===id),b=sorted[index]
  const near=sorted[index-1],next=sorted[index+1]
  const duration=b.end-b.start, px=state.pps
  const left=near?.end??0, right=next?.start??Infinity
  if(handle==='move'){
    // Les bords des espaces libres assez larges, y compris au-delà du dernier rush.
    const others=sorted.filter(x=>x.id!==id)
    const targets=[]
    for(let i=0;i<=others.length;i++){
      const lo=others[i-1]?.end??0,hi=others[i]?.start??Infinity
      if(hi-lo<duration-1e-7)continue
      targets.push({at:lo,edge:lo})
      if(Number.isFinite(hi))targets.push({at:hi-duration,edge:hi})
    }
    const gaps=new Map()
    if(c.linkId)for(const {track,clips} of rows){
      if(track.kind!=='video'||clips===blocks||clips.some(x=>x.caption))continue
      // Respecter les calques qui sont masqués dans un autre bloc lié.
      const taken=[...clips,...state.clips.filter(x=>x.track===track.id&&x.linkId&&x.linkId!==c.linkId)]
      const spaces=[]
      let end=0
      for(const x of taken.sort((a,b)=>a.start-b.start)){
        if(x.start-end>=duration-1e-7)spaces.push([end,x.start-duration])
        end=Math.max(end,clipEnd(x))
      }
      spaces.push([end,Infinity])
      gaps.set(track.id,spaces)
    }
    return (seconds,pointer,previous,lane)=>{
      const proposed=Math.max(0,b.start+seconds)
      const spaces=lane&&gaps.get(lane.track)
      if(spaces){
        // Un changement de piste ne décale jamais les blocs de la piste d'arrivée.
        let closest=Infinity
        const edges=[]
        for(const [lo,hi] of spaces){
          const pos=Math.max(lo,Math.min(proposed,hi))
          if(Math.abs(pos-proposed)<Math.abs(closest-proposed))closest=pos
          edges.push({at:lo,edge:lo},{at:hi,edge:hi+duration})
        }
        const hit=magnet(closest,edges,previous,px)
        const time=hit?.at??closest
        return {positions:new Map([[id,time]]),time,snap:hit?.edge,lane}
      }
      const insert=insertionPlan(sorted,id,pointer,proposed,0)
      if(insert&&insert.to!==index)return {positions:insert.positions,time:insert.start}
      // Un petit dépassement ne doit pas ramener le bloc à sa position initiale.
      const pinned=insert&&right-left>=duration-1e-7?
        Math.max(left,Math.min(right-duration,proposed)):proposed
      const hit=magnet(pinned,targets,previous,px)
      const time=hit?.at??pinned
      return {positions:new Map([[id,time]]),time,snap:hit?.edge}
    }
  }
  if(c.linkId)return ()=>undefined
  if(handle==='left'){
    const min=Math.max(b.start-c.in/c.speed,left),max=b.end-.08
    return (seconds,pointer,previous)=>{
      const raw=Math.max(min,Math.min(b.start+seconds,max))
      const hit=left>=min&&left<=max&&(b.start>left+1e-7||raw===left)?magnet(raw,[{at:left,edge:left}],previous,px):null
      const start=hit?.at??raw
      return {trim:{start,in:Math.max(0,c.in+(start-b.start)*c.speed),out:c.out},time:start,snap:hit?.edge}
    }
  }
  const max=Math.min(b.end+(sourceDuration(c)-c.out)/c.speed,right)
  return (seconds,pointer,previous)=>{
    const raw=Math.min(max,Math.max(b.end+seconds,b.start+.08))
    const hit=right<=max&&right>=b.start+.08&&(b.end<right-1e-7||raw===right)?magnet(raw,[{at:right,edge:right}],previous,px):null
    const end=hit?.at??raw
    return {trim:{start:b.start,in:c.in,out:c.out+(end-b.end)*c.speed},time:end-.01,snap:hit?.edge}
  }
}
export function dragPlan(id,handle,seconds,pointer){
  return beginDrag(id,handle)(seconds,pointer)
}
export function applyDrag(id,plan){
  if(plan.trim){
    const c=state.clips.find(x=>x.id===id)
    const original={...c}
    Object.assign(c,plan.trim)
    state.time=plan.time
    closeFirstTrim(c,original)
  }else{
    plan.positions.forEach((start,id)=>clipGroup(state.clips.find(x=>x.id===id)).moveTo(start))
    if(plan.lane)assignModelRow(clipGroup(state.clips.find(x=>x.id===id)),plan.lane.track)
    state.time=plan.time
  }
  state.selectedId=id
}
