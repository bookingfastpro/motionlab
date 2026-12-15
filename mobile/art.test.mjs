import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import CanvasKitInit from 'canvaskit-wasm'
import {JsiSkApi} from './node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'
import {scene} from './scene.mjs'
import {texturePlan,textureIndex,writeFrames,overlayCache} from './textures.mjs'
import {collection,artwork,artworkSequence,render,titleSample,elementPicture} from './art.mjs'
import {profilePhoto} from './paint.js'
import {elementOptions,elementItem,changeElement,editRows,elementPose} from './elementOptions.mjs'
import {MONTAGES,layersOf} from '../src/montages.js'
import {samplePixels,swatch} from './swatches.mjs'
import {FILTERS} from '../src/filters.js'
const K=JsiSkApi(await CanvasKitInit())
const faces=new Map([['Montserrat',K.Typeface.MakeFreeTypeFaceFromData(K.Data.fromBytes(new Uint8Array(readFileSync(new URL('./generated/montserrat.ttf',import.meta.url)))))]])
const elementClip=a=>({id:'c',...a.clip,text:a.text??a.name,style:a.style,start:1,in:0,speed:1,scale:1,opacity:1})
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
    const draw=clip=>Buffer.from(artwork(K,faces,180,320,clip,1.6))
    const base=changeElement(c,a.key&&!a.widget&&!a.accent?{panelAlpha:.8}:{},1)
    const original=draw(base)
    for(const [key] of colors){
      if(original.equals(draw(changeElement(base,{[key]:'#12ab34'},1))))unchanged.push(a.id+'/'+key)
    }
    for(const [key] of fields){
      const render=c=>Buffer.from(artwork(K,faces,180,320,c,key==='button' ? .5 : 1.6))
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
