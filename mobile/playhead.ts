// Tête de lecture partagée. En lecture (30 fois par seconde) et pendant le défilement
// de la timeline, seuls le compteur, la timeline et le lecteur se redessinent,
// pas l'écran de montage entier.
import {useSyncExternalStore} from 'react'

function channel<T>(value:T){
  const listeners=new Set<()=>void>()
  return {
    get:()=>value,
    set(next:T){
      if(Object.is(next,value))return
      value=next
      for(const run of [...listeners])run()
    },
    subscribe(run:()=>void){listeners.add(run);return ()=>{listeners.delete(run)}}
  }
}
export const playhead=channel(0)
export const command=channel('{"play":false,"time":0}')
export const usePlayhead=()=>useSyncExternalStore(playhead.subscribe,playhead.get)
export const useCommand=()=>useSyncExternalStore(command.subscribe,command.get)
