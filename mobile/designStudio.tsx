// Mode Image sur iPhone (façon Canva) : même modèle, mêmes modèles et même rendu que le web
// (src/design/*), avec des gestes tactiles : toucher pour choisir, glisser pour déplacer (aimantation),
// pincer pour agrandir et tourner, double-toucher un texte pour l'écrire.
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {View,Text,Image,Pressable,ScrollView,TextInput,StyleSheet,ActivityIndicator,Alert,Animated,AccessibilityInfo,useWindowDimensions,Keyboard,KeyboardAvoidingView,PixelRatio} from 'react-native'
import {Canvas,Group,Picture,Skia} from '@shopify/react-native-skia'
import {SvgXml} from 'react-native-svg'
import * as Pick from 'expo-image-picker'
import {shareAsync} from 'expo-sharing'
import {requireNativeModule} from 'expo-modules-core'
import {File} from 'expo-file-system'
import {root} from './projects'
import {Icon,FilterSample} from './ui'
import {HOME,MAX_ZOOM,settle as settleView,pinch,visiblePart,stillDrawn} from './zoomView.mjs'
import {enhanceAdjust,copyLayerStyle,pasteLayerStyle,canCopyStyle,styleFits} from '../src/design/style.js'
import {gold} from './timeline'
import {ScrubValue} from './preview'
import {painter} from './paint.js'
import {faces} from './graphics'
import {makePageCache} from './pageCache.js'
import {recordError} from './safety'
import {ART_CATS,artOf,searchArt,SHAPE_IDS,LINE_IDS,MOCKUP_IDS,matches,frameLayer,reshape,drawArtThumb} from '../src/design/library.js'
import {ART,artLayer,deviceLayers,isDevice} from '../src/design/art.js'
import {TEXT_STYLES_100,TEXT_CATS} from '../src/design/textStyles.js'
import {TEXT_FX,applyTextFx,textFxOf,stickyNote,tableGroup,pageNumberLayer,NOTE_COLORS} from '../src/design/extras.js'
import {FontBrowser} from './library'
import {ICONS} from '../src/design/icons.js'
import * as M from '../src/design/model.js'
import {TEMPLATES,templatePage} from '../src/design/templates.js'
import * as P from '../src/design/presets.js'
import {MASKS,maskPath,maskRatio,shapeThumb,isLine,svgPath} from '../src/design/shapes.js'
import {textHeight} from '../src/design/render.js'
import {FILTERS} from '../src/filters.js'
import {LUTS} from '../src/luts.js'
import {wifiText,qrMatrix} from '../src/design/qr.js'
import {removeColor,inpaint,growMask,warpCorners} from '../src/design/pixels.js'
import {brand,saveBrand} from '../src/design/brand.js'
import {initDesignPlatform,loadDesignFonts,loadPictures,pagePicture,exportFiles,readRGBA,squarePixels,imageFromRGBA,setLiveEditing,isLiveEditing,type Picture as Pic} from './designPlatform'
import {saveDesign,loadDesign,importPhoto,storeBytes,designToVideo,loadBrand,type DesignRec} from './designStore'

const engine:any=requireNativeModule('MotionEngine')
const K:any=Skia
const ink='#8b6cff'
const clone=(v:any)=>JSON.parse(JSON.stringify(v))
const svgIcon=(name:string,size=22,color='#dedeea')=><SvgXml xml={(ICONS as any)[name]} width={size} height={size} color={color}/>
const shapeSvg=(name:string)=>shapeThumb(name,40,'#b9a8ff')
const maskSvg=(m:string)=>{const r=maskRatio(m),w=r>=1?40:40*r,h=r>=1?40/r:40;return `<svg viewBox="0 0 40 40" width="40" height="40">${m==='none'?'<rect width="40" height="40" fill="#b9a8ff"/>':`<path transform="translate(${(40-w)/2} ${(40-h)/2})" d="${svgPath(maskPath(m,w,h,.2))}" fill="#b9a8ff"/>`}</svg>`}
function fitText(l:any){
  if(l.type!=='text'||l.autoSize===false)return
  const h0=l.h
  l.h=textHeight(l)
  l.y-=(l.h-h0)/2
}

type Target={id:string}|{rec:DesignRec,design:any}
export function DesignStudio({target:opened,onClose}:{target:Target,onClose:(reason?:any)=>void}){
  const dims=useWindowDimensions()
  const D=useRef<any>(null), rec=useRef<DesignRec>({id:'',name:''}), hist=useRef(new M.History())
  const images=useRef(new Map<string,Pic>())
  const [ver,bump]=useState(0)
  const [page,setPage]=useState(0)
  const [sel,setSel]=useState<string[]>([])
  const [sheet,openSheet]=useState<{name:string,opts?:any}|null>(null)
  const [tool,setTool]=useState<any>(null)
  const [busy,setBusy]=useState('')
  const [stage,setStage]=useState({w:0,h:0})
  // pendant un geste, seule la page se redessine (une fois par image d'écran), pas tout l'éditeur
  const live=useRef<any>({guides:[],ink:null,redraw:null,frame:0})
  const cache=useRef<any>(null)
  cache.current??=makePageCache(K,faces,(e:any,l:any)=>{recordError(e,'dessin du calque '+(l?.type||''))})
  const frame=()=>{const v=live.current;if(!v.frame)v.frame=requestAnimationFrame(()=>{v.frame=0;v.redraw?.()})}
  const origin=useRef({x:0,y:0}), stageView=useRef<any>(null)
  // zoom sur la page : suivi en direct par une transformation, redessiné net quand les doigts se lèvent
  const [view,setView]=useState(HOME)
  const [motion]=useState(()=>({x:new Animated.Value(0),y:new Animated.Value(0),s:new Animated.Value(1)}))
  const target=useRef(HOME)
  React.useLayoutEffect(()=>{motion.x.setValue(0);motion.y.setValue(0);motion.s.setValue(1);target.current=view},[view])
  // sélection de plusieurs éléments : chaque toucher ajoute ou retire
  const [multi,setMulti]=useState(false)
  const styleClip=useRef<any>(null)
  const saveTimer=useRef<any>(null)

  // ---------- ouverture ----------
  useEffect(()=>{
    let live=true
    ;(async()=>{
      initDesignPlatform()
      await loadBrand()
      const t:any=opened
      const {rec:r,design}='id' in t?await loadDesign(t.id):t
      rec.current=r;D.current=design
      await Promise.all([loadDesignFonts(design),loadPictures(design,images.current)])
      if(live){bump(n=>n+1);if(!('id' in t))save()}
    })().catch(e=>{Alert.alert('Ouverture impossible',e.message);onClose()})
    return ()=>{live=false;clearTimeout(saveTimer.current)}
  },[])
  const d=D.current
  const pg=d?.pages[Math.min(page,d.pages.length-1)]
  const fitK=d&&stage.w?Math.min((stage.w-24)/d.w,(stage.h-24)/d.h):0
  const k=fitK*view.z
  useEffect(()=>setView(HOME),[page,d?.w,d?.h])
  const layers=pg?sel.map(id=>M.layerById(pg,id)).filter(Boolean):[]
  const l:any=layers[0]

  // ---------- modifications ----------
  function save(){
    clearTimeout(saveTimer.current)
    // jamais pendant un geste : la sauvegarde (miniature comprise) attend que le doigt se lève
    saveTimer.current=setTimeout(()=>{if(G.current.mode)save();else saveDesign(rec.current,D.current,images.current).catch(()=>{})},1000)
  }
  function change(fn:(d:any,p:any)=>any,history=true){
    if(history)hist.current.push(D.current)
    const r=fn(D.current,D.current.pages[page])
    bump(n=>n+1);save()
    return r
  }
  const lastTweak=useRef(0)
  const settle=useRef<any>(null)
  function tweak(fn:(d:any,p:any)=>any){
    // réglage continu (curseur) : une seule étape d'annulation par geste
    if(Date.now()-lastTweak.current>700)hist.current.push(D.current)
    lastTweak.current=Date.now()
    // pendant le geste : seule la page est redessinée, une fois par image affichée (les mouvements du doigt
    // arrivent jusqu'à 120 fois par seconde), avec un aperçu léger des effets au pixel ; tout l'éditeur et
    // la pleine qualité suivent dès que le doigt s'arrête
    setLiveEditing(true)
    fn(D.current,D.current.pages[page])
    if(live.current.redraw)frame();else bump(n=>n+1)
    clearTimeout(settle.current)
    settle.current=setTimeout(()=>{setLiveEditing(false);bump(n=>n+1);save()},250)
  }
  function add(layer:any){
    const step=Math.round(Math.min(d.w,d.h)*0.04)
    for(let n=0;n<12&&pg.layers.some((o:any)=>Math.abs(o.x-layer.x)<2&&Math.abs(o.y-layer.y)<2);n++){layer.x+=step;layer.y+=step}
    change((dd,p)=>M.addLayer(p,layer));setSel([layer.id])
    return layer
  }
  function undo(){const prev=hist.current.undo(D.current);if(prev){D.current=prev;setPage(p=>Math.min(p,prev.pages.length-1));bump(n=>n+1);save()}}
  function redo(){const next=hist.current.redo(D.current);if(next){D.current=next;bump(n=>n+1);save()}}
  async function close(reason?:any){
    clearTimeout(saveTimer.current)
    if(D.current)await saveDesign(rec.current,D.current,images.current).catch(()=>{})
    onClose(reason)
  }
  async function pickPhotos(into?:any){
    const r=await Pick.launchImageLibraryAsync({mediaTypes:['images'],allowsMultipleSelection:!into,quality:1})
    if(r.canceled)return
    setBusy('Import des photos…')
    try{
      const added:any[]=[]
      for(const a of r.assets){const m=await importPhoto(a);D.current.media.push(m);added.push(m)}
      await loadPictures(D.current,images.current)
      if(into){change(()=>{into.media=added[0].id;into.name=added[0].name;into.crop=cover(added[0],into)});return}
      const ls=added.map(m=>M.imageLayer(D.current,m))
      change((dd,p)=>ls.forEach(x=>M.addLayer(p,x)));setSel(ls.map(x=>x.id))
    }finally{setBusy('')}
  }
  // lumière, contraste, couleurs et balance des blancs à partir de la photo elle-même
  function improve(x:any){
    const pic=images.current.get(x.media)
    if(!pic)return
    try{const px=readRGBA(pic.img,Math.min(1,200/Math.max(pic.width,pic.height)));change(()=>{x.adjust=enhanceAdjust(px.data,x.adjust||{})})}
    catch(e:any){Alert.alert('Amélioration impossible',e.message)}
  }
  const cover=(m:any,f:any)=>{const r=(m.w/m.h)/(f.w/f.h);return r>1?{x:(1-1/r)/2,y:0,w:1/r,h:1}:{x:0,y:(1-r)/2,w:1,h:r}}

  // ---------- gestes ----------
  const G=useRef<any>({})
  const lastTap=useRef({t:0,id:''})
  // la page est placée par rapport au centre de la zone : pas besoin de la mesurer à chaque zoom
  const left=(stage.w-(d?.w||0)*k)/2+view.x,top=(stage.h-(d?.h||0)*k)/2+view.y
  const pt=(t:any)=>[(t.pageX-origin.current.x-left)/k,(t.pageY-origin.current.y-top)/k]
  const fromCentre=(a:any,b=a)=>({x:(a.pageX+b.pageX)/2-origin.current.x-stage.w/2,y:(a.pageY+b.pageY)/2-origin.current.y-stage.h/2})
  function measure(){stageView.current?.measureInWindow((x:number,y:number)=>{origin.current={x,y}})}
  function follow(next:any){
    target.current=next
    // loin de la partie déjà dessinée : la page est redessinée ici, sinon on verrait du blanc jusqu'au lever du doigt
    if(!stillDrawn(next,view,pageSize,stage)){setView(next);return}
    motion.s.setValue(next.z/view.z);motion.x.setValue(next.x-view.x);motion.y.setValue(next.y-view.y)
  }
  const pageSize={w:(d?.w||0)*fitK,h:(d?.h||0)*fitK}
  const zoomTo=(z:number)=>setView(v=>settleView({z,x:v.x*z/v.z,y:v.y*z/v.z},pageSize,stage))
  function grant(e:any){
    // une poignée est tenue, ou un import est en cours : la page ne bouge pas
    if(busy||['size','width','rot'].includes(G.current.mode))return
    const touches=e.nativeEvent.touches
    const [px,py]=pt(touches[0]||e.nativeEvent)
    if(tool?.kind==='draw'){G.current={mode:'draw',points:[[px,py]]};live.current.ink=G.current.points;frame();return}
    const hit=M.hitLayer(pg,px,py)
    const pan=(tap='')=>{G.current={mode:'pan',at:fromCentre(touches[0]||e.nativeEvent),view,moved:false,tap}}
    if(!hit)return pan()
    const now=Date.now()
    if(!multi&&hit.type==='text'&&lastTap.current.id===hit.id&&now-lastTap.current.t<320&&!hit.locked){lastTap.current={t:0,id:''};hist.current.push(D.current);openSheet({name:'edit'});setSel([hit.id]);G.current={mode:'none'};return}
    lastTap.current={t:now,id:hit.id}
    // page agrandie ou calque verrouillé : le doigt déplace la vue, un simple toucher sélectionne
    if(hit.locked||view.z>1&&!sel.includes(hit.id))return pan(hit.id)
    const known=sel.includes(hit.id),ids=known?sel:multi?[...sel,hit.id]:[hit.id]
    if(!known)setSel(ids)
    const moving=ids.map(id=>M.layerById(pg,id)).filter((x:any)=>x&&!x.locked)
    G.current={mode:'move',px,py,moving,start:moving.map((x:any)=>[x.x,x.y]),box:M.unionBounds(moving),pushed:false,before:sel,tap:known?hit.id:'',remove:multi&&known?hit.id:''}
  }
  function move(e:any){
    const g=G.current,touches=e.nativeEvent.touches
    if(g.mode==='draw'){g.points.push(pt(touches[0]));frame();return}
    if(touches.length>=2&&(g.mode==='pan'||g.mode==='zoom'||multi)&&!g.pushed){
      const [a,b]=touches,dist=Math.max(1,Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY)),at=fromCentre(a,b)
      if(g.mode!=='zoom'){
        // le premier doigt venait d'ajouter un élément à la sélection : on zoome, on ne sélectionne pas
        if(g.before)setSel(g.before)
        G.current={mode:'zoom',dist,at,view:target.current};return
      }
      follow(pinch(g.view,g.at,at,dist/g.dist))
      return
    }
    if(g.mode==='zoom')return
    if(g.mode==='pan'){
      const at=fromCentre(touches[0]),dx=at.x-g.at.x,dy=at.y-g.at.y
      if(!g.moved&&Math.hypot(dx,dy)<6)return
      g.moved=true
      if(view.z>1)follow(settleView({...g.view,x:g.view.x+dx,y:g.view.y+dy},pageSize,stage))
      return
    }
    if(touches.length>=2&&sel.length===1&&l&&!l.locked){
      const [a,b]=[pt(touches[0]),pt(touches[1])]
      const dist=Math.hypot(a[0]-b[0],a[1]-b[1]),ang=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI
      if(g.mode!=='pinch'){G.current={mode:'pinch',dist,ang,l0:{...l},pushed:true};hist.current.push(D.current);return}
      const s=Math.max(0.05,dist/g.dist),o=g.l0,cx=o.x+o.w/2,cy=o.y+o.h/2
      l.w=Math.max(8,o.w*s);l.h=Math.max(8,o.h*s)
      if(l.type==='text')l.size=Math.max(4,o.size*s)
      if(l.type==='group'){l.ow??=o.ow??o.w;l.oh??=o.oh??o.h}
      l.x=cx-l.w/2;l.y=cy-l.h/2
      l.rot=M.snapAngle(((o.rot||0)+ang-g.ang+360)%360)
      frame();return
    }
    if(g.mode!=='move'||!g.moving.length)return
    const [x,y]=pt(touches[0])
    const dx=x-g.px,dy=y-g.py
    if(!g.pushed&&Math.hypot(dx,dy)*k<4)return
    if(!g.pushed){hist.current.push(D.current);g.pushed=true}
    const snap=M.snapMove({...g.box,x:g.box.x+dx,y:g.box.y+dy},pg,d,g.moving.map((m:any)=>m.id),8/k)
    g.moving.forEach((m:any,i:number)=>{m.x=g.start[i][0]+dx+snap.dx;m.y=g.start[i][1]+dy+snap.dy})
    live.current.guides=snap.guides;frame()
  }
  function release(){
    const g=G.current
    live.current.ink=null;live.current.guides=[]
    if(g.mode==='zoom'||g.mode==='pan'&&g.moved){
      setView(settleView({...target.current},pageSize,stage))
      G.current={};return
    }
    if(g.mode==='pan'){
      if(g.tap)setSel(ids=>!multi?[g.tap]:ids.includes(g.tap)?ids.filter(id=>id!==g.tap):[...ids,g.tap])
      else if(!multi){setSel([]);if(sheet?.name==='edit'){Keyboard.dismiss();openSheet(null)}}
      G.current={};return
    }
    // toucher de nouveau la photo choisie rend la main au déplacement de la page agrandie
    if(g.mode==='move'&&!g.pushed&&g.tap&&!multi&&view.z>1)setSel([])
    if(g.mode==='move'&&!g.pushed&&g.remove)setSel(ids=>ids.filter(id=>id!==g.remove))
    if(g.mode==='draw'){
      if(g.points.length>1)change((dd,p)=>M.addLayer(p,M.drawLayer(g.points,{color:tool.color,width:tool.width,pen:tool.pen})))
      else frame()
    }else if(g.pushed){save();bump(n=>n+1)}
    else frame()
    G.current={}
  }
  // poignées : taille (coin), largeur (côté droit), rotation (en bas)
  function handle(kind:string){
    return {
      onStartShouldSetResponder:()=>true,onResponderTerminationRequest:()=>false,
      onResponderGrant:(e:any)=>{hist.current.push(D.current);G.current={mode:kind,l0:{...l},t0:pt(e.nativeEvent)}},
      onResponderMove:(e:any)=>{
        const g=G.current,o=g.l0
        if(!o||g.mode!==kind)return
        const [x,y]=pt(e.nativeEvent),cx=o.x+o.w/2,cy=o.y+o.h/2
        if(kind==='rot'){l.rot=M.snapAngle((Math.atan2(y-cy,x-cx)*180/Math.PI-90+720)%360)}
        else if(kind==='size'){
          const s=Math.max(0.05,Math.hypot(x-cx,y-cy)/Math.max(1,Math.hypot(g.t0[0]-cx,g.t0[1]-cy)))
          l.w=Math.max(8,o.w*s);l.h=Math.max(8,o.h*s);if(l.type==='text')l.size=Math.max(4,o.size*s)
          if(l.type==='group'){l.ow??=o.ow??o.w;l.oh??=o.oh??o.h}
          l.x=cx-l.w/2;l.y=cy-l.h/2
        }else{
          // largeur seule, dans le repère tourné du calque ; le texte se réorganise
          const a=(o.rot||0)*Math.PI/180,proj=(x-cx)*Math.cos(a)+(y-cy)*Math.sin(a)
          l.w=Math.max(16,proj*2);l.x=cx-l.w/2
          if(l.type==='text')l.h=textHeight(l)
          l.y=cy-l.h/2
        }
        frame()
      },
      onResponderRelease:()=>{G.current={};save();bump(n=>n+1)},
      onResponderTerminate:()=>{G.current={};save();bump(n=>n+1)},
    }
  }

  if(!d||!pg)return <View style={[st.fill,st.center]}><ActivityIndicator color={gold}/></View>
  const pageW=d.w*k,pageH=d.h*k
  const sheetH=Math.round(dims.height*0.46)

  // ---------- barre contextuelle ----------
  const tb=(id:string,label:string,run:()=>void,icon?:string,svg?:string,on=false)=>
    <Pressable key={id} onPress={run} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:on}} style={[st.tb,on&&st.tbOn]}>
      {svg?svgIcon(svg,20):icon?<Icon id={icon} size={20}/>:null}<Text style={st.tbText} numberOfLines={1}>{label}</Text></Pressable>
  const ctx:any[]=[]
  const several=()=>tb('multi',multi?'Terminer':'Plusieurs',()=>{if(multi&&sel.length>1)setSel(sel);setMulti(!multi)},multi?'check':undefined,multi?undefined:'group',multi)
  const paste=()=>layers.some((x:any)=>styleFits(x,styleClip.current))?[tb('ps','Coller style',()=>change(()=>pasteLayerStyle(layers,styleClip.current).forEach(fitText)),undefined,'paste')]:[]
  const remove=()=>tb('del','Supprimer',()=>{change((dd,p)=>M.removeLayers(p,sel));setSel([])},'trash')
  const twice=()=>tb('dup','Dupliquer',()=>{const c=change((dd,p)=>M.duplicateLayers(p,sel));setSel(c.map((x:any)=>x.id))},'copy')
  if(tool?.kind==='draw'){
    ctx.push(tb('done','Terminer',()=>setTool(null),'check'),tb('pc','Couleur',()=>openSheet({name:'color',opts:{title:'Couleur du crayon',get:()=>tool.color,set:(c:string)=>setTool({...tool,color:c})}}),'palette'),
      ...['pen','marker','neon'].map(p=>tb(p,p==='pen'?'Stylo':p==='marker'?'Surligneur':'Néon',()=>setTool({...tool,pen:p}),undefined,'pen',tool.pen===p)),
      tb('w-','Plus fin',()=>setTool({...tool,width:Math.max(2,tool.width/1.4)}),'zoom-out'),tb('w+','Plus épais',()=>setTool({...tool,width:Math.min(120,tool.width*1.4)}),'zoom-in'))
  }else if(l&&layers.length>1){
    ctx.push(several(),tb('group','Grouper',()=>{const g=change((dd,p)=>M.group(p,sel));if(g)setSel([g.id])},undefined,'group'),
      tb('pos','Aligner',()=>openSheet({name:'position'}),undefined,'position'),...paste(),
      tb('op','Transparence',()=>openSheet({name:'opacity'}),undefined,'opacity'),twice(),remove())
  }else if(l){
    if(l.type==='text')ctx.push(tb('edit','Modifier',()=>{hist.current.push(D.current);openSheet({name:'edit'})},'edit'),
      tb('font','Police',()=>openSheet({name:'font'}),'type'),
      tb('col','Couleur',()=>openSheet({name:'color',opts:{title:'Couleur du texte',gradient:true,get:()=>l.gradient||l.color,set:(c:any)=>change(()=>{if(typeof c==='string'){l.color=c;l.gradient=null}else l.gradient=c})}}),'palette'),
      tb('s-','Plus petit',()=>change(()=>{l.size=Math.max(4,l.size/1.12);fitText(l)}),'zoom-out'),tb('s+','Plus grand',()=>change(()=>{l.size*=1.12;fitText(l)}),'zoom-in'),
      tb('b','Gras',()=>change(()=>{l.weight=(l.weight??400)>=700?400:800;fitText(l)}),undefined,'text',(l.weight??400)>=700),
      tb('al','Alignement',()=>change(()=>{l.align=({left:'center',center:'right',right:'left'} as any)[l.align]||'center'}),l.align==='left'?'al-left':l.align==='right'?'al-right':'al-center'),
      tb('up','Majuscules',()=>change(()=>{l.upper=!l.upper;fitText(l)}),undefined,'text',l.upper),
      tb('fx','Effets',()=>openSheet({name:'effects'}),undefined,'effects'))
    if(l.type==='shape')ctx.push(
      ...(isLine(l.shape)?[]:[tb('fill','Remplissage',()=>openSheet({name:'color',opts:{title:'Remplissage',gradient:true,get:()=>l.gradient||l.fill,set:(c:any)=>change(()=>{if(typeof c==='string'){l.fill=c;l.gradient=null}else l.gradient=c})}}),'palette')]),
      tb('str','Contour',()=>openSheet({name:'color',opts:{title:'Contour',get:()=>l.stroke,set:(c:string)=>change(()=>{l.stroke=c;if(!l.strokeWidth)l.strokeWidth=Math.max(4,Math.round(Math.min(l.w,l.h)/30))})}}),undefined,'border'),
      tb('fx','Effets',()=>openSheet({name:'effects'}),undefined,'effects'))
    if(l.type==='image')ctx.push(tb('rep',l.media?'Remplacer':'Ajouter une photo',()=>pickPhotos(l),'upload'),
      ...(l.media?[tb('auto','Auto',()=>improve(l),undefined,'magic'),tb('crop','Recadrer',()=>openSheet({name:'crop'}),undefined,'crop'),tb('flt','Filtres',()=>openSheet({name:'filters'}),'filter'),
        tb('adj','Réglages',()=>openSheet({name:'adjust'}),'sliders'),tb('fx','Effets',()=>openSheet({name:'effects'}),undefined,'effects'),
        tb('cut','Détourer',()=>openSheet({name:'tools',opts:{only:'photo'}}),undefined,'cutout'),
        tb('fx2','Retourner',()=>change(()=>{l.flipX=!l.flipX}),'mirror')]:[]),
      tb('mask','Forme',()=>openSheet({name:'mask'}),'mask'))
    if(l.type==='draw')ctx.push(tb('ink','Couleur',()=>openSheet({name:'color',opts:{title:'Couleur du trait',get:()=>l.color,set:(c:string)=>change(()=>{l.color=c})}}),'palette'))
    if(l.type==='qr')ctx.push(tb('qr','Contenu',()=>openSheet({name:'qr'}),undefined,'qr'),
      tb('qrc','Couleur',()=>openSheet({name:'color',opts:{title:'Couleur du QR code',get:()=>l.color,set:(c:string)=>change(()=>{l.color=c})}}),'palette'))
    if(l.type==='art')ctx.push(...(l.colors||[]).map((c:string,i:number)=>tb('ac'+i,'Couleur '+(i+1),()=>openSheet({name:'color',opts:{title:'Couleur '+(i+1),get:()=>l.colors[i],set:(v:string)=>change(()=>{l.colors=l.colors.map((x:string,j:number)=>j===i?v:x)})}}),'palette')),
      tb('fx','Effets',()=>openSheet({name:'effects'}),undefined,'effects'))
    if(l.type==='group')ctx.push(tb('ug','Dégrouper',()=>{const kids=change((dd,p)=>M.ungroup(p,l.id));setSel(kids.map((x:any)=>x.id))},undefined,'ungroup'))
    if(canCopyStyle(l))ctx.push(tb('cs','Copier style',()=>{styleClip.current=copyLayerStyle(l);bump(n=>n+1);AccessibilityInfo.announceForAccessibility('Style copié')},undefined,'effects'),...paste())
    ctx.push(several(),tb('op','Transparence',()=>openSheet({name:'opacity'}),undefined,'opacity'),tb('pos','Position',()=>openSheet({name:'position'}),undefined,'position'),
      tb('lock',l.locked?'Déverrouiller':'Verrouiller',()=>change(()=>{l.locked=!l.locked}),undefined,l.locked?'lock':'unlock',l.locked),
      twice(),remove())
  }else if(multi)ctx.push(several(),<Text key="help" style={[st.muted,{paddingHorizontal:8}]}>Touche les éléments à choisir ensemble</Text>)
  else if(pg.layers.length>1)ctx.push(several())
  const tabs:[string,string,string][]=[['templates','Modèles','tpl'],['text','Texte','text'],['elements','Éléments','shapes'],['photos','Photos','bg'],['background','Fond','bg'],['tools','Outils','magic'],['layers','Calques','layers'],['pages','Pages','pages'],['brand','Marque','brand']]

  // ---------- rendu ----------
  return <View style={st.fill}>
    <View style={st.top}>
      <Pressable accessibilityRole="button" accessibilityLabel="Retour à l’accueil" onPress={()=>close()} style={st.icon}><Icon id="back"/></Pressable>
      <TextInput value={rec.current.name} onChangeText={t=>{rec.current={...rec.current,name:t};bump(n=>n+1);save()}} style={st.name} placeholder="Nom du design" placeholderTextColor="#8d8c9c"/>
      <Pressable accessibilityRole="button" accessibilityLabel="Annuler" disabled={!hist.current.canUndo} onPress={undo} style={[st.icon,!hist.current.canUndo&&{opacity:.3}]}><Icon id="undo"/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Rétablir" disabled={!hist.current.canRedo} onPress={redo} style={[st.icon,!hist.current.canRedo&&{opacity:.3}]}><Icon id="redo"/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Animer en vidéo" onPress={()=>openSheet({name:'video'})} style={st.icon}><Icon id="play" color={gold}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Télécharger" onPress={()=>openSheet({name:'export'})} style={st.dl}><Icon id="export" color="#17161d" size={20}/></Pressable>
    </View>
    <View style={[st.fill,{backgroundColor:'#2b2a33',overflow:'hidden'}]}>
    <View ref={stageView} style={StyleSheet.absoluteFill}
      onStartShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
      onResponderGrant={e=>{measure();grant(e)}} onResponderMove={move} onResponderRelease={release} onResponderTerminate={release}
      onLayout={e=>{const {width,height}=e.nativeEvent.layout;setStage({w:width,h:height});setTimeout(measure,50)}}>
      {k>0&&<Animated.View accessible={false} style={{position:'absolute',left,top,width:pageW,height:pageH,backgroundColor:'#fff',transform:[{translateX:motion.x},{translateY:motion.y},{scale:motion.s}]}}>
        <Stage d={d} pg={pg} k={k} detail={Math.min(k,fitK*2)} part={visiblePart(left,top,pageW,pageH,stage)} images={images.current} cache={cache.current} sel={sel} tool={tool} handle={handle} live={live.current} ver={ver}/>
      </Animated.View>}
    </View>
      {/* hors de la zone de gestes : sinon le moindre glissement du doigt annule le bouton */}
      {k>0&&<View style={st.zoom}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dézoomer" disabled={view.z<=1} onPress={()=>zoomTo(view.z/1.5)} style={[st.zoomKey,view.z<=1&&{opacity:.35}]}><Icon id="zoom-out" size={19}/></Pressable>
        {view.z>1&&<Pressable accessibilityRole="button" accessibilityLabel={'Zoom '+Math.round(view.z*100)+' %. Revenir à la page entière'} onPress={()=>setView(HOME)} style={st.zoomKey}><Text maxFontSizeMultiplier={1.2} style={{color:gold,fontSize:12,fontWeight:'700'}}>{Math.round(view.z*100)} %</Text></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel="Zoomer" disabled={view.z>=MAX_ZOOM} onPress={()=>zoomTo(view.z*1.5)} style={[st.zoomKey,view.z>=MAX_ZOOM&&{opacity:.35}]}><Icon id="zoom-in" size={19}/></Pressable>
      </View>}
      {!!busy&&<View style={[StyleSheet.absoluteFill,st.center,{backgroundColor:'#000a',gap:10}]}><ActivityIndicator color={gold}/><Text style={st.white}>{busy}</Text></View>}
    </View>
    {ctx.length>0&&<ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.ctxBar} contentContainerStyle={{gap:4,paddingHorizontal:8,alignItems:'center'}}>{ctx}</ScrollView>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.tabs} contentContainerStyle={{paddingHorizontal:4}}>
      {tabs.map(([id,label,icon])=><Pressable accessibilityRole="button" key={id} onPress={()=>openSheet(sheet?.name===id?null:{name:id})} style={[st.tab,sheet?.name===id&&st.tabOn]}>{svgIcon(icon,22,sheet?.name===id?gold:'#cfcfdc')}<Text style={[st.tabText,sheet?.name===id&&{color:gold}]}>{label}</Text></Pressable>)}
    </ScrollView>
    {sheet&&<KeyboardAvoidingView behavior="padding" style={[st.sheet,{height:sheet.name==='edit'?undefined:sheetH}]}>
      <View style={st.sheetHead}><Text style={st.h}>{TITLES[sheet.name]||sheet.opts?.title||''}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={()=>{Keyboard.dismiss();openSheet(null)}} style={st.icon}><Icon id="close"/></Pressable></View>
      <Sheet name={sheet.name} opts={sheet.opts||{}} ctx={{d,pg,page,setPage,l,layers,sel,setSel,change,tweak,add,images:images.current,pickPhotos,setTool,setBusy,bump,close,openSheet,rec:rec.current,fitText,save,improve,multi}}/>
    </KeyboardAvoidingView>}
  </View>
}
/** La page et ce qui la recouvre : redessinée seule pendant les gestes (live.redraw). */
function Stage({d,pg,k,detail,part,images,cache,sel,tool,handle,live}:any){
  const [,tick]=useState(0)
  useEffect(()=>{live.redraw=()=>tick(n=>n+1);return ()=>{live.redraw=null;cancelAnimationFrame(live.frame);live.frame=0}},[live])
  // définition réelle de l'écran : les photos sont traitées à la taille où on les voit, ni plus ni moins
  const picture=cache.picture(d,pg,images,k,{pixelScale:detail*PixelRatio.get(),dpr:PixelRatio.get(),detail:isLiveEditing()?'live':''})
  const layers=sel.map((id:string)=>M.layerById(pg,id)).filter(Boolean)
  return <>
    <Canvas style={{position:'absolute',left:part.x,top:part.y,width:part.w,height:part.h}} pointerEvents="none">
      <Group transform={[{translateX:-part.x},{translateY:-part.y}]}><Picture picture={picture}/>
        {live.ink&&tool&&<Picture picture={inkPicture(live.ink,tool,k)}/>}</Group></Canvas>
    {live.guides.map((g:any,i:number)=><View key={i} pointerEvents="none" style={g.axis==='x'?{position:'absolute',left:g.pos*k,top:0,bottom:0,width:1,backgroundColor:'#ff3df0'}:{position:'absolute',top:g.pos*k,left:0,right:0,height:1,backgroundColor:'#ff3df0'}}/>)}
    {layers.map((x:any)=><View key={x.id} pointerEvents="box-none" style={{position:'absolute',left:x.x*k,top:x.y*k,width:x.w*k,height:x.h*k,transform:[{rotate:`${x.rot||0}deg`}],borderWidth:2,borderColor:x.locked?'#ff6b7a':ink}}>
      {layers.length===1&&!x.locked&&<>
        <View {...handle('size')} style={[st.handle,{right:-14,bottom:-14}]}/>
        {(x.type==='text'||x.type==='shape')&&<View {...handle('width')} style={[st.handle,st.side,{right:-9,top:'50%',marginTop:-14}]}/>}
        <View {...handle('rot')} style={[st.rot,{left:'50%',marginLeft:-15,bottom:-46}]}><Icon id="rotate" size={16} color="#2b2a35"/></View>
      </>}
    </View>)}
  </>
}
function inkPicture(points:number[][],tool:any,k:number){
  const rec=K.PictureRecorder(),c=rec.beginRecording(K.XYWHRect(0,0,20000,20000)),p=K.Paint()
  p.setStyle(1);p.setStrokeWidth(tool.width*k);p.setColor(K.Color(tool.color));p.setStrokeCap(1);p.setStrokeJoin(1);p.setAntiAlias(true)
  if(tool.pen==='marker')p.setAlphaf(0.4)
  const b=K.PathBuilder.Make()
  points.forEach(([x,y],i)=>i?b.lineTo(x*k,y*k):b.moveTo(x*k,y*k))
  c.drawPath(b.build(),p)
  return rec.finishRecordingAsPicture()
}

const ELEMENT_TABS=['Formes','Lignes',...ART_CATS,'Formes photo','Grilles','Émojis','Pratique'] as string[]
const PAGE_SIZE=40
const TITLES:Record<string,string>={templates:'Modèles',text:'Texte',elements:'Éléments',photos:'Photos',background:'Arrière-plan',tools:'Outils et IA',
  layers:'Calques',pages:'Pages',brand:'Kit de marque',edit:'Texte',font:'Police',effects:'Effets',position:'Position',crop:'Recadrer',filters:'Filtres',
  adjust:'Réglages',mask:'Forme de la photo',opacity:'Transparence',qr:'QR code',export:'Télécharger',video:'Animer en vidéo',eraser:'Gomme magique',warp:'Déformer',mockups:'Maquettes'}

// ---------- feuilles ----------
function Chip({label,on,run}:any){return <Pressable accessibilityRole="button" accessibilityState={{selected:!!on}} onPress={run} style={[st.chip,on&&st.chipOn]}><Text style={{color:on?gold:'#d7d6e3',fontWeight:'600',fontSize:13}}>{label}</Text></Pressable>}
function Row({icon,svg,title,hint,run,disabled}:any){
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={run} style={[st.row,disabled&&{opacity:.4}]}>{svg?svgIcon(svg):icon?<Icon id={icon}/>:null}
    <View style={{flex:1}}><Text style={st.white}>{title}</Text>{!!hint&&<Text style={st.muted}>{hint}</Text>}</View></Pressable>
}
const TILE:Record<string,string>={pen:'#ff5757',qr:'#374151',mockup:'#6d5bd0',chart:'#10b981',frame:'#f59e0b',grid:'#c084fc',cutout:'#7c5cff',picker:'#0ea5e9',eraser:'#ec4899',upscale:'#06b6d4',sticker:'#eab308',warp:'#22c55e',filter:'#ef4444',sliders:'#64748b',crop:'#14b8a6',mask:'#a855f7'}
function Tile({svg,title,run,disabled}:any){
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={run} accessibilityLabel={title} style={[st.tile,disabled&&{opacity:.4}]}>
    <View style={[st.tileIco,{backgroundColor:TILE[svg]||'#555'}]}>{svgIcon(svg,22,'#ffffff')}</View><Text style={st.tileText} numberOfLines={2}>{title}</Text></Pressable>
}
// Vignettes des illustrations : dessinées une par une hors écran puis gardées en petites images.
// Une vraie surface Skia par vignette (plusieurs centaines) saturerait la mémoire du téléphone.
const thumbs=new Map<string,string>(),waiting:[string,number,(uri:string)=>void][]=[]
let drawing=false
function nextThumb(){
  const job=waiting.shift()
  if(!job){drawing=false;return}
  const [id,size,done]=job,key=id+size
  try{
    if(!thumbs.has(key)){
      const px=Math.round(size*Math.min(2,PixelRatio.get())),s=K.Surface.Make(px,px)
      if(s){
        const g=painter(K,s.getCanvas(),faces)
        try{g.scale(px/size,px/size);drawArtThumb(g,id,size,4);s.flush();const img=s.makeImageSnapshot();try{thumbs.set(key,'data:image/png;base64,'+img.encodeToBase64())}finally{img.dispose()}}finally{g.dispose();s.dispose()}
        if(thumbs.size>400)thumbs.delete(thumbs.keys().next().value!)
      }
    }
    if(thumbs.has(key))done(thumbs.get(key)!)
  }catch(e){recordError(e,'vignette '+id)}
  setTimeout(nextThumb,0)
}
const ArtThumb=React.memo(function ArtThumb({id,size=56}:any){
  const [uri,setUri]=useState(thumbs.get(id+size)||'')
  useEffect(()=>{
    const ready=thumbs.get(id+size);if(ready){setUri(ready);return}
    const job:[string,number,(uri:string)=>void]=[id,size,setUri]
    waiting.push(job);if(!drawing){drawing=true;setTimeout(nextThumb,0)}
    return()=>{const i=waiting.indexOf(job);if(i>=0)waiting.splice(i,1)}
  },[id,size])
  return uri?<Image source={{uri}} style={{width:size,height:size}}/>:<View style={{width:size,height:size,borderRadius:10,backgroundColor:'#ffffff0a'}}/>
})
const previewDesign:any={kind:'design',w:1080,h:720,unit:'px',media:[],pages:[]}
const StyleThumb=React.memo(function StyleThumb({style,dark}:any){
  const [pic,setPic]=useState<any>(null)
  useEffect(()=>{
    let live=true
    const page={bg:{type:'color',color:dark?'#17161d':'#ffffff'},layers:style.make(previewDesign,dark)}
    loadDesignFonts({pages:[page]}).then(()=>{if(live)setPic(pagePicture(previewDesign,page,new Map(),150/1080))})
    return ()=>{live=false}
  },[style.id,dark])
  return <View style={{width:150,height:100,borderRadius:8,overflow:'hidden',backgroundColor:dark?'#17161d':'#ffffff'}}>{pic&&<Canvas style={{width:150,height:100}}><Picture picture={pic}/></Canvas>}</View>
})
const fxDesign:any={kind:'design',w:200,h:140,unit:'px',media:[],pages:[]}
const FxThumb=React.memo(function FxThumb({fx,font,weight,color}:any){
  const pic=useMemo(()=>{
    const curve=fx==='curve',ink=!color||/^#f{6}$/i.test(color)?'#1b1a22':color
    const t=M.textLayer(fxDesign,'title',{text:curve?'ABCDE':'Ag',font,weight,size:curve?34:64,color:ink,w:180,x:10})
    applyTextFx(t,fx);t.y=(140-t.h)/2
    return pagePicture(fxDesign,{bg:{type:'color',color:fx==='neon'?'#17161d':'#f4f3f8'},layers:[t]},new Map(),96/200)
  },[fx,font,weight,color])
  return <Canvas style={{width:96,height:67,borderRadius:8}}><Picture picture={pic}/></Canvas>
})
function Swatches({colors,current,pick}:any){
  return <View style={st.swatches}>{colors.map((c:any,i:number)=><Pressable accessibilityRole="button" accessibilityLabel={typeof c==='string'?'Couleur '+c:'Dégradé '+(i+1)} accessibilityState={{selected:current===c}} hitSlop={4} key={i} onPress={()=>pick(c)} style={[st.swatch,{backgroundColor:typeof c==='string'?c:c.stops[0].color},current===c&&{borderColor:gold,borderWidth:3}]}>
    {typeof c!=='string'&&<View style={{position:'absolute',right:0,top:0,bottom:0,width:'50%',backgroundColor:c.stops[1].color}}/>}</Pressable>)}</View>
}
function Thumb({d,page,images,size=96}:any){
  const k=size/Math.max(d.w,d.h)
  const pic=useMemo(()=>pagePicture(d,page,images,k),[page,d])
  return <Canvas style={{width:d.w*k,height:d.h*k,backgroundColor:'#fff',borderRadius:6}}><Picture picture={pic}/></Canvas>
}
function Sheet({name,opts,ctx}:any){
  const {d,pg,l,change,tweak,add,images}=ctx
  const [text,setText]=useState('')
  const [cat,setCat]=useState('')
  const [shown,setShown]=useState(PAGE_SIZE)
  const body=(children:any)=><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:12,gap:10,paddingBottom:40}}>{children}</ScrollView>
  const scrub=(title:string,value:number,min:number,max:number,on:(v:number)=>void,unit='')=><ScrubValue key={title} title={title} value={Math.round(value)} min={min} max={max} unit={unit} onChange={on}/>
  const dark=P.isDark(pg.bg)
  switch(name){
    case 'templates':return body(<>
      <Text style={st.muted}>Adaptés à ton format. Toucher un modèle l’ajoute en nouvelle page.</Text>
      {[...new Set(TEMPLATES.map((t:any)=>t.cat))].map((c:any)=><View key={c} style={{gap:8}}><Text style={st.h3}>{c}</Text>
        <View style={st.wrap}>{TEMPLATES.filter((t:any)=>t.cat===c).map((t:any)=><Pressable accessibilityRole="button" key={t.id} onPress={async()=>{
          const p=templatePage(t,d)
          await loadDesignFonts({pages:[p]})
          change((dd:any)=>dd.pages.splice(ctx.page+1,0,p));ctx.setPage(ctx.page+1);ctx.setSel([])
        }} style={{gap:4,alignItems:'center'}}><Thumb d={d} page={templatePage(t,d)} images={images} size={100}/><Text style={st.small}>{t.name}</Text></Pressable>)}</View></View>)}</>)
    case 'text':{
      const b=brand(),color=dark?'#ffffff':'#1b1a22'
      const addText=(kind:string,over:any={})=>{const x=M.textLayer(d,kind,{color,...over});fitText(x);add(x)}
      return body(<>
        <Pressable accessibilityRole="button" onPress={()=>addText('body',{font:b.bodyFont||'Montserrat'})} style={st.primary}><Icon id="text" color="#17161d"/><Text style={st.primaryText}>Ajouter une zone de texte</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={()=>addText('title',{font:b.titleFont||'Montserrat'})} style={st.big}><Text style={[st.white,{fontSize:22,fontWeight:'800'}]}>Ajouter un titre</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={()=>addText('subtitle')} style={st.big}><Text style={[st.white,{fontSize:17,fontWeight:'700'}]}>Ajouter un sous-titre</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={()=>addText('body',{font:b.bodyFont||'Montserrat'})} style={st.big}><Text style={st.white}>Ajouter un peu de texte</Text></Pressable>
        <Row svg="hash" title="Numéro de page" hint="Se met à jour tout seul sur chaque page" run={()=>add({...pageNumberLayer(d),color})}/>
        <Text style={st.h3}>Combinaisons de polices</Text>
        <View style={st.wrap}>{P.FONT_PAIRS.map(([t,s,label]:any)=><Chip key={label} label={label} run={async()=>{
          const title=M.textLayer(d,'title',{font:t,color,text:'Ton titre ici'}),sub=M.textLayer(d,'body',{font:s,color,text:'Une phrase pour accompagner ton titre'})
          await loadDesignFonts({pages:[{layers:[title,sub]}]})
          fitText(title);fitText(sub);sub.y=title.y+title.h+d.h*0.02;title.y-=sub.h/2;sub.y-=sub.h/2
          change((dd:any,p:any)=>{M.addLayer(p,title);M.addLayer(p,sub)});ctx.setSel([title.id,sub.id])
        }}/>)}</View>
        <Text style={st.h3}>100 styles de texte</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>{TEXT_CATS.map((c:string)=><Chip key={c} label={c} on={(cat||TEXT_CATS[0])===c} run={()=>setCat(c)}/>)}</ScrollView>
        <View style={st.wrap}>{TEXT_STYLES_100.filter((t:any)=>t.cat===(cat||TEXT_CATS[0])).map((t:any)=><Pressable accessibilityRole="button" key={t.id} onPress={async()=>{
          const layers=t.make(d,dark)
          await loadDesignFonts({pages:[{layers}]})
          layers.forEach(fitText)
          change((dd:any,p:any)=>layers.forEach((x:any)=>M.addLayer(p,x)));ctx.setSel(layers.map((x:any)=>x.id))
        }} style={{gap:3}}><StyleThumb style={t} dark={dark}/><Text style={st.small}>{t.name}</Text></Pressable>)}</View></>)
    }
    case 'elements':{
      const tab=ELEMENT_TABS.includes(cat)?cat:'Formes',q=text.trim(),all=!!q
      const shapes=(ids:string[],kind:string)=>all?ids.filter(s=>matches(q,(M.SHAPES as any)[s],kind)):ids
      const art=all?searchArt(q):artOf(tab)
      const show=(name:string)=>!all&&tab===name
      const forms=all||show('Formes')?shapes(SHAPE_IDS,'forme'):[],lines=all||show('Lignes')?shapes(LINE_IDS,'ligne trait'):[]
      const masks=all?Object.keys(MASKS).filter(m=>matches(q,(MASKS as any)[m],'cadre photo')):show('Formes photo')?Object.keys(MASKS):[]
      const head=(label:string,n:number)=><Text accessibilityRole="header" style={st.h3}>{label}<Text style={st.muted}>{'  '+n}</Text></Text>
      const pick=(id:string)=>{
        if(!isDevice(id))return add(artLayer(d,id))
        const parts=deviceLayers(d,id,null,null,M.imageLayer)
        change((dd:any,p:any)=>parts.forEach((x:any)=>M.addLayer(p,x)));ctx.setSel([parts[1].id])
      }
      return body(<>
      <TextInput value={text} onChangeText={v=>{setText(v);setShown(PAGE_SIZE)}} placeholder="Rechercher : cœur, téléphone, promo…" placeholderTextColor="#8d8a9c" accessibilityLabel="Rechercher un élément" autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" style={st.input}/>
      {!all&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>{ELEMENT_TABS.map(c=><Chip key={c} label={c} on={tab===c} run={()=>{setCat(c);setShown(PAGE_SIZE)}}/>)}</ScrollView>}
      {!!forms.length&&<>{head('Formes',forms.length)}<View style={st.wrap}>{forms.map(s=><Pressable accessibilityRole="button" accessibilityLabel={(M.SHAPES as any)[s]} key={s} onPress={()=>add(M.shapeLayer(d,s,{fill:brand().colors[0]||'#7c5cff'}))} style={st.cell}><SvgXml xml={shapeSvg(s)} width={40} height={40}/></Pressable>)}</View></>}
      {!!lines.length&&<>{head('Lignes et flèches',lines.length)}<View style={st.wrap}>{lines.map(s=><Pressable accessibilityRole="button" accessibilityLabel={(M.SHAPES as any)[s]} key={s} onPress={()=>add(M.shapeLayer(d,s,{fill:null}))} style={st.cell}><SvgXml xml={shapeSvg(s)} width={40} height={40}/></Pressable>)}</View></>}
      {!!art.length&&<>{head(all?'Illustrations, objets et maquettes':tab,art.length)}
        {!all&&/^(Maquettes|Cadres)/.test(tab)&&<Text style={st.muted}>Choisis-en un, puis touche l’emplacement pour y mettre ta photo.</Text>}
        <View style={st.wrap}>{art.slice(0,shown).map(([id,a]:any)=><Pressable accessibilityRole="button" key={id} accessibilityLabel={a.name} onPress={()=>pick(id)} style={[st.cell,{width:76,height:76}]}><ArtThumb id={id} size={68}/></Pressable>)}</View>
        {art.length>shown&&<Row icon="plus" title="Afficher plus" hint={`${art.length-shown} autres`} run={()=>setShown(shown+PAGE_SIZE)}/>}</>}
      {!!masks.length&&<>{head('Formes photo',masks.length)}<View style={st.wrap}>{masks.map(m=><Pressable accessibilityRole="button" accessibilityLabel={`Cadre ${(MASKS as any)[m]}`} key={m} onPress={()=>add(frameLayer(d,m))} style={st.cell}><SvgXml xml={maskSvg(m)} width={40} height={40}/></Pressable>)}</View></>}
      {all&&!forms.length&&!lines.length&&!art.length&&!masks.length&&<Text style={st.muted}>Aucun élément ne correspond. Essaie un mot plus court.</Text>}
      {show('Grilles')&&<View style={st.wrap}>{P.GRIDS.map((g:any,i:number)=><Pressable accessibilityRole="button" accessibilityLabel={`Grille de ${g.length} photos`} key={i} onPress={()=>{const fr=P.gridFrames(d,i);change((dd:any,p:any)=>fr.forEach((f:any)=>M.addLayer(p,f)));ctx.setSel(fr.map((f:any)=>f.id))}} style={st.cell}>
        <SvgXml xml={`<svg viewBox="0 0 40 40" width="40" height="40">${g.map(([x,y,w,h]:any)=>`<rect x="${x*40+1}" y="${y*40+1}" width="${w*40-2}" height="${h*40-2}" rx="2" fill="#9b98a8"/>`).join('')}</svg>`} width={40} height={40}/></Pressable>)}</View>}
      {show('Émojis')&&<View style={st.wrap}>{P.EMOJIS.map((e:string)=><Pressable accessibilityRole="button" key={e} onPress={()=>{const m=Math.min(d.w,d.h),x=M.textLayer(d,'title',{text:e,font:'Emoji',size:Math.round(m*0.18),w:Math.round(m*0.25),x:d.w*0.375,y:d.h*0.4,name:'Émoji'});fitText(x);add(x)}} style={st.cell}><Text style={{fontSize:28}}>{e}</Text></Pressable>)}</View>}
      {show('Pratique')&&<>
      <Row svg="table" title="Tableau" hint="3 × 3 cases, en-tête en couleur" run={()=>add(tableGroup(d,3,3,brand().colors[0]||'#7c5cff'))}/>
      <Row svg="note" title="Note autocollante" hint="Un papier coloré où écrire" run={()=>add(stickyNote(d,NOTE_COLORS[Math.floor(Math.random()*NOTE_COLORS.length)]))}/>
      <Row svg="hash" title="Numéro de page" hint="Se met à jour tout seul" run={()=>add({...pageNumberLayer(d),color:dark?'#ffffff':'#1b1a22'})}/>
      <Row svg="qr" title="QR code" hint="Lien, Wi-Fi ou texte" run={()=>{const q=add(M.qrLayer(d,'https://'));ctx.setSel([q.id]);ctx.openSheet({name:'qr'})}}/>
      <Row svg="chart" title="Graphique" hint="Barres à partir de tes chiffres" run={()=>Alert.prompt('Graphique','Tes valeurs, séparées par des virgules (ex. : Lun 12, Mar 18)',raw=>{
        const rows=P.parseChart(raw);if(!rows.length)return
        const ls=P.chartLayers(d,rows,brand().colors.length?brand().colors:undefined);ls.forEach(fitText)
        change((dd:any,p:any)=>ls.forEach((x:any)=>M.addLayer(p,x)));ctx.setSel(ls.map((x:any)=>x.id))
      },'plain-text','Jan 12, Fév 18, Mar 9, Avr 22')}/></>}</>)
    }
    case 'photos':return body(<>
      <Pressable accessibilityRole="button" onPress={()=>ctx.pickPhotos()} style={st.primary}><Icon id="upload" color="#17161d"/><Text style={st.primaryText}>Importer des photos</Text></Pressable>
      <View style={st.wrap}>{d.media.map((m:any)=>{const pic=images.get(m.id);return <Pressable accessibilityRole="button" key={m.id} onPress={()=>{
        if(l?.type==='image'&&!l.media)change(()=>{l.media=m.id;l.name=m.name;l.crop={x:0,y:0,w:1,h:1}})
        else add(M.imageLayer(d,m))
      }} style={st.photo}>{pic&&<Canvas style={{width:96,height:96}}><Picture picture={(()=>{const r=K.PictureRecorder(),c=r.beginRecording(K.XYWHRect(0,0,96,96)),s=Math.max(96/pic.width,96/pic.height);c.drawImageRectOptions(pic.img,K.XYWHRect(0,0,pic.width,pic.height),K.XYWHRect((96-pic.width*s)/2,(96-pic.height*s)/2,pic.width*s,pic.height*s),1,2,K.Paint());return r.finishRecordingAsPicture()})()}/></Canvas>}</Pressable>})}</View></>)
    case 'background':{
      const bg=pg.bg||{}
      const setBg=(v:any)=>change(()=>{pg.bg={...pg.bg,...v}})
      return body(<>
        <Swatches colors={[...M.documentColors(d),...brand().colors,...P.PALETTE]} current={bg.color} pick={(c:string)=>setBg({type:'color',color:c})}/>
        <Text style={st.h3}>Dégradés</Text><Swatches colors={P.GRADIENTS} pick={(g:any)=>setBg({type:'gradient',...clone(g)})}/>
        <Text style={st.h3}>Motif</Text>
        <View style={st.wrap}>{[['','Aucun'],['dots','Points'],['grid','Grille'],['stripes','Rayures'],['checks','Damier']].map(([id,n])=><Chip key={id} label={n} on={(bg.pattern||'')===id} run={()=>setBg({pattern:id||null,patternColor:P.isDark(bg)?'rgba(255,255,255,.16)':'rgba(0,0,0,.1)'})}/>)}</View>
        <Text style={st.h3}>Photo en arrière-plan</Text>
        <View style={st.wrap}>{d.media.map((m:any)=><Chip key={m.id} label={m.name.slice(0,18)} on={bg.media===m.id} run={()=>setBg({type:'image',media:m.id})}/>)}</View>
        {bg.type==='image'&&<>{scrub('Flou',bg.blur||0,0,60,v=>tweak(()=>{pg.bg.blur=v}))}{scrub('Assombrir',bg.dim||0,0,90,v=>tweak(()=>{pg.bg.dim=v}))}</>}
        <Chip label={bg.transparent?'Fond transparent à l’export PNG : oui':'Fond transparent à l’export PNG : non'} on={bg.transparent} run={()=>setBg({transparent:!bg.transparent})}/></>)
    }
    case 'color':return body(<>
      <Swatches colors={[...M.documentColors(d),...brand().colors,...P.PALETTE,...(opts.gradient?P.GRADIENTS:[])]} current={opts.get?.()} pick={(c:any)=>{opts.set(typeof c==='string'?c:clone(c));ctx.bump((n:number)=>n+1)}}/>
      <TextInput placeholder="#1b1a22" placeholderTextColor="#777" autoCapitalize="none" style={st.input} onSubmitEditing={e=>{const v=e.nativeEvent.text.trim();if(/^#[0-9a-f]{6}$/i.test(v))opts.set(v.toLowerCase())}}/></>)
    case 'edit':return <View style={{padding:12,gap:8}}>
      <TextInput autoFocus multiline value={l?.text} onChangeText={t=>{if(l?.type!=='text')return;l.text=t;fitText(l);ctx.bump((n:number)=>n+1)}} style={[st.input,{minHeight:80,textAlignVertical:'top'}]}/>
      <Pressable accessibilityRole="button" onPress={()=>{Keyboard.dismiss();ctx.openSheet(null)}} style={st.primary}><Text style={st.primaryText}>Terminé</Text></Pressable></View>
    case 'font':return <View style={{flex:1,padding:12}}><FontBrowser clip={{text:l?.text||'Écrire en beauté',style:{font:l?.font}}} onPick={async(f:string)=>{
      await loadDesignFonts({pages:[{layers:[{...l,font:f}]}]});change(()=>{l.font=f;fitText(l)})}}/></View>
    case 'effects':{
      if(!l)return body(<Text style={st.muted}>Sélectionne un élément.</Text>)
      return body(<>
        {l.type==='text'&&<><Text style={st.h3}>Style</Text><View style={st.wrap}>{TEXT_FX.map((f:any)=>{const on=textFxOf(l)===f.id;return <Pressable key={f.id} accessibilityRole="button" accessibilityState={{selected:on}} accessibilityLabel={f.name} onPress={()=>change(()=>applyTextFx(l,f.id))} style={[st.fx,on&&st.fxOn]}>
            <FxThumb fx={f.id} font={l.font} weight={l.weight} color={l.color}/><Text style={[st.small,on&&{color:gold}]}>{f.name}</Text></Pressable>})}</View>
          {l.effect&&scrub('Intensité de l’effet',l.effect.depth??8,0,30,v=>tweak(()=>{l.effect={...l.effect,depth:v};fitText(l)}))}
          {l.effect&&<Chip label="Couleur de l’effet" run={()=>ctx.openSheet({name:'color',opts:{title:'Couleur de l’effet',get:()=>l.effect?.color,set:(c:string)=>change(()=>{l.effect={...l.effect,color:c}})}})}/>}
          {scrub('Contour',l.stroke?.width||0,0,30,v=>tweak(()=>{l.stroke=v?{color:'#000000',...l.stroke,width:v}:null}))}
          {scrub('Arc',l.curve||0,-100,100,v=>tweak(()=>{l.curve=v}))}
          {scrub('Interligne',(l.lineHeight||1.2)*100,70,250,v=>tweak(()=>{l.lineHeight=v/100;fitText(l)}))}
          {scrub('Espacement des lettres',l.letter||0,-10,80,v=>tweak(()=>{l.letter=v;fitText(l)}))}
          <Chip label={l.highlight?'Retirer le surlignage':'Surligner'} run={()=>change(()=>{l.highlight=l.highlight?null:{color:'#ffd54a'};fitText(l)})}/></>}
        {l.type==='image'&&<>{scrub('Bordure',l.stroke?.width||0,0,Math.round(Math.min(l.w,l.h)/8),v=>tweak(()=>{l.stroke=v?{color:'#ffffff',...l.stroke,width:v}:null}))}
          {scrub('Fondu vers le bas',l.fade?Math.round((1-l.fade.from)*100):0,0,100,v=>tweak(()=>{l.fade=v?{angle:180,from:1-v/100}:null}))}</>}
        {l.type==='shape'&&scrub('Épaisseur du contour',l.strokeWidth||0,0,Math.max(40,Math.round(Math.min(l.w,l.h)/4)),v=>tweak(()=>{l.strokeWidth=v;if(v&&!l.stroke)l.stroke='#1b1a22'}))}
        {l.type==='shape'&&['rect','rounded'].includes(l.shape)&&scrub('Arrondi',(l.radius||0)*100,0,50,v=>tweak(()=>{l.radius=v/100;if(v&&l.shape==='rect')l.shape='rounded'}))}
        <Text style={st.h3}>Ombre</Text>
        <Chip label={l.shadow?'Retirer l’ombre':'Ombre portée'} on={!!l.shadow} run={()=>change(()=>{l.shadow=l.shadow?null:{color:'rgba(0,0,0,.45)',base:'#000000',alpha:45,blur:18,x:2,y:8}})}/>
        {l.shadow&&<>{scrub('Flou',l.shadow.blur??12,0,100,v=>tweak(()=>{l.shadow.blur=v}))}{scrub('Décalage',l.shadow.y??6,-60,60,v=>tweak(()=>{l.shadow.y=v;l.shadow.x=v/3}))}</>}</>)
    }
    case 'opacity':return body(scrub('Transparence',(l?.opacity??1)*100,0,100,v=>tweak(()=>ctx.layers.forEach((x:any)=>{x.opacity=v/100})),'%'))
    case 'position':{
      if(!l)return body(<Text style={st.muted}>Sélectionne un élément.</Text>)
      return body(<>
        <Text style={st.h3}>Ordre</Text>
        <View style={st.wrap}>{[['forward','Avancer'],['backward','Reculer'],['front','Premier plan'],['back','Arrière-plan']].map(([h,n])=><Chip key={h} label={n} run={()=>change((dd:any,p:any)=>M.reorder(p,ctx.sel,h))}/>)}</View>
        <Text style={st.h3}>{ctx.sel.length>1?'Aligner entre eux':'Aligner sur la page'}</Text>
        <View style={st.wrap}>{[['left','Gauche'],['center','Centre'],['right','Droite'],['top','Haut'],['middle','Milieu'],['bottom','Bas']].map(([h,n])=><Chip key={h} label={n} run={()=>change((dd:any,p:any)=>M.align(p,ctx.sel,h,d))}/>)}</View>
        {ctx.sel.length>2&&<View style={st.wrap}><Chip label="Répartir horizontalement" run={()=>change((dd:any,p:any)=>M.distribute(p,ctx.sel,'x'))}/><Chip label="Répartir verticalement" run={()=>change((dd:any,p:any)=>M.distribute(p,ctx.sel,'y'))}/></View>}
        {ctx.sel.length===1&&scrub('Rotation',l.rot||0,0,359,v=>tweak(()=>{l.rot=v}),'°')}</>)
    }
    case 'crop':{
      if(l?.type!=='image'||!l.media)return body(<Text style={st.muted}>Sélectionne une photo.</Text>)
      const m=d.media.find((x:any)=>x.id===l.media)
      const c=l.crop||{x:0,y:0,w:1,h:1}
      const fit=(z:number,cx:number,cy:number)=>{const r=(m.w/m.h)/(l.w/l.h);let w=r>1?1/r:1,h=r>1?1:r;w/=z;h/=z;l.crop={w,h,x:Math.max(0,Math.min(1-w,cx-w/2)),y:Math.max(0,Math.min(1-h,cy-h/2))}}
      const zoom=Math.max(1,Math.min((m.w/m.h)/(l.w/l.h)>1?(1/((m.w/m.h)/(l.w/l.h)))/c.w:1/c.w,5))
      return body(<>
        <View style={st.wrap}>{[['free','Original'],['1','1:1'],['0.8','4:5'],['1.7778','16:9'],['0.5625','9:16']].map(([v,n])=><Chip key={v} label={n} run={()=>change(()=>{
          const cx=l.x+l.w/2,cy=l.y+l.h/2,ratio=v==='free'?m.w/m.h:+v,area=l.w*l.h
          l.w=Math.sqrt(area*ratio);l.h=l.w/ratio;l.x=cx-l.w/2;l.y=cy-l.h/2;fit(1,0.5,0.5)})}/>)}</View>
        {scrub('Zoom',zoom*100,100,500,v=>tweak(()=>fit(v/100,c.x+c.w/2,c.y+c.h/2)),'%')}
        {scrub('Cadrage horizontal',(c.x+c.w/2)*100,0,100,v=>tweak(()=>fit(zoom,v/100,c.y+c.h/2)))}
        {scrub('Cadrage vertical',(c.y+c.h/2)*100,0,100,v=>tweak(()=>fit(zoom,c.x+c.w/2,v/100)))}</>)
    }
    case 'filters':{
      if(l?.type!=='image'||!l.media)return body(<Text style={st.muted}>Sélectionne une photo.</Text>)
      return body(<>
        {l.filter&&scrub('Intensité',l.filter.amount??100,0,100,v=>tweak(()=>{l.filter={...l.filter,amount:v}}),'%')}
        <PhotoStyles pic={images.get(l.media)} layer={l} change={change}/>
        <EveryPhoto ctx={ctx}/></>)
    }
    case 'adjust':{
      if(l?.type!=='image'||!l.media)return body(<Text style={st.muted}>Sélectionne une photo.</Text>)
      const a=l.adjust||{}
      const rows:[string,string,number][]=[['brightness','Luminosité',-100],['contrast','Contraste',-100],['saturation','Saturation',-100],['temperature','Température',-100],['tint','Teinte',-100],['hue','Couleurs',-100],['sharpen','Netteté',0],['vignette','Vignette',0],['fade','Délavé',0],['grain','Grain',0],['sepia','Sépia',0],['blur','Flou',0]]
      return body(<><Pressable accessibilityRole="button" onPress={()=>ctx.improve(l)} style={st.primary}>{svgIcon('magic',20,'#17161d')}<Text style={st.primaryText}>Amélioration auto</Text></Pressable>
        {rows.map(([key,n,min])=>scrub(n,a[key]||0,min,100,v=>tweak(()=>{l.adjust={...l.adjust,[key]:v}})))}<Chip label="Réinitialiser" run={()=>change(()=>{l.adjust={}})}/><EveryPhoto ctx={ctx}/></>)
    }
    case 'mask':{
      if(l?.type!=='image')return body(<Text style={st.muted}>Sélectionne une photo ou un cadre.</Text>)
      return body(<><View style={st.wrap}>{Object.entries(MASKS).map(([m,n])=>{const on=(l.mask||'none')===m;return <Pressable key={m} accessibilityRole="button" accessibilityLabel={n as string} accessibilityState={{selected:on}} onPress={()=>change(()=>reshape(l,m,d.media.find((x:any)=>x.id===l.media)))} style={[st.cell,on&&{borderColor:gold,borderWidth:2}]}><SvgXml xml={maskSvg(m)} width={40} height={40}/></Pressable>})}</View>{['none','rounded'].includes(l.mask||'none')&&scrub('Coins arrondis',(l.radius||0)*100,0,50,v=>tweak(()=>{l.radius=v/100}))}</>)
    }
    case 'qr':{
      if(l?.type!=='qr')return body(<Text style={st.muted}>Sélectionne un QR code.</Text>)
      return body(<>
        <Text style={st.muted}>Lien ou texte. Pour un Wi-Fi, écris « wifi:NomDuRéseau:MotDePasse ».</Text>
        <TextInput defaultValue={l.value} autoCapitalize="none" autoCorrect={false} onChangeText={setText} style={st.input}/>
        <Pressable accessibilityRole="button" onPress={()=>{
          const raw=(text||l.value).trim(),m=raw.match(/^wifi:([^:]+):(.*)$/i)
          const value=m?wifiText({ssid:m[1],password:m[2]}):raw
          if(!qrMatrix(value))return Alert.alert('QR code','Texte trop long pour un QR code.')
          change(()=>{l.value=value;l.name='QR · '+value.slice(0,30)})
        }} style={st.primary}><Text style={st.primaryText}>Mettre à jour</Text></Pressable>
        <Text style={st.muted}>Teste toujours le QR code avec un téléphone avant d’imprimer.</Text></>)
    }
    case 'layers':return body(pg.layers.length?[...pg.layers].reverse().map((x:any)=><View key={x.id} style={[st.row,ctx.sel.includes(x.id)&&{borderColor:ink}]}>
      <Pressable accessibilityRole="button" accessibilityState={{selected:ctx.sel.includes(x.id)}} style={{flex:1,minHeight:44,justifyContent:'center'}} onPress={()=>ctx.setSel(!ctx.multi?[x.id]:ctx.sel.includes(x.id)?ctx.sel.filter((id:string)=>id!==x.id):[...ctx.sel,x.id])}>
        <Text numberOfLines={1} style={[st.white,{opacity:x.hidden?.4:1}]}>{x.type==='text'?x.text.slice(0,40)||'Texte':x.name}</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Passer devant" hitSlop={6} onPress={()=>change((dd:any,p:any)=>M.reorder(p,[x.id],'forward'))} style={st.mini}>{svgIcon('up',18)}</Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Passer derrière" hitSlop={6} onPress={()=>change((dd:any,p:any)=>M.reorder(p,[x.id],'backward'))} style={st.mini}>{svgIcon('down',18)}</Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={x.hidden?'Afficher':'Masquer'} hitSlop={6} onPress={()=>change(()=>{x.hidden=!x.hidden})} style={st.mini}>{svgIcon(x.hidden?'eyeOff':'eye',16)}</Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={x.locked?'Déverrouiller':'Verrouiller'} hitSlop={6} onPress={()=>change(()=>{x.locked=!x.locked})} style={st.mini}>{svgIcon(x.locked?'lock':'unlock',16)}</Pressable>
      </View>):<Text style={st.muted}>Cette page est vide.</Text>)
    case 'pages':return body(<>
      <ScrollView horizontal contentContainerStyle={{gap:10}}>{d.pages.map((p:any,i:number)=><Pressable accessibilityRole="button" key={p.id} onPress={()=>{ctx.setPage(i);ctx.setSel([])}} style={[{padding:3,borderRadius:8,borderWidth:2,borderColor:i===ctx.page?gold:'transparent'}]}><Thumb d={d} page={p} images={images} size={80}/><Text style={st.small}>{i+1}</Text></Pressable>)}</ScrollView>
      <View style={st.wrap}>
        <Chip label="Ajouter une page" run={()=>{change((dd:any)=>M.addPage(dd,ctx.page));ctx.setPage(ctx.page+1)}}/>
        <Chip label="Dupliquer la page" run={()=>{change((dd:any)=>M.duplicatePage(dd,ctx.page));ctx.setPage(ctx.page+1)}}/>
        {d.pages.length>1&&<Chip label="Supprimer la page" run={()=>{change((dd:any)=>M.removePage(dd,ctx.page));ctx.setPage(Math.max(0,ctx.page-1))}}/>}
        {ctx.page>0&&<Chip label="Déplacer avant" run={()=>{change((dd:any)=>M.movePage(dd,ctx.page,ctx.page-1));ctx.setPage(ctx.page-1)}}/>}
        {ctx.page<d.pages.length-1&&<Chip label="Déplacer après" run={()=>{change((dd:any)=>M.movePage(dd,ctx.page,ctx.page+1));ctx.setPage(ctx.page+1)}}/>}
      </View>
      <Text style={st.h3}>Notes de la page</Text>
      <TextInput multiline defaultValue={pg.notes||''} key={pg.id} placeholder="Idées, texte à dire, consignes… (ne s’impriment pas)" placeholderTextColor="#777" style={[st.input,{minHeight:70,textAlignVertical:'top'}]} onChangeText={t=>{pg.notes=t;ctx.save()}}/>
      <Text style={st.h3}>Redimensionner</Text>
      <View style={st.wrap}>{M.FORMATS.map((f:any)=><Chip key={f.id} label={f.name} on={d.format===f.id} run={()=>Alert.alert('Redimensionner',`Passer en « ${f.name} » ? Les éléments sont replacés automatiquement.`,[{text:'Annuler',style:'cancel'},{text:'Redimensionner',onPress:()=>change((dd:any)=>{const next=M.resizeDesign(dd,f);Object.assign(dd,next)})}])}/>)}</View></>)
    case 'brand':{
      const b=brand()
      return body(<>
        <Text style={st.muted}>Ta palette et tes polices, réutilisables dans tous tes designs.</Text>
        <Text style={st.h3}>Couleurs</Text>
        <Swatches colors={b.colors} pick={(c:string)=>{if(l)change(()=>{if(l.type==='shape'){l.fill=c;l.gradient=null}else l.color=c})}}/>
        <TextInput placeholder="Ajouter une couleur : #ff5757" placeholderTextColor="#777" autoCapitalize="none" style={st.input} onSubmitEditing={e=>{const v=e.nativeEvent.text.trim();if(/^#[0-9a-f]{6}$/i.test(v)){saveBrand({...b,colors:[...b.colors,v.toLowerCase()]});ctx.bump((n:number)=>n+1)}}}/>
        {b.colors.length>0&&<Chip label="Vider la palette" run={()=>{saveBrand({...b,colors:[]});ctx.bump((n:number)=>n+1)}}/>}
        <Text style={st.h3}>Polices</Text>
        <Row icon="type" title={`Titres : ${b.titleFont||'à choisir'}`} hint="Toucher un titre puis ici pour l’enregistrer" run={()=>{if(l?.type==='text'){saveBrand({...b,titleFont:l.font});ctx.bump((n:number)=>n+1)}}}/>
        <Row icon="text" title={`Texte : ${b.bodyFont||'à choisir'}`} hint="Toucher un texte puis ici pour l’enregistrer" run={()=>{if(l?.type==='text'){saveBrand({...b,bodyFont:l.font});ctx.bump((n:number)=>n+1)}}}/>
        <Pressable accessibilityRole="button" onPress={()=>change((dd:any,p:any)=>{
          const one={...dd,pages:[p]},used=M.documentColors(one).filter((c:string)=>!['#ffffff','#000000','#1b1a22'].includes(c))
          used.forEach((c:string,i:number)=>{if(b.colors[i])M.replaceColor(one,c,b.colors[i])})
          p.layers.forEach((x:any)=>{if(x.type==='text'){const f=x.size>=Math.min(dd.w,dd.h)*0.06?b.titleFont:b.bodyFont;if(f){x.font=f;fitText(x)}}})
        })} style={st.primary}><Text style={st.primaryText}>Appliquer ma marque à cette page</Text></Pressable></>)
    }
    case 'tools':return <ToolsSheet ctx={ctx} opts={opts} body={body} scrub={scrub}/>
    case 'export':return <ExportSheet ctx={ctx} body={body}/>
    case 'video':return <VideoSheet ctx={ctx} body={body} scrub={scrub}/>
    default:return null
  }
}

/** Filtres et LUT essayés sur la photo elle-même. */
function PhotoStyles({pic,layer:l,change}:any){
  // deux mémoires de résultats : « Sépia » ou « Automne » existent à la fois en filtre et en LUT
  const [plain,cube]=useMemo(()=>{try{const pixels=pic&&squarePixels(pic);return pixels?[{pixels,results:new Map()},{pixels,results:new Map()}]:[]}catch{return []}},[pic])
  const tile=(key:string,name:string,on:boolean,run:()=>void,lut=false,source=lut?cube:plain)=><Pressable key={key||'none'} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected:on}} onPress={run} style={[st.look,on&&{borderColor:gold}]}>
    <View style={{width:74,height:74,borderRadius:9,overflow:'hidden',backgroundColor:'#2b2a35',alignItems:'center',justifyContent:'center'}}>{source?<FilterSample source={source} id={key} lut={lut} queue/>:<Icon id="filter"/>}</View>
    <Text numberOfLines={1} style={[st.small,{maxWidth:74},on&&{color:gold}]}>{name}</Text></Pressable>
  return <>
    <View style={st.wrap}>{tile('','Aucun',!l.filter,()=>change(()=>{l.filter=null}))}
      {FILTERS.map((f:any)=>tile(f.id,f.name,l.filter?.id===f.id,()=>change(()=>{l.filter={id:f.id,amount:l.filter?.amount??100}})))}</View>
    <Text accessibilityRole="header" style={st.h3}>LUT cinéma</Text>
    <View style={st.wrap}>{tile('','Aucune',!l.lut,()=>change(()=>{l.lut=null}))}
      {LUTS.map((f:any)=>tile(f.id,f.name,l.lut?.id===f.id,()=>change(()=>{l.lut={id:f.id,amount:100}}),true))}</View></>
}
/** Même filtre et mêmes réglages sur toutes les photos du design. */
function EveryPhoto({ctx}:any){
  const {d,l,change}=ctx
  const others=d.pages.flatMap((p:any)=>p.layers).filter((x:any)=>x.type==='image'&&x.media&&!x.locked&&x.id!==l.id)
  if(!others.length)return null
  return <Chip label={'Appliquer aux '+(others.length+1)+' photos'} run={()=>change((dd:any)=>{
    for(const x of dd.pages.flatMap((p:any)=>p.layers))if(others.some((o:any)=>o.id===x.id)){x.filter=clone(l.filter??null);x.lut=clone(l.lut??null);x.adjust=clone(l.adjust||{})}
  })}/>
}
function ExportSheet({ctx,body}:any){
  const {d,images}=ctx
  const [type,setType]=useState('png'),[scale,setScale]=useState(1),[all,setAll]=useState(true)
  return body(<>
    <View style={st.wrap}>{[['png','PNG'],['jpg','JPG'],['png-t','PNG transparent'],['pdf','PDF']].map(([v,n])=><Chip key={v} label={n} on={type===v} run={()=>setType(v)}/>)}</View>
    <View style={st.wrap}>{[1,2,3].map(s=><Chip key={s} label={`×${s} · ${Math.round(d.w*s)} × ${Math.round(d.h*s)}`} on={scale===s} run={()=>setScale(s)}/>)}</View>
    {d.pages.length>1&&<View style={st.wrap}><Chip label={`Toutes les pages (${d.pages.length})`} on={all} run={()=>setAll(true)}/><Chip label="Page actuelle" on={!all} run={()=>setAll(false)}/></View>}
    <Pressable accessibilityRole="button" style={st.primary} onPress={async()=>{
      ctx.setBusy('Préparation…')
      try{
        const uris=await exportFiles({...d,name:ctx.rec.name},images,{type,scale,pages:all?d.pages:[ctx.pg]})
        ctx.setBusy('')
        for(const u of uris)await shareAsync(u,{mimeType:type==='pdf'?'application/pdf':type==='jpg'?'image/jpeg':'image/png'})
      }catch(e:any){ctx.setBusy('');Alert.alert('Export impossible',e.message)}
    }}><Icon id="share" color="#17161d"/><Text style={st.primaryText}>Partager ou enregistrer</Text></Pressable>
    <Text style={st.muted}>Dans la feuille Partager, « Enregistrer l’image » place le fichier dans Photos.</Text></>)
}
function VideoSheet({ctx,body,scrub}:any){
  const [style,setStyle]=useState('cascade'),[duration,setDuration]=useState(5)
  return body(<>
    <Text style={st.muted}>Ton design devient un projet vidéo : chaque élément apparaît avec une animation, puis tu retrouves tout l’éditeur (musique, transitions, export).</Text>
    <View style={st.wrap}>{[['cascade','Cascade'],['pop','Rebond'],['fade','Fondu'],['none','Sans animation']].map(([v,n])=><Chip key={v} label={n} on={style===v} run={()=>setStyle(v)}/>)}</View>
    {scrub(ctx.d.pages.length>1?'Durée de chaque page':'Durée',duration,2,20,setDuration,'s')}
    <Pressable accessibilityRole="button" style={st.primary} onPress={async()=>{
      try{
        const p=await designToVideo(ctx.rec,ctx.d,ctx.images,{style,duration},t=>ctx.setBusy(t))
        ctx.setBusy('')
        ctx.close({openVideo:p})
      }catch(e:any){ctx.setBusy('');Alert.alert('Impossible',e.message)}
    }}><Icon id="play" color="#17161d"/><Text style={st.primaryText}>Créer la vidéo</Text></Pressable></>)
}

function ToolsSheet({ctx,opts,body,scrub}:any){
  const {d,l,change,images}=ctx
  const photo=l?.type==='image'&&l.media?l:null
  const [mode,setMode]=useState(opts.run||'')
  // retouche appliquée sur une copie de la photo (l'originale reste dans Photos)
  async function retouch(label:string,fn:(src:Pic)=>Pic|Promise<Pic>){
    const src=images.get(photo.media)
    if(!src)return
    ctx.setBusy(label)
    try{
      const out=await fn(src)
      const bytes=out.img.encodeToBytes(4,100)
      const m=await storeBytes(bytes,(d.media.find((x:any)=>x.id===photo.media)?.name||'Photo')+' (retouchée)',out.width,out.height)
      d.media.push(m);images.set(m.id,out)
      change(()=>{photo.media=m.id})
    }catch(e:any){Alert.alert('Retouche impossible',e.message)}
    finally{ctx.setBusy('')}
  }
  if(mode==='warp'&&photo){
    const v=photo.warpValues||{h:0,v:0,skew:0}
    const set=(key:string,val:number)=>ctx.tweak(()=>{photo.warpValues={...v,[key]:val};photo.warp=warpCorners(photo.warpValues)})
    return body(<>{scrub('Perspective horizontale',v.h,-60,60,(x:number)=>set('h',x))}{scrub('Perspective verticale',v.v,-60,60,(x:number)=>set('v',x))}{scrub('Inclinaison',v.skew,-40,40,(x:number)=>set('skew',x))}
      <Chip label="Réinitialiser" run={()=>change(()=>{photo.warp=null;photo.warpValues=null})}/></>)
  }
  if(mode==='eraser'&&photo)return <Eraser pic={images.get(photo.media)} done={async(mask:Uint8Array,W:number,H:number)=>{
    await retouch('Effacement…',src=>{
      const px=readRGBA(src.img,W/src.width)
      const out=inpaint(px.data,px.width,px.height,growMask(mask,W,H))
      return imageFromRGBA(new Uint8ClampedArray(out),px.width,px.height)
    })
    setMode('')
  }}/>
  if(mode==='mockups')return body(<><Text style={st.muted}>{photo?'La photo sélectionnée sera placée dans l’écran.':'L’écran est un cadre : dépose ensuite une capture ou une photo dessus.'}</Text>
    <View style={st.wrap}>{MOCKUP_IDS.map((id:string)=>[id,(ART as any)[id]]).map(([id,a]:any)=><Pressable accessibilityRole="button" key={id} onPress={()=>{
      const media=photo?d.media.find((x:any)=>x.id===photo.media):null
      const parts=deviceLayers(d,id,media,null,M.imageLayer)
      change((dd:any,p:any)=>parts.forEach((x:any)=>M.addLayer(p,x)));ctx.setSel([parts[1].id])
    }} style={[st.cell,{width:76,height:92,gap:2}]}><ArtThumb id={id} size={64}/><Text style={st.small} numberOfLines={1}>{a.name}</Text></Pressable>)}</View></>)
  return body(<>
    {opts.only!=='photo'&&<>
      <Text style={st.h3}>Créer</Text><View style={st.tiles}>
      <Tile svg="pen" title="Dessin" hint="Stylo, surligneur et néon au doigt" run={()=>{ctx.setTool({kind:'draw',color:'#1b1a22',width:Math.round(Math.min(d.w,d.h)/120),pen:'pen'});ctx.setSel([]);ctx.openSheet(null)}}/>
      <Tile svg="qr" title="QR code" hint="Lien, Wi-Fi ou texte" run={()=>{const q=ctx.add(M.qrLayer(d,'https://'));ctx.setSel([q.id]);ctx.openSheet({name:'qr'})}}/>
      <Tile svg="mockup" title="Maquettes" hint="Ton visuel dans un téléphone, un écran, un cadre" run={()=>setMode('mockups')}/>
      <Tile svg="chart" title="Graphique" run={()=>ctx.openSheet({name:'elements'})}/>
      <Tile svg="frame" title="Cadres photo" run={()=>ctx.openSheet({name:'elements'})}/>
      <Tile svg="grid" title="Grilles" run={()=>ctx.openSheet({name:'elements'})}/></View></>}
    <Text style={st.h3}>Retouche de la photo {photo?'':'(sélectionne une photo)'}</Text><View style={st.tiles}>
    <Tile svg="cutout" disabled={!photo||!engine.cutout} title="Détourer la personne ou l’objet" hint={engine.cutout?'Détourage d’iOS, sur l’iPhone':'Nécessite iOS 17'} run={()=>retouch('Détourage…',async()=>{
      const m=d.media.find((x:any)=>x.id===photo.media)
      const uri:string=await engine.cutout(new File(root,m.file).uri)
      const data=await K.Data.fromURI(uri),img=K.Image.MakeImageFromEncoded(data)
      if(!img)throw Error('Aucun sujet trouvé')
      return {img,width:img.width(),height:img.height()}
    })}/>
    <Tile svg="picker" disabled={!photo} title="Supprimer un fond uni" hint="Produit ou logo sur fond simple" run={()=>retouch('Détourage…',src=>{
      const px=readRGBA(src.img,Math.min(1,1600/Math.max(src.width,src.height)))
      removeColor(px.data,px.width,px.height,18)
      return imageFromRGBA(px.data,px.width,px.height)
    })}/>
    <Tile svg="eraser" disabled={!photo} title="Gomme magique" hint="Effacer un petit objet ou une tache" run={()=>setMode('eraser')}/>
    <Tile svg="upscale" disabled={!photo} title="Agrandir ×2" hint="Plus de pixels, bords lissés" run={()=>retouch('Agrandissement…',src=>{
      const k=Math.min(2,6000/Math.max(src.width,src.height)),W=Math.round(src.width*k),H=Math.round(src.height*k)
      const s=K.Surface.Make(W,H)
      s.getCanvas().drawImageRectCubic(src.img,K.XYWHRect(0,0,src.width,src.height),K.XYWHRect(0,0,W,H),1/3,1/3,null)
      s.flush()
      return {img:s.makeImageSnapshot(),width:W,height:H}
    })}/>
    <Tile svg="sticker" disabled={!photo} title="Contour autocollant" hint="Bordure blanche autour d’un sujet détouré" run={()=>retouch('Contour…',src=>{
      const r=Math.max(6,Math.round(Math.max(src.width,src.height)/60)),pad=r*2
      const s=K.Surface.Make(src.width+pad*2,src.height+pad*2),c=s.getCanvas(),p=K.Paint()
      p.setColorFilter(K.ColorFilter.MakeBlend(K.Color('#ffffff'),5))
      for(let a=0;a<360;a+=12){const rad=a*Math.PI/180;c.drawImage(src.img,pad+Math.cos(rad)*r,pad+Math.sin(rad)*r,p)}
      c.drawImage(src.img,pad,pad)
      s.flush()
      return {img:s.makeImageSnapshot(),width:src.width+pad*2,height:src.height+pad*2}
    })}/>
    <Tile svg="warp" disabled={!photo} title="Déformer" hint="Perspective et inclinaison" run={()=>setMode('warp')}/>
    <Tile svg="filter" disabled={!photo} title="Filtres" run={()=>ctx.openSheet({name:'filters'})}/>
    <Tile svg="sliders" disabled={!photo} title="Réglages" run={()=>ctx.openSheet({name:'adjust'})}/>
    <Tile svg="crop" disabled={!photo} title="Recadrer" run={()=>ctx.openSheet({name:'crop'})}/>
    <Tile svg="mask" disabled={!photo} title="Forme" run={()=>ctx.openSheet({name:'mask'})}/></View>
    <Text style={st.muted}>Les retouches créent une nouvelle version de la photo et s’annulent avec la flèche ↶.</Text></>)
}

/** Gomme magique : on peint sur la photo ce qu'il faut effacer. */
function Eraser({pic,done}:any){
  const {width}=useWindowDimensions()
  const W=Math.min(width-24,360),H=Math.round(W*pic.height/pic.width)
  const [strokes,setStrokes]=useState<number[][][]>([])
  const brush=Math.round(W/18)
  const picture=useMemo(()=>{
    const r=K.PictureRecorder(),c=r.beginRecording(K.XYWHRect(0,0,W,H))
    c.drawImageRectOptions(pic.img,K.XYWHRect(0,0,pic.width,pic.height),K.XYWHRect(0,0,W,H),1,2,K.Paint())
    const p=K.Paint();p.setStyle(1);p.setStrokeWidth(brush);p.setStrokeCap(1);p.setStrokeJoin(1);p.setColor(K.Color('rgba(255,60,120,0.55)'))
    for(const s of strokes){const b=K.PathBuilder.Make();s.forEach(([x,y],i)=>i?b.lineTo(x,y):b.moveTo(x,y));if(s.length===1)b.lineTo(s[0][0]+0.1,s[0][1]);c.drawPath(b.build(),p)}
    return r.finishRecordingAsPicture()
  },[strokes,W,H])
  return <ScrollView contentContainerStyle={{padding:12,gap:10,alignItems:'center'}}>
    <Text style={st.muted}>Peins sur ce que tu veux effacer, puis valide.</Text>
    <View style={{width:W,height:H}} onStartShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
      onResponderGrant={e=>setStrokes(s=>[...s,[[e.nativeEvent.locationX,e.nativeEvent.locationY]]])}
      onResponderMove={e=>setStrokes(s=>{const last=s.at(-1)!;return [...s.slice(0,-1),[...last,[e.nativeEvent.locationX,e.nativeEvent.locationY]]]})}>
      <Canvas style={{width:W,height:H}} pointerEvents="none"><Picture picture={picture}/></Canvas>
    </View>
    <View style={st.wrap}><Chip label="Recommencer" run={()=>setStrokes([])}/>
      <Pressable accessibilityRole="button" style={st.primary} onPress={()=>{
        if(!strokes.length)return
        // masque à la résolution de travail (≤ 1 200 px de large)
        const k=Math.min(1,1200/pic.width),MW=Math.round(pic.width*k),MH=Math.round(pic.height*k),f=MW/W
        const s=K.Surface.Make(MW,MH),c=s.getCanvas(),p=K.Paint()
        p.setStyle(1);p.setStrokeWidth(brush*f);p.setStrokeCap(1);p.setStrokeJoin(1);p.setColor(K.Color('#ffffff'))
        for(const st2 of strokes){const b=K.PathBuilder.Make();st2.forEach(([x,y],i)=>i?b.lineTo(x*f,y*f):b.moveTo(x*f,y*f));if(st2.length===1)b.lineTo(st2[0][0]*f+0.1,st2[0][1]*f);c.drawPath(b.build(),p)}
        s.flush()
        const px=s.makeImageSnapshot().readPixels(0,0,{width:MW,height:MH,colorType:4,alphaType:3})
        const mask=new Uint8Array(MW*MH)
        for(let i=0;i<mask.length;i++)if(px[i*4+3]>10)mask[i]=1
        done(mask,MW,MH)
      }}><Text style={st.primaryText}>Effacer la zone</Text></Pressable></View>
  </ScrollView>
}

const st=StyleSheet.create({
  fill:{flex:1,backgroundColor:'#17161d'},center:{alignItems:'center',justifyContent:'center'},
  top:{flexDirection:'row',alignItems:'center',gap:4,paddingHorizontal:6,paddingVertical:6,backgroundColor:'#1f1e29',borderBottomWidth:1,borderColor:'#2f2e38'},
  icon:{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:12},
  dl:{width:44,height:40,alignItems:'center',justifyContent:'center',borderRadius:12,backgroundColor:gold},
  name:{flex:1,color:'#ecebf2',fontSize:15,fontWeight:'600',paddingHorizontal:8,height:44},
  ctxBar:{flexGrow:0,height:62,backgroundColor:'#1c1b23',borderTopWidth:1,borderColor:'#2f2e38'},
  tb:{minWidth:62,height:52,alignItems:'center',justifyContent:'center',gap:3,paddingHorizontal:6,borderRadius:10},
  tbOn:{backgroundColor:'#37363f'},tbText:{color:'#d2d2df',fontSize:12},
  tabs:{flexGrow:0,backgroundColor:'#1c1b23',borderTopWidth:1,borderColor:'#2f2e38'},
  tab:{width:70,height:58,alignItems:'center',justifyContent:'center',gap:3},tabOn:{backgroundColor:'#2b2a35'},tabText:{color:'#cfcfdc',fontSize:12},
  sheet:{position:'absolute',left:0,right:0,bottom:0,backgroundColor:'#212029',borderTopLeftRadius:18,borderTopRightRadius:18,paddingBottom:24,shadowColor:'#000',shadowOpacity:.5,shadowRadius:20},
  sheetHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingTop:8},
  h:{color:'#ecebf2',fontSize:17,fontWeight:'800'},h3:{color:'#ecebf2',fontSize:14,fontWeight:'700',marginTop:6},
  white:{color:'#ecebf2',fontSize:14},muted:{color:'#a9a6b6',fontSize:12.5,lineHeight:18},small:{color:'#c8c7d4',fontSize:11,maxWidth:100,textAlign:'center'},
  wrap:{flexDirection:'row',flexWrap:'wrap',gap:8},
  chip:{paddingHorizontal:14,minHeight:40,justifyContent:'center',borderRadius:17,backgroundColor:'#2b2a35',borderWidth:1,borderColor:'#37363f'},chipOn:{borderColor:gold},
  row:{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderRadius:12,backgroundColor:'#2b2a35',borderWidth:1,borderColor:'#37363f'},
  big:{padding:14,borderRadius:12,backgroundColor:'#2b2a35',borderWidth:1,borderColor:'#37363f'},
  cell:{width:58,height:58,borderRadius:10,backgroundColor:'#2b2a35',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#37363f'},
  photo:{width:96,height:96,borderRadius:8,overflow:'hidden',backgroundColor:'#2b2a35'},
  swatches:{flexDirection:'row',flexWrap:'wrap',gap:7},swatch:{width:36,height:36,borderRadius:8,borderWidth:1,borderColor:'#ffffff40',overflow:'hidden'},
  input:{backgroundColor:'#2b2a35',color:'#ecebf2',borderRadius:10,padding:12,fontSize:15,borderWidth:1,borderColor:'#37363f'},
  primary:{flexDirection:'row',gap:8,alignItems:'center',justifyContent:'center',minHeight:46,borderRadius:12,backgroundColor:gold,paddingHorizontal:16},
  primaryText:{color:'#17161d',fontWeight:'800',fontSize:15},
  handle:{position:'absolute',width:28,height:28,borderRadius:14,backgroundColor:'#fff',borderWidth:2,borderColor:ink},
  side:{width:18,borderRadius:9},
  rot:{position:'absolute',width:30,height:30,borderRadius:15,backgroundColor:'#fff',borderWidth:2,borderColor:ink,alignItems:'center',justifyContent:'center'},
  zoom:{position:'absolute',right:8,bottom:8,flexDirection:'row',borderRadius:14,backgroundColor:'#1c1b23e6'},
  zoomKey:{minWidth:44,height:44,alignItems:'center',justifyContent:'center',paddingHorizontal:4},
  look:{padding:3,gap:3,alignItems:'center',borderRadius:12,borderWidth:2,borderColor:'transparent'},
  mini:{width:36,height:36,alignItems:'center',justifyContent:'center',borderRadius:10},
  fx:{alignItems:'center',gap:3,padding:3,borderRadius:10,borderWidth:2,borderColor:'#3a3946'},
  fxOn:{borderColor:gold},
  tiles:{flexDirection:'row',flexWrap:'wrap',gap:8},
  tile:{width:96,height:96,borderRadius:14,backgroundColor:'#2b2a35',borderWidth:1,borderColor:'#37363f',alignItems:'center',justifyContent:'center',gap:6,padding:6},
  tileIco:{width:42,height:42,borderRadius:12,alignItems:'center',justifyContent:'center'},
  tileText:{color:'#ecebf2',fontSize:11,fontWeight:'600',textAlign:'center'},
})
