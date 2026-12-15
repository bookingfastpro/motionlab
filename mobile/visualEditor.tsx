import React,{useEffect,useRef,useState} from 'react'
import {View,Text,Image,Pressable,Animated,Platform,ScrollView,ActivityIndicator,Alert} from 'react-native'
import * as Pick from 'expo-image-picker'
import {File} from 'expo-file-system'
import {Skia,SkiaPictureView} from '@shopify/react-native-skia'
import {cutShapes,paintCut,designKeys} from '../src/motionCuts.js'
import {painter} from './paint.js'
import {BLENDS,MASKS} from '../src/effects.js'
import {clipEnd,linkedClips,mediaOf} from '../src/state.js'
import {blockRows,adjacentBlock} from '../src/cut.js'
import {buildPlan,transitionOptions} from './model.mjs'
import {replaceSlot,soundInSlot,previewSpan} from './styling.mjs'
import {materialize} from './graphics'
import {s,root,importAsset} from './projects'
import {pickColor} from './swatches.mjs'
import {Gallery,Icon,Tap,usePixels} from './ui'
import {ScrubValue} from './preview'
import {gold} from './timeline'
import {Actions,Strip,Toggle,Colors,Position,Motions,kit} from './editorKit'
import {picture} from './library'
import {AIControls,RetimeControls} from './intelligence'
import {retimeEdits} from './smart.mjs'
import {useStill} from './still'

const transitions=transitionOptions(Platform.OS)
export const visualPanels=['IA','Ralenti','Masque','Fusion','Fond vert','Animer','Transition','Modèle','Position','Filtres','Effets +']
const rowWrap={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:6}
// La vignette illustre la direction du raccord. Le toucher court fait jouer
// le vrai compositeur sur les deux rushs, à la coupe de la timeline.
function DesignCut({type,left,right,held}:any){
  const [pic,set]=useState<any>()
  const [second,switchSide]=useState(false)
  useEffect(()=>{
    let raf=0
    const start=performance.now()
    const draw=()=>{
      const p=held?((performance.now()-start)/1150)%1:.24
      const recorder=Skia.PictureRecorder()
      const canvas=recorder.beginRecording(Skia.XYWHRect(0,0,82,51))
      const brush=painter(Skia,canvas,new Map())
      try{
        paintCut(brush,cutShapes(type,p,82,51),82,51)
        set(recorder.finishRecordingAsPicture())
        switchSide(p>=.5)
      }finally{brush.dispose();recorder.dispose()}
      if(held)raf=requestAnimationFrame(draw)
    }
    draw()
    return ()=>cancelAnimationFrame(raf)
  },[held,type])
  useEffect(()=>()=>pic?.dispose(),[pic])
  const uri=second?right:left
  return <View style={{width:82,height:51,borderRadius:10,overflow:'hidden',backgroundColor:second?'#41a698':'#6962c4'}}>
    {!!uri&&<Image source={{uri}} style={{width:82,height:51,position:'absolute'}}/>}
    <SkiaPictureView style={{width:82,height:51}} picture={pic}/>
  </View>
}
const CutSample=React.memo(function CutSample({type,left,right,icon,held}:any){
  const [p]=useState(()=>new Animated.Value(.48))
  useEffect(()=>{
    if(!held){p.setValue(.48);return}
    p.setValue(0)
    const anim=Animated.loop(Animated.timing(p,{toValue:1,duration:1100,useNativeDriver:true,isInteraction:false}))
    anim.start()
    return ()=>anim.stop()
  },[held,p])
  const mix=(from:number,to:number)=>p.interpolate({inputRange:[0,1],outputRange:[from,to]})
  const peak=p.interpolate({inputRange:[0,.5,1],outputRange:[0,1,0]})
  const vertical=/Up|Down/.test(type)
  const angle=type.endsWith('Up')?'-90deg':type.endsWith('Down')?'90deg':'0deg'
  const dist=(vertical?51:82)*(/Right|Down/.test(type)?-1:1)
  const shift=(from:number,to:number)=>vertical?{translateY:mix(from,to)}:{translateX:mix(from,to)}
  const push=type.startsWith('slide'),reveal=type==='reveal',cover=type.startsWith('cover')
  const zoom=type==='zoom'||type==='zoomOut'
  const a=push||reveal?[shift(0,-dist)]:zoom?[{scale:mix(1,type==='zoom'?1.9:.4)}]:[]
  const b=push||cover?[shift(dist,0)]:zoom?[{scale:mix(type==='zoom'?.4:1.9,1)}]:
    type==='spin'?[{rotate:p.interpolate({inputRange:[0,1],outputRange:['-150deg','0deg']})}]:
    type==='bounce'?[{translateY:p.interpolate({inputRange:[0,.55,.72,1],outputRange:[-51,0,-12,0]})}]:
    type==='circle'?[{scale:mix(.02,1.3)}]:type==='barn'||type==='split'?[{scaleX:mix(.01,1)}]:
    type.startsWith('wipe')?[shift(dist,0)]:[]
  const card=(uri:string,color:string,transform:any[],opacity:any=1,circle=false)=>
    <Animated.View style={{position:'absolute',width:82,height:51,opacity,transform,backgroundColor:color,overflow:'hidden',borderRadius:circle?32:0}}>
      {!!uri&&<Image source={{uri}} style={{width:82,height:51}}/>}
    </Animated.View>
  return <View style={{width:82,height:51,overflow:'hidden',borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:'#14141a'}}>
    {reveal&&card(right,'#41a698',[])}
    {card(left,'#6962c4',a)}
    {!reveal&&type!=='none'&&card(right,'#41a698',b,!b.length||zoom||type==='spin'?p:1,type==='circle')}
    {['black','white'].includes(type)&&card('',type,[],peak)}
    {!held&&<View style={{backgroundColor:'#10101cbb',padding:5,borderRadius:17,transform:[{rotate:angle}]}}>
      <Icon id={icon} size={16} color={gold}/>
    </View>}
  </View>
})
function TransitionIcons({clip,change,all,toggle}:any){
  const [held,hold]=useState('')
  const pair=React.useMemo(()=>adjacentBlock(s,clip),[clip.id])
  const left=pair&&picture(mediaOf(pair.prev)),right=pair&&picture(mediaOf(pair.block))
  const current=clip.trans?.type||'none'
  const [tab,switchTab]=useState(designKeys.includes(current)?'design':'usual')
  const symbols:Record<string,string>={none:'close',fade:'blend',circle:'mask',spin:'rotate',zoom:'zoom-in',zoomOut:'zoom-out',black:'shade',white:'sun',pixelate:'tpl',blur:'drop',desat:'contrast',bounce:'anim',split:'cut',luma:'sun',wipeDiag:'move',wipe:'earlier',wipeSoft:'drop',barn:'mask',reveal:'earlier'}
  return <>
    {Platform.OS==='ios'&&<Strip options={[['usual','Classiques','trans'],['design','Motion design','spark']]} value={tab} choose={switchTab}/>}
    {current!=='none'&&<ScrubValue title="Durée" icon="speed" min={100} max={2000} value={Math.round(clip.trans.dur*1000)} unit="ms" onChange={(v:number)=>change({...clip.trans,dur:Math.round(v/50)*.05})}/>}
    <View style={rowWrap}>
      {transitions.filter(t=>t.type==='none'||designKeys.includes(t.type)===(tab==='design')).map(({type,label,dur})=><Pressable accessibilityRole="button" accessibilityState={{selected:current===type}} key={type}
        delayLongPress={220} onLongPress={()=>hold(type)} onPressOut={()=>hold('')} onPress={()=>change(type==='none'?null:{type,dur})} style={[kit.card,{width:'31%',paddingHorizontal:3,overflow:'hidden',alignItems:'center',borderWidth:1,borderColor:current===type?gold:'#393947'}]}>
        {designKeys.includes(type)?<DesignCut type={type} left={left} right={right} held={held===type}/>:<CutSample type={type} left={left} right={right} icon={symbols[type]||(type.endsWith('Left')?'earlier':'later')} held={held===type}/>}
        <Text style={{fontSize:12,textAlign:'center',color:current===type?gold:'#e4e3ec'}}>{label}</Text>
      </Pressable>)}
    </View>
    <Toggle label="Appliquer à toutes les coupes vidéo" icon="trans" value={all} change={toggle}/>
  </>
}
function ModelOptions({parts,media,replace,update,browse,busy}:any){
  const slots=parts.filter((p:any)=>p.frame)
  const [index,select]=useState(0)
  const [group,link]=useState(true)
  const slot=slots[index]
  const [end,key]=useState('0')
  const [tab,go]=useState('media')
  if(!slot)return null
  const m=media.find((a:any)=>a.id===slot.mediaId)
  const frame=slot.frame
  const margin=Math.min(.55,(clipEnd(slot)-slot.start)/3)
  const at=end==='1'?clipEnd(slot)-margin:slot.start+margin
  function editSlot(next:any,scope?:string){
    const [start,stop]=scope?previewSpan(next,scope):[at,undefined]
    update(parts.map((p:any)=>p===slot?next:p),start,!!scope,stop)
  }
  const targets=(all:boolean,patch:any,where?:number)=>update(parts.map((p:any)=>p.frame&&(all||p===slot)?{...p,frame:{...p.frame,...patch}}:p),where??slot.start+margin)
  const scrub=(field:string,title:string,min:number,max:number,k:number,def:number,icon:string,all=false,unit='%')=>
    <ScrubValue title={title} icon={icon} min={min} max={max} value={Math.round((frame[field]??def)*k)} unit={unit}
      onChange={(v:number)=>targets(all,{[field]:v/k},!all&&end==='1'?clipEnd(slot)-margin:undefined)}/>
  return <>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
      {slots.map((p:any,i:number)=>{
        const src=picture(media.find((a:any)=>a.id===p.mediaId))
        return <Pressable key={p.id} accessibilityRole="button" onPress={()=>{select(i);key('0');update(parts,p.start+Math.min(.55,(clipEnd(p)-p.start)/3))}}
          style={[kit.card,{width:95,padding:5,borderWidth:1,borderColor:index===i?gold:'#444454'}]}>
          {src&&<Image source={{uri:src}} style={{width:'100%',height:54,borderRadius:8}}/>}
          <Text style={{color:index===i?gold:'#eeeef6',textAlign:'center'}}>Cadre {i+1}</Text>
        </Pressable>
      })}
    </ScrollView>
    <View style={kit.row}>
      <Text style={[kit.label,{flex:1}]} numberOfLines={1}>{m?.name}</Text>
      {busy?<ActivityIndicator color={gold}/>:<Tap id="upload" access="Importer un remplacement" run={()=>browse(slot)}/>}
      {m?.type==='video'&&m.hasAudio!==false&&<Tap id={slot.volume?'vol-mid':'vol-off'} access={slot.volume?'Couper le son':'Activer uniquement ce son'} run={()=>update(soundInSlot(parts,slot.id,!slot.volume),slot.start,true,clipEnd(slot))}/>}
    </View>
    <Strip options={[['media','Média','media'],['frame','Cadrage','scale'],['style','Style','palette'],['position','Position','move'],['anim','Animer','anim']]} value={tab}
      choose={(v:string)=>{go(v);update(parts,at)}}/>
    {tab==='media'&&<>
    <Text style={kit.label}>Remplacer par un média du projet</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:7}}>
      {media.filter((a:any)=>!a.gen&&a.type!=='audio').map((a:any)=><Pressable key={a.id} onPress={()=>replace(slot,a)} accessibilityRole="button" accessibilityLabel={a.name}>
        <Image source={{uri:picture(a)}} style={{width:67,height:56,borderRadius:10,borderWidth:2,borderColor:a.id===m?.id?gold:'transparent'}}/>
      </Pressable>)}
    </ScrollView>
    </>}
    {(tab==='frame'||tab==='position')&&<Strip options={[['0','Début','start'],['1','Fin','later']]} value={end} choose={(v:string)=>{key(v);update(parts,v==='1'?clipEnd(slot)-margin:slot.start+margin)}}/>}
    {tab==='position'&&<Position clip={slot} time={at} onChange={editSlot}/>}
    {tab==='anim'&&<Motions clip={slot} onChange={editSlot}/>}
    {tab==='frame'&&<>
    {scrub('w','Largeur du cadre',5,200,100,1,'scale')}
    {scrub('h','Hauteur du cadre',5,200,100,1,'layer-video')}
    {scrub('z'+end,'Zoom intérieur',100,400,100,frame.z0??1,'scale')}
    {scrub('px'+end,'Cadrage horizontal',-100,100,100,frame.px0??0,'move')}
    {scrub('py'+end,'Cadrage vertical',-100,100,100,frame.py0??0,'move')}
    </>}
    {tab==='style'&&<>
    <Toggle value={group} change={link} label="Même habillage sur tous les cadres" icon="linked"/>
    <Colors label="Bordure" initial="#ffffff" value={frame.bc} change={(v?:string)=>targets(group,{bc:v||'#ffffff',...(frame.bw?{}:{bw:4})})}/>
    {scrub('bw','Épaisseur',0,40,1,0,'detail',group,'‰')}
    {scrub('r','Arrondi',0,50,100,0,'mask',group)}
    <Toggle icon="sun" label="Lueur colorée" value={!!frame.gc} change={(on:boolean)=>targets(group,{gc:on?'#ffda52':undefined,...(on&&!frame.sh?{sh:.65}:{})})}/>
    {!!frame.gc&&<Colors label="Couleur de la lueur" initial="#ffda52" value={frame.gc} change={(gc?:string)=>targets(group,{gc:gc||'#ffda52'})}/>}
    {scrub('sh',frame.gc?'Lueur':'Ombre',0,100,100,0,'shade',group)}
    </>}
  </>
}

export function VisualEditor({clip,panel,ready,preview,apply,position}:any){
  const model=panel==='Modèle',transition=panel==='Transition',motion=panel==='Effets +',gallery=motion||panel==='Filtres'
  const [base]=useState<any[]>(()=>model?linkedClips(clip):[clip])
  const [request,change]=useState<any>(null)
  const [added,store]=useState<any[]>([])
  const imports=useRef<any[]>([])
  const [busy,working]=useState(false)
  const [error,warn]=useState('')
  const [pending,wait]=useState(false)
  const [status,report]=useState('')
  const [generation,restart]=useState(0)
  const [dirty,mark]=useState(panel==='Ralenti')
  const [all,toggle]=useState(false)
  const [time]=useState(()=>position>=clip.start&&position<clipEnd(clip)?position:clip.start)
  const parts=request?.parts||base
  const target=parts[0]
  const media=[...s.media,...added]
  const frame=useStill(clip,mediaOf(clip),time,420,panel==='Masque'||panel==='Fond vert')
  const source=usePixels(frame,panel==='Fond vert',true)
  const area=useRef({width:1,height:1})
  function update(parts:any[],at=time,play=false,end?:number){
    change({parts,at,play,end})
  }
  function patch(values:any,at=time,play=false,end?:number){update([{...target,...values}],at,play,end)}
  function replace(slot:any,m:any){
    update(parts.map((p:any)=>p===slot?replaceSlot(p,m):p),slot.start+Math.min(.65,(clipEnd(slot)-slot.start)/2))
  }
  const live=useRef(true)
  useEffect(()=>{
    live.current=true
    return ()=>{
      live.current=false
      for(const m of imports.current)if(!s.media.some((a:any)=>a.id===m.id)){
        try{new File(root,m.file).delete()}catch{}
      }
    }
  },[])
  async function browse(slot:any){
    if(busy)return
    working(true)
    try{
      const result=await Pick.launchImageLibraryAsync({mediaTypes:['images','videos'],quality:1,videoExportPreset:Pick.VideoExportPreset.Passthrough})
      if(!result.canceled&&live.current){
        const a=result.assets[0]
        const m=await importAsset(a,a.type==='video'?'video':'image')
        if(!live.current){new File(root,m.file).delete();return}
        imports.current.push(m)
        store([...imports.current]);replace(slot,m)
      }
    }catch{Alert.alert('Impossible de remplacer ce média.')}
    finally{if(live.current)working(false)}
  }
  const edits=React.useMemo(()=>{
    if(panel==='Ralenti')return retimeEdits(s.clips,clip,target)
    const map=new Map<string,any>(parts.map((p:any)=>[p.id,p]))
    if(transition&&all)for(const {track,clips} of blockRows(s)){
      if(track.kind!=='video')continue
      const sorted=clips.slice().sort((a:any,b:any)=>a.start-b.start)
      for(let i=1;i<sorted.length;i++){
        const c=sorted[i],prev=sorted[i-1]
        if(c.text!=null||prev.text!=null||Math.abs(c.start-clipEnd(prev))>.05)continue
        const part=s.clips.find((x:any)=>x.id===c.id)
        if(part)map.set(c.id,{...part,trans:target.trans&&{...target.trans}})
      }
    }
    return map
  },[parts,all])
  useEffect(()=>{
    if(!request||!ready){wait(false);return}
    let active=true
    wait(true);warn('');report('')
    const handle=setTimeout(async()=>{
      try{
        const clips=s.clips.map((c:any)=>edits.get(c.id)||c)
        const plan=buildPlan({...s,clips,media},Platform.OS)
        const raw=await materialize(plan,clips,()=>active,Platform.OS==='ios',undefined,label=>{if(active)report(label)},media)
        if(active&&raw)preview(raw,request.at,request.play,request.end??null)
      }catch(e:any){if(active)warn(e.message||'Aperçu indisponible')}
      finally{if(active)wait(false)}
    },145)
    return ()=>{active=false;clearTimeout(handle)}
  },[request,ready,edits])
  const field=motion?'motion':'filter'
  const fx=target[field]
  const mask=panel==='Masque'
  const ck={color:'#00ff00',similarity:40,smooth:20,spill:50,...target.chroma}
  function chroma(values:any){patch({chroma:{...ck,...values}})}
  function join(trans:any){
    const at=adjacentBlock(s,clip)?.block.start??clip.start
    patch({trans},Math.max(0,at-(trans?.dur||0)-.25),true,at+.55)
  }
  return <View style={{flex:1,gap:8}}>
    {gallery?<Gallery title={panel} clip={clip} time={time} media={mediaOf(clip)} current={fx?.id} audition
      choose={(a:any)=>patch({[field]:a.id?motion?{id:a.id,amount:1,rate:1}:{id:a.id,amount:100}:null},motion?clip.start:time,motion,Math.min(clipEnd(clip),clip.start+3))}>
      <View style={kit.row}>
        <Tap id="reset" access="Aucun effet" run={()=>patch({[field]:null})}/>
        {fx?<View style={{flex:1}}><ScrubValue icon="sliders" title="Intensité" min={0} max={motion?200:100} value={Math.round(fx.amount*(motion?100:1))} unit="%"
          onChange={(v:number)=>patch({[field]:{...fx,amount:v/(motion?100:1)}},motion?clip.start:time,motion,clipEnd(clip))}/></View>:<Text style={kit.label}>Original</Text>}
      </View>
      {motion&&fx&&<ScrubValue icon="speed" title="Vitesse" min={25} max={300} unit="%" value={Math.round((fx.rate||1)*100)} onChange={(v:number)=>patch({motion:{...fx,rate:v/100}},clip.start,true,clipEnd(clip))}/>}
    </Gallery>:<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:12,paddingBottom:16}}>
      {panel==='IA'&&<AIControls key={generation} clip={target} update={update} lock={working}/>}
      {panel==='Ralenti'&&<RetimeControls key={generation} clip={target} update={update} pending={pending} status={status} dirty={mark}
        cancel={()=>{change(null);warn('');preview('',time,false,null)}}/>}
      {model&&<ModelOptions parts={parts} media={media} update={update} replace={replace} browse={browse} busy={busy}/>}
      {panel==='Animer'&&<Motions clip={target} onChange={(c:any,key:string)=>{const [a,b]=previewSpan(c,key);update([c],a,true,b)}}/>}
      {panel==='Position'&&<Position clip={target} time={time} onChange={(c:any)=>update([c])}/>}
      {transition&&<TransitionIcons clip={target} change={join} all={all} toggle={toggle}/>}
      {(mask||panel==='Fusion')&&<View style={rowWrap}>{Object.entries(mask?MASKS:BLENDS).map(([id,label])=>{
        const active=mask?(target.mask||'none')===id:(target.blend||'source-over')===id
        return <Pressable accessibilityRole="button" key={id} onPress={()=>patch({[mask?'mask':'blend']:id})}
          style={[kit.card,{alignItems:'center',width:'31%',borderWidth:1,borderColor:active?gold:'#393947'}]}>
          {mask?<Image source={{uri:frame}} style={{width:id==='circle'||id==='square'?52:76,height:52,borderRadius:id==='circle'?30:id==='rounded'?8:0}}/>:
            <View style={{width:68,height:52,justifyContent:'center'}}>
              <View style={{width:42,height:42,borderRadius:25,backgroundColor:'#af66fb'}}/>
              <View style={{position:'absolute',right:0,width:42,height:42,borderRadius:25,backgroundColor:'#fbba4c',mixBlendMode:(id==='source-over'?'normal':id) as any}}/>
            </View>}
          <Text style={[kit.label,{fontSize:12,textAlign:'center'}]}>{label}</Text>
        </Pressable>
      })}</View>}
      {panel==='Fond vert'&&<>
        <Toggle icon="drop" label="Retirer une couleur" value={ck.on} change={(on:boolean)=>chroma({on})}/>
        {!!source&&<View style={[kit.row,{gap:16}]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Prélever la couleur sur l’image" style={{width:132,height:132,borderRadius:14,overflow:'hidden'}}
            onLayout={e=>{area.current=e.nativeEvent.layout}} onPress={({nativeEvent:e})=>chroma({on:true,color:pickColor(source.pixels,e.locationX/area.current.width,e.locationY/area.current.height)})}>
            <Image pointerEvents="none" source={{uri:frame}} resizeMode="stretch" style={{width:'100%',height:'100%'}}/>
          </Pressable>
          <View style={{flex:1,gap:8}}>
            <Icon id="drop" color={gold}/>
            <Text style={kit.label}>Touche la couleur à retirer sur l’image.</Text>
          </View>
        </View>}
        <Colors label="Couleur à retirer" initial="#00ff00" value={ck.color} change={(v?:string)=>chroma({color:v||'#00ff00',on:true})}/>
        {[['similarity','Tolérance'],['smooth','Adoucissement'],['spill','Anti-reflet vert']].map(([key,label])=>
          <ScrubValue key={key} title={label} icon="sliders" min={key==='smooth'?1:0} max={100} value={ck[key]} unit="%" onChange={(v:number)=>chroma({[key]:v,on:true})}/>)}
      </>}
    </ScrollView>}
    {!!error&&<Text style={{color:gold}}>{error}</Text>}
    {pending&&<ActivityIndicator color={gold} style={{position:'absolute',right:4,top:2}}/>}
    {!busy&&<Actions disabled={busy||!!error||pending||dirty} reset={()=>{restart(v=>v+1);mark(panel==='Ralenti');change(null);warn('');toggle(false);preview('',time,false,null)}}
      apply={()=>apply(edits,added.filter(m=>parts.some((c:any)=>c.mediaId===m.id)),request?.at??time)}/>}
  </View>
}
