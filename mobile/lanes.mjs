import {state,clipEnd,createTrack,mainVideoTrackId,montageStart,timelineRows,checkpoint,newId} from '../src/state.js'
import {clipOf} from '../src/montages.js'

const epsilon=1e-6

// La fin d'un modèle inclut les titres liés, même après sa dernière image.
export function modelPlacement(){
  let start=montageStart(),track=mainVideoTrackId()
  for(const row of timelineRows())for(const c of row.clips){
    if(c.linkId&&clipEnd(c)>=start-epsilon){
      start=Math.max(start,clipEnd(c))
      track=row.track.id
    }
  }
  return {start,track}
}

// La piste visible sert de base. Insérer les calques manquants juste au-dessus,
// en dessous des titres, sous-titres ou autres éléments déjà présents.
export function modelTracks(start,end,count,base,ignoreLink=null,tracks=state.tracks){
  const lanes=tracks.filter(t=>t.kind==='video').reverse()
  const busy=new Set()
  for(const c of state.clips){
    if(ignoreLink&&c.linkId===ignoreLink)continue
    if(c.caption||(c.start<end-epsilon&&clipEnd(c)>start+epsilon))busy.add(c.track)
  }
  const pos=lanes.findIndex(t=>t.id===base)
  const out=[]
  for(let i=pos;i>=0&&i<lanes.length&&out.length<count;i++){
    const lane=lanes[i]
    if(busy.has(lane.id)||(out.length&&lane.manual))break
    out.push(lane.id)
  }
  while(out.length<count){
    const lower=out.at(-1)
    const lane=createTrack('video',tracks)
    if(lower){
      tracks.splice(tracks.indexOf(lane),1)
      tracks.splice(tracks.findIndex(t=>t.id===lower),0,lane)
    }
    out.push(lane.id)
  }
  return out
}

export function assignModelRow(group,base){
  const ids=new Set(group.parts.map(c=>c.track))
  const original=state.tracks.filter(t=>ids.has(t.id)).reverse()
  const lanes=modelTracks(group.start,group.end,original.length,base,group.parts[0].linkId)
  const mapping=new Map(original.map((t,i)=>[t.id,lanes[i]]))
  for(const c of group.parts)c.track=mapping.get(c.track)
}

export function insertModel(model,layers,media,decos){
  acceptModel(modelDraft(model,layers,media,decos))
}

export function modelDraft(model,layers,media,decos){
  const {start,track}=modelPlacement()
  const linkId=newId('model')
  const levels=[]
  for(const [i,l] of layers.entries()){
    let level=0
    for(let j=0;j<i;j++)if(l.t0<layers[j].t1&&l.t1>layers[j].t0)level=Math.max(level,levels[j]+1)
    levels.push(level)
  }
  const draft={start,end:start+model.dur,tracks:state.tracks.slice(),clips:[],
    media:[...media.filter(m=>!state.media.some(old=>old.id===m.id)),...decos.filter(Boolean)]}
  const tracks=modelTracks(start,draft.end,Math.max(...levels)+1,track,null,draft.tracks)
  for(const [i,l] of layers.entries()){
    const m=decos[i]||media[l.slot]
    const speed=m?.type==='video'?Math.min(1,m.duration/(l.t1-l.t0)):1
    const c={...clipOf(l,start,speed),track:tracks[levels[i]],modelId:linkId,linkId,modelName:model.name,mediaId:m?.id||null,volume:0}
    if(l.kind==='text')Object.assign(c,{text:l.text,style:l.style})
    if(l.kind==='slot')c.frame=l.frame
    if(l.wide>1)c.fit='cover'
    draft.clips.push(c)
  }
  return draft
}

export function acceptModel(draft){
  checkpoint()
  state.tracks=draft.tracks
  state.media.push(...draft.media)
  state.clips.push(...draft.clips)
  state.selectedId=null
  state.soundSel=null
  state.time=draft.start
}
