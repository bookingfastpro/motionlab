import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import CanvasKitInit from 'canvaskit-wasm'
import {JsiSkApi} from './node_modules/@shopify/react-native-skia/lib/commonjs/skia/web/JsiSkia.js'
import {collection,artwork,render} from './art.mjs'
import {MONTAGES,layersOf} from '../src/montages.js'
const K=JsiSkApi(await CanvasKitInit())
const faces=new Map([['Montserrat',K.Typeface.MakeFreeTypeFaceFromData(K.Data.fromBytes(new Uint8Array(readFileSync(new URL('./generated/montserrat.ttf',import.meta.url)))))]])
for(const [kind,items] of Object.entries(collection))test('Skia · '+kind,()=>{
  for(const a of items){
    const c={in:0,out:4,speed:1,...a.clip,style:a.style,text:a.text||a.name}
    for(const t of [.4,1.8])assert.ok(artwork(K,faces,216,384,c,t).length>100,a.name)
  }
})
test('Skia · décors des modèles',()=>{
  for(const model of MONTAGES)for(const l of layersOf(model))if(l.kind==='deco')assert.ok(render(K,faces,216,384,l.fn).length>100)
})
