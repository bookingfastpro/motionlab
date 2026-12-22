import {visibleKeys} from '../src/effects.js'
import React,{memo,useMemo,useRef,useState,useEffect,useCallback} from 'react'
import {View,Text,Pressable,ScrollView,StyleSheet,Image,useWindowDimensions} from 'react-native'
import {clipType,clipLabel,clipEnd,mediaOf} from '../src/state.js'
import {s} from './projects'
import {beginDrag,applyDrag} from './edit.mjs'
import {edgeSpeed} from '../src/reorder.js'
import {Icon} from './ui'
import {adjacentBlock} from '../src/cut.js'
import {timeOnBlock} from '../src/playheadSelection.js'
import {usePlayhead} from './playhead'
export const gold='#ffda52'
import {clock,trackLayout,ruler,gap,soundHeight,compactBlock,modelLane,scrubLane,trimGrip,blockFrame,trimNote} from './controls.mjs'
export {clock}

export function Button({label,run,primary=false,active=false,disabled=false,icon,access,symbol=primary?'check':undefined}:any){
  return <Pressable accessibilityRole="button" accessibilityLabel={access||label} disabled={disabled} onPress={run}
    style={({pressed})=>[css.btn,symbol&&{flexDirection:'row'},primary&&{backgroundColor:gold},active&&{borderColor:gold}, {opacity:disabled?.28:pressed?.58:1}]}>
    {symbol&&<Icon id={symbol} size={18} color={primary?'#16151b':active?gold:'#eeeef6'}/>}
    {icon&&<Text style={{color:active?gold:'#eeeef6',fontSize:21,fontWeight:'600'}}>{icon}</Text>}
    <Text numberOfLines={1} style={{flexShrink:1,color:primary?'#16151b':active?gold:'#e3e3ed',fontSize:icon?11:14,fontWeight:'600'}}>{label}</Text>
  </Pressable>
}

function placement(c:any,gesture:any){
  const trim=gesture?.id===c.id&&gesture.plan?.trim
  return {
    start:trim?trim.start:gesture?.plan?.positions?.get(c.id)??c.start,
    duration:trim?(trim.out-trim.in)/c.speed:clipEnd(c)-c.start
  }
}

const Tracks=memo(function Tracks({rows,width,length,version,select,gesture,begin,join,act}:any){
  const px=s.pps
  const step=Math.max(1,Math.ceil(66/px),Math.ceil(length/600))
  return <View style={{width:length*px+width,paddingHorizontal:width/2}}>
    <Pressable accessible={false} style={{height:ruler}} onPress={()=>select(null)}>
      {Array.from({length:Math.floor(length/step)+1},(_,i)=><Text key={i} style={{position:'absolute',color:'#9695a8',fontSize:11,left:i*step*px,top:4}}>╷ {clock(i*step).slice(0,-3)}</Text>)}
      {(s.markers||[]).map((m:any)=><View key={m.id} pointerEvents="none" accessibilityLabel={'Marqueur à '+clock(m.t)} style={{position:'absolute',left:m.t*px-5,top:2,width:10,height:13,borderBottomLeftRadius:5,borderBottomRightRadius:5,backgroundColor:m.color}}/>)}
    </Pressable>
    {rows.map(({track,clips,height}:any)=><React.Fragment key={track.id}><Pressable accessible={false} key={track.id} onPress={()=>select(null)}
      style={{marginBottom:gap,height,marginHorizontal:-trimGrip,zIndex:gesture&&clips.some((x:any)=>x.id===gesture.id)?3:0}}>
      <View pointerEvents="none" style={{position:'absolute',left:trimGrip,right:trimGrip,height,backgroundColor:'#22222e',borderRadius:9}}/>
      {clips.map((c:any)=>{
        const kind=c.linkId?'video':clipType(c),thumb=(mediaOf(c) as any)?.thumb
        const {start,duration}=placement(c,gesture)
        const selected=s.selectedId===c.id&&!s.soundSel
        const {left,width:blockWidth,grip}=blockFrame(start,duration,px,selected&&!c.linkId)
        const shift=gesture?.id===c.id?gesture.plan?.lane?.shift:0
        const compact=compactBlock(track,c)
        const blockHeight=compact?soundHeight:height
        // Rognage : poignée tirée en jaune, contour de la longueur d'origine et étiquette dans le bloc.
        const trimSide=gesture?.id===c.id&&gesture.plan?.trim?gesture.handle:null
        const note=trimSide?trimNote(c,gesture.plan.trim,trimSide):gesture?.id===c.id&&gesture.handle==='move'&&gesture.plan?'↔ Déplacer':''
        return <React.Fragment key={c.id}>
        {trimSide&&<View pointerEvents="none" style={{position:'absolute',left:trimGrip+c.start*px,width:Math.max(3,(clipEnd(c)-c.start)*px),
          top:(height-blockHeight)/2,height:blockHeight,borderRadius:9,borderWidth:2,borderStyle:'dashed',borderColor:gold,backgroundColor:'#ffd54a1a'}}/>}
        <Pressable accessibilityRole="button" accessibilityState={{selected}}
          accessibilityLabel={(({video:'Vidéo',image:'Photo',audio:'Son',text:'Texte'} as any)[kind]||'Bloc')+' '+(c.modelName||clipLabel(c))+', '+duration.toFixed(1).replace('.',',')+' secondes, commence à '+clock(start)}
          accessibilityHint="Touche deux fois pour choisir ce bloc et voir ses outils"
          accessibilityActions={[{name:'before',label:'Déplacer avant'},{name:'after',label:'Déplacer après'},{name:'copy',label:'Dupliquer'},{name:'delete',label:'Supprimer'}]}
          onAccessibilityAction={e=>act?.(c.id,e.nativeEvent.actionName)} hitSlop={compact?{top:2,bottom:2}:undefined} delayLongPress={300} onLongPress={e=>begin(c.id,'move',e)} onPress={e=>{e.stopPropagation();select(c)}} style={[css.block,{
          height:blockHeight,top:(shift||0)+(height-blockHeight)/2,
          left,width:blockWidth,paddingHorizontal:grip+6,zIndex:selected?2:0,opacity:gesture?.id===c.id&&!trimSide?.78:1,borderColor:trimSide?gold:selected?'white':'transparent',
          backgroundColor:c.linkId?'#664170':kind==='audio'?'#21574e':kind==='text'?'#734968':'#394665'}]}>
          {thumb&&<Image style={[StyleSheet.absoluteFill,{opacity:.44,left:Math.max(0,grip-2),right:Math.max(0,grip-2)}]} resizeMode="repeat" source={{uri:thumb}}/>}
          <Text numberOfLines={1} style={{color:'white',fontSize:12,fontWeight:'700'}}>{kind==='audio'?'♫  ':''}{c.trans?.type&&c.trans.type!=='none'?'◈  ':''}{c.modelName||clipLabel(c)}</Text>
          {note?<Text numberOfLines={1} style={{alignSelf:'flex-start',maxWidth:'100%',backgroundColor:gold,color:'#17161d',fontSize:11,fontWeight:'700',paddingHorizontal:6,borderRadius:6,overflow:'hidden'}}>{note}</Text>:
            !compact&&<Text numberOfLines={1} style={{color:'#ddddea',fontSize:11}}>{track.id}  ·  {duration.toFixed(1)} s</Text>}
          {!c.linkId&&c.keys?.length>0&&visibleKeys(c,px).map((t:number,i:number)=>
            <View key={i} pointerEvents="none" style={{position:'absolute',bottom:3,
              left:grip+Math.max(0,Math.min(duration*px-13,(t-c.start)*px-6)),width:10,height:10,
              transform:[{rotate:'45deg'}],backgroundColor:gold,borderWidth:1.5,borderColor:'#15151a',zIndex:4}}/>)}
          {grip>0&&(['left','right'] as const).map(side=><View key={side}
            accessibilityLabel={side==='left'?'Rogner le début':'Rogner la fin'}
            onStartShouldSetResponder={()=>true} onResponderGrant={e=>begin(c.id,side,e)}
            onResponderTerminationRequest={()=>false}
            style={{position:'absolute',[side]:-2,width:grip,top:-2,bottom:-2,zIndex:5,backgroundColor:trimSide===side?gold:'white',justifyContent:'center',alignItems:'center'}}>
            <View pointerEvents="none" style={{width:3,height:20,borderRadius:2,backgroundColor:'#34343f'}}/>
          </View>)}
        </Pressable>
        </React.Fragment>
      })}
      {gesture?.plan?.snap!=null&&(gesture.plan.lane?gesture.plan.lane.track===track.id:clips.some((x:any)=>x.id===gesture.id))&&
        <View pointerEvents="none" style={{position:'absolute',zIndex:4,top:-2,bottom:-2,left:trimGrip+gesture.plan.snap*px-1.5,width:3,borderRadius:2,backgroundColor:gold}}/>}
      {!s.selectedId&&track.kind==='video'&&clips.filter((c:any)=>c.text==null&&adjacentBlock(s,c)).map((c:any)=><Pressable accessibilityRole="button" key={'join'+c.id} onPress={e=>{e.stopPropagation();join(c.id)}} style={{position:'absolute',top:(height-30)/2,left:trimGrip+c.start*px-15,width:30,height:30,borderRadius:8,backgroundColor:'#eeeef6',alignItems:'center',justifyContent:'center'}}><Icon id={c.trans?.type&&c.trans.type!=='none'?'trans':'plus'} size={18} color="#141418"/></Pressable>)}
    </Pressable>
    </React.Fragment>)}
  </View>
})
export function Timeline({length,version,select,seek,playing,add,join,commit,zoom,act}:any){
  const time=usePlayhead()
  const {height}=useWindowDimensions()
  const {rows,addTop,viewport}=useMemo(()=>trackLayout(s),[version])
  const ref=useRef<React.ComponentRef<typeof ScrollView>>(null)
  const drag=useRef(false)
  const follow=useRef<ReturnType<typeof scrubLane>>(null)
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
    const a=active.current={id,handle,origin:x,x,originY:e.nativeEvent.pageY,dy:0,offset:s.time*s.pps,base:s.time*s.pps,plan:null as any}
    preview({...a})
    const compute=beginDrag(id,handle,rows)
    const lane=modelLane(rows,id)
    let last=Date.now(),previousX=x,previousTrack:string|undefined
    const step=()=>{
      if(active.current!==a)return
      const now=Date.now()
      const delta=edgeSpeed(a.x-9,width)*Math.min(50,now-last)/1000
      last=now
      const offset=Math.max(0,Math.min(length*s.pps,a.offset+delta))
      // Un appui immobile près du bord ne doit ni déplacer ni raccourcir un clip.
      const target=lane(a.dy)
      const changed=target?.track!==previousTrack
      if(changed||((a.plan||Math.abs(a.x-a.origin)>=2)&&(a.x!==previousX||offset!==a.offset))){
        if(offset!==a.offset)ref.current?.scrollTo({x:offset,animated:false})
        a.offset=offset
        previousX=a.x
        previousTrack=target?.track
        a.plan=compute((a.x-a.origin+offset-a.base)/s.pps,(offset+a.x-9-width/2)/s.pps,changed?undefined:a.plan?.snap,target)
        preview({...a})
      }
      frame.current=requestAnimationFrame(step)
    }
    frame.current=requestAnimationFrame(step)
  },[width,length,select,rows])
  function finish(ok:boolean){
    const a=active.current
    if(!a)return
    cancelAnimationFrame(frame.current)
    active.current=null
    preview(null)
    if(ok&&a.plan)commit(()=>{
      applyDrag(a.id,a.plan)
      if(a.handle==='move')s.time=a.offset/s.pps
    },true)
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
    }else if(active.current&&a){
      active.current.x=a.pageX
      active.current.dy=a.pageY-active.current.originY
    }
  }
  const tap=useCallback((block:any,soundOnly=false)=>{
    drag.current=false
    follow.current=null
    if(!block)return select(null)
    select(block.id,timeOnBlock(s.time,block.start,clipEnd(block)),soundOnly)
  },[select])
  useEffect(()=>{
    if(active.current&&active.current.handle!=='zoom')return
    if(playing)drag.current=false
    if(!drag.current)ref.current?.scrollTo({x:time*s.pps,animated:false})
  },[time,width,version,playing])
  function move(e:any){
    if(!drag.current||active.current)return
    const t=Math.min(length,Math.max(0,e.nativeEvent.contentOffset.x/s.pps))
    const next=follow.current?.(t,s.selectedId)
    if(next)select(next.id,t,next.soundOnly)
    else seek(t)
  }
  return <View onTouchStart={touch} onTouchMove={touch} onTouchEnd={()=>finish(true)} onTouchCancel={()=>finish(false)} onLayout={e=>setWidth(e.nativeEvent.layout.width)} style={{height:Math.max(108,Math.min(viewport,264,height*.275)),backgroundColor:'#1a1a24',borderRadius:16,overflow:'hidden'}}>
    <ScrollView scrollEnabled={!gesture} nestedScrollEnabled bounces={false} style={{flexGrow:0}}>
      <ScrollView ref={ref} scrollEnabled={!gesture} horizontal nestedScrollEnabled scrollEventThrottle={16} showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={()=>{if(active.current)return;follow.current=scrubLane(rows,s);drag.current=true;seek(time)}} onScroll={move} decelerationRate="fast"
        onScrollEndDrag={e=>{move(e);drag.current=false}} onMomentumScrollBegin={()=>{drag.current=true}}
        onMomentumScrollEnd={e=>{move(e);drag.current=false;follow.current=null}}>
        <Tracks rows={rows} width={width} length={length} version={version} select={tap} begin={begin} gesture={gesture} join={join} act={act}/>
      </ScrollView>
      <Pressable accessibilityLabel="Ajouter un média" accessibilityRole="button" onPress={add} style={{position:'absolute',right:6,top:addTop,alignItems:'center',justifyContent:'center',width:41,height:44,borderRadius:12,backgroundColor:'#313141'}}>
        <Icon id="plus" color={gold} size={22}/>
      </Pressable>
    </ScrollView>
    <View pointerEvents="none" style={{position:'absolute',left:'50%',marginLeft:-1,top:0,bottom:0,width:2,backgroundColor:gold}}>
      <View style={{backgroundColor:gold,height:15,width:14,left:-6,borderRadius:6}}/>
    </View>
  </View>
}
const css=StyleSheet.create({
  block:{position:'absolute',height:'100%',justifyContent:'center',paddingHorizontal:6,borderRadius:9,borderWidth:2,overflow:'hidden',gap:4},
  btn:{minHeight:43,paddingVertical:9,paddingHorizontal:13,alignItems:'center',justifyContent:'center',gap:5,borderRadius:15,backgroundColor:'#252530',borderWidth:1,borderColor:'transparent'}
})
