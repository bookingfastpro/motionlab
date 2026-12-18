// Rendu de l'éditeur d'image iPhone, calque par calque et mis en cache : un calque n'est redessiné
// que si son contenu change. Déplacer ou tourner un calque rejoue son dessin enregistré à sa nouvelle
// place, sans recalculer texte, effets ni illustrations. Même résultat que renderPage (render.js).
import {drawLayer,drawBackground,fillDynamic} from '../src/design/render.js'
import {painter} from './paint.js'

const FAR=1e5
/** `K` : l'API Skia ; `faces` : les polices chargées. */
/** onError(e, calque) : appelé si un calque ne peut pas se dessiner (par défaut, l'erreur remonte). */
/** @param {(e:any,l:any)=>void} [onError] */
export function makePageCache(K,faces,onError=(e,l)=>{throw e}){
  const layers=new Map() // id -> {key, pic} : dessin du calque dans son propre repère
  let bg={key:'',pic:null}
  const stats={recorded:0}
  const bounds=K.XYWHRect(-FAR,-FAR,2*FAR,2*FAR)
  function record(draw){
    stats.recorded++
    const r=K.PictureRecorder(),g=painter(K,r.beginRecording(bounds),faces)
    try{draw(g)}finally{g.dispose()}
    return r.finishRecordingAsPicture()
  }
  // les photos chargées plus tard changent le dessin sans changer le calque
  const loaded=(images)=>'|'+images.size
  function layerPicture(l,images,opts){
    const {x,y,rot,...content}=l
    // photo filtrée : sa définition dépend de l'écran et du geste en cours (aperçu léger, puis pleine qualité)
    const looks=l.type==='image'&&(l.filter||l.adjust||l.lut)?`|${Math.round((opts.pixelScale||0)*100)}|${opts.detail||''}`:''
    const key=JSON.stringify(content)+loaded(images)+looks
    const hit=layers.get(l.id)
    if(hit&&hit.key===key)return hit.pic
    let pic
    try{pic=record(g=>drawLayer(g,{...l,x:0,y:0,rot:0},images,opts))}
    catch(e){onError(e,l);pic=record(()=>{})} // un calque en erreur est sauté, la page reste affichée
    // l'ancien dessin (taille précédente…) est libéré tout de suite : la page affichée garde sa propre référence
    hit?.pic.dispose?.()
    layers.set(l.id,{key,pic})
    return pic
  }
  function background(d,page,images,opts){
    const key=JSON.stringify([d.w,d.h,page.bg,!!opts.transparent])+loaded(images)
    if(bg.key!==key){bg.pic?.dispose?.();bg={key,pic:record(g=>drawBackground(g,d,page,images,opts))}}
    return bg.pic
  }
  /** Dessine la page sur un canvas Skia, à l'échelle `scale`. */
  function draw(canvas,d,page,images,scale,opts={}){
    // pixelScale : pixels réels par unité du design (échelle × densité de l'écran)
    const o={quality:'preview',pixelScale:scale*(opts.dpr||1),...opts}
    fillDynamic(d,page)
    canvas.save()
    canvas.scale(scale,scale)
    canvas.clipRect(K.XYWHRect(0,0,d.w,d.h),1,true)
    canvas.drawPicture(background(d,page,images,o))
    for(const l of page.layers){
      if(l.hidden)continue
      const pic=layerPicture(l,images,o)
      canvas.save()
      canvas.translate(l.x+l.w/2,l.y+l.h/2)
      if(l.rot)canvas.rotate(l.rot,0,0)
      canvas.translate(-l.w/2,-l.h/2)
      canvas.drawPicture(pic)
      canvas.restore()
    }
    canvas.restore()
  }
  /** Page complète en image vectorielle (affichage à l'écran). */
  function picture(d,page,images,scale,opts){
    const r=K.PictureRecorder(),c=r.beginRecording(K.XYWHRect(0,0,d.w*scale,d.h*scale))
    draw(c,d,page,images,scale,opts)
    // on oublie les calques supprimés
    if(layers.size>page.layers.length+64){
      const keep=new Set(page.layers.map(l=>l.id))
      for(const [id,v] of layers)if(!keep.has(id)){v.pic.dispose?.();layers.delete(id)}
    }
    return r.finishRecordingAsPicture()
  }
  return {draw,picture,stats,clear(){layers.clear();bg={key:'',pic:null}}}
}
