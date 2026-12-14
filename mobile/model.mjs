import {modelPose} from '../src/modelpreview.js'
import {lookOf} from '../src/effects.js'
import {modelCuts, modelTiming,transitionSource} from '../src/cut.js'
import {previewRate} from '../src/previewrate.js'
import {state,checkpoint,montageStart,createTrack,newId,mainVideoTrackId} from '../src/state.js'

// Coordonnées normalisées des cadres, de gauche à droite puis de haut en bas.
export const layouts={
  'Duo vertical':[[0,0,.495,1],[.505,0,.495,1]],
  'Duo horizontal':[[0,0,1,.495],[0,.505,1,.495]],
  'Portrait et détail':[[0,0,1,1],[.57,.58,.38,.37]],
  'Trois plans':[[0,0,1,.55],[0,.56,.495,.44],[.505,.56,.495,.44]],
  'Triptyque':[[0,0,1,.325],[0,.3375,1,.325],[0,.675,1,.325]],
  'Mosaïque':[[0,0,.495,.495],[.505,0,.495,.495],[0,.505,.495,.495],[.505,.505,.495,.495]]
}
export function assemble(name,media){
  const cells=layouts[name]
  if(media.length!==cells.length)throw Error('Choisis '+cells.length+' médias dans l’ordre des cadres')
  const start=montageStart(),linkId=newId('model')
  const out=Math.min(6,...media.map(m=>m.type==='image'?6:m.duration))
  checkpoint()
  state.media.push(...media)
  cells.forEach(([x,y,w,h],i)=>{
    const track=i?createTrack('video').id:mainVideoTrackId()
    const c={id:newId('c'),mediaId:media[i].id,track,linkId,modelId:linkId,modelName:name,
      start,in:0,out,speed:1,volume:0,scale:1,x:x+w/2-.5,y:y+h/2-.5,opacity:1,
      frame:{w,h,r:.035,z0:i%2?1.12:1,z1:i%2?1:1.12},animIn:{type:'fade',dur:.2+i*.08}}
    state.clips.push(c)
    if(!i)state.selectedId=c.id
  })
  state.time=start
}

export const formats=['9:16','16:9','1:1','4:5','4:3','3:4','21:9']
export const transitions=['fade','slideLeft','slideRight','slideUp','slideDown','white','black','wipe','zoom','blur','circle']
export function validate({data,files},remaining){
  const valid=(ok)=>{ if(!ok) throw Error('Projet incomplet ou invalide') }
  valid(data && Array.isArray(data.media)&&Array.isArray(data.clips)&&Array.isArray(data.tracks)&&Array.isArray(files))
  valid(/^[1-9]\d{0,3}:[1-9]\d{0,3}$/.test(data.aspect) && /^#[\da-f]{6}$/i.test(data.background))
  const ratio=aspect(data.aspect)
  valid(ratio>=.25&&ratio<=4)
  for(const list of [data.media,data.tracks,data.clips,files]){
    valid(new Set(list.map(m=>m.id)).size===list.length && list.every(m=>typeof m.id==='string'&&m.id))
  }
  const sources=new Set(files.map(f=>f.id))
  for(const f of files){
    valid(Number.isSafeInteger(f.size)&&f.size>0&&f.size<=remaining)
    remaining-=f.size
  }
  valid(!remaining && files.length===data.media.length)
  for(const m of data.media) valid(sources.has(m.id)&&['video','audio','image'].includes(m.type))
  valid(data.tracks.some(t=>t.kind==='video')&&data.tracks.some(t=>t.kind==='audio'))
  for(const c of data.clips){
    valid(data.tracks.some(t=>t.id===c.track)&&(typeof c.text==='string'||sources.has(c.mediaId)))
    valid([c.start,c.in,c.out,c.speed,c.volume].every(Number.isFinite)&&c.start>=0&&c.in>=0&&c.out>c.in&&c.speed>0&&c.start+(c.out-c.in)/c.speed<=86400)
  }
}
export function aspect(a){ const [x,y]=a.split(':');return x/y }
export function buildPlan(s,platform,short=720){
  const ratio=aspect(s.aspect), width=Math.round(short*Math.max(1,ratio)/2)*2,height=Math.round(short*Math.max(1,1/ratio)/2)*2
  const sources=new Map(s.media.map(m=>[m.id,m]))
  const fps=previewRate(s.clips,sources)
  const {incoming}=modelCuts(s)
  const visual=[],audio=[],warnings=new Set()
  let length=0,frames=0
  for(const c of [...s.clips].sort((a,b)=>a.start-b.start)){
    const m=sources.get(c.mediaId),title=c.text!=null
    if(!title&&!m) throw Error('Média manquant')
    const duration=(c.out-c.in)/c.speed
    const part={file:m?.file,sourceDuration:Math.max(c.out,m?.duration||0),start:c.start,end:c.start+duration,from:c.in,to:c.out,speed:c.speed,track:c.track}
    length=Math.max(part.end,length)
    if(!title&&m.type!=='image'&&c.volume>0&&m.hasAudio!==false){
      audio.push({...part,volume:c.volume,fadeIn:c.fadeIn||0,fadeOut:c.fadeOut||0})
      if(c.enhance||c.denoise||c.isolate)warnings.add('traitement de voix')
      if(platform==='android'&&(c.fadeIn||c.fadeOut))warnings.add('fondus audio')
    }
    if(c.audioOnly||m?.type==='audio')continue
    const item={...part,z:-s.tracks.findIndex(t=>t.id===c.track),group:c.linkId,blurFill:c.bgFill==='blur'}
    if(title){
      item.title=c.style?.upper?c.text.toUpperCase():c.text
      item.color=c.style?.color||'#ffffff'
      item.size=Math.min(300,Math.max(10,c.style?.size||70))*short/1000
      if(c.style?.font||c.words||c.style?.element)warnings.add('typographie simplifiée')
    }else if(m.type==='image') item.imageFile=m.file
    const cut=incoming.get(c),prev=transitionSource(s.clips,c)
    if(cut)modelTiming(item,cut)
    else if(prev&&c.trans?.type!=='none'&&c.trans?.dur>0){
      item.transition=c.trans.type
      item.overlap=Math.min(c.start-prev.start,duration,c.trans.dur)
    }
    if(item.transition&&(!transitions.includes(item.transition)||platform==='android'))warnings.add('transition')
    const look=lookOf(c)
    for(const k of ['brightness','contrast','saturation','hue','sepia','blur'])item[k]=look[k]
    if(c.removeBg||c.stab||c.mask&&c.mask!=='none'||c.blend&&c.blend!=='source-over'||c.quality||c.chroma?.on||c.filter?.id||
      Object.keys(c.color||{}).some(k=>!['brightness','contrast','saturation'].includes(k)&&c.color[k]))warnings.add('effets avancés')
    const animated=c.motion||c.frame||c.keys?.length||[c.animIn,c.animOut,c.animLoop].some(a=>a&&a.type!=='none')
    const count=animated&&platform==='ios'?Math.ceil(duration*fps):1
    if((frames+=count)>36000)throw Error('Montage animé trop long pour cette version')
    item.poses=Array.from({length:count},(_,i)=>modelPose(c,c.start+i/fps,width,height,title?width:m.width||width,title?height:m.height||height,true))
    if(item.poses.some(p=>p.length!==15||!p.every(Number.isFinite)))throw Error('Position de calque invalide')
    if(platform==='android'&&(animated||!title&&(c.x||c.y)||c.rot||c.opacity!==1||c.flip||c.bgFill==='blur'))warnings.add('transformations')
    if(title){item.x=c.x||0;item.y=c.y||0}
    item.scale=c.scale||1
    item.cover=c.fit==='cover'
    visual.push(item)
  }
  if(platform==='android'&&s.background.toLowerCase()!=='#000000')warnings.add('couleur du fond')
  if(platform==='android'&&visual.some((a,i)=>a.title==null&&visual.slice(i+1).some(b=>b.title==null&&b.start<a.end-.001)))warnings.add('superposition vidéo')
  return {width,height,fps,visual,audio,length,background:s.background,warnings:[...warnings]}
}
