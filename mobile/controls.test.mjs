import {voiceBlocks} from './voiceBlocks.mjs'
import {state as editState,checkpoint,resetHistory,getHistory} from '../src/state.js'
import {buildPlan} from './model.mjs'
import {readFileSync} from 'node:fs'
import {processPixels} from '../src/effects.js'
import {cssLike} from '../src/design/pixels.js'
import {keyNav,toggleKey,setKeyed,propsAt} from '../src/effects.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {cadrage,editorSheet,clock,trackLayout,compactBlock,soundHeight,videoHeight,adjustedClip,rotationAt,demoTime,sourceTime,visualAt,exportStep} from './controls.mjs'
import {mobileLook,cubeGrade,videoCube,paletteAt,blendColors,palettes} from './look.mjs'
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
    assert.deepEqual(Object.keys(cubeGrade(l)||{}).filter(k=>cubeGrade(l)[k]&&!['brightness','contrast','saturation','hue','sepia'].includes(k)),[])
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

// Lecture d'une table 32³ comme le fait Core Image (interpolation trilinéaire).
function sampleCube(cube,rgb){
  const p=rgb.map(v=>v/255*31),lo=p.map(v=>Math.min(30,Math.floor(v))),f=p.map((v,i)=>v-lo[i]),out=[0,0,0]
  for(let n=0;n<8;n++){
    const d=[n&1,n>>1&1,n>>2]
    const w=d.reduce((a,on,i)=>a*(on?f[i]:1-f[i]),1)
    const at=4*((lo[0]+d[0])+32*(lo[1]+d[1])+1024*(lo[2]+d[2]))
    for(let k=0;k<3;k++)out[k]+=w*cube[at+k]*255
  }
  return out
}
test('Vidéo iPhone : luminosité, contraste, saturation, teinte et sépia comme sur Windows',()=>{
  for(const look of [{brightness:18},{contrast:-30},{saturation:36,contrast:4,brightness:3},{hue:40},{sepia:32,saturation:-16,contrast:4},{saturation:-100}]){
    const cube=videoCube(look)
    let sum=0,count=0
    for(let r=5;r<255;r+=24)for(let g=9;g<255;g+=31)for(let b=2;b<255;b+=37){
      const want=cssLike([r,g,b,255],look),got=sampleCube(cube,[r,g,b])
      for(let k=0;k<3;k++){sum+=Math.abs(want[k]-got[k]);count++}
    }
    assert.ok(sum/count<1,JSON.stringify(look)+' : écart moyen '+(sum/count).toFixed(2))
  }
})
test('Vidéo iPhone : réglages de base puis balance dans le même ordre que Windows',()=>{
  const look={brightness:20,contrast:10,temperature:40,fade:20}
  const cube=videoCube(look),px=new Uint8ClampedArray(cssLike([120,90,60,255],look))
  processPixels({data:px,width:1,height:1},{},{...look})
  sampleCube(cube,[120,90,60]).forEach((v,i)=>assert.ok(Math.abs(v-px[i])<2,i+' : '+v+' / '+px[i]))
})
test('Tête de lecture : une valeur identique ne redessine rien, un abonné retiré n’est plus appelé',async()=>{
  const source=readFileSync(new URL('./App.tsx',import.meta.url),'utf8')
  const tickBody=source.slice(source.indexOf('onTick={'),source.indexOf('onFailure={'))
  assert.ok(tickBody.includes('playhead.set(e.time)'))
  assert.ok(!/[^.]\btick\(/.test(tickBody),'la lecture ne doit pas redessiner tout l’éditeur')
})
test('Moteur iOS : aucune piste close ni image ajoutée après un échec d’écriture',()=>{
  const swift=readFileSync(new URL('./modules/engine/ios/Composition.generated.swift',import.meta.url),'utf8')
  const engine=swift.slice(swift.indexOf('func fastProxy'))
  for(const line of engine.split('\n').filter(l=>l.includes('.markAsFinished()')))
    assert.match(line,/writer\.status == \.writing/,line)
  assert.ok(engine.includes('pumps.forEach { $0.stop() }'))
  assert.ok(engine.includes('videoQueue.async { if !vDone'))
  assert.ok(swift.includes('output.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2'))
  assert.ok(swift.includes('CGColorSpace.itur_709'))
})

test('Réglages de base : une seule application, dans la table sur iPhone, hors de la table sur Android',()=>{
  const state={aspect:'9:16',background:'#000000',tracks:[{id:'V1',kind:'video'}],
    media:[{id:'m',type:'video',file:'a.mp4',width:1080,height:1920,duration:5,fps:30}],
    clips:[{id:'c',mediaId:'m',track:'V1',start:0,in:0,out:2,speed:1,volume:1,scale:1,x:0,y:0,opacity:1,color:{brightness:20}}]}
  for(const platform of ['ios','android']){
    const [item]=buildPlan(state,platform).visual
    assert.equal(item.brightness+(item.grade?.brightness||0),20,platform)
    assert.equal(item.brightness,platform==='ios'?0:20,platform)
  }
})

test('Longue voix : traitée par tranches, sans trou ni saut au raccord',async()=>{
  const sr=1000,duration=700,parts=[];let largest=0
  const source=i=>Math.sin(i/50)
  await voiceBlocks(duration,sr,
    async(a,b)=>{const from=Math.round(a*sr),n=Math.round(b*sr)-from;largest=Math.max(largest,n);return Float32Array.from({length:n},(_,i)=>source(from+i))},
    async x=>x,async x=>{parts.push(...x)})
  assert.equal(parts.length,duration*sr)
  assert.ok(largest<=121*sr*1.01)
  for(let i=0;i<parts.length;i++)if(Math.abs(parts[i]-source(i))>1e-5)assert.fail('écart à '+i)
  const short=[];await voiceBlocks(90,sr,async(a,b)=>new Float32Array((b-a)*sr),async x=>x,async x=>{short.push(x.length)})
  assert.equal(short.length,1)
})
test('Annuler : l’historique d’un gros projet reste borné, avec au moins cinq étapes',()=>{
  const clips=editState.clips
  try{
    resetHistory()
    editState.clips=[{id:'lourd',data:'x'.repeat(4e6)}]
    for(let i=0;i<30;i++)checkpoint()
    const {undo}=getHistory(200)
    assert.ok(undo.length>=5&&undo.reduce((n,x)=>n+x.length,0)<=33e6,String(undo.length))
    editState.clips=[{id:'très lourd',data:'x'.repeat(2e7)}]
    for(let i=0;i<9;i++)checkpoint()
    assert.equal(getHistory(200).undo.length,5)
    resetHistory();editState.clips=[]
    for(let i=0;i<250;i++)checkpoint()
    assert.equal(getHistory(300).undo.length,200)
  }finally{resetHistory();editState.clips=clips}
})
test('80 vidéos 4K animées : aperçu à 30 i/s et export à 60 i/s au lieu d’un refus',()=>{
  const media=Array.from({length:80},(_,i)=>({id:'m'+i,type:'video',file:i+'.mov',width:3840,height:2160,duration:60,fps:60}))
  const clips=media.map((m,i)=>({id:'c'+i,mediaId:m.id,track:'V1',start:i*8,in:0,out:8,speed:1,volume:1,scale:1,x:0,y:0,opacity:1,animIn:{type:'fade',dur:.4}}))
  const st={aspect:'9:16',background:'#000000',tracks:[{id:'V1',kind:'video'}],media,clips}
  assert.equal(buildPlan(st,'ios').fps,30)
  assert.equal(buildPlan(st,'ios',1080,{fps:60,bitrate:12000000}).fps,60)
})
test('Remplir : couvre tout le cadre, même pivoté, et ne se propose que s’il change l’image',()=>{
  const clip=(x={})=>({start:0,in:0,out:5,speed:1,scale:1,x:0,y:0,rot:0,opacity:1,fit:'contain',...x})
  // Vidéo verticale dans un projet vertical : rien à remplir.
  assert.deepEqual(cadrage(clip(),1,270,480,1080,1920),{filled:true,next:null})
  // Même vidéo zoomée ou réduite : le bouton redevient utile.
  assert.deepEqual(cadrage(clip({scale:1.4}),1,270,480,1080,1920).next,{fit:'contain',x:0,y:0,scale:1})
  assert.equal(cadrage(clip({scale:.6,x:.2}),1,270,480,1080,1920).filled,false)
  assert.equal(cadrage(clip({x:.1}),1,270,480,1080,1920).filled,false)
  for(const [w,h] of [[270,480],[480,270],[300,300]])for(const [mw,mh] of [[1920,1080],[1080,1920],[1000,1000]])for(const rot of [0,30,90,-135]){
    for(const start of [{},{x:.3,y:-.2,scale:.4},{fit:'cover',scale:.7}]){
      const c=clip({rot,...start})
      let state=cadrage(c,1,w,h,mw,mh)
      if(!state.filled){
        assert.ok(state.next)
        Object.assign(c,state.next)
        state=cadrage(c,1,w,h,mw,mh)
        assert.ok(state.filled,JSON.stringify([w,h,mw,mh,rot,start]))
      }
      if(state.next){
        Object.assign(c,state.next)
        const back=cadrage(c,1,w,h,mw,mh)
        assert.ok(!back.filled||!back.next)
      }
    }
  }
  assert.equal(cadrage(clip({frame:{}}),1,270,480,1080,1920),null)
})
