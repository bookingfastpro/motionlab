import {DEFAULT_STYLE,TEXT_ANIMS} from '../src/text.js'
import {editorial} from '../src/editorial.js'
import {ANIMS,LOOPS} from '../src/effects.js'
import {titleIntro} from '../src/movieComposition.js'
import {setClipText,clipEnd} from '../src/state.js'
import {changeElement} from './elementOptions.mjs'

export const motionLists={textAnim:TEXT_ANIMS,animIn:ANIMS,animOut:ANIMS,animLoop:LOOPS}
export function motionPatch(c,key,type,values={}){
  if(key==='textAnim')return {...c,style:{...c.style,textAnim:type,...values}}
  const defaults=key==='animLoop'?{speed:1}:{dur:.5}
  return {...c,[key]:type==='none'?null:{...defaults,...c[key],type,...values}}
}

export function previewSpan(c,key){
  const end=clipEnd(c),len=end-c.start
  if(c.sceneSource&&key==='textAnim')return [c.start,end]
  const intro=c.text!=null?(titleIntro(c)??2)/((c.style?.animSpeed||1)*c.speed):0
  if(key==='animOut')return [Math.max(c.start,end-(c.animOut?.dur||.5)-.55),end]
  if(key==='animLoop')return [c.start,Math.min(end,c.start+Math.max(3,4/(c.animLoop?.speed||1)))]
  if(c.words?.length&&key==='textAnim')return [c.start,end]
  return [c.start,c.start+Math.min(len,Math.max(intro,c.animIn?.dur||0,1.3)+.45)]
}
export function changeTitle(c,patch,time){
  const next=changeElement(c,patch,time)
  if(patch.text!=null){
    // Recalculer les mots sur la copie uniquement.
    setClipText(next,patch.text)
  }
  return next
}
export function copyCaptionSettings(clips,edited,allStyle,allPos){
  for(const other of clips){
    if(!other.caption||other.id===edited.id)continue
    if(allStyle)other.style=JSON.parse(JSON.stringify(edited.style))
    if(allPos)for(const key of ['x','y'])other[key]=edited[key]??0
  }
}

// Aperçus lisibles même pour les mots chronométrés et les entrées longues.
export function stillTime(c,time){
  if(c.words?.length)return Math.max(c.in,Math.min(c.out,c.in+(time-c.start)*c.speed))
  if(c.style?.element?.startsWith('overlay-'))return c.in+.9/(c.style.animSpeed||1)
  const intro=titleIntro(c)??Math.max(1.6,c.text.length/22+.1)
  return c.in+Math.max(.8,intro+.04)/(c.style?.animSpeed||1)
}
// Les masques courts sont déjà ouverts au moment où les lettres en cascade
// commencent à se rejoindre. Choisir une pose caractéristique pour chaque famille.
const poseTime={
  typewriter:.14,letters:.29,words:.22,bounce:.27,blur:.29,spread:.54,rise:.23,
  'motion-fan':.64,'motion-dust':.7,'motion-magnet':.59,'motion-pixel':.64,
  'motion-curtain':.32,'motion-diagonal':.31,'motion-iris':.31,'motion-blinds':.3,
  'motion-split':.31,'motion-sweep':.32,'motion-steps':.28,'motion-credits':.85,
  'motion-poem':.82,'motion-finale':.84,'motion-echo':.66,'motion-orbit':.61
}
export function demoPose(key,value){
  if(key==='textAnim')return poseTime[value]??.435
  if(key==='entry')return .54
  if(key==='animIn')return .24
  if(key==='animOut')return 1.31
  return 1.17
}
export function demoClip(key,value){
  const base={text:'Aa Bb',in:0,out:1.55,start:0,speed:1,scale:1,x:0,y:0,opacity:1,
    style:{...DEFAULT_STYLE,size:380,strokeW:0,shadow:false,color:'#fff5da',decoColor:'#ffda52'}}
  if(key==='deco'||key==='bgShape'){
    return {...base,style:{...base.style,[key]:value,bg:key==='bgShape',bgColor:'#9553c8',bgOpacity:1,size:305}}
  }
  if(key==='tile')return {...base,style:{...base.style,tile:value,tileColor:'#ff6a5c',size:270,letterSpacing:.35}}
  if(key==='entry'){
    const a=editorial.find(item=>!item.agenda)
    return {...base,text:'MOTION',style:{...a.style,entry:value,subtitle:'STUDIO',font:'Montserrat',detailFont:'Montserrat'}}
  }
  if(key==='preset')return {...base,style:{...value,size:315,sub:null},text:'Aa'}
  return motionPatch(base,key,value)
}

export function colorChannels(hex){
  let s=hex.replace('#','')
  if(s.length===3)s=s.split('').map(x=>x+x).join('')
  const [r,g,b]=[0,2,4].map(i=>(parseInt(s.slice(i,i+2),16)||0)/255)
  const v=Math.max(r,g,b),d=v-Math.min(r,g,b)
  const hue=!d?0:v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4
  return [Math.round((hue+6)%6*60),Math.round(v?d/v*100:0),Math.round(v*100)]
}
export function colorHex([h,s,v]){
  const component=n=>{
    const k=(n+h/60)%6
    const f=1-s/100*Math.max(0,Math.min(k,4-k,1))
    return Math.round(v/100*255*f).toString(16).padStart(2,'0')
  }
  return '#'+[5,3,1].map(component).join('')
}
export function replaceSlot(c,m){
  const length=clipEnd(c)-c.start
  const speed=m.type==='video'?Math.min(1,m.duration/length):1
  if(!(speed>0))throw Error('Durée de média invalide')
  const keys=c.keys?.map(k=>({...k,t:(k.t-c.in)*speed/c.speed}))
  return {...c,keys,mediaId:m.id,in:0,out:length*speed,speed,volume:m.type==='video'&&m.hasAudio!==false?c.volume:0}
}
export function soundInSlot(parts,id,on){
  return parts.map(c=>{
    if(!c.frame||(!on&&id!==c.id))return c
    const volume=on&&id===c.id?(c.prevVolume||1):0
    return {...c,volume,prevVolume:c.volume||c.prevVolume}
  })
}
