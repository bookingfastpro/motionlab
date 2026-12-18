// Filet de sécurité : une erreur JavaScript ne ferme plus l'app (en version TestFlight, React Native
// l'arrête sinon). L'erreur est montrée et enregistrée dans « derniere-erreur.txt » pour la corriger.
import React from 'react'
import {View,Text,Pressable,Alert,ScrollView} from 'react-native'
import {File,Paths} from 'expo-file-system'

const logFile=()=>new File(Paths.document,'derniere-erreur.txt')
/** Enregistre l'erreur (message et début de pile) et renvoie le texte. */
export function recordError(err:any,where:string){
  const text=`${new Date().toISOString()} · ${where}\n${err?.message||String(err)}\n${String(err?.stack||'').split('\n').slice(0,14).join('\n')}\n`
  try{const f=logFile();f.create({overwrite:true});Promise.resolve(f.write(text)).catch(()=>{})}catch{/* disque indisponible */}
  return text
}
/** Dernière erreur enregistrée, ou ''. */
export async function lastError(){
  try{const f=logFile();return f.exists?await f.text():''}catch{return ''}
}

let installed=false
export function installErrorGuard(){
  const EU=(globalThis as any).ErrorUtils
  if(installed||!EU?.setGlobalHandler)return
  installed=true
  const previous=EU.getGlobalHandler?.()
  EU.setGlobalHandler((err:any,isFatal?:boolean)=>{
    recordError(err,isFatal?'erreur fatale':'erreur')
    if(__DEV__)return previous?.(err,isFatal)
    Alert.alert('Une erreur est survenue',String(err?.message||err).slice(0,300)+'\n\nL’app reste ouverte et le détail est enregistré.')
  })
}

type Props={label:string,onExit?:()=>void,children:React.ReactNode}
/** Écran de secours si un écran plante pendant son affichage : reprendre, ou revenir à l'accueil. */
export class Guard extends React.Component<Props,{err:any,round:number}>{
  state={err:null as any,round:0}
  static getDerivedStateFromError(err:any){return {err}}
  componentDidCatch(err:any){recordError(err,this.props.label)}
  render(){
    const {err,round}=this.state
    if(!err)return <React.Fragment key={round}>{this.props.children}</React.Fragment>
    return <View style={{flex:1,backgroundColor:'#17161d',padding:24,justifyContent:'center',gap:14}}>
      <Text style={{color:'#fff',fontSize:20,fontWeight:'700'}}>Oups, l’éditeur a rencontré une erreur</Text>
      <Text style={{color:'#b9b8c8',fontSize:14}}>Ton travail est enregistré. Tu peux reprendre là où tu en étais.</Text>
      <ScrollView style={{maxHeight:160,backgroundColor:'#22212b',borderRadius:10,padding:10}}>
        <Text selectable style={{color:'#ff9aa5',fontSize:12,fontFamily:'Menlo'}}>{String(err?.message||err)}</Text>
      </ScrollView>
      <Pressable accessibilityRole="button" onPress={()=>this.setState({err:null,round:round+1})}
        style={{backgroundColor:'#ffd23f',borderRadius:12,paddingVertical:14,alignItems:'center'}}>
        <Text style={{color:'#17161d',fontWeight:'700',fontSize:16}}>Reprendre</Text></Pressable>
      {this.props.onExit&&<Pressable accessibilityRole="button" onPress={this.props.onExit} style={{paddingVertical:12,alignItems:'center'}}>
        <Text style={{color:'#d7d6e3',fontSize:15}}>Retour à l’accueil</Text></Pressable>}
    </View>
  }
}
