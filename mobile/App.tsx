import React,{useEffect,useState,useMemo,useRef,useCallback} from 'react'
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context'
import {View,Text,ScrollView,TextInput,StatusBar,Pressable,Alert,Platform,StyleSheet,ActivityIndicator,Modal,FlatList,AppState,Image} from 'react-native'
import {requireNativeViewManager} from 'expo-modules-core'
import * as Pick from 'expo-image-picker'
import * as Docs from 'expo-document-picker'
import {File,Paths} from 'expo-file-system'
import {shareAsync} from 'expo-sharing'
import {setAudioModeAsync} from 'expo-audio'
import {Timeline,Button,gold,clock} from './timeline'
import {s,projects,load,save,readArchive,archive,activate,Project,importAsset,root,engine} from './projects'
import {formats,aspect,buildPlan,transitions,layouts,assemble} from './model.mjs'
import * as edit from '../src/state.js'
import {adjacentBlock} from '../src/cut.js'
import {insertionPlan} from '../src/reorder.js'
import {musicIndex} from '../src/music.js'

const Monitor=requireNativeViewManager<any>('MotionEngine')
const ios=Platform.OS==='ios'
const songs=musicIndex(require('../src/freepd.json'))
const labels=['Fondu','Gauche','Droite','Haut','Bas','Blanc','Noir','Balayage','Zoom','Flou','Cercle']
const fail=(e:any)=>Alert.alert('MotionLab',e?.message||String(e))
export default function App(){
  return <SafeAreaProvider><StatusBar barStyle="light-content"/><SafeAreaView style={css.screen}><Studio/></SafeAreaView></SafeAreaProvider>
}
function Studio(){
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
    s.selectedId=id
    mark(n=>n+1)
  },[])
  function open(p:Project){
    setProject(p)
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
  const plan=useMemo(()=>{
    if(!project||!s.clips.length)return null
    try{
      const data=buildPlan(s,Platform.OS)
      return {raw:JSON.stringify({...data,root:root.uri}),warnings:data.warnings,length:data.length}
    }catch(e:any){return {raw:'',warnings:[e.message],length:edit.projectDuration()}}
  },[project,revision])
  async function importProject(){
    const result=await Docs.getDocumentAsync({copyToCacheDirectory:true})
    if(!result.canceled)open(await readArchive(new File(result.assets[0].uri)))
  }
  async function pick(audio=false,layout?:string){
    const assets=audio?await Docs.getDocumentAsync({type:'audio/*',multiple:true,copyToCacheDirectory:true}):
      await Pick.launchImageLibraryAsync({mediaTypes:['images','videos'],allowsMultipleSelection:true,orderedSelection:true,quality:1,videoExportPreset:Pick.VideoExportPreset.Passthrough})
    if(assets.canceled)return
    if(layout&&assets.assets.length!==(layouts as any)[layout].length)throw Error('Sélectionne exactement '+(layouts as any)[layout].length+' photos ou vidéos.')
    const media:Awaited<ReturnType<typeof importAsset>>[]=[]
    for(const a of assets.assets)media.push(await importAsset(a,audio?'audio':'type' in a&&a.type==='video'?'video':'image'))
    if(layout)commit(()=>assemble(layout,media))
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
  const len=plan?.length||0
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
  const formatsBar=<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={css.row}>{choices(formats,setFormat,format)}</ScrollView>
  return <>
    {!project?<ScrollView contentContainerStyle={{padding:14,gap:20}}>
      <Text style={css.brand}>Motion<Text style={{color:gold}}>Lab</Text></Text>
      <View style={css.card}>
        <Text style={css.h}>Nouvelle vidéo</Text>
        {formatsBar}
        <Button primary label="＋  Créer un projet" run={()=>show('Nouveau projet','Projet '+(list.length+1))}/>
        <Button label="Ouvrir un fichier .motionlab" run={()=>run('Ouverture du projet',importProject)}/>
      </View>
      <Text style={css.h}>Mes projets</Text>
      {!list.length&&<Text style={css.muted}>Tes montages enregistrés sur cet appareil apparaîtront ici.</Text>}
      <View style={css.wrap}>{list.map(p=><Pressable key={p.id} style={[css.card,{width:'48%'}]} onPress={()=>run('Ouverture',async()=>{await load(p.id);open(p)})}>
        <View style={{height:118,alignItems:'center',justifyContent:'center',backgroundColor:'#14141a',borderRadius:12,overflow:'hidden'}}>
          {p.cover?<Image source={{uri:p.cover}} style={StyleSheet.absoluteFill}/>:<Text style={{color:gold,fontSize:23}}>{p.aspect}</Text>}
        </View>
        <Text numberOfLines={1} style={css.name}>{p.name}</Text><Text style={css.muted}>{p.count} blocs</Text>
      </Pressable>)}</View>
    </ScrollView>:<>
      <View style={css.row}>
        <Button label="‹" access="Projets" run={()=>run('Enregistrement',async()=>{await save(project);setProject(null)})}/>
        <Text onPress={()=>show('Nom du projet',project.name)} numberOfLines={1} style={[css.name,{flex:1}]}>{project.name}</Text>
        <Button label="↶" access="Annuler" disabled={!edit.canUndo()} run={()=>commit(edit.undo)}/>
        <Button label="↷" access="Rétablir" disabled={!edit.canRedo()} run={()=>commit(edit.redo)}/>
        <Button primary label="↓" access="Exporter" run={()=>show('Exporter')}/>
      </View>
      <View style={css.stage} onLayout={e=>size(e.nativeEvent.layout)}>
        {plan?.raw&&w>0?<Monitor style={{width:w,height:w/ratio}} plan={plan.raw} command={command}
          onTick={({nativeEvent:e}:any)=>{if(!s.playing)return;if(e.ended)transport(Math.max(0,len-.001));else if(Number.isFinite(e.time)){s.time=e.time;tick(e.time)}}}
          onFailure={({nativeEvent:e}:any)=>{transport();setError(e.message)}}/>:
          <Button primary label="＋  Médias" run={()=>run('Import des médias',()=>pick())}/>}
      </View>
      {!!warnings&&<Text numberOfLines={2} style={{color:gold,fontSize:12}} onPress={()=>Alert.alert('Aperçu limité',warnings)}>Aperçu limité · {warnings}</Text>}
      <View style={[css.row,{justifyContent:'space-between'}]}>
        <View><Text style={css.name}>{clock(time)}</Text><Text style={css.muted}>{clock(len)}</Text></View>
        <Button label="|◀" access="Début" run={()=>transport(0)}/>
        <Pressable accessibilityRole="button" accessibilityLabel={playing?'Pause':'Lecture'} style={css.play} disabled={!plan?.raw||!!error} onPress={()=>transport(time>=len-.02?0:time,!playing)}>
          <Text style={{fontWeight:'900',fontSize:19,color:'#17171c'}}>{playing?'Ⅱ':'▶'}</Text>
        </Pressable>
        {[-1,1].map(d=><Button key={d} label={d<0?'−':'＋'} access={d<0?'Dézoomer':'Zoomer'} run={()=>{s.pps=Math.max(14,Math.min(240,s.pps*1.35**d));mark(n=>n+1)}}/>)}
      </View>
      <Timeline time={time} length={len} playing={playing} version={revision+':'+selection} select={select} seek={(t:number)=>transport(t)} add={()=>show('Médias')}/>
      <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={css.row}>
        {!c?<>
          <Button label="Médias" icon="▣" run={()=>show('Médias')}/>
          {ios&&<Button label="Modèles" icon="⊞" run={()=>show('Modèles')}/>}
          <Button label="Texte" icon="T" run={()=>show('Texte')}/>
          <Button label="Audio" icon="♫" run={()=>run('Import audio',()=>pick(true))}/>
          <Button label="Sons" icon="≋" run={()=>show('Musique')}/>
          <Button label="Format" icon="▤" run={()=>show('Format')}/>
        </>:<>
          <Button label="←" access="Outils" run={()=>select(null)}/>
          {c.linkId?<Button label="Délier" run={()=>commit(edit.unlinkSelected)}/>:<>
            {kind==='text'&&<Button label="Modifier" run={()=>show('Texte',c.text)}/>}
            {kind==='text'&&<Button label="Style" run={()=>show('Style')}/>}
            {ios&&kind!=='audio'&&<Button label="Animer" run={()=>show('Animer')}/>}
            {['image','video'].includes(kind)&&<Button label="Couleur" run={()=>show('Couleur')}/>}
            <Button label="Couper" icon="✂" disabled={!canCut} run={()=>commit(edit.splitSelected)}/>
            <Button label="Garder la fin" disabled={!canCut} run={()=>trim(true)}/>
            <Button label="Garder le début" disabled={!canCut} run={()=>trim(false)}/>
            {ios&&kind!=='audio'&&adjacentBlock(s,c)&&<Button label="Transition" run={()=>show('Transition')}/>}
            {['audio','video'].includes(kind)&&<Button label="Volume" run={()=>show('Volume')}/>}
            {kind==='video'&&<Button label="Séparer le son" run={()=>commit(()=>edit.extractAudio(c))}/>}
            {kind!=='audio'&&<Button label="Échelle" run={()=>show('Échelle')}/>}
            {!s.clips.some((x:any)=>x.linkId)&&<>
              <Button label="Avancer" run={()=>move(-1)}/><Button label="Reculer" run={()=>move(1)}/>
            </>}
            <Button label="Dupliquer" run={()=>commit(()=>edit.pasteClip(c,edit.clipEnd(c)))}/>
          </>}
          <Button label="Supprimer" run={()=>commit(edit.deleteSelected)}/>
        </>}
      </ScrollView></View>
    </>}
    <Modal transparent animationType="slide" visible={!!panel} onRequestClose={()=>panelTo('')}>
      <View style={{flex:1,justifyContent:'flex-end'}}>
        <Pressable style={[StyleSheet.absoluteFill,{backgroundColor:'#0007'}]} onPress={()=>panelTo('')}/>
        <View style={css.sheet}>
          <View style={css.row}><Text style={[css.h,{flex:1}]}>{panel}</Text><Button label="×" access="Fermer" run={()=>panelTo('')}/></View>
          {['Texte','Nouveau projet','Nom du projet','Musique'].includes(panel)&&<TextInput value={draft} style={css.input} onChangeText={setDraft} placeholder={panel==='Musique'?'Titre ou genre…':'Écrire ici…'} placeholderTextColor="#a1a1b3" autoFocus={panel!=='Musique'}/>}
          {panel==='Musique'?<FlatList data={songs.filter((a:any)=>(a.title+' '+a.group).toLowerCase().includes(draft.toLowerCase()))} keyExtractor={(a:any)=>a.id} renderItem={({item}:any)=><Button label={'＋  '+item.title+' · '+item.group} run={()=>run('Téléchargement',()=>music(item))}/>}/>:
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={css.wrap}>
            {(panel==='Nom du projet'||panel==='Nouveau projet')&&<Button primary label={project?'Enregistrer':'Créer'} disabled={!draft.trim()} run={()=>run('Enregistrement',async()=>{
              if(!project){activate();s.aspect=format}
              const p={id:project?.id||edit.newId('p'),name:draft.trim()}
              await save(p);open(p)
            })}/>}
            {panel==='Texte'&&<Button primary label="Valider" disabled={!draft.trim()} run={()=>kind==='text'?commit(()=>edit.setClipText(c,draft),true):commit(()=>edit.addText(draft,{size:70,color:'#ffffff',bold:true}))}/>}
            {panel==='Médias'&&<>
              <Button primary label="Importer des vidéos et photos" run={()=>run('Import des médias',()=>pick())}/>
              {s.media.map((m:any)=><Button key={m.id} label={'＋ '+m.name} run={()=>commit(()=>edit.appendClips([m.id]))}/>)}
            </>}
            {panel==='Format'&&choices(formats,v=>commit(()=>{s.aspect=v},true),s.aspect)}
            {panel==='Modèles'&&Object.entries(layouts).map(([name,cells])=><Button key={name} label={name+' · '+cells.length} run={()=>run('Création du modèle',()=>pick(false,name))}/>)}
            {panel==='Style'&&<>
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
            {panel==='Volume'&&choices(['0 %','25 %','50 %','75 %','100 %'],(_,i)=>commit(()=>edit.setClipVolume(c,i/4),true),c.volume*100+' %')}
            {panel==='Échelle'&&choices(['50 %','75 %','100 %','125 %','150 %','200 %'],v=>commit(()=>{c.scale=parseInt(v)/100},true),c.scale*100+' %')}
            {panel==='Transition'&&choices(['Aucune',...labels],(_,i)=>{
              commit(()=>{c.trans=i?{type:transitions[i-1],dur:.5}:null},true)
              transport(Math.max(0,c.start-.7),true)
            },labels[transitions.indexOf(c.trans?.type)]||'Aucune')}
            {panel==='Exporter'&&project&&<>
              <Button label="Projet .motionlab" run={()=>run('Création de la copie',async()=>shareAsync(await archive(project)))}/>
              {!warnings&&plan?.raw&&[720,1080].map(short=><Button primary key={short} label={'MP4 · '+short+'p'} run={()=>run('Export natif en cours…',async()=>{
                const result=await engine.render(JSON.stringify({...buildPlan(s,Platform.OS,short),root:root.uri}))
                await shareAsync(result,{mimeType:'video/mp4'})
              })}/>)}
              {!!warnings&&<Text style={css.muted}>Pour conserver ces effets, exporte ce projet depuis l’éditeur actuel. {warnings}</Text>}
            </>}
          </ScrollView>}
        </View>
      </View>
    </Modal>
    {!!busy&&<View style={[StyleSheet.absoluteFill,css.stage,{backgroundColor:'#101016ed',gap:12}]}><ActivityIndicator color={gold}/><Text style={css.name}>{busy}</Text></View>}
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
  sheet:{height:'66%',backgroundColor:'#1c1c25',padding:18,gap:12,paddingBottom:36,borderTopLeftRadius:26,borderTopRightRadius:26}
})
