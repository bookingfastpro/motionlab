import {lookOf} from '../src/effects.js'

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
export function cubeGrade(grade){
  const keys=['lut','temperature','tint','wb','fade','chroma','shadowAmt','highlightAmt','duoAmt']
  if(!keys.some(key=>grade[key]))return null
  return Object.fromEntries([...keys,'shadowColor','highlightColor','duo'].map(key=>[key,grade[key]]))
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
