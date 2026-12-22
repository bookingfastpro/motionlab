import {LUTS} from '../src/luts.js'
import React,{useEffect,useState} from 'react'
import {Platform,ActivityIndicator,Animated,Easing,View,Text,TextInput,Pressable,StyleSheet,Image,ScrollView,FlatList,useWindowDimensions} from 'react-native'
import {SvgXml} from 'react-native-svg'
import {LinearGradient} from 'expo-linear-gradient'
import {icons,posters} from './generated/library'
import {collection} from './art.mjs'
import {thumbnail,modelScene} from './graphics'
import {MONTAGES} from '../src/montages.js'
import {FILTERS} from '../src/filters.js'
import {movements,motionPose} from '../src/movements.js'
import {Skia,SkiaPictureView} from '@shopify/react-native-skia'
import {File} from 'expo-file-system'
import {samplePixels,swatch} from './swatches.mjs'
import {Chips} from './library'
import {demoTime} from './controls.mjs'
import {drawDemo} from '../src/demoArt.js'
import {render} from './art.mjs'
import {animFx} from '../src/effects.js'
export const AutoDemo=React.createContext(true)
const scenes:string[]=[]
export function scene(n=0){
  if(!scenes[n]){
    const data=render(Skia,new Map(),320,320,(g:any)=>drawDemo(g,320,320,!!n))
    scenes[n]='data:image/png;base64,'+require('buffer').Buffer.from(data).toString('base64')
  }
  return scenes[n]
}
import {formats,aspect} from './model.mjs'
import {FORMATS as DESIGN_FORMATS} from '../src/design/model.js'

const gold='#ffd54a'
export const tools=[['media','Médias'],['tpl','Modèles'],['text','Texte'],['spark','Éléments'],['captions','Sous-titres'],['voice','Son'],['sliders','Réglages']]
export function Icon({id,size=23,color='#dddde8'}:any){
  return <SvgXml xml={(icons as any)[id]} color={color} width={size} height={size}/>
}
export function Tap({id,run,label,primary=false,disabled=false,access}:any){
  return <Pressable disabled={disabled} hitSlop={4} accessibilityLabel={access||label||id} accessibilityRole="button" accessibilityState={{disabled}} onPress={run}
    style={({pressed})=>[u.tap,primary&&{backgroundColor:gold},label&&{minWidth:64,minHeight:52,gap:5}, {opacity:disabled?.28:pressed?.52:1}]}>
    <Icon id={id} size={label?24:21} color={primary?'#17161d':id==='trash'?'#ff8490':'#dedeea'}/>
    {label&&<Text numberOfLines={1} maxFontSizeMultiplier={1.35} style={{fontSize:12,color:id==='trash'?'#ff8490':'#d2d2df'}}>{label}</Text>}
  </Pressable>
}
export function Home({list,start,resume,load,menu,archive,format,setFormat,designs=[],newImage,openDesign,designMenu}:any){
  const [all,expand]=useState(false)
  const [formatsOpen,showFormats]=useState(false)
  const {width}=useWindowDimensions()
  const wide=width>=760
  const actions=[['tpl','Modèles animés','91 mises en page','Modèles'],['captions','Sous-titres','Importer un fichier SRT','Sous-titres'],['media','Diaporama photo','Photos et musique','Médias'],['audio','Audio','Musique et bruitages','Son'],['text','Titre animé','Choisir une animation','Texte'],['folder','Ouvrir un fichier','Projet .motionlab','']]
  return <ScrollView contentContainerStyle={{paddingHorizontal:wide?32:18,paddingTop:12,paddingBottom:64,gap:26,width:'100%',maxWidth:1180,alignSelf:'center'}}>
    <View style={u.row}><Icon id="logo" size={34}/><Text style={[u.h,{flex:1}]}>Motion<Text style={{color:gold}}>Lab</Text></Text>
      {!!resume&&<Pressable onPress={resume} hitSlop={6} accessibilityRole="button" style={({pressed})=>[u.chip,{minHeight:40,justifyContent:'center',opacity:pressed?.6:1}]}><Text style={{color:'#ecebf2',fontWeight:'600',fontSize:13}}>Reprendre le montage</Text></Pressable>}
    </View>
    <View style={wide?u.row:{gap:18}}>
      <Text style={{color:'white',fontSize:wide?44:32,fontWeight:'800',letterSpacing:-1.3,flexShrink:1}}>Qu’est-ce qu’on monte aujourd’hui ?</Text>
      <View style={{gap:12,maxWidth:'100%',width:wide?385:'100%'}}>
        <Pressable onPress={()=>start('pick')} accessibilityRole="button" accessibilityLabel="Nouvelle vidéo" accessibilityHint="Choisis tes vidéos et photos"><LinearGradient colors={['#ffeaa0','#ffda52','#f4be32']} start={{x:0,y:0}} end={{x:1,y:.9}} style={[u.row,{padding:20,borderRadius:24,minHeight:108}]}>
          <View style={[u.tap,{borderRadius:18,backgroundColor:'#201c14',width:48,height:48}]}><Icon id="plus" color={gold} size={26}/></View>
          <View style={{flex:1,gap:4}}><Text style={[u.h,{color:'#17161b'}]}>Nouvelle vidéo</Text><Text style={{fontSize:13,color:'#564315'}}>Choisis tes vidéos et photos, elles se placent à la suite</Text></View>
        </LinearGradient></Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:7}}>{formats.map(f=><Pressable key={f} onPress={()=>setFormat(f)} accessibilityRole="button" accessibilityLabel={'Format '+f} accessibilityState={{selected:format===f}} style={[u.chip,{minHeight:40,justifyContent:'center'},format===f&&u.selected]}><Text style={{color:f===format?gold:'#bab9c7'}}>{f}</Text></Pressable>)}</ScrollView>
        {newImage&&<Pressable onPress={()=>showFormats(!formatsOpen)} accessibilityRole="button" accessibilityLabel="Nouvelle image" accessibilityState={{expanded:formatsOpen}}><LinearGradient colors={['#7a5cff','#c792ff']} start={{x:0,y:0}} end={{x:1,y:.9}} style={[u.row,{padding:20,borderRadius:24,minHeight:96}]}>
          <View style={[u.tap,{borderRadius:18,backgroundColor:'#ffffff33',width:48,height:48}]}><Icon id="plus" color="#fff" size={26}/></View>
          <View style={{flex:1,gap:4}}><Text style={[u.h,{color:'#fff'}]}>Nouvelle image</Text><Text style={{fontSize:13,color:'#f1ecff'}}>Publication, story, affiche, flyer, miniature… avec des modèles</Text></View>
        </LinearGradient></Pressable>}
        {formatsOpen&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{DESIGN_FORMATS.map((f:any)=><Pressable key={f.id} onPress={()=>{showFormats(false);newImage(f)}} accessibilityRole="button" style={[u.chip,{minHeight:40,justifyContent:'center'}]}><Text style={{color:'#e3e2ee'}}>{f.name}</Text></Pressable>)}</View>}
      </View>
    </View>
    <View style={u.row}><Text style={u.h}>Mes projets</Text><Text style={[u.sub,{flex:1}]}>{list.length}</Text>
      {list.length>2&&<Pressable hitSlop={10} accessibilityRole="button" onPress={()=>expand(!all)}><Text style={{color:gold,fontWeight:'600'}}>{all?'Réduire':'Tout voir'}</Text></Pressable>}
    </View>
    {!list.length?<View style={[u.card,u.row,{borderWidth:1,borderStyle:'dashed',borderColor:'#4a4955',backgroundColor:'#1c1b23',paddingVertical:18}]}><Icon id="media" color="#8d8a9c"/><Text style={[u.sub,{flex:1,fontSize:14,lineHeight:20}]}>Tes montages enregistrés apparaîtront ici. Commence par une nouvelle vidéo.</Text></View>:
      <ScrollView horizontal={!all} showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:'row',flexWrap:all?'wrap':'nowrap',gap:13}}>
        {list.map((p:any)=><Pressable key={p.id} onPress={()=>load(p)} accessibilityRole="button" accessibilityLabel={'Ouvrir '+p.name+', '+p.duration} style={{width:wide?162:118,gap:5}}>
          <View style={{height:wide?180:146,justifyContent:'center',alignItems:'center'}}>
            <View style={{aspectRatio:aspect(p.aspect),width:Math.min(wide?162:118,(wide?180:146)*aspect(p.aspect)),overflow:'hidden',borderRadius:14,backgroundColor:'#282832',alignItems:'center',justifyContent:'center'}}>
              {p.cover?<Image source={{uri:p.cover}} resizeMode="contain" style={u.full}/>:<Icon id="media"/>}
              <Text style={{position:'absolute',bottom:6,right:6,fontSize:11,fontWeight:'600',backgroundColor:'#0a0a0eb8',paddingHorizontal:6,paddingVertical:3,borderRadius:8,overflow:'hidden',color:'white',fontVariant:['tabular-nums']}}>{p.duration}</Text>
            </View>
          </View>
          <View style={u.row}><Text numberOfLines={1} style={{color:'white',flex:1,fontWeight:'600'}}>{p.name}</Text><Pressable hitSlop={14} accessibilityRole="button" accessibilityLabel={'Options de '+p.name} onPress={e=>{e.stopPropagation();menu(p)}}><Icon id="dots" size={18}/></Pressable></View>
          <Text style={u.sub}>{p.aspect}  ·  {p.count} blocs</Text>
        </Pressable>)}
      </ScrollView>}
    {designs.length>0&&<><Text style={u.h}>Mes images</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:13}}>{designs.map((p:any)=><Pressable key={p.id} onPress={()=>openDesign(p.id)} onLongPress={()=>designMenu(p)} accessibilityRole="button" accessibilityLabel={'Ouvrir l’image '+p.name} style={{width:wide?162:118,gap:5}}>
        <View style={{height:wide?180:146,justifyContent:'center',alignItems:'center'}}><View style={{aspectRatio:p.w/p.h,width:Math.min(wide?162:118,(wide?180:146)*p.w/p.h),overflow:'hidden',borderRadius:14,backgroundColor:'#282832'}}>
          {p.cover?<Image source={{uri:p.cover}} style={u.full}/>:null}
          <Text style={{position:'absolute',top:6,left:6,fontSize:11,fontWeight:'700',backgroundColor:'#8b6cff',color:'white',paddingHorizontal:6,paddingVertical:2,borderRadius:6,overflow:'hidden'}}>Image</Text></View></View>
        <View style={u.row}><Text numberOfLines={1} style={{color:'white',flex:1,fontWeight:'600'}}>{p.name}</Text><Pressable hitSlop={14} accessibilityRole="button" accessibilityLabel={'Options de '+p.name} onPress={e=>{e.stopPropagation();designMenu(p)}}><Icon id="dots" size={18}/></Pressable></View>
        <Text style={u.sub}>{p.pages>1?p.pages+' pages':'Image'}</Text>
      </Pressable>)}</ScrollView></>}
    <Text style={u.h}>Pour bien démarrer</Text>
    <View style={{flexDirection:'row',gap:10,flexWrap:'wrap',justifyContent:'space-between'}}>{actions.map(([id,label,hint,tool])=>
      <Pressable key={label} onPress={()=>tool?start(tool):archive()} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} style={({pressed})=>[u.card,{width:wide?'32%':'48%',minHeight:112,opacity:pressed?.7:1}]}>
        <View style={{width:38,height:38,borderRadius:12,backgroundColor:'#2b2a35',alignItems:'center',justifyContent:'center'}}><Icon id={id} color={gold} size={21}/></View><Text style={u.name}>{label}</Text><Text style={u.sub}>{hint}</Text>
      </Pressable>)}</View>
  </ScrollView>
}
import {accents} from '../src/accents.js'
export const library:Record<string,any[]>={...collection,'Superpositions':accents,LUT:LUTS,'Modèles':MONTAGES,'Filtres':FILTERS,'Effets +':movements}
const thumbs=new Map()
function Sample({item}:any){
  const [uri,set]=useState(thumbs.get(item))
  useEffect(()=>{
    let live=true
    if(!thumbs.has(item))thumbnail(item).then(src=>{thumbs.set(item,src);if(live)set(src)}).catch(()=>{})
    return ()=>{live=false}
  },[item])
  return uri?<Image style={u.full} resizeMode="contain" source={{uri}}/>:<View style={{height:54}}/>
}
export function usePixels(uri:string|undefined,filters:boolean,full:boolean|'cover'=false){
  const [source,pixels]=useState<any>(null)
  useEffect(()=>{
    if(!filters)return
    let live=true
    async function prepare(){
      const bytes=uri?.startsWith('data:')?new Uint8Array(require('buffer').Buffer.from(uri.split(',')[1],'base64')):
        uri?await new File(uri).bytes():undefined
      if(live){const data=samplePixels(Skia,bytes,full);pixels(data?{pixels:data,results:new Map(),uri}:null)}
    }
    prepare().catch(()=>{if(live)pixels(full?null:{pixels:samplePixels(Skia,null),results:new Map()})})
    return ()=>{live=false}
  },[uri,filters,full])
  return full&&source?.uri!==uri?null:source
}
// Étaler le calcul des LUT sur plusieurs images, sans ralentir le défilement.
const pendingLuts=new Set<()=>void>()
let lutFrame=0
function nextLut(){
  const job=pendingLuts.values().next().value
  if(job){pendingLuts.delete(job);job()}
  lutFrame=pendingLuts.size?requestAnimationFrame(nextLut):0
}
export function FilterSample({source,id,color,lut=false,queue=lut}:any){
  const [uri,set]=useState('')
  useEffect(()=>{
    if(!source)return
    let live=true
    const paint=()=>{
      if(!live)return
      try{
        if(!source.results.has(id))source.results.set(id,swatch(Skia,source.pixels,id,color,lut))
        set(source.results.get(id))
      }catch{set('')}
    }
    if(queue&&!source.results.has(id)){
      pendingLuts.add(paint)
      if(!lutFrame)lutFrame=requestAnimationFrame(nextLut)
      return ()=>{live=false;pendingLuts.delete(paint)}
    }
    const handle=requestAnimationFrame(paint)
    return ()=>{live=false;cancelAnimationFrame(handle)}
  },[source,id,lut])
  return uri?<Image style={u.full} resizeMode="contain" source={{uri}}/>:<Icon id="filter"/>
}

export function AnimatedSample({id,uri,kind,children}:any){
  const running=React.useContext(AutoDemo)
  const [progress]=useState(()=>new Animated.Value(0))
  const [box,size]=useState({width:0,height:0})
  useEffect(()=>{
    if(!running){progress.setValue(.48);return}
    progress.setValue(0)
    const loop=Animated.loop(Animated.timing(progress,{toValue:1,duration:2600,easing:Easing.linear,useNativeDriver:true,isInteraction:false}))
    loop.start()
    return ()=>loop.stop()
  },[running])
  const animation=React.useMemo(()=>{
    if(kind==='pan')return {transform:[{scale:progress.interpolate({inputRange:[0,.5,1],outputRange:[1,1.08,1]})}]}
    const poses=Array.from({length:157},(_,i)=>{
      const t=i/60
      if(kind)return animFx({start:0,in:0,out:2.6,speed:1,[kind]:{type:id,dur:1.45,speed:1}},t)
      return motionPose({id},t,2.6)!
    })
    const inputRange=poses.map((_,i)=>i/156)
    const at=(key:string,k=1,unit='')=>progress.interpolate({inputRange,outputRange:poses.map((p:any)=>unit?p[key]*k+unit:p[key]*k)})
    return {opacity:at('alpha'),transform:[{translateX:at('dx',box.width)},{translateY:at('dy',box.height)},{rotate:at('rot',1,'deg')},{scale:at('scale')},{scaleX:at('sx')},{scaleY:at('sy')}]}
  },[id,kind,progress,box.width,box.height])
  return <Animated.View onLayout={e=>size(e.nativeEvent.layout)} style={[u.full,animation]}>
    {children||<Image resizeMode="cover" source={{uri}} style={u.full}/>}
    {id==='blur'&&<Animated.Image blurRadius={6} source={{uri}} style={[StyleSheet.absoluteFill,{opacity:progress.interpolate({
      inputRange:[0,.45,.55,1],outputRange:kind==='animIn'?[1,.1,0,0]:[0,0,.1,1]})}]}/>}
  </Animated.View>
}
function ModelDemo({item,ratio,back,choose}:any){
  const [box,measure]=useState({width:0,height:0})
  const width=Math.min(box.width,box.height*ratio)
  const view=React.useRef<SkiaPictureView>(null)
  const [fallback,show]=useState<any>(null)
  const [paused,pause]=useState(false)
  const [error,fail]=useState(false)
  const elapsed=React.useRef(0)
  useEffect(()=>{
    if(width<=0||paused)return
    let live=true,id=0,sample:any
    modelScene(item,ratio).then(scene=>{
      if(!live){scene.dispose();return}
      sample=scene
      const start=performance.now()-elapsed.current
      let last=-1
      function draw(){
        if(!live)return
        elapsed.current=performance.now()-start
        const tick=demoTime(elapsed.current,item.dur)
        if(tick!==last){
          last=tick
          try{
            const pic=scene.frame(tick,width)
            // Comme SkiaPictureView, transmettre directement l'image à la vue
            // native. Aucun rendu React de la galerie à chaque rafraîchissement.
            const api=(globalThis as any).SkiaViewApi
            if(api?.setJsiProperty&&view.current){
              api.setJsiProperty(view.current.nativeId,'picture',pic)
              view.current.redraw()
              pic.dispose()
            }else show(pic)
          }
          catch{fail(true);return}
        }
        id=requestAnimationFrame(draw)
      }
      draw()
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false;cancelAnimationFrame(id);sample?.dispose()}
  },[item,ratio,width,paused])
  return <View style={[StyleSheet.absoluteFill,{backgroundColor:'#1c1c25',gap:9}]}>
    <View style={u.row}>
      <Tap id="back" access="Tous les modèles" run={back}/>
      <View style={{flex:1}}>
        <Text numberOfLines={1} style={u.name}>{item.name}</Text>
        <Text style={u.sub}>{item.slots} médias · {item.dur} s</Text>
      </View>
      {!error&&<Tap id={paused?'play':'pause'} access={paused?'Lire':'Pause'} run={()=>pause(!paused)}/>}
    </View>
    <View onLayout={e=>measure(e.nativeEvent.layout)} style={{flex:1,alignItems:'center',justifyContent:'center',overflow:'hidden',borderRadius:15,backgroundColor:'#13131b'}}>
      {error?<Text style={u.sub}>Animation indisponible</Text>:width>0?
        <SkiaPictureView ref={view} style={{width,height:width/ratio}} picture={fallback||undefined}/>:<ActivityIndicator color={gold}/>}
    </View>
    <Pressable accessibilityRole="button" onPress={()=>choose(item)} style={[u.row,{justifyContent:'center',minHeight:45,backgroundColor:gold,borderRadius:15}]}>
      <Icon id="plus" color="#15151b" size={18}/><Text style={{fontWeight:'700'}}>Utiliser ce modèle</Text>
    </Pressable>
  </View>
}
export function Gallery({title,ratio,choose,children,current,audition,filterFrame}:any){
  const [query,search]=useState('')
  const [category,categoryTo]=useState('Tous')
  const [preview,focus]=useState<any>(null)
  const list=React.useRef<FlatList<any>>(null)
  const data=library[title]
  const groups=['Tous',...(title==='Éléments'?['Motion design']:[]),...new Set(data.map(a=>a.cat||a.group).filter(Boolean))]
  const model=title==='Modèles',motion=title==='Effets +',filters=title==='Filtres'||title==='LUT'
  const searchable=motion||title==='Superpositions'||title==='Éléments'||title==='Texte'
  const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const term=searchable?normalize(query.trim()):''
  const results=React.useMemo(()=>data.filter(a=>(category==='Tous'||(category==='Motion design'?a.design:(a.cat||a.group)===category))&&
    (!term||normalize([a.name,a.cat,a.group].join(' ')).includes(term))),[data,category,term])
  const columns=Math.max(2,Math.min(6,Math.floor((useWindowDimensions().width-24)/(model?131:filters||motion?108:168))))
  const stillFilters=filters&&Platform.OS==='ios'
  const uri=stillFilters?filterFrame:motion||filters?scene():''
  const [visible,show]=useState(new Set<string>())
  const track=React.useCallback(({viewableItems}:any)=>show(new Set<string>(viewableItems.map((v:any)=>v.item.id))),[])
  const source=usePixels(uri,filters,stillFilters?'cover':false)
  const scrollControls=Platform.OS==='ios'&&(title==='Sous-titres'||(audition&&(motion||filters)))
  return <View style={{flex:1}}>
    <View style={{flex:1,gap:10}} accessibilityElementsHidden={model&&!!preview} pointerEvents={model&&preview?'none':'auto'}>
    {!scrollControls&&children}
    {searchable&&<TextInput accessibilityLabel={'Rechercher dans '+title} value={query} clearButtonMode="while-editing"
      placeholder={'Rechercher dans '+title} placeholderTextColor="#aaaaba" autoCorrect={false}
      style={{color:'white',backgroundColor:'#30303d',paddingHorizontal:14,height:38,borderRadius:12}}
      onChangeText={value=>{search(value);focus(null);list.current?.scrollToOffset({offset:0,animated:false})}}/>}
    <Chips values={groups} selected={category} onPick={(key:string)=>{categoryTo(key);focus(null)}}/>
    {preview&&!model&&!audition&&<Pressable accessibilityRole="button" style={[u.row,{justifyContent:'center',backgroundColor:gold,borderRadius:13,minHeight:40}]} onPress={()=>choose(preview)}>
      <Icon id="check" color="#15151b" size={18}/><Text style={{fontWeight:'700'}}>Appliquer · {preview.name}</Text>
    </Pressable>}
    <FlatList ref={list} onViewableItemsChanged={motion||filters?track:undefined} extraData={visible} ListHeaderComponent={scrollControls?<View style={{gap:6,paddingBottom:8}}>{children}</View>:undefined}
      key={columns+category} numColumns={columns} initialNumToRender={9} maxToRenderPerBatch={3} windowSize={3} data={results}
      ListEmptyComponent={<Text style={{color:'#bbbaca',textAlign:'center'}}>Aucun résultat dans cette catégorie</Text>}
      keyboardShouldPersistTaps="handled" keyExtractor={a=>a.id||a.name} renderItem={({item:a})=>{
        const active=preview===a
        return <Pressable accessibilityRole="button" accessibilityLabel={a.name} style={{width:100/columns+'%' as any,padding:3,gap:5,marginBottom:6}} onLongPress={model?()=>focus(a):undefined} onPress={()=>{if(motion||model)focus(a);if(title==='LUT')list.current?.scrollToOffset({offset:0,animated:true});if(audition||!motion&&!model)choose(a)}}>
          <View style={{backgroundColor:'#2b2b38',borderRadius:13,overflow:'hidden',alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:active||current===a.id&&a.id?gold:'transparent',aspectRatio:model?216/320:filters||motion?1:1.55}}>
            {model?<><Image style={u.full} resizeMode="contain" source={(posters as any)[a.id]}/>
              <View style={{position:'absolute',top:6,right:6,padding:5,backgroundColor:'#10101cbb',borderRadius:20}}><Icon id="play" size={13} color="#fff"/></View>
              <LinearGradient style={[StyleSheet.absoluteFill,{justifyContent:'flex-end',padding:7}]} colors={['transparent','transparent','#070711da']}>
                <Text style={{fontSize:11,color:'#fff',fontWeight:'700'}}>{a.slots} médias · {a.dur} s</Text></LinearGradient></>:
              stillFilters?(visible.has(a.id)&&source?<FilterSample source={source} id={a.id} lut={title==='LUT'}/>:
                uri?<Image style={u.full} resizeMode="cover" source={{uri}}/>:<Icon id="filter"/>):
              filters||motion?visible.has(a.id)?<AnimatedSample id={a.id} kind={filters?'pan':undefined} uri={uri}>
                {filters?<FilterSample source={source} id={a.id}/>:null}
              </AnimatedSample>:<Image style={u.full} source={{uri}}/>:<Sample item={a}/>}
          </View>
          <Text numberOfLines={1} style={[u.name,{color:active?gold:'#efeff6',textAlign:'center',fontSize:12}]}>{a.name||a.title}</Text>
        </Pressable>
      }}/>
    </View>
    {model&&preview&&<ModelDemo ratio={ratio} item={preview} choose={choose} back={()=>focus(null)}/>}
  </View>
}
const u=StyleSheet.create({
  full:{width:'100%',height:'100%'},
  row:{flexDirection:'row',alignItems:'center',gap:10},
  chip:{backgroundColor:'#262630',borderRadius:14,paddingHorizontal:12,paddingVertical:9,borderColor:'transparent',borderWidth:1},
  selected:{backgroundColor:'#342f22',borderColor:'#887032'},
  tap:{minHeight:44,minWidth:44,borderRadius:13,justifyContent:'center',alignItems:'center',padding:6},
  card:{padding:16,backgroundColor:'#22212b',borderRadius:18,gap:8,borderWidth:1,borderColor:'#2f2e38'},
  sub:{fontSize:12.5,color:'#a9a6b6',lineHeight:17},name:{color:'white',fontWeight:'600',fontSize:14},
  h:{fontSize:21,fontWeight:'800',color:'white',letterSpacing:-.6}
})
