// Point d'entrée exécuté exclusivement sur le simulateur éphémère Codemagic.
import {Asset} from 'expo-asset'
import {File,Paths} from 'expo-file-system'
import {posters,sounds} from './generated/library'
import {engine,importAsset,s} from './projects'
import {materialize,montage} from './graphics'
import {MONTAGES} from '../src/montages.js'
import {appendClips} from '../src/state.js'
import {buildPlan,exportSettings} from './model.mjs'

async function verify(){
  const example=async(id:keyof typeof posters)=>{
    const a=await Asset.fromModule(posters[id]).downloadAsync()
    return importAsset({uri:a.localUri,name:id+'.png'},'image')
  }
  const input=[await example('split'),await example('cards')]
  const sound=await Asset.fromModule(sounds['fx-01']).downloadAsync()
  const audio=await importAsset({uri:sound.localUri,name:'whoosh.mp3'},'audio')
  await montage(MONTAGES.find(x=>x.id==='split'),input)
  s.media.push(audio)
  appendClips([audio.id])
  const plan=buildPlan(s,'ios',720,exportSettings(s.aspect,720,24,5))
  if(plan.visual.length<2||plan.audio.length!==1||plan.warnings.length)throw Error('Composition incomplète')
  const file=await engine.render(await materialize(plan,s.clips))
  const {duration,hasAudio,fps,width,height,thumb}=await engine.probe(file)
  if(!hasAudio||!thumb||Math.abs(fps-24)>.5||Math.abs(duration-plan.length)>.1||width!==plan.width||height!==plan.height)
    throw Error(JSON.stringify({duration,hasAudio,fps,width,height,image:!!thumb}))
  return 'OK '+JSON.stringify({duration,hasAudio,fps,width,height})
}
export async function verifyIOS(){
  const result=new File(Paths.document,'motion-verify.txt')
  try{await result.write(await verify())}
  catch(e){await result.write('ERREUR '+String(e))}
}
