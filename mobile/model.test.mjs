import test,{beforeEach} from 'node:test'
import assert from 'node:assert/strict'
import {state,appendClips,undo,splitSelected,resetHistory,deleteSelected,clipEnd,
  addText,extractAudio,timelineRows,closeFirstTrim} from '../src/state.js'
import {assemble,layouts,buildPlan,validate,transitions,transitionOptions} from './model.mjs'
import {exportSettings,rgbHex} from './model.mjs'
import {texturePlan,textureIndex} from './textures.mjs'
import {modelPose} from '../src/modelpreview.js'
import {insertModel,modelPlacement,modelDraft,acceptModel} from './lanes.mjs'
import {trackLayout,modelLane,videoHeight} from './controls.mjs'
import {checkpoint,createTrack} from '../src/state.js'
import {stabilizePath} from './smart.mjs'
import {stabilizeTrajectory,cropFor} from '../src/stabilization.js'
import {detailPlan,useDetail} from './detail.mjs'

test('iOS • le pré-rendu isole la plage utile, garde le son et ne double pas les corrections',()=>{
  const c=state.clips[0]
  c.in=1;c.out=4;c.speed=1.5;c.color={brightness:12};c.quality={denoise:55,enhance:80}
  const preview=buildPlan(state,'ios')
  const item=preview.visual[0],source=state.media[0]
  const {key,plan}=detailPlan(item,c,source,60)
  assert.equal(plan.length,3)
  assert.equal(plan.visual[0].from,1)
  assert.equal(plan.visual[0].poses[0].length,15)
  assert.equal(plan.visual[0].grade.denoise,55)
  assert.equal(plan.audio.length,0)
  const cached=useDetail(item,c,'source-cache-test.mp4')
  assert.equal(cached.grade.denoise,0)
  assert.equal(cached.grade.sharpen,0)
  assert.equal(cached.brightness,12)
  assert.equal(cached.from,0)
  assert.equal(cached.to,3)
  assert.equal(cached.speed,1.5)
  assert.equal(preview.audio[0].from,1)
  assert.equal(item.file,source.file)
  assert.equal(key,detailPlan(item,{...c,start:10},source,60).key)
  assert.notEqual(key,detailPlan(item,{...c,in:2},source,60).key)
  assert.notEqual(key,detailPlan(item,{...c,quality:{denoise:10}},source,60).key)
  assert.equal(detailPlan(item,{...c,quality:null},source,60),null)
})

const blank=JSON.stringify(state)
const media=(id,type='video',duration=5)=>({id,type,duration,width:1280,height:720,fps:60,file:id+'.mp4'})
beforeEach(()=>{
  resetHistory()
  Object.assign(state,JSON.parse(blank),{media:[media('a'),media('b'),media('song','audio',60)]})
  appendClips(['a','b','song'])
})
test('iOS • le suivi natif garde les corrections du bureau, y compris les rotations et les coupes',()=>{
  const rows=Array.from({length:300},(_,i)=>[i/60,6*Math.sin(i),4*Math.cos(i),.03*Math.sin(i/2),+(i>=150),216,384])
  const path=rows.map(([t,x,y,a,scene])=>({t,x,y,a,scene}))
  const clip=state.clips[0]
  for(const mode of ['legere','normale','forte','fixe']){
    const stab=stabilizePath(rows,1,mode)
    assert.deepEqual(stab.samples,stabilizeTrajectory(path,216,384,mode).samples)
    assert.ok(stab.samples[150].cut)
    const weak=stabilizePath(rows,.5,mode)
    assert.ok(weak.zoom<stab.zoom)
    assert.ok(weak.samples.every(({dx,dy,da},i)=>da===stab.samples[i].da/2&&cropFor(dx,dy,da,216/384)<=weak.zoom))
    clip.stab=stab
    const preview=buildPlan(state,'ios',720).visual[0].adjustments
    const output=buildPlan(state,'ios',1080,{fps:120}).visual[0].adjustments
    assert.equal(preview.length,300)
    assert.equal(output.length,600)
    for(let i=0;i<300;i++){
      const {dx,dy,da}=stab.samples[i]
      assert.deepEqual(preview[i],[0,dx,dy,da,stab.zoom])
      assert.deepEqual(output[2*i],preview[i])
      assert.deepEqual(output[2*i+1],preview[i])
    }
  }
})
test('iOS • les détails conservent leur intensité en lecture et à l’export',()=>{
  state.clips[0].quality={enhance:80,denoise:60}
  const preview=buildPlan(state,'ios').visual[0].grade
  const output=buildPlan(state,'ios',2160,{fps:60}).visual[0].grade
  assert.equal(output.denoise,60)
  assert.ok(output.sharpen>0&&output.clarity>0)
  assert.deepEqual(preview,output)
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
test('Transitions vers un modèle et un rush à 30 i/s : chaque image de sortie a sa propre pose',()=>{
  const c=state.clips[1]
  state.media.forEach(m=>m.fps=30)
  c.trans={type:'slideLeft',dur:.5}
  c.frame={w:.5,h:1,z0:1,z1:1.75}
  c.animIn={type:'blur',dur:1}
  for(const linked of [true,false]){
    c.linkId=linked?'model':null
    for(const fps of [24,25,30,50,60,120]){
      const plan=buildPlan(state,'ios',720,{fps})
      const item=plan.visual[1]
      assert.equal(item.firstFrame,Math.ceil(4.5*fps))
      assert.equal(item.poses.length,10*fps-item.firstFrame)
      const segment=item.poses.slice(1,Math.floor(fps*.9))
      // Le début du zoom cubique peut encore être invisible à 0,0001 pixel près.
      for(let i=0;i<segment.length;i++){
        const t=(item.firstFrame+i+1)/fps
        assert.deepEqual(segment[i],modelPose(c,(t+5.5)/2,plan.width,plan.height,1280,720,true))
      }
      assert.equal(new Set(item.adjustments.slice(1,Math.floor(fps*.9)).map(a=>a[0])).size,segment.length)
      assert.equal(plan.audio.find(a=>a.file==='b.mp4').start,5)
      assert.equal(plan.audio.find(a=>a.file==='song.mp4').start,0)
      assert.equal(plan.length,60)
    }
  }
})
test('Un titre continu ne se fige pas après quatre secondes et son cache dépend de la cadence',()=>{
  const c={id:'title',start:1.007,in:.2,out:12.2,speed:2,text:'Test',style:{textAnim:'wave'}}
  const keys=new Set()
  for(const fps of [24,25,30,50,60,120]){
    const item={start:c.start,end:c.start+6,firstFrame:Math.ceil(c.start*fps)}
    const plan=texturePlan({width:720,height:1280,fps},item,c)
    keys.add(plan.key)
    assert.equal(plan.count,6*fps)
    const time=(item.firstFrame+5*fps)/fps
    assert.ok(Math.abs(plan.at(5*fps)-(.2+(time-c.start)*2))<1e-10)
    assert.equal(textureIndex({...item,textureRate:fps,textureCount:plan.count},c,time),5*fps)
  }
  assert.equal(keys.size,6)
})
test('Les calques fixes et les mots inchangés ne dupliquent pas leurs textures',()=>{
  const c={start:0,in:0,out:60,speed:1,text:'Un deux',style:{mode:'karaoke'}}
  const plan={width:2160,height:3840,fps:120},item={start:0,end:60,firstFrame:0}
  assert.equal(texturePlan(plan,item,c).count,1)
  const {frames,count}=texturePlan(plan,item,{...c,words:[{start:0},{start:.255}]})
  assert.equal(count,7200)
  assert.deepEqual([...new Set(frames)],[0,31])
})
test('Export 4K à débit réglable, sans changer l’horloge de prévisualisation',()=>{
  state.clips[0].motion={id:'push'}
  for(const fps of [24,25,30,50,60,120]){
    const opt=exportSettings('9:16',2160,fps,43)
    const p=buildPlan(state,'ios',opt.short,opt)
    assert.deepEqual([p.width,p.height,p.fps,p.bitrate],[2160,3840,fps,43000000])
    assert.equal(p.visual[0].poses.length,5*fps)
    assert.equal(p.audio.find(a=>a.file==='b.mp4').start,5)
    assert.equal(p.audio.find(a=>a.file==='song.mp4').start,0)
  }
  assert.equal(buildPlan(state,'ios').fps,60)
  assert.equal(exportSettings('16:9',1080,30).bitrate,12000000)
  assert.equal(exportSettings('21:9',2160,60).width,3840)
  assert.throws(()=>exportSettings('1:1',2160,60,121))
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
test('Le sélecteur reprend les noms et durées des raccords pris en charge',()=>{
  const ios=transitionOptions('ios')
  assert.equal(ios.length,43)
  assert.equal(transitionOptions('android').length,7)
  assert.deepEqual(ios[0],{type:'none',label:'Aucune',dur:0})
  assert.equal(new Set(ios.map(t=>t.label)).size,ios.length)
  assert.ok(ios.slice(1).every(t=>t.label&&t.dur>0))
  assert.equal(ios.find(t=>t.type==='spin').dur,.7)
})
test('Un raccord modifié remplace le précédent et ne double pas le son',()=>{
  for(const type of transitions){
    state.clips[1].trans={type,dur:.4}
    const plan=buildPlan(state,'ios')
    assert.equal(plan.visual[1].transition,type)
    assert.deepEqual(plan.warnings,[])
    assert.equal(plan.visual[1].overlap,.4)
    assert.equal(plan.audio.filter(a=>a.file==='b.mp4')[0].start,5)
    assert.deepEqual(buildPlan(state,'android').warnings,['fade','slideLeft','slideRight','slideUp','slideDown','zoom'].includes(type)?[]:['transition'])
  }
})
for (const [name,cells] of Object.entries(layouts))test('Modèle lié et muet · '+name,()=>{
  assemble(name,cells.map((_,i)=>media('slot'+i)))
  const plan=buildPlan(state,'ios')
  assert.equal(plan.audio.length,3)
  assert.equal(plan.visual[2].start,10)
  assert.equal(plan.visual[2].poses.length,300)
  assert.equal(timelineRows().flatMap(r=>r.clips).length,4)
  assert.equal(buildPlan(state,'android').visual[2].poses.length,300)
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

import {beginDrag,dragPlan,applyDrag} from './edit.mjs'
import {parseCaptions} from './model.mjs'
import {MONTAGES,layersOf,clipOf} from '../src/montages.js'
test('Aperçu de chaque modèle sur le montage sans mutation, puis validation et annulation',()=>{
  const before=JSON.stringify(state)
  let draft
  for(const model of MONTAGES){
    const layers=layersOf(model,9/16)
    const inputs=Array.from({length:model.slots},(_,i)=>media('rush'+i))
    const decos=layers.map((l,i)=>l.kind==='deco'?media('deco'+model.id+i,'image'):null)
    draft=modelDraft(model,layers,inputs,decos)
    assert.equal(draft.start,10)
    const plan=buildPlan({...state,tracks:draft.tracks,media:[...state.media,...draft.media],
      clips:[...state.clips,...draft.clips]},'ios')
    assert.equal(plan.visual.length,2+layers.length)
    assert.equal(plan.length,60)
    assert.equal(JSON.stringify(state),before)
  }
  acceptModel(draft)
  assert.equal(state.clips.length,3+draft.clips.length)
  undo()
  assert.deepEqual(state.clips,JSON.parse(before).clips)
  assert.deepEqual(state.tracks,JSON.parse(before).tracks)
})
function insertPreset(model){
  const layers=layersOf(model,9/16)
  const inputs=Array.from({length:Math.max(...layers.map(l=>l.slot??0))+1},(_,i)=>media('rush'+i,'video',1.123))
  const decos=layers.map((l,i)=>l.kind==='deco'?media('deco'+model.id+i,'image'):null)
  insertModel(model,layers,inputs,decos)
}
test('Les 60 modèles successifs restent sur V1 sous un titre et des sous-titres plus longs',()=>{
  state.clips.push({track:'V2',id:'intro',text:'intro',start:0,in:0,out:800,speed:1},
    {track:createTrack('video').id,id:'captions',caption:true,text:'parole',start:0,in:0,out:800,speed:1})
  let start=10
  for(const model of MONTAGES){
    insertPreset(model)
    assert.ok(Math.abs(state.time-start)<1e-6,model.name)
    start+=model.dur
  }
  const {rows}=trackLayout(state)
  const row=rows.find(r=>r.track.id==='V1')
  assert.equal(row.height,videoHeight)
  assert.equal(row.clips.filter(c=>c.linkId).length,60)
  assert.equal(rows.length,4)
  assert.ok(state.tracks.length<20)
  for(const layer of state.clips.filter(c=>c.linkId)){
    assert.ok(state.tracks.findIndex(t=>t.id===layer.track)>state.tracks.findIndex(t=>t.id==='V2'))
  }
})
test('Deux modèles sur des pistes séparées peuvent se rejoindre sans perdre leurs calques',()=>{
  insertPreset(MONTAGES.find(m=>m.id==='split'))
  const first=timelineRows().find(r=>r.track.id==='V1').clips.find(c=>c.linkId)
  const upper=createTrack('video')
  const higher=createTrack('video')
  const template={linkId:'old',modelName:'Autre',volume:0,mediaId:'b',in:0,out:4,speed:1}
  const start=clipEnd(first)
  state.clips.push({...template,id:'low',frame:{w:1,h:1},track:upper.id,start},
    {...template,id:'high',track:higher.id,start:start+.5})
  const {rows}=trackLayout(state)
  const target=modelLane(rows,'low')
  assert.equal(target(12),null)
  const lane=target(67)
  assert.equal(lane.track,'V1')
  assert.equal(lane.shift,67)
  const plan=beginDrag('low','move',rows)(-.1,start,null,lane)
  assert.equal(plan.time,start)
  assert.equal(plan.snap,start)
  checkpoint()
  applyDrag('low',plan)
  const parts=state.clips.filter(c=>c.linkId==='old')
  assert.equal(parts[0].track,'V1')
  assert.notEqual(parts[0].track,parts[1].track)
  assert.equal(parts[1].start-parts[0].start,.5)
  assert.equal(timelineRows().filter(r=>r.track.kind==='video').length,1)
  assert.equal(modelPlacement().start,start+4.5)
  parts[0].trans={type:'fade',dur:.4}
  assert.equal(buildPlan(state,'ios').visual.find(x=>x.clipId==='low').cutAt,start)
  undo()
  assert.equal(state.clips.find(x=>x.id==='low').track,upper.id)
  assert.equal(modelPlacement().track,upper.id)
  insertPreset(MONTAGES[0])
  assert.equal(timelineRows().find(r=>r.track.id===upper.id).clips.length,2)
})
test('Une fin de titre liée réserve toute la durée du modèle, avec une seule pose pour un cadre fixe',()=>{
  state.clips[1].linkId='group'
  state.clips[1].frame={w:.5,h:1}
  state.clips.push({track:'V2',id:'end',linkId:'group',text:'fin',start:7,in:0,out:4,speed:1})
  assert.equal(modelPlacement().start,11)
  assert.equal(buildPlan(state,'ios',720,{fps:120}).visual[1].poses.length,1)
  state.clips[1].frame.px1=.8
  assert.equal(buildPlan(state,'ios',720,{fps:120}).visual[1].poses.length,600)
})
test('Poignées puis insertion de la deuxième vidéo au début',()=>{
  const [a,b,music]=state.clips
  applyDrag(a.id,dragPlan(a.id,'left',3,3))
  assert.deepEqual([a.in,a.start,b.start,music.start],[3,0,2,0])
  applyDrag(b.id,dragPlan(b.id,'move',-2,0))
  assert.deepEqual([b.start,a.start,music.start],[0,5,0])
})
test('Les calques liés se déplacent ensemble',()=>{
  assemble('Duo vertical',[media('a2'),media('b2')])
  const id=state.selectedId
  applyDrag(id,dragPlan(id,'move',-10,0))
  assert.deepEqual(state.clips.filter(c=>c.linkId).map(c=>c.start),[0,0])
  assert.equal(state.clips[0].start,5)
})
test('Un raccord vers un modèle anime ses deux images sans modifier le mixage',()=>{
  assemble('Duo vertical',[media('a2'),media('b2')])
  const first=state.clips.find(c=>c.id===state.selectedId)
  first.trans={type:'wipeDiag',dur:.6}
  const plan=buildPlan(state,'ios')
  const group=plan.visual.filter(x=>x.group===first.linkId)
  assert.equal(group.length,2)
  for(const x of group){
    assert.equal(x.transition,'wipeDiag')
    assert.equal(x.cutAt,10)
    assert.ok(Math.abs(x.overlap-.6)<1e-6)
  }
  assert.equal(plan.audio.length,3)
  assert.deepEqual(plan.warnings,[])
})
test('Les sous-titres importés conservent leurs temps relatifs',()=>{
  const [a,b]=parseCaptions('WEBVTT\n\n00:01.200 --> 00:02.200\nA B\n\n2\n00:00:03,000 --> 00:00:04,000\nC')
  assert.deepEqual([a.start,a.words[1].start,b.start],[1.2,.5000000000000001,3])
  assert.throws(()=>parseCaptions('fichier vide'))
})
test('Les 60 montages produisent des poses finies pour le compositeur iOS',()=>{
  for(const model of MONTAGES){
    const layers=layersOf(model)
    const clips=layers.map((l,i)=>({...clipOf(l,0),track:'v'+i,mediaId:'a',frame:l.frame,...(l.kind==='text'?{text:l.text,style:l.style}:{})}))
    const tracks=clips.map(c=>({id:c.track,kind:'video'}))
    const plan=buildPlan({...state,tracks,clips},'ios')
    assert.equal(plan.visual.length,layers.length,model.name)
  }
})

test('Diagonale · le blanc abrégé reste blanc en aperçu et en export',()=>{
  const diagonal=MONTAGES.find(m=>m.id==='diagonal')
  for(const ratio of [9/16,1,16/9]){
    const frame=layersOf(diagonal,ratio).find(l=>l.frame?.bw>0).frame
    state.clips[0].frame=frame
    for(const side of [720,1080,2160]){
      const layer=buildPlan(state,'ios',side).visual[0]
      assert.equal(layer.stroke,'#ffffff')
      assert.ok(layer.line>0)
    }
    assert.equal(frame.bc,'#fff')
  }
  assert.equal(rgbHex('#000'),'#000000')
  assert.equal(rgbHex('#a2c'),'#aa22cc')
  assert.equal(rgbHex('#fd478a'),'#fd478a')
})

test('Aimant · le bloc ne revient pas en arrière quand il dépasse légèrement le raccord',()=>{
  const [a,b]=state.clips
  b.start=8
  const move=beginDrag(b.id,'move')
  for(const delta of [-2.9,-3,-3.1,-3.6]){
    const plan=move(delta,8+delta+2)
    assert.equal(plan.time,5)
    assert.equal(plan.snap,5)
    assert.equal(plan.positions.size,1)
  }
  applyDrag(b.id,move(-3.1,6.9))
  assert.equal(b.start,clipEnd(a))
  assert.equal(a.start,0)
})
test('Aimant · droite, gauche, seuil de libération et passage devant le voisin',()=>{
  const [a,b]=state.clips
  b.start=8
  for(const px of [14,60,240]){
    state.pps=px
    const right=beginDrag(a.id,'move'), left=beginDrag(b.id,'move')
    assert.equal(right(3-10/px,5).snap,8)
    assert.equal(right(3+8/px,5).time,3)
    const plan=left(-3+10/px,7)
    assert.equal(plan.snap,5)
    assert.equal(left(-3+15/px,7).snap,undefined)
    assert.equal(left(-3+15/px,7,plan.snap).time,5)
    assert.equal(left(-3+20/px,7,plan.snap).snap,undefined)
    assert.equal(left(-8,1).positions.get(a.id),5)
  }
})
test('Aimant · la musique se colle sur sa piste sans déplacer les vidéos',()=>{
  const [a,b,music]=state.clips
  music.out=3
  const second={...music,id:'m2',start:6}
  state.clips.push(second)
  applyDrag(second.id,dragPlan(second.id,'move',-3.1,4))
  assert.deepEqual([a.start,b.start,second.start],[0,5,3])
  assert.equal(dragPlan(music.id,'move',-.1,1).snap,0)
})
test('Aimant · les deux poignées respectent la durée disponible et la vitesse',()=>{
  const [a,b]=state.clips
  a.out=3
  b.in=2
  b.start=4
  b.speed=2
  const left=dragPlan(b.id,'left',-.94,3.06)
  assert.equal(left.trim.start,3)
  assert.equal(left.trim.in,0)
  assert.equal(left.snap,3)
  const right=dragPlan(a.id,'right',.95,3.95)
  assert.equal(right.trim.out,4)
  assert.equal(right.snap,4)
  b.in=1.8
  const limited=dragPlan(b.id,'left',-1,3)
  assert.equal(limited.trim.start,3.1)
  assert.equal(limited.snap,undefined)
  assert.ok(limited.trim.in>=0)
})

test('Dans un petit espace, on peut passer de l’aimant gauche au droit et rogner finement',()=>{
  const [a,b]=state.clips
  const third={...b,id:'last',start:10.15}
  state.clips.push(third)
  const move=beginDrag(b.id,'move')
  const near=move(.01,7)
  assert.equal(near.snap,5)
  assert.equal(move(.15,7.15,near.snap).snap,third.start)
  assert.equal(dragPlan(b.id,'left',.05,5.05).trim.start,5.05)
  assert.equal(dragPlan(a.id,'right',-.05,4.95).trim.out,4.95)
})

test('Le plan iOS applique le ralenti uniquement à la vidéo et garde le son original à la bonne vitesse',()=>{
  const [a,b]=state.clips
  state.media[0].fps=30
  Object.assign(a,{speed:.5,retime:'flow',removeBg:true})
  b.start=10
  b.trans={type:'md-silk',dur:.75}
  for(const settings of [null,{fps:30},{fps:120}]){
    const plan=buildPlan(state,'ios',720,settings)
    const [clip,after]=plan.visual
    assert.deepEqual(plan.warnings,[])
    assert.equal(clip.retime,'flow')
    assert.equal(clip.personMask,true)
    assert.equal(clip.draftQuality,!settings)
    assert.equal(clip.end,10)
    assert.equal(plan.fps,settings?.fps??60)
    assert.equal(plan.audio.length,3)
    const source=plan.audio.find(track=>track.clipId===a.id)
    assert.equal(source.speed,.5)
    assert.equal(source.file,'a.mp4')
    assert.equal(source.retime,undefined)
    assert.equal(after.design.frames.length,Math.floor(plan.fps*.75))
    assert.equal(after.personMask,undefined)
  }
})

test('LUT iOS · même réglage sur le seul clip ciblé en lecture et à l’export 4K',()=>{
  const c=state.clips.find(c=>c.mediaId==='a')
  const lut={id:'fjord',amount:66,contrast:15,chroma:7,skin:32,warmth:-8}
  c.lut=lut
  const preview=buildPlan(state,'ios')
  const movie=buildPlan(state,'ios',2160,{fps:60})
  for(const plan of [preview,movie]){
    assert.deepEqual(plan.visual[0].grade.lut,lut)
    assert.equal(plan.visual[1].grade?.lut,undefined)
    assert.deepEqual(plan.audio,preview.audio)
  }
  c.lut.amount=0
  assert.equal(buildPlan(state,'ios').visual[0].grade?.lut,undefined)
})
