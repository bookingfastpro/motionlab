import {mobileLook} from './look.mjs'
import {processPixels} from '../src/effects.js'
import {render} from './art.mjs'
import {drawPlaceholder} from '../src/montages.js'

// Miniature carrée, décodée une seule fois pour l'ensemble du nuancier.
const n=132, info={width:n,height:n,colorType:4,alphaType:1}
export function pickColor(pixels,u,v){
  const at=x=>Math.max(0,Math.min(n-1,Math.floor(x*n)))
  const i=4*(at(u)+n*at(v))
  return '#'+[0,1,2].map(j=>pixels[i+j].toString(16).padStart(2,'0')).join('')
}
/** @param {boolean|'cover'} [full] */
export function samplePixels(K,bytes,full=false){
  if(full&&!bytes)return null
  const fallback=()=>render(K,new Map(),n,n,(g)=>drawPlaceholder(g,0,n,n))
  const data=K.Data.fromBytes(bytes||fallback())
  const image=K.Image.MakeImageFromEncoded(data)
  data.dispose()
  if(!image){if(full)return null;if(bytes)return samplePixels(K);throw Error('Image illisible')}
  const surface=K.Surface.Make(n,n),paint=K.Paint()
  const w=image.width(),h=image.height(),k=n/(full==='cover'?Math.min(w,h):Math.max(w,h))
  try{
    const g=surface.getCanvas()
    g.clear(K.Color('#181823'))
    g.drawImageRect(image,K.XYWHRect(0,0,w,h),full===true?K.XYWHRect(0,0,n,n):K.XYWHRect((n-w*k)/2,(n-h*k)/2,w*k,h*k),paint)
    surface.flush()
    const frame=surface.makeImageSnapshot()
    try{return frame.readPixels(0,0,info)}finally{frame.dispose()}
  }finally{image.dispose();paint.dispose();surface.dispose()}
}
export function swatch(K,pixels,id,color=null,lut=false){
  const c=lut?{lut:{id}}:{filter:{id,amount:100},color},l=mobileLook(c)
  const data=new Uint8ClampedArray(pixels)
  const b=1+l.brightness/100,k=1+l.contrast/100,s=1+l.saturation/100,t=l.sepia/100
  const angle=l.hue*Math.PI/100,co=Math.cos(angle),si=Math.sin(angle)
  for(let i=0;i<data.length;i+=4){
    const r=(data[i]*b-128)*k+128,g=(data[i+1]*b-128)*k+128,v=(data[i+2]*b-128)*k+128
    const y=.213*r+.715*g+.072*v
    const R=y+s*(r-y),G=y+s*(g-y),B=y+s*(v-y)
    const u=R*(1-t)+t*(.393*R+.769*G+.189*B)
    const a=G*(1-t)+t*(.349*R+.686*G+.168*B)
    const z=B*(1-t)+t*(.272*R+.534*G+.131*B)
    const m=.213*u+.715*a+.072*z
    data[i]=m+co*(u-m)+si*(z-m)
    data[i+1]=m+co*(a-m)+si*(.143*u+.14*a-.283*z)
    data[i+2]=m+co*(z-m)+si*(m-u)
  }
  let blur=null
  if(l.clarity||l.blur){
    blur=data.slice()
    for(let i=n*4;i<data.length-n*4;i++)blur[i]=(data[i-4]+data[i+4]+data[i-n*4]+data[i+n*4]+data[i])/5
    if(l.blur)data.set(blur)
  }
  processPixels({width:n,height:n,data},c,l,blur)
  const raw=K.Data.fromBytes(new Uint8Array(data.buffer))
  const img=K.Image.MakeImage(info,raw,n*4)
  try{return 'data:image/png;base64,'+img.encodeToBase64()}finally{img?.dispose();raw.dispose()}
}
