import test from 'node:test'
import assert from 'node:assert/strict'
import {subjectBox,followSubject,withoutTracking} from '../src/subject.js'
import {followFace} from '../mobile/smart.mjs'
import {subjectTracker} from '../src/subjectTracker.js'
import {propsAt} from '../src/effects.js'

test('Retirer les suivis successifs restaure les clés manuelles après réouverture',()=>{
  const clip={in:0,out:2,start:0,speed:1,fit:'contain',scale:1.2,x:.1,y:-.04,
    keys:[0,1].map(t=>({t,x:t*.05,y:-.1,scale:1.2,opacity:.8,rot:3}))}
  const m={width:1920,height:1080},rows=[[0,.3,.4],[.3,.5,.5],[.6,.6,.7]]
  const face=followFace(clip,m,1,rows)
  assert.equal(face.tracking.kind,'face')
  const tracked=followSubject(face,m,1,rows)
  const restored=withoutTracking(JSON.parse(JSON.stringify({...tracked,volume:.3})))
  assert.deepEqual(restored,{...clip,tracking:null,volume:.3})
  assert.equal(withoutTracking(clip),clip)
})

test('Sélection par toucher, glissement inversé et bords du portrait',()=>{
  const p={x:1,y:0}
  const [x,y,w,h]=subjectBox(p,p,.5)
  assert.equal(w*.5,h)
  assert.equal(x+w,1)
  assert.equal(y,0)
  const a={x:.1,y:.3},b={x:.7,y:.9}
  assert.deepEqual(subjectBox(a,b,1),subjectBox(b,a,1))
})
test('Le suivi conserve la cible en déplacement et s’arrête sur une occultation',()=>{
  const tracker=subjectTracker(320,180,[40/320,40/180,40/320,40/180])
  for(let i=0;i<30;i++){
    const frame=new Uint8Array(320*180).fill(100)
    for(let y=0;y<40;y++)for(let x=0;x<40;x++)
      frame[320*(40+y)+40+x+4*i]=Math.floor(x/8)*40+Math.floor(y/5)*10
    tracker.push(i/30,frame)
  }
  tracker.push(1,new Uint8Array(320*180))
  assert.equal(tracker.lost,true)
  assert.equal(tracker.path.length,30)
  assert.ok(Math.abs(tracker.path.at(-1)[1]*320-176)<3)
})
test('Suivi depuis une coupe à vitesse variable, conservation du cadrage précédent et des clés de rotation',()=>{
  const clip={in:2,out:8,speed:2,start:4,keys:[2,5,8].map(t=>({t,x:0,y:0,rot:t,opacity:.8,scale:1}))}
  const rows=Array.from({length:61},(_,i)=>[4+i/30,.1+.8*i/60,.5])
  const next=followSubject(clip,{width:200,height:100},1,rows,1.4)
  assert.equal(propsAt(next,4).scale,.5)
  assert.ok(propsAt(next,5).x>0)
  assert.equal(propsAt(next,5.5).rot,5)
  assert.ok(propsAt(next,6).x<0)
  assert.equal(propsAt(next,6).x,propsAt(next,7).x)
  assert.equal(clip.keys.length,3)
  assert.throws(()=>followSubject(clip,{},1,[]),/perdu/)
})
