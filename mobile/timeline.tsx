import React,{memo,useRef,useState,useEffect,useCallback} from 'react'
import {View,Text,Pressable,ScrollView,StyleSheet,Image} from 'react-native'
import {clipType,clipLabel,clipEnd,mediaOf,timelineRows} from '../src/state.js'
import {s} from './projects'
import {dragPlan,applyDrag} from './edit.mjs'
import {edgeSpeed} from '../src/reorder.js'
import {Icon} from './ui'
import {adjacentBlock} from '../src/cut.js'
export const gold='#ffda52'
export const clock=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+(n%60).toFixed(2).padStart(5,'0')

export function Button({label,run,primary=false,active=false,disabled=false,icon,access}:any){
  return <Pressable accessibilityRole="button" accessibilityLabel={access||label} disabled={disabled} onPress={run}
    style={({pressed})=>[css.btn,primary&&{backgroundColor:gold},active&&{borderColor:gold}, {opacity:disabled?.28:pressed?.58:1}]}>
    {icon&&<Text style={{color:active?gold:'#eeeef6',fontSize:21,fontWeight:'600'}}>{icon}</Text>}
    <Text numberOfLines={1} style={{color:primary?'#16151b':active?gold:'#e3e3ed',fontSize:icon?11:14,fontWeight:'600'}}>{label}</Text>
  </Pressable>
}

const Tracks=memo(function Tracks({width,length,version,select,gesture,begin,join,sound}:any){
  const px=s.pps
  const rows:any[]=timelineRows()
  const step=Math.max(1,Math.ceil(66/px),Math.ceil(length/600))
  return <View style={{width:length*px+width,paddingHorizontal:width/2}}>
    <Pressable style={{height:26}} onPress={()=>select(null)}>
      {Array.from({length:Math.floor(length/step)+1},(_,i)=><Text key={i} style={{position:'absolute',color:'#9695a8',fontSize:11,left:i*step*px,top:4}}>╷ {clock(i*step).slice(0,-3)}</Text>)}
    </Pressable>
    {rows.map(({track,clips})=><React.Fragment key={track.id}><Pressable key={track.id} onPress={()=>select(null)}
      style={{marginBottom:5,height:track.kind==='video'?59:48,backgroundColor:'#22222e',borderRadius:9}}>
      {clips.map((c:any)=>{
        const kind=clipType(c),thumb=(mediaOf(c) as any)?.thumb
        const trim=gesture?.id===c.id&&gesture.plan?.trim
        const start=trim?trim.start:gesture?.plan?.positions?.get(c.id)??c.start
        const duration=trim?(trim.out-trim.in)/c.speed:clipEnd(c)-c.start
        const selected=s.selectedId===c.id&&!s.soundSel
        return <Pressable key={c.id} delayLongPress={300} onLongPress={e=>begin(c.id,'move',e)} onPress={e=>{e.stopPropagation();select(c.id)}} style={[css.block,{
          left:start*px,width:Math.max(3,duration*px-1),zIndex:selected?2:0,opacity:gesture?.id===c.id?.78:1,borderColor:selected?gold:'transparent',
          backgroundColor:c.linkId?'#664170':kind==='audio'?'#21574e':kind==='text'?'#734968':'#394665'}]}>
          {thumb&&<Image style={[StyleSheet.absoluteFill,{opacity:.44}]} resizeMode="repeat" source={{uri:thumb}}/>}
          <Text numberOfLines={1} style={{color:'white',fontSize:12,fontWeight:'700'}}>{c.trans?.type&&c.trans.type!=='none'?'◈  ':''}{c.modelName||clipLabel(c)}</Text>
          <Text numberOfLines={1} style={{color:'#ddddea',fontSize:11}}>{track.id}  ·  {(clipEnd(c)-c.start).toFixed(1)} s</Text>
          {selected&&!c.linkId&&(['left','right'] as const).map(side=><View key={side}
            onStartShouldSetResponder={()=>true} onResponderGrant={e=>begin(c.id,side,e)}
            onResponderTerminationRequest={()=>false}
            style={{position:'absolute',[side]:0,width:Math.min(17,duration*px/3),height:'100%',backgroundColor:gold,justifyContent:'center',alignItems:'center'}}>
            <View style={{width:2,height:18,backgroundColor:'#15151a'}}/>
          </View>)}
        </Pressable>
      })}
      {!s.selectedId&&track.kind==='video'&&clips.filter((c:any)=>c.text==null&&adjacentBlock(s,c)).map((c:any)=><Pressable key={'join'+c.id} onPress={e=>{e.stopPropagation();join(c.id)}} style={{position:'absolute',top:14,left:c.start*px-15,width:30,height:30,borderRadius:8,backgroundColor:'#eeeef6',alignItems:'center',justifyContent:'center'}}><Icon id={c.trans?.type&&c.trans.type!=='none'?'trans':'plus'} size={18} color="#141418"/></Pressable>)}
    </Pressable>
    {track.kind==='video'&&clips.some((x:any)=>!x.linkId&&clipType(x)==='video'&&(mediaOf(x) as any)?.hasAudio)&&<View style={{height:31,marginBottom:5}}>
      {clips.filter((x:any)=>!x.linkId&&clipType(x)==='video'&&(mediaOf(x) as any)?.hasAudio).map((x:any)=>
        <Pressable key={x.id} onPress={()=>sound(x.id)} style={[css.block,{left:(gesture?.plan?.positions?.get(x.id)??x.start)*px,width:Math.max(2,(clipEnd(x)-x.start)*px-1),borderColor:s.soundSel===x.id?gold:'transparent',backgroundColor:'#25433f'}]}>
          <Text style={{color:'#7ddec0',fontSize:11}} numberOfLines={1}>{x.volume?'♫   '+Math.round(x.volume*100)+' %':'Muet'}</Text>
        </Pressable>)}
    </View>}
    </React.Fragment>)}
    {!rows.length&&<Text style={{color:'#aaaabd',height:70,width:width-40,marginLeft:20-width/2,textAlign:'center'}}>Ajoute une vidéo, une photo ou un titre</Text>}
  </View>
})
export function Timeline({time,length,version,select,seek,playing,add,join,commit,zoom,sound}:any){
  const ref=useRef<React.ComponentRef<typeof ScrollView>>(null)
  const drag=useRef(false)
  const [width,setWidth]=useState(0)
  const [gesture,preview]=useState<any>(null)
  const active=useRef<any>(null)
  const frame=useRef<number>(0)
  useEffect(()=>()=>cancelAnimationFrame(frame.current),[])
  const begin=useCallback((id:string,handle:string,e:any)=>{
    if(active.current)return
    drag.current=false
    select(id)
    const x=e.nativeEvent.pageX
    const a=active.current={id,handle,origin:x,x,offset:s.time*s.pps,base:s.time*s.pps,plan:null as any}
    preview({...a})
    let last=Date.now()
    const step=()=>{
      if(active.current!==a)return
      const now=Date.now()
      const delta=edgeSpeed(a.x-9,width)*Math.min(50,now-last)/1000
      last=now
      a.offset=Math.max(0,Math.min(length*s.pps,a.offset+delta))
      ref.current?.scrollTo({x:a.offset,animated:false})
      a.plan=dragPlan(id,handle,(a.x-a.origin+a.offset-a.base)/s.pps,(a.offset+a.x-9-width/2)/s.pps)
      preview({...a})
      frame.current=requestAnimationFrame(step)
    }
    frame.current=requestAnimationFrame(step)
  },[width,length,select])
  function finish(ok:boolean){
    const a=active.current
    if(!a)return
    cancelAnimationFrame(frame.current)
    active.current=null
    preview(null)
    if(ok&&a.plan)commit(()=>applyDrag(a.id,a.plan),true)
  }
  function touch(e:any){
    const [a,b]=e.nativeEvent.touches
    if(a&&b){
      const dist=Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY)
      if(!active.current){
        drag.current=false
        active.current={handle:'zoom',ratio:s.pps/Math.max(1,dist)}
        preview(active.current)
      }
      if(active.current.handle==='zoom')zoom(active.current.ratio*dist)
    }else if(active.current&&a)active.current.x=a.pageX
  }
  const stable=useCallback((id:string|null)=>select(id),[select])
  useEffect(()=>{
    if(active.current&&active.current.handle!=='zoom')return
    if(playing)drag.current=false
    if(!drag.current)ref.current?.scrollTo({x:time*s.pps,animated:false})
  },[time,width,version,playing])
  function move(e:any){if(drag.current)seek(Math.min(length,Math.max(0,e.nativeEvent.contentOffset.x/s.pps)))}
  return <View onTouchStart={touch} onTouchMove={touch} onTouchEnd={()=>finish(true)} onTouchCancel={()=>finish(false)} onLayout={e=>setWidth(e.nativeEvent.layout.width)} style={{maxHeight:190,minHeight:84,backgroundColor:'#1a1a24',borderRadius:16,overflow:'hidden'}}>
    <ScrollView scrollEnabled={!gesture} nestedScrollEnabled bounces={false} style={{flexGrow:0}}>
      <ScrollView ref={ref} scrollEnabled={!gesture} horizontal nestedScrollEnabled scrollEventThrottle={16} showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={()=>{drag.current=true;seek(time)}} onScroll={move} decelerationRate="fast"
        onScrollEndDrag={e=>{move(e);drag.current=false}} onMomentumScrollBegin={()=>{drag.current=true}}
        onMomentumScrollEnd={e=>{move(e);drag.current=false}}>
        <Tracks width={width} length={length} version={version} select={stable} begin={begin} gesture={gesture} join={join} sound={sound}/>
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
