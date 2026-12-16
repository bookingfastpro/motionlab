import {clipEnd} from '../src/state.js'
import {propsAt} from '../src/effects.js'
import {withTracking} from '../src/subject.js'
import {stabilizeTrajectory,cropFor} from '../src/stabilization.js'

const clamp=(x,limit)=>Math.max(-limit,Math.min(limit,x))
// Garder le cadrage précédent pendant les détections manquées. Les autres
// propriétés animées restent échantillonnées sur les clés originales.
export function followFace(clip,media,aspect,observations){
  let face=observations.find(row=>row.length===3)
  if(!face)throw Error('Aucun visage trouvé dans cet extrait.')
  const centers=observations.map(row=>{
    if(row.length===3)face=row
    return [row[0],face[1],face[2]]
  })
  const ratio=media.width/media.height/aspect
  const w=Math.max(1,ratio),h=Math.max(1,1/ratio)
  const times=[...new Set([...centers.map(row=>row[0]),...(clip.keys||[]).map(k=>k.t)])].sort((a,b)=>a-b)
  let i=0
  const keys=times.map(t=>{
    while(i+1<centers.length&&centers[i+1][0]<=t)i++
    const points=centers.slice(Math.max(0,i-2),i+3)
    const average=k=>points.reduce((s,f)=>s+f[k],0)/points.length
    const pose=propsAt(clip,clip.start+(t-clip.in)/clip.speed)
    const scale=Math.max(1,pose.scale)
    const X=w*scale,Y=h*scale
    const x=clamp((.5-average(1))*X,(X-1)/2)
    return {...pose,t,scale,x:clip.flip?-x:x,y:clamp((.5-average(2))*Y-.05,(Y-1)/2)}
  })
  return withTracking(clip,{fit:'cover',scale:keys[0].scale,x:keys[0].x,y:keys[0].y,keys:keys.length===1?null:keys},'face')
}

// Un seul extrait en cache. Le déplacement du curseur ne relance ni le
// décodage ni la régression sur toute la trajectoire.
let cached
export function stabilizePath(rows,strength,level='forte'){
  if(rows.length<2)throw Error('Extrait trop court pour la stabilisation.')
  if(rows[0].length===7){
    const [,,,,,w,h]=rows[0]
    if(cached?.rows!==rows||cached.level!==level){
      const path=rows.map(([t,x,y,a,scene])=>({t,x,y,a,scene}))
      cached={rows,level,base:stabilizeTrajectory(path,w,h,level)}
    }
    const base=cached.base
    if(strength===1)return {...base,exact:true,strength}
    let zoom=1
    const samples=base.samples.map(p=>{
      const dx=p.dx*strength,dy=p.dy*strength,da=p.da*strength
      zoom=Math.max(zoom,cropFor(dx,dy,da,w/h))
      return {...p,dx,dy,da}
    })
    return {level,samples,zoom:zoom<1.0001?1:zoom*1.002,strength,exact:true}
  }
  // Ancien moteur à translations normalisées.
  const radius=Math.round(4+strength*14)
  let x=0,y=0,scene=0
  const path=rows.map(([t,dx,dy])=>{
    if(!Number.isFinite(dx+dy)||Math.hypot(dx,dy)>.12){scene++;x=y=0}
    else {x+=dx;y+=dy}
    return {t,x,y,scene}
  })
  let border=0
  const samples=path.map((p,i)=>{
    let sx=0,sy=0,n=0
    // Fenêtre symétrique pour conserver un panoramique régulier.
    for(let d=-radius;d<=radius;d++){
      const point=path[i+d]
      if(point?.scene!==p.scene)continue
      const k=Math.exp(-4*(d/radius)**2)
      sx+=point.x*k;sy+=point.y*k;n+=k
    }
    const dx=clamp((sx/n-p.x)*strength,.105),dy=clamp((sy/n-p.y)*strength,.105)
    border=Math.max(border,Math.abs(dx),Math.abs(dy))
    return {t:p.t,dx,dy,da:0}
  })
  return {samples,zoom:1/(1-2*border),strength}
}

// Même décalage pour l'essai et la validation. Un modèle lié qui suit le rush
// doit se déplacer en entier, avec ses calques internes et son son.
export function retimeEdits(clips,clip,next){
  const delta=clipEnd(next)-clipEnd(clip)
  const edits=new Map([[next.id,next]])
  const following=clips.filter(c=>c!==clip&&c.track===clip.track&&c.start>=clipEnd(clip)-.001)
  const links=new Set(following.map(c=>c.linkId).filter(Boolean))
  const ids=new Set(following.map(c=>c.id))
  for(const c of clips){
    if(c.extractedFrom===clip.id&&c.audioOnly&&c.mediaId===clip.mediaId&&['in','out','start','speed'].every(k=>Math.abs(c[k]-clip[k])<1e-6)){
      edits.set(c.id,{...c,speed:next.speed})
    }else if(delta&&(ids.has(c.id)||links.has(c.linkId)||ids.has(c.extractedFrom))){
      edits.set(c.id,{...c,start:c.start+delta})
    }
  }
  return edits
}

export function useRetimedFile(item,file){
  const duration=(item.to-item.from)/item.speed
  return {...item,file,from:0,to:duration,sourceDuration:duration,speed:1}
}
