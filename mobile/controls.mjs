import {blockRows} from '../src/cut.js'
import {propsAt,setKeyed} from '../src/effects.js'

export function clock(seconds){
  const n=Math.max(0,Math.round(seconds*100))
  const two=x=>String(x).padStart(2,'0')
  return two(Math.floor(n/6000))+':'+two(Math.floor(n/100)%60)+'.'+two(n%100)
}

export const ruler=26, gap=5, soundHeight=38
export function trackLayout(state){
  const rows=blockRows(state)
  const main=state.tracks.find(t=>t.id==='V1'&&t.kind==='video')||state.tracks.filter(t=>t.kind==='video').at(-1)
  if(main&&!rows.some(r=>r.track===main)){
    rows.push({track:main,index:state.tracks.indexOf(main),clips:[]})
    rows.sort((a,b)=>a.index-b.index)
  }
  const sources=new Set(state.media.filter(m=>m.type==='video'&&m.hasAudio).map(m=>m.id))
  let top=ruler,addTop=ruler
  for(const row of rows){
    const video=row.track.kind==='video'
    row.height=video?70:56
    row.sound=video?row.clips.filter(c=>!c.linkId&&sources.has(c.mediaId)):[]
    if(row.track===main)addTop=top+(row.height-44)/2
    top+=row.height+gap+(row.sound.length?soundHeight+gap:0)
  }
  return {rows,addTop}
}

// Les clés de la copie restent indépendantes du projet jusqu'à la validation.
export function adjustedClip(clip,patch,time){
  const c={...clip,...patch}
  if(patch.rotation!=null||patch.zoom!=null){
    if(clip.keys)c.keys=clip.keys.map(k=>({...k}))
    if(patch.rotation!=null)setKeyed(c,'rot',patch.rotation,time)
    if(patch.zoom!=null)setKeyed(c,'scale',patch.zoom,time)
    delete c.rotation
    delete c.zoom
  }
  return c
}
export const rotationAt=(clip,time)=>propsAt(clip,time).rot||0
