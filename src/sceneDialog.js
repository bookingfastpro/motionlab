import {state,mediaOf,clipType,clipEnd,selectedClip,addText} from './state.js';
import {pause,canvasSize,playRange} from './player.js';
import {trackSelection,selectionFrame} from './quality.js';
import {subjectBox} from './subject.js';
import {sceneTitle,sceneStyles} from './sceneTitle.js';
import {drawText} from './text.js';
import {toast} from './ui.js';

export async function sceneDialog(){
  const usable=c=>c&&!c.frame&&!c.linkId&&clipType(c)==='video';
  const c=usable(selectedClip())?selectedClip():state.clips.find(a=>usable(a)&&a.start<=state.time&&state.time<clipEnd(a));
  if(!c)return toast('Sélectionne une vidéo hors modèle ou place le curseur dessus.');
  pause();
  const m=mediaOf(c),position=state.time>=c.start&&state.time<clipEnd(c)?state.time:c.start;
  const start=c.in+(position-c.start)*c.speed;
  if(clipEnd(c)-position<.15)return toast('Place le curseur un peu plus tôt dans la vidéo.');
  const modal=document.createElement('dialog');
  modal.className='subject-dialog scene-dialog';
  modal.innerHTML=`<h3>Texte avec suivi</h3>
    <p>Encadre un détail contrasté. Avec deux repères, vise deux points du même plan, de gauche à droite. Le titre suit leur milieu, leur angle et leur écart.</p>
    <section>
      <article><div><canvas aria-label="Choisir les repères sur la vidéo"></canvas><i hidden></i><i hidden></i></div>
        <nav><button data-point="0" aria-pressed="true">① Position</button><button data-point="1" disabled>② Direction</button><button data-reset>Effacer</button></nav>
      </article>
      <aside><input type="text" maxlength="160" placeholder="Ton texte" aria-label="Texte à suivre">
        <nav class="scene-styles"></nav>
        ${[['size','Taille',20,200,''],['tilt','Inclinaison',0,78,'°'],['angle','Rotation',-180,180,'°'],['x','Horizontal',-60,60,'%'],['y','Vertical',-60,60,'%'],['smooth','Lissage',0,100,'%']].map(([key,title,min,max,unit])=>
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
  const result=()=>sceneTitle(c,m,W/H,paths[0],paths[1],config());
  function paint(){
    if(!ready)return;
    g.drawImage(source,0,0);
    run.disabled=busy||!boxes[0];
    run.textContent=paths?'Ajouter et lire':'Analyser le mouvement';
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
  for(const r of ranges){r.value=r.name==='smooth'?45:0;r.oninput=refresh;}
  choose(sceneStyles[0]);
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
    status.textContent=boxes.length===2?'Deux repères · position, angle et zoom':'Un repère · position';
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
      state.time=position;
      addText(a.text,a.style,a.clip);
      modal.close();
      window.dispatchEvent(new CustomEvent('studio:tool',{detail:'props'}));
      playRange(position,position+a.clip.out);return;
    }
    busy=true;run.disabled=true;anchor=null;
    try{
      const progress=p=>status.textContent='Analyse du mouvement · '+Math.round(p*100)+' %';
      progress(0);
      paths=await trackSelection(m,start,c.out,boxes,progress,controller.signal);
      if(!modal.open)return;
      const a=result(),lost=position+a.clip.out<clipEnd(c)-.001;
      status.textContent=(lost?'Repère perdu. Titre limité à ':'Trajectoire prête · ')+a.clip.out.toFixed(2)+' s · '+a.clip.keys.length+' images clés';
    }catch(e){paths=null;status.textContent=e.message;}
    finally{busy=false;paint();}
  };
}
