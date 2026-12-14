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
  const keys=['temperature','tint','wb','fade','chroma','shadowAmt','highlightAmt','duoAmt']
  if(!keys.some(key=>grade[key]))return null
  return Object.fromEntries([...keys,'shadowColor','highlightColor','duo'].map(key=>[key,grade[key]]))
}
