import React,{memo,useRef,useState,useEffect,useCallback} from 'react'
import {View,Text,Pressable,ScrollView,StyleSheet,Image} from 'react-native'
import {clipType,clipLabel,clipEnd,mediaOf,timelineRows} from '../src/state.js'
import {s} from './projects'
export const gold='#ffda52'
export const clock=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+(n%60).toFixed(2).padStart(5,'0')

export function Button({label,run,primary=false,active=false,disabled=false,icon,access}:any){
  return <Pressable accessibilityRole="button" accessibilityLabel={access||label} disabled={disabled} onPress={run}
    style={({pressed})=>[css.btn,primary&&{backgroundColor:gold},active&&{borderColor:gold}, {opacity:disabled?.28:pressed?.58:1}]}>
    {icon&&<Text style={{color:active?gold:'#eeeef6',fontSize:21,fontWeight:'600'}}>{icon}</Text>}
    <Text numberOfLines={1} style={{color:primary?'#16151b':active?gold:'#e3e3ed',fontSize:icon?11:14,fontWeight:'600'}}>{label}</Text>
  </Pressable>
}

const Tracks=memo(function Tracks({width,length,version,select}:{width:number,length:number,version:number,select:(id:string|null)=>void}){
  const px=s.pps
  const rows:any[]=timelineRows()
  const step=Math.max(1,Math.ceil(66/px),Math.ceil(length/600))
  return <View style={{width:length*px+width,paddingHorizontal:width/2}}>
    <Pressable style={{height:26}} onPress={()=>select(null)}>
      {Array.from({length:Math.floor(length/step)+1},(_,i)=><Text key={i} style={{position:'absolute',color:'#9695a8',fontSize:11,left:i*step*px,top:4}}>╷ {clock(i*step).slice(0,-3)}</Text>)}
    </Pressable>
    {rows.map(({track,clips})=><Pressable key={track.id} onPress={()=>select(null)}
      style={{marginBottom:5,height:track.kind==='video'?59:48,backgroundColor:'#22222e',borderRadius:9}}>
      {clips.map((c:any)=>{
        const kind=clipType(c),thumb=(mediaOf(c) as any)?.thumb
        return <Pressable key={c.id} onPress={e=>{e.stopPropagation();select(c.id)}} style={[css.block,{
          left:c.start*px,width:Math.max(3,(clipEnd(c)-c.start)*px-1),borderColor:s.selectedId===c.id?gold:'transparent',
          backgroundColor:c.linkId?'#664170':kind==='audio'?'#21574e':kind==='text'?'#734968':'#394665'}]}>
          {thumb&&<Image style={[StyleSheet.absoluteFill,{opacity:.44}]} resizeMode="repeat" source={{uri:thumb}}/>}
          <Text numberOfLines={1} style={{color:'white',fontSize:12,fontWeight:'700'}}>{c.trans?.type&&c.trans.type!=='none'?'◈  ':''}{c.modelName||clipLabel(c)}</Text>
          <Text numberOfLines={1} style={{color:'#ddddea',fontSize:11}}>{track.id}  ·  {(clipEnd(c)-c.start).toFixed(1)} s</Text>
        </Pressable>
      })}
    </Pressable>)}
    {!rows.length&&<Text style={{color:'#aaaabd',height:70,width:width-40,marginLeft:20-width/2,textAlign:'center'}}>Ajoute une vidéo, une photo ou un titre</Text>}
  </View>
})
export function Timeline({time,length,version,select,seek,playing,add}:any){
  const ref=useRef<React.ComponentRef<typeof ScrollView>>(null)
  const drag=useRef(false)
  const [width,setWidth]=useState(0)
  const stable=useCallback((id:string|null)=>select(id),[select])
  useEffect(()=>{
    if(playing)drag.current=false
    if(!drag.current)ref.current?.scrollTo({x:time*s.pps,animated:false})
  },[time,width,version,playing])
  function move(e:any){if(drag.current)seek(Math.min(length,Math.max(0,e.nativeEvent.contentOffset.x/s.pps)))}
  return <View onLayout={e=>setWidth(e.nativeEvent.layout.width)} style={{maxHeight:190,minHeight:84,backgroundColor:'#1a1a24',borderRadius:16,overflow:'hidden'}}>
    <ScrollView nestedScrollEnabled bounces={false} style={{flexGrow:0}}>
      <ScrollView ref={ref} horizontal nestedScrollEnabled scrollEventThrottle={16} showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={()=>{drag.current=true;seek(time)}} onScroll={move} decelerationRate="fast"
        onScrollEndDrag={e=>{move(e);drag.current=false}} onMomentumScrollBegin={()=>{drag.current=true}}
        onMomentumScrollEnd={e=>{move(e);drag.current=false}}>
        <Tracks width={width} length={length} version={version} select={stable}/>
      </ScrollView>
    </ScrollView>
    <Pressable accessibilityLabel="Ajouter un média" accessibilityRole="button" onPress={add} style={{position:'absolute',right:6,top:26,alignItems:'center',justifyContent:'center',width:41,height:44,borderRadius:12,backgroundColor:'#313141'}}>
      <Text style={{color:gold,fontSize:23}}>＋</Text>
    </Pressable>
    <View pointerEvents="none" style={{position:'absolute',left:'50%',top:0,bottom:0,width:2,backgroundColor:gold}}>
      <View style={{backgroundColor:gold,height:15,width:14,left:-6,borderRadius:6}}/>
    </View>
  </View>
}
const css=StyleSheet.create({
  block:{position:'absolute',height:'100%',justifyContent:'center',paddingHorizontal:6,borderRadius:9,borderWidth:2,overflow:'hidden',gap:4},
  btn:{minHeight:43,paddingVertical:9,paddingHorizontal:13,alignItems:'center',justifyContent:'center',gap:5,borderRadius:15,backgroundColor:'#252530',borderWidth:1,borderColor:'transparent'}
})
