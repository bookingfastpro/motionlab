// Une seule horloge pour toutes les cartes dans la zone visible.
const draws = new WeakMap()
const visible = new Set()
let observer, motion, raf = 0
function schedule(){
  if(!raf && visible.size && !motion.matches && !document.hidden) raf=requestAnimationFrame(frame)
}
function frame(now){
  raf=0
  if(motion.matches || document.hidden)return
  for(const canvas of visible){
    if(!canvas.isConnected){visible.delete(canvas);observer.unobserve(canvas);continue}
    draws.get(canvas)(now/1000)
  }
  schedule()
}
export function autoPreview(canvas,draw){
  if(!observer){
    motion=matchMedia('(prefers-reduced-motion: reduce)')
    motion.addEventListener('change',()=>{
      if(motion.matches)for(const item of visible)draws.get(item)(null)
      schedule()
    })
    document.addEventListener('visibilitychange',schedule)
    observer=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        if(!isIntersecting||!target.isConnected){
          visible.delete(target)
          if(!target.isConnected)observer.unobserve(target)
        }else{
          visible.add(target)
          draws.get(target)(null)
        }
      }
      schedule()
    })
  }
  draws.set(canvas,draw)
  observer.observe(canvas)
}
