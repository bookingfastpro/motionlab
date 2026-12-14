import React,{useEffect,useState} from 'react'
import {View,Text,Pressable,StyleSheet,Image,ScrollView,FlatList,useWindowDimensions} from 'react-native'
import {SvgXml} from 'react-native-svg'
import {LinearGradient} from 'expo-linear-gradient'
import {icons} from './generated/library'
import {collection} from './art.mjs'
import {thumbnail} from './graphics'
import {MONTAGES} from '../src/montages.js'
import {FILTERS} from '../src/filters.js'
import {movements} from '../src/movements.js'
import {formats,aspect} from './model.mjs'

const gold='#ffd54a'
export const tools=[['media','Médias'],['tpl','Modèles'],['fx','Effets +'],['text','Texte'],['spark','Éléments'],['captions','Sous-titres'],['voice','Son'],['audio','Audio'],['filter','Filtres'],['sliders','Réglages']]
export function Icon({id,size=23,color='#dddde8'}:any){
  return <SvgXml xml={(icons as any)[id]} color={color} width={size} height={size}/>
}
export function Tap({id,run,label,primary=false,disabled=false,access}:any){
  return <Pressable disabled={disabled} accessibilityLabel={access||label||id} accessibilityRole="button" onPress={run}
    style={({pressed})=>[u.tap,primary&&{backgroundColor:gold},label&&{minWidth:61,gap:5}, {opacity:disabled?.28:pressed?.52:1}]}>
    <Icon id={id} size={label?24:21} color={primary?'#17161d':'#c3c2d0'}/>
    {label&&<Text style={{fontSize:11,color:'#c3c2d0'}}>{label}</Text>}
  </Pressable>
}
export function Home({list,start,resume,load,menu,archive,format,setFormat}:any){
  const [all,expand]=useState(false)
  const {width}=useWindowDimensions()
  const wide=width>=760
  const actions=[['tpl','Modèles animés','60 mises en page','Modèles'],['captions','Sous-titres','Importer un fichier SRT','Sous-titres'],['media','Diaporama photo','Photos et musique','Médias'],['audio','Audio','Musique et bruitages','Son'],['text','Titre animé','Choisir une animation','Texte'],['folder','Ouvrir un fichier','Projet .motionlab','']]
  return <ScrollView contentContainerStyle={{paddingHorizontal:10,paddingTop:12,paddingBottom:54,gap:22}}>
    <View style={u.row}><Icon id="logo" size={34}/><Text style={[u.h,{flex:1}]}>Motion<Text style={{color:gold}}>Lab</Text></Text>
      {!!resume&&<Pressable onPress={resume}><Text style={u.sub}>Reprendre le montage</Text></Pressable>}
    </View>
    <View style={wide?u.row:{gap:18}}>
      <Text style={{color:'white',fontSize:wide?44:32,fontWeight:'800',letterSpacing:-1.3,flexShrink:1}}>Qu’est-ce qu’on monte aujourd’hui ?</Text>
      <View style={{gap:12,maxWidth:'100%',width:wide?385:'100%'}}>
        <Pressable onPress={()=>start('pick')}><LinearGradient colors={['#ffeaa0','#ffda52','#f4be32']} start={{x:0,y:0}} end={{x:1,y:.9}} style={[u.row,{padding:20,borderRadius:24,minHeight:108}]}>
          <View style={[u.tap,{borderRadius:18,backgroundColor:'#201c14',width:48,height:48}]}><Icon id="plus" color={gold} size={26}/></View>
          <View style={{flex:1,gap:4}}><Text style={[u.h,{color:'#17161b'}]}>Nouvelle vidéo</Text><Text style={{fontSize:13,color:'#564315'}}>Choisis tes vidéos et photos, elles se placent à la suite</Text></View>
        </LinearGradient></Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:7}}>{formats.map(f=><Pressable key={f} onPress={()=>setFormat(f)} style={[u.chip,format===f&&u.selected]}><Text style={{color:f===format?gold:'#bab9c7'}}>{f}</Text></Pressable>)}</ScrollView>
      </View>
    </View>
    <View style={u.row}><Text style={u.h}>Mes projets</Text><Text style={[u.sub,{flex:1}]}>{list.length}</Text>
      {list.length>2&&<Text style={{color:gold}} onPress={()=>expand(!all)}>{all?'Réduire':'Tout voir'}</Text>}
    </View>
    {!list.length?<Text style={u.sub}>Tes montages enregistrés apparaîtront ici.</Text>:
      <ScrollView horizontal={!all} showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:'row',flexWrap:all?'wrap':'nowrap',gap:13}}>
        {list.map((p:any)=><Pressable key={p.id} onPress={()=>load(p)} style={{width:wide?162:118,gap:5}}>
          <View style={{height:wide?180:146,justifyContent:'center',alignItems:'center'}}>
            <View style={{aspectRatio:aspect(p.aspect),width:Math.min(wide?162:118,(wide?180:146)*aspect(p.aspect)),overflow:'hidden',borderRadius:14,backgroundColor:'#282832',alignItems:'center',justifyContent:'center'}}>
              {p.cover?<Image source={{uri:p.cover}} style={StyleSheet.absoluteFill}/>:<Icon id="media"/>}
              <Text style={{position:'absolute',bottom:5,right:5,fontSize:10,backgroundColor:'#000a',padding:3,color:'white'}}>{p.duration}</Text>
            </View>
          </View>
          <View style={u.row}><Text numberOfLines={1} style={{color:'white',flex:1,fontWeight:'600'}}>{p.name}</Text><Pressable hitSlop={9} onPress={e=>{e.stopPropagation();menu(p)}}><Icon id="dots" size={17}/></Pressable></View>
          <Text style={u.sub}>{p.aspect}  ·  {p.count} blocs</Text>
        </Pressable>)}
      </ScrollView>}
    <Text style={u.h}>Pour bien démarrer</Text>
    <View style={{flexDirection:'row',gap:10,flexWrap:'wrap'}}>{actions.map(([id,label,hint,tool])=>
      <Pressable key={label} onPress={()=>tool?start(tool):archive()} style={[u.card,{width:wide?'31%':'48%',minHeight:105}]}>
        <Icon id={id} color={gold}/><Text style={u.name}>{label}</Text><Text style={u.sub}>{hint}</Text>
      </Pressable>)}</View>
  </ScrollView>
}
const soundList=require('../src/soundCatalog.json').filter((x:any)=>x.id.startsWith('fx-'))
export const library:Record<string,any[]>={...collection,'Modèles':MONTAGES,'Filtres':FILTERS,'Effets +':movements,'Bruitages':soundList}
const thumbs=new Map()
function Sample({item}:any){
  const [uri,set]=useState(thumbs.get(item))
  useEffect(()=>{
    let live=true
    if(!thumbs.has(item))thumbnail(item).then(src=>{thumbs.set(item,src);if(live)set(src)}).catch(()=>{})
    return ()=>{live=false}
  },[item])
  return uri?<Image style={{width:'100%',aspectRatio:320/202}} source={{uri}}/>:<View style={{height:54}}/>
}
export function Gallery({title,choose,children}:any){
  const [category,categoryTo]=useState('Tous')
  const data=library[title]
  const groups=['Tous',...new Set(data.map(a=>a.cat||a.group))]
  const columns=Math.max(2,Math.min(6,Math.floor((useWindowDimensions().width-24)/108)))
  return <>
    {children}
    <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>
      {groups.map(key=><Pressable key={key} style={[u.chip,key===category&&u.selected]} onPress={()=>categoryTo(key)}><Text style={{color:key===category?gold:'#cccbd9'}}>{key}</Text></Pressable>)}
    </ScrollView></View>
    <FlatList key={columns} numColumns={columns} initialNumToRender={12} windowSize={3} data={category==='Tous'?data:data.filter(x=>(x.cat||x.group)===category)}
      keyboardShouldPersistTaps="handled" keyExtractor={a=>a.id||a.name} renderItem={({item:a})=>
        <Pressable style={{width:100/columns+'%' as any,padding:3}} onPress={()=>choose(a)}>
          <View style={[u.card,{alignItems:'center',padding:7,flex:1}]}>
            {a.style?<Sample item={a}/>:<Icon color={gold} id={title==='Bruitages'?'audio':title==='Filtres'?'filter':title==='Modèles'?'tpl':'fx'}/>}
            <Text numberOfLines={2} style={[u.name,{textAlign:'center',fontSize:12}]}>{a.name||a.title}</Text>
            {!!a.slots&&<Text style={u.sub}>{a.slots} médias · {a.dur} s</Text>}
          </View>
        </Pressable>}/>
  </>
}
const u=StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',gap:10},
  chip:{backgroundColor:'#262630',borderRadius:14,paddingHorizontal:12,paddingVertical:9,borderColor:'transparent',borderWidth:1},
  selected:{backgroundColor:'#342f22',borderColor:'#887032'},
  tap:{minHeight:40,minWidth:39,borderRadius:13,justifyContent:'center',alignItems:'center',padding:6},
  card:{padding:14,backgroundColor:'#24242f',borderRadius:16,gap:7},
  sub:{fontSize:12,color:'#a2a1b3'},name:{color:'white',fontWeight:'600',fontSize:14},
  h:{fontSize:21,fontWeight:'800',color:'white',letterSpacing:-.6}
})
