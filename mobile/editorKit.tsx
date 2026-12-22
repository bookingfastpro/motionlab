import React,{useEffect,useRef,useState} from 'react'
import {View,Text,ScrollView,TextInput,Pressable,Switch,Keyboard,StyleSheet} from 'react-native'
import {Skia,SkiaPictureView} from '@shopify/react-native-skia'
import {LinearGradient} from 'expo-linear-gradient'
import {Icon,Tap,AnimatedSample,scene,AutoDemo} from './ui'
import {gold} from './timeline'
import {ScrubValue} from './preview'
import {loadStyle} from './graphics'
import {colorChannels,colorHex,demoClip,demoPose,motionLists,motionPatch} from './styling.mjs'
import {elementPicture} from './art.mjs'
import {keyAt,toggleKey} from '../src/effects.js'
import {changeElement,elementPose} from './elementOptions.mjs'

export function Position({clip,time,onChange,fixed}:any){
  const pose=elementPose(clip,time)
  return <>
    {!fixed&&<Toggle label="Image clé ici" icon="diamond" value={!!keyAt(clip,time)}
      change={()=>{const next={...clip};toggleKey(next,time);onChange(next)}}/>}
    {[
    ['x','Position horizontale','move',-100,100],['y','Position verticale','move',-100,100],
    ['scale','Échelle','scale',5,800],['rot','Rotation','rotate',-180,180],['opacity','Opacité','blend',0,100]
  ].map(([key,title,icon,min,max]:any)=>{
    const k=key==='rot'?1:100
    return <ScrubValue key={key} title={title} icon={icon} min={min} max={max} unit={k===1?'°':'%'} value={Math.round(pose[key]*k)}
      onChange={(v:number)=>onChange(changeElement(clip,{[key]:v/k},time))}/>
  })}</>
}

export const kit=StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',gap:7},
  label:{fontSize:14,fontWeight:'600',color:'#e4e3ec'},
  input:{paddingHorizontal:12,paddingVertical:9,minHeight:44,borderRadius:12,borderWidth:1,borderColor:'#40404e',backgroundColor:'#2b2b38',color:'white',fontSize:15},
  card:{padding:12,borderRadius:16,backgroundColor:'#22222e',gap:10},
  chip:{minHeight:39,paddingHorizontal:12,backgroundColor:'#2b2b38',borderRadius:13,borderWidth:1,borderColor:'#383846'},
  swatch:{height:43,width:43,alignItems:'center',justifyContent:'center',borderWidth:2,borderRadius:22}
})

export function Strip({options,value,choose}:any){
  const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null)
  const [offsets]=useState(new Map())
  const first=useRef(true)
  return <View style={{flexShrink:0}}><ScrollView horizontal ref={scroll} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:6}}>
    {options.map(([key,label,icon]:any)=>{
      const active=key===value
      return <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:active}}
        onLayout={({nativeEvent:e})=>{
          offsets.set(key,e.layout.x)
          if(active&&first.current){first.current=false;scroll.current?.scrollTo({x:Math.max(0,e.layout.x-65),animated:false})}
        }}
        onPress={()=>{Keyboard.dismiss();choose(key);scroll.current?.scrollTo({x:Math.max(0,offsets.get(key)-65),animated:true})}}
        style={[kit.row,kit.chip,active&&{backgroundColor:'#443a27',borderColor:'#967936'}]}>
        <Icon id={icon} color={active?gold:'#bbbaca'} size={17}/>
        <Text style={{fontWeight:'600',color:active?gold:'#ddddea',fontSize:13}}>{label}</Text>
      </Pressable>
    })}
  </ScrollView></View>
}
export function Toggle({label,value,change,icon}:any){
  return <View style={[kit.row,{minHeight:42}]}>
    {icon&&<Icon id={icon} color={value?gold:'#bcbccc'} size={19}/>}
    <Text style={[kit.label,{flex:1}]}>{label}</Text>
    <Switch accessibilityLabel={label} value={!!value} trackColor={{true:'#bc932c'}} onValueChange={change}/>
  </View>
}
export function Actions({reset,apply,disabled=false,label='Appliquer'}:any){
  return <View style={kit.row}>
    <Pressable style={[kit.row,{padding:11}]} onPress={()=>{Keyboard.dismiss();reset()}} accessibilityRole="button">
      <Icon id="undo" size={18}/><Text style={kit.label}>Rétablir</Text>
    </Pressable>
    <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>{Keyboard.dismiss();apply()}}
      style={[kit.row,{flex:1,justifyContent:'center',height:44,borderRadius:14,opacity:disabled?.4:1,backgroundColor:gold}]}>
      <Icon id="check" size={19} color="#15151b"/><Text style={{color:'#15151b',fontWeight:'700'}} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </Pressable>
  </View>
}
const palette=['#ffffff','#151522','#000000','#ffda52','#ff983d','#ff4e69','#ff4297','#b78aff','#547dff','#42cfff','#58e3bd','#b3f36b']
export function Colors({label,value,initial,change}:any){
  const [hex,set]=useState(value||'')
  const [expanded,expand]=useState(false)
  const [channels,adjust]=useState(()=>colorChannels(value||initial))
  const last=useRef('')
  useEffect(()=>{
    set(value||'')
    if(last.current!==value)adjust(colorChannels(value||initial))
    last.current=''
  },[value,initial])
  const active=value||initial
  return <View style={{gap:6}}>
    <View style={kit.row}>
      <Pressable style={[kit.row,{flex:1,minHeight:42}]} accessibilityRole="button" accessibilityLabel={'Nuances · '+label} onPress={()=>expand(!expanded)}>
        <Icon id="sliders" size={18} color={expanded?gold:'#c2c2d0'}/><Text style={[kit.label,{flex:1}]}>{label}</Text>
      </Pressable>
      <TextInput value={hex} accessibilityLabel={'Code hexadécimal · '+label} placeholder={initial} placeholderTextColor="#a4a4b8"
        style={[kit.input,{fontVariant:['tabular-nums'],minWidth:105}]} maxLength={7} autoCorrect={false} autoCapitalize="none"
        onChangeText={v=>{set(v);if(/^#?[a-f0-9]{6}$/i.test(v))change('#'+v.replace('#','').toLowerCase())}} onBlur={()=>set(value||'')}/>
      <Tap id="undo" access={'Réinitialiser · '+label} run={()=>change(undefined)}/>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:4}}>
      <Pressable accessibilityLabel="Teinte, saturation et luminosité" accessibilityRole="button" onPress={()=>expand(!expanded)}>
        <LinearGradient style={[kit.swatch,{borderColor:expanded?gold:'transparent'}]} colors={['#ff4e69','#b78aff','#42cfff','#58e3bd','#ffda52']} start={{x:0,y:0}} end={{x:1,y:1}}>
          <Icon id="sliders" size={20} color="#11111a"/>
        </LinearGradient>
      </Pressable>
      {[...new Set([active,initial,...palette])].map(col=><Pressable key={col} accessibilityRole="button"
        accessibilityLabel={label+' '+col} accessibilityState={{selected:col===active}} onPress={()=>change(col)}
        style={[kit.swatch,{borderColor:col===active?gold:'transparent'}]}>
        <View style={{width:32,height:32,borderRadius:17,backgroundColor:col,borderWidth:1,borderColor:'#ffffff30'}}/>
      </Pressable>)}
    </ScrollView>
    {expanded&&<View style={kit.card}>{['Teinte','Saturation','Luminosité'].map((name,i)=>
      <ScrubValue key={name} title={name} icon={['palette','drop','sun'][i]} min={0} max={i===0?360:100} unit={i===0?'°':'%'} value={channels[i]} onChange={(v:number)=>{
        const next=channels.slice();next[i]=v;adjust(next)
        const col=colorHex([next[0],next[1],next[2]]);last.current=col;change(col)
      }}/>)}</View>}
  </View>
}

// Ne faire tourner que la vignette tenue au doigt. Une pression courte
// déclenche l'essai sur la vidéo et laisse le choix de le valider.
export const Demo=React.memo(function Demo({kind,value,running}:any){
  const view=useRef<SkiaPictureView>(null)
  const [picture,set]=useState<any>()
  useEffect(()=>{
    let live=true,id=0
    const clip=demoClip(kind,value)
    loadStyle(clip).then(faces=>{
      const start=performance.now()
      const draw=()=>{
        if(!live)return
        const elapsed=running?((performance.now()-start)/1000)%1.55:demoPose(kind,value)
        try{
          const pic=elementPicture(Skia,faces,90,54,clip,0,elapsed)
          const api=(globalThis as any).SkiaViewApi
          if(api?.setJsiProperty&&view.current){
            api.setJsiProperty(view.current.nativeId,'picture',pic)
            view.current.redraw()
            pic.dispose()
          }else set(pic)
        }catch{return}
        if(running)id=requestAnimationFrame(draw)
      }
      draw()
    }).catch(()=>{})
    return ()=>{live=false;cancelAnimationFrame(id)}
  },[kind,value,running])
  useEffect(()=>()=>picture?.dispose(),[picture])
  return <View style={{width:90,height:54,overflow:'hidden'}}><SkiaPictureView ref={view} style={{width:90,height:54}} picture={picture}/></View>
})
export function Pager({page,total,show}:any){
  if(total<2)return null
  return <View style={{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:12}}>
    <Tap id="earlier" access="Page précédente" disabled={!page} run={()=>show(page-1)}/>
    <Text style={kit.label}>{page+1} / {total}</Text>
    <Tap id="later" access="Page suivante" disabled={page+1>=total} run={()=>show(page+1)}/>
  </View>
}
export function Tiles({kind,values,current,pick,video=false}:any){
  const list=Object.entries(values)
  const [page,show]=useState(()=>Math.max(0,Math.floor(list.findIndex(([id])=>id===current)/9)))
  const animate=React.useContext(AutoDemo)&&kind!=='bgShape'&&kind!=='tile'
  return <View style={{gap:8}}>
    <View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:8}}>
      {list.slice(page*9,page*9+9).map(([id,label]:any)=><Pressable key={id} accessibilityRole="button" accessibilityState={{selected:current===id}}
        accessibilityLabel={label} onPress={()=>pick(id)}
        style={{width:'32%',overflow:'hidden',borderRadius:14,borderWidth:1.5,borderColor:current===id?gold:'#393947'}}>
        <LinearGradient style={{alignItems:'center',paddingBottom:6}} colors={current===id?['#554833','#332e2a']:['#333345','#21212f']}>
          {video?<View style={{width:'100%',aspectRatio:1.36,overflow:'hidden'}}><AnimatedSample id={id} kind={kind} uri={scene()}/></View>:
            <Demo kind={kind} value={id} running={animate}/>}
          <Text style={{fontSize:11,color:current===id?gold:'#eeeef6',textAlign:'center',minHeight:27}} numberOfLines={2}>{label}</Text>
        </LinearGradient>
      </Pressable>)}
    </View>
    <Pager page={page} total={Math.ceil(list.length/9)} show={show}/>
  </View>
}

export function Motions({clip,onChange,text=false,video=false}:any){
  const [scope,select]=useState(text?'textAnim':'animIn')
  const type=scope==='textAnim'?clip.style?.textAnim||'none':clip[scope]?.type||'none'
  const loop=scope==='animLoop',letters=scope==='textAnim'
  const update=(id:string,values={})=>onChange(motionPatch(clip,scope,id,values),scope)
  return <View style={{gap:10}}>
    <Strip options={[...(text?[['textAnim','Texte','type']]:[]),['animIn','Entrée','earlier'],['animOut','Sortie','later'],['animLoop','Continu','anim']]} value={scope} choose={select}/>
    {type!=='none'&&(loop||letters?
      <ScrubValue title="Vitesse" icon="speed" min={letters?30:25} max={300} unit="%" value={Math.round((letters?clip.style.animSpeed||1:clip.animLoop.speed||1)*100)} onChange={(v:number)=>update(type,{[letters?'animSpeed':'speed']:v/100})}/>:
      <ScrubValue title="Durée" icon="speed" min={100} max={3000} unit="ms" value={Math.round((clip[scope].dur||.5)*1000)} onChange={(v:number)=>update(type,{dur:Math.round(v/50)*.05})}/>)}
    <Text style={{fontSize:12,color:'#bcbccd'}}>Touche une vignette pour essayer sur le montage.</Text>
    <Tiles video={video} key={scope} kind={scope} values={(motionLists as any)[scope]} current={type} pick={update}/>
  </View>
}
