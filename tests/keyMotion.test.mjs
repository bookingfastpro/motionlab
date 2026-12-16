import test from 'node:test'
import assert from 'node:assert/strict'
import {keyAt,placeInScene,propsAt,toggleKey,canSmoothPositions,smoothPositions} from '../src/effects.js'

const key=(t,x,y=0)=>({t,x,y,rot:0,scale:1,opacity:1})
const clip=()=>({start:0,in:0,out:4,speed:1,keys:[]})

test('Un geste à deux axes reste sur la clé choisie, même entre deux clés proches',()=>{
  const c=clip()
  toggleKey(c,0)
  for(let i=0;i<120;i++){
    placeInScene(c,'x',i/500,.8,16/9)
    placeInScene(c,'y',-i/500,.8,16/9)
  }
  assert.equal(c.keys.length,2)
  assert.deepEqual(c.keys[1],key(.8,119/500,-119/500))
  c.keys.push(key(.82,.5))
  assert.equal(keyAt(c,.814),c.keys[2])
})

test('Panoramique irrégulier à 120 i/s, vitesse continue et aucun retour en arrière',()=>{
  const c=clip()
  c.keys=[key(0,-.4),key(.3,-.25),key(.83,-.24),key(2,.36),key(3,.36)]
  let prev=-.4
  for(let i=0;i<=360;i++){
    const x=propsAt(c,i/120).x
    assert.ok(x>=prev-1e-10 && x<=.36+1e-10)
    prev=x
  }
  for(const k of c.keys.slice(1,3)){
    const a=propsAt(c,k.t-.00001).x,b=propsAt(c,k.t+.00001).x
    assert.ok(k.x-a>1e-7 && Math.abs((k.x-a)-(b-k.x))<1e-8)
  }
})

test('Lissage des anciennes oscillations sans altérer la durée, le zoom ou les gestes séparés',()=>{
  const c=clip()
  c.keys=Array.from({length:15},(_,i)=>({...key(i/30,i*.001+(i%2?.01:0),i*.002),scale:1+i*.01}))
  c.keys.push(key(1,0),key(2,.1))
  const original=structuredClone(c.keys),out=smoothPositions(c)
  assert.deepEqual(c.keys,original)
  assert.deepEqual(out[0],original[0])
  assert.deepEqual(out.slice(14),original.slice(14))
  for(let i=1;i<=14;i++){
    assert.ok(Math.abs(out[i].x-out[i-1].x-.001)<1e-8)
    assert.equal(out[i].scale,original[i].scale)
    assert.ok(Math.abs(out[i].y-original[i].y)<1e-8)
  }
  assert.equal(canSmoothPositions({...c,sceneSource:'v'}),false)
  assert.equal(canSmoothPositions({...c,speed:.25}),false)
})
