import test from 'node:test'
import assert from 'node:assert/strict'
import {clock,trackLayout,adjustedClip,rotationAt} from './controls.mjs'
import {mobileLook,cubeGrade} from './look.mjs'
import {gradeValues} from '../src/movieComposition.js'
import {FILTERS} from '../src/filters.js'

test('Compteur stable à la minute et aux centièmes',()=>{
  assert.equal(clock(59.999),'01:00.00')
  assert.equal(clock(0),'00:00.00')
  assert.equal(clock(6142.31),'102:22.31')
  for(let i=0;i<6000;i++)assert.equal(clock(i+.12).length,8)
})
test('Le + reste centré sur V1 avec son, pistes vides, titres et modèles liés',()=>{
  const tracks=['V3','V2','V1','A1'].map(id=>({id,kind:id==='A1'?'audio':'video'}))
  const state={tracks,media:[{id:'m',type:'video',hasAudio:true}],clips:[]}
  const a=trackLayout(state)
  assert.deepEqual(a.rows.map(r=>r.track.id),['V1'])
  assert.equal(a.addTop+22,26+35)
  state.clips.push({track:'V2',id:'a',mediaId:'m'},{track:'V3',id:'b',text:'Titre'},{track:'A1',id:'c'})
  assert.equal(trackLayout(state).addTop,a.addTop+75*2+43)
  state.clips=[{track:'V2',id:'a',mediaId:'m',linkId:'one',start:0,in:0,out:2,speed:1},
    {track:'V1',id:'b',mediaId:'m',linkId:'one',start:0,in:0,out:2,speed:1}]
  assert.equal(trackLayout(state).addTop,a.addTop)
  tracks[0].manual=true
  assert.equal(trackLayout(state).addTop,a.addTop+75)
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
