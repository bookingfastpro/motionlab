import {engine} from './projects'
import {newId} from '../src/state.js'

// Un aperçu abandonné peut être annulé sans interrompre un export en cours.
export async function analyze<T>(task:(id:string)=>Promise<T>,active:()=>boolean,progress?:(percent:number)=>void){
  const id=newId('analysis')
  let previous=-1
  const timer=setInterval(()=>{
    if(!active()){engine.cancelAnalysis(id);return}
    const pct=Math.floor(engine.analysisProgress(id)*100)
    if(pct>previous){progress?.(pct);previous=pct}
  },160)
  try{return await task(id)}finally{clearInterval(timer)}
}
