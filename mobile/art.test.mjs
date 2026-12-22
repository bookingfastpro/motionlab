import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import CanvasKitInit from 'canvaskit-wasm'
import {JsiSkApi} from './node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'
import {scene} from './scene.mjs'
import {texturePlan,textureIndex,writeFrames,overlayCache,warmPlan,exportWarmup} from './textures.mjs'
import {collection,artwork,artworkSequence,render,titleSample,elementPicture} from './art.mjs'
import {profilePhoto} from './paint.js'
import {elementOptions,elementItem,changeElement,editRows,elementPose} from './elementOptions.mjs'
import {MONTAGES,layersOf} from '../src/montages.js'
import {samplePixels,swatch,pickColor} from './swatches.mjs'
import {autoLook} from '../src/autoLook.js'
import {FILTERS} from '../src/filters.js'
import {motionLists,motionPatch,demoClip,demoPose,previewSpan,changeTitle,copyCaptionSettings,replaceSlot,soundInSlot,colorChannels,colorHex} from './styling.mjs'
import {DECOS,BG_SHAPES} from '../src/text.js'
import {motions} from '../src/editorial.js'
const K=JsiSkApi(await CanvasKitInit())
const faces=new Map([['Montserrat',K.Typeface.MakeFreeTypeFaceFromData(K.Data.fromBytes(new Uint8Array(readFileSync(new URL('./generated/montserrat.ttf',import.meta.url)))))]])
const elementClip=a=>({id:'c',...a.clip,text:a.text??a.name,style:a.style,start:1,in:0,speed:1,scale:1,opacity:1})
test('Titres suivis • la projection du plan change le rendu Skia des huit styles',async()=>{
  const {sceneStyles}=await import('../src/sceneTitle.js')
  for(const a of sceneStyles){
    const frame=planeTilt=>Buffer.from(artwork(K,faces,384,216,{in:0,out:3,text:a.text,style:{...a.style,planeTilt}},1))
    assert.ok(!frame(60).equals(frame(0)),a.id)
  }
})
test('Les 100 superpositions restent animées en paysage, après les deux premières secondes',()=>{
  const overlays=collection['Éléments'].filter(a=>a.overlay)
  assert.equal(overlays.length,100)
  for(const a of overlays){
    const c={...elementClip(a),x:0,y:0}
    const frame=t=>Buffer.from(artwork(K,faces,320,180,c,t))
    assert.ok(!frame(2.1).equals(frame(2.47)),a.id)
  }
})
test('Les vignettes Skia montrent les mouvements, décors et fonds du catalogue',()=>{
  const frame=(c,t)=>{
    const pic=elementPicture(K,faces,90,54,c,0,t)
    try{return Buffer.from(render(K,faces,90,54,(g,w,h,s)=>s.getCanvas().drawPicture(pic)))}
    finally{pic.dispose()}
  }
  const frozen=[],empty=Buffer.from(render(K,faces,90,54,()=>{}))
  for(const [key,list] of Object.entries({...motionLists,entry:motions,deco:DECOS,bgShape:BG_SHAPES})){
    for(const id of Object.keys(list)){
      const c=demoClip(key,id)
      assert.ok(!frame(c,demoPose(key,id)).equals(empty),key+'/'+id+' sans aperçu')
      const times=key==='animOut'?[.95,1.31,1.49]:[.06,.27,1.14]
      const [a,b,d]=times.map(t=>frame(c,t))
      if(id!=='none'&&key!=='bgShape'&&key!=='deco'&&a.equals(b)&&b.equals(d))frozen.push(key+'/'+id)
    }
  }
  assert.deepEqual(frozen,[])
  const c=motionPatch({...demoClip('deco','line'),start:5,out:4},'animOut','fade',{dur:1})
  assert.deepEqual(previewSpan(c,'animOut'),[7.45,9])
  assert.ok(texturePlan({width:200,height:200,fps:60},{},c).count>=42)
})
test('Les réglages typographiques modifient bien le rendu du titre exporté',()=>{
  const c=changeTitle(demoClip('textAnim','none'),{text:'Salut\nToi',size:120,bold:false},0)
  const draw=p=>Buffer.from(artwork(K,faces,400,320,changeTitle(c,p,0),1))
  const before=draw({})
  for(const p of [{italic:true},{bold:true},{size:95},{align:'right'},{upper:true},{lineHeight:1.55},
    {letterSpacing:.1},{strokeW:10},{stroke2W:15},{shadow:true},{hardShadow:15},{glow:55},{extrude:12},
    {bg:true},{rgbSplit:55},{fill:'gradient'},{sub:{color:'#ffff00'}}]){
    assert.ok(!before.equals(draw(p)),JSON.stringify(p))
  }
  assert.deepEqual(before,draw({}))
})
test('Brouillon de sous-titre indépendant, mots synchronisés et copie de position ciblée',()=>{
  const a={...demoClip('textAnim','none'),caption:true,id:'a',text:'ici',words:[{text:'ici',start:.3,end:.9}]}
  const b={...a,id:'b',scale:2}
  const c=changeTitle(a,{text:'là',x:.1,color:'#f54432'},0)
  assert.equal(a.words[0].text,'ici')
  assert.deepEqual(c.words,[{text:'là',start:.3,end:.9}])
  assert.equal(changeTitle(c,{text:'deux mots'},0).words.length,2)
  copyCaptionSettings([a,b],c,true,true)
  assert.equal(b.x,.1)
  assert.equal(b.scale,2)
  assert.deepEqual(b.style,c.style)
  assert.notEqual(b.style,c.style)
  for(const hex of ['#ff0000','#00ff00','#0000ff','#ffff00','#ffffff','#000000'])assert.equal(colorHex(colorChannels(hex)),hex)
})
test('Remplacer un cadre garde la durée du modèle et une seule source de son',()=>{
  const c={id:'a',linkId:'linked',in:1,out:7,speed:1,start:3,volume:1,frame:{z0:1.2},keys:[{t:1},{t:4},{t:7}]}
  const next=replaceSlot(c,{id:'m',type:'video',duration:3})
  assert.equal(next.out/next.speed,6)
  assert.equal(next.linkId,c.linkId)
  assert.deepEqual(next.keys.map(k=>k.t),[0,1.5,3])
  assert.deepEqual(c.keys.map(k=>k.t),[1,4,7])
  assert.deepEqual(next.frame,c.frame)
  const parts=soundInSlot([next,{...c,id:'b',volume:0}],'b',true)
  assert.deepEqual(parts.map(p=>p.volume),[0,1])
  assert.equal(replaceSlot(parts[1],{id:'p',type:'image'}).volume,0)
  assert.equal(next.volume,1)
})
test('Chaque élément propose uniquement ses champs et se dessine pendant les modifications',()=>{
  assert.ok(!elementItem({text:'Titre ordinaire',style:{}}))
  const unchanged=[]
  for(const a of collection['Éléments']){
    const c=elementClip(a)
    const item=elementItem(c)
    assert.equal(item,a)
    const {colors,fields,level}=elementOptions(item)
    const old=JSON.stringify(c)
    assert.equal(!!level,a.style.value!=null)
    assert.equal(fields.length===0,!!a.accent)
    for(const [key] of fields)assert.equal(typeof (key==='text'?c.text:c.style[key]),'string',a.id+' / '+key)
    const clip=changeElement(c,{color:'#12ab34',animSpeed:1.75,opacity:.65},1)
    for(const t of [null,.48]){
      const pic=elementPicture(K,faces,180,320,clip,1,t)
      pic.dispose()
    }
    // le libellé et la première couleur se voient avant le clic
    const early=a.key==='kFollow'
    const draw=(clip,t=1.6)=>Buffer.from(artwork(K,faces,180,320,clip,t))
    const base=changeElement(c,a.key&&!a.widget&&!a.accent?{panelAlpha:.8}:{},1)
    const original=draw(base)
    for(const [key] of colors){
      const t=early&&key==='color' ? .5 : 1.6
      if(draw(base,t).equals(draw(changeElement(base,{[key]:'#12ab34'},1),t)))unchanged.push(a.id+'/'+key)
    }
    for(const [key] of fields){
      const render=c=>Buffer.from(artwork(K,faces,180,320,c,key==='button'||early&&key==='text' ? .5 : 1.6))
      if(render(base).equals(render(changeElement(base,{[key]:'19'},1))))unchanged.push(a.id+'/'+key)
    }
    if(level&&original.equals(draw(changeElement(base,{value:0},1))))unchanged.push(a.id+'/value')
    assert.equal(JSON.stringify(c),old)
  }
  assert.deepEqual(unchanged,[])
})
test('Profil modifiable avant et après le clic, portrait intégré à la sauvegarde et au rendu',()=>{
  const c=elementClip(collection['Éléments'].find(a=>a.id==='subscribe'))
  assert.deepEqual(elementOptions(elementItem(c)).fields.map(([k])=>k),['text','handle','button','confirmed'])
  const avatar=profilePhoto(K,render(K,faces,400,240,g=>{g.fillStyle='#22ff88';g.fillRect(0,0,400,240)}),3)
  assert.match(avatar,/^data:image\/(jpeg|png);base64,/)
  const next=JSON.parse(JSON.stringify(changeElement(c,{avatar,handle:'@studio',button:'Suivre',confirmed:'Merci'},1)))
  const draw=(clip,t)=>artwork(K,faces,240,426,clip,t)
  assert.notDeepEqual(draw(next,.5),draw(changeElement(next,{avatar:undefined},1),.5))
  assert.notDeepEqual(draw(next,.5),draw(changeElement(next,{button:'Autre'},1),.5))
  assert.notDeepEqual(draw(next,1.5),draw(changeElement(next,{confirmed:'Autre'},1),1.5))
})
test('Chapitres, sondage et clés d’opacité restent indépendants de la version initiale',()=>{
  const c=elementClip(collection['Éléments'].find(a=>a.agenda))
  const old=structuredClone(c)
  let rows=editRows(c.style.rows,0,{time:'03:00',title:'Suite'})
  rows=editRows(rows,0,1)
  assert.deepEqual(rows[1],{time:'03:00',title:'Suite'})
  for(let i=0;i<15;i++)rows=editRows(rows,0,'add')
  assert.equal(rows.length,12)
  for(let i=0;i<15;i++)rows=editRows(rows,0,'delete')
  assert.equal(rows.length,1)
  assert.deepEqual(c,old)
  const vote=elementClip(collection['Éléments'].find(a=>a.key==='vote'))
  vote.keys=[{t:0,x:0,y:0,scale:1,rot:0,opacity:1}]
  const updated=changeElement(vote,{value:0,detail:'Oui',extra:'Non',opacity:.23,y:-.18,scale:1.2},2)
  assert.equal(vote.keys.length,1)
  assert.equal(elementPose(updated,2).opacity,.23)
  assert.equal(elementPose(updated,2).y,-.18)
  assert.equal(elementPose(updated,2).scale,1.2)
  assert.equal(updated.style.value,0)
  assert.equal(updated.style.extra,'Non')
  assert.notEqual(updated.style.detail,vote.style.detail)
})
for(const [kind,items] of Object.entries(collection))test('Skia · '+kind,()=>{
  for(const a of items){
    const c={in:0,out:4,speed:1,...a.clip,style:a.style,text:a.text||a.name}
    for(const t of [.4,1.8])assert.ok(artwork(K,faces,216,384,c,t).length>100,a.name)
  }
})
test('Skia · une seconde de raccord à 60 et 120 i/s produit autant de PNG distincts',()=>{
  const c={start:2,in:0,out:4,speed:1,text:'Onde',style:{element:'accent-pulse',animSpeed:1,color:'#ffffff'}}
  for(const fps of [60,120]){
    const item={start:2,end:6,overlap:1,firstFrame:fps,cutAt:2,cutDuration:1,textureRate:fps}
    const {at,count}=texturePlan({width:180,height:320,fps},item,c)
    item.textureCount=count
    const images=new Set()
    for(let i=0;i<fps;i++){
      const index=textureIndex(item,c,1+i/fps)
      assert.equal(index,i)
      images.add(Buffer.from(artwork(K,faces,180,320,c,at(index))).toString('base64'))
    }
    assert.equal(images.size,fps)
  }
})
test('Skia · la surface réutilisée ne garde aucune trace des images précédentes',()=>{
  for(const style of [{textAnim:'wave'},{element:'accent-pulse',animSpeed:1,color:'#ffffff'},collection['Éléments'][0].style]){
    const c={start:0,in:0,out:4,speed:1,text:'Essai',style}
    const group=artworkSequence(K,faces,180,320,c)
    try{
      for(const fps of [60,120])for(const i of [25,26,27,90,1,0]){
        assert.deepEqual(group.frame(i/fps),artwork(K,faces,180,320,c,i/fps))
      }
    }finally{group.dispose()}
  }
})
test('Préparation · écritures limitées, progression réelle et nettoyage après annulation ou erreur',async()=>{
  let busy=0,peak=0,live=true
  const saved=[],reports=[]
  const write=async i=>{
    peak=Math.max(peak,++busy)
    await Promise.resolve()
    saved.push(i)
    busy--
  }
  const ok=await writeFrames(7,[0,0,2,3,3,3,6],write,()=>live,(i,n)=>reports.push([i,n]))
  assert.ok(ok)
  assert.equal(peak,3)
  assert.deepEqual(saved,[0,2,3,6])
  assert.deepEqual(reports,[[4,7],[7,7]])
  saved.length=0
  assert.equal(await writeFrames(20,null,write,()=>live,()=>{live=false}),false)
  assert.deepEqual(saved,[0,1,2])
  await assert.rejects(writeFrames(6,null,async i=>{
    if(i===1)throw Error('Plus de place')
    await write(i)
  },()=>true),/Plus de place/)
  assert.equal(busy,0)
})
test('Un nouvel export peut reprendre les calques identiques du projet sans recalcul',()=>{
  const c={start:0,in:0,out:2,speed:1,text:'Intro',style:{textAnim:'wave'}}
  const key=(fps=60,width=1080,clip=c)=>texturePlan({width,height:1920,fps},{start:0,end:2,firstFrame:0},clip).key
  const discarded=[]
  const cache=overlayCache(files=>discarded.push(files),100,4)
  const frames=[{exists:true},{exists:true},{exists:true}]
  cache.add(key(),'suite',frames,60)
  assert.equal(cache.find(key()),'suite')
  cache.finish()
  assert.equal(cache.find(key()),'suite')
  assert.equal(cache.find(key(120)),undefined)
  assert.equal(cache.find(key(60,720)),undefined)
  assert.equal(cache.find(key(60,1080,{...c,text:'Fin'})),undefined)
  const tooLarge=[{exists:true}],tooMany=[{exists:true},{exists:true}]
  cache.add('large','large',tooLarge,41)
  cache.add('many','many',tooMany,20)
  assert.equal(discarded.length,0)
  cache.finish()
  assert.deepEqual(discarded,[tooLarge,tooMany])
  frames[1].exists=false
  assert.equal(cache.find(key()),undefined)
  cache.add(key(),'réparé',tooMany,20)
  cache.finish()
  assert.equal(discarded.at(-1),frames)
  assert.equal(cache.find(key()),'réparé')
  cache.clear()
  assert.equal(cache.find(key()),undefined)
  assert.equal(discarded.length,4)
})
test('La pipette et la correction mesurent les pixels du média sans marge ni image de substitution',()=>{
  assert.equal(samplePixels(K,null,true),null)
  const bytes=render(K,faces,240,64,g=>{
    g.fillStyle='#ff0000';g.fillRect(0,0,120,64)
    g.fillStyle='#00ff00';g.fillRect(120,0,120,64)
  })
  const data=samplePixels(K,bytes,true)
  assert.equal(pickColor(data,0,0),'#ff0000')
  assert.equal(pickColor(data,1,1),'#00ff00')
  assert.equal(autoLook([data]).mean,113)
})
test('Skia · les filtres produisent des vignettes distinctes sans altérer la source',()=>{
  const image=samplePixels(K),original=image.slice()
  const outputs=new Set(FILTERS.map(f=>swatch(K,image,f.id)))
  assert.ok(outputs.size>=45,outputs.size+' filtres distincts')
  assert.deepEqual(image,original)
})
test('Skia · décors des modèles',()=>{
  for(const model of MONTAGES)for(const l of layersOf(model))if(l.kind==='deco')assert.ok(render(K,faces,216,384,l.fn).length>100)
})
test('Skia · les aperçus des titres et éléments restent visibles',()=>{
  for(const items of Object.values(collection))for(const a of items){
    const c={in:0,out:4,speed:1,...a.clip,style:a.style,text:a.text||a.name}
    assert.ok(titleSample(K,faces,c).length>600,a.name)
  }
})
test('Skia · les démos changent réellement en lecture dans les trois orientations',()=>{
  for(const model of MONTAGES)for(const [w,h] of [[90,160],[160,90],[120,120]]){
    const demo=scene(K,faces,model,w,h)
    const surface=K.Surface.Make(w,h)
    const samples=new Set()
    for(const f of [.09,.44,.86]){
      const pic=demo.frame(f*model.dur)
      surface.getCanvas().drawPicture(pic)
      surface.flush()
      const image=surface.makeImageSnapshot()
      samples.add(image.encodeToBase64())
      image.dispose()
      pic.dispose()
    }
    demo.dispose()
    surface.dispose()
    assert.ok(samples.size>1,model.id+' '+w+'x'+h)
  }
})
test('Skia · les filtres de netteté préservent les nuances sombres',()=>{
  for(const id of ['4k','8k']){
    const image=samplePixels(K)
    for(let i=0;i<image.length;i+=4){
      const x=i/4%132
      image[i]=image[i+1]=image[i+2]=Math.floor(x/22)*8
    }
    const bytes=Buffer.from(swatch(K,image,id).split(',')[1],'base64')
    const result=samplePixels(K,bytes)
    for(let j=0;j<6;j++){
      const v=result[(132*60+22*j+10)*4]
      assert.ok(v>=j*8&&v<=j*8+3,id+' niveau '+j*8+' → '+v)
    }
  }
})

import {motionArt} from '../src/motionArt.js'
import {designKeys,cutShapes,paintCut} from '../src/motionCuts.js'
test('116 créations vectorielles en vingt et une familles, chacune animée, stable et modifiable',()=>{
  assert.equal(motionArt.length,116)
  assert.equal(new Set(motionArt.map(a=>a.cat)).size,21)
  const rendered=new Set()
  for(const item of motionArt){
    const c=elementClip(item)
    const frame=t=>Buffer.from(artwork(K,faces,240,136,c,t))
    assert.equal(elementItem(c),item)
    const end=frame(1.6)
    assert.ok(!frame(.18).equals(end),item.id+' statique')
    assert.ok(frame(3).equals(end),item.id+' instable')
    rendered.add(end.toString('base64'))
    assert.ok(texturePlan({width:240,height:136,fps:60},{},c).count>=89)
  }
  assert.equal(rendered.size,116)
})
test('Les vignettes Skia des 18 volets ont des rendus distincts',()=>{
  const results=new Set()
  for(const key of designKeys){
    const frame=t=>Buffer.from(render(K,faces,160,90,g=>paintCut(g,cutShapes(key,t,160,90),160,90)))
    const a=frame(.24)
    assert.ok(!frame(.36).equals(a),key)
    results.add(a.toString('base64'))
  }
  assert.equal(results.size,18)
})

test('Préparation anticipée et export retrouvent exactement les mêmes pixels',()=>{
  const base={id:'t',text:'Studio',style:{element:'design-prism',color:'#ffffff'},start:.523,in:.23,out:5,speed:1}
  const opts={width:1080,height:1920,fps:60}
  const clips=[base,{...base,id:'linked',linkId:'m'},{...base,id:'cut',trans:{dur:.5}},
    {...base,id:'heavy'}, {...base,id:'static',style:{}},{id:'v',mediaId:'v'}]
  const warm=warmPlan(opts,clips)
  assert.deepEqual(warm.visual.map(x=>x.clipId),['t','static'])
  const hot=texturePlan(warm,warm.visual[0],base)
  const full={start:base.start,end:base.start+(base.out-base.in),firstFrame:32}
  assert.equal(hot.key,texturePlan(opts,full,base).key)
  assert.notEqual(hot.key,texturePlan({...opts,fps:30},full,base).key)
  assert.notEqual(hot.key,texturePlan({...opts,width:720,height:1280},full,base).key)
  assert.notEqual(hot.key,texturePlan(opts,full,{...base,text:'Suite'}).key)
  assert.equal(hot.key,texturePlan(opts,full,{...base,x:.3,rot:20}).key)
})
test('Modifier la résolution annule les images en cours, valider reprend la séquence sans doublon',async()=>{
  for(const confirm of [true,false]){
    const writes=[]
    let resume,started
    const ready=new Promise(r=>started=r)
    const gate=new Promise(r=>resume=r)
    let done
    const task=exportWarmup((active,idle,report)=>{
      done=writeFrames(5,null,async i=>{writes.push(i);if(!i){started();await gate}},active,report,idle)
      return done
    })
    await ready
    const claimed=confirm?task.claim(()=>true,()=>{}):null
    task.cancel()
    resume()
    await claimed
    assert.equal(await done,confirm)
    assert.deepEqual(writes,confirm?[0,1,2,3,4]:[0])
  }
})

test('Filtres iOS · une capture centrée remplit la carte en portrait et en paysage',()=>{
  assert.equal(samplePixels(K,null,'cover'),null)
  for(const [w,h] of [[240,80],[80,240]]){
    const data=samplePixels(K,render(K,faces,w,h,g=>{
      g.fillStyle='#ff0000';g.fillRect(0,0,w,h)
      g.fillStyle='#00ff00';g.fillRect((w-80)/2,(h-80)/2,80,80)
    }),'cover')
    for(const x of [0,.5,1])for(const y of [0,.5,1])assert.equal(pickColor(data,x,y),'#00ff00')
  }
})

import {LUTS} from '../src/luts.js'
test('LUT · Toutes les miniatures Skia différentes sans altérer la capture',()=>{
  const pixels=samplePixels(K),saved=pixels.slice()
  const shots=new Set(LUTS.map(p=>swatch(K,pixels,p.id,null,true)))
  assert.equal(shots.size,LUTS.length)
  assert.deepEqual(pixels,saved)
})
