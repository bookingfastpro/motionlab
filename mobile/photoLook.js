// Filtres et réglages des photos du mode Image sur iPhone, avec Skia.
// Même chaîne que le web (src/design/render.js → filteredSource) :
//   1. filtres CSS (luminosité, contraste, saturation, sépia, teinte) puis flou,
//   2. post-traitement au pixel (réduction du bruit, clarté, processPixels, halo, fuite de lumière).
// Les réglages de couleur seuls ne coûtent rien : une matrice appliquée par Skia au moment de l'affichage,
// sur la photo d'origine (pleine netteté, aucun pixel recalculé en JavaScript).
import {lookOf,processPixels,needsPixels,denoiseSpatial,claritySigma,bloomSigma,denoiseSigma} from '../src/effects.js'
import {matrixOnly,lookMatrices,skiaMatrix} from '../src/design/pixels.js'

const DECAL=3 // TileMode.Decal : bords qui s'estompent, comme le flou CSS d'un canevas
const LINEAR=1,MIP_LINEAR=2

/** Dessin lissé (bilinéaire + mipmaps) : une photo réduite reste nette, sans crénelage. */
export function drawSmooth(K,canvas,img,src,dst,paint){
  if(canvas.drawImageRectOptions)canvas.drawImageRectOptions(img,src,dst,LINEAR,MIP_LINEAR,paint)
  else canvas.drawImageRect(img,src,dst,paint)
}

/**
 * `surface(w,h)` : surface Skia raster. Renvoie `apply(src, l, {quality, need, live})`.
 * Le résultat est une photo {img,width,height} à dessiner telle quelle, éventuellement avec
 * `colorFilter` (matrice appliquée à l'affichage par paint.js).
 */
export function makeLook(K,surface){
  const filters=new Map() // clé de matrice -> ColorFilter Skia (réutilisé d'une image à l'autre)
  function colorFilter(L,withBalance){
    const M=lookMatrices(withBalance?L:{...L,wb:0,temperature:0,tint:0,fade:0})
    if(!M)return null
    const key=JSON.stringify(M)
    let f=filters.get(key)
    if(!f){
      // une matrice par étape : Skia ramène les couleurs dans 0–1 entre deux étapes, comme le navigateur
      f=M.map((m)=>K.ColorFilter.MakeMatrix(skiaMatrix(m))).reduce((inner,outer)=>K.ColorFilter.MakeCompose(outer,inner))
      if(filters.size>64)filters.delete(filters.keys().next().value)
      filters.set(key,f)
    }
    return f
  }
  // rayon arrondi au dixième, comme le texte « blur(2.2px) » que le web donne au navigateur
  const blurFilter=(sigma)=>{const r=Math.round(sigma*10)/10;return K.ImageFilter.MakeBlur(r,r,DECAL,null)}
  /** Copie de `img` en W×H avec une peinture donnée. */
  function render(img,W,H,paint){
    const s=surface(W,H)
    drawSmooth(K,s.getCanvas(),img,K.XYWHRect(0,0,img.width(),img.height()),K.XYWHRect(0,0,W,H),paint)
    s.flush()
    const out=s.makeImageSnapshot()
    s.dispose?.()
    return out
  }
  function pixels(img){
    const W=img.width(),H=img.height()
    const px=img.readPixels(0,0,{width:W,height:H,colorType:4,alphaType:3}) // RGBA_8888, non prémultiplié
    if(!px)throw Error('Lecture de la photo impossible')
    return new Uint8ClampedArray(px.buffer?px.buffer:px,px.byteOffset||0,W*H*4)
  }
  function blurredPixels(img,sigma){
    const p=K.Paint();p.setImageFilter(blurFilter(sigma))
    const b=render(img,img.width(),img.height(),p)
    try{return pixels(b)}finally{b.dispose?.()}
  }
  function fromPixels(data,W,H){
    const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength)
    const img=K.Image.MakeImage({width:W,height:H,colorType:4,alphaType:3},K.Data.fromBytes(bytes),W*4)
    if(!img)throw Error('Image impossible à créer')
    return img
  }

  return function apply(src,l,{quality='preview',need=0,live=false}={}){
    const c={filter:l.filter,color:l.adjust,lut:l.lut}
    const L=lookOf(c)
    const pix=needsPixels(c),gpu=!pix||matrixOnly(L,c)
    const css=L.brightness||L.contrast||L.saturation||L.sepia||L.hue
    if(!css&&!L.blur&&!pix)return src
    // 1) couleur seule : rien à calculer, la matrice s'applique à l'affichage
    if(gpu&&!(L.blur>0))return {img:src.img,width:src.width,height:src.height,colorFilter:colorFilter(L,true)}
    // 2) sinon : photo traitée à la définition utile (celle de l'écran, ou de l'export)
    // pendant le geste : aperçu léger (480 px au plus), pleine définition affichée dès que le doigt se lève
    const max=quality==='export'?3000:live?Math.min(480,need>0?need*.5:480):Math.min(2048,need>0?need:1600)
    const k=Math.min(1,Math.max(64,max)/Math.max(src.width,src.height))
    const W=Math.max(1,Math.round(src.width*k)),H=Math.max(1,Math.round(src.height*k))
    const p=K.Paint()
    const f=colorFilter(L,gpu)
    if(f)p.setColorFilter(f)
    const sigma=(L.blur||0)*2*Math.min(W,H)/1000 // même formule que cssFilter (web), relative à l'image
    if(sigma>0.3)p.setImageFilter(blurFilter(sigma))
    let img=render(src.img,W,H,p)
    if(gpu)return {img,width:W,height:H,owned:true}
    // 3) post-traitement au pixel, dans le même ordre que postProcess (web)
    const data=pixels(img)
    const blurred=L.clarity>0?blurredPixels(img,claritySigma(W)):null
    if(L.denoise>0)denoiseSpatial(data,blurredPixels(img,denoiseSigma(W,L.denoise/100)),L.denoise/100)
    processPixels({data,width:W,height:H},c,L,blurred)
    img.dispose?.()
    img=fromPixels(data,W,H)
    if(L.bloom>0||(L.leak>0&&L.leakColor)){
      const s=surface(W,H),cv=s.getCanvas()
      cv.drawImage(img,0,0)
      if(L.bloom>0){ // halo : copie floutée et éclaircie, en mode « écran »
        const q=K.Paint()
        q.setImageFilter(blurFilter(bloomSigma(W)))
        q.setColorFilter(K.ColorFilter.MakeMatrix([1.15,0,0,0,0, 0,1.15,0,0,0, 0,0,1.15,0,0, 0,0,0,1,0]))
        q.setBlendMode(14) // screen
        q.setAlphaf(Math.min(1,L.bloom/100)*0.75)
        cv.drawImage(img,0,0,q)
      }
      if(L.leak>0&&L.leakColor){ // fuite de lumière depuis un coin
        const n=parseInt(String(L.leakColor).slice(1),16)||0,r=(n>>16)&255,g=(n>>8)&255,b=n&255
        const q=K.Paint()
        q.setShader(K.Shader.MakeRadialGradient({x:W*0.95,y:H*0.05},Math.hypot(W,H)*0.75,
          [K.Color(`rgba(${r},${g},${b},${Math.min(1,L.leak/100)*0.85})`),K.Color(`rgba(${r},${g},${b},0)`)],null,0))
        q.setBlendMode(14)
        cv.drawRect(K.XYWHRect(0,0,W,H),q)
      }
      s.flush()
      const done=s.makeImageSnapshot()
      s.dispose?.();img.dispose?.()
      img=done
    }
    return {img,width:W,height:H,owned:true}
  }
}
