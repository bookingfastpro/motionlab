import React,{useEffect,useRef,useState} from 'react'
import {ActivityIndicator,Animated,View,Text,Image,Pressable,StyleSheet,Platform,Switch} from 'react-native'
import Svg,{Rect} from 'react-native-svg'
import {placeInScene,propsAt} from '../src/effects.js'
import {mediaOf,isActive,clipType} from '../src/state.js'
import {modelPose} from '../src/modelpreview.js'
import {useStill} from './still'
import {exportStep,cadrage} from './controls.mjs'
import {materialize,titleStill} from './graphics'
import {exportWarmup,warmPlan} from './textures.mjs'
import {s,engine} from './projects'
import {gold,Button} from './timeline'
import {Icon} from './ui'
import {exportSettings,aspect} from './model.mjs'

// Pendant le geste, déplacer un arrêt sur image du rush. Un seul recalcul
// du montage à la fin, même sur une vidéo 4K ou une piste avec des clés.
const StillLayer=React.memo(function StillLayer({clip,time,width,height,pose,textures}:any){
  const media:any=mediaOf(clip)
  const texture=textures?.get(clip.id)
  const still=useStill(clip,media,time,pose?1080:640)
  const uri=texture?titleStill(texture,clip,time):still
  if(!uri)return null
  const p=modelPose(clip,time,width,height,texture?width:media.width||width,texture?height:media.height||height,true)
  if(!p.length)return null
  const base=propsAt(clip,time)
  const k=pose?pose.scale/base.scale:1
  const x=p[1]+(pose?(pose.x-base.x)*width:0),y=p[2]+(pose?(pose.y-base.y)*height:0)
  return <View style={{position:'absolute',left:x-p[8]/2,top:y-p[9]/2,width:p[8],height:p[9],opacity:p[0],
    overflow:'hidden',borderRadius:p[10],transform:[{rotate:p[3]+(pose?((pose.rot||0)-(base.rot||0))*Math.PI/180:0)+'rad'},{scaleX:p[4]*k},{scaleY:p[5]*k}]}}>
    <Image source={{uri}} resizeMode="stretch" fadeDuration={0} style={{position:'absolute',width:p[13],height:p[14],left:p[11]-p[6],top:p[12]-p[7]}}/>
    {pose&&<View style={[StyleSheet.absoluteFill,{borderWidth:1.5/k,borderColor:gold}]}/>}
  </View>
})

// La vignette locale est disponible avant la construction du lecteur. Elle est
// remplacée par une capture au point de coupe si le chargement se prolonge.
export const OpeningFrame=React.memo(function OpeningFrame({width,height,time,revision,clock,ElementLayer}:any){
  const layers=React.useMemo(()=>{
    const z=s.tracks.map((t:any)=>t.id)
    return s.clips.filter((c:any)=>!c.audioOnly&&isActive(c,time)&&
      (c.text!=null||['video','image'].includes((mediaOf(c) as any)?.type)))
      .sort((a:any,b:any)=>z.indexOf(b.track)-z.indexOf(a.track))
  },[revision,time])
  return <View pointerEvents="none" style={{width,height,overflow:'hidden',backgroundColor:s.background}}>
    {layers.map((clip:any)=>clip.text!=null?
      <ElementLayer key={clip.id} clip={clip} clock={clock} time={time} width={width} height={height} playing={false}/>:
      <StillLayer key={clip.id} clip={clip} time={time} width={width} height={height}/>)}
  </View>
})

export function Manipulate({clip,width,height,room=width,commit,pause,textures,playing,displayed}:any){
  const [pose,set]=useState<any>(null)
  // Après le geste, garder l'aperçu à sa nouvelle place jusqu'à l'image du lecteur.
  const [held,hold]=useState(false)
  useEffect(()=>{if(displayed)hold(false)},[displayed])
  useEffect(()=>{
    if(!held)return
    const timer=setTimeout(()=>hold(false),2500)
    return ()=>clearTimeout(timer)
  },[held])
  const gesture=useRef<any>(null)
  const current=useRef<any>(null)
  const layers=React.useMemo(()=>{
    if(playing)return []
    const order=s.tracks.map((t:any)=>t.id)
    return s.clips.filter((x:any)=>!x.audioOnly&&isActive(x,s.time)&&
      (textures.has(x.id)||['image','video'].includes((mediaOf(x) as any)?.type)))
      .sort((a:any,b:any)=>order.indexOf(b.track)-order.indexOf(a.track))
  },[playing,clip,textures,s.time])
  function sample(e:any){
    const [a,b]=e.nativeEvent.touches
    if(!a)return
    const x=b?(a.pageX+b.pageX)/2:a.pageX
    const y=b?(a.pageY+b.pageY)/2:a.pageY
    const dist=b?Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY):0
    if(!gesture.current||!!gesture.current.dist!==!!dist){
      if(!gesture.current)pause()
      const time=gesture.current?.time??s.time
      gesture.current={x,y,dist,time,base:current.current||propsAt(clip,time)}
      return
    }
    const start=gesture.current
    const scale=Math.max(.05,Math.min(8,start.base.scale*(dist?dist/Math.max(1,start.dist):1)))
    const snap=(v:number)=>Math.abs(v)<.012?0:v
    current.current={...start.base,x:snap(start.base.x+(x-start.x)/width),y:snap(start.base.y+(y-start.y)/height),scale:Math.abs(scale-1)<.025?1:scale}
    set(current.current)
  }
  function finish(ok:boolean){
    const pose=current.current,time=gesture.current?.time??s.time
    current.current=null
    if(ok&&pose){
      commit(()=>{for(const key of ['x','y','scale','rot'])placeInScene(clip,key,pose[key]||0,time,width/height)},true)
      hold(Platform.OS==='ios')
    }
    gesture.current=null
    set(null)
  }
  // cadre de sélection (façon CapCut) : coins pour la taille, poignée pour pivoter
  // même géométrie que l'aperçu (modelPose) : cadrage, recadrage et taille compris
  const m:any=mediaOf(clip)
  const base0=propsAt(clip,s.time),live=pose||base0
  const g=m?.width&&!textures.has(clip.id)?modelPose(clip,s.time,width,height,m.width,m.height,true):[]
  const k=live.scale/(base0.scale||1)
  const bw=g.length?Math.abs(g[8]*g[4])*k:0,bh=g.length?Math.abs(g[9]*g[5])*k:0
  const cx=g.length?g[1]+(live.x-base0.x)*width:0,cy=g.length?g[2]+(live.y-base0.y)*height:0
  const turn=g.length?g[3]*180/Math.PI+((live.rot||0)-(base0.rot||0)):0
  function handle(kind:string){
    return {
      onStartShouldSetResponder:()=>true,onResponderTerminationRequest:()=>false,
      onResponderGrant:(e:any)=>{
        pause()
        const base=propsAt(clip,s.time),{locationX,locationY,pageX,pageY}=e.nativeEvent
        gesture.current={time:s.time,base,pageX,pageY,lx:locationX,ly:locationY,
          // centre du clip en coordonnées de page : déduit du point touché et de la position du doigt dans l'aperçu
          px:pageX-(e.nativeEvent.locationX??0),py:pageY-(e.nativeEvent.locationY??0)}
        frame.current?.measureInWindow((ox:number,oy:number)=>{if(gesture.current)gesture.current.origin=[ox+cx,oy+cy]})
      },
      onResponderMove:(e:any)=>{
        const g=gesture.current
        if(!g?.origin)return
        const [ox,oy]=g.origin,{pageX,pageY}=e.nativeEvent
        const dx=pageX-ox,dy=pageY-oy,b=g.base
        if(kind==='rot'){
          g.a0??=Math.atan2(dy,dx)
          let a=(b.rot||0)+(Math.atan2(dy,dx)-g.a0)*180/Math.PI
          a=((a+540)%360)-180
          for(const t of [-180,-90,0,90,180])if(Math.abs(a-t)<4)a=t
          current.current={...b,rot:Math.round(a)}
        }else{
          g.d0??=Math.max(1,Math.hypot(dx,dy))
          const sc=Math.max(.05,Math.min(8,b.scale*Math.hypot(dx,dy)/g.d0))
          current.current={...b,scale:Math.abs(sc-1)<.025?1:sc}
        }
        set(current.current)
      },
      onResponderRelease:()=>finish(true),onResponderTerminate:()=>finish(false),
    }
  }
  const frame=useRef<any>(null)
  // Montrer le résultat tout de suite, sans attendre que le lecteur soit reconstruit.
  const quick=(fn:()=>void)=>{commit(fn,true);hold(Platform.OS==='ios')}
  const framing=m?.width&&!textures.has(clip.id)?cadrage(clip,s.time,width,height,m.width,m.height):null
  const place=(values:Record<string,number>)=>{for(const k in values)placeInScene(clip,k,values[k],s.time,width/height)}
  const actions:[string,string,string,(()=>void)|null][]=[
    ...(framing?[framing.next?['layer-video',framing.filled?'Ajuster':'Remplir',framing.filled?'Ajuster au cadre':'Remplir le cadre',
      ()=>quick(()=>{const {fit,...values}=framing.next!;clip.fit=fit;place(values)})]:
      ['check','Rempli','La vidéo remplit déjà le cadre',null]]:[]) as any,
    ['mirror','Retourner','Retourner horizontalement',()=>quick(()=>{clip.flip=!clip.flip})],
    ['al-center','Recentrer','Recentrer',()=>quick(()=>place({x:0,y:0}))],
    ['reset','Origine','Taille et position d’origine',()=>quick(()=>place({x:0,y:0,scale:1,rot:0}))]]
  const barWidth=Math.min(room-16,344)
  return <><View style={{position:'absolute',width,height,overflow:'hidden'}} onStartShouldSetResponder={()=>true}
    onResponderGrant={sample} onResponderMove={sample} onResponderRelease={()=>finish(true)} onResponderTerminate={()=>finish(false)}>
    {!playing&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:s.background,opacity:pose||held?1:0}]}>
      {layers.map((layer:any)=><StillLayer key={layer.id} clip={layer} time={s.time} width={width} height={height}
        textures={textures} pose={layer===clip?pose||propsAt(clip,s.time):null}/>)}
      {pose&&<Text style={{position:'absolute',top:8,color:gold,padding:5,borderRadius:6,backgroundColor:'#15151dcc',alignSelf:'center',fontVariant:['tabular-nums']}}>{Math.round(pose.scale*100)} %{pose.rot?' · '+Math.round(pose.rot)+'°':''}</Text>}
    </View>}
    <View ref={frame} pointerEvents="none" style={StyleSheet.absoluteFill}/>
    {!playing&&bw>0&&<View pointerEvents="box-none" style={{position:'absolute',left:cx-bw/2,top:cy-bh/2,width:bw,height:bh,borderWidth:1.5,borderColor:gold,transform:[{rotate:turn+'deg'}]}}>
      {[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=><View key={u+'-'+v} {...handle('size')} hitSlop={14} accessibilityLabel="Agrandir ou réduire"
        style={{position:'absolute',left:u*bw-8,top:v*bh-8,width:16,height:16,borderRadius:8,backgroundColor:'#fff',borderWidth:1.5,borderColor:gold}}/>)}
      <View {...handle('rot')} hitSlop={12} accessibilityLabel="Pivoter" style={{position:'absolute',left:bw/2-14,top:Math.min(bh+10,height-cy+bh/2-34),width:28,height:28,borderRadius:14,backgroundColor:'#fff',alignItems:'center',justifyContent:'center'}}>
        <Icon id="reset" size={15} color="#1b1a22"/></View>
    </View>}
  </View>
    {/* Hors du cadre vidéo : un projet vertical est plus étroit que la barre et la coupait. */}
    {!playing&&!pose&&bw>0&&<View style={{position:'absolute',left:(width-barWidth)/2,width:barWidth,top:Math.max(8,Math.min(height-52,cy-bh/2-52)),
      flexDirection:'row',padding:3,borderRadius:14,backgroundColor:'#1b1a22f2',borderWidth:1,borderColor:'#ffffff22'}}>
      {actions.map(([icon,label,access,run])=>
        <Pressable key={label} onPress={run||undefined} disabled={!run} hitSlop={{top:4,bottom:4}} accessibilityRole="button" accessibilityLabel={access} accessibilityState={{disabled:!run}}
          style={({pressed})=>({flexGrow:1,flexShrink:1,paddingHorizontal:4,height:38,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,borderRadius:11,backgroundColor:pressed?'#ffffff1f':'transparent'})}>
          <Icon id={icon} size={16} color={run?'#fff':gold}/>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} maxFontSizeMultiplier={1.15} style={{color:run?'#e4e3ee':gold,fontSize:12,fontWeight:'600',flexShrink:1}}>{label}</Text></Pressable>)}
    </View>}
  </>
}

export function ScrubValue({title,value:outer,min,max,unit,onChange,icon,compact=false}:any){
  const size=useRef(1)
  // le curseur suit le doigt tout seul : l'éditeur n'a pas à se redessiner pour qu'il bouge
  const [value,show]=useState(outer)
  const dragging=useRef(false)
  useEffect(()=>{if(!dragging.current)show(outer)},[outer])
  const change=(x:number)=>{
    const next=Math.max(min,Math.min(max,Math.round(x)))
    if(value!==next){show(next);onChange(next)}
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
    <View accessible accessibilityLabel={title} accessibilityRole="adjustable" accessibilityValue={{min,max,now:value,text:value+' '+(unit||'')}}
      accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={e=>change(value+(e.nativeEvent.actionName==='increment'?1:-1)*Math.max(1,Math.round((max-min)/20)))}
      style={{height:44,justifyContent:'center',marginHorizontal:11}} onLayout={e=>{size.current=e.nativeEvent.layout.width}}
      onStartShouldSetResponder={()=>true} onResponderGrant={e=>{dragging.current=true;seek(e)}} onResponderMove={seek}
      onResponderRelease={()=>{dragging.current=false}} onResponderTerminate={()=>{dragging.current=false}} onResponderTerminationRequest={()=>false}>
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
  const [duck,lower]=useState(Math.round((clip.duck||0)*100))
  const music=clipType(clip)==='audio'
  const max=Math.min(5000,Math.floor(length*1000))
  return <View style={{width:'100%',gap:8}}>
    <ScrubValue title="Volume" value={volume} min={0} max={100} unit="%" onChange={set}/>
    <ScrubValue title="Fondu d’entrée" value={start} min={0} max={max} unit="ms" onChange={(v:number)=>{fadeIn(v);fadeOut(Math.min(end,Math.floor(length*1000)-v))}}/>
    <ScrubValue title="Fondu de sortie" value={end} min={0} max={max} unit="ms" onChange={(v:number)=>{fadeOut(v);fadeIn(Math.min(start,Math.floor(length*1000)-v))}}/>
    {music&&<View style={{gap:6,padding:12,borderRadius:16,backgroundColor:'#25252f'}}>
      <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
        <View style={{flex:1}}><Text style={styles.label}>Baisser sous la voix</Text>
          <Text style={{color:'#b7b5c5',fontSize:13}}>La musique s’efface quand une voix ou le son d’une vidéo joue.</Text></View>
        <Switch accessibilityLabel="Baisser la musique sous la voix" value={duck>0} trackColor={{true:'#bc932c'}} onValueChange={on=>lower(on?75:0)}/>
      </View>
      {duck>0&&<ScrubValue title="Force de la baisse" value={duck} min={5} max={100} unit="%" onChange={lower}/>}
    </View>}
    <Button label="Appliquer" primary run={()=>apply(volume/100,start/1000,end/1000,duck/100)}/>
  </View>
}

export function ExportOptions({start,duration,sourceFps}:any){
  const [short,resize]=useState(1080)
  const [fps,rate]=useState(sourceFps||30)
  const [mbps,adjust]=useState(0)
  const opt=exportSettings(s.aspect,short,fps,mbps)
  const warm=useRef<any>(null)
  useEffect(()=>{
    if(!engine.keepLayer||!s.clips.some((c:any)=>c.text!=null))return
    const timer=setTimeout(()=>{
      warm.current=exportWarmup((active:any,idle:any,report:any)=>{
        const plan=warmPlan(opt,s.clips)
        if(plan.visual.length)return materialize(plan,s.clips,active,false,undefined,report,s.media,idle)
      })
    },500)
    return ()=>{clearTimeout(timer);warm.current?.cancel();warm.current=null}
  },[opt.width,opt.height,fps])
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
    {fps>sourceFps&&<Text style={styles.hint}>Animations et transitions à {fps} i/s. Les rushs filmés à une cadence inférieure conservent leurs images d’origine.</Text>}
    <View>
      <ScrubValue title="Débit vidéo" value={speed} min={1} max={120} unit="Mb/s" onChange={adjust}/>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={()=>adjust(0)}><Text style={{color:mbps?'#c3c3cf':gold,fontSize:13}}>Auto · {opt.recommended} Mb/s{mbps?'   ↺  Rétablir le débit conseillé':''}</Text></Pressable>
    </View>
    <Button primary symbol="export" label="Exporter la vidéo" run={()=>start(opt,warm.current)}/>
  </View>
}
const styles=StyleSheet.create({
  choice:{flex:1,borderRadius:12,borderWidth:1,borderColor:'#363642',backgroundColor:'#292934',minHeight:40,alignItems:'center',justifyContent:'center'},
  label:{fontSize:15,fontWeight:'700',color:'#f8f8fe'},hint:{color:'#b2b2c4',fontSize:13}
})

const Outline=Animated.createAnimatedComponent(Rect)
function Preparation({status,encoding}:any){
  const [detail,update]=useState(status.current)
  useEffect(()=>{
    if(encoding)return
    const timer=setInterval(()=>update(status.current),100)
    return ()=>clearInterval(timer)
  },[encoding,status])
  return <View style={{alignItems:'center',gap:9}} accessibilityRole="progressbar">
    <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
      <ActivityIndicator size="small" color={gold}/>
      <Text style={{color:gold,fontSize:17,fontWeight:'700'}}>{encoding?'Encodage de la vidéo':'Préparation des calques'}</Text>
    </View>
    <Text style={{color:'#b8b8cb',fontSize:14,fontVariant:['tabular-nums']}}>
      {encoding?'Création du fichier MP4…':detail}
    </Text>
  </View>
}
export function Exporting({cover,done,close,share,cancel,encoding,preparation}:any){
  const [progress]=useState(()=>new Animated.Value(0))
  const current=useRef(0)
  const [percent,set]=useState(0)
  useEffect(()=>{
    if(!done&&(!encoding||Platform.OS!=='ios'))return
    let frame=0,last=performance.now(),poll=-Infinity,target=current.current
    const step=()=>{
      const now=performance.now()
      if(!done&&now-poll>=95){
        target=Math.max(target,engine.progress()||0)
        poll=now
      }
      const next=exportStep(current.current,target,done,now-last)
      last=now
      if(next!==current.current){
        current.current=next
        progress.setValue(next)
        set(Math.floor(next*100))
      }
      if(next<1)frame=requestAnimationFrame(step)
    }
    step()
    return ()=>cancelAnimationFrame(frame)
  },[done,encoding,progress])
  const ratio=aspect(s.aspect),w=Math.min(278,244*ratio),h=w/ratio
  const length=2*(w+h)-8*18+2*Math.PI*18
  const offset=React.useMemo(()=>progress.interpolate({inputRange:[0,1],outputRange:[length,0]}),[progress,length])
  return <View style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center',backgroundColor:'#111118',gap:23}]}>
    <Text style={{color:'#fafafa',fontWeight:'800',fontSize:24}}>{done?'Vidéo exportée !':'Création de la vidéo'}</Text>
    <View style={{width:w,height:h,alignItems:'center',justifyContent:'center',borderRadius:18,backgroundColor:'#22222e'}}>
      {cover&&<Image resizeMode="contain" style={[StyleSheet.absoluteFill,{borderRadius:18}]} source={{uri:cover}}/>}
      <Svg width={w+8} height={h+8} style={{position:'absolute',top:-4,left:-4}}>
        <Outline x={4} y={4} width={w} height={h} rx={18} stroke={percent===100?'#69e7af':gold} strokeWidth={4} fill="none" strokeDasharray={[length,length]} strokeLinecap="round" strokeDashoffset={offset}/>
      </Svg>
      {percent===100&&<View style={{borderRadius:28,padding:12,backgroundColor:'#69e7af'}}><Icon id="check" color="#15151d" size={30}/></View>}
    </View>
    <View style={{height:52,justifyContent:'center'}}>
      {!done&&!percent?<Preparation status={preparation} encoding={encoding}/>:
        <Text style={{color:gold,fontSize:19,fontWeight:'700',fontVariant:['tabular-nums']}}>{percent} %</Text>}
    </View>
    {done?<><Button primary symbol="share" label="Enregistrer ou partager" run={share}/><Button symbol="back" label="Retour au montage" run={close}/></>:Platform.OS==='ios'&&<Pressable accessibilityRole="button" onPress={cancel}><Text style={{color:'white',padding:12}}>Annuler</Text></Pressable>}
  </View>
}
