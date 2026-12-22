// « Tous les outils » : la liste complète, rangée par famille, avec une explication et une recherche.
// Chaque outil des barres défilantes s'y trouve, pour ne plus avoir à deviner où il est caché.
import React,{useState} from 'react'
import {View,Text,TextInput,Pressable,ScrollView,Keyboard,StyleSheet} from 'react-native'
import {Icon} from './ui'
import {gold,Button} from './timeline'
import {ScrubValue} from './preview'
import {searchTools,toolInfo} from './toolSearch.mjs'

export type Tool={icon:string,label:string,run:()=>void,disabled?:boolean}
export type Section={title:string,items:Tool[]}
const recent:string[]=[]

function Line({tool,close}:{tool:Tool,close:()=>void}){
  const hint=toolInfo(tool.label).hint
  return <Pressable accessibilityRole="button" accessibilityLabel={tool.label} accessibilityHint={hint} accessibilityState={{disabled:!!tool.disabled}} disabled={tool.disabled}
    onPress={()=>{
      const at=recent.indexOf(tool.label)
      if(at>=0)recent.splice(at,1)
      recent.unshift(tool.label);recent.length=Math.min(recent.length,4)
      Keyboard.dismiss();close();tool.run()
    }} style={({pressed})=>[st.line,{opacity:tool.disabled?.4:pressed?.6:1}]}>
    <View style={st.icon}><Icon id={tool.icon} size={22} color={gold}/></View>
    <View style={{flex:1,gap:2}}>
      <Text style={st.name}>{tool.label}</Text>
      {!!hint&&<Text style={st.hint}>{hint}</Text>}
    </View>
  </Pressable>
}
export function ToolMenu({sections,close,note}:{sections:Section[],close:()=>void,note?:string}){
  const [query,search]=useState('')
  const all=sections.flatMap(x=>x.items)
  const found=query.trim()?searchTools(all,query) as Tool[]:null
  const last=recent.map(label=>all.find(x=>x.label===label)).filter(Boolean) as Tool[]
  const shown:Section[]=found?[{title:found.length?'Résultats':'Aucun outil trouvé',items:found}]:[...(last.length?[{title:'Utilisés récemment',items:last}]:[]),...sections]
  return <View style={{flex:1,gap:8}}>
    <View style={st.search}><Icon id="zoom-in" size={18} color="#b9b8c8"/>
      <TextInput value={query} onChangeText={search} style={st.input} placeholder="Que veux-tu faire ? Ex. : ralentir, flou, voix" placeholderTextColor="#aaaaba"
        accessibilityLabel="Rechercher un outil" autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search"/></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:6,paddingBottom:24}}>
      {!!note&&!found&&<Text style={st.hint}>{note}</Text>}
      {shown.filter(x=>x.items.length||found).map(x=><View key={x.title} style={{gap:6}}>
        <Text accessibilityRole="header" style={st.title}>{x.title}</Text>
        {x.items.map((tool,i)=><Line key={tool.label+i} tool={tool} close={close}/>)}
      </View>)}
    </ScrollView>
  </View>
}

/** Durée d'une photo ou d'un titre, pour ce bloc seul ou pour toutes les photos. */
export function DurationPanel({value,count,apply}:{value:number,count:number,apply:(seconds:number,all:boolean)=>void}){
  const [seconds,set]=useState(Math.max(.5,Math.round(value*2)/2))
  return <View style={{width:'100%',gap:12}}>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{[1,2,3,4,5,8].map(n=>
      <Button key={n} label={n+' s'} access={n+' secondes'} active={seconds===n} run={()=>set(n)}/>)}</View>
    <ScrubValue title="Durée précise" icon="speed" min={2} max={120} unit="× 0,5 s" value={Math.round(seconds*2)} onChange={(v:number)=>set(v/2)}/>
    <Text style={st.hint}>{seconds.toLocaleString('fr-FR')} s. Les blocs suivants de la piste avancent ou reculent d’autant.</Text>
    <Button primary label="Appliquer" run={()=>apply(seconds,false)}/>
    {count>1&&<Button symbol="media" label={'Appliquer aux '+count+' photos du montage'} run={()=>apply(seconds,true)}/>}
  </View>
}
/** Recaler les plans sur les temps forts d'une musique. */
export function BeatPanel({count,apply}:{count:number,apply:(every:number)=>void}){
  const [every,set]=useState(2)
  return <View style={{width:'100%',gap:12}}>
    <Text style={st.hint}>L’app écoute cette musique, puis coupe tes {count} plans pour que chacun change sur un temps fort. « Annuler » remet tout en place.</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{[[1,'Très rapide'],[2,'Rapide'],[4,'Normal'],[8,'Lent']].map(([n,label]:any)=>
      <Button key={n} label={label} access={label+', un plan tous les '+n+' temps'} active={every===n} run={()=>set(n)}/>)}</View>
    <Button primary symbol="audio" label="Caler les plans sur la musique" disabled={!count} run={()=>apply(every)}/>
    {!count&&<Text style={st.hint}>Ajoute d’abord des vidéos ou des photos sur la piste principale.</Text>}
  </View>
}
const st=StyleSheet.create({
  search:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:'#30303d',borderRadius:13,paddingHorizontal:12},
  input:{flex:1,color:'white',fontSize:16,minHeight:46},
  title:{color:'#c6c5d3',fontSize:13,fontWeight:'700',marginTop:8},
  line:{flexDirection:'row',alignItems:'center',gap:12,minHeight:58,paddingHorizontal:10,paddingVertical:8,borderRadius:14,backgroundColor:'#25252f'},
  icon:{width:40,height:40,borderRadius:12,backgroundColor:'#33323e',alignItems:'center',justifyContent:'center'},
  name:{color:'white',fontSize:15,fontWeight:'600'},hint:{color:'#b7b5c5',fontSize:13,lineHeight:18}
})
