import test from 'node:test'
import assert from 'node:assert/strict'
import {followFace,stabilizePath,retimeEdits,useRetimedFile} from './smart.mjs'
import {designKeys,cutShapes,designFrames} from '../src/motionCuts.js'
import {TRANS} from '../src/transitions.js'

test('Le suivi conserve les autres clés, borne le recadrage et ignore les détections manquées',()=>{
  const keys=[{t:2,x:0,y:0,scale:1,rot:3,opacity:1},{t:3,x:0,y:0,scale:1,rot:12,opacity:.2}]
  const c={start:5,in:2,out:3,speed:.5,keys}
  const media={width:1920,height:1080}
  const rows=[[2],[2.25,.04,.5],[2.75]]
  const face=followFace(c,media,1,rows)
  assert.equal(face.fit,'cover')
  assert.equal(face.keys.at(-1).opacity,.2)
  assert.equal(face.keys.at(-1).rot,12)
  assert.equal(face.x,(1920/1080-1)/2)
  assert.equal(followFace({...c,flip:true},media,1,rows).x,-face.x)
  assert.equal(keys[0].x,0)
  assert.throws(()=>followFace(c,media,1,[[2]]),/Aucun visage/)
})
test('La stabilisation respecte les changements de plan et ne zoome pas un plan fixe',()=>{
  const still=[[0,0,0],[.05,0,0],[.1,0,0]]
  assert.equal(stabilizePath(still,.8).zoom,1)
  const {samples,zoom}=stabilizePath([...still,[.15,.42,0],[.2,-.08,.04],[.25,.08,-.04]],1)
  assert.ok(samples.slice(0,3).every(a=>a.dx===0&&a.dy===0))
  assert.ok(samples[4].dx>0&&samples[4].dy<0)
  assert.ok(zoom>1&&zoom<1.3)
})
test('Un ralenti conserve les sons synchronisés, la musique indépendante et le modèle entier',()=>{
  const a={id:'a',track:'v',mediaId:'m',start:1,speed:1,in:3,out:5}
  const b={...a,id:'b',linkId:'duo',start:3}
  const entries=[a,b,{...b,id:'d',track:'v2',start:3.2},{...a,id:'vo',track:'s',audioOnly:true,extractedFrom:'a'},
    {...b,id:'musique',track:'s',linkId:null},{...b,id:'son',track:'s',linkId:null,extractedFrom:'b'}]
  const edits=retimeEdits(entries,a,{...a,speed:.5})
  assert.equal(edits.get('vo').speed,.5)
  assert.equal(edits.get('son').start,5)
  assert.equal(edits.get('b').start,5)
  assert.equal(edits.get('d').start,5.2)
  assert.equal(edits.has('musique'),false)
  assert.equal(b.start,3)
  const item={from:3,to:5,speed:.5,file:'original'}
  assert.deepEqual(useRetimedFile(item,'calcul'),{from:0,to:4,sourceDuration:4,speed:1,file:'calcul'})
  assert.equal(item.file,'original')
})
test('18 transitions graphiques occultent le changement de vidéo dans chaque format',()=>{
  assert.equal(new Set(designKeys).size,18)
  for(const key of designKeys){
    assert.equal(TRANS[key].cat,'Motion design')
    assert.ok(TRANS[key].dur>0)
    for(const [w,h] of [[9,16],[16,9],[1,1],[21,9]]){
      for(const p of [0,1])assert.deepEqual(cutShapes(key,p,w,h),[])
      const shapes=cutShapes(key,.5,w,h)
      for(let j=0;j<=16;j++)for(let i=0;i<=16;i++){
        const X=(i/16-.5)*w/Math.min(w,h),Y=(j/16-.5)*h/Math.min(w,h)
        assert.ok(shapes.some(([,x,y,a,b,r,c])=>{
          const u=Math.abs((X-x)*Math.cos(r)+(Y-y)*Math.sin(r))
          const v=Math.abs((Y-y)*Math.cos(r)-(X-x)*Math.sin(r))
          return Math.hypot(Math.max(0,u-a/2+c),Math.max(0,v-b/2+c))<=c+1e-8
        }),key+' '+[w,h,i,j])
      }
    }
  }
})
test('Les formes iOS suivent le tracé web, même pour un raccord entre deux images',()=>{
  for(const key of designKeys)for(const fps of [24,30,60,120]){
    const at=3.123,d=.73
    const {first,frames}=designFrames({transition:key,cutAt:at,cutDuration:d},1080,1920,fps)
    assert.equal(first,Math.ceil((at-d)*fps))
    assert.equal(first+frames.length,Math.ceil(at*fps))
    frames.forEach((frame,j)=>{
      const expected=cutShapes(key,1-(at-(first+j)/fps)/d,1080,1920)
      assert.equal(frame.length,expected.length)
      frame.forEach((row,i)=>row.forEach((v,k)=>assert.ok(Math.abs(v-expected[i][k])<.000006)))
    })
  }
})
