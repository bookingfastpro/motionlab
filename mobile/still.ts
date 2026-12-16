import {useEffect,useState} from 'react'
import {File} from 'expo-file-system'
import {engine,root} from './projects'
import {picture} from './library'
import {sourceTime} from './controls.mjs'

// Une capture partagée par toutes les cartes. En lecture ou pendant le scrubbing,
// ne pas alimenter une file de recherches derrière le lecteur principal.
export function useStill(clip:any,media:any,time:number,side:number,enabled=true,exact=false){
  const at=clip?sourceTime(clip,time):0
  const file=media?.file
  const key=file+'@'+at+'/'+side
  const [sample,set]=useState<{key:string,uri:string}>()
  useEffect(()=>{
    if(!enabled||!file||!clip||media.type!=='video'||!engine.still)return
    let live=true
    const handle=setTimeout(()=>{
      engine.still(new File(root,file).uri,at,side).then((uri:string)=>{
        if(live)set({key,uri})
      }).catch(()=>{if(live&&exact)set({key,uri:''})})
    },80)
    return ()=>{live=false;clearTimeout(handle)}
  },[key,enabled,exact])
  if(sample?.key===key)return sample.uri
  if(exact)return undefined
  return media?.type==='image'&&file&&side>500?new File(root,file).uri:picture(media)
}
