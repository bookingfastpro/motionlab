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
import {editorSheet,visualAt} from './controls.mjs'
import {Intro} from './intro'
import {Adjust} from './adjust'
import {AIControls,Narrate} from './intelligence'
import {retimeEdits} from './smart.mjs'
import {toggleClipSounds,clipSoundsMuted} from './edit.mjs'
import {VisualEditor,visualPanels} from './visualEditor'
import {TitleEditor,ModelTitles} from './titleEditor'
import {acceptModel} from './lanes.mjs'
import {copyCaptionSettings,previewSpan} from './styling.mjs'
import {ElementEditor,ElementLayer} from './elementEditor'
import {elementItem} from './elementOptions.mjs'
import {OpeningFrame,ScrubValue,Manipulate,Exporting,ExportOptions,SoundLevels} from './preview'
import {Home,Icon,Tap,Gallery,AutoDemo,tools,library} from './ui'
import {materialize,montage,clearOverlays,onProxyReady,proxiesPending,trimProxies} from './graphics'
import {overlayCache} from './textures.mjs'
import {projectAction} from './projects'
import {Asset} from 'expo-asset'
import {sounds} from './generated/library'
import {Timeline,Button,gold,clock} from './timeline'
import {s,projects,load,save,readArchive,archive,activate,Project,importAsset,root,engine} from './projects'
import {formats,aspect,buildPlan,parseCaptions} from './model.mjs'
import * as edit from '../src/state.js'
import {toggleKey,keyNav,propsAt,canSmoothPositions,smoothPositions} from '../src/effects.js'
import {adjacentBlock} from '../src/cut.js'
import {insertionPlan} from '../src/reorder.js'
import {SoundBrowser,MediaGrid,picture} from './library'
import {DesignStudio} from './designStudio'
import {Guard} from './safety'
import {playhead,command,usePlayhead,useCommand} from './playhead'
import {listDesigns,deleteDesign,newDesignId} from './designStore'
import {createDesign} from '../src/design/model.js'
import {SPEED_CURVES,curveSamples,applySpeedCurve,removeSpeedCurve,speedCurveOf,insertFreeze,sourceTimeAt,toggleMarker,nextMarker} from '../src/capcut.js'
import {SvgXml} from 'react-native-svg'
import {copyLook,pasteLook,canPasteLook,lookTargets,canSetDuration,setDurations} from '../src/clipLook.js'
import {ToolMenu,DurationPanel,BeatPanel,type Section,type Tool} from './toolMenu'
import {songBeats} from './speech'

const NativeMonitor=requireNativeViewManager<any>('MotionEngine')
// Les ordres de lecture passent directement au lecteur, sans redessiner l'éditeur.
function Monitor(props:any){return <NativeMonitor {...props} command={useCommand()}/>}
function LiveClock(props:any){return <Text {...props}>{clock(usePlayhead())}</Text>}
const ios=Platform.OS==='ios'


// Attendre que l'app soit revenue à l'écran depuis un court instant.
async function foreground(){
  do{await new Promise<void>(resolve=>setTimeout(resolve,700))}while(AppState.currentState!=='active')
}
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
    <KeyboardAvoidingView behavior={ios?'padding':undefined} style={{flex:1}}><AutoDemo.Provider value={!reduced&&open}>{open?children:last.current}</AutoDemo.Provider></KeyboardAvoidingView>
  </Animated.View>
}
function Studio(){
  const recorder=useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const [recording,record]=useState(false)
  const [auto,automatic]=useState(ios)
  const [last,remember]=useState<Project|null>(null)
  const [project,setProject]=useState<Project|null>(null)
  const [list,setList]=useState<any[]>([])
  // mode Image : designs enregistrés et design ouvert
  const [designs,setDesigns]=useState<any[]>([])
  const [design,setDesign]=useState<any>(null)
  const [format,setFormat]=useState('9:16')
  const [busy,setBusy]=useState('')
  const [progress]=useState(()=>new Animated.Value(0))
  const [body,measureBody]=useState(useWindowDimensions().height)
  const [tray,measureTray]=useState(0)
  const [keyboard,keyboardTo]=useState(0)
  useEffect(()=>{
    if(!ios)return
    const show=Keyboard.addListener('keyboardWillShow',e=>{
      Keyboard.scheduleLayoutAnimation(e)
      keyboardTo(e.endCoordinates.height)
    })
    const hide=Keyboard.addListener('keyboardWillHide',e=>{
      Keyboard.scheduleLayoutAnimation(e)
      keyboardTo(0)
    })
    return ()=>{show.remove();hide.remove()}
  },[])
  const [panel,changePanel]=useState('')
  const [sample,preview]=useState('')
  const [custom,customize]=useState<any>(null)
  const replaySerial=useRef(0)
  const session=useRef(0)
  const pendingModel=useRef<any>(null)
  function discardFiles(items:any[]){
    for(const m of items)if(m.file&&!s.media.some((old:any)=>old.file===m.file)){
      try{new File(root,m.file).delete()}catch{}
    }
  }
  function panelTo(name:string){
    session.current++
    if(pendingModel.current){
      discardFiles(pendingModel.current.media)
      pendingModel.current=null
    }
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
      // Une longue 4K venant d'iCloud peut demander plusieurs minutes. « Annuler » reste disponible.
      timer=setTimeout(()=>resolve(null),3600000)
    })
    try{return await Promise.race([launch(),cancel])}
    finally{clearTimeout(timer);setCancelPick(null)}
  }
  const [draft,setDraft]=useState('')
  const [revision,rev]=useState(0)
  const [selection,mark]=useState(0)
  const [time,tick]=useState(0)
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
  const clockRef=useRef<{time:number,at:number,standalone?:boolean}>({time:0,at:0})
  const stopAt=useRef<number|null>(null)
  // Copie légère terminée pendant la lecture : l'aperçu y bascule à la prochaine pause.
  const proxySwap=useRef(false)
  const swapTimer=useRef<ReturnType<typeof setTimeout>>(undefined)
  const settle=useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(()=>()=>clearTimeout(settle.current),[])
  function transport(t=s.time,go=false,end:number|null=null){
    clearTimeout(settle.current)
    stopAt.current=end
    if(!go&&proxySwap.current){proxySwap.current=false;rev(n=>n+1)}
    const pos=Math.min(pendingModel.current?.length??edit.projectDuration(),Math.max(0,t))
    if(!pendingModel.current)s.time=pos
    clockRef.current={time:pos,at:performance.now()}
    playhead.set(pos)
    tick(pos)
    s.playing=go
    play(go)
    command.set(JSON.stringify({seq:++seq.current,time:pos,play:go}))
  }
  // Défilement de la timeline : l'image suit le doigt, le reste de l'écran se met
  // à jour quand le geste marque une pause.
  function scrub(t:number){
    if(s.playing||pendingModel.current)return transport(t)
    const pos=Math.min(edit.projectDuration(),Math.max(0,t))
    if(pos===playhead.get())return
    s.time=pos
    clockRef.current={time:pos,at:performance.now()}
    playhead.set(pos)
    command.set(JSON.stringify({seq:++seq.current,time:pos,play:false}))
    clearTimeout(settle.current)
    settle.current=setTimeout(()=>transport(s.time),140)
  }
  useEffect(()=>{
    setAudioModeAsync({playsInSilentMode:true}).catch(fail)
    const sub=AppState.addEventListener('change',value=>{if(value!=='active'&&s.playing)transport()})
    return ()=>sub.remove()
  },[])
  useEffect(()=>{if(!project)projects().then(setList).catch(fail)},[project])
  useEffect(()=>{if(!project&&!design)listDesigns().then(setDesigns).catch(fail)},[project,design])
  const [keyClip,showKeys]=useState<string|null>(null)
  // barre d'un clip : familles d'outils (façon éditeurs mobiles), une sous-barre s'ouvre au toucher
  const [bar,setBar]=useState('')
  useEffect(()=>setBar(''),[s.selectedId])
  const select=useCallback((id:string|null,at=s.time,soundOnly=false)=>{
    showKeys(null)
    s.soundSel=soundOnly?id:null;s.selectedId=id
    transport(at)
    mark(n=>n+1)
  },[])
  const join=useCallback((id:string)=>{select(id);panelTo('Transition')},[select])
  function open(p:Project){
    opening(ios&&s.clips.length>0);remember(p);setProject(p)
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
    const reveal=target&&['Couleur','Ajuster','Qualité','Échelle',...visualPanels].includes(name)&&name!=='Transition'&&!edit.isActive(target,s.time)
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
  const [showFirst,opening]=useState(false)
  const [waiting,wait]=useState(false)
  const [displayed,displayTo]=useState(-1)
  const [loadingLabel,indicate]=useState('')
  useEffect(()=>{
    let live=true
    // Garder l'image et le lecteur pendant la mise à jour d'un montage déjà affiché.
    if(!ios||showFirst||!project||!s.clips.length)setPlan(null)
    if(!project||!s.clips.length){opening(false);wait(false);return}
    wait(true);indicate('')
    async function prepare(){
      if(showFirst){
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
        if(!live)return
      }
      const data=buildPlan(s,Platform.OS)
      const raw=await materialize(data,s.clips,()=>live,ios,undefined,label=>{if(live&&label.includes('%'))indicate(label)})
      if(live)setPlan({raw,revision,textures:new Map(data.visual.filter((v:any)=>v.texture).map((v:any)=>[v.clipId,v])),fps:data.fps,length:data.length,warnings:data.warnings,approximate:data.visual.some((x:any)=>x.approximate)})
    }
    prepare().catch(e=>{if(live){opening(false);setError(e.message)}}).finally(()=>{if(live)wait(false)})
    return ()=>{live=false}
  },[project,revision])
  useEffect(()=>onProxyReady(name=>{
    if(!project||!s.media.some((m:any)=>m.file&&name.endsWith('-'+m.file+'.mp4')))return
    // Regrouper les copies : un seul rechargement du lecteur pour plusieurs vidéos.
    if(swapTimer.current&&proxiesPending())return
    clearTimeout(swapTimer.current)
    swapTimer.current=setTimeout(()=>{
      swapTimer.current=undefined
      if(s.playing)proxySwap.current=true
      else rev(n=>n+1)
    },proxiesPending()?15000:800)
  }),[project])
  useEffect(()=>()=>{clearTimeout(swapTimer.current);swapTimer.current=undefined},[project])
  useEffect(()=>{if(ios&&project)trimProxies()},[project?.id])
  useEffect(()=>{
    if(!plan?.raw||!showFirst)return
    const fallback=setTimeout(()=>opening(false),2500)
    return ()=>clearTimeout(fallback)
  },[showFirst,plan?.raw])
  function exportFile(opt:any,warm?:any){
    return run('Export natif en cours…',async()=>{
      abort.current=false
      preparation.current='Analyse de la timeline…'
      const early=warm?.claim(()=>!abort.current,(label:string)=>{preparation.current=label})
      try{
        // Afficher l'indicateur natif avant de calculer les poses du montage.
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
        if(early)await early
        if(abort.current)return
        const raw=await materialize(buildPlan(s,Platform.OS,opt.short,opt),s.clips,()=>!abort.current,false,overlays,
          label=>{preparation.current=label})
        if(!raw||abort.current)return
        encode(true)
        // iOS coupe l'encodage quand l'app passe en arrière-plan : reprendre au retour.
        for(let attempt=0;!abort.current;attempt++){
          try{
            const uri=await engine.render(raw)
            if(!abort.current)resultTo(uri)
            break
          }catch(e:any){
            if(e?.code!=='INTERRUPTED'||attempt>=4)throw e
            await foreground()
          }
        }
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
    const media=[...existing],failed:string[]=[]
    for(const [index,a] of assets.assets.entries()){
      setBusy('Import · '+(index+1)+' / '+assets.assets.length)
      try{
        if((Paths.availableDiskSpace??Infinity)<5e8)throw Error('il reste moins de 500 Mo sur l’iPhone')
        media.push(await importAsset(a,audio?'audio':'type' in a&&a.type==='video'?'video':'image'))
      }catch(e:any){
        // Un modèle exige tous ses médias. Sinon, garder les fichiers déjà importés.
        if(layout){discardFiles(media.filter(m=>!existing.includes(m)));throw e}
        failed.push(((a as any).fileName||(a as any).name||'Fichier '+(index+1))+' : '+(e?.message||e))
      }finally{
        // Copie déposée par le sélecteur : inutile après l'import, elle doublerait l'espace occupé.
        if(a.uri.startsWith(Paths.cache.uri))try{new File(a.uri).delete()}catch{ /* déjà retirée */ }
      }
    }
    if(!media.length)throw Error('Import impossible.\n'+failed.slice(0,4).join('\n'))
    if(failed.length)Alert.alert(failed.length+(failed.length>1?' fichiers non importés':' fichier non importé'),failed.slice(0,4).join('\n'))
    if(initial){
      activate();s.aspect=format;s.media.push(...media)
      edit.appendClips(media.map(m=>m.id));s.selectedId=null
      await save(initial);open(initial)
    }else if(layout){await tryModel(layout,media)}
    else insert(media)
  }
  async function tryModel(layout:any,items:any[]){
    setBusy('Assemblage des calques…')
    let draft
    try{
      draft=await montage(layout,items,true)
      const media=[...s.media,...draft.media],clips=[...s.clips,...draft.clips]
      const data=buildPlan({...s,media,clips,tracks:draft.tracks},Platform.OS)
      const raw=await materialize(data,clips,()=>true,ios,undefined,setBusy,media)
      panelTo('Aperçu du modèle')
      pendingModel.current={...draft,length:data.length}
      preview(raw)
      transport(draft.start,true,draft.end)
    }catch(e){discardFiles(draft?.media||items);throw e}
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
  const editing=panel==='Personnaliser'&&!!custom
  const item=editing?elementItem(custom.clip):kind==='text'&&!c.linkId&&elementItem(c)
  const captionDemo=!!(editing&&custom.captionDemo)
  const editedId=editing&&!custom.creating?custom.clip.id:null
  // Le lecteur natif conserve le fond du montage pendant toute la saisie.
  const backdrop=useMemo(()=>{
    if(!(editedId||captionDemo)||!plan?.raw)return ''
    const data=JSON.parse(plan.raw)
    const exclude=captionDemo?new Set(s.clips.filter((x:any)=>x.caption).map((x:any)=>x.id)):new Set([editedId])
    data.visual=data.visual.filter((v:any)=>!exclude.has(v.clipId))
    return JSON.stringify(data)
  },[editedId,captionDemo,plan?.raw])
  function editElement(tab:string,source=c){
    const fromModel=!!source.linkId
    const anchor=fromModel?source.start+Math.min(.9,(edit.clipEnd(source)-source.start)/2):
      edit.isActive(source,s.time)?s.time:source.start
    transport(anchor)
    customize({clip:source,original:source,tab,anchor,replay:0,before:false,back:fromModel?'Textes du modèle':''})
    panelTo('Personnaliser')
  }
  function createTitle(a:any={},anchor=s.time){
    const captionDemo=panel==='Sous-titres'
    const clip:any={id:edit.newId('draft'),start:anchor,in:0,out:3,speed:1,scale:1,x:0,y:0,volume:0,opacity:1,
      text:a.text??a.name??'Ton titre',style:{...a.style},...a.clip}
    if(captionDemo){
      Object.assign(clip,{caption:true,y:.3,words:[],in:0,out:2.6})
      edit.setClipText(clip,'Chaque mot prend vie')
    }
    transport(anchor)
    customize({clip,original:clip,creating:true,captionDemo,back:panel,anchor,tab:captionDemo?'Paroles':'Contenu',replay:a.style?++replaySerial.current:0,before:false})
    panelTo('Personnaliser')
  }
  function changeDraft(clip:any,before=false){
    if(playing)transport(custom.anchor)
    customize((d:any)=>d&&d.clip.id===clip.id?{...d,clip,before,replay:0}:d)
  }
  function replayElement(scope='textAnim'){
    const replay=++replaySerial.current
    customize((d:any)=>d&&{...d,scope,replay,before:false})
  }
  useEffect(()=>{
    if(!editing||!custom.replay||waiting)return
    const [start,end]=previewSpan(custom.clip,custom.scope)
    let stop:ReturnType<typeof setTimeout>|undefined
    const handle=setTimeout(()=>{
      if(!plan?.raw||start>=plan.length-.02){
        // Titre seul ou ajouté en fin de montage, sans horloge vidéo disponible.
        clockRef.current={time:start,at:performance.now(),standalone:true}
        play(true)
        stop=setTimeout(()=>transport(custom.anchor),(end-start)*1000)
      }else transport(start,true,end)
    },95)
    return ()=>{clearTimeout(handle);clearTimeout(stop)}
  },[custom?.replay,editing,plan?.raw,waiting])
  function applyTitle(next:any,allStyle=false,allPos=false){
    if(custom.captionDemo){transport(custom.anchor);return generateCaptions(next)}
    if(custom.creating)return commit(()=>{
      const {id,start,text,style,...extra}=next
      s.time=custom.anchor
      edit.addText(text,style,extra)
    })
    commit(()=>{
      Object.assign(custom.original,next)
      if(next.caption)copyCaptionSettings(s.clips,next,allStyle,allPos)
      s.time=custom.anchor
    },true)
  }
  // Le moniteur rafraîchit l'image à chaque tick, sans redessiner toute la galerie.
  const titlePanel=useMemo(()=>{
    if(!editing)return null
    const draft=custom.clip
    const source=draft.sceneSource&&s.clips.find((v:any)=>v.id===draft.sceneSource)
    const canRetry=source&&engine.trackSubject&&(edit.mediaOf(source) as any)?.type==='video'&&!source.frame&&
      draft.start>=source.start&&draft.start+.15<=edit.clipEnd(source)
    function retry(retracking:boolean){
      transport(retracking?draft.start:custom.anchor)
      customize({...custom,retracking,replay:0})
    }
    if(canRetry&&custom.retracking)return <ScrollView contentContainerStyle={{gap:12,paddingBottom:16}}>
      <Button symbol="back" label="Retour au titre" run={()=>retry(false)}/>
      <AIControls existing={draft} clip={source} time={draft.start} lock={()=>{}}
        createScene={({clip:result}:any)=>{
          const keys=result.keys.map((k:any)=>({...k,t:draft.in+k.t*draft.speed}))
          const out=Math.min(draft.out,draft.in+result.out*draft.speed)
          const clip={...draft,...result,keys,out}
          customize({...custom,clip,retracking:false,anchor:draft.start,scope:'textAnim',replay:++replaySerial.current})
        }}/>
    </ScrollView>
    const titleProps={generate:captionDemo?(auto?'Générer les sous-titres':'Importer le fichier'):'',clip:custom.clip,original:custom.original,time:custom.anchor,initialTab:custom.tab,
        retryScene:canRetry?()=>retry(true):undefined,replay:replayElement,apply:applyTitle,onChange:changeDraft}
    return item?<ElementEditor key={custom.clip.id} item={item} {...titleProps}/>:<TitleEditor key={custom.clip.id} {...titleProps}/>
  },[editing,custom,playing,auto,item])
  const audition=pendingModel.current
  // L'ancien plan reste affiché pendant la préparation du nouveau, mais sa durée n'est plus valable.
  const fresh=plan?.revision===revision
  const len=audition?.length||(fresh&&plan.length)||edit.projectDuration()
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
  function generateCaptions(a:any){
    return run(auto?'Transcription…':'Import SRT ou VTT',async()=>{
      let segments
      if(auto)segments=await captions(sources(),setBusy)
      else{
        const picked=await picker(()=>Docs.getDocumentAsync({copyToCacheDirectory:true}))
        if(!picked||picked.canceled)return
        segments=parseCaptions(await new File(picked.assets[0].uri).text())
      }
      const apply=()=>commit(()=>{
        edit.setCaptions(segments,a.style,a.y)
        for(const c of s.clips)if(c.caption){
          for(const k of ['x','scale','rot','opacity','animIn','animOut','animLoop'])c[k]=a[k]
        }
      })
      if(s.clips.some((x:any)=>x.caption))Alert.alert('Remplacer les sous-titres existants ?',undefined,[{text:'Annuler'},{text:'Remplacer',onPress:apply}])
      else apply()
    })
  }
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
    if(panel==='Texte'||panel==='Éléments'||panel==='Superpositions'||panel==='Sous-titres')return createTitle(a)
  }
  const activeVisual=useMemo(()=>visualAt(s,c),[c,revision,panel,panel?0:playing?0:time])
  const visualMedia=activeVisual?edit.mediaOf(activeVisual):null
  const loadingFirst=showFirst&&!playing&&!sample&&!editing
  const ratio=aspect(s.aspect)
  const w=Math.min(area.width,area.height*ratio)
  const {height:sheetHeight,lift}=editorSheet(body,project?tray:0,area.height,ios&&!!project,keyboard)
  const anim=useMemo(()=>{
    const to=(a:number,b:number)=>progress.interpolate({inputRange:[0,1],outputRange:[a,b]})
    const factor=w>0?Math.min(1,Math.max(1,area.height-lift)*ratio/w):1
    return {travel:to(0,-lift),center:to(0,-lift/2),scale:to(1,factor),
      shrink:to(1,Math.max(.01,1-lift/Math.max(1,area.height))),opacity:to(1,0)}
  },[progress,lift,area.height,w,ratio])
  const warnings=[...(plan?.warnings||[]),error].filter(Boolean).join(' · ')
  function trim(left:boolean){
    const before={...c},time=s.time
    // En lecture, la tête a pu sortir du plan sélectionné : ne jamais l'inverser ni l'allonger.
    if(!c||!(time>c.start+.05&&time<edit.clipEnd(c)-.05))return
    commit(()=>{
      if(left){c.in=edit.mediaTimeAt(c,time);c.start=time}
      else c.out=edit.mediaTimeAt(c,time)
      edit.closeFirstTrim(c,before)
    },true)
  }
  function move(direction:number,block=c){
    const blocks=s.clips.filter((x:any)=>x.track===block.track).map((x:any)=>({id:x.id,start:x.start,end:edit.clipEnd(x)})).sort((a:any,b:any)=>a.start-b.start)
    const next=blocks[blocks.findIndex((x:any)=>x.id===block.id)+direction]
    if(!next||s.clips.some((x:any)=>x.linkId)){AccessibilityInfo.announceForAccessibility(next?'Déplacement impossible : le montage contient un modèle.':'Ce bloc est déjà au bout de sa piste.');return}
    const swap=insertionPlan(blocks,block.id,direction>0?next.end:next.start,next.start,0)
    if(swap)commit(()=>{
      for(const x of s.clips)if(swap.positions.has(x.id))x.start=swap.positions.get(x.id)
      s.time=block.start
    },true)
  }
  function zoom(x:number){
    const value=Math.max(14,Math.min(240,Math.round(x)))
    if(value!==s.pps){s.pps=value;mark(n=>n+1)}
  }
  // réglages copiés d'un plan, à coller sur un autre
  const [look,keepLook]=useState<any>(null)
  function copySettings(){
    keepLook(copyLook(c))
    AccessibilityInfo.announceForAccessibility('Réglages copiés')
    Alert.alert('Réglages copiés','Choisis un autre bloc du même type, puis Organiser › Coller style.')
  }
  function styleAll(){
    const source=copyLook(c),targets=source?lookTargets(source,c):[]
    if(!targets.length)return Alert.alert('Même style partout','Aucun autre bloc du même type dans ce montage.')
    Alert.alert('Même style partout','Appliquer '+(kind==='audio'?'le volume et les réglages de voix':kind==='text'?'le style et les animations':'les couleurs, effets et animations')+' de ce bloc à '+targets.length+(targets.length>1?' autres blocs ?':' autre bloc ?'),[
      {text:'Annuler',style:'cancel'},{text:'Appliquer',onPress:()=>commit(()=>pasteLook(targets,source,true))}])
  }
  // changer la vidéo ou la photo d'un plan en gardant ses réglages, sa place et sa durée
  function replaceClip(){
    const clip=c
    run('Choisis la nouvelle vidéo ou photo',async()=>{
      const result=await picker(()=>Pick.launchImageLibraryAsync({mediaTypes:['images','videos'],quality:1,videoExportPreset:Pick.VideoExportPreset.Passthrough}))
      if(!result||result.canceled)return
      const a=result.assets[0]
      setBusy('Import…')
      const m=await importAsset(a,a.type==='video'?'video':'image')
      if(a.uri.startsWith(Paths.cache.uri))try{new File(a.uri).delete()}catch{ /* déjà retirée */ }
      const before=edit.clipDuration(clip)
      commit(()=>{s.media.push(m as any);edit.replaceMedia(clip,m.id);s.time=clip.start})
      if(edit.clipDuration(clip)<before-.05)Alert.alert('Plan raccourci','La nouvelle vidéo est plus courte que l’ancienne : le plan dure maintenant '+edit.clipDuration(clip).toFixed(1).replace('.',',')+' s.')
    })
  }
  const beatPlans=()=>s.clips.filter((x:any)=>x.track===edit.mainVideoTrackId()&&x.text==null)
  function followMusic(every:number){
    const music=c
    run('Écoute de la musique…',async()=>{
      if(beatPlans().some((x:any)=>x.linkId))throw Error('Un modèle est présent sur la piste principale : ses plans ne peuvent pas être recalés.')
      const found=await songBeats(music)
      if(!found||found.beats.length<2)throw Error('Aucun rythme régulier trouvé dans ce son.')
      commit(()=>{Object.assign(music,found);edit.fitToBeats(music,every);s.time=music.start})
    })
  }
  // image figée : l'image du plan au curseur, tenue 3 s (le plan est coupé, la suite décalée)
  function freeze(){
    const clip=c,m:any=clip&&edit.mediaOf(clip)
    if(!clip||!m?.file)return
    const at=s.time
    run('Image figée…',async()=>{
      const uri=await engine.frame(new File(root,m.file).uri,sourceTimeAt(clip,at))
      const name=String(m.name||'Vidéo').replace(/\.[^.]+$/,'')+' — image figée.jpg'
      const img=await importAsset({uri,name,mimeType:'image/jpeg',width:m.width,height:m.height},'image')
      try{new File(uri).delete()}catch{ /* fichier temporaire déjà retiré */ }
      commit(()=>insertFreeze(clip,at,img,3))
    })
  }
  function applyAdjust(next:any){
    commit(()=>{
      if(panel==='Vitesse'&&next.speed!==c.speed){
        if(next.speed>=1)next.retime=null
        const changes=retimeEdits(s.clips,c,next)
        for(const x of s.clips)if(changes.has(x.id))Object.assign(x,changes.get(x.id))
        s.time=c.start
      }
      Object.assign(c,next)
    },true)
  }
  const parts=c?.linkId?edit.linkedClips(c):[]
  const modelTitles=parts.filter((p:any)=>p.text!=null)
  const mode=visualPanels.includes(panel)
  const targetClip=c
  const serial=session.current
  function trial(raw:string,at:number,play:boolean,end:number|null){
    if(session.current!==serial)return
    preview(raw);transport(at,play,end)
  }
  function applyVisual(edits:Map<string,any>,added:any[],at:number){
    commit(()=>{
      s.media.push(...added)
      for(const src of s.clips)if(edits.has(src.id))Object.assign(src,edits.get(src.id))
      s.selectedId=targetClip.id
      s.time=at
    },true)
  }
  const adjusting=!!c&&['Couleur','Ajuster','Qualité','Voix et bruit','Échelle','Vitesse'].includes(panel)
  const visualPanel=useMemo(()=>{
    if(!mode||!targetClip)return null
    return <VisualEditor createScene={createTitle} openOverlays={()=>{transport(time);panelTo('Superpositions')}} key={panel} panel={panel} clip={targetClip} position={time} ready={!!plan?.raw} preview={trial} apply={applyVisual}/>
  },[panel,serial,targetClip,plan?.raw,mode])
  const canCut=c&&(playing||time>c.start+.05&&time<edit.clipEnd(c)-.05)
  // ---------- outils du bloc sélectionné ----------
  // Une seule liste sert à la barre défilante et à l'écran « Tous les outils ».
  // Chaque outil : [icône, nom, action, désactivé, nom court dans la barre]
  const clipTools=useMemo(()=>{
    if(!c||c.linkId||s.soundSel)return {groups:{} as any,top:[] as any[]}
    const visual=['image','video'].includes(kind),linked=s.clips.some((x:any)=>x.linkId)
    const keys=()=>{transport(edit.isActive(c,s.time)?s.time:c.start);showKeys(keyClip===c.id?null:c.id)}
    const list=(...items:any[])=>items.filter(Boolean)
    const groups:any={
      cut:{icon:'cut',label:'Couper',items:list(['cut','Couper au curseur',()=>commit(edit.splitSelected),!canCut,'Couper'],['trimStart','Garder la fin',()=>trim(true),!canCut],['trimEnd','Garder le début',()=>trim(false),!canCut],
        kind==='video'&&!!engine.frame&&['freeze','Figer',freeze])},
      speed:{icon:'speed',label:'Vitesse',items:list(['speed','Vitesse normale',()=>show('Vitesse'),false,'Normale'],kind==='video'&&['speed','Courbe',()=>show('Courbe de vitesse')],ios&&kind==='video'&&['speed','Ralenti',()=>show('Ralenti')])},
      look:{icon:'palette',label:'Couleur',items:list(ios&&['sliders','Ajuster',()=>show('Ajuster')],['palette','Couleur',()=>show('Couleur')],['filter','Filtres',()=>show('Filtres')],ios&&['palette','LUT',()=>show('LUT')],
        ios&&visual&&['hd','Qualité',()=>show('Qualité')])},
      sound:{icon:'vol-mid',label:'Audio',items:list(['vol-mid','Volume',()=>show('Volume')],ios&&['mic','Voix',()=>show('Voix et bruit')],kind==='video'&&['unlink','Séparer le son',()=>commit(()=>edit.extractAudio(c))],
        ios&&['captions','Transcrire',()=>show('Sous-titres')],ios&&['cut','Dérush',()=>show('Dérush')],ios&&kind==='audio'&&['audio','Rythme',()=>show('Rythme')])},
      layer:{icon:'move',label:'Position',items:list(['move','Position',()=>kind==='text'?editElement('Position'):show('Position')],ios&&visual&&['diamond','Images clés',keys],
        ios&&visual&&['mask','Masque',()=>show('Masque')],ios&&visual&&['blend','Fusion',()=>show('Fusion')],ios&&visual&&['drop','Fond vert',()=>show('Fond vert')])},
      order:{icon:'linked',label:'Organiser',items:list(visual&&['media','Remplacer',replaceClip,!!c.curve],canSetDuration(c)&&['speed','Durée',()=>show('Durée')],
        ['copy','Copier les réglages',copySettings,false,'Copier style'],canPasteLook(c,look)&&['check','Coller les réglages',()=>commit(()=>pasteLook([c],look)),false,'Coller style'],
        ['palette','Même style partout',styleAll],!linked&&['earlier','Déplacer avant',()=>move(-1)],!linked&&['later','Déplacer après',()=>move(1)])},
    }
    const top=list(kind==='text'&&['edit','Modifier',()=>editElement('Contenu')],kind==='text'&&[item?'palette':'type','Style',()=>editElement('Style')],
      'cut',['video','audio'].includes(kind)&&'speed',kind!=='audio'&&['anim','Animer',()=>kind==='text'?editElement('Animation'):show('Animer')],
      visual&&['fx','Effets +',()=>show('Effets +')],visual&&'look',['audio','video'].includes(kind)&&'sound',
      ios&&kind==='text'&&['voice','Voix off',()=>show('Voix off')],kind!=='audio'&&adjacentBlock(s,c)&&['trans','Transition',()=>show('Transition')],
      ios&&visual&&['spark','IA',()=>show('IA')],kind!=='audio'&&'layer','order',['copy','Dupliquer',()=>commit(()=>edit.pasteClip(c,edit.clipEnd(c)))])
    return {groups,top}
  },[c,kind,canCut,look,revision,selection,keyClip,item,panel,time])
  const toolSections=():Section[]=>{
    const add={title:c?'Ajouter au montage':'Ajouter',items:tools.map(([icon,label]:any)=>({icon,label,run:()=>show(label)}))}
    if(!c||c.linkId||s.soundSel)return [add]
    const tool=(x:any):Tool=>({icon:x[0],label:x[1],run:x[2],disabled:!!x[3]})
    const direct=clipTools.top.filter((x:any)=>typeof x!=='string').map(tool)
    return [{title:'Pour ce bloc',items:[...direct,{icon:'trash',label:'Supprimer',run:()=>commit(edit.deleteSelected)}]},
      ...clipTools.top.filter((x:any)=>typeof x==='string').map((id:string)=>({title:clipTools.groups[id].label,items:clipTools.groups[id].items.map(tool)})),add]
  }
  // Actions VoiceOver sur un bloc de la timeline, sans avoir à le glisser.
  const blockAction=useCallback((id:string,name:string)=>{
    const block:any=s.clips.find((x:any)=>x.id===id)
    if(!block)return
    // la barre d'outils suit toujours le bloc visé, même quand l'action ne change rien
    select(id)
    if(name==='delete')commit(edit.deleteSelected)
    else if(name==='copy'){
      if(block.linkId)AccessibilityInfo.announceForAccessibility('Un modèle ne se duplique pas depuis la timeline.')
      else commit(()=>edit.pasteClip(block,edit.clipEnd(block)))
    }
    else if(name==='before'||name==='after')move(name==='before'?-1:1,block)
  },[project,select])
  const choices=(items:string[],fn:(v:string,i:number)=>void,current?:string)=>items.map((v,i)=>
    <Button symbol={panel==='Format'?'scale':'vol-mid'} key={v} label={v} active={current===v} run={()=>fn(v,i)}/>)
  return <View style={{flex:1,gap:9}} onLayout={e=>measureBody(e.nativeEvent.layout.height)}>
    {!project?(design?<Guard label="Mode Image" onExit={()=>setDesign(null)}><DesignStudio target={design} onClose={(r:any)=>{setDesign(null);if(r?.openVideo)open(r.openVideo)}}/></Guard>:
      <Home list={list} format={format} setFormat={setFormat} start={start} load={resume} menu={manage} resume={last?()=>resume(last):null} archive={()=>run('Ouverture',importProject)}
        designs={designs} newImage={(f:any)=>setDesign({rec:{id:newDesignId(),name:f.name+' sans titre'},design:createDesign(f)})}
        openDesign={(id:string)=>setDesign({id})}
        designMenu={(p:any)=>Alert.alert(p.name,undefined,[{text:'Supprimer',style:'destructive',onPress:()=>{deleteDesign(p.id);listDesigns().then(setDesigns)}},{text:'Annuler',style:'cancel'}])}/>):<>
      <View style={css.row} pointerEvents={editing||mode||adjusting||audition?'none':'auto'} accessibilityElementsHidden={!!(editing||mode||adjusting||audition)}>
        <Tap id="logo" access="Projets" run={()=>run('Enregistrement',async()=>{await save(project);setProject(null)})}/>
        <Icon id="folder" size={17}/>
        <Text onPress={()=>show('Nom du projet',project.name)} numberOfLines={1} style={[css.name,{flex:1}]}>{project.name}</Text>
        <Tap id="gear" access="Réglages du projet" run={()=>show('Réglages')}/>
        <Tap id="undo" access="Annuler" disabled={!edit.canUndo()} run={()=>commit(edit.undo)}/>
        <Tap id="redo" access="Rétablir" disabled={!edit.canRedo()} run={()=>commit(edit.redo)}/>
        <Tap primary id="export" access="Exporter" run={()=>show('Exporter')}/>
      </View>
      <View style={[css.stage,{backgroundColor:'transparent'}]} onLayout={e=>size(e.nativeEvent.layout)}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,css.stage,{transform:[{translateY:anim.center},{scaleY:anim.shrink}]}]}/>
        <Animated.View style={{alignItems:'center',justifyContent:'center',transform:[{translateY:anim.center},{scale:anim.scale}]}}>
        {loadingFirst&&w>0&&<View pointerEvents="none" style={{position:'absolute',zIndex:2,alignItems:'center'}}>
          <OpeningFrame width={w} height={w/ratio} revision={revision} time={time} clock={clockRef} ElementLayer={ElementLayer}/>
          <View style={{position:'absolute',bottom:10,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:10,paddingVertical:5,borderRadius:16,backgroundColor:'#101019db',maxWidth:'96%'}}>
            <ActivityIndicator size="small" color={gold}/><Text numberOfLines={1} style={{color:'#fff',fontSize:12,flexShrink:1}}>{waiting&&loadingLabel||'Ouverture…'}</Text>
          </View>
        </View>}
        {loadingFirst&&!plan?.raw?<View style={{width:w,height:w/ratio}}/>:waiting&&!plan?.raw?<><ActivityIndicator color={gold}/><Text style={css.muted}>{loadingLabel||'Préparation de l’aperçu…'}</Text></>:(plan?.raw||sample)&&w>0?<Monitor {...(ios?{onDisplay:({nativeEvent:e}:any)=>{if(e?.updated)displayTo(plan?.revision??-1);else opening(false)}}:{})} style={{width:w,height:w/ratio}} plan={backdrop||sample||plan.raw}
          onTick={({nativeEvent:e}:any)=>{
            if(!s.playing)return
            if(e.ended||stopAt.current!=null&&e.time>=stopAt.current){
              transport(editing?custom.anchor:Math.max(0,(stopAt.current??len)-.001))
            }else if(Number.isFinite(e.time)){
              clockRef.current={time:e.time,at:performance.now()}
              if(!pendingModel.current)s.time=e.time
              playhead.set(e.time)
            }
          }}
          onFailure={({nativeEvent:e}:any)=>{opening(false);transport();setError(e.message)}}/>:
          editing?<View style={{width:w,height:w/ratio,backgroundColor:s.background}}/>:<Button primary symbol="media" label="Médias" run={()=>run('Import des médias',()=>pick())}/>}
        {waiting&&!!plan?.raw&&!loadingFirst&&<View pointerEvents="none" style={{position:'absolute',top:8,right:8,flexDirection:'row',alignItems:'center',gap:6,padding:6,borderRadius:14,backgroundColor:'#101019b8'}}>
          <ActivityIndicator size="small" color={gold}/>{!!loadingLabel&&<Text style={{color:'#fff',fontSize:12}}>{loadingLabel}</Text>}</View>}
        {editing&&w>0&&!waiting&&<ElementLayer clip={custom.clip} time={custom.anchor} width={w} height={w/ratio} clock={clockRef} playing={playing} before={custom.before}/>}
        {plan?.raw&&!panel&&c&&!c.linkId&&!s.soundSel&&kind!=='audio'&&edit.isActive(c,time)&&<Manipulate key={c.id} displayed={displayed===revision} clip={c} playing={playing} textures={plan.textures} width={w} height={w/ratio} room={area.width} commit={commit} pause={()=>transport()}/>}
        </Animated.View>
        {c&&keyClip===c.id&&!panel&&!playing&&!s.soundSel&&!c.linkId&&
          <KeyGuide clip={c} time={time} seek={transport} close={()=>showKeys(null)}
            smooth={()=>commit(()=>{c.keys=smoothPositions(c)},true)}
            toggle={()=>commit(()=>toggleKey(c,s.time),true)}/>}
      </View>
      <Animated.View style={{transform:[{translateY:anim.travel}]}}>
      {!!warnings&&<Text numberOfLines={2} style={{color:gold,fontSize:12}} onPress={()=>Alert.alert('Aperçu limité',warnings)}>Aperçu limité · {warnings}</Text>}
      <View style={[css.row,{justifyContent:'space-between'}]}>
        <View style={[css.row,{flex:1,gap:3}]}>
          <View style={{flex:1}}>
            <LiveClock numberOfLines={1} adjustsFontSizeToFit style={[css.name,css.time]}/>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[css.muted,css.time]}>{clock(len)}</Text>
          </View>
          <Tap id="start" access={editing?'Début de l’élément':'Début'} run={()=>transport(editing?custom.clip.start:audition?.start??0)}/>
          {!editing&&!audition&&s.clips.some((x:any)=>edit.clipType(x)==='video')&&(clipSoundsMuted()?
            <Tap id="vol-off" access="Réactiver le son des clips" run={()=>commit(toggleClipSounds,true)}/>:
            <Tap id="vol-mid" access="Désactiver son des clips" run={()=>commit(toggleClipSounds,true)}/>)}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={playing?'Pause':editing?'Rejouer sur la vidéo':'Lecture'} style={css.play} disabled={(!editing&&!plan?.raw&&!sample)||!!error||waiting} onPress={()=>{const now=playhead.get();return playing?transport(now):editing?replayElement(custom.scope):audition?transport(now>=audition.end-.03?audition.start:now,true,audition.end):transport(now>=len-.02?0:now,true)}}>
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
      <Timeline commit={commit} join={join} zoom={zoom} act={blockAction} length={len} playing={playing} version={revision+':'+selection} select={select} seek={scrub} add={()=>show('Médias')}/>
      <View><ScrollView key={c?[c.id,s.soundSel?'sound':c.linkId?'model':kind].join(':'):'tools'} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={css.row}>
        {!c?<><Tap id="dots" label="Tous" access="Tous les outils" run={()=>show('Tous les outils')}/>{tools.map(([id,label])=><Tap key={id} id={id} label={label} run={()=>show(label)}/>)}
          <Tap id="marker" label={(s.markers||[]).some((m:any)=>Math.abs(m.t-s.time)<=.05)?'Retirer':'Marqueur'} run={()=>commit(()=>toggleMarker(s.time))}/>
          {(s.markers||[]).length>0&&<Tap id="later" label="Repère" access="Aller au marqueur suivant" run={()=>{const m=nextMarker(s.time,1)||s.markers[0];transport(m.t)}}/>}</>:<>
          <Tap id="back" access="Outils" run={()=>select(null)}/>
          {s.soundSel===c.id?<><Tap id="audio" label="Volume" run={()=>show('Volume')}/><Tap id="unlink" label="Séparer le son" run={()=>commit(()=>{s.soundSel=null;edit.extractAudio(c)})}/><Tap id="vol-off" label={c.volume?'Muet':'Rétablir'} run={()=>commit(()=>edit.setClipVolume(c,c.volume?0:1),true)}/></>:c.linkId?<>{parts.some((p:any)=>p.frame)&&<Tap id="tpl" label="Modifier" run={()=>show('Modèle')}/>}{modelTitles.length>0&&<Tap id="type" label="Textes" run={()=>show('Textes du modèle')}/>}{adjacentBlock(s,c)&&<Tap id="trans" label="Transition" run={()=>show('Transition')}/>}<Tap id="unlink" label="Délier" run={()=>commit(edit.unlinkSelected)}/></>:<>
            {(()=>{
              const T=(x:any)=>x&&<Tap key={x[0]+x[1]} id={x[0]} label={x[4]||x[1]} access={x[1]} disabled={!!x[3]} run={x[2]}/>
              const {groups,top}=clipTools
              const G=(id:string)=>{const g=groups[id],list=g.items
                return list.length===1?T(list[0]):<Tap key={id} id={g.icon} label={g.label+' ›'} access={g.label+' : '+list.map((x:any)=>x[1]).join(', ')} run={()=>setBar(id)}/>}
              if(bar&&groups[bar])return <>
                <Tap id="back" access="Retour à la barre du clip" run={()=>setBar('')}/>
                <Text accessibilityRole="header" style={{color:gold,fontWeight:'700',fontSize:13,alignSelf:'center',paddingHorizontal:4}}>{groups[bar].label}</Text>
                {groups[bar].items.map(T)}</>
              return <>
                <Tap id="dots" label="Tous" access="Tous les outils de ce bloc" run={()=>show('Tous les outils')}/>
                {top.map((x:any)=>typeof x==='string'?G(x):T(x))}
              </>
            })()}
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
            {editing&&!!custom.back&&<Tap id="back" access={'Retour · '+custom.back} run={()=>{transport(custom.anchor);panelTo(custom.back)}}/>}
            {panel==='Remplir le modèle'&&<Tap id="back" access="Modèles" run={()=>show('Modèles')}/>}
            <Text numberOfLines={1} style={[css.h,{flex:1}]}>{editing?item?.name||(captionDemo?'Exemple de sous-titres':custom.clip.caption?'Sous-titre':'Titre'):panel}</Text>
            <Tap id="close" access="Fermer" run={()=>{Keyboard.dismiss();transport(editing?custom.anchor:s.time);panelTo('')}}/>
          </View>
          {['Nouveau projet','Nom du projet'].includes(panel)&&<TextInput value={draft} style={css.input} onChangeText={setDraft} placeholder="Écrire ici…" placeholderTextColor="#a1a1b3" autoFocus/>}
          {audition?<View style={{gap:14}}>
            <Text style={css.h}>{model.name}</Text>
            <Text style={css.muted}>Aperçu avec tes médias · {model.dur} s</Text>
            <Button symbol="play" label="Revoir le modèle" run={()=>transport(audition.start,true,audition.end)}/>
            <Button primary symbol="plus" label="Ajouter au montage" run={()=>{
              pendingModel.current=null
              commit(()=>acceptModel(audition))
            }}/>
          </View>:panel==='Médias'||panel==='Remplir le modèle'?<MediaGrid key={panel} model={panel==='Médias'?null:model}
            add={(items:any[])=>panel==='Médias'?addExisting(items):run('Assemblage des calques…',()=>tryModel(model,items))}
            files={importSound} photos={(items:any[])=>run('Choisis les médias',()=>pick(false,panel==='Médias'?undefined:model,undefined,items))}/>:
          panel==='Son'||panel==='Audio'?<SoundBrowser audio={panel==='Audio'} add={choose} files={importSound} voice={ios?()=>run('Micro',voice):undefined}/>:
          panel==='Voix off'?<Narrate clip={c} add={(audio:any)=>commit(()=>{
            s.media.push(audio);edit.addClip(audio.id,edit.createTrack('audio').id,c.start)
          })}/>:
          panel==='Textes du modèle'?<ModelTitles clips={modelTitles} choose={(source:any)=>editElement('Contenu',source)}/>:
          editing?titlePanel:
          mode?targetClip?visualPanel:<Text style={css.muted}>Ajoute une vidéo ou une photo pour essayer cet effet.</Text>:
          panel==='Tous les outils'?<ToolMenu sections={toolSections()} close={()=>panelTo('')} note={c?undefined:s.clips.length?'Touche un bloc de la timeline pour voir les outils qui le modifient.':'Commence par ajouter des médias.'}/>:
          panel==='Durée'&&c?<ScrollView><DurationPanel value={edit.clipDuration(c)} count={kind==='image'?s.clips.filter((x:any)=>canSetDuration(x)&&edit.clipType(x)==='image').length:0}
            apply={(seconds,all)=>commit(()=>setDurations(all?s.clips.filter((x:any)=>edit.clipType(x)==='image'):[c],seconds))}/></ScrollView>:
          panel==='Rythme'&&c?<ScrollView><BeatPanel count={beatPlans().length} apply={followMusic}/></ScrollView>:
          panel==='Courbe de vitesse'&&c?<SpeedCurves current={speedCurveOf(c)||'none'} pick={(id:string)=>commit(()=>id==='none'?removeSpeedCurve(c):applySpeedCurve(c,id))}/>:
          adjusting?<Adjust key={panel+c.id} panel={panel} clip={c} ready={!!plan?.raw} apply={applyAdjust} preview={(raw:string)=>{if(session.current===serial)preview(raw)}}/>:
          library[panel]?<Gallery ratio={ratio} key={panel} title={panel} choose={choose}>
            {panel==='Texte'&&<Button symbol="plus" label="Ajouter du texte" primary run={()=>createTitle()}/>}
            {panel==='Sous-titres'&&<>
              {ios&&<View style={css.row}><Button symbol="mic" label="Automatique" active={auto} run={()=>automatic(true)}/><Button symbol="upload" label="SRT / WebVTT" active={!auto} run={()=>automatic(false)}/></View>}
              <Text style={css.muted}>{auto?'Choisis un style pour transcrire la voix sur cet appareil. Premier téléchargement de 78 Mo.':'Choisis un style puis importe un fichier SRT ou WebVTT.'}</Text></>}
          </Gallery>:
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={css.wrap}>
            {(panel==='Nom du projet'||panel==='Nouveau projet')&&<Button primary label={project?'Enregistrer':'Créer'} disabled={!draft.trim()} run={()=>run('Enregistrement',async()=>{
              if(!project){activate();s.aspect=format}
              const p={id:project?.id||edit.newId('p'),name:draft.trim()}
              await save(p);open(p)
            })}/>}
            {panel==='Format'&&choices(formats,v=>commit(()=>{s.aspect=v},true),s.aspect)}
            {panel==='Réglages'&&<><Button symbol="scale" label="Format du projet" run={()=>show('Format')}/><Button symbol="track-video-add" label="Piste vidéo" run={()=>commit(()=>edit.addTrack('video'))}/><Button symbol="track-audio-add" label="Piste audio" run={()=>commit(()=>edit.addTrack('audio'))}/></>}
            {panel==='Dérush'&&<>
              <Text style={css.muted}>Détection locale de la parole avec Silero. Vérifie le résumé avant de retirer les silences.</Text>
              {(['Souple','Auto','Dynamique'] as const).map(mode=><Button symbol={mode==='Auto'?'spark':mode==='Souple'?'voice':'cut'} label={mode} key={mode} run={()=>run('Analyse de la voix',async()=>{
                const result=await speechRanges(c,mode)
                Alert.alert('Dérush · '+mode,result.count+' passages · '+result.seconds.toFixed(1)+' s à retirer',[
                  {text:'Annuler',style:'cancel'},{text:'Appliquer',onPress:()=>commit(()=>edit.replaceWithRanges(c,result.ranges))}
                ])
              })}/>)}
            </>}
            {panel==='Volume'&&(ios?<SoundLevels clip={c} length={edit.clipEnd(c)-c.start} apply={(volume:number,fadeIn:number,fadeOut:number,duck:number)=>commit(()=>{
              edit.setClipVolume(c,volume)
              c.fadeIn=fadeIn;c.fadeOut=fadeOut
              if(kind==='audio')c.duck=duck
            },true)}/>:choices(['0 %','25 %','50 %','75 %','100 %'],(_,i)=>commit(()=>edit.setClipVolume(c,i/4),true),c.volume*100+' %'))}
            {panel==='Exporter'&&project&&<>
              <Button symbol="folder" label="Projet .motionlab" run={()=>run('Création de la copie',async()=>shareAsync(await archive(project)))}/>
              {!warnings&&plan?.raw&&(ios?<ExportOptions start={exportFile} duration={len} sourceFps={plan.fps}/>:
                [720,1080].map(short=><Button primary symbol="export" key={short} label={'MP4 · '+short+'p'} run={()=>exportFile({short})}/>))}
              {plan?.approximate&&<Text style={css.muted}>Certains effets de texture sont simplifiés sur Android.</Text>}
              {!!warnings&&<Text style={css.muted}>Pour conserver ces effets, exporte ce projet depuis l’éditeur actuel. {warnings}</Text>}
            </>}
          </ScrollView>}
        </View>}
    </Sheet>
    {recording&&<View style={[StyleSheet.absoluteFill,css.stage,{backgroundColor:'#111119ed',gap:20}]}><Icon id="mic" size={40} color="#ff617a"/><Text style={css.h}>Enregistrement en cours</Text><Button symbol="mic" label="Arrêter et ajouter" primary run={()=>run('Ajout de la voix',voice)}/></View>}
    {busy==='Export natif en cours…'||output?<Exporting preparation={preparation} encoding={encoding} cover={picture(visualMedia)||picture(s.media.find((m:any)=>!m.gen&&m.type!=='audio'))} done={!!output} cancel={()=>{abort.current=true;engine.cancel()}} close={()=>{try{new File(output).delete()}catch{ /* déjà retiré */ }resultTo('')}} share={()=>shareAsync(output,{mimeType:'video/mp4'}).catch(fail)}/>:!!busy&&<View style={[StyleSheet.absoluteFill,css.stage,{backgroundColor:'#101016ed',gap:12}]}><ActivityIndicator color={gold}/><Text style={css.name}>{busy}</Text>{cancelPick&&<Button symbol="close" label="Annuler" run={cancelPick}/>}</View>}
  </View>
}
const css=StyleSheet.create({
  screen:{flex:1,backgroundColor:'#131319',paddingHorizontal:12,gap:10},
  row:{flexDirection:'row',alignItems:'center',gap:7,paddingVertical:3},
  wrap:{flexDirection:'row',gap:9,flexWrap:'wrap'},
  stage:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#1a1a22',borderRadius:17,overflow:'hidden'},
  time:{fontVariant:['tabular-nums']},
  play:{backgroundColor:gold,height:52,width:52,alignItems:'center',justifyContent:'center',borderRadius:26},
  brand:{color:'white',fontSize:32,fontWeight:'900',letterSpacing:-1.6},
  h:{color:'white',fontSize:21,fontWeight:'700'},name:{color:'white',fontWeight:'700',fontSize:15},muted:{color:'#aaaabd',fontSize:13,lineHeight:18},
  card:{padding:14,gap:12,borderRadius:22,backgroundColor:'#1d1d28'},
  input:{backgroundColor:'#111117',borderRadius:14,fontSize:17,color:'white',padding:14},
  sheet:{position:'absolute',bottom:0,left:-12,right:-12,backgroundColor:'#1c1c25',paddingHorizontal:14,paddingTop:8,paddingBottom:8,borderCurve:'continuous',borderTopLeftRadius:26,borderTopRightRadius:26}
})

function KeyGuide({clip,time,seek,close,toggle,smooth}:any){
  const {times,on,previous,next}=keyNav(clip,time)
  const active=edit.isActive(clip,time)
  const count=times.length
  const hint=!active?'Reviens dans le clip avec les flèches':!count?'Pose un losange pour fixer le départ':
    count===1?'Avance, puis déplace ou zoome l’image':
    count+' images clés  ·  Zoom '+Math.round(propsAt(clip,time).scale*100)+' %'
  return <View style={{position:'absolute',bottom:5,alignSelf:'center',alignItems:'center',borderRadius:18,backgroundColor:'#101019ec',paddingHorizontal:6,paddingTop:6}}>
    <Text style={{color:'#fff',fontSize:12}}>{hint}</Text>
    <View style={{flexDirection:'row',alignItems:'center'}}>
      <Tap id="earlier" access="Image clé précédente" disabled={previous==null&&active} run={()=>seek(previous??clip.start)}/>
      <Pressable accessibilityRole="button" disabled={!active} onPress={toggle} style={{padding:10,opacity:active?1:.4,flexDirection:'row',alignItems:'center',gap:4}}>
        <Icon id="diamond" color={on?gold:'white'} size={18}/><Text style={{color:on?gold:'white',fontWeight:'600'}}>{on?'Retirer':'Ajouter'}</Text>
      </Pressable>
      <Tap id="later" access="Image clé suivante" disabled={next==null&&active} run={()=>seek(next??clip.start)}/>
      <Tap id="play" access="Revoir le mouvement" disabled={count<2} run={()=>seek(times[0],true,times[count-1])}/>
      <Tap id="close" access="Fermer les images clés" run={close}/>
    </View>
    {canSmoothPositions(clip)&&<Pressable accessibilityRole="button" onPress={smooth} style={{padding:8,flexDirection:'row',gap:6}}>
      <Icon id="sliders" size={16} color={gold}/><Text style={{color:gold}}>Lisser les positions rapprochées</Text>
    </Pressable>}
  </View>
}

/** Courbes de vitesse : chaque tuile montre la vitesse au fil du plan (ligne pointillée : vitesse normale). */
function SpeedCurves({current,pick}:{current:string,pick:(id:string)=>void}){
  const W=96,H=46
  const svg=(id:string)=>{
    const pts=id==='none'?Array(24).fill(.2):curveSamples(id)
    const d=pts.map((v:number,i:number)=>(i?'L':'M')+(4+i/(pts.length-1)*(W-8)).toFixed(1)+' '+(H-4-v*(H-8)).toFixed(1)).join(' ')
    return `<svg viewBox="0 0 ${W} ${H}"><path d="M0 ${H-4-.2*(H-8)} H${W}" stroke="#ffffff30" stroke-dasharray="3 3"/><path d="${d}" fill="none" stroke="${gold}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`
  }
  const list:[string,string,string][]=[['none','Aucune','Vitesse constante'],...Object.entries(SPEED_CURVES).map(([k,v]:any)=>[k,v.name,v.hint] as [string,string,string])]
  return <ScrollView contentContainerStyle={{flexDirection:'row',flexWrap:'wrap',gap:10,paddingBottom:30}}>
    <Text style={{color:'#a1a1b3',fontSize:13,width:'100%'}}>Le plan est découpé en morceaux de vitesses différentes, lisibles partout (aperçu, export, Windows).</Text>
    {list.map(([id,name,hint])=><Pressable key={id} accessibilityRole="button" accessibilityLabel={name+' : '+hint} accessibilityState={{selected:current===id}} onPress={()=>pick(id)}
      style={{width:104,gap:4,padding:4,borderRadius:12,borderWidth:2,borderColor:current===id?gold:'#3a3946',backgroundColor:'#1d1c25'}}>
      <SvgXml xml={svg(id)} width={W} height={H}/>
      <Text style={{color:current===id?gold:'#e4e3ee',fontSize:12,fontWeight:'600',textAlign:'center'}}>{name}</Text></Pressable>)}
  </ScrollView>
}
