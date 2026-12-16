import {modelPose} from '../src/modelpreview.js'
import {layerFrames} from '../src/frameTiming.js'
import {mobileLook} from './look.mjs'
import {animFx,BLENDS,MASKS} from '../src/effects.js'
import {modelCuts, modelTiming,transitionSource} from '../src/cut.js'
import {previewRate} from '../src/previewrate.js'
import {iosTransitions} from '../src/movieComposition.js'
import {TRANS} from '../src/transitions.js'
import {designKeys,designFrames} from '../src/motionCuts.js'
import {state,checkpoint,newId} from '../src/state.js'
import {modelPlacement,modelTracks} from './lanes.mjs'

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
  const {start,track:base}=modelPlacement(),linkId=newId('model')
  const out=Math.min(6,...media.map(m=>m.type==='image'?6:m.duration))
  checkpoint()
  state.media.push(...media)
  const tracks=modelTracks(start,start+out,cells.length,base)
  cells.forEach(([x,y,w,h],i)=>{
    const track=tracks[i]
    const c={id:newId('c'),mediaId:media[i].id,track,linkId,modelId:linkId,modelName:name,
      start,in:0,out,speed:1,volume:0,scale:1,x:x+w/2-.5,y:y+h/2-.5,opacity:1,
      frame:{w,h,r:.035,z0:i%2?1.12:1,z1:i%2?1:1.12},animIn:{type:'fade',dur:.2+i*.08}}
    state.clips.push(c)
    if(!i)state.selectedId=c.id
  })
  state.time=start
}

export const formats=['9:16','16:9','1:1','4:5','4:3','3:4','21:9']
export const transitions=[...iosTransitions,...designKeys]
const androidTransitions=['fade','slideLeft','slideRight','slideUp','slideDown','zoom']
const supported=platform=>platform==='ios'?transitions:androidTransitions
export function transitionOptions(platform){
  return ['none',...supported(platform)].map(type=>({type,label:TRANS[type].name,dur:TRANS[type].dur||0}))
}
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
// Le compositeur natif attend toujours six chiffres, y compris pour les
// anciens projets dont les cadres utilisent les raccourcis CSS #fff, #abc…
export function rgbHex(value){
  return /^#[a-f0-9]{3}$/i.test(value)?'#'+[...value.slice(1)].map(ch=>ch+ch).join(''):value
}
export function aspect(a){ const [x,y]=a.split(':');return x/y }
export function outputSize(format,short){
  const ratio=aspect(format)
  const scale=Math.min(short,3840/Math.max(ratio,1/ratio))
  return {width:Math.round(scale*Math.max(1,ratio)/2)*2,height:Math.round(scale*Math.max(1,1/ratio)/2)*2}
}
export function exportSettings(format,short,fps,mbps=0){
  if(![720,1080,1440,2160].includes(short)||![24,25,30,50,60,120].includes(fps)||
     !Number.isInteger(mbps)||mbps<0||mbps>120)throw Error('Réglages d’export invalides')
  const {width,height}=outputSize(format,short)
  const recommended=Math.round(Math.max(5,Math.min(100,12*(width*height/2073600)*(fps/30)**.75)))
  return {width,height,short,fps,recommended,bitrate:(mbps||recommended)*1000000}
}
/** @param {{fps?: number,bitrate?: number}|null} [settings] */
export function buildPlan(s,platform,short=720,settings=null){
  const {width,height}=outputSize(s.aspect,short)
  const sources=new Map(s.media.map(m=>[m.id,m]))
  const interpolated=platform==='ios'&&s.clips.some(c=>c.retime&&c.speed<1&&!c.audioOnly)
  const fps=settings?.fps??(interpolated?60:previewRate(s.clips,sources))
  const {incoming}=modelCuts(s)
  const visual=[],audio=[],warnings=new Set()
  let length=0,frames=0
  for(const c of [...s.clips].sort((a,b)=>a.start-b.start)){
    const m=sources.get(c.mediaId),title=c.text!=null
    if(!title&&!m) throw Error('Média manquant')
    const duration=(c.out-c.in)/c.speed
    const part={clipId:c.id,file:m?.file,sourceDuration:Math.max(c.out,m?.duration||0),start:c.start,end:c.start+duration,from:c.in,to:c.out,speed:c.speed,track:c.track}
    length=Math.max(part.end,length)
    if(!title&&m.type!=='image'&&c.volume>0&&m.hasAudio!==false){
      audio.push({...part,volume:c.volume,fadeIn:c.fadeIn||0,fadeOut:c.fadeOut||0})
      if(platform!=='ios'&&(c.enhance||c.denoise||c.isolate))warnings.add('traitement de voix')
      if(platform==='android'&&(c.fadeIn||c.fadeOut))warnings.add('fondus audio')
    }
    if(c.audioOnly||m?.type==='audio')continue
    const item={...part,z:-s.tracks.findIndex(t=>t.id===c.track),group:c.linkId,blurFill:c.bgFill==='blur'}
    if(title){
      item.title=c.style?.upper?c.text.toUpperCase():c.text
      item.color=rgbHex(c.style?.color||'#ffffff')
      item.size=Math.min(300,Math.max(10,c.style?.size||70))*short/1000
    }else if(m.type==='image') item.imageFile=m.file
    const cut=incoming.get(c),prev=transitionSource(s.clips,c)
    if(cut)modelTiming(item,cut)
    else if(prev&&c.trans?.type!=='none'&&c.trans?.dur>0){
      item.transition=c.trans.type
      item.overlap=Math.min(c.start-prev.start,duration,c.trans.dur)
    }
    if(item.transition&&!supported(platform).includes(item.transition))warnings.add('transition')
    if(item.transition&&platform==='ios')item.design=designFrames(item,width,height,fps)
    const look=mobileLook(c)
    for(const k of ['brightness','contrast','saturation','hue','sepia','blur'])item[k]=look[k]
    const complex=!!c.stab||c.mask&&c.mask!=='none'||c.blend&&c.blend!=='source-over'||c.quality||c.chroma?.on
    if(platform==='ios'&&!title){
      if(c.detail2x&&item.imageFile)item.detail2x=true
      if(c.removeBg){item.personMask=true;item.draftQuality=!settings}
      if(m.type==='video'&&c.speed<1&&['flow','blend'].includes(c.retime))item.retime=c.retime
    }
    if(platform!=='ios'&&(complex||c.removeBg||c.retime)||c.mask&&!Object.hasOwn(MASKS,c.mask)||c.blend&&!Object.hasOwn(BLENDS,c.blend))warnings.add('effets avancés')
    item.blend=c.blend
    item.stroke=rgbHex(c.frame?.bc||'#ffffff')
    item.line=(c.frame?.bw||0)*short/1000
    item.shadow=c.frame?.sh||0
    item.glow=rgbHex(c.frame?.gc||'')
    if(look.lut||c.filter?.id||c.color||c.chroma?.on||c.quality){
      item.grade={...look,chroma:c.chroma?.on?c.chroma:undefined}
      if(platform==='android'&&Object.entries(look).some(([k,v])=>v&&!['brightness','contrast','saturation','hue'].includes(k)))item.approximate=true
    }
    const f=c.frame
    // Un cadre fixe se compose avec la même pose même si son rush défile à 120 i/s.
    const pan=f&&((f.z1??f.z0??1)!==(f.z0??1)||(f.px1??f.px0??0)!==(f.px0??0)||(f.py1??f.py0??0)!==(f.py0??0))
    const animated=c.stab?.samples?.length||c.motion||pan||c.keys?.length||[c.animIn,c.animOut,c.animLoop].some(a=>a&&a.type!=='none')
    const grid=platform==='ios'?layerFrames(item,fps):null
    if(grid)item.firstFrame=grid.first
    const timeAt=grid?.at??(i=>c.start+i/fps)
    const count=animated?(grid?.count??Math.max(1,Math.ceil(duration*fps-1e-7))):1
    if((frames+=count)>36000)throw Error('Montage animé trop long pour cette version')
    item.poses=Array.from({length:count},(_,i)=>modelPose(c,timeAt(i),width,height,title?width:m.width||width,title?height:m.height||height,true))
    if(c.mask&&c.mask!=='none')for(const p of item.poses){
      const size=Math.min(p[8],p[9])
      if(c.mask!=='rounded'){
        p[6]+=(p[8]-size)/2
        p[7]+=(p[9]-size)/2
        p[8]=p[9]=size
      }
      p[10]=c.mask==='circle'?size/2:c.mask==='rounded'?size*.12:0
    }
    const samples=c.stab?.samples
    if(samples?.length||[c.animIn,c.animOut].some(x=>x?.type==='blur')){
      let j=0
      item.adjustments=item.poses.map((_,i)=>{
        const t=timeAt(i)
        const blur=animFx(c,t).blur||0
        if(!samples?.length)return [blur]
        const at=c.in+(t-c.start)*c.speed
        while(j+1<samples.length&&samples[j+1].t<=at)j++
        const a=samples[j],b=samples[j+1]||a
        const k=Math.max(0,Math.min(1,(at-a.t)/(b.t-a.t||1)))
        return [blur,...['dx','dy','da'].map(key=>a[key]+(b[key]-a[key])*k),c.stab.zoom||1.08]
      })
    }
    if(item.poses.some(p=>p.length!==15||!p.every(Number.isFinite)))throw Error('Position de calque invalide')
    if(platform==='android'&&(c.flip||c.bgFill==='blur'))warnings.add('transformations')
    if(title){item.x=c.x||0;item.y=c.y||0}
    item.scale=c.scale||1
    item.frame=!!c.frame
    item.cover=c.fit==='cover'
    visual.push(item)
  }
  if(platform==='android'&&s.background.toLowerCase()!=='#000000')warnings.add('couleur du fond')
  return {width,height,fps,bitrate:settings?.bitrate,visual,audio,length,background:rgbHex(s.background),warnings:[...warnings]}
}
export function parseCaptions(raw){
  const seconds=s=>s.replace(',','.').split(':').reduce((n,x)=>n*60+Number(x),0)
  const segments=[]
  for(const block of raw.replaceAll('\r','').split(/\n\s*\n/)){
    const lines=block.trim().split('\n')
    const i=lines.findIndex(x=>x.includes('-->'))
    if(i<0)continue
    const m=lines[i].match(/^([\d:]+[,.]\d+)\s*-->\s*([\d:]+[,.]\d+)/)
    if(!m)continue
    const start=seconds(m[1]),end=seconds(m[2])
    const parts=lines.slice(i+1).join(' ').replace(/<[^>]*>/g,'').trim().split(/\s+/)
    if(!(end>start&&end<=86400)||!parts[0])continue
    const dt=(end-start)/parts.length
    segments.push({start,end,words:parts.map((text,j)=>({text,start:j*dt,end:(j+1)*dt}))})
  }
  if(!segments.length)throw Error('Aucun sous-titre lisible')
  return segments
}
