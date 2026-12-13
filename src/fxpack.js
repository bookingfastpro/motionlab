import {movements,motionPose} from './movements.js';
import {accents,drawAccent} from './accents.js';
import {state,selectedClip,clipType,clipEnd,mediaOf,checkpoint,emit,onChange,addText,placePhotos,importNative,importFiles} from './state.js';
import {hasNativeImport,nativePick} from './native.js';
import {toast} from './ui.js';
import './fxpack.css';

const $=id=>document.getElementById(id);
const W=288,H=180;
function landscape(){
  const cv=document.createElement('canvas');
  cv.width=W;cv.height=H;
  const g=cv.getContext('2d');
  const sky=g.createLinearGradient(0,0,0,H);
  ['#50378b','#e47777','#ffd291','#774789','#261f48'].forEach((col,i)=>sky.addColorStop(i/4,col));
  g.fillStyle=sky;g.fillRect(0,0,W,H);
  g.fillStyle='#ffecb7';g.beginPath();g.arc(178,81,35,0,2*Math.PI);g.fill();
  for(const [color,points] of [
    ['#a05079',[[0,62],[44,85],[81,58],[139,103],[208,87],[240,72],[288,98]]],
    ['#603668',[[0,85],[36,65],[85,87],[109,79],[153,110],[186,101],[212,107],[288,82]]],
    ['#302050',[[0,97],[46,104],[99,125],[155,132],[212,117],[259,86],[288,55]]],
    ['#14162d',[[0,109],[41,120],[99,154],[172,163],[241,145],[288,114]]]
  ]){
    g.beginPath();g.moveTo(0,H);for(const [x,y] of points)g.lineTo(x,y);
    g.lineTo(W,H);g.fillStyle=color;g.fill();
  }
  for(const [x,y,h] of [[29,136,68],[44,141,42],[241,158,47],[253,155,71],[272,148,60]]){
    g.fillRect(x-1,y-h,3,h);
    for(let i=0;i<5;i++){
      const v=y-h+i*h*.14,r=h*(.085+.023*i);
      g.beginPath();g.moveTo(x,v);g.lineTo(x-r,v+h*.32);g.lineTo(x+r,v+h*.32);g.fill();
    }
  }
  return cv;
}
export function initFxPack({player,projectId,edit}){
  const panel=$('fxPack'),grid=$('fxGrid'),chips=$('fxChips'),library=$('fxLibrary');
  const strength=$('fxStrength'),speed=$('fxSpeed');
  const target=()=>{
    const c=selectedClip();
    return c && !c.linkId && state.soundSel!==c.id && ['image','video'].includes(clipType(c)) ? c : null;
  };
  let mode='motion',category='Caméra',sample,raf,restore,working=false;
  let fallback,source='',pending;
  const repaints=[];
  function updateSample(c){
    const url=c && mediaOf(c)?.thumb || '';
    if(url===source)return;
    if(pending){pending.onload=pending.onerror=null;pending.removeAttribute('src');pending=null;}
    source=url;
    sample=fallback;
    repaints.forEach(paint=>paint());
    if(!url)return;
    const img=pending=new Image();
    img.decoding='async';
    img.onerror=()=>{pending=null;};
    img.onload=()=>{
      pending=null;
      if(url!==source || !img.naturalWidth)return;
      // Une seule miniature basse résolution pour toute la galerie.
      const cv=document.createElement('canvas');
      cv.width=W;cv.height=H;
      const g=cv.getContext('2d');
      const scale=Math.min(W/img.naturalWidth,H/img.naturalHeight);
      const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
      g.drawImage(img,(W-w)/2,(H-h)/2,w,h);
      sample=cv;
      repaints.forEach(paint=>paint());
    };
    img.src=url;
  }
  const read=()=>({amount:+strength.value/100,rate:+speed.value/100});
  function sync(){
    if(panel.hidden)return;
    const c=target(),fx=c?.motion;
    $('fxTarget').textContent=mode==='accent'?'Ajoute un effet indépendant au curseur.':
      c?(mediaOf(c)?.name || 'Clip')+' · '+(movements.find(m=>m.id===fx?.id)?.name||'Choisis un mouvement'):
      'Sélectionne une vidéo ou importe une image pour appliquer un mouvement.';
    $('fxControls').hidden=mode!=='motion'||!fx;
    strength.value=(fx?.amount??1)*100;
    speed.value=(fx?.rate??1)*100;
    if(mode==='motion')updateSample(c);
    strength.nextElementSibling.textContent=strength.value+' %';
    speed.nextElementSibling.textContent=(speed.value/100).toLocaleString('fr-FR')+'×';
    grid.querySelectorAll('[data-apply]').forEach(b=>b.setAttribute('aria-pressed',String(mode==='motion'&&b.dataset.apply===fx?.id)));
  }
  function updateLibrary(){
    const images=state.media.filter(m=>m.type==='image'&&!m.pending&&!m.missing);
    library.hidden=!images.length;
    library.replaceChildren(new Option('Image du projet…',''),...images.map(m=>new Option(m.name,m.id)));
  }
  function stop(){
    cancelAnimationFrame(raf);
    restore?.();restore=null;
  }
  function render(){
    stop();
    const options=mode==='motion'?movements:accents;
    const cats=[...new Set(options.map(o=>o.cat))];
    if(!cats.includes(category))category=cats[0];
    panel.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    chips.replaceChildren();
    for(const name of cats){
      const b=document.createElement('button');b.textContent=name;
      b.classList.toggle('active',name===category);
      b.onclick=()=>{category=name;render();};
      chips.append(b);
    }
    const active=chips.querySelector('.active');
    chips.scrollLeft=active.offsetLeft-chips.offsetLeft-30;
    const drawer=panel.closest('.drawer');
    if(grid.getBoundingClientRect().top<chips.getBoundingClientRect().bottom)
      drawer.scrollTop+=grid.getBoundingClientRect().top-chips.getBoundingClientRect().bottom;
    repaints.length=0;
    grid.replaceChildren();
    for(const item of options.filter(m=>m.cat===category)){
      const tile=document.createElement('div');tile.className='text-tile';
      tile.innerHTML='<button class="tpl-card"><canvas width="288" height="180"></canvas><span></span></button><button class="text-demo"><svg><use href="#i-play"/></svg></button>';
      const button=tile.firstElementChild,play=tile.lastElementChild,g=tile.querySelector('canvas').getContext('2d');
      button.dataset.apply=item.id;button.querySelector('span').textContent=item.name;
      play.setAttribute('aria-label','Prévisualiser '+item.name);
      function paint(t){
        g.fillStyle='#141424';g.fillRect(0,0,W,H);
        if(item.accent){
          drawAccent(g,{style:item.style,in:0,x:0,y:0,scale:1,opacity:1},t,W,H);
        }else{
          const pose=motionPose({...item,...read()},t,2.4);
          g.save();g.translate(W*(.5+pose.dx),H*(.5+pose.dy));g.rotate(pose.rot*Math.PI/180);
          g.scale(pose.scale,pose.scale);g.globalAlpha=pose.alpha;g.drawImage(sample,-W/2,-H/2);g.restore();
        }
      }
      const still=()=>paint(item.accent ? .91 : .45);
      function demo(){
        stop();
        restore=still;
        const start=performance.now();
        function frame(now){
          const t=(now-start)/1000;
          if(t>2.4||panel.hidden||!tile.isConnected)return stop();
          paint(Math.max(0,t));raf=requestAnimationFrame(frame);
        }
        raf=requestAnimationFrame(frame);
      }
      play.onclick=demo;
      button.onpointerenter=e=>{if(e.pointerType==='mouse'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)demo();};
      button.onpointerleave=()=>{if(restore===still)stop();};
      button.onclick=()=>{
        stop();
        if(item.accent){
          player.pause();addText(item.name,item.style,structuredClone(item.clip));edit();return;
        }
        const c=target();
        if(!c){demo();toast('Sélectionne une vidéo ou une photo sur la timeline.');return;}
        player.pause();
        if(c.motion?.id!==item.id){
          checkpoint();c.motion={id:item.id,...read()};emit();
        }
        replay(c);
      };
      grid.append(tile);still();
      if(!item.accent)repaints.push(still);
    }
    sync();
  }
  function replay(c){
    player.playRange(c.start,Math.min(clipEnd(c)-.001,c.start+6));
  }
  $('fxReplay').onclick=()=>{const c=target();if(c)replay(c);};
  $('fxClear').onclick=()=>{
    const c=target();if(!c?.motion)return;
    player.pause();checkpoint();delete c.motion;emit();
  };
  for(const range of [strength,speed]){
    let changing;
    range.oninput=()=>{
      const c=target();if(!c?.motion)return;
      if(changing!==c){player.pause();checkpoint();changing=c;}
      c.motion={...c.motion,...read()};sync();player.refresh();
    };
    range.onchange=()=>{if(changing){changing=null;emit();repaints.forEach(paint=>paint());}};
  }
  $('fxMode').onclick=e=>{const b=e.target.closest('[data-mode]');if(!b)return;mode=b.dataset.mode;render();};
  function insert(ids,at){
    if(!ids.length)return;
    player.pause();
    const clips=placePhotos(ids,at,$('fxOverlay').checked);
    if(!clips)return;
    mode='motion';category='Photo';render();
    toast(clips.length===1?'Image ajoutée au curseur':clips.length+' images ajoutées dans l’ordre');
  }
  library.onchange=()=>{if(library.value)insert([library.value],state.time);library.value='';};
  async function load(files){
    if(working)return;
    player.pause();
    const at=state.time,project=projectId(),btn=$('fxImport');
    working=btn.disabled=true;btn.setAttribute('aria-busy','true');
    try{
      const ids=files?await importFiles(files):await importNative(start=>nativePick(start,true));
      if(project!==projectId())return;
      if(files?.length && !ids.length)toast('Aucune image lisible. Essaie un PNG ou un JPEG.','error');
      insert(ids,at);
    }catch{toast('Import des images impossible.','error');}
    finally{working=btn.disabled=false;btn.removeAttribute('aria-busy');}
  }
  $('fxImport').onclick=()=>{player.pause();if(hasNativeImport)load();else $('fxFiles').click();};
  $('fxFiles').onchange=e=>{const files=[...e.target.files].filter(f=>f.type.startsWith('image/'));e.target.value='';if(files.length)load(files);};
  onChange(what=>{
    if(panel.hidden||what==='transport'||what==='proxy')return;
    if(what==='media'||what==='all'||what==='remove')updateLibrary();
    sync();
  });
  return {open(){
    fallback??=landscape();
    sample??=fallback;
    const c=target(),m=movements.find(v=>v.id===c?.motion?.id);
    if(c){mode='motion';if(m)category=m.cat;}
    $('fxOverlay').checked=state.clips.some(c=>['image','video'].includes(clipType(c))&&c.start<=state.time&&state.time<clipEnd(c));
    updateLibrary();render();
  }};
}
