import React,{useEffect,useState} from 'react'
import {AccessibilityInfo,Animated,Easing,StyleSheet,View} from 'react-native'
import {Icon} from './ui'

const yellow='#ffda52'
const sparks=Array.from({length:10},(_,i)=>{
  const a=i*Math.PI/5+.14
  const r=i%2?108:88
  return {x:r*Math.cos(a),y:r*Math.sin(a)}
})

// L'accueil se charge déjà sous l'animation. Une seule lecture au démarrage.
export function Intro(){
  const [visible,show]=useState(true)
  const [t]=useState(()=>new Animated.Value(0))
  useEffect(()=>{
    let live=true
    const start=(reduced:boolean)=>{
      if(!live)return
      if(reduced){show(false);return}
      Animated.timing(t,{toValue:1,duration:1160,easing:Easing.linear,useNativeDriver:true,isInteraction:false})
        .start(({finished})=>{if(finished&&live)show(false)})
    }
    AccessibilityInfo.isReduceMotionEnabled().then(start,()=>start(false))
    return ()=>{live=false;t.stopAnimation()}
  },[t])
  if(!visible)return null
  const curve=(inputRange:number[],outputRange:number[])=>t.interpolate({inputRange,outputRange,extrapolate:'clamp'})
  const burst=curve([.18,.27,.54,.67],[0,1,.65,0])
  return <Animated.View accessibilityElementsHidden pointerEvents="none" style={[StyleSheet.absoluteFill,css.root,{opacity:curve([.79,1],[1,0])}]}>
    <View style={css.center}>
      <Animated.View style={[css.ring,{opacity:curve([.13,.22,.59],[0,.65,0]),transform:[{scale:curve([.13,.32,.6],[.6,1.35,1.85])}]}]}/>
      {sparks.map(({x,y},i)=><Animated.View key={i} style={[css.spark,{opacity:burst,
        transform:[{translateX:curve([.2,.35,.68],[x*.36,x*.86,x])},{translateY:curve([.2,.35,.68],[y*.36,y*.86,y])},{scale:i%2?1:.6}]}]}/>)}
      <Animated.View style={{transform:[{scale:curve([0,.14,.27,.38,.74,.98],[.79,.94,1.08,.98,1,1.14])},
        {rotate:t.interpolate({inputRange:[0,.23,.39,1],outputRange:['-9deg','3deg','0deg','0deg']})}]}}>
        <Icon id="logo" size={108}/>
      </Animated.View>
      <Animated.Text style={[css.title,{opacity:curve([.32,.52],[0,1]),transform:[{translateY:curve([.32,.52],[13,0])}]}]}>MotionLab</Animated.Text>
    </View>
  </Animated.View>
}
const css=StyleSheet.create({
  root:{backgroundColor:'#131319',justifyContent:'center',alignItems:'center'},
  center:{alignItems:'center',justifyContent:'center',marginBottom:46},
  spark:{position:'absolute',backgroundColor:yellow,width:5,height:5,borderRadius:3},
  ring:{position:'absolute',width:116,height:116,borderRadius:58,borderWidth:1,borderColor:yellow},
  title:{position:'absolute',top:129,width:250,textAlign:'center',color:'#fff',fontSize:29,fontWeight:'800',letterSpacing:-1}
})
