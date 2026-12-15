import {File,Paths} from 'expo-file-system'
const {initWhisper,initWhisperVad}=require('whisper.rn/index') as typeof import('./node_modules/whisper.rn/lib/typescript/index')
import {engine,root} from './projects'
import {groupWords} from '../src/text.js'
import {mediaOf} from '../src/state.js'
import {hop,planCuts,keptRanges,presets} from '../src/derushPlan.js'
import {processVoice} from '../src/voiceclean.js'

async function weights(vad:boolean){
  const name=vad?'ggml-silero-v6.2.0.bin':'ggml-tiny.bin'
  const size=vad?885098:77691713
  const path=new File(Paths.document,name)
  if(!path.exists||path.size!==size){
    const repo=vad?'ggml-org/whisper-vad':'ggerganov/whisper.cpp'
    await File.downloadFileAsync('https://huggingface.co/'+repo+'/resolve/main/'+name,path,{idempotent:true})
    if(path.size!==size)throw Error('Modèle vocal incomplet')
  }
  return path.uri
}
async function pcm(c:any,rate=16000){
  const m:any=mediaOf(c)
  if(!m||m.hasAudio===false)throw Error('Ce clip ne contient pas de piste son.')
  const temp=new File(await engine.pcm(new File(root,m.file).uri,c.in,c.out,rate))
  try{return await temp.arrayBuffer()}finally{temp.delete()}
}
export async function speechRanges(c:any,preset:keyof typeof presets){
  const cfg=presets[preset]
  const vad=await initWhisperVad({filePath:await weights(true),useGpu:false})
  try{
    const segments=await vad.detectSpeechData(await pcm(c),{threshold:.8-.006*cfg.sensitivity,minSpeechDurationMs:95,minSilenceDurationMs:100,speechPadMs:0})
    const scores=new Float32Array(Math.ceil((c.out-c.in)/hop))
    for(const {t0,t1} of segments)scores.fill(1,Math.floor(t0/(100*hop)),Math.ceil(t1/(100*hop)))
    const cuts=planCuts(scores,c,cfg)
    if(!cuts?.length)throw Error(cuts?'Aucun silence à retirer.':'Aucune voix détectée.')
    return {ranges:keptRanges(c,cuts),count:cuts.length,seconds:cuts.reduce((n,[a,b])=>n+(b-a)/c.speed,0)}
  }finally{await vad.release()}
}
export async function captions(clips:any[],notify:(s:string)=>void){
  if(!clips.length)throw Error('Choisis une vidéo ou une piste de voix.')
  notify('Chargement de Whisper · 78 Mo au premier usage')
  const model=await initWhisper({filePath:await weights(false)})
  const words:any[]=[]
  try{
    for(const [index,c] of clips.entries()){
      const result=await model.transcribeData(await pcm(c),{language:'auto',maxLen:24,onProgress:n=>notify('Transcription '+(index+1)+' / '+clips.length+' · '+Math.round(n)+' %')}).promise
      for(const row of result.segments){
        const tokens=row.text.trim().split(/\s+/).filter(Boolean)
        const start=c.start+row.t0/100/c.speed, duration=Math.min((row.t1-row.t0)/100,c.out-c.in-row.t0/100)/c.speed
        if(duration<=0)continue
        const dt=duration/tokens.length
        tokens.forEach((text,i)=>words.push({text,start:start+i*dt,end:start+(i+1)*dt}))
      }
    }
  }finally{await model.release()}
  if(!words.length)throw Error('Aucune parole reconnue.')
  return groupWords(words.sort((a,b)=>a.start-b.start))
}

export async function cleaned(c:any,out:File,progress?:(p:number)=>void){
  const sr=48000
  const samples=new Int16Array(await pcm(c,sr))
  const audio=Float32Array.from(samples,v=>v/32768)
  const [ch]=await processVoice([audio],sr,{nr:c.denoise||0,iso:!!c.isolate},progress)
  const data=new Uint8Array(44+ch.length*2)
  const view=new DataView(data.buffer)
  data.set(new TextEncoder().encode('RIFF    WAVEfmt '));data.set(new TextEncoder().encode('data'),36)
  for(const [at,n] of [[4,data.length-8],[16,16],[24,sr],[28,sr*2],[40,data.length-44]])view.setUint32(at,n,true)
  for(const [at,n] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(at,n,true)
  let prev=0
  for(let i=0;i<ch.length;i++){
    const x=c.enhance?Math.tanh(ch[i]*1.65+.42*(ch[i]-prev)):ch[i]
    view.setInt16(44+i*2,Math.max(-1,Math.min(1,x))*32767,true)
    prev=ch[i]
  }
  await out.write(data)
}
