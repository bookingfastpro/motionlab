import {lookOf,processPixels} from '../src/effects.js'
import {cssSteps,cssLike} from '../src/design/pixels.js'
import {gradeValues} from '../src/movieComposition.js'

// Les profils de détail sont dosés pour le couple CISharpenLuminance /
// CIUnsharpMask. Pas de deuxième hausse du contraste sur l'image entière.
const profiles={
  hd:{sharpen:24,clarity:7,saturation:3,brightness:1},
  '4k':{sharpen:39,clarity:12,saturation:4,brightness:3},
  '8k':{sharpen:54,clarity:18,saturation:5,brightness:4},
  clarte:{clarity:34,brightness:2},
  eclat:{clarity:19,sharpen:21,saturation:18,brightness:5}
}
export function mobileLook(clip){
  const profile=profiles[clip.filter?.id]
  const look=lookOf(profile?{...clip,filter:null}:clip)
  if(profile){
    const amount=(clip.filter.amount??100)/100
    for(const [key,value] of Object.entries(profile))look[key]+=value*amount
  }
  // Préserver le contraste choisi par l'utilisateur dans Ajuster.
  look.contrast-=(clip.quality?.enhance||0)*.04
  return look
}

// Seules ces propriétés modifient la table colorimétrique. Netteté, grain,
// etc. sont déjà appliqués par le compositeur, sans fichier supplémentaire.
const basics=['brightness','contrast','saturation','hue','sepia']
export const hasBasics=look=>basics.some(key=>look[key])
export function cubeGrade(grade){
  const keys=[...basics,'lut','temperature','tint','wb','fade','chroma','shadowAmt','highlightAmt','duoAmt']
  if(!keys.some(key=>grade[key]))return null
  return Object.fromEntries([...keys,'shadowColor','highlightColor','duo'].map(key=>[key,grade[key]]))
}

// Luminosité, contraste, saturation, teinte et sépia suivent exactement les filtres
// du navigateur, donc de la version Windows. Les filtres Core Image du même nom
// travaillent en lumière linéaire et donnaient une autre image.
export function videoCube(grade){
  const steps=cssSteps(grade)
  if(!steps.length)return gradeValues(grade)
  const n=32,size=n*n*n
  const data=new Float32Array(size*4)
  for(let i=0;i<size;i++){
    data[i*4]=(i%n)*255/(n-1)
    data[i*4+1]=((i>>5)%n)*255/(n-1)
    data[i*4+2]=(i>>10)*255/(n-1)
    data[i*4+3]=255
  }
  cssLike(data,grade)
  const rest=['lut','temperature','tint','wb','fade','chroma','shadowAmt','highlightAmt','duoAmt'].some(key=>grade[key])
  if(rest){
    const bytes=new Uint8ClampedArray(data)
    processPixels({data:bytes,width:1024,height:32},{chroma:grade.chroma},{
      ...grade,grain:0,vignette:0,scanlines:0,sharpen:0,rgbShift:0,posterize:0})
    data.set(bytes)
  }
  for(let i=0;i<data.length;i+=4){
    const alpha=data[i+3]/255
    for(let k=0;k<3;k++)data[i+k]*=alpha/255
    data[i+3]=alpha
  }
  return data
}

export const palettes=[
  ['Original',{}],
  ['Lumière',{brightness:18,contrast:-4}],
  ['Contraste',{contrast:13,brightness:5}],
  ['Vif',{saturation:36,contrast:4,brightness:3}],
  ['Noir et blanc',{saturation:-100,contrast:5,brightness:5}],
  ['Mat',{contrast:-12,saturation:-20,fade:24}],
  ['Doux',{brightness:10,contrast:-9,saturation:-12,temperature:5}],
  ['Solaire',{temperature:22,brightness:6,saturation:14}],
  ['Boréal',{temperature:-18,tint:-5,saturation:12}],
  ['Argentique',{sepia:32,fade:18,saturation:-16,contrast:4}]
]
export const channels=[
  ['brightness','Luminosité','sun'],['contrast','Contraste','contrast'],
  ['saturation','Saturation','drop'],['temperature','Température','warmth'],
  ['tint','Nuance','blend'],['hue','Teinte','palette'],['fade','Délavé','shade'],['sepia','Sépia','filter']
]
export function paletteAt(base,idx,intensity){
  return blendColors(base,palettes[idx][1],intensity)
}
export function blendColors(base,profile,intensity){
  const next={...base}
  for(const [key] of channels){
    const from=base?.[key]||0
    next[key]=Math.round(from+((profile[key]||0)-from)*intensity/100)
  }
  return next
}
