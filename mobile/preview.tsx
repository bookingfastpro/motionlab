import React,{useEffect,useRef,useState} from 'react'
import {View,Text,Image,Pressable,StyleSheet,Platform} from 'react-native'
import Svg,{Rect} from 'react-native-svg'
import {setKeyed,propsAt} from '../src/effects.js'
import {s,engine} from './projects'
import {gold,Button} from './timeline'
import {Icon} from './ui'
import {exportSettings,aspect} from './model.mjs'

export function Manipulate({clip,width,height,commit,pause}:any){
  const [pose,set]=useState<any>(null)
  const gesture=useRef<any>(null)
  function sample(e:any){
    const [a,b]=e.nativeEvent.touches
    if(!a)return
    const x=b?(a.pageX+b.pageX)/2:a.pageX
    const y=b?(a.pageY+b.pageY)/2:a.pageY
    const dist=b?Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY):0
    if(!gesture.current||!!gesture.current.dist!==!!dist){
      pause()
      gesture.current={x,y,dist,base:pose||propsAt(clip,s.time)}
      return
    }
    const start=gesture.current
    const scale=Math.max(.05,Math.min(8,start.base.scale*(dist?dist/Math.max(1,start.dist):1)))
    const snap=(v:number)=>Math.abs(v)<.012?0:v
    set({x:snap(start.base.x+(x-start.x)/width),y:snap(start.base.y+(y-start.y)/height),scale:Math.abs(scale-1)<.025?1:scale})
  }
  function finish(ok:boolean){
    if(ok&&pose)commit(()=>{for(const key of ['x','y','scale'])setKeyed(clip,key,pose[key],s.time)},true)
    gesture.current=null
    set(null)
  }
  return <View style={{position:'absolute',width,height,overflow:'hidden'}} onStartShouldSetResponder={()=>true}
    onResponderGrant={sample} onResponderMove={sample} onResponderRelease={()=>finish(true)} onResponderTerminate={()=>finish(false)}>
    {pose&&<View pointerEvents="none" style={{position:'absolute',left:width*(.5+pose.x-pose.scale/2),top:height*(.5+pose.y-pose.scale/2),width:width*pose.scale,height:height*pose.scale,borderWidth:2,borderColor:gold}}>
      <Text style={{color:gold,backgroundColor:'#15151dcc',alignSelf:'center'}}>{Math.round(pose.scale*100)} %</Text>
    </View>}
  </View>
}

export function ScrubValue({title,value,min,max,unit,onChange,icon,compact=false}:any){
  const size=useRef(1)
  const change=(x:number)=>{
    const next=Math.max(min,Math.min(max,Math.round(x)))
    if(value!==next)onChange(next)
  }
  const pos=(n:number)=>Math.max(0,Math.min(100,(n-min)/Math.max(1,max-min)*100))
  const zero=pos(0)
  const seek=(e:any)=>change(min+e.nativeEvent.locationX/size.current*(max-min))
  return <View style={{width:'100%'}}>
    {!compact&&<View style={{flexDirection:'row',alignItems:'center',gap:9}}>
      {icon&&<Icon id={icon} size={19} color={gold}/>}
      <Text style={[styles.label,{flex:1}]}>{title}</Text>
      <Text style={{color:gold,fontSize:14,fontWeight:'600',fontVariant:['tabular-nums']}}>{value} {unit}</Text>
    </View>}
    <View accessible accessibilityLabel={title} accessibilityRole="adjustable" accessibilityValue={{min,max,now:value}}
      accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={e=>change(value+(e.nativeEvent.actionName==='increment'?1:-1))}
      style={{height:44,justifyContent:'center',marginHorizontal:11}} onLayout={e=>{size.current=e.nativeEvent.layout.width}}
      onStartShouldSetResponder={()=>true} onResponderGrant={seek} onResponderMove={seek} onResponderTerminationRequest={()=>false}>
      <View pointerEvents="none" style={{height:5,borderRadius:4,backgroundColor:'#444454'}}>
        <View style={{left:Math.min(pos(value),zero)+'%' as any,width:Math.abs(pos(value)-zero)+'%' as any,height:5,borderRadius:4,backgroundColor:gold}}>
          <View style={{position:'absolute',[value<0?'left':'right']:-10,top:-8,width:21,height:21,borderRadius:11,backgroundColor:'#fff'}}/>
        </View>
      </View>
    </View>
  </View>
}

export function SoundLevels({clip,length,apply}:any){
  const [volume,set]=useState(Math.round(clip.volume*100))
  const [start,fadeIn]=useState(Math.round((clip.fadeIn||0)*1000))
  const [end,fadeOut]=useState(Math.round((clip.fadeOut||0)*1000))
  const max=Math.min(5000,Math.floor(length*1000))
  return <View style={{width:'100%',gap:8}}>
    <ScrubValue title="Volume" value={volume} min={0} max={100} unit="%" onChange={set}/>
    <ScrubValue title="Fondu d’entrée" value={start} min={0} max={max} unit="ms" onChange={(v:number)=>{fadeIn(v);fadeOut(Math.min(end,Math.floor(length*1000)-v))}}/>
    <ScrubValue title="Fondu de sortie" value={end} min={0} max={max} unit="ms" onChange={(v:number)=>{fadeOut(v);fadeIn(Math.min(start,Math.floor(length*1000)-v))}}/>
    <Button label="Appliquer" primary run={()=>apply(volume/100,start/1000,end/1000)}/>
  </View>
}

export function ExportOptions({start,duration,sourceFps}:any){
  const [short,resize]=useState(1080)
  const [fps,rate]=useState(sourceFps||30)
  const [mbps,adjust]=useState(0)
  const opt=exportSettings(s.aspect,short,fps,mbps)
  const speed=opt.bitrate/1000000
  const estimate=(speed+.192)*duration/8
  const options=(title:string,items:number[],value:number,update:any,suffix:string)=><View style={{gap:9}}>
    <Text style={styles.label}>{title}</Text>
    <View style={{flexDirection:'row',gap:5}}>
      {items.map(n=><Pressable key={n} accessibilityRole="button" accessibilityState={{selected:n===value}} style={[styles.choice,n===value&&{backgroundColor:'#52452a',borderColor:'#b89b39'}]} onPress={()=>update(n)}>
        <Text style={{fontWeight:'700',fontSize:13,color:n===value?gold:'#d2d2df'}}>{n===2160?'4K':n+suffix}</Text>
      </Pressable>)}
    </View>
  </View>
  return <View style={{width:'100%',gap:17,paddingBottom:16}}>
    <View style={{gap:5}}>
      <Text style={styles.label}>MP4   ·   {opt.width} × {opt.height}   ·   {fps} i/s</Text>
      <Text style={styles.hint}>Codec automatique   ·   Environ {estimate>=1000?(estimate/1000).toFixed(2)+' Go':Math.ceil(estimate)+' Mo'}</Text>
    </View>
    {options('Résolution',[720,1080,1440,2160],short,resize,'p')}
    {options('Images par seconde',[24,25,30,50,60,120],fps,rate,'')}
    {fps>sourceFps&&<Text style={styles.hint}>Les sources de cadence inférieure peuvent répéter des images.</Text>}
    <View>
      <ScrubValue title="Débit vidéo" value={speed} min={1} max={120} unit="Mb/s" onChange={adjust}/>
      <Pressable hitSlop={8} onPress={()=>adjust(0)}><Text style={{color:mbps?'#c3c3cf':gold,fontSize:13}}>Auto · {opt.recommended} Mb/s{mbps?'   ↺  Rétablir le débit conseillé':''}</Text></Pressable>
    </View>
    <Button primary label="Exporter la vidéo" run={()=>start(opt)}/>
  </View>
}
const styles=StyleSheet.create({
  choice:{flex:1,borderRadius:12,borderWidth:1,borderColor:'#363642',backgroundColor:'#292934',minHeight:40,alignItems:'center',justifyContent:'center'},
  label:{fontSize:15,fontWeight:'700',color:'#f8f8fe'},hint:{color:'#b2b2c4',fontSize:13}
})

export function Exporting({cover,done,close,share,cancel,encoding}:any){
  const [progress,set]=useState(0)
  useEffect(()=>{
    if(!encoding||done||Platform.OS!=='ios')return
    const interval=setInterval(()=>set(engine.progress()),150)
    return ()=>clearInterval(interval)
  },[done,encoding])
  const ratio=aspect(s.aspect),w=Math.min(278,244*ratio),h=w/ratio
  const p=done?1:progress
  const length=2*(w+h)-8*18+2*Math.PI*18
  return <View style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center',backgroundColor:'#111118',gap:23}]}>
    <Text style={{color:'#fafafa',fontWeight:'800',fontSize:24}}>{done?'Vidéo exportée !':'Création de la vidéo'}</Text>
    <View style={{width:w,height:h,alignItems:'center',justifyContent:'center',borderRadius:18,backgroundColor:'#22222e'}}>
      {cover&&<Image resizeMode="contain" style={[StyleSheet.absoluteFill,{borderRadius:18}]} source={{uri:cover}}/>}
      <Svg width={w+8} height={h+8} style={{position:'absolute',top:-4,left:-4}}>
        <Rect x={4} y={4} width={w} height={h} rx={18} stroke={done?'#69e7af':gold} strokeWidth={4} fill="none" strokeDasharray={[length,length]} strokeDashoffset={length*(1-p)}/>
      </Svg>
      {done&&<View style={{borderRadius:28,padding:12,backgroundColor:'#69e7af'}}><Icon id="check" color="#15151d" size={30}/></View>}
    </View>
    <Text style={{color:gold,fontSize:19,fontWeight:'700'}}>{p?Math.floor(p*100)+' %':'Préparation des calques…'}</Text>
    {done?<><Button primary label="Enregistrer ou partager" run={share}/><Button label="Retour au montage" run={close}/></>:Platform.OS==='ios'&&<Pressable onPress={cancel}><Text style={{color:'white',padding:12}}>Annuler</Text></Pressable>}
  </View>
}
