import {keyNav,toggleKey,setKeyed,propsAt} from '../src/effects.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {editorSheet,clock,trackLayout,compactBlock,soundHeight,videoHeight,adjustedClip,rotationAt,demoTime,sourceTime,visualAt,exportStep} from './controls.mjs'
import {mobileLook,cubeGrade,paletteAt,blendColors,palettes} from './look.mjs'
import {gradeValues} from '../src/movieComposition.js'
import {FILTERS} from '../src/filters.js'
import {scrubLane} from './controls.mjs'
import {timeOnBlock} from '../src/playheadSelection.js'
import {clipEnd} from '../src/state.js'
import {blockFrame,trimGrip} from './controls.mjs'

test('Les poignées extérieures laissent les deux coupes au même instant, même à zéro et au zoom minimum',()=>{
  for(const px of [14,60,141,240]){
    for(const start of [0,4.267]){
      for(const duration of [.1,2.38]){
        const {left,width,grip}=blockFrame(start,duration,px,true)
        assert.equal(grip,22)
        assert.ok(left>=0)
        assert.ok(Math.abs(left-trimGrip+grip-start*px)<1e-8)
        assert.ok(Math.abs(left-trimGrip+width-grip-(start+duration)*px)<1e-8)
        assert.equal(blockFrame(start,duration,px,false).grip,0)
      }
    }
  }
})

test('Défilement natif : suivre uniquement la ligne choisie, même après un espace vide',()=>{
  const tracks=['V2','V1','A1'].map(id=>({id,kind:id==='A1'?'audio':'video'}))
  const media=[{id:'m',type:'video',hasAudio:true},{id:'p',type:'image'}]
  const clips=tracks.flatMap(({id:track})=>[0,2,5].map((start,i)=>({
    id:track+i,track,start,in:1,out:5,speed:2,mediaId:i===1?'p':'m',text:track==='V2'?'Titre':null
  })))
  const {rows}=trackLayout({tracks,media,clips})
  assert.equal(scrubLane(rows,{clips,selectedId:null}),null)
  for(const {id} of tracks){
    const follow=scrubLane(rows,{clips,selectedId:id+0})
    assert.deepEqual(follow(2,id+0),{id:id+1,soundOnly:false})
    assert.equal(follow(4.5,id+1),null)
    assert.deepEqual(follow(5,id+1),{id:id+2,soundOnly:false})
    assert.deepEqual(follow(.8,id+2),{id:id+0,soundOnly:false})
  }
  // Son non séparé : pas de ligne de son, donc rien à suivre.
  assert.equal(scrubLane(rows,{clips,selectedId:'V10',soundSel:'V10'}),null)
  assert.equal(timeOnBlock(5,0,clipEnd(clips[0])),1.999)
})

test('Compteur stable à la minute et aux centièmes',()=>{
  assert.equal(clock(59.999),'01:00.00')
  assert.equal(clock(0),'00:00.00')
  assert.equal(clock(6142.31),'102:22.31')
  for(let i=0;i<6000;i++)assert.equal(clock(i+.12).length,8)
})
test('Le + reste centré sur V1, sans ligne de son sous les vidéos non séparées',()=>{
  const tracks=['V3','V2','V1','A1'].map(id=>({id,kind:id==='A1'?'audio':'video'}))
  const state={tracks,media:[{id:'m',type:'video',hasAudio:true}],clips:[]}
  const a=trackLayout(state)
  assert.deepEqual(a.rows.map(r=>r.track.id),['V1'])
  assert.equal(a.addTop+22,26+31)
  state.clips.push({track:'V2',id:'a',mediaId:'m'},{track:'V3',id:'b',text:'Titre'},{track:'A1',id:'c'})
  const mixed=trackLayout(state)
  assert.equal(mixed.addTop,a.addTop+43+67)
  assert.deepEqual(mixed.rows.map(row=>row.height),[38,62,62,38])
  assert.ok(mixed.rows.every(row=>row.sounds.length===0))
  assert.equal(mixed.viewport,26+75*3+61)
  state.clips=[{track:'V2',id:'a',mediaId:'m',linkId:'one',start:0,in:0,out:2,speed:1},
    {track:'V1',id:'b',mediaId:'m',linkId:'one',start:0,in:0,out:2,speed:1}]
  assert.equal(trackLayout(state).addTop,a.addTop)
  tracks[0].manual=true
  assert.equal(trackLayout(state).addTop,a.addTop+67)
})
test('Éléments, titres et sous-titres gardent la hauteur du son, même sur une piste mixte',()=>{
  const tracks=['V3','V2','V1','A1'].map(id=>({id,kind:id==='A1'?'audio':'video'}))
  const clips=[{track:'V3',text:''},{track:'V2',text:'Titre'},{track:'V2',text:'Parole',caption:true},
    {track:'V1',text:'Intro'},{track:'V1',mediaId:'rush'},{track:'A1',mediaId:'musique'}]
  const {rows}=trackLayout({tracks,clips,media:[]})
  assert.deepEqual(rows.map(r=>r.height),[soundHeight,soundHeight,videoHeight,soundHeight])
  const mixed=rows[2]
  assert.deepEqual(mixed.clips.map(c=>compactBlock(mixed.track,c)),[true,false])
})
test('Plusieurs réglages coexistent sans toucher aux clés du clip initial',()=>{
  const clip={start:3,speed:1,in:1,color:{grain:5},keys:[{t:1,x:0,y:0,rot:0,scale:1,opacity:1}]}
  const saved=structuredClone(clip)
  const next=adjustedClip(clip,{rotation:90,zoom:1.55,flip:true,color:{...clip.color,contrast:17,temperature:4}},4)
  assert.equal(next.keys.length,2)
  assert.equal(next.keys[1].scale,1.55)
  assert.equal(rotationAt(next,4),90)
  assert.deepEqual(next.color,{grain:5,contrast:17,temperature:4})
  assert.deepEqual(clip,saved)
})
test('La netteté conserve les réglages manuels et ne double pas le contraste',()=>{
  for(const id of ['hd','4k','8k']){
    const l=mobileLook({filter:{id},color:{contrast:6},quality:{enhance:50}})
    assert.equal(l.contrast,6)
    assert.equal(cubeGrade(l),null)
    assert.equal(mobileLook({filter:{id,amount:0}}).sharpen,0)
  }
})
test('Les tables colorimétriques gardent le rendu des profils complexes',()=>{
  for(const {id} of FILTERS){
    const l=mobileLook({filter:{id}})
    const grade=cubeGrade(l)
    if(grade)assert.deepEqual(gradeValues(grade),gradeValues(l),id)
  }
})

test('Effets + · ignorer le fond blanc, la musique et les titres, y compris au raccord',()=>{
  const state={time:2,tracks:[{id:'V2'},{id:'V1'}],media:[
    {id:'bg',type:'image',gen:true},{id:'a',type:'video'},{id:'b',type:'video'},{id:'audio',type:'audio'}
  ],clips:[]}
  const a={track:'V1',start:0,in:0,out:2,speed:1,mediaId:'a'}
  const b={track:'V2',start:2,in:4,out:10,speed:2,mediaId:'b'}
  const bg={...a,out:20,mediaId:'bg'}
  state.clips=[bg,{...bg,text:'titre'},a,b,{...bg,mediaId:'audio'}]
  assert.equal(visualAt(state,bg),b)
  assert.equal(sourceTime(b,2.4),4.8)
  state.time=1
  assert.equal(visualAt(state,null),a)
  assert.equal(visualAt(state,b),b)
  assert.equal(sourceTime(b,0),4)
  state.time=7
  assert.equal(visualAt(state,null),b)
  assert.ok(sourceTime(b,7)<10)
})
test('Les démos tournent à 60 pas par seconde, sans image terminale vide',()=>{
  for(const duration of [2.5,4,8,10]){
    const count=Math.round(duration*60)
    const frames=Array.from({length:count},(_,i)=>demoTime(1000*i/60,duration))
    assert.equal(new Set(frames).size,count)
    for(let i=0;i<5;i++){
      assert.equal(demoTime(i*duration*1000,duration),0)
      assert.equal(demoTime(i*duration*1000+100,duration),.1)
    }
  }
})
test('La progression reste douce et monotone, 100 % uniquement après finalisation',()=>{
  let p=0
  for(const target of [.1,.1,.4,.3,NaN,.7,.95,1]){
    const next=exportStep(p,target,false,16)
    assert.ok(next>=p&&next-p<.16)
    p=next
  }
  for(let i=0;i<120;i++)p=exportStep(p,1,false,16)
  assert.equal(p,.99)
  for(let i=0;i<40;i++)p=exportStep(p,1,true,16)
  assert.equal(p,1)
})
test('Couleur · doser un profil sans modifier le grain ou la netteté',()=>{
  const base={contrast:6,grain:20,sharpen:45}
  for(let i=0;i<palettes.length;i++){
    const low=paletteAt(base,i,0),high=paletteAt(base,i,100)
    assert.equal(low.contrast,6)
    assert.equal(high.sharpen,45)
    assert.equal(high.grain,20)
  }
  assert.equal(paletteAt(base,4,50).saturation,-50)
  assert.equal(blendColors({}, {hue:30},20).hue,6)
  assert.equal(base.saturation,undefined)
})

test('Les panneaux iOS préservent la vidéo et la barre de lecture sur téléphone et tablette',()=>{
  for(const [body,tray,stage] of [[548,212,201],[632,245,252],[760,290,335],[852,310,407],[1130,333,662],[740,333,272]]){
    const sheet=editorSheet(body,tray,stage,true)
    const previous=editorSheet(body,tray,stage,false)
    assert.equal(previous.height,body*.6)
    assert.ok(sheet.height<=body*.53)
    assert.ok(stage-sheet.lift>=Math.min(stage,body*.30)-.01)
    assert.ok(sheet.lift+tray>=sheet.height)
    assert.ok(sheet.lift<previous.lift)
    const typing=editorSheet(body,tray,stage,true,300)
    assert.ok(typing.height>=sheet.height)
    assert.ok(stage-typing.lift>=70)
    assert.deepEqual(editorSheet(body,tray,stage,true,0),sheet)
  }
})

test('Repères et navigation après rognage, déplacement et changement de vitesse',()=>{
  const clip={start:5,in:0,out:12,speed:2}
  toggleKey(clip,5)
  setKeyed(clip,'scale',1.25,6)
  setKeyed(clip,'scale',2,8)
  setKeyed(clip,'scale',3,10)
  Object.assign(clip,{start:10,in:2,out:9})
  assert.deepEqual(keyNav(clip,11),{times:[10,12],on:false,previous:10,next:12})
  assert.equal(keyNav(clip,10.004).next,12)
  assert.equal(keyNav(clip,12).previous,10)
  assert.equal(propsAt(clip,11).scale,1.625)
  assert.equal(toggleKey(clip,12),false)
  assert.deepEqual(keyNav(clip,10).times,[10])
})
import {trimNote} from './controls.mjs'
test('Le rognage annonce le côté, la durée coupée ou ajoutée et la nouvelle durée',()=>{
  const c={in:2,out:10,speed:1}
  assert.equal(trimNote(c,{in:2,out:10},'left'),'✂ Rogner le début · 8,0 s')
  assert.equal(trimNote(c,{in:3.5,out:10},'left'),'✂ Rogner le début −1,5 s · 6,5 s')
  assert.equal(trimNote(c,{in:2,out:12},'right'),'✂ Rallonger la fin +2,0 s · 10,0 s')
  assert.equal(trimNote({...c,speed:2},{in:2,out:8},'right'),'✂ Rogner la fin −1,0 s · 3,0 s')
})
