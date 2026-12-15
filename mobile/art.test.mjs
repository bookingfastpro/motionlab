import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import CanvasKitInit from 'canvaskit-wasm'
import {JsiSkApi} from './node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'
import {scene} from './scene.mjs'
import {texturePlan,textureIndex} from './textures.mjs'
import {collection,artwork,render,titleSample} from './art.mjs'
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
