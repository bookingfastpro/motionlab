import test from 'node:test'
import assert from 'node:assert/strict'
import {sceneTitle,sceneStyles} from '../src/sceneTitle.js'
import {propsAt} from '../src/effects.js'
import {titleLayer} from '../src/movieComposition.js'
import {subjectTracker} from '../src/subjectTracker.js'

const media={width:1920,height:1080}
const clip={id:'video',start:3,speed:2,in:1,out:7}
const near=(x,v)=>assert.ok(Math.abs(x-v)<1e-6,`${x} ≠ ${v}`)
test('Titre suivi sur rush recoupé, vitesse double, miroir, stabilisation et cadrage',()=>{
  const rows=[[3,.25,.5],[4,.3,.5],[5,.35,.5]]
  const video={...clip,flip:true,fit:'cover',rot:90,x:.1,stab:{samples:[{t:0,dx:.1,dy:0,da:0}],zoom:1.2}}
  const original=structuredClone(video)
  const {clip:a}=sceneTitle(video,media,1,rows,null,{y:0})
  assert.equal(a.out,1)
  near(a.keys[0].x,.1)
  near(a.keys[0].y,.15*1.2*16/9)
  near(a.keys.at(-1).t,1)
  assert.deepEqual(video,original)
  assert.throws(()=>sceneTitle(video,media,1,[],null),/perdu/)
})
test('Deux repères pilotent angle, centre et échelle avec un seul calque exportable',()=>{
  const a=[[3,.4,.5],[4,.4,.5],[5,.4,.5]]
  const b=[[3,.6,.5],[3.5,.6,.6],[5,.4,.9]]
  const result=sceneTitle(clip,{width:500,height:500},1,a,b,{preset:'road',text:'AVENUE'})
  const title={...result,...result.clip,start:4,in:0,speed:1}
  near(title.keys.at(-1).rot,90)
  near(title.keys.at(-1).scale,2)
  near(title.keys.at(-1).y,.2)
  near(title.keys.at(-1).x,-.1)
  near(propsAt(title,4.125).rot,title.keys[1].rot*.25)
  assert.equal(title.style.planeTilt,60)
  assert.equal(titleLayer(title,0,60).intro,0)
  assert.throws(()=>sceneTitle(clip,media,1,a,a),/Écarte/)
  assert.equal(sceneStyles.length,8)
})
test('Les deux zones partagent les mêmes images et détectent une perte',()=>{
  const pair=subjectTracker(320,180,[[.15,.3,.2,.3],[.65,.3,.2,.3]])
  const frame=Uint8Array.from({length:320*180},(_,i)=>(i*31+i%13*77)%255)
  for(let i=0;i<5;i++)pair.push(i/30,frame)
  assert.deepEqual(pair.path.map(r=>r.length),[5,5])
  pair.push(.2,new Uint8Array(frame.length))
  assert.ok(pair.lost)
})
