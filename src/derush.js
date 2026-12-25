import { state, mediaOf, clipDuration, clipLabel, replaceWithRanges, syncedSound } from './state.js';
import { toast } from './ui.js';
import { speechSamples } from './audio.js';
import { nativeExtractAudio, mediaFilePath } from './native.js';
import { planCuts, keptRanges, presets } from './derushPlan.js';
import './derush.css';

const controls = [
  ['sensitivity','Sensibilité à la voix',0,100,1,'%'],
  ['pause','Pause minimale',150,2000,10,'ms'],
  ['before','Avant la voix',0,450,10,'ms'],
  ['after','Après la voix',0,600,10,'ms'],
];
const clock = n => {
  const ticks = Math.round(n*100);
  return Math.floor(ticks/6000)+':'+((ticks%6000)/100).toFixed(2).padStart(5,'0').replace('.',',');
};
const seconds = n => n.toFixed(2).replace('.',',')+' s';

function drawMap(canvas, scores, clip, cuts) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,900,104);
  ctx.fillStyle = '#ff817342';
  const x = t => (t-clip.in)*900/(clip.out-clip.in);
  for (const [a,b] of cuts) ctx.fillRect(x(a),0,Math.max(1,x(b)-x(a)),104);
  ctx.fillStyle = '#ffda58';
  for(let i=0;i<225;i++) {
    let v=0;
    for(let j=Math.floor(i*scores.length/225); j<(i+1)*scores.length/225; j++) v=Math.max(v,scores[j]);
    ctx.fillRect(i*4,50-44*v,2,4+88*v);
  }
}

/** Probabilité de parole par fenêtre de 32 ms, sans ouvrir la fenêtre du dérush (montage automatique). */
export function detectSpeech(mono) {
  const model = new URL(import.meta.env.BASE_URL+'vad/silero.onnx',document.baseURI).href;
  const worker = new Worker(new URL('./derush-worker.js', import.meta.url),{type:'module'});
  return new Promise((resolve,reject)=>{
    worker.onerror=()=>reject(Error('Détecteur vocal indisponible'));
    worker.onmessage=({data})=>{
      if(data.ready) worker.postMessage({mono,model},[mono.buffer]);
      else if(data.error) reject(Error('Détection de la voix impossible'));
      else if(data.scores) resolve(data.scores);
    };
  }).finally(()=>worker.terminate());
}

export function showDerush(c, onApply) {
  if (document.querySelector('.derush')) return;
  const media = mediaOf(c);
  if (!media || media.hasAudio === false) return toast('Ce clip ne contient pas de son.');
  if (c.linkId) return toast('Délie le modèle avant le dérush.');
  const d = document.createElement('dialog');
  d.className = 'derush';
  d.setAttribute('aria-labelledby','dr-title');
  d.innerHTML = `
    <header><div><h2 id="dr-title">Dérush automatique</h2><small></small></div>
      <button data-close aria-label="Fermer">×</button></header>
    <div class="dr-scroll">
      <div class="dr-status" role="status">Préparation du son…</div>
      <progress max="100"></progress>
      <section hidden>
        <div class="dr-summary"></div>
        <div class="dr-map"><canvas width="900" height="104" aria-label="Probabilité de parole"></canvas><i hidden></i></div>
        <div class="dr-key"><span>● Voix</span><span>■ À retirer</span><button data-play>▶ Écouter le résultat</button></div>
        <div class="dr-modes">${Object.keys(presets).map(k=>'<button data-mode="'+k+'">'+k+'</button>').join('')}</div>
        <details><summary>Réglages fins</summary>
          ${controls.map(([k,label,min,max,step])=>`<label>${label}<output></output>
            <input class="slider" type="range" min="${min}" max="${max}" step="${step}" name="${k}"></label>`).join('')}
          <p>Augmente la sensibilité pour garder les voix faibles, ou la pause minimale pour conserver les respirations.</p>
        </details>
        <details class="dr-review"><summary></summary><div></div></details>
        <label class="dr-captions"><input type="checkbox"> Recaler aussi les sous-titres</label>
      </section>
      <p class="dr-hint">Analyse sur cet appareil. Le fichier d’origine est conservé.</p>
    </div>
    <footer><button data-close>Annuler</button><button data-apply disabled>Appliquer</button></footer>`;
  const q = sel => d.querySelector(sel);
  const review=q('.dr-review'), apply=q('[data-apply]'), play=q('[data-play]');
  const status=q('.dr-status'), progress=q('progress'), cursor=q('.dr-map i');
  q('header small').textContent = clipLabel(c);
  q('.dr-captions').hidden = !state.clips.some(s=>s.caption);
  q('.dr-captions input').checked = !q('.dr-captions').hidden && media.type==='video' && !c.audioOnly;
  document.body.append(d);
  d.showModal();
  d.onkeydown = e=>e.stopPropagation();
  let worker, mono, scores, cuts=[], ranges=[], removed=0, settings, ctx, raf, generation=0;
  const playing = new Set();
  const preserved = new Set();
  const relative = t => (t-c.in)/c.speed;
  function stop() {
    cancelAnimationFrame(raf);
    generation++;
    for (const node of playing) { node.onended=null; node.stop(); }
    playing.clear();
    cursor.hidden=true;
    play.textContent='▶ Écouter le résultat';
  }
  d.onclose=()=>{
    stop();
    worker?.terminate();
    ctx?.close();
    d.remove();
  };
  // Programmer le raccord suivant à l'avance pour ne pas entendre la latence de onended.
  async function audition(parts) {
    stop();
    const request=generation;
    try {
      ctx ??= new AudioContext();
      await ctx.resume();
      if(!d.open || request!==generation) return;
      play.textContent='■ Arrêter';
      let index=0, time=ctx.currentTime+.035;
      const positions=[];
      function next() {
        if(!d.open || request!==generation) return;
        if(index===parts.length) {
          if(!playing.size) stop();
          return;
        }
        const [a,b]=parts[index++];
        const from=Math.round((a-c.in)*16000);
        const samples=mono.subarray(from,Math.round((b-c.in)*16000));
        if(!samples.length) return stop();
        const buf=ctx.createBuffer(1,samples.length,16000);
        buf.copyToChannel(samples,0);
        const node=ctx.createBufferSource();
        node.buffer=buf;
        node.playbackRate.value=c.speed;
        node.connect(ctx.destination);
        playing.add(node);
        positions.push({start:time,at:relative(a)});
        node.onended=()=>{playing.delete(node);next();};
        node.start(time);
        time+=buf.duration/c.speed;
      }
      next();
      next();
      cursor.hidden=false;
      function tick(){
        while(positions.length>1 && ctx.currentTime>=positions[1].start) positions.shift();
        const {at,start}=positions[0];
        cursor.style.left=Math.min(100,(at+Math.max(0,ctx.currentTime-start))/clipDuration(c)*100)+'%';
        raf=requestAnimationFrame(tick);
      }
      tick();
    } catch {stop();toast('Écoute indisponible sur cet appareil.');}
  }
  function update() {
    stop();
    const selected=cuts.filter((_,i)=>!preserved.has(i));
    ranges=keptRanges(c,selected);
    removed=selected.reduce((sum,[a,b])=>sum+(b-a)/c.speed,0);
    const total=clipDuration(c);
    q('.dr-summary').innerHTML='<span>'+clock(total)+' → <b>'+clock(total-removed)+'</b></span><strong>− '+seconds(removed)+'</strong>';
    drawMap(q('canvas'),scores,c,selected);
    review.hidden=!cuts.length;
    review.querySelector('summary').textContent='Passages à retirer · '+ selected.length+' / '+cuts.length;
    apply.disabled=!selected.length || !ranges.length;
    play.disabled=!ranges.length;
    apply.textContent=selected.length ? 'Appliquer · '+selected.length+' coupe'+(selected.length>1?'s':'') : 'Appliquer';
  }
  function render(mode) {
    d.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    for(const [k,,,,unit] of controls) {
      const field=q('[name='+k+']');
      field.value=settings[k];
      field.previousElementSibling.textContent=settings[k]+' '+unit;
    }
    const proposed=planCuts(scores,c,settings);
    const keep=cuts.filter((_,i)=>preserved.has(i));
    cuts=proposed || [];
    preserved.clear();
    let j=0;
    cuts.forEach(([a,b],i)=>{
      while(j<keep.length && keep[j][1]<=a) j++;
      if(j<keep.length && keep[j][0]<b) preserved.add(i);
    });
    status.hidden=!!cuts.length;
    status.textContent=proposed?'Aucune pause assez longue. Essaie le mode Dynamique.':'Aucune voix repérée. Augmente la sensibilité. Le clip est conservé.';
    review.querySelector('div').innerHTML='';
    if(review.open) renderList();
    update();
  }
  function renderList() {
    review.querySelector('div').innerHTML=cuts.map(([a,b],i)=>
      `<div><label><input data-cut="${i}" type="checkbox" ${preserved.has(i)?'':'checked'}>${clock(relative(a))} · ${seconds((b-a)/c.speed)}</label>
      <button data-hear="${i}" aria-label="Écouter le passage ${i+1}">▶ Écouter</button></div>`).join('');
  }
  review.ontoggle=()=>{if(review.open) renderList();};
  d.oninput=e=>{
    const f=e.target;
    if(f.name) { settings[f.name]=Number(f.value); render(); }
    if(f.hasAttribute('data-cut')) {
      if(f.checked) preserved.delete(+f.dataset.cut); else preserved.add(+f.dataset.cut);
      update();
    }
  };
  d.onclick=e=>{
    const b=e.target.closest('button');
    if(!b) return;
    if(b.hasAttribute('data-close')) return d.close();
    if(b.dataset.mode) {settings={...presets[b.dataset.mode]};render(b.dataset.mode);}
    if(b===play) playing.size ? stop() : audition(ranges);
    if(b.hasAttribute('data-hear')) audition([cuts[+b.dataset.hear]]);
    if(b===apply && !apply.disabled) {
      stop();
      const saved=replaceWithRanges(c,ranges,q('.dr-captions input').checked);
      d.close();
      if(saved>0) {onApply(); toast('Dérush terminé · '+seconds(saved)+' retirées');}
      else toast('Clip modifié. Relance le dérush.');
    }
  };
  function fail(message, error) {
    worker?.terminate();
    if(error) console.warn('Dérush',error);
    progress.hidden=true;
    status.textContent=message;
  }
  async function analyze() {
    let samples;
    if(media.native && media.type==='video') {
      // Ne pas faire transiter la vidéo entière dans la vue web pour détecter la parole.
      try {
        const audio=await nativeExtractAudio(await mediaFilePath(media.file));
        if(audio && d.open) samples=await speechSamples({id:media.id+'-speech',type:'audio',url:audio.url},c.in,c.out);
      } catch (e) {console.warn('Extraction audio',e);}
    }
    if(!d.open) return;
    if(!samples) samples=await speechSamples(media,c.in,c.out);
    if(!d.open) return;
    if(!samples?.length) return fail('Impossible de lire la piste son complète. Vérifie le média.');
    status.textContent='Détection de la voix…';
    const model=new URL(import.meta.env.BASE_URL+'vad/silero.onnx',document.baseURI).href;
    const error='Détecteur vocal indisponible. Aucune coupe effectuée.';
    function advance(pct) {
      progress.value=pct;
      status.textContent='Détection de la voix · '+pct+' %';
    }
    function complete(data) {
      if(!d.open) return;
      worker?.terminate();
      ({mono,scores}=data);
      progress.hidden=true;
      q('section').hidden=false;
      q('.dr-hint').textContent='Les clips suivants de cette piste avancent. '+(syncedSound(c)?'Le son séparé suit la vidéo. ':'')+'Les autres pistes restent en place. Tu peux annuler en une fois.';
      settings={...presets.Auto};
      render('Auto');
    }
    // Certaines vues web refusent de lancer un Worker depuis un schéma local.
    // Dans ce cas seulement, rendre la main à l'interface toutes les 10 ms.
    async function fallback(input) {
      worker?.terminate();
      if (!d.open) return;
      if (!input.length) return fail(error);
      try {
        const {analyzeVoice}=await import('./derushEngine.js');
        if (d.open) complete({mono:input,scores:await analyzeVoice(input,model,advance,()=>d.open)});
      } catch (e) { if(d.open) fail(error,e); }
    }
    try { worker=new Worker(new URL('./derush-worker.js', import.meta.url),{type:'module'}); }
    catch { return fallback(samples); }
    worker.onerror=()=>fallback(samples);
    worker.onmessage=({data})=>{
      if(!d.open) return;
      if(data.ready) worker.postMessage({mono:samples,model},[samples.buffer]);
      else if(data.error) fallback(data.mono);
      else if(data.scores) complete(data);
      else advance(data.pct);
    };
  }
  analyze().catch(e=>fail('Analyse impossible. Aucune coupe effectuée.',e));
}
