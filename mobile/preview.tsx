import React,{useEffect,useRef,useState} from 'react'
import {View,Text,Image,Pressable,StyleSheet,Platform} from 'react-native'
import Svg,{Rect} from 'react-native-svg'
import {setKeyed,propsAt} from '../src/effects.js'
import {s,engine} from './projects'
import {gold,Button} from './timeline'
import {Icon} from './ui'
import {aspect} from './model.mjs'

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

export function Exporting({cover,done,close,share,cancel}:any){
  const [progress,set]=useState(0)
  useEffect(()=>{
    if(done||Platform.OS!=='ios')return
    const interval=setInterval(()=>set(engine.progress()),150)
    return ()=>clearInterval(interval)
  },[done])
  const ratio=aspect(s.aspect),w=Math.min(278,244*ratio),h=w/ratio
  const p=done?1:progress
  const length=2*(w+h)-8*18+2*Math.PI*18
  return <View style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center',backgroundColor:'#111118',gap:23}]}>
    <Text style={{color:'#fafafa',fontWeight:'800',fontSize:24}}>{done?'Vidéo exportée !':'Création de la vidéo'}</Text>
    <View style={{width:w,height:h,alignItems:'center',justifyContent:'center',borderRadius:18,backgroundColor:'#22222e'}}>
      {cover&&<Image style={[StyleSheet.absoluteFill,{borderRadius:18}]} source={{uri:cover}}/>}
      <Svg width={w+8} height={h+8} style={{position:'absolute',top:-4,left:-4}}>
        <Rect x={4} y={4} width={w} height={h} rx={18} stroke={done?'#69e7af':gold} strokeWidth={4} fill="none" strokeDasharray={[length,length]} strokeDashoffset={length*(1-p)}/>
      </Svg>
      {done&&<View style={{borderRadius:28,padding:12,backgroundColor:'#69e7af'}}><Icon id="check" color="#15151d" size={30}/></View>}
    </View>
    <Text style={{color:gold,fontSize:19,fontWeight:'700'}}>{p?Math.floor(p*100)+' %':'Préparation des calques…'}</Text>
    {done?<><Button primary label="Enregistrer ou partager" run={share}/><Button label="Retour au montage" run={close}/></>:Platform.OS==='ios'&&<Pressable onPress={cancel}><Text style={{color:'white',padding:12}}>Annuler</Text></Pressable>}
  </View>
}
