import test from 'node:test'
import assert from 'node:assert/strict'
import {sceneTitle,sceneStyles,sceneTiming} from '../src/sceneTitle.js'
import {propsAt,placeInScene,visibleKeys,setKeyed} from '../src/effects.js'
import {titleLayer} from '../src/movieComposition.js'
import {subjectTracker} from '../src/subjectTracker.js'

const media={width:1920,height:1080}
const clip={id:'video',start:3,speed:2,in:1,out:7}
const near=(x,v)=>assert.ok(Math.abs(x-v)<1e-6,`${x} ≠ ${v}`)
test('Perspective réglable sur un suivi existant, taille de départ et ancrage conservés',()=>{
  const video={id:'v',start:0,in:0,out:1,speed:1}
  const rows=Array.from({length:61},(_,i)=>[i/60,.8-i/240,.6,1-.174*i/60,.05*i/60])
  const c={...video,...sceneTitle(video,media,16/9,rows,null,{y:-10}).clip,sceneLocked:true}
  const original=structuredClone(c.keys)
  for(const gain of [0,100,160,0]){
    c.sceneSizeGain=gain
    const p=propsAt(c,1),s=.826**(gain/100)
    near(propsAt(c,0).scale,1)
    near(p.scale,s);near(p.rot,0)
    near(p.x,.05);near(p.y,.1-s*.1)
  }
  assert.deepEqual(c.keys,original)
})
test('La largeur entre deux repères commande la taille, même sans rotation',()=>{
  const video={id:'v',start:0,in:0,out:1,speed:1}
  const a=[[0,.1,.5],[.5,.15,.5],[1,.2,.5]]
  const b=[[0,.5,.5],[.5,.5,.5],[1,.5,.5]]
  const c={...video,...sceneTitle(video,media,16/9,a,b,{y:0}).clip,sceneLocked:true,sceneSizeGain:100}
  near(propsAt(c,1).scale,.75)
  near(propsAt(c,1).x,-.15)
})
test('Le zoom du repère ne déplace pas un titre décentré, même après réglage manuel',()=>{
  const video={id:'v',start:0,in:0,out:1,speed:1}
  const rows=Array.from({length:61},(_,i)=>[i/60,.5,.5,1+i/60,0])
  const c={...video,...sceneTitle(video,media,16/9,rows,null,{y:-10}).clip}
  setKeyed(c,'scale',.75,.4)
  for(let i=0;i<=120;i++){
    const p=propsAt(c,i/120)
    near(p.scale,.75);near(p.y,-.1)
  }
  c.sceneZoom=true
  near(propsAt(c,1).scale,1.5)
  c.sceneZoom=false
  near(propsAt(c,1).scale,.75)
  near(propsAt(c,1).y,-.1)
})
test('Un titre décentré verrouillé suit le repère sans répercuter la rotation et le zoom parasites',()=>{
  const video={id:'v',start:0,in:0,out:1,speed:1}
  const rows=Array.from({length:61},(_,i)=>[i/60,.4+i/600,.6,1+.03*Math.sin(i),.04*Math.sin(i)])
  const c={...video,...sceneTitle(video,media,16/9,rows,null,{angle:20,y:-10,x:6}).clip,sceneLocked:true}
  const before=structuredClone(c.keys)
  const first=propsAt(c,0)
  for(let i=0;i<61;i++){
    const p=propsAt(c,i/60)
    near(p.x,first.x+i/600);near(p.y,first.y);near(p.rot,20);near(p.scale,1)
  }
  assert.deepEqual(c.keys,before)
  c.sceneLocked=false
  assert.notEqual(propsAt(c,.4).rot,20)
  c.sceneLocked=true
  placeInScene(c,'x',.3,.5,16/9)
  near(propsAt(c,1).x,.35)
  near(propsAt(c,1).y,first.y)
})
test('Anciennes clés sans cadre enregistré, verrouillage réversible même sans lissage',()=>{
  const keys=[0,1,2].map(t=>({t,x:t*.1,y:t*.2,rot:t*10,scale:1+t,opacity:1}))
  const c={keys,sceneSource:'v',sceneLocked:true,sceneDamping:0,start:0,in:0,out:2,speed:1}
  near(propsAt(c,1).rot,0);near(propsAt(c,1).scale,1)
  placeInScene(c,'x',.25,1,1)
  near(propsAt(c,2).x,.35);near(propsAt(c,2).y,.4)
  c.sceneLocked=false
  near(propsAt(c,1).rot,10);near(propsAt(c,1).scale,2)
})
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
test('Deux repères suivent la rotation sans zoom implicite, même si leur écart double',()=>{
  const a=[[3,.4,.5],[4,.4,.5],[5,.4,.5]]
  const b=[[3,.6,.5],[3.5,.6,.6],[5,.4,.9]]
  const result=sceneTitle(clip,{width:500,height:500},1,a,b,{preset:'road',text:'AVENUE'})
  const title={...result,...result.clip,start:4,in:0,speed:1}
  near(title.keys.at(-1).rot,90)
  near(title.keys.at(-1).scale,2)
  near(propsAt(title,5).scale,1)
  near(propsAt(title,5).rot,90)
  title.sceneZoom=true
  near(propsAt(title,5).scale,2)
  title.sceneLocked=true
  near(propsAt(title,5).scale,2)
  near(propsAt(title,5).rot,0)
  title.sceneLocked=false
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

test('Décor • 60 i/s, secousses, zoom, rotation et variation de lumière sans glissement',()=>{
  const w=384,h=216,video={id:'v',start:0,in:0,out:1,speed:1}
  const tracker=subjectTracker(w,h,[[.4,.32,.2,.36]]),expected=[]
  for(let i=0;i<60;i++){
    const x=192+i*.35+5*Math.sin(i*.65),y=108+3*Math.sin(i*.81)
    const r=i*.004,s=1+i*.004
    const a=Math.cos(r)/s,b=Math.sin(r)/s,frame=new Float32Array(w*h)
    for(let j=0;j<h;j++)for(let k=0;k<w;k++){
      const u=(k+.5-x)*a+(j+.5-y)*b,v=(j+.5-y)*a-(k+.5-x)*b
      frame[j*w+k]=125+7*Math.sin(i*.12)+31*Math.cos(u*.3+v*.44)+37*Math.sin(v*.37)+23*Math.sin(u*.58-v*.12)+24*Math.cos((u*u+v*v)*.002)
    }
    expected.push([x,y,s,r])
    tracker.push(i/60,frame)
  }
  const title={...video,...sceneTitle(video,{width:w,height:h},w/h,tracker.path[0],null,{y:0,zoom:true}).clip}
  assert.equal(title.keys.length,60)
  assert.ok(visibleKeys(title,60).length<10)
  expected.forEach(([x,y,s,r],i)=>{
    const p=propsAt(title,i/60)
    assert.ok(Math.hypot((p.x+.5)*w-x,(p.y+.5)*h-y)*5<2,'position '+i)
    assert.ok(Math.abs(p.scale-s)<.01)
    assert.ok(Math.abs(p.rot*Math.PI/180-r)<.01)
  })
})
test('Le déplacement dans l’aperçu modifie toute la trajectoire dans son repère local',()=>{
  const c={sceneSource:'v',in:0,out:2,start:0,speed:1,keys:[
    {t:0,x:0,y:0,scale:1,rot:0,opacity:1},{t:1,x:.1,y:0,scale:2,rot:90,opacity:1}]}
  placeInScene(c,'x',.1,0,2)
  near(c.keys[0].x,.1);near(c.keys[1].y,.4)
  placeInScene(c,'scale',1.25,0,2)
  near(c.keys[1].scale,2.5)
})
test('Le suivi du deuxième rush utilise le temps de l’image entrante',()=>{
  const c={id:'b',start:3,speed:1,in:1,out:4,track:'V1',trans:{dur:1,type:'fade'}}
  const state={clips:[{start:0,in:0,out:3,speed:1,track:'V1'},c]}
  const timing=sceneTiming(state,c,3)
  near(timing.at,3.5)
  const rows=[[1.5,.1,.5],[1.75,.2,.5],[2,.3,.5],[3,.4,.5]]
  const {keys}=sceneTitle(c,media,16/9,rows,null,timing).clip
  assert.deepEqual(keys.map(k=>k.t),[0,.5,1,2])
})

test('Stabilité réglable sur un ancien titre sans modifier les clés ni retarder le panoramique',()=>{
  const keys=Array.from({length:61},(_,i)=>{
    const t=i/60,n=i===0||i===60?0:(i%2?1:-1)
    return {t,x:.25*t+n*.00035,y:.03*t,rot:15*t+.11*n,scale:1+t*.1+.002*n,opacity:1}
  })
  const before=structuredClone(keys)
  const c={sceneSource:'v',in:0,out:1,start:0,speed:1,keys}
  const p=propsAt(c,.5)
  near(p.y,.015)
  assert.ok(Math.abs(p.x-.125)<.00006)
  assert.ok(Math.abs(p.rot-7.5)<.02)
  assert.ok(Math.abs(p.scale-1.05)<.0004)
  assert.deepEqual(keys,before)
  near(propsAt({...c,sceneDamping:0},.5).rot,keys[30].rot)
  placeInScene(c,'x',.3,.5,16/9)
  assert.ok(Math.abs(propsAt(c,.5).x-.3)<.0001)
})
test('Le filtre laisse passer une secousse réelle et respecte les temps irréguliers',()=>{
  const keys=Array.from({length:35},(_,i)=>{
    const t=(i+.3*Math.sin(i))/60
    return {t,x:.25*t,y:i===17?.021:0,scale:1,rot:0,opacity:1}
  })
  const c={sceneSource:'v',in:0,out:1,start:0,speed:1,keys}
  const p=propsAt(c,keys[17].t)
  near(p.x,keys[17].x)
  assert.ok(p.y>.0209)
})
