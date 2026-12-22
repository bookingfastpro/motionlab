import React,{useState,useEffect} from 'react'
import {View,Text,ScrollView,TextInput,Keyboard,Pressable,FlatList,Alert} from 'react-native'
import {File,Paths} from 'expo-file-system'
import {TILES} from '../src/textMotion.js'
import {DEFAULT_STYLE,BG_SHAPES,DECOS,CAPTION_TEMPLATES,TEXT_TEMPLATES} from '../src/text.js'
import {Icon,Tap} from './ui'
import {ScrubValue} from './preview'
import {FontBrowser} from './library'
import {gold} from './timeline'
import {Actions,Strip,Toggle,Colors,Tiles,Position,Motions,kit,Demo} from './editorKit'
import {defaultDamping,followsZoom,subjectSize} from '../src/sceneDamping.js'
import {propsAt} from '../src/effects.js'
import {changeTitle} from './styling.mjs'

const tabs=[['Contenu','Texte','edit'],['Style','Police','type'],['Couleur','Couleur','palette'],['Composition','Composition','spark'],['Contours','Contours','detail'],
  ['Ombre','Ombres et relief','shade'],['Lumière','Lumière','sun'],['Fond','Fond et décor','layer-video'],
  ['Animation','Animer','anim'],['Position','Position','move'],['Styles','Modèles','tpl']]
const stored=new File(Paths.document,'title-styles.json')
function Presets({clip,select}:any){
  const [saved,save]=useState<any[]>([])
  const [name,rename]=useState('')
  const [ready,enable]=useState(false)
  const [pending,busy]=useState(false)
  useEffect(()=>{
    async function read(){
      if(stored.exists)save(JSON.parse(await stored.text()))
      enable(true)
    }
    read().catch(()=>Alert.alert('Impossible de lire les styles enregistrés.'))
  },[])
  async function add(){
    const label=name.trim()
    if(!label||pending||!ready)return
    if(saved.some(a=>a.name===label))return Alert.alert('Ce nom est déjà utilisé.')
    busy(true)
    try{
      const data=[{name:label,style:clip.style},...saved]
      await stored.write(JSON.stringify(data))
      save(data);rename('');Keyboard.dismiss()
    }catch{Alert.alert('Enregistrement impossible.')}
    finally{busy(false)}
  }
  return <View style={{flex:1,gap:10}}>
    <View style={kit.row}>
      <TextInput value={name} onChangeText={rename} style={[kit.input,{flex:1}]} placeholder="Nom de mon style" placeholderTextColor="#a1a1b3" maxLength={50} onSubmitEditing={add}/>
      <Tap id="plus" primary disabled={!ready||pending||!name.trim()} access="Enregistrer ce style sur cet appareil" run={add}/>
    </View>
    <FlatList keyboardShouldPersistTaps="handled" numColumns={3} initialNumToRender={4} maxToRenderPerBatch={3} windowSize={3}
      data={[...saved,...(clip.caption?CAPTION_TEMPLATES:TEXT_TEMPLATES)]} keyExtractor={(a,i)=>a.name+i}
      renderItem={({item:a})=><Pressable accessibilityRole="button" onPress={()=>select(a.style)} style={[kit.card,{width:'32%',marginRight:'1.33%',marginBottom:6,padding:5,alignItems:'center'}]}>
        <Demo kind="preset" value={a.style} running={false}/>
        <Text style={{fontSize:12,color:'#eeedf4'}} numberOfLines={1}>{a.name}</Text>
      </Pressable>}/>
  </View>
}

export function ModelTitles({clips,choose}:any){
  return <ScrollView contentContainerStyle={{gap:8}}>
    {clips.slice().sort((a:any,b:any)=>a.start-b.start).map((part:any)=>
      <Pressable key={part.id} onPress={()=>choose(part)} accessibilityRole="button" style={[kit.card,kit.row]}>
        <Demo kind="preset" value={part.style} running={false}/>
        <View style={{flex:1,gap:4}}>
          <Text style={kit.label} numberOfLines={2}>{part.text}</Text>
          <Text style={{color:'#acaabd'}}>{part.style.font||'Montserrat'} · {part.start.toFixed(2)} s</Text>
        </View>
        <Icon id="edit" size={19} color={gold}/>
      </Pressable>)}
  </ScrollView>
}

export function TitleEditor({clip,original,time,onChange,apply,initialTab,replay,generate,retryScene}:any){
  const [tab,go]=useState(initialTab)
  const [font,browse]=useState(false)
  const [secondary,sub]=useState(false)
  const [allStyle,styleAll]=useState(false)
  const [allPos,positionAll]=useState(false)
  const separate=!!clip.style?.sub
  const editingSub=secondary&&separate&&tab==='Style'
  const st:any={...DEFAULT_STYLE,...clip.style,...(editingSub?clip.style.sub:{})}
  const style=(values:any)=>{
    const patch=editingSub?{sub:{...clip.style.sub,...values}}:values
    onChange(changeTitle(clip,patch,time))
  }
  const slider=(key:string,label:string,icon:string,min:number,max:number,k=1,unit='')=>
    <ScrubValue title={label} icon={icon} value={Math.round(st[key]*k)} min={min} max={max} unit={unit} onChange={(v:number)=>style({[key]:v/k})}/>
  const color=(key:string,label:string)=><Colors label={label} value={st[key]} initial={(DEFAULT_STYLE as any)[key]} change={(v?:string)=>style({[key]:v??(DEFAULT_STYLE as any)[key]})}/>
  const toggle=(key:string,label:string,icon:string)=><Toggle label={label} icon={icon} value={st[key]} change={(v:boolean)=>style({[key]:v})}/>
  const options=(key:string,list:string[][])=><Strip options={list} value={st[key]} choose={(v:string)=>{style({[key]:v});if(tab==='Paroles')replay()}}/>
  const select=(key:string)=>{browse(false);go(key)}
  const categories=clip.caption?[...(generate?tabs.slice(1):tabs),['Paroles','Sous-titres','captions']]:tabs
  return <View style={{flex:1,gap:10}}>
    <Strip options={categories} value={tab} choose={select}/>
    {font?<View style={{flex:1,gap:8}}>
      <View style={kit.row}><Tap id="back" access="Retour à la typographie" run={()=>browse(false)}/><Text style={kit.label}>{st.font}</Text></View>
      <FontBrowser clip={{text:editingSub?clip.text.split('\n')[1]:clip.text,style:st}} onPick={(value:string)=>{Keyboard.dismiss();style({font:value})}}/>
    </View>:tab==='Styles'?<Presets clip={clip} select={(value:any)=>{
      onChange({...clip,style:{...value}});go('Style');sub(false);replay()
    }}/>:<ScrollView key={tab} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:14,paddingBottom:15}}>
      {tab==='Contenu'&&<>
        {clip.sceneSource&&<>
          <ScrubValue title="Suivi de la taille" icon="zoom-in" min={0} max={200} unit="%"
            value={subjectSize(clip)} onChange={(v:number)=>onChange({...clip,sceneSizeGain:v,sceneZoom:v>0})}/>
          <Text style={{color:'#bdbdcc'}}>0 % garde la taille à l’écran. 100 % suit le repère. Au-delà, le texte réagit davantage à la perspective.</Text>
        </>}
        {clip.sceneSource&&<Toggle icon="move" label="Suivre la rotation" value={!clip.sceneLocked}
          change={(v:boolean)=>onChange({...clip,sceneZoom:followsZoom(clip),sceneLocked:!v})}/>}
        {clip.sceneSource&&<ScrubValue title="Stabilité du suivi" icon="sliders" min={0} max={100} unit="%"
          value={clip.sceneDamping??defaultDamping} onChange={(v:number)=>onChange({...clip,sceneDamping:v})}/>}
        {retryScene&&<Pressable style={[kit.row,kit.input]} accessibilityRole="button" onPress={retryScene}>
          <Icon id="move" color={gold}/><Text style={kit.label}>Refaire le suivi du titre</Text>
        </Pressable>}
        {clip.sceneSource&&<Pressable style={[kit.row,kit.input]} accessibilityRole="button"
          onPress={()=>onChange({...clip,...propsAt(clip,time),keys:null,sceneSource:null})}>
          <Icon id="reset" color={gold}/><Text style={kit.label}>Retirer le suivi à cette position</Text>
        </Pressable>}
        <TextInput value={clip.text} selectTextOnFocus={clip.text==='Ton titre'} multiline style={[kit.input,{minHeight:78,textAlignVertical:'top'}]} accessibilityLabel="Texte du titre" placeholder="Écrire ici…" placeholderTextColor="#a1a1b3"
          onChangeText={text=>style({text})}/>
        <Pressable style={[kit.row,kit.input]} accessibilityRole="button" onPress={()=>{Keyboard.dismiss();go('Style');browse(true)}}>
          <Icon id="type"/><Text style={[kit.label,{flex:1}]}>{st.font}</Text><Icon id="later" color={gold}/>
        </Pressable>
        {slider('size','Taille de la police','scale',20,260)}
        {clip.caption&&<Toggle label="Même style pour tous les sous-titres" value={allStyle} change={styleAll} icon="captions"/>}
      </>}
      {tab==='Style'&&<>
        {!clip.words&&clip.text.includes('\n')&&<>
          <Toggle icon="text" label="Style distinct après la première ligne" value={separate} change={(v:boolean)=>{
            onChange({...clip,style:{...clip.style,sub:v?{}:null}});sub(v)
          }}/>
          {separate&&<Strip options={[[false,'Titre','type'],[true,'Suite','text']]} value={secondary} choose={sub}/>}
        </>}
        <Pressable accessibilityRole="button" style={[kit.row,kit.input]} onPress={()=>browse(true)}>
          <Icon id="type"/><Text style={[kit.label,{flex:1}]}>{st.font}</Text><Icon id="later" color={gold}/>
        </Pressable>
        <View style={kit.row}>
          {['bold','italic','upper','left','center','right'].map((key,i)=>{
            const align=i>=3
            if(align&&editingSub)return null
            const active=align?st.align===key:key==='bold'?(st.weight??(st.bold?800:400))>=600:!!st[key]
            return <Pressable key={key} accessibilityLabel={['Gras','Italique','Majuscules','Gauche','Centré','Droite'][i]} accessibilityRole="button" accessibilityState={{selected:active}}
              style={{height:44,flex:1,alignItems:'center',justifyContent:'center',borderRadius:13,backgroundColor:active?'#514328':'#2c2c39'}}
              onPress={()=>style(align?{align:key}:key==='bold'?{weight:null,bold:!active}:{[key]:!active})}>
              {align?<Icon id={'al-'+key} size={20} color={active?gold:'#dedee7'}/>:<Text style={{fontWeight:i===0?'900':'500',fontSize:17,fontStyle:i===1?'italic':'normal',color:active?gold:'#dedee7'}}>{['G','I','AA'][i]}</Text>}
            </Pressable>
          })}
        </View>
        {slider('size','Taille de la police','scale',20,260)}
        {!editingSub&&slider('planeTilt','Inclinaison du plan','move',0,78,1,'°')}
        {slider('letterSpacing','Espacement des lettres','sliders',-10,60,100,'%')}
        {slider('lineHeight','Interligne','text',65,250,100,'%')}
        {editingSub&&color('color','Couleur de la suite')}
      </>}
      {tab==='Couleur'&&<>
        {options('fill',[['solid','Uni','drop'],['gradient','Dégradé','palette']])}
        {st.fill==='gradient'?<>
          {[0,1].map(i=><Colors key={i} label={i?'Fin':'Début'} value={st.grad[i]} initial={DEFAULT_STYLE.grad[i]}
            change={(v?:string)=>style({grad:st.grad.map((col:string,j:number)=>i===j?v??DEFAULT_STYLE.grad[i]:col)})}/>)}
          {options('gradDir',[['v','Vertical','rotate'],['h','Horizontal','move']])}
        </>:color('color','Couleur du texte')}
        {st.fill==='gradient'&&toggle('gradHard','Bandes nettes','sliders')}
        {toggle('multi','Lettres multicolores','palette')}
        {toggle('hollow','Contour seul','mask')}
        {st.hollow&&slider('strokeW','Épaisseur','detail',0,30)}
      </>}
      {tab==='Composition'&&<>
        <Text style={kit.label}>Mot mis en valeur</Text>
        {options('mixWord',[['none','Aucun','type'],['last','Dernier','later'],['first','Premier','earlier'],['odd','Un sur deux','sliders']])}
        {st.mixWord!=='none'&&color('mixColor','Couleur de ce mot')}
        <Text style={kit.label}>Tuiles derrière les lettres</Text>
        <Tiles kind="tile" values={TILES} current={st.tile} pick={(tile:string)=>style({tile})}/>
        {st.tile!=='none'&&!st.multi&&color('tileColor','Couleur des tuiles')}
        {slider('arc','Courbe','move',-180,180,1,'°')}
        {slider('jiggle','Lettres de travers','rotate',0,100,1,'%')}
        {slider('echo','Échos en contour','layer-video',0,3)}
      </>}
      {tab==='Contours'&&<>
        {slider('strokeW','Contour intérieur','detail',0,30)}
        {color('stroke','Couleur du contour')}
        {slider('stroke2W','Second contour','detail',0,30)}
        {color('stroke2','Couleur extérieure')}
      </>}
      {tab==='Ombre'&&<>
        {toggle('shadow','Ombre douce','shade')}
        {slider('hardShadow','Ombre décalée','shade',0,30)}
        {color('hardShadowColor','Couleur de l’ombre')}
        {slider('extrude','Relief 3D','layer-video',0,40)}
        {color('extrudeColor','Couleur du relief')}
      </>}
      {tab==='Lumière'&&<>
        {slider('glow','Lueur néon','sun',0,100,1,'%')}
        {color('glowColor','Couleur de la lueur')}
        {slider('rgbSplit','Décalage rouge / cyan','fx',0,100,1,'%')}
      </>}
      {tab==='Fond'&&<>
        {toggle('bg','Arrière-plan','layer-video')}
        {st.bg&&<>
          <Tiles kind="bgShape" values={BG_SHAPES} current={st.bgShape} pick={(bgShape:string)=>style({bgShape})}/>
          {color('bgColor','Fond')}
          {slider('bgOpacity','Opacité du fond','blend',0,100,100,'%')}
        </>}
        <Text style={kit.label}>Décor</Text>
        <Tiles kind="deco" values={DECOS} current={st.deco} pick={(deco:string)=>{style({deco});replay()}}/>
        {(st.deco!=='none'||st.bg)&&color('decoColor','Couleur du décor')}
      </>}
      {tab==='Animation'&&<Motions text clip={clip} onChange={(next:any,key:string)=>{onChange(next);replay(key,next)}}/>}
      {tab==='Position'&&<Position fixed={!!generate} clip={clip} time={time} onChange={onChange}/>}
      {tab==='Paroles'&&<>
        {options('mode',[['phrase','Phrase','text'],['karaoke','Karaoké','mic'],['mot','Un mot','type']])}
        {st.mode==='karaoke'&&<>
          {options('highlightMode',[['color','Couleur','palette'],['box','Bulle','mask'],['scale','Zoom','scale']])}
          {color('highlight','Mot prononcé')}
          {st.highlightMode==='box'&&color('highlightBg','Couleur de la bulle')}
        </>}
        {!generate&&<><Toggle icon="captions" label="Même style pour tous les sous-titres" value={allStyle} change={styleAll}/>
        <Toggle icon="move" label="Même position pour tous" value={allPos} change={positionAll}/></>}
      </>}
    </ScrollView>}
    <Actions label={generate||'Appliquer'} disabled={!clip.text.trim()} reset={()=>{styleAll(false);positionAll(false);sub(false);onChange(original)}} apply={()=>apply(clip,allStyle,allPos)}/>
  </View>
}
