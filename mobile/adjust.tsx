import React,{useEffect,useState} from 'react'
import {View,Text,ScrollView,Pressable,StyleSheet,Platform} from 'react-native'
import {autoLook} from '../src/autoLook.js'
import {propsAt} from '../src/effects.js'
import {Icon,FilterSample,usePixels} from './ui'
import {channels,palettes,paletteAt,blendColors} from './look.mjs'
import {useStill} from './still'
import {mediaOf} from '../src/state.js'
import {Button,gold} from './timeline'
import {ScrubValue} from './preview'
import {adjustedClip,rotationAt} from './controls.mjs'
import {buildPlan} from './model.mjs'
import {materialize} from './graphics'
import {s} from './projects'

const colorControls=[
  ['brightness','Luminosité','sun'],['contrast','Contraste','contrast'],
  ['saturation','Saturation','drop'],['temperature','Température','warmth'],
  ['sharpen','Netteté','detail'],['vignette','Vignettage','shade'],['grain','Grain','noise'],['blur','Flou','drop']
]
const qualityControls=[['enhance','Détails','detail'],['denoise','Antibruit','noise']]

function Option({active,label,id,run}:any){
  return <Pressable onPress={run} accessibilityRole="button" accessibilityState={{selected:active}}
    style={({pressed})=>[css.option,{opacity:pressed?.6:1}]}>
    <View style={[css.icon,active&&{backgroundColor:'#514328',borderColor:'#967936'}]}>
      <Icon id={id} size={22} color={active?gold:'#dedee8'}/>
    </View>
    <Text style={{fontSize:12,color:active?gold:'#d5d5df'}}>{label}</Text>
  </Pressable>
}

export function Adjust({clip,panel,apply,preview,ready}:any){
  const [time]=useState(()=>s.time)
  const [patch,set]=useState<any>({})
  const [message,warn]=useState('')
  const [index,select]=useState(0)
  const colors=panel==='Couleur'
  const [custom,remember]=useState(clip.color||{})
  const [mix,blend]=useState(100)
  const [preset,pick]=useState(-1)
  const frame=useStill(clip,mediaOf(clip),time,420,colors||panel==='Qualité')
  const source=usePixels(frame,colors||panel==='Qualité',!colors)
  const quality=panel==='Qualité', sound=panel==='Voix et bruit',speed=panel==='Vitesse',scale=panel==='Échelle'
  const controls=quality?qualityControls:colors?channels:colorControls
  const [key,label,icon]=controls[index]
  const auto=(patch.quality||clip.quality)?.auto
  const field=quality?'quality':'color'
  const c=adjustedClip(clip,patch,time)
  const update=(values:any)=>set((prev:any)=>({...prev,...values}))
  // Le lecteur reçoit seulement les réglages stabilisés. L'historique et le
  // projet ne changent qu'une fois, en validant l'ensemble des modifications.
  useEffect(()=>{
    if(!ready||sound||speed||!Object.keys(patch).length)return
    let live=true
    const handle=setTimeout(async()=>{
      try{
        const clips=s.clips.map((x:any)=>x.id===clip.id?c:x)
        const plan=buildPlan({...s,clips},Platform.OS)
        const raw=await materialize(plan,clips,()=>live,Platform.OS==='ios')
        if(live){preview(raw);warn('')}
      }catch{if(live)warn('Aperçu indisponible pour ce réglage.')}
    },180)
    return ()=>{live=false;clearTimeout(handle)}
  },[patch,ready])
  function setProfile(i:number,value:number){
    pick(i);blend(value)
    update({color:i<0?{...custom,...blendColors({},custom,value)}:paletteAt(clip.color,i,value)})
  }
  function adjust(v:number){
    const value={...c[field],[key]:v}
    if(colors){pick(-1);blend(100);remember(value)}
    update({[field]:value})
  }
  const option=(id:string,name:string,on:boolean,run:()=>void)=><Option id={id} label={name} active={on} run={run}/>
  return <View style={{flex:1,gap:8}}>
    <ScrollView contentContainerStyle={{gap:14}} showsVerticalScrollIndicator={false}>
      {speed?<ScrubValue title="Vitesse de lecture" icon="speed" min={25} max={400} unit="%" value={Math.round(c.speed*100)} onChange={(v:number)=>update({speed:v/100})}/>:
      scale?<ScrubValue title="Échelle" icon="scale" min={5} max={800} unit="%" value={Math.round((propsAt(c,time).scale||1)*100)} onChange={(v:number)=>update({zoom:v/100})}/>:
      sound?<>
        <ScrubValue title="Réduction du bruit" icon="noise" min={0} max={100} unit="%" value={Math.round((c.denoise||0)*100)} onChange={(v:number)=>update({denoise:v/100})}/>
        <View style={css.line}>
          {option('mic','Isoler la voix',!!c.isolate,()=>update({isolate:!c.isolate}))}
          {option('voice','Améliorer la voix',!!c.enhance,()=>update({enhance:!c.enhance}))}
        </View>
      </>:<>
        {quality&&<>
          <View style={css.line}>
            {option('spark','Correction auto',!!auto?.on,()=>{
              if(!auto&&!source)return warn('L’image est encore en préparation.')
              const value=auto?{...auto,on:!auto.on}:autoLook([source.pixels]).auto
              update({quality:{...c.quality,wb:undefined,auto:value}})
            })}
            <Text style={{flex:1,color:'#c0bece',fontSize:13}}>Ajuste la lumière, le contraste et la balance des blancs à partir de cette image.</Text>
          </View>
          {auto?.on&&<ScrubValue title="Intensité de la correction" icon="sun" min={0} max={100} unit="%" value={auto.amount??100}
            onChange={(amount:number)=>update({quality:{...c.quality,auto:{...auto,amount}}})}/>}
        </>}
        {colors&&<>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10}}>
            {palettes.map(([name,color]:any,i:number)=><Pressable key={name} accessibilityRole="button"
              accessibilityState={{selected:preset===i}} onPress={()=>setProfile(i,100)} style={{alignItems:'center',gap:4}}>
              <View style={{width:83,height:78,borderRadius:14,overflow:'hidden',borderWidth:2,borderColor:preset===i?gold:'#393947'}}>
                <FilterSample id={'tone'+i} color={color} source={source}/>
              </View>
              <Text style={{fontSize:12,color:preset===i?gold:'#dddde6'}}>{name}</Text>
            </Pressable>)}
          </ScrollView>
          <ScrubValue title={preset<0?'Intensité personnalisée':'Intensité'} icon="blend" min={0} max={100} unit="%" value={mix} onChange={(v:number)=>setProfile(preset,v)}/>
        </>}
        <ScrubValue title={label} icon={icon} value={c[field]?.[key]??0} min={quality||['blur','sharpen','grain','vignette','fade','sepia'].includes(key)?0:-100} max={key==='blur'?20:100} unit={quality?'%':''}
          onChange={adjust}/>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
          {controls.map(([k,name,id],i)=><Option key={k} id={id} label={name} active={index===i} run={()=>select(i)}/>)}
        </ScrollView>
        {!quality&&!colors&&<View style={[css.line,{paddingTop:14,borderTopWidth:1,borderColor:'#333340'}]}>
          {option('scale','Remplir',c.fit==='cover',()=>update({fit:c.fit==='cover'?'contain':'cover'}))}
          {option('blend','Fond flou',c.bgFill==='blur',()=>update({bgFill:c.bgFill==='blur'?null:'blur'}))}
          {option('mirror','Miroir',!!c.flip,()=>update({flip:!c.flip}))}
          {option('rotate','Pivoter',!!rotationAt(c,time),()=>update({rotation:(rotationAt(c,time)+90)%360}))}
        </View>}
      </>}
      {!!message&&<Text style={{color:gold}}>{message}</Text>}
    </ScrollView>
    <View style={css.line}>
      <Pressable accessibilityRole="button" onPress={()=>{set({});pick(-1);blend(100);remember(clip.color||{});preview('');warn('')}} style={{flexDirection:'row',gap:7,padding:12}}>
        <Icon id="undo" size={18}/><Text style={{color:'#dddde6'}}>Rétablir</Text>
      </Pressable>
      <View style={{flex:1}}><Button label="Appliquer" primary run={()=>apply(c)}/></View>
    </View>
  </View>
}
const css=StyleSheet.create({
  icon:{width:46,height:46,alignItems:'center',justifyContent:'center',borderRadius:16,backgroundColor:'#2b2b38',borderWidth:1,borderColor:'#383846'},
  option:{gap:6,minWidth:66,alignItems:'center'},
  line:{flexDirection:'row',alignItems:'center',justifyContent:'space-evenly',gap:6,flexWrap:'wrap'}
})
