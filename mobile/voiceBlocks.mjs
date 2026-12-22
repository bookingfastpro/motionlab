// Traiter une longue voix par tranches : la mémoire ne dépend plus de la durée de la vidéo.
// Deux tranches voisines se recouvrent et sont fondues, pour qu'aucun raccord ne s'entende.
export async function voiceBlocks(duration,sr,read,process,emit,{block=120,margin=.5}={}){
  const count=duration<=block*1.5?1:Math.ceil(duration/block)
  const step=duration/count
  let tail=null
  for(let i=0;i<count;i++){
    const a=i*step,b=(i+1)*step
    const from=i?a-margin:0,to=i<count-1?b+margin:duration
    const samples=await process(await read(from,to),p=>(i+p)/count)
    let start=0
    if(tail){
      const n=Math.min(tail.length,samples.length),mix=new Float32Array(n)
      for(let k=0;k<n;k++){
        const w=(k+.5)/n
        mix[k]=tail[k]*(1-w)+samples[k]*w
      }
      await emit(mix)
      start=n
    }
    const end=i<count-1?Math.max(start,samples.length-Math.round(2*margin*sr)):samples.length
    await emit(samples.subarray(start,end))
    tail=i<count-1?samples.slice(end):null
  }
}
