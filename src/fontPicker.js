import {FONTS,fontGroups,fontSpec,normalizeFont} from './fontLibrary.js';
import './fontPicker.css';

const key='ml.favoriteFonts';
const sort=list=>[...list].sort((a,b)=>a.localeCompare(b,'fr'));
function readStars(){
  try{return new Set(JSON.parse(localStorage.getItem(key)||'[]').filter(f=>FONTS.includes(f)));}
  catch{return new Set();}
}
export function chooseFont(clip,field,current,apply){
  const stars=readStars(),dialog=document.createElement('dialog');
  const style=clip.style.element?{}:clip.style;
  const phrase=(field==='detailFont'?(clip.style.subtitle||clip.style.rows?.[0]?.time):clip.text)||'Écrire en beauté';
  dialog.className='font-browser';
  dialog.setAttribute('aria-label','Bibliothèque de polices');
  dialog.innerHTML=`
    <header><h2>Polices <small></small></h2><button aria-label="Fermer les polices" autofocus>×</button></header>
    <div class="font-tools">
      <input type="search" placeholder="Rechercher une police" aria-label="Rechercher une police" autocomplete="off">
      <select aria-label="Style de police"></select>
    </div>
    <div class="font-results"></div>`;
  const search=dialog.querySelector('input'),group=dialog.querySelector('select');
  const list=dialog.querySelector('.font-results');
  for(const cat of ['Tous les styles','★ Favoris',...fontGroups.keys()])group.add(new Option(cat,cat));
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      const label=entry.target;
      observer.unobserve(label);
      label.style.font=fontSpec(label.dataset.family,style,23)+', sans-serif';
    }
  },{root:list,rootMargin:'140px'});
  const render=()=>{
    observer.disconnect();
    const q=normalizeFont(search.value);
    const pool=group.selectedIndex===1?stars:fontGroups.get(group.value)||FONTS;
    const matches=sort(pool).filter(f=>normalizeFont(f).includes(q));
    dialog.querySelector('small').textContent=matches.length;
    const grid=document.createDocumentFragment();
    for(const f of matches){
      const row=document.createElement('div');
      row.className='font-option';
      row.classList.toggle('chosen',f===current);
      const pick=document.createElement('button');
      pick.className='font-pick';
      pick.setAttribute('aria-label','Utiliser '+f);
      pick.setAttribute('aria-pressed',String(f===current));
      const title=document.createElement('small'),sample=document.createElement('span');
      title.textContent=f;
      sample.dataset.family=f;
      sample.textContent=phrase.replace(/\s+/g,' ').slice(0,90);
      pick.append(title,sample);
      observer.observe(sample);
      const star=document.createElement('button');
      star.className='font-star';
      function update(){
        const saved=stars.has(f);
        star.setAttribute('aria-label',saved?'Retirer '+f+' des favoris':'Ajouter '+f+' aux favoris');
        star.setAttribute('aria-pressed',String(saved));
        star.textContent=saved?'★':'☆';
      }
      update();
      star.onclick=()=>{
        if(stars.has(f))stars.delete(f);else stars.add(f);
        try{localStorage.setItem(key,JSON.stringify([...stars]));}catch{}
        if(group.selectedIndex===1)render();else update();
      };
      pick.onclick=async()=>{
        if(dialog.hasAttribute('aria-busy'))return;
        dialog.setAttribute('aria-busy','true');
        try{await document.fonts.load(fontSpec(f,style));}
        catch{dialog.removeAttribute('aria-busy');title.textContent=f+' · Chargement impossible';return;}
        if(!dialog.open)return;
        dialog.close();
        if(current!==f)apply(f);
      };
      row.append(pick,star);
      grid.append(row);
    }
    if(!matches.length){
      const empty=document.createElement('p');
      empty.textContent=group.selectedIndex===1&&!stars.size?'Touche ☆ sur une police pour la retrouver ici.':'Aucune police trouvée.';
      grid.append(empty);
    }
    list.replaceChildren(grid);list.scrollTop=0;
  };
  search.oninput=render;group.onchange=render;
  dialog.querySelector('header button').onclick=()=>dialog.close();
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  };
  dialog.onclose=()=>{observer.disconnect();dialog.remove();};
  document.body.append(dialog);dialog.showModal();render();
  list.querySelector('.chosen')?.scrollIntoView({block:'center'});
}
