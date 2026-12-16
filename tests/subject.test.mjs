import test from 'node:test'
import assert from 'node:assert/strict'
import {subjectBox,followSubject} from '../src/subject.js'
import {subjectTracker} from '../src/subjectTracker.js'
import {propsAt} from '../src/effects.js'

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
