import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {searchTools,toolInfo} from './toolSearch.mjs'
import {settle,pinch,visiblePart,stillDrawn,HOME,MAX_ZOOM} from './zoomView.mjs'
import {buildPlan} from './model.mjs'

const app=readFileSync(new URL('./App.tsx',import.meta.url),'utf8')
const from=app.indexOf('const clipTools=useMemo'),block=app.slice(from,app.indexOf('const toolSections',from))
const labels=[...block.matchAll(/\[(?:item\?'palette':'type'|'[a-zA-Z0-9-]+'),'([^']+)',/g)].map(m=>m[1])
const tools=labels.map(label=>({label}))
test('Tous les outils : chaque outil a une explication',()=>{
  assert.ok(labels.length>=34,String(labels.length))
  for(const label of [...labels,'Médias','Modèles','Texte','Éléments','Sous-titres','Son','Réglages','Supprimer'])assert.ok(toolInfo(label).hint,label)
})
test('Recherche d’outils avec les mots de tous les jours',()=>{
  const first=q=>searchTools(tools,q)[0]?.label
  assert.equal(first('ralentir'),'Ralenti')
  assert.equal(first('détourer'),'IA')
  assert.equal(first('trembler'),'Qualité')
  assert.equal(first('duree'),'Durée')
  assert.equal(first('silence'),'Dérush')
  assert.equal(first('beat'),'Rythme')
  for(const [q,label] of [['flouter','Ajuster'],['musique','Rythme'],['musique','Volume'],['luminosité','Ajuster'],['changer vidéo','Remplacer']])assert.ok(searchTools(tools,q).some(x=>x.label===label),q)
  assert.deepEqual(searchTools(tools,'xyzzy'),[])
})
test('Zoom de la page : le point tenu reste sous les doigts, la page reste atteignable',()=>{
  const at={x:60,y:-40},v=pinch(HOME,at,at,2)
  assert.deepEqual(v,{z:2,x:-60,y:40})
  const page={w:300,h:500},stage={w:360,h:520}
  assert.deepEqual(settle({z:.8,x:30,y:9},page,stage),HOME)
  assert.notEqual(settle({z:1,x:0,y:0},page,stage),HOME)
  assert.equal(settle({z:99,x:0,y:0},page,stage).z,MAX_ZOOM)
  assert.equal(settle({z:2,x:9999,y:0},page,stage).x,160)
})
test('Zoom de la page : la surface dessinée ne grandit pas avec le zoom',()=>{
  const stage={w:390,h:600}
  for(const z of [1,2,5]){
    const w=366*z,h=560*z
    for(const [dx,dy] of [[0,0],[200*z,-250*z],[-200*z,250*z]]){
      const left=(stage.w-w)/2+dx,top=(stage.h-h)/2+dy,p=visiblePart(left,top,w,h,stage)
      assert.ok(p.w<=stage.w*1.6+1&&p.h<=stage.h*1.6+1&&p.x>=0&&p.y>=0&&p.x+p.w<=w+1&&p.y+p.h<=h+1)
      // tout ce qui est à l'écran est couvert
      assert.ok(p.x<=Math.max(0,-left)+1e-6&&p.x+p.w>=Math.min(w,stage.w-left)-1e-6)
    }
  }
})
test('Plan iPhone : la courbe de volume accompagne une musique baissée',()=>{
  const media=[{id:'f',type:'video',file:'f.mov',width:1920,height:1080,duration:20,fps:30},{id:'m',type:'audio',file:'m.mp3',duration:60}]
  const base={in:0,out:10,speed:1,volume:1,scale:1,x:0,y:0,opacity:1}
  const make=duck=>buildPlan({aspect:'9:16',background:'#000000',tracks:[{id:'V1',kind:'video'},{id:'A1',kind:'audio'}],media,
    clips:[{...base,id:'c',mediaId:'f',track:'V1',start:3},{...base,id:'s',mediaId:'m',track:'A1',start:0,out:20,duck}]},'ios').audio.find(a=>a.clipId==='s')
  assert.equal(make(0).levels,undefined)
  const {levels}=make(.75)
  assert.ok(levels.every(p=>p.length===2&&p.every(Number.isFinite)))
  assert.equal(Math.min(...levels.map(p=>p[1])),.25)
})
test('Zoom : la page est redessinée dès que le geste sort de la partie déjà peinte',()=>{
  const page={w:300,h:500},stage={w:360,h:520},view={z:5,x:0,y:0}
  assert.ok(stillDrawn(view,view,page,stage)&&stillDrawn({z:5,x:60,y:0},view,page,stage)&&stillDrawn({z:5.5,x:0,y:0},view,page,stage))
  assert.ok(!stillDrawn({z:5,x:300,y:0},view,page,stage)&&!stillDrawn({z:2,x:0,y:0},view,page,stage))
  assert.ok(stillDrawn({z:.8,x:0,y:0},HOME,page,stage))
})
