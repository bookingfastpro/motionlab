import test from 'node:test'
import assert from 'node:assert/strict'
import {LUTS,lutCube,lutSettings,sampleLut} from '../src/luts.js'
import {needsPixels,processPixels} from '../src/effects.js'
import {gradeValues} from '../src/movieComposition.js'
import {mobileLook,cubeGrade} from '../mobile/look.mjs'

test('45 tables flottantes valides et interpolation fidèle aux nœuds Core Image',()=>{
  assert.equal(new Set(LUTS.map(p=>p.id)).size,45)
  for(const {id} of LUTS){
    const lut={id}
    const table=gradeValues(cubeGrade(mobileLook({lut})))
    assert.equal(table.length,32**3*4)
    assert.ok(table.every((val,i)=>Number.isFinite(val)&&val>=0&&val<=1&&(i%4!==3||val===1)))
    for(let i=0;i<32768;i+=151){
      const out=[]
      sampleLut(table,(i&31)*255/31,((i>>5)&31)*255/31,(i>>10)*255/31,out)
      for(let j=0;j<3;j++)assert.ok(Math.abs(out[j]-table[i*4+j]*255)<1e-5)
    }
  }
})
function web(lut){
  const data=new Uint8ClampedArray([200,139,92,155,40,72,194,255,255,255,255,255])
  processPixels({width:3,height:1,data},{lut})
  return data
}
test('Intensité, protection des tons chair et conservation de la transparence',()=>{
  const id='nocturne'
  const original=web(null),full=web({id}),half=web({id,amount:50})
  assert.deepEqual(web({id,amount:0}),original)
  assert.equal(needsPixels({lut:{id,amount:0}}),false)
  assert.equal(needsPixels({lut:{id}}),true)
  assert.equal(full[3],155)
  assert.ok(half.every((v,i)=>Math.abs(v-(original[i]+full[i])/2)<=1))
  const skin=web({id,skin:100})
  assert.ok(Math.abs(skin[0]-200)<Math.abs(full[0]-200))
  assert.deepEqual(skin.slice(4,8),full.slice(4,8))
  for(const key of ['warmth','contrast','chroma'])assert.notDeepEqual(web({id,[key]:60}),full)
  assert.equal(lutSettings({id:'invalid'}),null)
  assert.equal(lutSettings({id,amount:250}).amount,100)
  assert.equal(lutCube({id}),lutCube({id,amount:100}))
})
test('Les réglages existants et la LUT sont combinés dans le cube natif',()=>{
  const c={color:{temperature:12},lut:{id:'ambre',amount:75}}
  const grade=cubeGrade(mobileLook(c))
  const data=gradeValues(grade)
  assert.notDeepEqual(data,lutCube(c.lut))
  assert.equal(grade.temperature,12)
  const rgb=new Uint8ClampedArray([82,148,181,255])
  processPixels({width:1,height:1,data:rgb},c)
  const out=[]
  sampleLut(data,82,148,181,out)
  assert.ok(out.every((v,i)=>Math.abs(v-rgb[i])<2))
})

test('Naturel · gris neutres et progressifs, noirs et blancs préservés, vibrance sélective',()=>{
  const natural=LUTS.filter(p=>p.cat==='Naturel')
  assert.equal(natural.length,9)
  for(const p of natural){
    const table=lutCube(p)
    const rgb=(r,g,b)=>{const a=[];sampleLut(table,r,g,b,a);return a}
    let last=-1
    for(let i=0;i<=255;i++){
      const [r,g,b]=rgb(i,i,i)
      assert.ok(Math.abs(r-g)<1e-5&&Math.abs(g-b)<1e-5&&r>last,p.name)
      last=r
    }
    assert.deepEqual(rgb(0,0,0),[0,0,0])
    assert.deepEqual(rgb(255,255,255),[255,255,255])
    const [red,,blue]=rgb(65,135,180)
    assert.ok(blue-red>115,p.name)
    const [r,g,b]=rgb(200,139,92)
    assert.ok(Math.abs((g-b)/(r-b)-47/108)<.01&&r-b<(p.power?125:116),p.name)
    assert.ok(rgb(128,128,128)[0]>128,p.name)
  }
})

test('Naturel intense · noirs denses, contraste et saturation visibles sur le web et sur mobile',()=>{
  for(const id of ['nature-punch','nature-deep','nature-pop']){
    const lut={id}
    const data=new Uint8ClampedArray([32,32,32,255,192,192,192,255,65,135,180,255])
    processPixels({width:3,height:1,data},{lut})
    assert.ok(data[0]<=22 && data[4]>=211 && data[10]-data[8]>=150,id)
    const table=gradeValues(cubeGrade(mobileLook({lut})))
    assert.deepEqual(table,lutCube(lut))
  }
})
