import test from 'node:test'
import assert from 'node:assert/strict'
import {LUTS,lutCube,lutSettings,sampleLut} from '../src/luts.js'
import {needsPixels,processPixels} from '../src/effects.js'
import {gradeValues} from '../src/movieComposition.js'
import {mobileLook,cubeGrade} from '../mobile/look.mjs'

test('36 tables flottantes valides et interpolation fidèle aux nœuds Core Image',()=>{
  assert.equal(new Set(LUTS.map(p=>p.id)).size,36)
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
