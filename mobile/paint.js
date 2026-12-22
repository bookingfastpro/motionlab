const portraitURL=/^data:image\/(?:jpeg|png);base64,/
// Une photo de 192 px réutilisée entre les images d'une animation.
let portrait
function avatar(K,src){
  if(typeof src!=='string'||!portraitURL.test(src))return
  if(portrait?.src===src&&portrait.api===K)return portrait
  const data=K.Data.fromBase64(src.replace(portraitURL,''))
  try{
    const img=K.Image.MakeImageFromEncoded(data)
    if(!img)return
    portrait?.img.dispose()
    portrait={src,api:K,img,width:img.width(),height:img.height(),naturalWidth:img.width()}
    return portrait
  }finally{data.dispose()}
}
export function profilePhoto(K,bytes,format){
  const data=K.Data.fromBytes(bytes)
  const img=K.Image.MakeImageFromEncoded(data)
  data.dispose()
  if(!img)throw Error('Photo illisible. Essaie une photo JPEG ou PNG.')
  const surface=K.Surface.Make(192,192)
  if(!surface){img.dispose();throw Error('Mémoire insuffisante pour la photo.')}
  const p=K.Paint()
  try{
    const w=img.width(),h=img.height(),d=Math.min(w,h)
    const canvas=surface.getCanvas()
    canvas.clear(K.Color('#10101b'))
    canvas.drawImageRect(img,K.XYWHRect((w-d)/2,(h-d)/2,d,d),K.XYWHRect(0,0,192,192),p)
    surface.flush()
    const result=surface.makeImageSnapshot()
    try{
      // Certaines versions de Skia n'embarquent que l'encodeur PNG.
      try{
        const jpg=result.encodeToBase64(format,90)
        if(jpg)return 'data:image/jpeg;base64,'+jpg
      }catch{ /* PNG sans perte */ }
      const png=result.encodeToBase64()
      if(!png)throw Error('Conversion de la photo impossible.')
      return 'data:image/png;base64,'+png
    }finally{result.dispose()}
  }finally{p.dispose();img.dispose();surface.dispose()}
}

// Modes de fusion Canvas 2D -> Skia (BlendMode).
const BLENDS={'source-in':5,'destination-in':6,'destination-out':8,lighter:12,screen:14,overlay:15,darken:16,lighten:17,
  'color-dodge':18,'color-burn':19,'hard-light':20,'soft-light':21,difference:22,exclusion:23,multiply:24,hue:25,saturation:26,color:27,luminosity:28}
// Adaptateur pour les primitives de dessin utilisées par les catalogues MotionLab.
// Le canevas et les polices sont fournis par Skia, y compris pour le rendu hors écran.
export function painter(K,canvas,faces) {
  const stack=[], fonts=new Map(), radians=180/Math.PI
  let path=K.PathBuilder.Make()
  const color=v=>K.Color(v||'transparent')
  const rect=(x,y,w,h)=>K.XYWHRect(x,y,w,h)
  function gradient(args,radial){
    const stops=[]
    return {addColorStop:(at,c)=>stops.push([at,color(c)]),make(){
      const colors=stops.map(s=>s[1]), pos=stops.map(s=>s[0])
      return radial?K.Shader.MakeRadialGradient(K.Point(args[3],args[4]),args[5],colors,pos,0):
        K.Shader.MakeLinearGradient(K.Point(args[0],args[1]),K.Point(args[2],args[3]),colors,pos,0)
    }}
  }
  function paint(stroke,shadow=false){
    const p=K.Paint()
    p.setAntiAlias(true)
    const v=shadow?g.shadowColor:stroke?g.strokeStyle:g.fillStyle
    if(v?.make)p.setShader(v.make())
    else p.setColor(color(v))
    p.setAlphaf(Math.min(1,Math.max(0,g.globalAlpha))*(v?.make?1:color(v)[3]))
    if(stroke){
      p.setStyle(1)
      p.setStrokeWidth(g.lineWidth)
      p.setStrokeJoin(g.lineJoin==='round'?1:g.lineJoin==='bevel'?2:0)
      p.setStrokeCap(g.lineCap==='round'?1:g.lineCap==='square'?2:0)
      // pointillés (formes du mode Image)
      if(g.lineDash?.length&&K.PathEffect?.MakeDash)p.setPathEffect(K.PathEffect.MakeDash(g.lineDash,0))
    }
    const blur=shadow?g.shadowBlur:parseFloat(g.filter?.match(/blur\(([\d.]+)/)?.[1])
    if(blur>0)p.setMaskFilter(K.MaskFilter.MakeBlur(0,blur*.5,true))
    const blend=BLENDS[g.globalCompositeOperation]
    if(blend)p.setBlendMode(blend)
    return p
  }
  function render(stroke,fn){
    if(g.shadowColor&&g.shadowColor!=='transparent'&&(g.shadowBlur||g.shadowOffsetY)){
      canvas.save();canvas.translate(g.shadowOffsetX||0,g.shadowOffsetY)
      const shadow=paint(stroke,true);fn(shadow);shadow.dispose();canvas.restore()
    }
    const p=paint(stroke);fn(p);p.dispose()
  }
  function font(){
    if(!fonts.has(g.font)){
      const [,size,name]=g.font.match(/([\d.]+)px\s+["']?([^'",]+)/)||[]
      const weight=Number(g.font.match(/(\d{3})\s+[\d.]+px/)?.[1]||700)
      const regular=faces.get(name+'@400')
      const f=K.Font((weight<600&&regular)||faces.get(name)||faces.get('Montserrat'),Number(size)||18)
      if(/^italic /.test(g.font))f.setSkewX(-.22)
      if(weight>=800&&!faces.has(name+'@hasRegular'))f.setEmbolden(true)
      fonts.set(g.font,f)
    }
    return fonts.get(g.font)
  }
  function measure(value){
    const f=font(),ls=parseFloat(g.letterSpacing)||0
    const widths=f.getGlyphWidths(f.getGlyphIDs(String(value)))
    return {width:widths.reduce((a,b)=>a+b+ls,0),widths}
  }
  function text(stroke,v,x,y,max){
    const f=font(),{width,widths}=measure(v),ls=parseFloat(g.letterSpacing)||0
    const {ascent,descent}=f.getMetrics()
    // Écrire directement à (x,y) : déplacer la toile déplacerait aussi le dégradé du remplissage.
    const ox=x,oy=y
    canvas.save()
    if(max>0&&width>max){canvas.translate(x,0);canvas.scale(max/width,1);canvas.translate(-x,0)}
    x=ox+(g.textAlign==='center'?-width/2:['end','right'].includes(g.textAlign)?-width:0)
    y=oy+(g.textBaseline==='middle'?-(ascent+descent)/2:g.textBaseline==='top'?-ascent:g.textBaseline==='bottom'?-descent:0)
    render(stroke,p=>{
      if(!ls)canvas.drawText(String(v),x,y,p,f)
      else{
        let dx=x
        Array.from(String(v)).forEach((ch,i)=>{canvas.drawText(ch,dx,y,p,f);dx+=(widths[i]||0)+ls})
      }
    })
    canvas.restore()
  }
  const defaults={globalAlpha:1,globalCompositeOperation:'source-over',fillStyle:'#000',strokeStyle:'#000',font:'18px Montserrat',letterSpacing:'0px',textAlign:'left',textBaseline:'alphabetic',lineWidth:1,lineCap:'butt',lineJoin:'miter',shadowColor:'transparent',shadowOffsetX:0,shadowOffsetY:0,shadowBlur:0,filter:'none',lineDash:[]}
  const g={...defaults,
    avatar:src=>avatar(K,src),
    clearRect:()=>canvas.clear(K.Color('transparent')),
    // drawImage(source, x, y), (source, x, y, w, h) ou (source, sx, sy, sw, sh, x, y, w, h), comme Canvas 2D.
    drawImage:(source,...a)=>{
      const {img,width,height,colorFilter}=source
      if(!img)return
      const [sx,sy,sw,sh,x,y,w,h]=a.length>=8?a:[0,0,width,height,a[0],a[1],a[2]??width,a[3]??height]
      const p=K.Paint()
      try{
        p.setAlphaf(g.globalAlpha)
        const blend=BLENDS[g.globalCompositeOperation]
        if(blend)p.setBlendMode(blend)
        const blur=parseFloat(g.filter?.match(/blur\(([\d.]+)/)?.[1])
        if(blur>0&&K.ImageFilter?.MakeBlur)p.setImageFilter(K.ImageFilter.MakeBlur(blur,blur,0,null))
        // réglages de couleur d'une photo (look.js) : appliqués par Skia à l'affichage
        if(colorFilter)p.setColorFilter(colorFilter)
        // lissé (bilinéaire + mipmaps) : une photo réduite à l'écran reste nette, sans crénelage
        if(canvas.drawImageRectOptions)canvas.drawImageRectOptions(img,rect(sx,sy,sw,sh),rect(x,y,w,h),1,2,p)
        else canvas.drawImageRect(img,rect(sx,sy,sw,sh),rect(x,y,w,h),p)
      }finally{p.dispose()}
    },
    save(){canvas.save();stack.push(Object.fromEntries(Object.keys(defaults).map(k=>[k,g[k]])))},
    restore(){if(stack.length){canvas.restore();Object.assign(g,stack.pop())}},
    translate:(x,y)=>canvas.translate(x,y),rotate:a=>canvas.rotate(a*radians,0,0),scale:(x,y)=>canvas.scale(x,y),
    projectPlane:(k,q)=>canvas.concat(K.Matrix([1,0,0,0,k,0,0,-q,1])),
    transform:(a,b,c,d,x,y)=>canvas.concat(K.Matrix([a,c,x,b,d,y,0,0,1])),
    beginPath(){path.dispose();path=K.PathBuilder.Make()},
    moveTo:(x,y)=>path.moveTo(x,y),lineTo:(x,y)=>path.isEmpty()?path.moveTo(x,y):path.lineTo(x,y),
    closePath:()=>path.close(),rect:(...a)=>path.addRect(rect(...a)),
    bezierCurveTo:(a,b,c,d,x,y)=>path.cubicTo(a,b,c,d,x,y),quadraticCurveTo:(a,b,x,y)=>path.quadTo(a,b,x,y),
    setLineDash:(list)=>{g.lineDash=[...(list||[])]},
    roundRect:(x,y,w,h,r)=>path.addRRect(K.RRectXY(rect(x,y,w,h),r,r)),
    arc(x,y,r,a,b,ccw=false){
      const diff=b-a
      if(Math.abs(diff)>=Math.PI*2-.00001)path.addCircle(x,y,r,ccw)
      else path.arcToOval(rect(x-r,y-r,r*2,r*2),a*radians,(diff+(ccw&&diff>0?-Math.PI*2:!ccw&&diff<0?Math.PI*2:0))*radians,path.isEmpty())
    },
    arcTo:(...a)=>path.arcToTangent(...a),clip:()=>canvas.clipPath(path.build(),1,true),
    fill:()=>render(false,p=>canvas.drawPath(path.build(),p)),
    stroke:()=>render(true,p=>canvas.drawPath(path.build(),p)),
    svgPath:d=>render(false,p=>canvas.drawPath(K.Path.MakeFromSVGString(d),p)),
    fillRect:(...a)=>render(false,p=>canvas.drawRect(rect(...a),p)),
    strokeRect:(...a)=>render(true,p=>canvas.drawRect(rect(...a),p)),
    fillText:(...a)=>text(false,...a),strokeText:(...a)=>text(true,...a),measureText:measure,
    createLinearGradient:(...args)=>gradient(args,false),createRadialGradient:(...args)=>gradient(args,true),
    grain(amount,w,h){
      let seed=127
      function rand(){seed=seed*16807%2147483647;return seed/2147483647}
      const p=K.Paint();p.setAlphaf(amount)
      for(let i=0;i<8000;i++)canvas.drawRect(rect(rand()*w,rand()*h,2,2),p)
      p.dispose()
    },
    dispose(){path.dispose();for(const f of fonts.values())f.dispose()}
  }
  return g
}
