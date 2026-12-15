import React,{useEffect,useState} from 'react'
import {View,Text,Image,Pressable,StyleSheet,FlatList,ScrollView,TextInput,useWindowDimensions,ActivityIndicator,Alert} from 'react-native'
import {useAudioPlayer,useAudioPlayerStatus,type AudioPlayer} from 'expo-audio'
import {File} from 'expo-file-system'
import {posters,sounds,fonts} from './generated/library'
import {useFonts} from 'expo-font'
import {Icon} from './ui'
import {s,root} from './projects'
import {musicIndex} from '../src/music.js'

const gold='#ffda52'
const music=musicIndex(require('../src/freepd.json'))
const fx=require('../src/soundCatalog.json').filter((x:any)=>x.id.startsWith('fx-'))
const time=(d:number)=>Math.floor(d/60)+':'+String(Math.floor(d%60)).padStart(2,'0')
export const picture=(m:any)=>m?.thumb||(m?.type==='image'&&m.file?new File(root,m.file).uri:undefined)

function Typeface({name,selected,example,onPick}:any){
  const alias='ML-'+name
  const [ready]=useFonts({[alias]:(fonts as any)[name]})
  return <Pressable onPress={()=>onPick(name)} accessibilityRole="button" accessibilityState={{selected}} style={[st.row,{padding:11,backgroundColor:selected?'#393326':'#262631',borderRadius:13,marginBottom:6}]}>
    <View style={{flex:1,gap:5}}>
      <Text style={{color:selected?gold:'#a9a9bb',fontSize:12}}>{name}</Text>
      <Text numberOfLines={1} style={{color:'white',fontSize:21,fontFamily:ready?alias:undefined}}>{example||'MotionLab'}</Text>
    </View>
    {selected&&<Icon id="check" color={gold}/>}
  </Pressable>
}
export function FontBrowser({clip,onPick}:any){
  const [query,search]=useState('')
  const list=Object.keys(fonts).filter(name=>name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <TextInput value={query} onChangeText={search} style={st.input} placeholder={'Rechercher parmi '+Object.keys(fonts).length+' polices'} placeholderTextColor="#a1a1b3" clearButtonMode="while-editing"/>
    <FlatList keyboardShouldPersistTaps="handled" data={list} windowSize={3} initialNumToRender={5} maxToRenderPerBatch={4}
      keyExtractor={name=>name} renderItem={({item})=><Typeface name={item} example={clip.text} selected={item===clip.style?.font} onPick={onPick}/>}/>
  </>
}

export function Chips({values,selected,onPick}:any){
  return <View style={{flexShrink:0}}><ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:6}}>
    {values.map((v:string)=><Pressable accessibilityRole="button" accessibilityState={{selected:v===selected}} key={v} onPress={()=>onPick(v)} style={[st.chip,v===selected&&{backgroundColor:'#433822'}]}><Text style={{color:v===selected?gold:'#c3c4d2',fontSize:13,fontWeight:'600'}}>{v}</Text></Pressable>)}
  </ScrollView></View>
}
function Action({icon,text,press,disabled}:any){
  return <Pressable disabled={disabled} accessibilityRole="button" onPress={press} style={({pressed})=>[st.row,{opacity:disabled?.34:pressed?.7:1,borderRadius:14,justifyContent:'center',paddingHorizontal:11,minHeight:44,backgroundColor:gold}]}>
    <Icon id={icon} color="#191916" size={19}/><Text style={{color:'#191916',fontWeight:'700'}}>{text}</Text>
  </Pressable>
}
export function MediaGrid({model,add,photos,files}:any){
  const [picked,set]=useState<any[]>([])
  const [kind,pick]=useState('Tous')
  const categories:any={'Vidéos':'video','Photos':'image','Audio':'audio'}
  const data=s.media.filter((m:any)=>!m.gen&&(!model||m.type!=='audio')&&(kind==='Tous'||m.type===categories[kind]))
  const columns=Math.max(3,Math.min(7,Math.floor(useWindowDimensions().width/108)))
  return <>
    {model?<View style={st.row}>
      <Image resizeMode="contain" source={(posters as any)[model.id]} style={{height:64,width:46,borderRadius:8}}/>
      <View style={{flex:1,gap:4}}><Text style={st.title}>{model.name}</Text><Text style={st.small}>Choisis {model.slots} médias dans l’ordre des cadres</Text></View>
    </View>:<Chips values={['Tous',...Object.keys(categories)]} selected={kind} onPick={pick}/>}
    <FlatList key={columns} numColumns={columns} data={[{id:'import'},...data]} keyExtractor={m=>m.id} windowSize={4}
      renderItem={({item:m})=>{
        const i=picked.indexOf(m),importing=m.id==='import',uri=picture(m)
        return <Pressable accessibilityRole="button" accessibilityLabel={importing?'Importer':m.name} onPress={()=>{
          if(importing){
            if(model&&picked.length===model.slots)return add(picked)
            return kind==='Audio'?files():photos(model?picked:[])
          }
          if(i>=0)set(picked.filter(x=>x!==m))
          else if(!model||picked.length<model.slots)set([...picked,m])
        }} style={{width:100/columns+'%' as any,padding:3}}>
          <View style={[st.tile,i>=0&&{borderColor:gold},importing&&{backgroundColor:'#343025',borderColor:'#65562d',borderStyle:'dashed'}]}>
            {importing?<><Icon id={model&&picked.length===model.slots?'check':'upload'} color={gold}/><Text style={[st.small,{color:gold}]}>{model&&picked.length===model.slots?'Créer':'Importer'}</Text></>:<>
              {uri?<Image source={{uri}} resizeMode="contain" style={{width:'100%',height:'100%'}}/>:<Icon id={m.type==='audio'?'audio':'media'}/>}
              <View style={[st.badge,i>=0&&{backgroundColor:gold}]}>{i>=0?<Text style={{color:'#141419',fontWeight:'800'}}>{i+1}</Text>:<Icon id="plus" color="white" size={15}/>}</View>
              <View style={st.tag}><Text numberOfLines={1} style={{color:'white',fontSize:11}}>{m.type==='audio'?m.name:m.duration?time(m.duration):'Photo'}</Text></View>
            </>}
          </View>
        </Pressable>
      }}/>
    <Action icon={model?'play':'plus'} text={model?'Aperçu du modèle  ·  '+picked.length+'/'+model.slots:'Ajouter'+(picked.length?'  ·  '+picked.length:'')} disabled={model?picked.length!==model.slots:!picked.length} press={()=>add(picked)}/>
  </>
}

// Seule la ligne en écoute reçoit les mises à jour de la position.
function Listening({item,player}:{item:any,player:AudioPlayer}){
  const status=useAudioPlayerStatus(player)
  const elapsed=Math.max(0,status.currentTime||0)
  const duration=status.duration||item.seconds||0
  const progress=duration>0?Math.min(1,elapsed/duration):0
  const short=duration>0&&duration<10
  const clock=(n:number)=>short?n.toFixed(1).replace('.',','):time(n)
  return <>
    <View style={[st.round,{backgroundColor:'#49412b'}]}>
      {status.isBuffering||!status.isLoaded?<ActivityIndicator color={gold}/>:<Icon id="pause" color={gold} size={17}/>}
    </View>
    <View style={st.soundInfo}>
      <Text numberOfLines={1} style={[st.title,{color:gold}]}>{item.title}</Text>
      <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
        <View style={{flex:1,height:3,backgroundColor:'#3c3b4b',borderRadius:3}}>
          <View style={{height:3,backgroundColor:gold,width:`${progress*100}%`,borderRadius:3}}/>
        </View>
        <Text numberOfLines={1} style={[st.soundDetail,{fontVariant:['tabular-nums']}]}>{clock(elapsed)} / {duration?clock(duration):'–:––'}{short?' s':''}</Text>
      </View>
    </View>
  </>
}
export function SoundBrowser({audio,add,files,voice}:any){
  const [tab,change]=useState(audio?'Mes fichiers':'Musique')
  const [group,select]=useState('Tous')
  const [q,query]=useState('')
  const [current,listen]=useState<any>(null)
  const local=tab==='Mes fichiers'
  const all=local?s.media.filter((m:any)=>m.type==='audio').map((m:any)=>({...m,title:m.name,seconds:m.duration,local:new File(root,m.file).uri})):tab==='Musique'?music:fx
  const filtered=all.filter((m:any)=>(group==='Tous'||group===m.group)&&(m.title+' '+(m.group||'')).toLowerCase().includes(q.trim().toLowerCase()))
  // Le lecteur reste monté si FlatList recycle la ligne pendant le défilement.
  const activeId=current&&filtered.some((a:any)=>a.id===current.id)?current.id:null
  const player=useAudioPlayer(activeId?(current.url||current.local||(sounds as any)[activeId]):null,{updateInterval:100})
  useEffect(()=>{
    if(!current)return
    if(!activeId){listen(null);return}
    const stop=()=>listen((track:any)=>track===current?null:track)
    const listener=player.addListener('playbackStatusUpdate',status=>{if(status.didJustFinish)stop()})
    const timer=setTimeout(()=>{
      if(!player.isLoaded){stop();Alert.alert('Écoute indisponible','Vérifie ta connexion puis réessaie.')}
    },15000)
    player.play()
    return ()=>{clearTimeout(timer);listener.remove()}
  },[player,current,activeId])
  return <>
    <Chips values={['Musique','Bruitages','Mes fichiers']} selected={tab} onPick={(t:string)=>{change(t);select('Tous');query('');listen(null)}}/>
    {local?<View style={st.row}><Action icon="upload" text="Importer" press={()=>{listen(null);files()}}/>{voice&&<Action icon="mic" text="Voix off" press={()=>{listen(null);voice()}}/>}</View>:<>
      <TextInput value={q} placeholder="Rechercher un son ou un genre" placeholderTextColor="#9796a8" onChangeText={query} style={st.input} clearButtonMode="while-editing"/>
      <Chips values={['Tous',...new Set(all.map((m:any)=>m.group))]} selected={group} onPick={select}/>
    </>}
    <FlatList key={tab+group+q} data={filtered} keyboardShouldPersistTaps="handled" initialNumToRender={8} windowSize={4} keyExtractor={(a:any)=>a.id}
      ListEmptyComponent={<Text style={st.small}>{local?'Tes fichiers audio importés apparaîtront ici.':'Aucun résultat'}</Text>}
      renderItem={({item:a}:any)=>{
        const active=activeId===a.id
        const caption=a.seconds?(a.seconds<10?Number(a.seconds.toFixed(2))+' s':time(a.seconds)):(a.bytes/1e6).toFixed(1)+' Mo'
        return <View style={[st.row,{paddingVertical:8,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:'#363640'}]}>
          <Pressable accessibilityRole="button" accessibilityLabel={(active?'Arrêter l’écoute de ':'Écouter ')+a.title} style={[st.row,{flex:1}]} onPress={()=>listen(active?null:a)}>
            {active?<Listening item={a} player={player}/>:<>
              <View style={st.round}><Icon size={17} id="play" color="#ddddea"/></View>
              <View style={st.soundInfo}>
                <Text numberOfLines={1} style={st.title}>{a.title}</Text>
                <Text numberOfLines={1} style={st.soundDetail}>{a.group||'Audio'}  ·  {caption}{a.url?'  ·  CC0':''}</Text>
              </View>
            </>}
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={'Ajouter '+a.title} style={[st.round,{backgroundColor:gold,width:35,height:35}]} hitSlop={5} onPress={()=>{listen(null);add(a)}}><Icon id="plus" color="#15151b" size={18}/></Pressable>
        </View>
      }}/>
  </>
}
const st=StyleSheet.create({
  row:{flexDirection:'row',gap:10,alignItems:'center'},
  soundInfo:{flex:1,gap:4},
  soundDetail:{color:'#acabbc',fontSize:12,lineHeight:16},
  tile:{aspectRatio:1,borderRadius:13,borderWidth:2,borderColor:'transparent',overflow:'hidden',alignItems:'center',justifyContent:'center',gap:5,backgroundColor:'#333340'},
  badge:{position:'absolute',top:5,right:5,borderRadius:14,width:24,height:24,backgroundColor:'#11111cbd',alignItems:'center',justifyContent:'center'},
  tag:{position:'absolute',bottom:5,left:5,paddingHorizontal:6,paddingVertical:3,maxWidth:'90%',backgroundColor:'#0e0e17aa',borderRadius:6},
  chip:{backgroundColor:'#2b2b37',borderRadius:14,paddingHorizontal:13,paddingVertical:8},
  round:{width:42,height:42,borderRadius:21,backgroundColor:'#303040',justifyContent:'center',alignItems:'center'},
  title:{fontSize:14,color:'#f7f7ff',fontWeight:'600'},small:{fontSize:12,color:'#acabbc'},
  input:{backgroundColor:'#12121a',paddingHorizontal:14,minHeight:40,borderRadius:12,color:'#fff'}
})
