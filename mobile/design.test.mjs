// Mode Image sur iPhone : le moteur partagé (src/design/render.js) dessine avec Skia via paint.js.
// Ces tests passent par le même chemin que l'app (CanvasKit dans Node à la place de Skia natif).
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import CanvasKitInit from 'canvaskit-wasm'
import {JsiSkApi} from './node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'
import {painter} from './paint.js'
import {setPlatform,renderPage,textHeight,buildPDFBytes} from '../src/design/render.js'
import * as M from '../src/design/model.js'
import {TEMPLATES,templatePage} from '../src/design/templates.js'
import {lookOf,processPixels} from '../src/effects.js'
import {cssLike,warpCorners} from '../src/design/pixels.js'
import {videoPlan} from '../src/design/videoPlan.js'
import {makeLook} from './photoLook.js'
import {makePageCache} from './pageCache.js'
import {FILTERS} from '../src/filters.js'

const K=JsiSkApi(await CanvasKitInit())
const face=K.Typeface.MakeFreeTypeFaceFromData(K.Data.fromBytes(new Uint8Array(readFileSync(new URL('./generated/montserrat.ttf',import.meta.url)))))
const faces=new Map([['Montserrat',face]])
const surface=(w,h)=>K.Surface.Make(Math.max(1,Math.round(w)),Math.max(1,Math.round(h)))
const look=makeLook(K,surface)
setPlatform({
  makeCanvas(w,h){const s=surface(w,h);let g,snap;return {width:Math.round(w),height:Math.round(h),getContext:()=>(g??=painter(K,s.getCanvas(),faces)),get img(){if(!snap){s.flush();snap=s.makeImageSnapshot()}return snap}}},
  measure:(()=>{let g;return ()=>(g??=painter(K,surface(4,4).getCanvas(),faces))})(),
  // le vrai traitement des photos de l'app (photoLook.js), en qualité export
  filterImage:(src,l,quality,need)=>look(src,l,{quality,need}),
})
function draw(d,page,images=new Map(),scale=0.25){
  const s=surface(d.w*scale,d.h*scale),g=painter(K,s.getCanvas(),faces)
  renderPage(g,d,page,images,{scale,quality:'export',placeholders:true})
  g.dispose();s.flush()
  const img=s.makeImageSnapshot()
  return {img,px:img.readPixels(0,0,{width:img.width(),height:img.height(),colorType:4,alphaType:3}),w:img.width()}
}
const at=(r,x,y)=>[...r.px.slice((y*r.w+x)*4,(y*r.w+x)*4+4)]
// photo de test : moitié rouge, moitié bleue
function photo(){
  const s=surface(200,100),c=s.getCanvas(),p=K.Paint()
  p.setColor(K.Color('#ff0000'));c.drawRect(K.XYWHRect(0,0,100,100),p)
  p.setColor(K.Color('#0000ff'));c.drawRect(K.XYWHRect(100,0,100,100),p)
  s.flush()
  return {img:s.makeImageSnapshot(),width:200,height:100}
}

test('Les 19 modèles se dessinent avec Skia (iPhone), texte mesuré sans DOM', ()=>{
  const d=M.createDesign(M.formatOf('ig-post'))
  for(const t of TEMPLATES){
    const page=templatePage(t,d)
    const r=draw(d,page)
    const colors=new Set()
    for(let i=0;i<r.px.length;i+=4*97)colors.add(r.px.slice(i,i+3).join())
    assert.ok(colors.size>2,`${t.id} : page vide`)
  }
  const title=M.textLayer(d,'title',{text:'Une phrase assez longue pour passer sur deux lignes au moins',w:500})
  assert.ok(textHeight(title)>title.size*2)
})

test('Position, rotation, photo recadrée, retournée, masquée, filtrée : pixels attendus', ()=>{
  const d=M.createDesign(M.formatOf('ig-post'))
  const p=d.pages[0]
  p.bg={type:'color',color:'#00ff00'}
  M.addLayer(p,M.shapeLayer(d,'rect',{x:0,y:0,w:400,h:400,fill:'#ff00ff'}))
  const media={id:'ph',w:200,h:100}
  const img=M.imageLayer(d,media,{x:600,y:600,w:400,h:400,crop:{x:0,y:0,w:0.5,h:1},flipX:true})
  M.addLayer(p,img)
  const images=new Map([['ph',photo()]])
  let r=draw(d,p,images)
  assert.deepEqual(at(r,50,50).slice(0,3),[255,0,255])
  assert.deepEqual(at(r,200,200).slice(0,3),[255,0,0]) // moitié gauche de la photo = rouge
  assert.deepEqual(at(r,260,260).slice(0,3),[0,255,0])
  img.mask='ellipse'
  r=draw(d,p,images)
  assert.deepEqual(at(r,152,152).slice(0,3),[0,255,0]) // coin hors du cercle
  img.filter={id:'nb',amount:100};img.mask='none'
  r=draw(d,p,images)
  const [R,G,B]=at(r,200,200)
  assert.ok(Math.abs(R-G)<12&&Math.abs(G-B)<12,'noir et blanc')
})

test('Fondu, déformation, QR code, dessin, pointillés, motif et dégradé passent par Skia', ()=>{
  const d=M.createDesign(M.formatOf('ig-post'))
  const p=d.pages[0]
  p.bg={type:'gradient',angle:90,stops:[{at:0,color:'#000000'},{at:1,color:'#ffffff'}],pattern:'dots',patternColor:'rgba(255,0,0,.5)'}
  const images=new Map([['ph',photo()]])
  M.addLayer(p,M.imageLayer(d,{id:'ph',w:200,h:100},{x:40,y:40,w:400,h:200,fade:{angle:180,from:0.3}}))
  M.addLayer(p,M.imageLayer(d,{id:'ph',w:200,h:100},{x:500,y:40,w:400,h:200,warp:warpCorners({h:40})}))
  M.addLayer(p,M.qrLayer(d,'https://motionlab.app/café',{x:40,y:600,w:300,h:300}))
  M.addLayer(p,M.drawLayer([[500,600],[600,700],[700,650],[800,800]],{color:'#ffaa00',width:20}))
  M.addLayer(p,M.shapeLayer(d,'dashed',{x:400,y:950,w:500}))
  M.addLayer(p,M.shapeLayer(d,'star',{x:850,y:500,w:200,h:200,stroke:'#000000',strokeWidth:8,dash:'dash',shadow:{color:'rgba(0,0,0,.5)',blur:10,x:6,y:6}}))
  M.addLayer(p,M.textLayer(d,'title',{text:'En arc',curve:60,stroke:{width:6,color:'#000000'},highlight:null,y:400}))
  M.addLayer(p,M.textLayer(d,'body',{text:'Surligné',highlight:{color:'#ffd54a'},list:'bullet',y:820}))
  const r=draw(d,p,images,0.5)
  // QR code : coin haut gauche du motif de repérage foncé, puis module clair
  const qx=Math.round((40+300*4/33+2)*0.5),qy=Math.round((600+300*4/33+2)*0.5)
  assert.ok(at(r,qx,qy)[0]<60,'QR foncé')
  // fondu : le bas de la photo laisse voir le fond
  const top=at(r,60,40),bottom=at(r,60,118)
  assert.ok(top[0]>200&&bottom[0]<top[0],'fondu')
})

test('PDF en octets (iPhone) et plan vidéo du design', ()=>{
  const d=M.createDesign(M.formatOf('a5'))
  M.addLayer(d.pages[0],M.textLayer(d,'title'))
  M.addPage(d)
  const jpg=draw(d,d.pages[0]).img.encodeToBytes(4,100) // CanvasKit de Node n'a que l'encodeur PNG ; seule la structure du PDF compte ici
  const pdf=buildPDFBytes([{bytes:jpg,w:100,h:140},{bytes:jpg,w:100,h:140}],420,595)
  const text=new TextDecoder('latin1').decode(pdf)
  assert.ok(text.startsWith('%PDF-1.4')&&text.trimEnd().endsWith('%%EOF'))
  assert.equal((text.match(/\/Type \/Page /g)||[]).length,2)
  const plan=videoPlan(d,{duration:4})
  assert.equal(plan.length,8)
  assert.equal(plan.aspect,'4:5')
})

test('Bibliothèque : plus de 400 illustrations, 100 styles de texte et 100 modèles se dessinent avec Skia', async ()=>{
  const {ART,deviceLayers}=await import('../src/design/art.js')
  const {TEXT_STYLES_100}=await import('../src/design/textStyles.js')
  const {TEMPLATES:ALL}=await import('../src/design/templates.js')
  const ink=(px)=>{let n=0;for(let i=3;i<px.length;i+=4*13)if(px[i]>20)n++;return n}
  assert.equal(Object.keys(ART).length,408)
  for(const [id,a] of Object.entries(ART)){
    const s=surface(96,96),g=painter(K,s.getCanvas(),faces)
    a.draw(g,80,80/a.ratio>96?96:80/a.ratio,a.colors);g.dispose();s.flush()
    assert.ok(ink(s.makeImageSnapshot().readPixels(0,0,{width:96,height:96,colorType:4,alphaType:3}))>3,`illustration vide : ${id}`)
  }
  const d=M.createDesign(M.formatOf('ig-post'))
  assert.equal(TEXT_STYLES_100.length,100)
  for(const st of TEXT_STYLES_100){
    const r=draw(d,{bg:{type:'color',color:'#808080'},layers:st.make(d,false)},new Map(),0.2)
    let diff=0;for(let i=0;i<r.px.length;i+=4*7)if(Math.abs(r.px[i]-128)+Math.abs(r.px[i+1]-128)+Math.abs(r.px[i+2]-128)>40)diff++
    assert.ok(diff>2,`style vide : ${st.id}`)
  }
  assert.equal(ALL.length,100)
  for(const t of ALL)assert.ok(draw(d,templatePage(t,d),new Map(),0.15).px.length>0,t.id)
  // maquette iPhone : corps, écran (cadre photo) et dessus, dans cet ordre
  const parts=deviceLayers(d,'iphone',{id:'p',w:1170,h:2532},null,M.imageLayer)
  assert.deepEqual(parts.map(p=>p.type),['art','image','art'])
  assert.equal(parts[2].part,'top')
  assert.ok(parts[1].x>parts[0].x&&parts[1].x+parts[1].w<parts[0].x+parts[0].w)
})

test('Éditeur iPhone : le rendu par calques en cache est identique et un déplacement ne redessine rien', async ()=>{
  const {makePageCache}=await import('./pageCache.js')
  const {TEMPLATES:ALL}=await import('../src/design/templates.js')
  const d=M.createDesign(M.formatOf('ig-post')),k=0.25,images=new Map([['p',photo()]])
  d.media.push({id:'p',w:200,h:100})
  const cached=(cache,page)=>{
    const s=surface(d.w*k,d.h*k);cache.draw(s.getCanvas(),d,page,images,k);s.flush()
    return s.makeImageSnapshot().readPixels(0,0,{width:Math.round(d.w*k),height:Math.round(d.h*k),colorType:4,alphaType:3})
  }
  const same=(a,b,id)=>{
    let off=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3])>24)off++
    assert.ok(off/(a.length/4)<0.002,`${id} : ${off} pixels différents`)
  }
  const ref=(page)=>{
    const s=surface(d.w*k,d.h*k),g=painter(K,s.getCanvas(),faces)
    renderPage(g,d,page,images,{scale:k,quality:'preview'});g.dispose();s.flush()
    return s.makeImageSnapshot().readPixels(0,0,{width:Math.round(d.w*k),height:Math.round(d.h*k),colorType:4,alphaType:3})
  }
  for(const t of ALL){const page=templatePage(t,d);same(cached(makePageCache(K,faces),page),ref(page),t.id)}
  // calques tournés, transparents, fusionnés, groupés, photo recadrée
  const page={bg:{type:'gradient',angle:45,stops:[{color:'#223344',at:0},{color:'#ffcc00',at:1}]},layers:[
    Object.assign(M.textLayer(d,'title',{text:'Tourné',color:'#ff3366'}),{rot:33,opacity:0.7,shadow:{color:'#000',blur:12,x:4,y:6}}),
    Object.assign(M.shapeLayer(d,'star'),{rot:-20,blend:'multiply',fill:'#00aaff'}),
    Object.assign(M.imageLayer(d,{id:'p',w:200,h:100}),{rot:12,flipX:true}),
  ]}
  same(cached(makePageCache(K,faces),page),ref(page),'calques variés')
  // glisser, tourner : aucun calque n'est redessiné ; changer la couleur : seulement celui-là
  const cache=makePageCache(K,faces)
  cache.picture(d,page,images,k)
  const n=cache.stats.recorded
  for(let i=0;i<30;i++){page.layers[0].x+=5;page.layers[1].rot+=3;cache.picture(d,page,images,k)}
  assert.equal(cache.stats.recorded,n)
  same(cached(cache,page),ref(page),'après déplacement')
  page.layers[0].color='#00ff00';cache.picture(d,page,images,k)
  assert.equal(cache.stats.recorded,n+1)
})

test('Façon Canva : effets de texte, note, tableau, numéro de page, chercher et remplacer', async ()=>{
  const X=await import('../src/design/extras.js')
  const d=M.createDesign(M.formatOf('ig-post'))
  d.pages.push(M.newPage(),M.newPage())
  for(const fx of X.TEXT_FX){
    const t=M.textLayer(d,'title',{text:'Ag'})
    X.applyTextFx(t,fx.id)
    assert.equal(X.textFxOf(t),fx.id,`effet reconnu : ${fx.id}`)
    const r=draw(d,{bg:{type:'color',color:'#808080'},layers:[t]},new Map(),0.2)
    let n=0;for(let i=0;i<r.px.length;i+=4*5)if(Math.abs(r.px[i]-128)+Math.abs(r.px[i+1]-128)+Math.abs(r.px[i+2]-128)>40)n++
    assert.ok(n>3,`effet visible : ${fx.id}`)
  }
  // numéro de page : chaque page affiche le sien, y compris dans un groupe
  const nos=d.pages.map((p)=>{const l=X.pageNumberLayer(d);p.layers.push(l);return l})
  d.pages.forEach((p)=>draw(d,p))
  assert.deepEqual(nos.map((l)=>l.text),['1','2','3'])
  // note : papier qui remplit le calque (pixel du coin intérieur jaune)
  const note=Object.assign(X.stickyNote(d,'#ffe37a'),{rot:0,shadow:null})
  const r=draw(d,{bg:{type:'color',color:'#ffffff'},layers:[note]},new Map(),0.5)
  const px=at(r,Math.round((note.x+note.w*0.12)*0.5),Math.round((note.y+note.h*0.88)*0.5))
  assert.ok(px[0]>240&&px[1]>210&&px[2]<160,`papier jaune : ${px}`)
  // tableau : 3 × 3 cases et 9 textes dans un groupe, en-tête coloré
  const tb=X.tableGroup(d,3,3,'#ff0000')
  assert.equal(tb.type,'group')
  assert.equal(tb.children.filter((c)=>c.type==='shape').length,9)
  assert.equal(tb.children.filter((c)=>c.type==='text').length,9)
  const rt=draw(d,{bg:{type:'color',color:'#ffffff'},layers:[tb]},new Map(),0.5)
  const head=at(rt,Math.round((tb.x+4)*0.5),Math.round((tb.y+4)*0.5))
  assert.ok(head[0]>200&&head[1]<60,`en-tête rouge : ${head}`)
  // chercher et remplacer, sans toucher aux numéros de page
  d.pages[0].layers.push(M.textLayer(d,'title',{text:'Soldes d’été, soldes !'}))
  assert.equal(X.countText(d,'soldes'),2)
  assert.equal(X.replaceText(d,'soldes','Promo'),2)
  assert.match(d.pages[0].layers.at(-1).text,/Promo d’été, Promo !/)
  assert.equal(X.replaceText(d,'1','9'),0)
})

test('Réglages photo en matrice native : mêmes couleurs que le calcul au pixel', async ()=>{
  const {lookMatrices,skiaMatrix,matrixOnly}=await import('../src/design/pixels.js')
  const W=96,H=64,s0=surface(W,H),c0=s0.getCanvas(),p0=K.Paint()
  for(let i=0;i<12;i++){p0.setColor(K.Color(`hsl(${i*30},${40+i*5}%,${20+i*5}%)`));c0.drawRect(K.XYWHRect(i*8,0,8,H),p0)}
  s0.flush();const img=s0.makeImageSnapshot()
  const read=(im)=>im.readPixels(0,0,{width:W,height:H,colorType:4,alphaType:3})
  const cases=[{brightness:30},{contrast:-40},{saturation:60},{brightness:-20,contrast:35,saturation:-30},{hue:40},{sepia:70},
    {temperature:60},{tint:-50},{fade:45},{brightness:15,contrast:20,temperature:-40,tint:30,fade:20,saturation:25,hue:-30,sepia:20}]
  for(const adj of cases){
    const cfg={color:adj},L=lookOf(cfg)
    assert.ok(matrixOnly(L,cfg),JSON.stringify(adj))
    const cpu={data:new Uint8ClampedArray(read(img)),width:W,height:H}
    cssLike(cpu.data,L);processPixels(cpu,cfg,L)
    const M=lookMatrices(L),s=surface(W,H),p=K.Paint()
    p.setColorFilter(M.map(m=>K.ColorFilter.MakeMatrix(skiaMatrix(m))).reduce((inner,outer)=>K.ColorFilter.MakeCompose(outer,inner)))
    s.getCanvas().drawImage(img,0,0,p);s.flush()
    const gpu=read(s.makeImageSnapshot())
    let worst=0;for(let i=0;i<gpu.length;i+=4)for(let k=0;k<3;k++)worst=Math.max(worst,Math.abs(gpu[i+k]-cpu.data[i+k]))
    assert.ok(worst<=3,`${JSON.stringify(adj)} : écart ${worst}`)
  }
  assert.equal(lookMatrices(lookOf({color:{}})),null)
  assert.equal(matrixOnly(lookOf({color:{vignette:30}}),{}),false)
})

test('Éditeur iPhone : agrandir une forme 300 fois avec libération de la mémoire, la page reste juste', async ()=>{
  const {makePageCache}=await import('./pageCache.js')
  const d=M.createDesign(M.formatOf('ig-post')),k=0.25,images=new Map()
  const sq=M.shapeLayer(d,'rect',{fill:'#ff0000'})
  const page={bg:{type:'color',color:'#ffffff'},layers:[M.textLayer(d,'title',{text:'Titre'}),sq]}
  const cache=makePageCache(K,faces)
  const early=cache.picture(d,page,images,k) // page affichée pendant que le calque est redessiné
  for(let i=0;i<300;i++){sq.w+=1;sq.h+=1;sq.x-=0.5;sq.y-=0.5;cache.picture(d,page,images,k)}
  const shot=(pic)=>{const s=surface(d.w*k,d.h*k);s.getCanvas().drawPicture(pic);s.flush();return s.makeImageSnapshot().readPixels(0,0,{width:Math.round(d.w*k),height:Math.round(d.h*k),colorType:4,alphaType:3})}
  // l'ancienne page se dessine toujours (sa propre référence aux dessins libérés)
  const a=shot(early)
  assert.ok(a.some((v,i)=>i%4===0&&v>200&&a[i+1]<60),'carré rouge visible sur l’ancienne page')
  // la page finale correspond au rendu de référence
  const fin=shot(cache.picture(d,page,images,k))
  const ref=surface(d.w*k,d.h*k),g=painter(K,ref.getCanvas(),faces);renderPage(g,d,page,images,{scale:k,quality:'preview'});g.dispose();ref.flush()
  const r=ref.makeImageSnapshot().readPixels(0,0,{width:Math.round(d.w*k),height:Math.round(d.h*k),colorType:4,alphaType:3})
  let off=0;for(let i=0;i<r.length;i+=4)if(Math.abs(r[i]-fin[i])+Math.abs(r[i+1]-fin[i+1])+Math.abs(r[i+2]-fin[i+2])>24)off++
  assert.ok(off/(r.length/4)<0.002,`${off} pixels différents`)
})

test('Éditeur iPhone : un calque en erreur est sauté et signalé, la page reste affichée', async ()=>{
  const {makePageCache}=await import('./pageCache.js')
  const d=M.createDesign(M.formatOf('ig-post')),k=0.25
  const bad={...M.shapeLayer(d,'rect'),id:'casse',type:'group',children:null} // provoque une erreur au dessin
  const good=M.shapeLayer(d,'rect',{fill:'#ff0000'})
  const page={bg:{type:'color',color:'#ffffff'},layers:[bad,good]}
  const errors=[]
  const cache=makePageCache(K,faces,(e,l)=>errors.push(l.id))
  const s=surface(d.w*k,d.h*k);s.getCanvas().drawPicture(cache.picture(d,page,new Map(),k));s.flush()
  const px=s.makeImageSnapshot().readPixels(0,0,{width:Math.round(d.w*k),height:Math.round(d.h*k),colorType:4,alphaType:3})
  assert.deepEqual(errors,['casse'])
  assert.ok(px.some((v,i)=>i%4===0&&v>200&&px[i+1]<60),'le carré rouge est dessiné malgré le calque en erreur')
  assert.throws(()=>makePageCache(K,faces).picture(d,page,new Map(),k)) // sans gestionnaire, l'erreur remonte
})

// photo de test des comparaisons avec le navigateur : dégradé de teintes et de lumière, bruit, peau, damier
function lookImage(){
  const W=160,H=120,d=new Uint8ClampedArray(W*H*4);let s=12345
  const rnd=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff}
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=(y*W+x)*4,h=x/W*6,l=0.15+0.75*y/H,c=(1-Math.abs(2*l-1))*0.8,X=c*(1-Math.abs(h%2-1)),m=l-c/2
    const [r,g,b]=h<1?[c,X,0]:h<2?[X,c,0]:h<3?[0,c,X]:h<4?[0,X,c]:h<5?[X,0,c]:[c,0,X]
    const n=(rnd()-0.5)*24
    d[i]=(r+m)*255+n;d[i+1]=(g+m)*255+n;d[i+2]=(b+m)*255+n;d[i+3]=255
    if(x>20&&x<44&&y>14&&y<38){d[i]=230;d[i+1]=190;d[i+2]=160}
    if(x>116&&x<140&&y>80&&y<104){d[i]=d[i+1]=d[i+2]=40+((x+y)%2)*30}
  }
  return {img:K.Image.MakeImage({width:W,height:H,colorType:4,alphaType:3},K.Data.fromBytes(new Uint8Array(d.buffer)),W*4),width:W,height:H}
}
function shown(r,W,H){ // photo telle qu'affichée (matrice de couleur comprise), en couleurs prémultipliées
  const s=surface(W,H),g=painter(K,s.getCanvas(),faces)
  g.drawImage(r,0,0,r.width,r.height,0,0,W,H);g.dispose();s.flush()
  return s.makeImageSnapshot().readPixels(0,0,{width:W,height:H,colorType:4,alphaType:3})
}

test('Filtres photo iPhone : mêmes couleurs que le rendu du navigateur (web, Windows)', ()=>{
  const ref=JSON.parse(readFileSync(new URL('./webLooks.fixture.json',import.meta.url),'utf8'))
  const src=lookImage(),G=8,W=160,H=120
  const lFor=(name)=>{
    if(name.startsWith('filtre '))return {filter:{id:name.slice(7),amount:100}}
    if(name==='réglage bloom 60')return {adjust:{bloom:60}}
    if(name==='réglage fade 50')return {adjust:{fade:50}}
    return {adjust:{brightness:20,contrast:30,saturation:-30}}
  }
  for(const [name,b64] of Object.entries(ref)){
    const px=shown(look(src,lFor(name),{quality:'preview',need:W}),W,H),want=Buffer.from(b64,'base64')
    let sum=0,k=0
    for(let by=0;by<H/G;by++)for(let bx=0;bx<W/G;bx++){
      const acc=[0,0,0]
      for(let y=by*G;y<by*G+G;y++)for(let x=bx*G;x<bx*G+G;x++){const i=(y*W+x)*4;for(let j=0;j<3;j++)acc[j]+=px[i+j]*px[i+3]/255}
      for(let j=0;j<3;j++)sum+=Math.abs(acc[j]/G/G-want[k++])
    }
    assert.ok(sum/k<2.5,`${name} : écart moyen ${(sum/k).toFixed(2)} avec le navigateur`)
  }
})

test('Filtres photo iPhone : réglages de couleur sans calcul, effets au pixel à la définition affichée', ()=>{
  const big=(()=>{const s=surface(2400,1600),c=s.getCanvas(),p=K.Paint();p.setColor(K.Color('#3a7bd5'));c.drawRect(K.XYWHRect(0,0,2400,1600),p);s.flush();return {img:s.makeImageSnapshot(),width:2400,height:1600}})()
  // luminosité, contraste… : même photo (pleine définition), une matrice appliquée à l'affichage
  const col=look(big,{adjust:{brightness:30,contrast:20,temperature:40}},{need:900})
  assert.equal(col.img,big.img)
  assert.ok(col.colorFilter)
  // effet au pixel : traité à la taille où on le voit, et à mi-définition pendant le geste
  const fx=look(big,{filter:{id:'lueur',amount:100}},{need:900})
  assert.equal(Math.max(fx.width,fx.height),900)
  const moving=look(big,{filter:{id:'lueur',amount:100}},{need:900,live:true})
  assert.equal(Math.max(moving.width,moving.height),450)
  assert.equal(Math.max(look(big,{filter:{id:'lueur',amount:100}},{need:2000,live:true}).width,0),480)
  // aucun réglage : la photo d'origine telle quelle
  assert.equal(look(big,{},{need:900}),big)
  for(const f of FILTERS){const r=look(big,{filter:{id:f.id,amount:100}},{need:300});assert.ok(r.img&&r.width<=2400,f.id)}
})

test('Éditeur iPhone : après un réglage au curseur, la photo revient en pleine définition', ()=>{
  const d=M.createDesign(M.formatOf('ig-post')),page=d.pages[0]
  const images=new Map([['p',{...photo()}]])
  const l=M.imageLayer(d,{id:'p',w:200,h:100},{x:0,y:0,w:1080,h:540,filter:{id:'lueur',amount:100}})
  assert.equal(l.media,'p')
  M.addLayer(page,l)
  const cache=makePageCache(K,faces)
  const before=cache.stats.recorded
  cache.picture(d,page,images,0.36,{dpr:3,detail:'live'})
  const liveCount=cache.stats.recorded
  cache.picture(d,page,images,0.36,{dpr:3,detail:'live'})
  assert.equal(cache.stats.recorded,liveCount,'pendant le geste, rien ne change : pas de nouveau dessin')
  cache.picture(d,page,images,0.36,{dpr:3,detail:''})
  assert.ok(cache.stats.recorded>liveCount,'doigt relevé : le calque photo est redessiné en pleine qualité')
  assert.ok(liveCount>before)
  void l
})
