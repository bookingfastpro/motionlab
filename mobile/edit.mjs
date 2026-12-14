import {clipEnd,clipGroup,closeFirstTrim,sourceDuration,state,timelineRows} from '../src/state.js'
import {insertionPlan} from '../src/reorder.js'
export function dragPlan(id,handle,seconds,pointer){
  const blocks=timelineRows().find(r=>r.clips.some(x=>x.id===id))?.clips
  if(!blocks)return
  const sorted=blocks.map(c=>({id:c.id,start:c.start,end:clipEnd(c)})).sort((a,b)=>a.start-b.start)
  const c=state.clips.find(x=>x.id===id)
  const index=sorted.findIndex(x=>x.id===id),b=sorted[index]
  const near=sorted[index-1],next=sorted[index+1]
  if(handle==='move'){
    const proposed=Math.max(0,b.start+seconds)
    const insert=insertionPlan(sorted,id,pointer,proposed,.08)
    return {positions:insert?.positions||new Map([[id,proposed]]),time:insert?.start??proposed}
  }
  if(c.linkId)return
  if(handle==='left'){
    const dt=Math.max(-c.in/c.speed,(near?.end||0)-b.start,Math.min(seconds,b.end-b.start-.08))
    return {trim:{start:b.start+dt,in:c.in+dt*c.speed,out:c.out},time:b.start+dt}
  }
  const max=(sourceDuration(c)??Infinity)-c.out
  const dt=Math.min(max/c.speed,(next?.start??Infinity)-b.end,Math.max(seconds,b.start-b.end+.08))
  return {trim:{start:b.start,in:c.in,out:c.out+dt*c.speed},time:b.end+dt-.01}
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
