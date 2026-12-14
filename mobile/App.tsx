import React,{useEffect,useState,useMemo,useRef,useCallback} from 'react'
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context'
import {View,Text,ScrollView,TextInput,StatusBar,Pressable,Alert,Platform,StyleSheet,ActivityIndicator,Modal,FlatList,AppState,Image} from 'react-native'
import {requireNativeViewManager} from 'expo-modules-core'
import * as Pick from 'expo-image-picker'
import * as Docs from 'expo-document-picker'
import {File,Paths} from 'expo-file-system'
import {shareAsync} from 'expo-sharing'
import {captions,speechRanges} from './speech'
import {setAudioModeAsync,useAudioRecorder,RecordingPresets,requestRecordingPermissionsAsync} from 'expo-audio'
import {Manipulate,Exporting} from './preview'
import {Home,Icon,Tap,Gallery,tools,library} from './ui'
import {materialize,montage} from './graphics'
import {projectAction} from './projects'
import {Asset} from 'expo-asset'
import {sounds,fonts} from './generated/library'
import {Timeline,Button,gold,clock} from './timeline'
import {s,projects,load,save,readArchive,archive,activate,Project,importAsset,root,engine} from './projects'
import {formats,aspect,buildPlan,transitionOptions,parseCaptions} from './model.mjs'
import * as edit from '../src/state.js'
import {MASKS,BLENDS,toggleKey,setKeyed} from '../src/effects.js'
import {adjacentBlock} from '../src/cut.js'
import {insertionPlan} from '../src/reorder.js'
import {musicIndex} from '../src/music.js'

const Monitor=requireNativeViewManager<any>('MotionEngine')
const ios=Platform.OS==='ios'
const songs=musicIndex(require('../src/freepd.json'))
const transitions=transitionOptions(Platform.OS)
const fail=(e:any)=>Alert.alert('MotionLab',e?.message||String(e))
export default function App(){
  return <SafeAreaProvider><StatusBar barStyle="light-content"/><SafeAreaView style={css.screen}><Studio/></SafeAreaView></SafeAreaProvider>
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
  const [panel,panelTo]=useState('')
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
    transport()
    panelTo('')
    setBusy(label)
    try{await fn()}catch(e){fail(e)}finally{setBusy('')}
  }
  function show(name:string,text=''){
    transport()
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
      if(live)setPlan({raw,length:data.length,warnings:data.warnings,approximate:data.visual.some((x:any)=>x.approximate)})
    }
    prepare().catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)wait(false)})
    return ()=>{live=false}
  },[project,revision])
  async function importProject(){
    const result=await Docs.getDocumentAsync({copyToCacheDirectory:true})
    if(!result.canceled)open(await readArchive(new File(result.assets[0].uri)))
  }
  async function pick(audio=false,layout?:any,initial?:Project){
    const assets=audio?await Docs.getDocumentAsync({type:'audio/*',multiple:true,copyToCacheDirectory:true}):
      await Pick.launchImageLibraryAsync({mediaTypes:['images','videos'],allowsMultipleSelection:true,orderedSelection:true,quality:1,videoExportPreset:Pick.VideoExportPreset.Passthrough})
    if(assets.canceled)return
    if(layout&&assets.assets.length!==layout.slots)throw Error('Sélectionne exactement '+layout.slots+' photos ou vidéos.')
    const media:Awaited<ReturnType<typeof importAsset>>[]=[]
    for(const a of assets.assets)media.push(await importAsset(a,audio?'audio':'type' in a&&a.type==='video'?'video':'image'))
    if(initial){
      activate();s.aspect=format;s.media.push(...media)
      edit.appendClips(media.map(m=>m.id));s.selectedId=null
      await save(initial);open(initial)
    }else if(layout){await montage(layout,media);commit(()=>{})}
    else insert(media)
  }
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
    if(panel==='Modèles')return run('Création du modèle',()=>pick(false,a))
    if(panel==='Bruitages')return run('Ajout du bruitage',async()=>{
      const asset=await Asset.fromModule((sounds as any)[a.id]).downloadAsync()
      insert([await importAsset({uri:asset.localUri,name:a.title+'.mp3',mimeType:'audio/mpeg'},'audio')])
    })
    if(panel==='Sous-titres')return run('Import SRT ou VTT',async()=>{
      let segments
      if(auto)segments=await captions(sources(),setBusy)
      else{
        const picked=await Docs.getDocumentAsync({copyToCacheDirectory:true})
        if(picked.canceled)return
        segments=parseCaptions(await new File(picked.assets[0].uri).text())
      }
      const apply=()=>commit(()=>edit.setCaptions(segments,a.style))
      if(s.clips.some((x:any)=>x.caption))Alert.alert('Remplacer les sous-titres existants ?',undefined,[{text:'Annuler'},{text:'Remplacer',onPress:apply}])
      else apply()
    })
    if(panel==='Texte'||panel==='Éléments')return commit(()=>edit.addText(a.text??a.name,a.style,{...a.clip}))
    const target=c||s.clips.find((x:any)=>edit.isActive(x,s.time)&&['video','image'].includes(edit.clipType(x)))
    if(!target)return Alert.alert('Place la tête de lecture sur une vidéo ou une photo.')
    commit(()=>{
      if(panel==='Filtres')target.filter=a.id?{id:a.id,amount:100}:null
      else target.motion=a.id?{id:a.id,amount:1,rate:1}:null
      s.selectedId=target.id
    },true)
  }
  const ratio=aspect(s.aspect)
  const w=Math.min(area.width,area.height*ratio)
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
  const canCut=c&&time>c.start+.05&&time<edit.clipEnd(c)-.05
  const choices=(items:string[],fn:(v:string,i:number)=>void,current?:string)=>items.map((v,i)=>
    <Button key={v} label={v} active={current===v} run={()=>fn(v,i)}/>)
  return <>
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
      <View style={css.stage} onLayout={e=>size(e.nativeEvent.layout)}>
        {waiting?<><ActivityIndicator color={gold}/><Text style={css.muted}>Préparation de l’aperçu…</Text></>:plan?.raw&&w>0?<Monitor style={{width:w,height:w/ratio}} plan={plan.raw} command={command}
          onTick={({nativeEvent:e}:any)=>{if(!s.playing)return;if(e.ended)transport(Math.max(0,len-.001));else if(Number.isFinite(e.time)){s.time=e.time;tick(e.time)}}}
          onFailure={({nativeEvent:e}:any)=>{transport();setError(e.message)}}/>:
          <Button primary label="＋  Médias" run={()=>run('Import des médias',()=>pick())}/>}
        {plan?.raw&&c&&!c.linkId&&!s.soundSel&&kind!=='audio'&&edit.isActive(c,time)&&<Manipulate key={c.id} clip={c} width={w} height={w/ratio} commit={commit} pause={()=>transport()}/>}
      </View>
      {!!warnings&&<Text numberOfLines={2} style={{color:gold,fontSize:12}} onPress={()=>Alert.alert('Aperçu limité',warnings)}>Aperçu limité · {warnings}</Text>}
      <View style={[css.row,{justifyContent:'space-between'}]}>
        <View><Text style={css.name}>{clock(time)}</Text><Text style={css.muted}>{clock(len)}</Text></View>
        <Tap id="start" access="Début" run={()=>transport(0)}/>
        <Pressable accessibilityRole="button" accessibilityLabel={playing?'Pause':'Lecture'} style={css.play} disabled={!plan?.raw||!!error||waiting} onPress={()=>transport(time>=len-.02?0:time,!playing)}>
          <Icon id={playing?"pause":"play"} color="#17171c"/>
        </Pressable>
        {[-1,1].map(d=><Button key={d} label={d<0?'−':'＋'} access={d<0?'Dézoomer':'Zoomer'} run={()=>{s.pps=Math.max(14,Math.min(240,s.pps*1.35**d));mark(n=>n+1)}}/>)}
      </View>
      <Timeline commit={commit} join={join} sound={sound} zoom={(x:number)=>{s.pps=Math.max(14,Math.min(240,x));mark(n=>n+1)}} time={time} length={len} playing={playing} version={revision+':'+selection} select={select} seek={(t:number)=>transport(t)} add={()=>show('Médias')}/>
      <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={css.row}>
        {!c?tools.map(([id,label])=><Tap key={id} id={id} label={label} run={()=>show(label)}/>):<>
          <Button label="←" access="Outils" run={()=>select(null)}/>
          {s.soundSel===c.id?<><Tap id="audio" label="Volume" run={()=>show('Volume')}/><Tap id="unlink" label="Séparer le son" run={()=>commit(()=>{s.soundSel=null;edit.extractAudio(c)})}/><Tap id="vol-off" label={c.volume?'Muet':'Rétablir'} run={()=>commit(()=>edit.setClipVolume(c,c.volume?0:1),true)}/></>:c.linkId?<>{adjacentBlock(s,c)&&<Button label="Transition" run={()=>show('Transition')}/>}<Button label="Délier" run={()=>commit(edit.unlinkSelected)}/></>:<>
            {kind==='text'&&<Button label="Modifier" run={()=>show('Modifier le texte',c.text)}/>}
            {['image','video'].includes(kind)&&<><Tap id="filter" label="Filtres" run={()=>show('Filtres')}/><Tap id="fx" label="Effets +" run={()=>show('Effets +')}/></>}
            {kind==='text'&&<Button label="Style" run={()=>show('Style')}/>}
            {kind!=='audio'&&<Button label="Animer" run={()=>show('Animer')}/>}
            {['image','video'].includes(kind)&&<Button label="Couleur" run={()=>show('Couleur')}/>}
            <Button label="Couper" icon="✂" disabled={!canCut} run={()=>commit(edit.splitSelected)}/>
            <Button label="Garder la fin" disabled={!canCut} run={()=>trim(true)}/>
            <Button label="Garder le début" disabled={!canCut} run={()=>trim(false)}/>
            {kind!=='audio'&&adjacentBlock(s,c)&&<Button label="Transition" run={()=>show('Transition')}/>}
            {['audio','video'].includes(kind)&&<Button label="Volume" run={()=>show('Volume')}/>}
            {ios&&['audio','video'].includes(kind)&&<>
              <Tap id="captions" label="Sous-titres" run={()=>show('Sous-titres')}/>
              <Tap id="cut" label="Dérush" run={()=>show('Dérush')}/>
              <Tap id="mic" label="Voix" run={()=>show('Voix et bruit')}/>
            </>}
            {kind==='video'&&<Button label="Séparer le son" run={()=>commit(()=>edit.extractAudio(c))}/>}
            {ios&&['video','image'].includes(kind)&&<>
              <Tap id="sliders" label="Ajuster" run={()=>show('Ajuster')}/>
              <Tap id="hd" label="Qualité" run={()=>show('Qualité')}/>
              <Tap id="diamond" label="Image clé" disabled={!edit.isActive(c,s.time)} run={()=>commit(()=>toggleKey(c,s.time),true)}/>
              <Button label="Masque" run={()=>show('Masque')}/>
              <Button label="Fusion" run={()=>show('Fusion')}/>
            </>}
            {['video','audio'].includes(kind)&&<Button label="Vitesse" run={()=>show('Vitesse')}/>}
            {kind!=='audio'&&<Button label="Échelle" run={()=>show('Échelle')}/>}
            {!s.clips.some((x:any)=>x.linkId)&&<>
              <Button label="Avancer" run={()=>move(-1)}/><Button label="Reculer" run={()=>move(1)}/>
            </>}
            <Button label="Dupliquer" run={()=>commit(()=>edit.pasteClip(c,edit.clipEnd(c)))}/>
          </>}
          {!s.soundSel&&<Button label="Supprimer" run={()=>commit(edit.deleteSelected)}/>}
        </>}
      </ScrollView></View>
    </>}
    <Modal transparent animationType="slide" visible={!!panel} onRequestClose={()=>panelTo('')}>
      <View style={{flex:1,justifyContent:'flex-end'}}>
        <Pressable style={[StyleSheet.absoluteFill,{backgroundColor:'#0007'}]} onPress={()=>panelTo('')}/>
        <View style={css.sheet}>
          <View style={css.row}><Text style={[css.h,{flex:1}]}>{panel}</Text><Button label="×" access="Fermer" run={()=>panelTo('')}/></View>
          {['Modifier le texte','Nouveau projet','Nom du projet','Musique'].includes(panel)&&<TextInput value={draft} style={css.input} onChangeText={setDraft} placeholder={panel==='Musique'?'Titre ou genre…':'Écrire ici…'} placeholderTextColor="#a1a1b3" autoFocus={panel!=='Musique'}/>}
          {library[panel]?<Gallery key={panel} title={panel} choose={choose}>
            {panel==='Texte'&&<Button label="＋ Ajouter du texte" primary run={()=>show('Modifier le texte')}/>}
            {panel==='Sous-titres'&&<>
              {ios&&<View style={css.row}><Button label="Automatique" active={auto} run={()=>automatic(true)}/><Button label="SRT / WebVTT" active={!auto} run={()=>automatic(false)}/></View>}
              <Text style={css.muted}>{auto?'Choisis un style pour transcrire la voix sur cet appareil. Premier téléchargement de 78 Mo.':'Choisis un style puis importe un fichier SRT ou WebVTT.'}</Text></>}
            {['Filtres','Effets +'].includes(panel)&&<Button label="Aucun" run={()=>choose({})}/>}
          </Gallery>:panel==='Musique'?<FlatList data={songs.filter((a:any)=>(a.title+' '+a.group).toLowerCase().includes(draft.toLowerCase()))} keyExtractor={(a:any)=>a.id} renderItem={({item}:any)=><Button label={'＋  '+item.title+' · '+item.group} run={()=>run('Téléchargement',()=>music(item))}/>}/>:
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={css.wrap}>
            {(panel==='Nom du projet'||panel==='Nouveau projet')&&<Button primary label={project?'Enregistrer':'Créer'} disabled={!draft.trim()} run={()=>run('Enregistrement',async()=>{
              if(!project){activate();s.aspect=format}
              const p={id:project?.id||edit.newId('p'),name:draft.trim()}
              await save(p);open(p)
            })}/>}
            {panel==='Modifier le texte'&&<Button primary label="Valider" disabled={!draft.trim()} run={()=>kind==='text'?commit(()=>edit.setClipText(c,draft),true):commit(()=>edit.addText(draft,{size:70,color:'#ffffff',bold:true}))}/>}
            {panel==='Médias'&&<>
              <Button primary label="Importer des vidéos et photos" run={()=>run('Import des médias',()=>pick())}/>
              {s.media.map((m:any)=><Button key={m.id} label={'＋ '+m.name} run={()=>commit(()=>edit.appendClips([m.id]))}/>)}
            </>}
            {panel==='Format'&&choices(formats,v=>commit(()=>{s.aspect=v},true),s.aspect)}
            {panel==='Son'&&<><Button label="Musique" run={()=>show('Musique')}/><Button label="Bruitages" run={()=>show('Bruitages')}/></>}
            {panel==='Audio'&&<>
              {ios&&<Button label="Enregistrer une voix off" run={()=>run('Micro',voice)}/>}<Button label="Importer un fichier audio" run={()=>run('Import audio',()=>pick(true))}/><Button label="Musique" run={()=>show('Musique')}/></>}
            {panel==='Réglages'&&<><Button label="Format du projet" run={()=>show('Format')}/><Button label="Piste vidéo ＋" run={()=>commit(()=>edit.addTrack('video'))}/><Button label="Piste audio ＋" run={()=>commit(()=>edit.addTrack('audio'))}/></>}
            {panel==='Polices'&&choices(Object.keys(fonts),v=>commit(()=>{c.style={...c.style,font:v}},true),c?.style?.font)}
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
            {panel==='Couleur'&&choices(['Original','Lumière','Contraste','Vif','Noir et blanc','Mat','Doux'],(_,i)=>commit(()=>{
              c.color=[{},{brightness:15},{contrast:22},{saturation:32,contrast:10},{saturation:-100,contrast:18},{contrast:-14,saturation:-25},{brightness:8,contrast:-12}][i]
            },true))}
            {panel==='Dérush'&&<>
              <Text style={css.muted}>Détection locale de la parole avec Silero. Vérifie le résumé avant de retirer les silences.</Text>
              {(['Souple','Auto','Dynamique'] as const).map(mode=><Button label={mode} key={mode} run={()=>run('Analyse de la voix',async()=>{
                const result=await speechRanges(c,mode)
                Alert.alert('Dérush · '+mode,result.count+' passages · '+result.seconds.toFixed(1)+' s à retirer',[
                  {text:'Annuler',style:'cancel'},{text:'Appliquer',onPress:()=>commit(()=>edit.replaceWithRanges(c,result.ranges))}
                ])
              })}/>)}
            </>}
            {panel==='Voix et bruit'&&<>
              <Text style={css.muted}>Réduction du bruit</Text>
              {choices(['0 %','25 %','50 %','75 %','100 %'],(_,i)=>commit(()=>{c.denoise=i/4},true),(c.denoise||0)*100+' %')}
              <Button label="Isoler la voix" active={c.isolate} run={()=>commit(()=>{c.isolate=!c.isolate},true)}/>
              <Button label="Améliorer la voix" active={c.enhance} run={()=>commit(()=>{c.enhance=!c.enhance},true)}/>
            </>}
            {panel==='Volume'&&choices(['0 %','25 %','50 %','75 %','100 %'],(_,i)=>commit(()=>edit.setClipVolume(c,i/4),true),c.volume*100+' %')}
            {panel==='Ajuster'&&<>
              <Button label="Remplir" active={c.fit==='cover'} run={()=>commit(()=>{c.fit=c.fit==='cover'?'contain':'cover'},true)}/>
              <Button label="Fond flou" active={c.bgFill==='blur'} run={()=>commit(()=>{c.bgFill=c.bgFill==='blur'?null:'blur'},true)}/>
              <Button label="Miroir" active={c.flip} run={()=>commit(()=>{c.flip=!c.flip},true)}/>
              <Button label="Rotation 90°" run={()=>commit(()=>setKeyed(c,'rot',((c.rot||0)+90)%360,s.time),true)}/>
              {Object.entries({brightness:'Luminosité',contrast:'Contraste',saturation:'Saturation',temperature:'Température',sharpen:'Netteté',vignette:'Vignettage',grain:'Grain'}).map(([k,v])=><View key={k} style={{width:'100%',gap:6}}>
                <Text style={css.name}>{v}</Text><ScrollView horizontal contentContainerStyle={css.row}>{choices((['sharpen','grain','vignette'].includes(k)?[0,10,20,30,40,60,80,100]:[-60,-30,-15,0,15,30,60]).map(String),n=>commit(()=>{c.color={...c.color,[k]:+n}},true),String(c.color?.[k]||0))}</ScrollView>
              </View>)}
            </>}
            {panel==='Masque'&&choices(Object.values(MASKS),(_,i)=>commit(()=>{c.mask=Object.keys(MASKS)[i]},true))}
            {panel==='Fusion'&&choices(Object.values(BLENDS),(_,i)=>commit(()=>{c.blend=Object.keys(BLENDS)[i]},true))}
            {panel==='Qualité'&&<>
              <Text style={css.name}>Améliorer les détails</Text>
              {choices(['0 %','25 %','50 %','75 %','100 %'],(_,i)=>commit(()=>{c.quality={...c.quality,enhance:i*25}},true))}
              <Text style={css.name}>Réduire le bruit de l’image</Text>
              {choices(['0','25','50','75','100'],(_,i)=>commit(()=>{c.quality={...c.quality,denoise:i*25}},true))}
            </>}
            {panel==='Vitesse'&&choices(['0.25','0.5','0.75','1','1.25','1.5','2','3','4'],v=>commit(()=>{
              const end=edit.clipEnd(c),sound:any=edit.syncedSound(c)
              c.speed=Number(v)
              if(sound)sound.speed=c.speed
              for(const x of s.clips)if(x.track===c.track&&x.start>=end-.001&&x!==c)x.start+=edit.clipEnd(c)-end
              s.time=c.start
            },true),String(c.speed))}
            {panel==='Échelle'&&choices(['50 %','75 %','100 %','125 %','150 %','200 %'],v=>commit(()=>{setKeyed(c,'scale',parseInt(v)/100,s.time)},true),c.scale*100+' %')}
            {panel==='Transition'&&transitions.map(({type,label,dur})=>
              <Button key={type} label={label} active={(c.trans?.type||'none')===type} run={()=>{
                commit(()=>{c.trans=type==='none'?null:{type,dur}},true)
                const start=adjacentBlock(s,c)?.block.start??c.start
                transport(Math.max(0,start-dur-.25),true)
              }}/>)}
            {panel==='Exporter'&&project&&<>
              <Button label="Projet .motionlab" run={()=>run('Création de la copie',async()=>shareAsync(await archive(project)))}/>
              {!warnings&&plan?.raw&&[720,1080].map(short=><Button primary key={short} label={'MP4 · '+short+'p'} run={()=>run('Export natif en cours…',async()=>{
                abort.current=false
                const raw=await materialize(buildPlan(s,Platform.OS,short),s.clips,()=>!abort.current)
                if(!raw||abort.current)return
                try{const uri=await engine.render(raw);if(!abort.current)resultTo(uri)}
                catch(e){if(!abort.current)throw e}
              })}/>)}
              {plan?.approximate&&<Text style={css.muted}>Certains effets de texture sont simplifiés sur Android.</Text>}
              {!!warnings&&<Text style={css.muted}>Pour conserver ces effets, exporte ce projet depuis l’éditeur actuel. {warnings}</Text>}
            </>}
          </ScrollView>}
        </View>
      </View>
    </Modal>
    {recording&&<View style={[StyleSheet.absoluteFill,css.stage,{backgroundColor:'#111119ed',gap:20}]}><Icon id="mic" size={40} color="#ff617a"/><Text style={css.h}>Enregistrement en cours</Text><Button label="Arrêter et ajouter" primary run={()=>run('Ajout de la voix',voice)}/></View>}
    {busy==='Export natif en cours…'||output?<Exporting cover={s.media.find((m:any)=>m.thumb)?.thumb} done={!!output} cancel={()=>{abort.current=true;engine.cancel()}} close={()=>resultTo('')} share={()=>shareAsync(output,{mimeType:'video/mp4'}).catch(fail)}/>:!!busy&&<View style={[StyleSheet.absoluteFill,css.stage,{backgroundColor:'#101016ed',gap:12}]}><ActivityIndicator color={gold}/><Text style={css.name}>{busy}</Text></View>}
  </>
}
const css=StyleSheet.create({
  screen:{flex:1,backgroundColor:'#131319',paddingHorizontal:9,gap:9},
  row:{flexDirection:'row',alignItems:'center',gap:7,paddingVertical:3},
  wrap:{flexDirection:'row',gap:9,flexWrap:'wrap'},
  stage:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#1a1a22',borderRadius:17,overflow:'hidden'},
  play:{backgroundColor:gold,height:52,width:52,alignItems:'center',justifyContent:'center',borderRadius:26},
  brand:{color:'white',fontSize:32,fontWeight:'900',letterSpacing:-1.6},
  h:{color:'white',fontSize:21,fontWeight:'700'},name:{color:'white',fontWeight:'700',fontSize:15},muted:{color:'#aaaabd',fontSize:13},
  card:{padding:14,gap:12,borderRadius:22,backgroundColor:'#1d1d28'},
  input:{backgroundColor:'#111117',borderRadius:14,fontSize:17,color:'white',padding:14},
  sheet:{height:'60%',backgroundColor:'#1c1c25',padding:18,gap:12,paddingBottom:36,borderCurve:'continuous',borderTopLeftRadius:26,borderTopRightRadius:26}
})
