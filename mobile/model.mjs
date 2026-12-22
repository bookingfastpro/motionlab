import {duckLevels} from '../src/ducking.js'
import {modelPose} from '../src/modelpreview.js'
import {stabAt} from '../src/stabilization.js'
import {layerFrames} from '../src/frameTiming.js'
import {mobileLook,hasBasics} from './look.mjs'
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
// Au-delà d'environ 36 000 poses (10 min animées à 60 i/s), l'aperçu passe à 30 i/s
// au lieu d'échouer. L'export garde la cadence choisie, avec un plafond plus haut.
const tooLong='Montage animé trop long pour cette version'
/** @param {{fps?: number,bitrate?: number}|null} [settings] */
export function buildPlan(s,platform,short=720,settings=null){
  try{return composePlan(s,platform,short,settings)}
  catch(e){
    if(settings||e.message!==tooLong)throw e
    return composePlan(s,platform,short,null,30)
  }
}
function composePlan(s,platform,short,settings,limited=0){
  const {width,height}=outputSize(s.aspect,short)
  const sources=new Map(s.media.map(m=>[m.id,m]))
  const interpolated=platform==='ios'&&s.clips.some(c=>c.retime&&c.speed<1&&!c.audioOnly)
  const fps=settings?.fps??(limited||(interpolated?60:previewRate(s.clips,sources)))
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
      const levels=platform==='ios'?duckLevels(c,s.clips,x=>sources.get(x.mediaId)):null
      audio.push({...part,volume:c.volume,fadeIn:c.fadeIn||0,fadeOut:c.fadeOut||0,...(levels?{levels}:{})})
      if(platform==='android'&&c.duck>0)warnings.add('baisse automatique de la musique')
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
    // Sur iPhone, ces réglages passent dans la table de couleurs (voir videoCube).
    const baked=platform==='ios'&&!title&&hasBasics(look)
    if(baked)for(const k of ['brightness','contrast','saturation','hue','sepia'])item[k]=0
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
    if(baked||look.lut||c.filter?.id||c.color||c.chroma?.on||c.quality){
      item.grade={...look,...(baked?{}:{brightness:0,contrast:0,saturation:0,hue:0,sepia:0}),chroma:c.chroma?.on?c.chroma:undefined}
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
    if((frames+=count)>(settings||limited?108000:36000))throw Error(tooLong)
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
      item.adjustments=item.poses.map((_,i)=>{
        const t=timeAt(i)
        const blur=animFx(c,t).blur||0
        if(!samples?.length)return [blur]
        const at=c.in+(t-c.start)*c.speed
        const {dx,dy,da}=stabAt(c.stab,at)
        return [blur,dx,dy,da,c.stab.zoom||1.08]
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
export {parseCaptions} from '../src/capcut.js'
