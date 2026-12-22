// Zoom de la page dans l'éditeur d'image : géométrie seule, sans interface.
export const MAX_ZOOM=5
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const HOME={z:1,x:0,y:0}
/** Garde la page à portée du doigt : pas de décalage au-delà de ses bords. */
export function settle(view,page,stage){
  const z=clamp(view.z,1,MAX_ZOOM)
  if(z<1.02)return {...HOME}
  const limit=(size,room)=>Math.max(0,(size*z-room)/2+40)
  const mx=limit(page.w,stage.w),my=limit(page.h,stage.h)
  return {z,x:clamp(view.x,-mx,mx),y:clamp(view.y,-my,my)}
}
/** Deux doigts : agrandit autour du point tenu. `from`/`to` sont mesurés depuis le centre de la zone. */
export function pinch(view,from,to,ratio){
  const s=clamp(view.z*ratio,.8,MAX_ZOOM*1.1)/view.z
  return {z:view.z*s,x:to.x+(view.x-from.x)*s,y:to.y+(view.y-from.y)*s}
}
/** Pendant un geste : la partie déjà dessinée (depuis `view`) couvre-t-elle encore l'écran à la position `next` ? */
export function stillDrawn(next,view,page,stage){
  const w=page.w*view.z,h=page.h*view.z,s=next.z/view.z
  const part=visiblePart((stage.w-w)/2+view.x,(stage.h-h)/2+view.y,w,h,stage)
  const x=(stage.w-w*s)/2+next.x,y=(stage.h-h*s)/2+next.y
  const need=(from,size,room)=>[clamp(-from/s,0,size),clamp((room-from)/s,0,size)]
  const [x0,x1]=need(x,w,stage.w),[y0,y1]=need(y,h,stage.h)
  return x0>=part.x-1&&y0>=part.y-1&&x1<=part.x+part.w+1&&y1<=part.y+part.h+1
}
/** Partie de la page réellement dessinée : l'écran et une marge, jamais toute la page agrandie. */
export function visiblePart(left,top,w,h,stage,margin=.3){
  const mx=stage.w*margin,my=stage.h*margin
  const x=clamp(-left-mx,0,w),y=clamp(-top-my,0,h)
  return {x,y,w:Math.max(1,Math.min(w,-left+stage.w+mx)-x),h:Math.max(1,Math.min(h,-top+stage.h+my)-y)}
}
