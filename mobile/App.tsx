import React,{useEffect,useState,useMemo,useRef,useCallback} from 'react'
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context'
import {View,Text,ScrollView,TextInput,StatusBar,Pressable,Alert,Platform,StyleSheet,ActivityIndicator,KeyboardAvoidingView,AppState,Keyboard,Animated,Easing,AccessibilityInfo,useWindowDimensions} from 'react-native'
import {requireNativeViewManager} from 'expo-modules-core'
import * as Pick from 'expo-image-picker'
import * as Docs from 'expo-document-picker'
import {File,Paths} from 'expo-file-system'
import {shareAsync} from 'expo-sharing'
import {captions,speechRanges} from './speech'
import {setAudioModeAsync,useAudioRecorder,RecordingPresets,requestRecordingPermissionsAsync} from 'expo-audio'
import {visualAt} from './controls.mjs'
import {Intro} from './intro'
import {Adjust} from './adjust'
import {ElementEditor,ElementLayer} from './elementEditor'
import {elementItem} from './elementOptions.mjs'
import {ScrubValue,Manipulate,Exporting,ExportOptions,SoundLevels} from './preview'
import {Home,Icon,Tap,Gallery,tools,library} from './ui'
import {materialize,montage,clearOverlays} from './graphics'
import {overlayCache} from './textures.mjs'
import {projectAction} from './projects'
import {Asset} from 'expo-asset'
import {sounds} from './generated/library'
import {Timeline,Button,gold,clock} from './timeline'
import {s,projects,load,save,readArchive,archive,activate,Project,importAsset,root,engine} from './projects'
import {formats,aspect,buildPlan,transitionOptions,parseCaptions} from './model.mjs'
import * as edit from '../src/state.js'
import {MASKS,BLENDS,toggleKey} from '../src/effects.js'
import {adjacentBlock} from '../src/cut.js'
import {insertionPlan} from '../src/reorder.js'
import {SoundBrowser,MediaGrid,picture,FontBrowser} from './library'

const Monitor=requireNativeViewManager<any>('MotionEngine')
const ios=Platform.OS==='ios'

const transitions=transitionOptions(Platform.OS)
const fail=(e:any)=>Alert.alert('MotionLab',e?.message||String(e))
export default function App(){
  return <SafeAreaProvider><StatusBar barStyle="light-content"/><SafeAreaView style={css.screen}><Studio/></SafeAreaView><Intro/></SafeAreaProvider>
}
function Sheet({children,progress,height,open}:any){
  const last=useRef<React.ReactNode>(null)
  const [leaving,leave]=useState(false)
  const [reduced,setReduced]=useState(false)
  const translateY=useMemo(()=>progress.interpolate({inputRange:[0,1],outputRange:[height+12,0]}),[height,progress])
  useEffect(()=>{
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced,()=>{})
    const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduced)
    return ()=>sub.remove()
  },[])
  React.useLayoutEffect(()=>{if(open)last.current=children},[open,children])
  React.useLayoutEffect(()=>{
    if(!open&&!last.current)return
    if(open)leave(true)
    const motion=Animated.timing(progress,{
      toValue:open?1:0,duration:reduced?0:open?350:270,
      easing:open?Easing.bezier(.22,.8,.24,1):Easing.bezier(.38,0,.25,1),
      isInteraction:false,useNativeDriver:true
    })
    motion.start(({finished})=>{
      if(finished&&!open){last.current=null;leave(false)}
    })
    return ()=>motion.stop()
  },[open,reduced,progress])
  if(!open&&!leaving)return null
  return <Animated.View pointerEvents={open?'auto':'none'} accessibilityElementsHidden={!open}
    style={[css.sheet,{height,transform:[{translateY}]}]}>
    <KeyboardAvoidingView behavior={ios?'padding':undefined} style={{flex:1}}>{open?children:last.current}</KeyboardAvoidingView>
  </Animated.View>
}
function Studio(){
  const recorder=useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const [recording,record]=useState(false)
  const [auto,automatic]=useState(ios)
  const [last,remember]=useState<Project|null>(null)
  const [project,setProject]=useState<Project|null>(null)
  const [list,setList]=useState<any[]>([])
  const [format,setFormat]=useState('9:16')
  const [busy,setBusy]=useState('')
  const [progress]=useState(()=>new Animated.Value(0))
  const [body,measureBody]=useState(useWindowDimensions().height)
  const [tray,measureTray]=useState(0)
  const [panel,changePanel]=useState('')
  const [sample,preview]=useState('')
  const [custom,customize]=useState<any>(null)
  function panelTo(name:string){
    if(name!=='Personnaliser')customize(null)
    preview('');changePanel(name)
  }
  const [model,modelTo]=useState<any>(null)
  const [cancelPick,setCancelPick]=useState<null|(()=>void)>(null)
  const working=useRef(false)
  // Les sélecteurs iOS sont présentés depuis la racine, sans second contrôleur modal.
  async function picker<T>(launch:()=>Promise<T>):Promise<T|null>{
    let timer:ReturnType<typeof setTimeout>|undefined
    const cancel=new Promise<null>(resolve=>{
      setCancelPick(()=>()=>resolve(null))
      timer=setTimeout(()=>resolve(null),300000)
    })
    try{return await Promise.race([launch(),cancel])}
    finally{clearTimeout(timer);setCancelPick(null)}
  }
  const [draft,setDraft]=useState('')
  const [revision,rev]=useState(0)
  const [selection,mark]=useState(0)
  const [time,tick]=useState(0)
  const [command,setCommand]=useState('{"play":false,"time":0}')
  const [playing,play]=useState(false)
  const [area,size]=useState({width:0,height:0})
  const [error,setError]=useState('')
  const [output,resultTo]=useState('')
  const abort=useRef(false)
  const preparation=useRef('')
  const overlays=useMemo(()=>overlayCache(clearOverlays),[project?.id])
  useEffect(()=>()=>overlays.clear(),[overlays])
  const [encoding,encode]=useState(false)
  const seq=useRef(0)
  function transport(t=s.time,go=false){
    s.time=Math.min(edit.projectDuration(),Math.max(0,t))
    tick(s.time)
    s.playing=go
    play(go)
    setCommand(JSON.stringify({seq:++seq.current,time:s.time,play:go}))
  }
  useEffect(()=>{
    setAudioModeAsync({playsInSilentMode:true}).catch(fail)
    const sub=AppState.addEventListener('change',value=>{if(value!=='active'&&s.playing)transport()})
    return ()=>sub.remove()
  },[])
  useEffect(()=>{if(!project)projects().then(setList).catch(fail)},[project])
  const select=useCallback((id:string|null)=>{
    transport()
    s.soundSel=null;s.selectedId=id
    mark(n=>n+1)
  },[])
  const sound=useCallback((id:string)=>{select(id);s.soundSel=id},[select])
  const join=useCallback((id:string)=>{select(id);panelTo('Transition')},[select])
  function open(p:Project){
    remember(p);setProject(p)
    setError('')
    rev(n=>n+1)
    transport(0)
  }
  async function run(label:string,fn:()=>Promise<any>){
    if(working.current)return
    working.current=true
    Keyboard.dismiss()
    transport()
    panelTo('')
    setBusy(label)
    try{await fn()}catch(e){fail(e)}finally{working.current=false;setBusy('')}
  }
  function show(name:string,text=''){
    const target=edit.selectedClip() as any
    const reveal=target&&['Couleur','Ajuster','Qualité','Échelle'].includes(name)&&!edit.isActive(target,s.time)
    transport(reveal?target.start:s.time)
    setDraft(text)
    panelTo(name)
  }
  function commit(fn:()=>any,checkpoint=false){
    if(!project)return
    if(checkpoint)edit.checkpoint()
    fn()
    setError('')
    rev(n=>n+1)
    transport()
    panelTo('')
    save(project).catch(fail)
  }
  const [plan,setPlan]=useState<any>(null)
  const [waiting,wait]=useState(false)
  useEffect(()=>{
    let live=true
    setPlan(null)
    if(!project||!s.clips.length){wait(false);return}
    wait(true)
    async function prepare(){
      const data=buildPlan(s,Platform.OS)
      const raw=await materialize(data,s.clips,()=>live,ios)
      if(live)setPlan({raw,textures:new Map(data.visual.filter((v:any)=>v.texture).map((v:any)=>[v.clipId,v])),fps:data.fps,length:data.length,warnings:data.warnings,approximate:data.visual.some((x:any)=>x.approximate)})
    }
    prepare().catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)wait(false)})
    return ()=>{live=false}
  },[project,revision])
  function exportFile(opt:any){
    return run('Export natif en cours…',async()=>{
      abort.current=false
      preparation.current='Analyse de la timeline…'
      try{
        // Afficher l'indicateur natif avant de calculer les poses du montage.
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
        if(abort.current)return
        const raw=await materialize(buildPlan(s,Platform.OS,opt.short,opt),s.clips,()=>!abort.current,false,overlays,
          label=>{preparation.current=label})
        if(!raw||abort.current)return
        encode(true)
        const uri=await engine.render(raw)
        if(!abort.current)resultTo(uri)
      }catch(e){if(!abort.current)throw e}
      finally{encode(false);overlays.finish()}
    })
  }
  async function importProject(){
    const result=await picker(()=>Docs.getDocumentAsync({copyToCacheDirectory:true}))
    if(result&&!result.canceled)open(await readArchive(new File(result.assets[0].uri)))
  }
  async function pick(audio=false,layout?:any,initial?:Project,existing:any[]=[]){
    const assets=audio?await picker(()=>Docs.getDocumentAsync({type:'audio/*',multiple:true,copyToCacheDirectory:true})):
      await picker(()=>Pick.launchImageLibraryAsync({mediaTypes:['images','videos'],allowsMultipleSelection:true,orderedSelection:true,selectionLimit:layout?layout.slots-existing.length:0,quality:1,videoExportPreset:Pick.VideoExportPreset.Passthrough}))
    if(!assets||assets.canceled)return
    if(layout&&assets.assets.length+existing.length!==layout.slots)throw Error('Sélectionne exactement '+(layout.slots-existing.length)+' photos ou vidéos.')
    const media=[...existing]
    for(const [index,a] of assets.assets.entries()){
      setBusy('Import · '+(index+1)+' / '+assets.assets.length)
      media.push(await importAsset(a,audio?'audio':'type' in a&&a.type==='video'?'video':'image'))
    }
    if(initial){
      activate();s.aspect=format;s.media.push(...media)
      edit.appendClips(media.map(m=>m.id));s.selectedId=null
      await save(initial);open(initial)
    }else if(layout){setBusy('Assemblage des calques…');await montage(layout,media);commit(()=>{})}
    else insert(media)
  }
  function addExisting(items:any[]){
    commit(()=>{
      const index=s.clips.length
      edit.appendClips(items.map(m=>m.id))
      s.time=s.clips[index]?.start??s.time
    })
  }
  function importSound(){return run('Choisis un fichier audio',()=>pick(true))}
  function insert(media:any[]){
    commit(()=>{
      const index=s.clips.length
      s.media.push(...media)
      edit.appendClips(media.map(m=>m.id))
      s.time=s.clips[index]?.start??s.time
    })
  }
  async function music(item:any){
    const f=new File(Paths.cache,item.id+'.mp3')
    if(!f.exists||f.size!==item.bytes)await File.downloadFileAsync(item.url,f,{idempotent:true})
    if(f.size!==item.bytes)throw Error('Téléchargement incomplet')
    insert([await importAsset({uri:f.uri,name:item.title+'.mp3',mimeType:'audio/mpeg'},'audio')])
  }
  const c:any=edit.selectedClip()
  const kind=c&&edit.clipType(c)
  const item=kind==='text'&&!c.linkId&&elementItem(c)
  const editing=panel==='Personnaliser'&&item&&custom?.clip.id===c.id
  const editedId=editing?c.id:null
  // Le lecteur natif conserve le fond du montage pendant toute la saisie.
  const backdrop=useMemo(()=>{
    if(!editedId||!plan?.raw)return ''
    const data=JSON.parse(plan.raw)
    data.visual=data.visual.filter((v:any)=>v.clipId!==editedId)
    return JSON.stringify(data)
  },[editedId,plan?.raw])
  function editElement(tab:string){
    transport(edit.isActive(c,s.time)?s.time:c.start)
    customize({clip:c,tab,replay:0,before:false})
    panelTo('Personnaliser')
  }
  function replayElement(){
    customize((d:any)=>d&&{...d,replay:d.replay+1,before:false})
  }
  const len=plan?.length||edit.projectDuration()
  const resume=(p:Project)=>run('Ouverture',async()=>{await load(p.id);open(p)})
  function start(tool:string){
    run('Création du projet',async()=>{
      const p={name:'Projet '+(list.length+1),id:edit.newId('p')}
      if(tool==='pick')return pick(false,undefined,p)
      activate();s.aspect=format;await save(p);open(p);show(tool)
    })
  }
  function manage(p:Project){
    async function action(op:string){
      await projectAction(p,op)
      if(op==='archive'&&last?.id===p.id)remember(null)
      setList(await projects())
    }
    Alert.alert(p.name,undefined,[
      {text:'Renommer',onPress:()=>run('Ouverture',async()=>{await load(p.id);open(p);show('Nom du projet',p.name)})},
      {text:'Dupliquer',onPress:()=>run('Duplication',()=>action('duplicate'))},
      {text:'Archiver',onPress:()=>run('Archivage',()=>action('archive'))},
      {text:'Annuler',style:'cancel'}])
  }
  async function voice(){
    if(!recording){
      if(!(await requestRecordingPermissionsAsync()).granted)throw Error('Autorise le micro pour enregistrer ta voix.')
      await setAudioModeAsync({allowsRecording:true,playsInSilentMode:true})
      try{await recorder.prepareToRecordAsync();recorder.record();record(true)}
      catch(e){await setAudioModeAsync({allowsRecording:false});throw e}
      return
    }
    try{await recorder.stop()}finally{record(false);await setAudioModeAsync({allowsRecording:false,playsInSilentMode:true})}
    if(!recorder.uri)throw Error('Enregistrement indisponible')
    const audio=await importAsset({uri:recorder.uri,name:'Voix off.m4a',mimeType:'audio/mp4'},'audio')
    commit(()=>{s.media.push(audio);edit.addClip(audio.id,edit.createTrack('audio').id,s.time)})
  }
  const sources=()=>c?[c]:s.clips.filter((x:any)=>edit.clipType(x)==='video'&&x.volume>0&&(edit.mediaOf(x) as any)?.hasAudio!==false)
  function choose(a:any){
    if(panel==='Modèles'){modelTo(a);return show('Remplir le modèle')}
    if(panel==='Son'||panel==='Audio'){
      if(a.local)return addExisting([a])
      if(a.url)return run('Téléchargement de la musique…',()=>music(a))
      return run('Ajout du bruitage',async()=>{
      const asset=await Asset.fromModule((sounds as any)[a.id]).downloadAsync()
      insert([await importAsset({uri:asset.localUri,name:a.title+'.mp3',mimeType:'audio/mpeg'},'audio')])
    })
    }
    if(panel==='Sous-titres')return run('Import SRT ou VTT',async()=>{
      let segments
      if(auto)segments=await captions(sources(),setBusy)
      else{
        const picked=await picker(()=>Docs.getDocumentAsync({copyToCacheDirectory:true}))
        if(!picked||picked.canceled)return
        segments=parseCaptions(await new File(picked.assets[0].uri).text())
      }
      const apply=()=>commit(()=>edit.setCaptions(segments,a.style))
      if(s.clips.some((x:any)=>x.caption))Alert.alert('Remplacer les sous-titres existants ?',undefined,[{text:'Annuler'},{text:'Remplacer',onPress:apply}])
      else apply()
    })
    if(panel==='Texte'||panel==='Éléments')return commit(()=>edit.addText(a.text??a.name,a.style,{...a.clip}))
    const target=activeVisual
    if(!target)return Alert.alert('Place la tête de lecture sur une vidéo ou une photo.')
    commit(()=>{
      if(panel==='Filtres')target.filter=a.id?{id:a.id,amount:100}:null
      else target.motion=a.id?{id:a.id,amount:1,rate:1}:null
      s.selectedId=target.id
    },true)
  }
  const activeVisual=useMemo(()=>visualAt(s,c),[c,revision,panel,playing,playing?0:time])
  const visualMedia=activeVisual?edit.mediaOf(activeVisual):null
  const ratio=aspect(s.aspect)
  const w=Math.min(area.width,area.height*ratio)
  const sheetHeight=project&&tray?Math.min(body*.6,Math.max(180,tray+area.height-70)):body*.6
  const lift=project?Math.max(0,sheetHeight-tray):0
  const anim=useMemo(()=>{
    const to=(a:number,b:number)=>progress.interpolate({inputRange:[0,1],outputRange:[a,b]})
    const factor=w>0?Math.min(1,Math.max(1,area.height-lift)*ratio/w):1
    return {travel:to(0,-lift),center:to(0,-lift/2),scale:to(1,factor),
      shrink:to(1,Math.max(.01,1-lift/Math.max(1,area.height))),opacity:to(1,0)}
  },[progress,lift,area.height,w,ratio])
  const warnings=[...(plan?.warnings||[]),error].filter(Boolean).join(' · ')
  function trim(left:boolean){
    const before={...c}
    commit(()=>{
      if(left){c.in=edit.mediaTimeAt(c,time);c.start=time}
      else c.out=edit.mediaTimeAt(c,time)
      edit.closeFirstTrim(c,before)
    },true)
  }
  function move(direction:number){
    const blocks=s.clips.filter((x:any)=>x.track===c.track).map((x:any)=>({id:x.id,start:x.start,end:edit.clipEnd(x)})).sort((a:any,b:any)=>a.start-b.start)
    const next=blocks[blocks.findIndex((x:any)=>x.id===c.id)+direction]
    if(!next||s.clips.some((x:any)=>x.linkId))return
    const swap=insertionPlan(blocks,c.id,direction>0?next.end:next.start,next.start,0)
    if(swap)commit(()=>{
      for(const x of s.clips)if(swap.positions.has(x.id))x.start=swap.positions.get(x.id)
      s.time=c.start
    },true)
  }
  function zoom(x:number){
    const value=Math.max(14,Math.min(240,Math.round(x)))
    if(value!==s.pps){s.pps=value;mark(n=>n+1)}
  }
  function applyAdjust(next:any){
    commit(()=>{
      if(panel==='Vitesse'&&next.speed!==c.speed){
        const end=edit.clipEnd(c),sound:any=edit.syncedSound(c)
        if(sound)sound.speed=next.speed
        for(const x of s.clips)if(x.track===c.track&&x.start>=end-.001&&x!==c)x.start+=edit.clipEnd(next)-end
        s.time=c.start
      }
      Object.assign(c,next)
    },true)
  }
  const frames=c?.linkId?s.clips.filter((x:any)=>x.linkId===c.linkId&&x.frame?.bw>0):[]
  const adjusting=!!c&&['Couleur','Ajuster','Qualité','Voix et bruit','Échelle','Vitesse'].includes(panel)
  const canCut=c&&time>c.start+.05&&time<edit.clipEnd(c)-.05
  const choices=(items:string[],fn:(v:string,i:number)=>void,current?:string)=>items.map((v,i)=>
    <Button key={v} label={v} active={current===v} run={()=>fn(v,i)}/>)
  return <View style={{flex:1,gap:9}} onLayout={e=>measureBody(e.nativeEvent.layout.height)}>
    {!project?<Home list={list} format={format} setFormat={setFormat} start={start} load={resume} menu={manage} resume={last?()=>resume(last):null} archive={()=>run('Ouverture',importProject)}/>:<>
      <View style={css.row}>
        <Tap id="logo" access="Projets" run={()=>run('Enregistrement',async()=>{await save(project);setProject(null)})}/>
        <Icon id="folder" size={17}/>
        <Text onPress={()=>show('Nom du projet',project.name)} numberOfLines={1} style={[css.name,{flex:1}]}>{project.name}</Text>
        <Tap id="gear" access="Réglages" run={()=>show('Format')}/>
        <Tap id="undo" access="Annuler" disabled={!edit.canUndo()} run={()=>commit(edit.undo)}/>
        <Tap id="redo" access="Rétablir" disabled={!edit.canRedo()} run={()=>commit(edit.redo)}/>
        <Tap primary id="export" access="Exporter" run={()=>show('Exporter')}/>
      </View>
      <View style={[css.stage,{backgroundColor:'transparent'}]} onLayout={e=>size(e.nativeEvent.layout)}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,css.stage,{transform:[{translateY:anim.center},{scaleY:anim.shrink}]}]}/>
        <Animated.View style={{alignItems:'center',justifyContent:'center',transform:[{translateY:anim.center},{scale:anim.scale}]}}>
        {waiting?<><ActivityIndicator color={gold}/><Text style={css.muted}>Préparation de l’aperçu…</Text></>:plan?.raw&&w>0?<Monitor style={{width:w,height:w/ratio}} plan={backdrop||adjusting&&sample||plan.raw} command={command}
          onTick={({nativeEvent:e}:any)=>{if(!s.playing)return;if(e.ended)transport(Math.max(0,len-.001));else if(Number.isFinite(e.time)){s.time=e.time;tick(e.time)}}}
          onFailure={({nativeEvent:e}:any)=>{transport();setError(e.message)}}/>:
          <Button primary label="＋  Médias" run={()=>run('Import des médias',()=>pick())}/>}
        {editing&&w>0&&!!backdrop&&<ElementLayer clip={custom.clip} time={time} width={w} height={w/ratio} replay={custom.replay} before={custom.before}/>}
        {plan?.raw&&!panel&&c&&!c.linkId&&!s.soundSel&&kind!=='audio'&&edit.isActive(c,time)&&<Manipulate key={c.id} clip={c} playing={playing} textures={plan.textures} width={w} height={w/ratio} commit={commit} pause={()=>transport()}/>}
        </Animated.View>
      </View>
      <Animated.View style={{transform:[{translateY:anim.travel}]}}>
      {!!warnings&&<Text numberOfLines={2} style={{color:gold,fontSize:12}} onPress={()=>Alert.alert('Aperçu limité',warnings)}>Aperçu limité · {warnings}</Text>}
      <View style={[css.row,{justifyContent:'space-between'}]}>
        <View style={[css.row,{flex:1,gap:3}]}>
          <View style={{flex:1}}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[css.name,css.time]}>{clock(time)}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[css.muted,css.time]}>{clock(len)}</Text>
          </View>
          <Tap id="start" access={editing?'Début de l’élément':'Début'} run={()=>transport(editing?c.start:0)}/>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={editing?'Rejouer l’élément':playing?'Pause':'Lecture'} style={css.play} disabled={!plan?.raw||!!error||waiting} onPress={()=>editing?replayElement():transport(time>=len-.02?0:time,!playing)}>
          <Icon id={playing?"pause":"play"} color="#17171c"/>
        </Pressable>
        <View style={[css.row,{flex:1,gap:2,justifyContent:'flex-end'}]}>
          <Icon id="zoom-in" size={17}/>
          <View style={{flex:1,maxWidth:168}}>
            <ScrubValue title="Zoom de la timeline" compact value={s.pps} min={14} max={240} onChange={zoom}/>
          </View>
        </View>
      </View>
      </Animated.View>
      <Animated.View style={{gap:9,opacity:anim.opacity}} pointerEvents={panel?'none':'auto'} accessibilityElementsHidden={!!panel} onLayout={e=>measureTray(e.nativeEvent.layout.height)}>
      <Timeline commit={commit} join={join} sound={sound} zoom={zoom} time={time} length={len} playing={playing} version={revision+':'+selection} select={select} seek={(t:number)=>transport(t)} add={()=>show('Médias')}/>
      <View><ScrollView key={c?[c.id,s.soundSel?'sound':c.linkId?'model':kind].join(':'):'tools'} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={css.row}>
        {!c?tools.map(([id,label])=><Tap key={id} id={id} label={label} run={()=>show(label)}/>):<>
          <Tap id="back" access="Outils" run={()=>select(null)}/>
          {s.soundSel===c.id?<><Tap id="audio" label="Volume" run={()=>show('Volume')}/><Tap id="unlink" label="Séparer le son" run={()=>commit(()=>{s.soundSel=null;edit.extractAudio(c)})}/><Tap id="vol-off" label={c.volume?'Muet':'Rétablir'} run={()=>commit(()=>edit.setClipVolume(c,c.volume?0:1),true)}/></>:c.linkId?<>{frames.length>0&&<Tap id="palette" label="Bordures" run={()=>show('Bordures')}/>}{adjacentBlock(s,c)&&<Tap id="trans" label="Transition" run={()=>show('Transition')}/>}<Tap id="unlink" label="Délier" run={()=>commit(edit.unlinkSelected)}/></>:<>
            {kind==='text'&&<Tap id="edit" label="Modifier" run={()=>item?editElement('Contenu'):show('Modifier le texte',c.text)}/>}
            {['image','video'].includes(kind)&&<><Tap id="filter" label="Filtres" run={()=>show('Filtres')}/><Tap id="fx" label="Effets +" run={()=>show('Effets +')}/></>}
            {kind==='text'&&<Tap id={item?'palette':'type'} label="Style" run={()=>item?editElement('Style'):show('Style')}/>}
            {kind!=='audio'&&<Tap id="anim" label="Animer" run={()=>show('Animer')}/>}
            {['image','video'].includes(kind)&&<Tap id="palette" label="Couleur" run={()=>show('Couleur')}/>}
            <Tap id="cut" label="Couper" disabled={!canCut} run={()=>commit(edit.splitSelected)}/>
            <Tap id="trimStart" label="Garder la fin" disabled={!canCut} run={()=>trim(true)}/>
            <Tap id="trimEnd" label="Garder le début" disabled={!canCut} run={()=>trim(false)}/>
            {kind!=='audio'&&adjacentBlock(s,c)&&<Tap id="trans" label="Transition" run={()=>show('Transition')}/>}
            {['audio','video'].includes(kind)&&<Tap id="vol-mid" label="Volume" run={()=>show('Volume')}/>}
            {ios&&['audio','video'].includes(kind)&&<>
              <Tap id="captions" label="Sous-titres" run={()=>show('Sous-titres')}/>
              <Tap id="cut" label="Dérush" run={()=>show('Dérush')}/>
              <Tap id="mic" label="Voix" run={()=>show('Voix et bruit')}/>
            </>}
            {kind==='video'&&<Tap id="unlink" label="Séparer le son" run={()=>commit(()=>edit.extractAudio(c))}/>}
            {ios&&['video','image'].includes(kind)&&<>
              <Tap id="sliders" label="Ajuster" run={()=>show('Ajuster')}/>
              <Tap id="hd" label="Qualité" run={()=>show('Qualité')}/>
              <Tap id="diamond" label="Image clé" disabled={!edit.isActive(c,s.time)} run={()=>commit(()=>toggleKey(c,s.time),true)}/>
              <Tap id="mask" label="Masque" run={()=>show('Masque')}/>
              <Tap id="blend" label="Fusion" run={()=>show('Fusion')}/>
            </>}
            {['video','audio'].includes(kind)&&<Tap id="speed" label="Vitesse" run={()=>show('Vitesse')}/>}
            {kind!=='audio'&&<Tap id="scale" label="Échelle" run={()=>show('Échelle')}/>}
            {!s.clips.some((x:any)=>x.linkId)&&<>
              <Tap id="earlier" label="Avancer" run={()=>move(-1)}/><Tap id="later" label="Reculer" run={()=>move(1)}/>
            </>}
            <Tap id="copy" label="Dupliquer" run={()=>commit(()=>edit.pasteClip(c,edit.clipEnd(c)))}/>
          </>}
          {!s.soundSel&&<Tap id="trash" label="Supprimer" run={()=>commit(edit.deleteSelected)}/>}
        </>}
      </ScrollView></View></Animated.View>
    </>}
    <Sheet progress={progress} height={sheetHeight} open={!!panel}>
      {!!panel&&
        <View style={{flex:1,gap:10}}>
          <View style={{alignSelf:'center',height:4,width:38,borderRadius:4,backgroundColor:'#494953'}}/>
          <View style={css.row}>
            {panel==='Remplir le modèle'&&<Tap id="back" access="Modèles" run={()=>show('Modèles')}/>}
            <Text numberOfLines={1} style={[css.h,{flex:1}]}>{editing?item.name:panel}</Text>
            <Tap id="close" access="Fermer" run={()=>panelTo('')}/>
          </View>
          {['Modifier le texte','Nouveau projet','Nom du projet'].includes(panel)&&<TextInput value={draft} style={css.input} onChangeText={setDraft} placeholder="Écrire ici…" placeholderTextColor="#a1a1b3" autoFocus/>}
          {panel==='Médias'||panel==='Remplir le modèle'?<MediaGrid key={panel} model={panel==='Médias'?null:model}
            add={(items:any[])=>panel==='Médias'?addExisting(items):run('Assemblage des calques…',async()=>{await montage(model,items);commit(()=>{})})}
            files={importSound} photos={(items:any[])=>run('Choisis les médias',()=>pick(false,panel==='Médias'?undefined:model,undefined,items))}/>:
          panel==='Son'||panel==='Audio'?<SoundBrowser audio={panel==='Audio'} add={choose} files={importSound} voice={ios?()=>run('Micro',voice):undefined}/>:
          panel==='Polices'?<FontBrowser clip={c} onPick={(font:string)=>commit(()=>{c.style={...c.style,font}},true)}/>:
          editing?<ElementEditor key={c.id} item={item} clip={custom.clip} original={c} time={time} initialTab={custom.tab}
            replay={replayElement} apply={applyAdjust} onChange={(clip:any,before=false)=>customize((d:any)=>d&&d.clip.id===clip.id?{...d,clip,before}:d)}/>:
          adjusting?<Adjust key={panel+c.id} panel={panel} clip={c} ready={!!plan?.raw} apply={applyAdjust} preview={preview}/>:
          library[panel]?<Gallery clip={activeVisual} time={time} ratio={ratio} key={panel} title={panel} choose={choose} media={visualMedia} current={panel==='Filtres'?activeVisual?.filter?.id:activeVisual?.motion?.id}>
            {panel==='Texte'&&<Button label="＋ Ajouter du texte" primary run={()=>show('Modifier le texte')}/>}
            {panel==='Sous-titres'&&<>
              {ios&&<View style={css.row}><Button label="Automatique" active={auto} run={()=>automatic(true)}/><Button label="SRT / WebVTT" active={!auto} run={()=>automatic(false)}/></View>}
              <Text style={css.muted}>{auto?'Choisis un style pour transcrire la voix sur cet appareil. Premier téléchargement de 78 Mo.':'Choisis un style puis importe un fichier SRT ou WebVTT.'}</Text></>}
            {['Filtres','Effets +'].includes(panel)&&<Button label="Aucun" run={()=>choose({})}/>}
          </Gallery>:
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={css.wrap}>
            {(panel==='Nom du projet'||panel==='Nouveau projet')&&<Button primary label={project?'Enregistrer':'Créer'} disabled={!draft.trim()} run={()=>run('Enregistrement',async()=>{
              if(!project){activate();s.aspect=format}
              const p={id:project?.id||edit.newId('p'),name:draft.trim()}
              await save(p);open(p)
            })}/>}
            {panel==='Modifier le texte'&&<Button primary label="Valider" disabled={!draft.trim()} run={()=>kind==='text'?commit(()=>edit.setClipText(c,draft),true):commit(()=>edit.addText(draft,{size:70,color:'#ffffff',bold:true}))}/>}
            {panel==='Format'&&choices(formats,v=>commit(()=>{s.aspect=v},true),s.aspect)}
            {panel==='Réglages'&&<><Button label="Format du projet" run={()=>show('Format')}/><Button label="Piste vidéo ＋" run={()=>commit(()=>edit.addTrack('video'))}/><Button label="Piste audio ＋" run={()=>commit(()=>edit.addTrack('audio'))}/></>}
            {panel==='Bordures'&&<>
              <Text style={[css.name,{width:'100%'}]}>Couleur des séparations du modèle</Text>
              {Object.entries({Blanc:'#ffffff',Noir:'#000000',Crème:'#fff5da',Or:'#ffda52',Rose:'#ff668a',Menthe:'#72e3c1',Bleu:'#427dff'}).map(([name,bc])=>
                <Pressable key={bc} accessibilityRole="button" accessibilityLabel={name} onPress={()=>commit(()=>{
                  for(const layer of frames)layer.frame={...layer.frame,bc}
                },true)} style={{alignItems:'center',gap:7,minWidth:56}}>
                  <View style={{width:45,height:45,borderRadius:24,borderColor:'#ffffff44',borderWidth:1,backgroundColor:bc}}/>
                  <Text style={css.muted}>{name}</Text>
                </Pressable>)}
            </>}
            {panel==='Style'&&<>
              <Button label="Polices" run={()=>show('Polices')}/>
              {['#ffffff','#ffda52','#ff496e','#75eaca','#000000'].map(color=><Pressable accessibilityLabel={color} key={color} style={{width:44,height:44,borderRadius:22,backgroundColor:color}} onPress={()=>commit(()=>{c.style={...c.style,color}},true)}/>)}
              {choices(['Haut','Centre','Bas'],(_,i)=>commit(()=>{c.y=(i-1)*.32},true))}
              {choices(['Petit','Moyen','Grand'],(_,i)=>commit(()=>{c.style={...c.style,size:[42,70,102][i]}},true))}
            </>}
            {panel==='Animer'&&choices(['Aucune','Fondu','Zoom avant','Zoom arrière','Rebond','Gauche','Droite','Haut','Bas','Rotation'],(_,i)=>{
              commit(()=>{c.animIn={type:['none','fade','zoomIn','zoomOut','pop','slideLeft','slideRight','slideUp','slideDown','spin'][i],dur:.55}},true)
              transport(c.start,true)
            })}
            {panel==='Dérush'&&<>
              <Text style={css.muted}>Détection locale de la parole avec Silero. Vérifie le résumé avant de retirer les silences.</Text>
              {(['Souple','Auto','Dynamique'] as const).map(mode=><Button label={mode} key={mode} run={()=>run('Analyse de la voix',async()=>{
                const result=await speechRanges(c,mode)
                Alert.alert('Dérush · '+mode,result.count+' passages · '+result.seconds.toFixed(1)+' s à retirer',[
                  {text:'Annuler',style:'cancel'},{text:'Appliquer',onPress:()=>commit(()=>edit.replaceWithRanges(c,result.ranges))}
                ])
              })}/>)}
            </>}
            {panel==='Volume'&&(ios?<SoundLevels clip={c} length={edit.clipEnd(c)-c.start} apply={(volume:number,fadeIn:number,fadeOut:number)=>commit(()=>{
              edit.setClipVolume(c,volume)
              c.fadeIn=fadeIn;c.fadeOut=fadeOut
            },true)}/>:choices(['0 %','25 %','50 %','75 %','100 %'],(_,i)=>commit(()=>edit.setClipVolume(c,i/4),true),c.volume*100+' %'))}
            {panel==='Masque'&&choices(Object.values(MASKS),(_,i)=>commit(()=>{c.mask=Object.keys(MASKS)[i]},true))}
            {panel==='Fusion'&&choices(Object.values(BLENDS),(_,i)=>commit(()=>{c.blend=Object.keys(BLENDS)[i]},true))}
            {panel==='Transition'&&transitions.map(({type,label,dur})=>
              <Button key={type} label={label} active={(c.trans?.type||'none')===type} run={()=>{
                commit(()=>{c.trans=type==='none'?null:{type,dur}},true)
                const start=adjacentBlock(s,c)?.block.start??c.start
                transport(Math.max(0,start-dur-.25),true)
              }}/>)}
            {panel==='Exporter'&&project&&<>
              <Button label="Projet .motionlab" run={()=>run('Création de la copie',async()=>shareAsync(await archive(project)))}/>
              {!warnings&&plan?.raw&&(ios?<ExportOptions start={exportFile} duration={len} sourceFps={plan.fps}/>:
                [720,1080].map(short=><Button primary key={short} label={'MP4 · '+short+'p'} run={()=>exportFile({short})}/>))}
              {plan?.approximate&&<Text style={css.muted}>Certains effets de texture sont simplifiés sur Android.</Text>}
              {!!warnings&&<Text style={css.muted}>Pour conserver ces effets, exporte ce projet depuis l’éditeur actuel. {warnings}</Text>}
            </>}
          </ScrollView>}
        </View>}
    </Sheet>
    {recording&&<View style={[StyleSheet.absoluteFill,css.stage,{backgroundColor:'#111119ed',gap:20}]}><Icon id="mic" size={40} color="#ff617a"/><Text style={css.h}>Enregistrement en cours</Text><Button label="Arrêter et ajouter" primary run={()=>run('Ajout de la voix',voice)}/></View>}
    {busy==='Export natif en cours…'||output?<Exporting preparation={preparation} encoding={encoding} cover={picture(visualMedia)||picture(s.media.find((m:any)=>!m.gen&&m.type!=='audio'))} done={!!output} cancel={()=>{abort.current=true;engine.cancel()}} close={()=>resultTo('')} share={()=>shareAsync(output,{mimeType:'video/mp4'}).catch(fail)}/>:!!busy&&<View style={[StyleSheet.absoluteFill,css.stage,{backgroundColor:'#101016ed',gap:12}]}><ActivityIndicator color={gold}/><Text style={css.name}>{busy}</Text>{cancelPick&&<Button label="Annuler" run={cancelPick}/>}</View>}
  </View>
}
const css=StyleSheet.create({
  screen:{flex:1,backgroundColor:'#131319',paddingHorizontal:9,gap:9},
  row:{flexDirection:'row',alignItems:'center',gap:7,paddingVertical:3},
  wrap:{flexDirection:'row',gap:9,flexWrap:'wrap'},
  stage:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#1a1a22',borderRadius:17,overflow:'hidden'},
  time:{fontVariant:['tabular-nums']},
  play:{backgroundColor:gold,height:52,width:52,alignItems:'center',justifyContent:'center',borderRadius:26},
  brand:{color:'white',fontSize:32,fontWeight:'900',letterSpacing:-1.6},
  h:{color:'white',fontSize:21,fontWeight:'700'},name:{color:'white',fontWeight:'700',fontSize:15},muted:{color:'#aaaabd',fontSize:13},
  card:{padding:14,gap:12,borderRadius:22,backgroundColor:'#1d1d28'},
  input:{backgroundColor:'#111117',borderRadius:14,fontSize:17,color:'white',padding:14},
  sheet:{position:'absolute',bottom:0,left:-9,right:-9,backgroundColor:'#1c1c25',paddingHorizontal:14,paddingTop:8,paddingBottom:8,borderCurve:'continuous',borderTopLeftRadius:26,borderTopRightRadius:26}
})
