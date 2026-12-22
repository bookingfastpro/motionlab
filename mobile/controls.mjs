import {blockRows} from '../src/cut.js'
import {selectedLane,blockAt} from '../src/playheadSelection.js'
import {clipEnd} from '../src/state.js'
import {propsAt,setKeyed} from '../src/effects.js'

// Remplir ou ajuster selon ce qui est réellement affiché : position, taille et
// rotation comprises. `next` vaut null quand le bouton n'aurait aucun effet.
export function cadrage(clip,time,width,height,mediaWidth,mediaHeight){
  if(!(mediaWidth>0&&mediaHeight>0)||clip.frame)return null
  const v=propsAt(clip,time),angle=(v.rot||0)*Math.PI/180
  const cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle))
  const box=fit=>{
    const k=(fit==='cover'?Math.max:Math.min)(width/mediaWidth,height/mediaHeight)
    return [mediaWidth*k,mediaHeight*k]
  }
  const same=(a,b)=>Math.abs(a-b)<.005
  // Chaque coin du projet doit tomber dans la vidéo, dans le repère de celle-ci.
  const [w,h]=box(clip.fit).map(x=>x*v.scale/2)
  const filled=[[-1,-1],[1,-1],[1,1],[-1,1]].every(([a,b])=>{
    const x=(a/2-v.x)*width,y=(b/2-v.y)*height
    return Math.abs(x*Math.cos(angle)+y*Math.sin(angle))<=w+width*.004&&
      Math.abs(y*Math.cos(angle)-x*Math.sin(angle))<=h+height*.004
  })
  const fit=filled?'contain':'cover',[bw,bh]=box(fit)
  const scale=filled?Math.min(width/(bw*cos+bh*sin),height/(bw*sin+bh*cos)):
    Math.max((width*cos+height*sin)/bw,(width*sin+height*cos)/bh)
  const [ow]=box(clip.fit)
  const idle=same(v.x,0)&&same(v.y,0)&&same(ow*v.scale/(bw*scale),1)
  return {filled,next:idle?null:{fit,x:0,y:0,scale:same(scale,1)?1:Math.min(8,scale)}}
}

export function clock(seconds){
  const n=Math.max(0,Math.round(seconds*100))
  const two=x=>String(x).padStart(2,'0')
  return two(Math.floor(n/6000))+':'+two(Math.floor(n/100)%60)+'.'+two(n%100)
}

// Le panneau recouvre d’abord la timeline. Seul le dépassement réduit
// l’aperçu et déplace les commandes de lecture.
export function editorSheet(body,tray,stage,ios,keyboard=0){
  if(!tray)return {height:body*(ios ? .5 : .6),lift:0}
  const available=tray+stage
  const reserve=ios&&!keyboard?Math.min(stage,body*.30):70
  const target=ios?Math.max(286,body*.5,keyboard?keyboard+226:0):body*.6
  const height=Math.min(target,Math.max(180,available-reserve))
  return {height,lift:Math.max(0,height-tray)}
}

export const ruler=26, gap=5, soundHeight=38, videoHeight=62
// Réserver de chaque côté une marge tactile dans le parent des poignées.
// Les secondes et les pixels de l'image restent indépendants de cette marge.
export const trimGrip=22
export function blockFrame(start,duration,px,editable){
  const grip=editable?trimGrip:0
  const content=editable?duration*px:Math.max(3,duration*px-1)
  return {left:trimGrip+start*px-grip,width:content+2*grip,grip}
}
// Étiquette affichée pendant le rognage, pour ne pas le confondre avec un déplacement.
export function trimNote(c,trim,side){
  const secs=v=>v.toFixed(1).replace('.',',')+' s'
  const cut=side==='left'?(trim.in-c.in)/c.speed:(c.out-trim.out)/c.speed
  const where=side==='left'?'le début':'la fin'
  const what=Math.abs(cut)<.05?'Rogner '+where:cut>0?'Rogner '+where+' −'+secs(cut):'Rallonger '+where+' +'+secs(-cut)
  return '✂ '+what+' · '+secs((trim.out-trim.in)/c.speed)
}
// Les titres, éléments et sous-titres sont des clips texte sur des pistes vidéo.
export function compactBlock(track,clip){
  return track.kind==='audio'||(!clip.linkId&&(clip.text!=null||!!clip.audioOnly))
}
export function trackLayout(state){
  const rows=blockRows(state)
  const main=state.tracks.find(t=>t.id==='V1'&&t.kind==='video')||state.tracks.filter(t=>t.kind==='video').at(-1)
  if(main&&!rows.some(r=>r.track===main)){
    rows.push({track:main,index:state.tracks.indexOf(main),clips:[]})
    rows.sort((a,b)=>a.index-b.index)
  }
  let top=ruler,addTop=ruler,viewport=ruler
  for(const row of rows){
    const video=row.track.kind==='video'
    const compact=!video||(row.clips.length>0&&row.clips.every(c=>compactBlock(row.track,c)))
    row.top=top
    row.height=compact?soundHeight:videoHeight
    // Le son d'une vidéo n'a pas de ligne à lui tant qu'il n'est pas séparé (il devient alors un clip audio).
    row.sounds=[]
    if(row.track===main)addTop=top+(row.height-44)/2
    const spacing=gap
    top+=row.height+spacing
    // Conserver l'espace alloué à la timeline, indépendamment des blocs plus fins.
    viewport+=(video?70:56)+spacing
  }
  return {rows,addTop,viewport}
}

// Figer la ligne au début du geste, y compris pendant le défilement par inertie.
export function scrubLane(rows,state){
  if(!state.selectedId)return null
  const clip=state.clips.find(c=>c.id===state.selectedId)
  const soundOnly=state.soundSel===state.selectedId
  const lane=selectedLane(rows,clip,soundOnly,clipEnd)
  if(!lane.length)return null
  return (time,current)=> {
    const id=blockAt(lane,time,current)
    return id===current?null:{id,soundOnly}
  }
}

// Les lignes de son ne sont jamais des destinations, mais leur hauteur
// compte dans le trajet. Le seuil part du centre du bloc saisi.
export function modelLane(rows,id){
  const origin=rows.find(r=>r.clips.some(c=>c.id===id&&c.linkId))
  if(!origin)return ()=>null
  const lanes=rows.filter(r=>r.track.kind==='video'&&!r.clips.some(c=>c.caption)&&
    (r===origin||r.track.id==='V1'||!r.clips.length||r.clips.some(c=>c.linkId||c.text==null)))
  if(!lanes.includes(origin)||lanes.length<2)return ()=>null
  return dy=>{
    const y=Math.min(lanes.at(-1).top+lanes.at(-1).height,Math.max(lanes[0].top,origin.top+origin.height/2+dy))
    const target=lanes.find(r=>y>=r.top-gap/2&&y<r.top+r.height+gap/2)
    return target&&target!==origin?{track:target.track.id,shift:target.top-origin.top}:null
  }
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

// Les décors générés (souvent un aplat blanc) ne sont pas des rushs.
export function visualAt(state,selected){
  const valid=c=>{
    if(!c||c.audioOnly||c.text!=null)return false
    const media=state.media.find(m=>m.id===c.mediaId)
    return media&&!media.gen&&(media.type==='video'||media.type==='image')
  }
  if(valid(selected)&&!selected.linkId)return selected
  const tracks=new Map(state.tracks.map((t,i)=>[t.id,i]))
  let best,nearest=Infinity
  for(const c of state.clips){
    if(!valid(c))continue
    const end=c.start+(c.out-c.in)/c.speed
    const delta=state.time<c.start?c.start-state.time:state.time>=end?state.time-end+.00001:0
    if(delta<nearest||(delta===nearest&&tracks.get(c.track)<tracks.get(best.track))){
      best=c;nearest=delta
    }
  }
  return best
}
export function sourceTime(clip,time){
  return Math.max(clip.in,Math.min(clip.out-.001,clip.in+(time-clip.start)*clip.speed))
}
export function demoTime(ms,duration){
  const frame=Math.round(ms*60/1000)
  return (frame%Math.max(1,Math.round(duration*60)))/60
}

// L'interface rejoint les mesures de l'encodeur sans dépasser sa progression.
export function exportStep(current,reported,done,dt){
  const target=done?1:Math.max(current,Math.min(.99,Number.isFinite(reported)?reported:0))
  const next=target-(target-current)*Math.exp(-Math.max(0,dt)/(done?45:100))
  return target-next<.0005?target:next
}
