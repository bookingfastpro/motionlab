import {widgetOf} from '../src/widgets.js'
import {accentOf} from '../src/accents.js'
import {editorialOf} from '../src/editorial.js'
import {elementOf} from '../src/elements.js'
import {labelsForWidget} from '../src/elementFields.js'
import {propsAt,setKeyed} from '../src/effects.js'

export const elementItem=c=>c?.style?.element&&(widgetOf(c)||accentOf(c)||editorialOf(c)||elementOf(c))

const noCard=new Set(['versus','passport','podium','discount','coupon','sold','cassette','headset',
  'combo','versuspad','todo','folders','rec','slate','filmstrip'])

export function elementOptions(item){
  const fields=[],toggles=[],colors=[['color','Accent',item.style.color]]
  if(item.overlay)colors.push(['secondary','Seconde couleur',item.style.secondary])
  const profile=!!item.style.button
  const editorial=!!item.key&&!item.widget&&!item.accent
  let level
  if(item.widget){
    if(item.design)colors.push(['secondary','Seconde couleur',item.style.secondary])
    const labels=labelsForWidget(item)
    for(const [i,key] of ['text','detail','extra'].entries()){
      if(!i||item.style[key])fields.push([key,labels[i]||['Texte','Détail','Complément'][i]])
    }
    if(item.style.value!=null)level=labels[3]||'Niveau'
    if(item.family===10)toggles.push(['showLabel','Afficher la légende'])
  }else if(editorial){
    fields.push(['text','Titre'])
    if(item.agenda)toggles.push(['showTimes','Afficher les horaires'])
    else{
      fields.push(['subtitle','Deuxième ligne'],['number','Numéro ou repère'])
      toggles.push(['showNumber','Afficher le numéro'])
    }
  }else if(!item.accent){
    const numeric=item.family===2&&item.id!=='count'
    fields.push(['text',profile?'Nom du profil':numeric?'Valeur finale':'Texte'])
    if(profile){
      fields.push(['handle','Pseudo'],['button','Bouton'])
      if(item.id!=='live')fields.push(['confirmed','Après le clic'])
    }
    if([1,3,5].includes(item.family)&&item.id!=='underline')toggles.push(['showLabel','Afficher le texte'])
  }
  if(!item.accent){
    colors.push(['ink','Texte','#ffffff'])
    const hasPanel=item.widget?item.family!==10&&!noCard.has(item.key):
      editorial||[0,1,3].includes(item.family)||item.family===2&&item.id!=='count'||['track','quote','news','chapter'].includes(item.id)
    if(hasPanel)colors.push(['panel','Fond',item.style.panel||(item.widget?'#121422':'#10101b')])
  }
  return {fields,toggles,colors,profile,editorial,level}
}

// Éditer une copie. Les chapitres et les clés peuvent être partagés avec
// l'historique ou un autre exemplaire du même élément.
export function changeElement(c,values,time){
  const {text=c.text,opacity,scale,x,y,rot, ...style}=values
  const next={...c,text,style:{...c.style,...style}}
  if(opacity!=null||scale!=null||x!=null||y!=null||rot!=null){
    if(c.keys)next.keys=c.keys.map(k=>({...k}))
    for(const [key,value] of Object.entries({opacity,scale,x,y,rot})){
      if(value!=null)setKeyed(next,key,value,time)
    }
  }
  return next
}

export function editRows(rows,index,action){
  if(action==='add')return rows.length>=12?rows:[...rows,{time:'00:00',title:'Nouveau chapitre'}]
  if(index<0||index>=rows.length)return rows
  const next=rows.slice()
  if(action==='delete'){
    if(rows.length<=1)return rows
    next.splice(index,1)
  }else if(typeof action==='number'){
    const to=index+action
    if(to<0||to>=rows.length)return rows
    next.splice(to,0,...next.splice(index,1))
  }else next[index]={...rows[index],...action}
  return next
}

export function elementPose(clip,time){
  const {x,y,scale,rot,opacity}=propsAt(clip,time)
  return {...clip,x,y,scale,rot,opacity}
}
