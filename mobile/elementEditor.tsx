import React,{useEffect,useRef,useState} from 'react'
import {View,Text,Pressable,TextInput,ScrollView,Switch,Image,Alert,Keyboard,StyleSheet} from 'react-native'
import {ImageFormat,Skia,SkiaPictureView} from '@shopify/react-native-skia'
import * as Pick from 'expo-image-picker'
import {File} from 'expo-file-system'
import {motions} from '../src/editorial.js'
import {elementOptions,changeElement,editRows} from './elementOptions.mjs'
import {elementPicture} from './art.mjs'
import {loadStyle} from './graphics'
import {profilePhoto} from './paint.js'
import {FontBrowser} from './library'
import {Icon,Tap} from './ui'
import {Button,gold} from './timeline'
import {ScrubValue} from './preview'

import {Actions,Colors,Motions,Tiles,Strip,Position} from './editorKit'
export const ElementLayer=React.memo(function ElementLayer({clip,time,width,height,clock,playing,before}:any){
  const [picture,set]=useState<any>()
  const [failed,fail]=useState(false)
  const view=useRef<SkiaPictureView>(null)
  useEffect(()=>{
    let live=true,id=0
    loadStyle(clip).then(faces=>{
      if(!live)return
      function frame(){
        if(!live)return
        const dt=(performance.now()-clock.current.at)/1000
        const elapsed=clock.current.time-clip.start+(clock.current.standalone?dt:Math.min(.04,dt))
        const sample=playing?Math.max(0,elapsed):before ? .48/(clip.speed*(clip.style.animSpeed||1)) : null
        try{
          const pic=elementPicture(Skia,faces,width,height,clip,time,sample)
          const api=(globalThis as any).SkiaViewApi
          if(api?.setJsiProperty&&view.current){
            api.setJsiProperty(view.current.nativeId,'picture',pic)
            view.current.redraw()
            pic.dispose()
          }else set(pic)
          fail(false)
          if(playing)id=requestAnimationFrame(frame)
        }catch{fail(true)}
      }
      frame()
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false;cancelAnimationFrame(id)}
  },[clip,time,width,height,playing,before,clock])
  useEffect(()=>()=>picture?.dispose(),[picture])
  return <View style={{position:'absolute',width,height,overflow:'hidden'}} pointerEvents="none">
    <SkiaPictureView ref={view} style={{width,height}} picture={picture}/>{failed&&<Text style={[css.label,{position:'absolute'}]}>Aperçu indisponible</Text>}
  </View>
})

function Chapters({rows,times,change}:any){
  const edit=(index:number,action:any)=>change(editRows(rows,index,action))
  return <>
    {rows.map((r:any,i:number)=><View key={i} style={css.card}>
      <View style={css.line}>
        <Text style={[css.label,{flex:1}]}>Chapitre {i+1}</Text>
        {[-1,1].map(d=><Pressable key={d} disabled={!rows[i+d]} accessibilityRole="button"
          accessibilityLabel={(d<0?'Monter':'Descendre')+' le chapitre '+(i+1)}
          onPress={()=>edit(i,d)} style={{width:40,alignItems:'center',opacity:rows[i+d]?1:.25}}>
          <Text style={{fontSize:24,color:gold}}>{d<0?'↑':'↓'}</Text>
        </Pressable>)}
        <Tap id="trash" access={'Retirer le chapitre '+(i+1)} disabled={rows.length<=1} run={()=>edit(i,'delete')}/>
      </View>
      <View style={css.line}>
        {times&&<TextInput accessibilityLabel={'Horaire '+(i+1)} value={r.time} onChangeText={time=>edit(i,{time})} maxLength={8} style={[css.input,{width:87,color:gold}]}/>}
        <TextInput accessibilityLabel={'Titre du chapitre '+(i+1)} value={r.title} onChangeText={title=>edit(i,{title})} maxLength={80} style={[css.input,{flex:1}]}/>
      </View>
    </View>)}
    <Button symbol="plus" label={'Ajouter un chapitre · '+rows.length+'/12'} disabled={rows.length>=12} run={()=>edit(0,'add')}/>
  </>
}

function Portrait({src,change}:any){
  const [loading,busy]=useState(false)
  async function pick(){
    Keyboard.dismiss()
    busy(true)
    try{
      const result=await Pick.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:.9})
      if(!result.canceled){
        const bytes=await new File(result.assets[0].uri).bytes()
        change(profilePhoto(Skia,bytes,ImageFormat.JPEG))
      }
    }catch{Alert.alert('Photo indisponible','Essaie une autre photo au format JPEG ou PNG.')}
    finally{busy(false)}
  }
  return <View style={css.line}>
    {src?<Image source={{uri:src}} style={{width:48,height:48,borderRadius:24}}/>:<Icon id="media" size={26}/>}
    <View style={{flex:1}}><Button symbol="media" label={loading?'Préparation…':src?'Changer la photo':'Photo de profil'} disabled={loading} run={pick}/></View>
    {!!src&&<Tap id="trash" access="Retirer la photo" disabled={loading} run={()=>change(undefined)}/>}
  </View>
}

export function ElementEditor({item,clip,original,time,onChange,apply,initialTab,replay}:any){
  const {fields,toggles,colors,profile,editorial,level}=elementOptions(item)
  const [tab,select]=useState(item.accent&&initialTab==='Contenu'?'Style':initialTab)
  const [typeface,browse]=useState('')
  const st=clip.style
  const update=(patch:any)=>onChange(changeElement(clip,patch,time))
  const toggle=(key:string,label:string)=><View style={css.line} key={key}>
    <Text style={[css.label,{flex:1}]}>{label}</Text>
    <Switch accessibilityLabel={label} value={!!(st[key]??(key==='sweep'))} trackColor={{true:'#bc932c'}} onValueChange={v=>update({[key]:v})}/>
  </View>
  const font=(field:string,label:string)=><Pressable style={[css.line,css.input]} accessibilityRole="button" onPress={()=>browse(field)}>
    <Icon id="type" size={18}/><Text style={css.label}>{label}</Text>
    <Text numberOfLines={1} style={{flex:1,textAlign:'right',color:gold}}>{st[field]||'Montserrat'} ›</Text>
  </Pressable>
  if(typeface)return <View style={{flex:1,gap:8}}>
    <View style={css.line}><Tap id="back" access="Retour aux réglages" run={()=>browse('')}/><Text style={css.label}>Choisir une police</Text></View>
    <FontBrowser clip={{text:typeface==='font'?clip.text:item.agenda?st.rows[0]?.time:st.subtitle,style:{font:st[typeface]}}}
      onPick={(value:string)=>{Keyboard.dismiss();update({[typeface]:value})}}/>
    <Actions reset={()=>onChange(original)} apply={()=>apply(clip)}/>
  </View>
  return <View style={{flex:1,gap:10}}>
    <Strip options={[...(!item.accent?[['Contenu','Contenu','edit']]:[]),['Style','Style','palette'],['Animation','Animation','anim'],['Position','Position','move']]} value={tab} choose={select}/>
    <ScrollView key={tab} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={false} keyboardDismissMode="on-drag" contentContainerStyle={{gap:14,paddingBottom:15}}>
      {tab==='Contenu'&&<>
        {profile&&<Portrait src={st.avatar} change={(avatar?:string)=>update({avatar})}/>}
        {fields.map(([key,label])=><View key={key} style={{gap:6}}>
          <Text style={css.label}>{label}</Text>
          <TextInput accessibilityLabel={label} value={key==='text'?clip.text:st[key]} style={css.input} maxLength={60}
            autoCapitalize={key==='handle'?'none':'sentences'} autoCorrect={key!=='handle'} returnKeyType="done"
            onFocus={()=>onChange(clip,key==='button')} onChangeText={v=>onChange(changeElement(clip,{[key]:v},time),key==='button')}/>
        </View>)}
        {level&&<ScrubValue title={level} min={0} max={100} unit="%" value={st.value??item.style.value} onChange={(value:number)=>update({value})}/>}
        {toggles.map(([key,label])=>toggle(key,label))}
        {item.agenda&&<Chapters rows={st.rows} times={st.showTimes} change={(rows:any)=>update({rows})}/>}
      </>}
      {tab==='Style'&&<>
        {colors.map(([key,label,initial])=><Colors key={key} label={label} value={st[key]} initial={initial}
          change={(v?:string)=>update({[key]:v??item.style[key]})}/>)}
        {editorial&&<ScrubValue title="Opacité du fond" icon="blend" min={0} max={100} unit="%" value={Math.round(st.panelAlpha*100)} onChange={(v:number)=>update({panelAlpha:v/100})}/>}
        {!item.accent&&font('font','Police')}
        {editorial&&<>{font('detailFont',item.agenda?'Horaires':'Deuxième ligne')}{toggle('uppercase','Majuscules')}</>}
      </>}
      {tab==='Position'&&<Position clip={clip} time={time} onChange={onChange}/>}
      {tab==='Animation'&&<>
        <ScrubValue title="Vitesse d’animation" icon="speed" min={50} max={300} unit="%" value={Math.round((st.animSpeed||1)*100)}
          onChange={(v:number)=>{update({animSpeed:v/100});replay()}}/>
        {editorial&&<>
          <Text style={css.label}>Mouvement d’entrée</Text>
          <Tiles kind="entry" values={motions} current={String(st.entry)} pick={(entry:string)=>{update({entry});replay()}}/>
          {!item.agenda&&toggle('sweep','Reflet coloré')}
        </>}
        <Motions clip={clip} onChange={(next:any,key:string)=>{onChange(next);replay(key,next)}}/>
      </>}
    </ScrollView>
    <Actions reset={()=>onChange(original)} apply={()=>apply(clip)}/>
  </View>
}

const css=StyleSheet.create({
  line:{flexDirection:'row',alignItems:'center',gap:7},
  label:{color:'#e4e3ec',fontWeight:'600',fontSize:14},
  card:{padding:10,borderRadius:15,backgroundColor:'#22222e',gap:5},
  input:{paddingHorizontal:12,paddingVertical:9,minHeight:44,borderRadius:12,borderWidth:1,borderColor:'#40404e',backgroundColor:'#2b2b38',color:'white',fontSize:15},
  swatch:{height:43,width:43,alignItems:'center',justifyContent:'center',borderWidth:2,borderRadius:22}
})
