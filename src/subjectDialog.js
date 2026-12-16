import {state,mediaOf,clipEnd,checkpoint,emit} from './state.js';
import {pause,canvasSize,playRange} from './player.js';
import {trackSelection,selectionFrame} from './quality.js';
import {subjectBox,followSubject} from './subject.js';
import {toast} from './ui.js';

export async function selectSubject(clip){
  if(clip.frame)return toast('Choisis une vidéo hors modèle.');
  pause();
  const m=mediaOf(clip),ratio=m.width/m.height;
  const position=state.time>=clip.start&&state.time<clipEnd(clip)?state.time:clip.start;
  const start=clip.in+(position-clip.start)*clip.speed,end=clip.out;
  const modal=document.createElement('dialog');
  modal.className='subject-dialog';
  modal.innerHTML=`<h3>Suivre un sujet</h3>
    <p>Touche le sujet ou trace un cadre autour de lui. Le suivi recadre la vidéo et crée des images clés à partir de cette image.</p>
    <div hidden><canvas></canvas><i hidden></i></div>
    <label>Zoom <input type="range" min="100" max="250" value="135"><output>135 %</output></label>
    <p role="status">Préparation de l’image…</p>
    <footer><button>Annuler</button><button class="btn-primary" disabled>Lancer le suivi</button></footer>`;
  document.body.append(modal);
  const find=s=>modal.querySelector(s);
  const canvas=find('canvas'),rect=find('i'),zoom=find('input'),status=find('[role=status]'),run=find('.btn-primary');
  const controller=new AbortController();
  const {signal}=controller;
  modal.onclose=()=>{controller.abort();modal.remove();};
  find('button').onclick=()=>modal.close();
  zoom.oninput=()=>find('output').value=zoom.value+' %';
  modal.showModal();
  try{await selectionFrame(m,start,canvas);}
  catch{status.textContent='Image indisponible. Sélectionne une autre image.';return;}
  if(!modal.open)return;
  find('div').hidden=false;
  status.textContent='Sélectionne une zone contrastée.';
  let box,anchor,next;
  function point(e){
    const r=canvas.getBoundingClientRect();
    return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
  }
  function draw(e){
    if(!anchor)return;
    box=subjectBox(anchor,point(e),ratio);
    rect.hidden=false;
    ['left','top','width','height'].forEach((key,i)=>rect.style[key]=box[i]*100+'%');
    run.disabled=false;
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);anchor=point(e);draw(e);};
  canvas.onpointermove=draw;
  canvas.onpointerup=canvas.onpointercancel=()=>{anchor=null;};
  run.onclick=async()=>{
    if(next){
      if(!state.clips.includes(clip)||mediaOf(clip)!==m){modal.close();return;}
      checkpoint();
      Object.assign(clip,{fit:next.fit,keys:next.keys,tracking:next.tracking});
      modal.close();emit();playRange(position,clipEnd(clip));return;
    }
    run.disabled=true;zoom.disabled=true;canvas.style.pointerEvents='none';
    try{
      const progress=p=>status.textContent='Suivi du sujet · '+Math.round(p*100)+' %';
      progress(0);
      const rows=await trackSelection(m,start,end,box,progress,signal);
      if(!modal.open)return;
      const [w,h]=canvasSize(state.aspect,1000);
      next=followSubject(clip,m,w/h,rows,Number(zoom.value)/100);
      const last=rows.at(-1)[0];
      status.textContent=last<end-.15?'Sujet perdu après '+((last-start)/clip.speed).toFixed(1)+' s. Le dernier cadrage sera conservé.':'Suivi terminé · '+next.keys.length+' images clés';
      run.textContent='Appliquer et lire';
    }catch(error){
      if(signal.aborted)return;
      status.textContent=error.message;
      zoom.disabled=false;canvas.style.pointerEvents='';
    }finally{run.disabled=false;}
  };
}
