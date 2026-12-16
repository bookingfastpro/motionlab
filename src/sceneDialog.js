import {defaultDamping,subjectSize} from './sceneDamping.js';
import {state,mediaOf,clipType,clipEnd,selectedClip,addText,checkpoint,emit} from './state.js';
import {pause,canvasSize,playRange} from './player.js';
import {trackSelection,selectionFrame} from './quality.js';
import {subjectBox} from './subject.js';
import {sceneTitle,sceneStyles,sceneTiming} from './sceneTitle.js';
import {drawText} from './text.js';
import {toast} from './ui.js';

export async function sceneDialog(existing=null){
  const usable=c=>c&&!c.frame&&!c.linkId&&clipType(c)==='video';
  const c=existing?state.clips.find(a=>a.id===existing.sceneSource&&usable(a)):usable(selectedClip())?selectedClip():state.clips.find(a=>usable(a)&&a.start<=state.time&&state.time<clipEnd(a));
  if(!c)return toast('Sélectionne une vidéo hors modèle ou place le curseur dessus.');
  if(existing&&(existing.start<c.start||existing.start>=clipEnd(c)))return toast('Replace le titre au-dessus de son plan d’origine.');
  pause();
  const m=mediaOf(c),position=existing?existing.start:state.time>=c.start&&state.time<clipEnd(c)?state.time:c.start;
  const {at,overlap}=sceneTiming(state,c,position);
  const start=c.in+(at-c.start)*c.speed;
  const limit=existing?Math.min(clipEnd(existing),clipEnd(c)):clipEnd(c);
  const end=c.in+(sceneTiming(state,c,limit).at-c.start)*c.speed;
  if(limit-position<.15)return toast('Place le curseur un peu plus tôt dans la vidéo.');
  const modal=document.createElement('dialog');
  modal.className='subject-dialog scene-dialog';
  modal.innerHTML=`<h3>Texte avec suivi</h3>
    <p>Encadre un détail contrasté. Pour conserver la largeur relative du texte, vise les deux extrémités du sujet avec les repères ① et ②. Ajuste ensuite « Suivi de la taille » dans Texte.</p>
    <section>
      <article><div><canvas aria-label="Choisir les repères sur la vidéo"></canvas><i hidden></i><i hidden></i></div>
        <nav><button data-point="0" aria-pressed="true">① Position</button><button data-point="1" disabled>② Direction</button><button data-reset>Effacer</button></nav>
      </article>
      <aside><input type="text" maxlength="160" placeholder="Ton texte" aria-label="Texte à suivre">
        <nav class="scene-styles"></nav>
        ${[['size','Taille',20,200,''],['tilt','Inclinaison',0,78,'°'],['angle','Rotation',-180,180,'°'],['x','Horizontal',-60,60,'%'],['y','Vertical',-60,60,'%'],['smooth','Stabilité',0,100,'%']].map(([key,title,min,max,unit])=>
          `<label>${title}<input type="range" name="${key}" min="${min}" max="${max}" data-unit="${unit}"><output></output></label>`).join('')}
      </aside>
    </section>
    <p role="status">Préparation de l’image…</p>
    <footer><button data-cancel>Annuler</button><button class="btn-primary" disabled>Analyser le mouvement</button></footer>`;
  document.body.append(modal);
  const el=s=>modal.querySelector(s),canvas=el('canvas'),source=document.createElement('canvas');
  const g=canvas.getContext('2d'),text=el('input'),status=el('[role=status]'),run=el('.btn-primary');
  const points=[...modal.querySelectorAll('[data-point]')],rects=[...modal.querySelectorAll('i')];
  const ranges=[...modal.querySelectorAll('input[type=range]')],controller=new AbortController();
  const [W,H]=canvasSize(state.aspect,1000);
  let preset,boxes=[],paths,point=0,anchor,busy=false,ready=false;
  const config=()=>({preset:preset.id,text:text.value,...Object.fromEntries(ranges.map(a=>[a.name,+a.value]))});
  const result=()=>sceneTitle(c,m,W/H,paths[0],paths[1],{...config(),overlap,end});
  function paint(){
    if(!ready)return;
    g.drawImage(source,0,0);
    run.disabled=busy||!boxes[0];
    run.textContent=paths?(existing?'Remplacer le suivi':'Ajouter et lire'):'Analyser le mouvement';
    points[1].disabled=!boxes[0];
    points.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===point)));
    rects.forEach((r,i)=>{
      r.hidden=!boxes[i];
      if(boxes[i])['left','top','width','height'].forEach((k,j)=>r.style[k]=boxes[i][j]*100+'%');
    });
    if(!boxes.length)return;
    if(paths)for(const path of paths){
      g.beginPath();for(const [,x,y] of path)g.lineTo(x*canvas.width,y*canvas.height);
      g.strokeStyle='#ffda65ac';g.lineWidth=2;g.stroke();
    }
    const ratio=m.width/m.height;
    const fake=boxes.map(([x,y,w,h])=>[0,.1,.2].map(t=>[t,x+w/2,y+h/2]));
    try{
      const a=sceneTitle({start:0,in:0,out:.2,speed:1},m,ratio,fake[0],fake[1],config());
      if(existing)a.style=existing.style;
      const v=a.clip.keys[0],x=(v.x+.5)*canvas.width,y=(v.y+.5)*canvas.height;
      g.save();
      try{
        g.translate(x,y);g.rotate(v.rot*Math.PI/180);g.translate(-x,-y);
        drawText(g,{...v,style:a.style,text:a.text,in:0},0,canvas.width,canvas.height);
      }finally{g.restore();}
    }catch(e){status.textContent=e.message;run.disabled=true;}
  }
  function choose(a){
    preset=a;
    text.placeholder=a.text;
    for(const b of el('.scene-styles').children)b.setAttribute('aria-pressed',String(b.dataset.id===a.id));
    const defaults={y:a.y,tilt:a.tilt,size:a.style.size};
    for(const r of ranges)if(r.name in defaults)r.value=defaults[r.name];
    refresh();
  }
  function refresh(){
    for(const r of ranges)r.nextElementSibling.value=r.value+r.dataset.unit;
    paint();
  }
  for(const a of sceneStyles){
    const b=document.createElement('button');b.textContent=a.name;b.dataset.id=a.id;
    b.onclick=()=>choose(a);el('.scene-styles').append(b);
  }
  text.oninput=refresh;
  for(const r of ranges){r.value=r.name==='smooth'?defaultDamping:0;r.oninput=refresh;}
  choose(sceneStyles[0]);
  if(existing){
    el('h3').textContent='Refaire le suivi du titre';
    text.value=existing.text;text.readOnly=true;
    el('.scene-styles').style.display='none';
    for(const r of ranges){
      if(['tilt','size'].includes(r.name))r.parentElement.style.display='none';
      r.value=r.name==='smooth'?(existing.sceneDamping??defaultDamping):(existing.sceneSetup?.[r.name]??0);
    }
    boxes=existing.sceneSetup?.boxes?.map(b=>b.slice())||[];
    refresh();
  }
  modal.onclose=()=>{controller.abort();modal.remove();};
  el('[data-cancel]').onclick=()=>modal.close();
  el('[data-reset]').onclick=()=>{if(!busy){boxes=[];paths=null;point=0;status.textContent='Choisis le premier repère.';paint();}};
  points.forEach((b,i)=>b.onclick=()=>{if(!busy){point=i;paint();}});
  modal.showModal();
  try{await selectionFrame(m,start,source);}catch{status.textContent='Image indisponible. Essaie une autre position.';return;}
  if(!modal.open)return;
  canvas.width=source.width;canvas.height=source.height;ready=true;paint();
  status.textContent='Suivi à partir du curseur, jusqu’à la fin du plan ou la perte du repère.';
  function xy(e){
    const r=canvas.getBoundingClientRect();
    return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
  }
  function draw(e){
    if(!anchor||busy)return;
    paths=null;boxes[point]=subjectBox(anchor,xy(e),m.width/m.height);
    status.textContent=boxes.length===2?'Deux repères · position et angle':'Un repère · position';
    paint();
  }
  canvas.onpointerdown=e=>{if(!busy&&e.isPrimary){canvas.setPointerCapture(e.pointerId);anchor=xy(e);draw(e);}};
  canvas.onpointermove=draw;
  canvas.onpointerup=canvas.onpointercancel=()=>{anchor=null;};
  run.onclick=async()=>{
    if(busy)return;
    if(paths){
      if(!state.clips.includes(c)||mediaOf(c)!==m){modal.close();return;}
      const a=result();
      const sceneSetup={...config(),boxes};
      a.clip.sceneLocked=boxes.length===1;
      a.clip.sceneSizeGain=existing?subjectSize(existing):100;
      a.clip.sceneZoom=a.clip.sceneSizeGain>0;
      if(existing){
        if(!state.clips.includes(existing)){modal.close();return;}
        checkpoint();
        existing.keys=a.clip.keys.map(k=>({...k,t:existing.in+k.t*existing.speed}));
        existing.out=existing.in+Math.min(limit-position,a.clip.out)*existing.speed;
        existing.sceneSetup=sceneSetup;
        existing.sceneLocked=a.clip.sceneLocked;
        existing.sceneSizeGain=a.clip.sceneSizeGain;
        existing.sceneZoom=a.clip.sceneZoom;
        existing.sceneOrigin=a.clip.sceneOrigin;
        existing.sceneDamping=a.clip.sceneDamping;
        existing.sceneAspect=a.clip.sceneAspect;
        state.time=position;emit();
      }else{
        state.time=position;
        addText(a.text,a.style,{...a.clip,sceneSetup});
      }
      modal.close();
      window.dispatchEvent(new CustomEvent('studio:tool',{detail:'props'}));
      playRange(position,position+a.clip.out);return;
    }
    busy=true;run.disabled=true;anchor=null;
    try{
      const progress=p=>status.textContent='Analyse du mouvement · '+Math.round(p*100)+' %';
      progress(0);
      paths=await trackSelection(m,start,end,boxes,progress,controller.signal);
      if(!modal.open)return;
      const a=result(),lost=position+a.clip.out<limit-.001;
      status.textContent=(lost?'Repère perdu. Titre limité à ':'Trajectoire prête · ')+a.clip.out.toFixed(2)+' s · '+a.clip.keys.length+' images clés';
    }catch(e){paths=null;status.textContent=e.message;}
    finally{busy=false;paint();}
  };
}
