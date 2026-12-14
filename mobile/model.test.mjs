import test,{beforeEach} from 'node:test'
import assert from 'node:assert/strict'
import {state,appendClips,undo,splitSelected,resetHistory,deleteSelected,clipEnd,
  addText,extractAudio,timelineRows,closeFirstTrim} from '../src/state.js'
import {assemble,layouts,buildPlan,validate,transitions} from './model.mjs'

const blank=JSON.stringify(state)
const media=(id,type='video',duration=5)=>({id,type,duration,width:1280,height:720,fps:60,file:id+'.mp4'})
beforeEach(()=>{
  resetHistory()
  Object.assign(state,JSON.parse(blank),{media:[media('a'),media('b'),media('song','audio',60)]})
  appendClips(['a','b','song'])
})
test('Les deux moteurs gardent les originaux, la piste longue et le cadrage',()=>{
  for(const platform of ['ios','android']){
    const plan=buildPlan(state,platform,1080)
    assert.deepEqual(plan.warnings,[])
    assert.deepEqual(plan.visual.map(x=>[x.file,x.start]),[['a.mp4',0],['b.mp4',5]])
    assert.equal(plan.fps,60)
    assert.equal(plan.width,1080)
    assert.equal(plan.height,1920)
    assert.equal(plan.length,60)
    assert.equal(plan.audio.length,3)
  }
})
test('Coupe magnétique et annulation',()=>{
  const first=state.clips[0]
  first.start=first.in=3
  closeFirstTrim(first,{start:0,in:0,out:5})
  assert.equal(first.start,0)
  assert.equal(state.clips[1].start,2)
  state.selectedId=first.id
  state.time=1
  assert.ok(splitSelected())
  assert.equal(clipEnd(first),1)
  undo()
  const plan=buildPlan(state,'ios')
  assert.equal(plan.visual[0].from,3)
  assert.equal(plan.visual[0].sourceDuration,5)
  assert.equal(plan.visual[0].end,2)
  assert.equal(plan.audio.find(a=>a.file==='song.mp4').start,0)
})
test('Son séparé une seule fois et texte calé sur la tête',()=>{
  extractAudio(state.clips[0])
  state.time=1.25
  addText('été',{size:70,color:'#ffffff'})
  const plan=buildPlan(state,'android')
  assert.equal(plan.audio.filter(x=>x.file==='a.mp4').length,1)
  assert.equal(plan.visual.find(x=>x.title==='été').start,1.25)
})
test('Un raccord modifié remplace le précédent et ne double pas le son',()=>{
  for(const type of transitions){
    state.clips[1].trans={type,dur:.4}
    const plan=buildPlan(state,'ios')
    assert.equal(plan.visual[1].transition,type)
    assert.equal(plan.visual[1].overlap,.4)
    assert.equal(plan.audio.filter(a=>a.file==='b.mp4')[0].start,5)
    assert.deepEqual(buildPlan(state,'android').warnings,['transition'])
  }
})
for (const [name,cells] of Object.entries(layouts))test('Modèle lié et muet · '+name,()=>{
  assemble(name,cells.map((_,i)=>media('slot'+i)))
  const plan=buildPlan(state,'ios')
  assert.equal(plan.audio.length,3)
  assert.equal(plan.visual[2].start,10)
  assert.equal(plan.visual[2].poses.length,300)
  assert.equal(timelineRows().flatMap(r=>r.clips).length,4)
  assert.ok(buildPlan(state,'android').warnings.includes('superposition vidéo'))
  deleteSelected()
  assert.equal(state.clips.length,3)
  assert.equal(timelineRows().length,2)
})
test('Les archives tronquées, dupliquées et incohérentes sont refusées',()=>{
  const archive={data:state,files:state.media.map(({id})=>({id,size:9}))}
  validate(archive,27)
  assert.throws(()=>validate(archive,26))
  state.clips[0].speed=0
  assert.throws(()=>validate(archive,27))
  state.clips[0].speed=1
  archive.files[1].id='a'
  assert.throws(()=>validate(archive,27))
})
