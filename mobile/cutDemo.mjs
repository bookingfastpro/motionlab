import {renderTransition} from '../src/transitions.js'
import {painter} from './paint.js'

// Adapter les deux affiches carrées au cadre sans les déformer.
// Les filtres sont locaux aux vignettes, sans modifier le rendu des projets.
export function cutDemo(K,canvas,images,type,p,w=82,h=51){
  const g=painter(K,canvas,new Map())
  const paint=K.Paint()
  const [a,b]=images
  g.drawImage=(img,x,y,width,height)=>{
    if(!img)return
    const src=img.width(),crop=src*h/w
    const input=K.XYWHRect(0,(img.height()-crop)/2,src,crop)
    const target=K.XYWHRect(x,y,width,height)
    const amount=Math.sin(Math.PI*p)
    let filter
    try{
      paint.setAlphaf(g.globalAlpha)
      if(type==='blur'&&amount>.01){
        filter=K.ImageFilter.MakeBlur(3*amount,3*amount,0,null)
        paint.setImageFilter(filter)
      }else if(type==='desat'||type==='luma'){
        const s=1-amount*(type==='desat'?1:.6)
        const gain=type==='luma'?1+amount*2.2:1
        const matrix=[0,1,2].flatMap(i=>[...[.213,.715,.072].map((v,j)=>gain*(v*(1-s)+(i===j?s:0))),0,0])
        filter=K.ColorFilter.MakeMatrix([...matrix,0,0,0,1,0])
        paint.setColorFilter(filter)
      }
      canvas.drawImageRect(img,input,target,paint)
    }finally{filter?.dispose()}
  }
  try{
    if(type==='pixelate'){
      const k=1+Math.round(Math.sin(Math.PI*p)*7)
      const temp=K.Surface.Make(Math.ceil(w/k),Math.ceil(h/k))
      if(!temp)return
      try{
        const img=p<.5?a:b
        const tw=temp.width(),th=temp.height()
        const crop=img.width()*h/w
        temp.getCanvas().drawImageRect(img,K.XYWHRect(0,(img.height()-crop)/2,img.width(),crop),K.XYWHRect(0,0,tw,th),paint)
        temp.flush()
        const frame=temp.makeImageSnapshot()
        try{canvas.drawImageRectOptions(frame,K.XYWHRect(0,0,tw,th),K.XYWHRect(0,0,w,h),0,0,paint)}
        finally{frame.dispose()}
      }finally{temp.dispose()}
    }else if(type==='wipeSoft'){
      g.drawImage(a,0,0,w,h)
      for(let i=0;i<10;i++){
        g.save();g.beginPath();g.rect(0,0,Math.max(0,(p*1.4-i*.04)*w),h);g.clip()
        g.globalAlpha=1/(i+1);g.drawImage(b,0,0,w,h);g.restore()
      }
    }else renderTransition(type,g,a,b,p,w,h,0)
  }finally{paint.dispose();g.dispose()}
}
