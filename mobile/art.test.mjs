import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import CanvasKitInit from 'canvaskit-wasm'
import {JsiSkApi} from './node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'
import {scene} from './scene.mjs'
import {texturePlan,textureIndex,writeFrames,overlayCache} from './textures.mjs'
import {collection,artwork,artworkSequence,render,titleSample} from './art.mjs'
import {MONTAGES,layersOf} from '../src/montages.js'
import {samplePixels,swatch} from './swatches.mjs'
import {FILTERS} from '../src/filters.js'
const K=JsiSkApi(await CanvasKitInit())
const faces=new Map([['Montserrat',K.Typeface.MakeFreeTypeFaceFromData(K.Data.fromBytes(new Uint8Array(readFileSync(new URL('./generated/montserrat.ttf',import.meta.url)))))]])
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
