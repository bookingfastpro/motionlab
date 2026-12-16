import React,{useEffect,useRef,useState} from 'react'
import {defaultDamping,subjectSize} from '../src/sceneDamping.js'
import {sceneStyles,sceneTitle,sceneTiming} from '../src/sceneTitle.js'
import {Alert,View,Text,TextInput,Pressable,Image,ScrollView} from 'react-native'
import {useAudioPlayer} from 'expo-audio'
import {File} from 'expo-file-system'
import {clipEnd,mediaOf} from '../src/state.js'
import {Icon} from './ui'
import {gold} from './timeline'
import {Toggle,Strip,kit} from './editorKit'
import {ScrubValue} from './preview'
import {engine,root,s,importAsset} from './projects'
import {picture} from './library'
import {aspect} from './model.mjs'
import {analyze} from './analysisJob'
import {followFace,stabilizePath} from './smart.mjs'
import {STAB_LEVELS} from '../src/stabilization.js'
import {followSubject,subjectBox,withoutTracking} from '../src/subject.js'
import {sourceTime} from './controls.mjs'
import {useStill} from './still'

const modes=Object.entries(STAB_LEVELS).map(([id,[label]])=>[id,label,
  ({legere:'move',normale:'sliders',forte:'spark',fixe:'mask'} as Record<string,string>)[id]])
let recent:{key:string,rows:number[][]}|undefined

function Run({icon,label,action,active=false}:any){
  return <Pressable onPress={action} accessibilityRole="button"
    style={({pressed})=>[kit.row,{minHeight:46,justifyContent:'center',borderRadius:13,backgroundColor:active?'#514328':'#333342',opacity:pressed?.6:1}]}>
    <Icon id={icon} color={gold} size={19}/><Text style={kit.label}>{label}</Text>
  </Pressable>
}
export function AIControls({createScene,clip,time,update,lock,existing}:any){
  const media:any=mediaOf(clip)
  const photo=media.type==='image'
  const setup=existing?.sceneSetup
  const [selecting,select]=useState(!!existing)
  const [box,mark]=useState<number[]|null>(setup?.boxes?.[0]??null)
  const [writing,write]=useState(!!existing)
  const [second,secondTo]=useState<number[]|null>(setup?.boxes?.[1]??null)
  const [direction,aim]=useState(false)
  const [preset,presetTo]=useState<any>(sceneStyles[0])
  const [words,type]=useState('')
  const [offset,move]=useState<number>(setup?.y??(existing?0:Number(preset.y)))
  const [angle,turn]=useState<number>(setup?.angle??0)
  const [horizontal,shift]=useState<number>(setup?.x??0)
  const [smooth,dampen]=useState<number>(existing?.sceneDamping??defaultDamping)
  const [zoom,setZoom]=useState(135)
  const start=time>=clip.start&&time<clipEnd(clip)?time:clip.start
  const timing=React.useMemo(()=>sceneTiming(s,clip,start),[clip,start])
  const still=useStill(clip,media,writing?timing.at:start,900,selecting,true)
  const ratio=media.width/media.height
  const area=useRef({width:1,height:1})
  const anchor=useRef({x:0,y:0})
  function drawBox({nativeEvent:e}:any,first=false){
    const p={x:e.locationX/area.current.width,y:e.locationY/area.current.height}
    if(first)anchor.current=p
    const next=subjectBox(anchor.current,p,ratio)
    if(writing&&direction)secondTo(next)
    else mark(next)
  }
  const [message,set]=useState('')
  const [busy,working]=useState(false)
  const [strength,amount]=useState(Math.round((clip.stab?.strength??1)*100))
  const [level,choose]=useState<string>(clip.stab?.level||'forte')
  const sourceKey=JSON.stringify([media.file,clip.in,clip.out])
  const samples=useRef<number[][]|null>(recent?.key===sourceKey?recent.rows:null)
  const pending=useRef<ReturnType<typeof setTimeout>|null>(null)
  function stopPending(){if(pending.current)clearTimeout(pending.current)}
  const ticket=useRef(0)
  useEffect(()=>()=>{ticket.current++;stopPending()},[])
  function cancel(){
    ticket.current++;working(false);lock(false);set('')
  }
  function test(next:any){
    update([next],clip.start,!photo,clipEnd(next))
  }
  function adjust(mode:string,value:number,delay=0){
    stopPending()
    choose(mode);amount(value)
    const data=samples.current
    if(!data){
      if(clip.stab)set('Touche Restabiliser pour analyser ce plan avec ces réglages.')
      return
    }
    const apply=()=>{
      try{test({...clip,stab:stabilizePath(data,value/100,mode)})}
      catch(e:any){set(e.message)}
    }
    if(delay)pending.current=setTimeout(apply,delay)
    else apply()
  }
  async function run(task:string){
    stopPending()
    const id=++ticket.current
    const active=()=>ticket.current===id
    const title=task==='subject'?'Suivi du sujet':task==='face'?'Recherche du visage principal':'Mesure des mouvements'
    set(title+'…');working(true);lock(true)
    try{
      const uri=new File(root,media.file).uri
      if(task==='subject'&&writing){
        const targets=second?[box,second]:[box]
        const limit=existing?Math.min(clipEnd(existing),clipEnd(clip)):clipEnd(clip)
        const end=Math.min(clip.out,clip.in+(sceneTiming(s,clip,limit).at-clip.start)*clip.speed)
        const paths:number[][][]=[]
        for(const target of targets){
          const rows=await analyze<number[][]>(key=>engine.trackSubject(key,uri,sourceTime(clip,timing.at),end,target),
            active,p=>set('Repère '+(paths.length+1)+' / '+targets.length+' · '+p+' %'))
          if(!active())return
          paths.push(rows)
        }
        const sceneSetup={preset:preset.id,boxes:targets,x:horizontal,y:offset,angle,smooth}
        const title=sceneTitle(clip,media,aspect(s.aspect),paths[0],paths[1],{...sceneSetup,overlap:timing.overlap,text:words,end})
        if(start+title.clip.out<limit-.001)Alert.alert('Repère perdu','Le texte s’arrête après '+title.clip.out.toFixed(2)+' s, au dernier repère fiable.')
        const gain=existing?subjectSize(existing):100
        createScene({...title,clip:{...title.clip,sceneSetup,sceneLocked:paths.length===1,sceneSizeGain:gain,sceneZoom:gain>0}},start)
        return
      }
      const data=await analyze<number[][]>(key=>task==='subject'?
        engine.trackSubject(key,uri,sourceTime(clip,start),clip.out,box):engine.analyze(key,uri,task,clip.in,clip.out,photo),
        active,(p:number)=>set(title+' · '+p+' %'))
      if(!active())return
      if(task==='subject'){
        const next=followSubject(clip,media,aspect(s.aspect),data,zoom/100)
        const end=Number(data.at(-1)?.[0])
        set(end<clip.out-.15?'Sujet perdu après '+((end-sourceTime(clip,start))/clip.speed).toFixed(1)+' s. Le dernier cadrage est conservé.':'Suivi prêt · Vérifie le cadrage avant de valider.')
        select(false)
        update([next],start,true,clipEnd(clip))
      }else if(task==='face'){
        const next=followFace(clip,media,aspect(s.aspect),data)
        test(next);set(photo?'Recadrage prêt':'Suivi prêt · '+data.filter(a=>a.length===3).length+' détections')
      }else{
        const stab=stabilizePath(data,strength/100,level)
        recent={key:sourceKey,rows:data}
        samples.current=data
        test({...clip,stab})
        set('Stabilisation prête. Tu peux ajuster l’intensité.')
      }
    }catch(e:any){if(active())set(e.message||'Analyse indisponible sur cet appareil.')}
    finally{if(active()){working(false);lock(false)}}
  }
  return <>
    <View style={kit.row}>
      <Image source={{uri:picture(media)}} style={{width:64,height:52,borderRadius:12}}/>
      <View style={{flex:1,gap:4}}>
        <Text style={kit.label} numberOfLines={1}>{media.name}</Text>
        <Text style={{color:'#bbbacd'}}>Analyse sur cet appareil</Text>
      </View>
    </View>
    {!!message&&<Text accessibilityLiveRegion="polite" style={{color:gold}}>{message}</Text>}
    {busy?<Run icon="close" label="Annuler l’analyse" action={cancel}/>:<>
      {!existing&&!!clip.tracking&&<Run icon="reset" label="Retirer le suivi" action={()=>{
        stopPending();select(false);mark(null);set('Cadrage initial restauré.')
        update([withoutTracking(clip)],start)
      }}/>}
      {!photo&&engine.trackSubject&&!clip.frame&&<View style={kit.card}>
        {!existing&&<><Run icon="move" label={selecting&&!writing?'Fermer la sélection':'Suivre un sujet'} action={()=>{mark(null);select(!selecting||writing);write(false);secondTo(null);aim(false)}}/>
        {createScene?<Run icon="type" label={selecting&&writing?'Fermer le suivi du texte':'Texte avec suivi'} action={()=>{mark(null);select(!selecting||!writing);write(true);secondTo(null);aim(false)}}/>:
          <Text style={{color:'#bbbacd'}}>Valide le cadrage avant d’ajouter un texte avec suivi.</Text>}</>}
        {selecting&&<>
          <Text style={{color:'#c0bfcd'}}> {writing?'Pour suivre la largeur du sujet, place les deux repères à ses extrémités. Ajuste ensuite « Suivi de la taille » dans Contenu.':'Touche le sujet ou trace un cadre autour de lui. Le suivi commence à cette image et crée des clés de position et de zoom.'}</Text>
          {still?.startsWith('data:image/jpeg;base64,')?<View style={{width:'100%',maxWidth:280*ratio,aspectRatio:ratio,alignSelf:'center',overflow:'hidden',borderRadius:10}}
            onLayout={e=>{area.current=e.nativeEvent.layout}}
            onStartShouldSetResponder={()=>true} onResponderGrant={e=>drawBox(e,true)} onResponderMove={e=>drawBox(e)}
            onResponderTerminationRequest={()=>false}>
            <Image pointerEvents="none" source={{uri:still}} resizeMode="stretch" style={{width:'100%',height:'100%'}}/>
            {box&&<View pointerEvents="none" style={{position:'absolute',left:(box[0]*100+'%') as any,top:(box[1]*100+'%') as any,
              width:(box[2]*100+'%') as any,height:(box[3]*100+'%') as any,borderWidth:2,borderColor:gold,backgroundColor:'#ffd54a22'}}/>}
            {writing&&second&&<View pointerEvents="none" style={{position:'absolute',left:(second[0]*100+'%') as any,top:(second[1]*100+'%') as any,
              width:(second[2]*100+'%') as any,height:(second[3]*100+'%') as any,borderWidth:2,borderColor:'#64e7fa',backgroundColor:'#64e7fa22'}}/>}
          </View>:<Text style={kit.label}>{still===''?'Image indisponible. Place la tête de lecture sur une autre image.':'Préparation de l’image…'}</Text>}
          {writing?<>{!!box&&<Strip options={[[false,'Position','move'],[true,'Direction','later']]} value={direction} choose={aim}/>}
            {second&&<Run icon="reset" label="Retirer le second repère" action={()=>{secondTo(null);aim(false)}}/>}
            {!existing&&<><TextInput value={words} onChangeText={type} maxLength={160} placeholder={preset.text} placeholderTextColor="#bbbbce" style={kit.input} accessibilityLabel="Texte à suivre"/>
            <Strip value={preset.id} options={sceneStyles.map(a=>[a.id,a.name,'type'])} choose={(id:string)=>{
              const next:any=sceneStyles.find(a=>a.id===id)
              presetTo(next);move(next.y)
            }}/></>}
            <ScrubValue title="Décalage horizontal" icon="move" unit="%" min={-60} max={60} value={horizontal} onChange={shift}/>
            <ScrubValue title="Décalage vertical" icon="move" unit="%" min={-60} max={60} value={offset} onChange={move}/>
            <ScrubValue title="Rotation" icon="sliders" unit="°" min={-180} max={180} value={angle} onChange={turn}/>
            <ScrubValue title="Stabilité du suivi" icon="sliders" unit="%" min={0} max={100} value={smooth} onChange={dampen}/>
          </>:<ScrubValue title="Zoom de suivi" icon="zoom-in" unit="%" min={100} max={250} value={zoom} onChange={setZoom}/>}
          {!!box&&(!writing||createScene)&&<Run icon="play" active label={writing?'Analyser et prévisualiser':'Lancer le suivi'} action={()=>run('subject')}/>}
        </>}
      </View>}
      {!existing&&<><View style={kit.card}>
        <Toggle icon="mask" label="Détourer les personnes" value={clip.removeBg} change={(v:boolean)=>update([{...clip,removeBg:v}],s.time>=clip.start&&s.time<clipEnd(clip)?s.time:clip.start)}/>
        <Text style={{color:'#c0bfcd'}}>Une vidéo placée en dessous devient le nouveau fond. Le détourage peut ralentir la lecture.</Text>
      </View>
      <View style={kit.card}>
        <Run icon="spark" label={photo?'Centrer sur le visage':'Suivre le visage principal'} action={()=>run('face')}/>
        <Text style={{color:'#c0bfcd'}}>Remplit le cadre et adapte la position. Tu peux ensuite modifier les images clés.</Text>
      </View>
      {photo&&<View style={kit.card}>
        <Toggle icon="hd" label="Agrandissement ×2" value={clip.detail2x} change={(v:boolean)=>update([{...clip,detail2x:v}])}/>
        <Text style={{color:'#c0bfcd'}}>Interpolation Lanczos et renforcement des contours pour les photos recadrées. L’original est conservé.</Text>
      </View>}
      {!photo&&<View style={kit.card}>
        <Text style={kit.label}>Stabilisation</Text>
        <Strip options={modes} value={level} choose={(v:string)=>adjust(v,strength)}/>
        <Text style={{color:'#c0bfcd'}}>{level==='fixe'?'Cadrage immobile avec un recadrage plus marqué.':
          level==='forte'?'Pour la marche et les secousses prononcées.':
          level==='normale'?'Pour les panoramiques et la prise de vue à main levée.':'Pour les petits tremblements.'}</Text>
        <ScrubValue title="Intensité" icon="sliders" unit="%" min={10} max={100} value={strength}
          onChange={(v:number)=>adjust(level,v,140)}/>
        <Run icon="move" label={clip.stab?'Restabiliser':'Stabiliser la vidéo'} action={()=>run('stabilize')}/>
        {!!clip.stab&&<>
          <Text style={{color:gold}}>Zoom de stabilisation · {Math.round(100*clip.stab.zoom)} %</Text>
          <Run icon="reset" label="Retirer la stabilisation" action={()=>{stopPending();set('');test({...clip,stab:null})}}/>
        </>}
      </View>}</>}
    </>}
  </>
}

export function RetimeControls({clip,update,pending,status,cancel,dirty}:any){
  const [rate,set]=useState(clip.speed<1?Math.round(100*clip.speed):50)
  const [mode,pick]=useState(clip.retime||'flow')
  const duration=(clip.out-clip.in)*100/rate
  function tryRate(){
    const next={...clip,speed:rate/100,retime:mode==='plain'||rate===100?null:mode}
    dirty(false);update([next],clip.start,true,clipEnd(next))
  }
  return <>
    <Strip options={[['flow','Flux optique','spark'],['blend','Fondu','blend'],['plain','Simple','speed']]} value={mode}
      choose={(v:string)=>{cancel();pick(v);dirty(true)}}/>
    <View style={kit.card}>
      <ScrubValue icon="speed" title="Vitesse" min={25} max={100} unit="%" value={rate}
        onChange={(v:number)=>{if(pending)cancel();set(v);dirty(true)}}/>
      <Text style={kit.label}>Durée après réglage · {duration.toFixed(2)} s</Text>
      <Text style={{color:'#c0bfcd'}}>{mode==='flow'?'Vision analyse les déplacements et Metal crée les images intermédiaires. Le calcul peut prendre du temps.':mode==='blend'?'Mélange les images voisines. Un dédoublement est possible sur les mouvements rapides.':'Conserve les images de la source, sans interpolation.'}</Text>
      <Text style={{color:'#c0bfcd'}}>Le son suit la vitesse du clip. Les blocs suivants se décalent sur la même piste.</Text>
    </View>
    {pending?<Run icon="close" label={status||'Annuler le calcul'} action={()=>{cancel();dirty(true)}}/>:
      <Run icon="play" active label="Calculer et prévisualiser" action={tryRate}/>}
    {pending&&<Text style={{color:'#c0bfcd'}}>Touche la progression pour annuler.</Text>}
  </>
}


type Voice={id:string,label:string,language:string}
export function Narrate({clip,add}:any){
  const [voices]=useState<Voice[]>(()=>engine.narrators().sort((a:Voice,b:Voice)=>
    Number(b.language.startsWith('fr'))-Number(a.language.startsWith('fr'))||a.language.localeCompare(b.language)))
  const languages=[...new Set(voices.map(v=>v.language))]
  const [id,choose]=useState(voices[0]?.id)
  const [rate,set]=useState(100)
  const [busy,work]=useState(false)
  const [error,warn]=useState('')
  const player=useAudioPlayer(null)
  const current=voices.find(v=>v.id===id)
  const text=clip.text.trim()
  const live=useRef(false)
  const sample=useRef<{uri:string,key:string}|null>(null)
  function discard(){
    try{if(sample.current)new File(sample.current.uri).delete()}catch{}
    sample.current=null
  }
  useEffect(()=>{live.current=true;return ()=>{live.current=false;discard()}},[])
  if(!current||!text)return <Text style={kit.label}>{text?'Aucune voix disponible sur cet appareil.':'Saisis le texte à lire dans ton titre.'}</Text>
  async function speak(insert:boolean){
    if(busy)return
    work(true);warn('');player.pause()
    try{
      const key=JSON.stringify([id,rate,text])
      if(key!==sample.current?.key){
        const uri=await engine.narrate(text,id,rate/100)
        if(!live.current){new File(uri).delete();return}
        discard()
        sample.current={key,uri}
      }
      const uri=sample.current!.uri
      if(insert){
        const audio=await importAsset({uri,name:'Voix · '+current?.label+'.caf',mimeType:'audio/x-caf'},'audio')
        if(live.current)add(audio)
        else new File(root,audio.file).delete()
      }else{
        player.replace({uri});player.play()
      }
    }catch(e:any){if(live.current)warn(e.message||'Cette voix est indisponible.')}
    finally{if(live.current)work(false)}
  }
  return <ScrollView contentContainerStyle={{gap:14,paddingBottom:16}}>
    <View style={kit.card}><Text style={kit.label} numberOfLines={4}>{text}</Text>
      <Text style={{color:'#c0bfcd'}}>La voix commencera en même temps que le titre sur une nouvelle piste audio.</Text></View>
    <View pointerEvents={busy?'none':'auto'} style={{gap:12,opacity:busy?.6:1}}>
      <Strip value={current.language} options={languages.map(l=>[l,l,'captions'])} choose={(l:string)=>{player.pause();choose(voices.find(v=>v.language===l)!.id)}}/>
      <Strip value={id} options={voices.filter(v=>v.language===current.language).map(v=>[v.id,v.label,'voice'])} choose={(id:string)=>{player.pause();choose(id)}}/>
      <ScrubValue title="Débit de parole" icon="speed" unit="%" min={60} max={150} value={rate} onChange={(v:number)=>{player.pause();set(v)}}/>
      <Run icon="play" label={busy?'Préparation…':'Écouter la voix'} action={()=>speak(false)}/>
      <Run icon="plus" active label="Ajouter la voix" action={()=>speak(true)}/>
    </View>
    {!!error&&<Text style={{color:gold}}>{error}</Text>}
  </ScrollView>
}
