import test from 'node:test'
import assert from 'node:assert/strict'
import {state} from '../src/state.js'
import {toggleClipSounds,clipSoundsMuted} from './edit.mjs'

function setup(){
  state.media=[{id:'v',type:'video',hasAudio:true},{id:'muette',type:'video',hasAudio:false},{id:'mp3',type:'audio'}]
  state.clips=[
    {id:'a',mediaId:'v',track:'V1',start:0,in:0,out:4,speed:1,volume:1},
    {id:'b',mediaId:'v',track:'V1',start:4,in:0,out:4,speed:1,volume:.4},
    {id:'c',mediaId:'v',track:'V1',start:8,in:0,out:4,speed:1,volume:0},
    {id:'sep',mediaId:'v',track:'A1',start:0,in:0,out:4,speed:1,volume:.8,audioOnly:true,extractedFrom:'a'},
    {id:'sans',mediaId:'muette',track:'V1',start:12,in:0,out:4,speed:1,volume:1},
    {id:'musique',mediaId:'mp3',track:'A1',start:0,in:0,out:9,speed:1,volume:.7},
    {id:'titre',track:'V2',start:0,in:0,out:3,speed:1,text:'Titre'},
  ]
}
const volumes=()=>Object.fromEntries(state.clips.map(c=>[c.id,c.volume]))

test('Désactiver son des clips coupe toutes les vidéos et leurs sons séparés, pas la musique', ()=>{
  setup()
  assert.equal(clipSoundsMuted(),false)
  assert.equal(toggleClipSounds(),true)
  assert.deepEqual(volumes(),{a:0,b:0,c:0,sep:0,sans:1,musique:.7,titre:undefined})
  assert.equal(clipSoundsMuted(),true)
})

test('Réactiver rend à chaque clip son niveau précédent et garde muet un clip déjà coupé', ()=>{
  setup()
  toggleClipSounds()
  assert.equal(toggleClipSounds(),false)
  assert.deepEqual(volumes(),{a:1,b:.4,c:0,sep:.8,sans:1,musique:.7,titre:undefined})
  assert.ok(state.clips.every(c=>!('soundBefore' in c)))
})

test('Clips tous coupés un par un : réactiver les remet à 100 %', ()=>{
  setup()
  for(const c of state.clips)if(c.mediaId==='v')c.volume=0
  assert.equal(clipSoundsMuted(),true)
  toggleClipSounds()
  assert.deepEqual(volumes(),{a:1,b:1,c:1,sep:1,sans:1,musique:.7,titre:undefined})
})
