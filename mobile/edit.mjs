import {clipEnd,clipGroup,closeFirstTrim,sourceDuration,state,timelineRows} from '../src/state.js'
import {insertionPlan} from '../src/reorder.js'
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
export function beginDrag(id,handle){
  const blocks=timelineRows().find(r=>r.clips.some(x=>x.id===id))?.clips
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
    return (seconds,pointer,previous)=>{
      const proposed=Math.max(0,b.start+seconds)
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
    state.time=plan.time
  }
  state.selectedId=id
}
