// Habillages de chapitre. Les identifiants sont enregistrés avec le projet.
const agendas = [
 ['index','Sommaire studio','Archivo Black','ff6289','101018','SOMMAIRE'],
 ['rail','Fil du voyage','Oswald','68e2df','092632','ITINÉRAIRE'],
 ['cards','Billets','Space Grotesk','ffb36c','221632','AU PROGRAMME'],
 ['classic','Édition papier','Playfair Display','9d3d22','fff4de','Les chapitres'],
 ['grid','Mosaïque','Unbounded','afff62','171b27','SÉLECTION'],
 ['dots','Constellation','Poppins','b9a2ff','181036','Les étapes'],
 ['broadcast','Antenne','Anton','ff474b','11121c','LE SOMMAIRE'],
 ['terminal','Terminal','Space Mono','64ffbd','071c1d','INDEX_01'],
 ['strip','Découpes','Bebas Neue','fdd94f','141416','DANS CET ÉPISODE'],
 ['under','Carnet','Caveat','175cae','fffaf1','Au fil du jour'],
 ['route','Escale','Montserrat','fa8049','142437','ESCALES'],
 ['tab','Dossiers','Onest','91bdff','111f36','DOSSIERS'],
 ['minimal','Galerie','Cinzel','f6cf83','211c18','SOMMAIRE'],
 ['neon','Nuit électrique','Orbitron','ff71e2','180d23','TIMELINE'],
 ['score','Classement','Bungee','29e3ff','080e24','TOP MOMENTS'],
 ['poster','Affiche','Bowlby One','fa512d','fff1cc','À VOIR'],
 ['pills','Pastilles','Fredoka','ffb6db','241337','Les essentiels'],
 ['film','Pellicule','DM Serif Display','fdc86b','201f21','Séquences'],
 ['ledger','Registre','Syne','2255ff','f1f5ff','PLAN DU JOUR'],
 ['steps','Escalier','Righteous','ffac63','182320','PAS À PAS']
];
const intros = [
 ['giant','Numéro géant','Archivo Black','ff6187','5','TECHNIQUES','AVANCÉES'],
 ['circle','Cercle orbital','Space Grotesk','69e7ff','02','HORIZON','NOUVEAUX MONDES'],
 ['bar','Trait de lumière','Anton','ffd451','03','LE DÉPART','EN ROUTE'],
 ['ticket','Pass backstage','Bebas Neue','ff8050','04','BACKSTAGE','LES COULISSES'],
 ['block','Bloc chromatique','Unbounded','b1ff5b','01','MOUVEMENT','EN PLEINE VILLE'],
 ['box','Cadre de cinéma','Cinzel','ecc080','VII','ORIGINES','LE PREMIER SOUFFLE'],
 ['slash','Contrechamp','Oswald','ff424e','06','EN ACTION','PLEINE VITESSE'],
 ['ribbon','Ruban','Poppins','bc91ff','09','RENCONTRES','EN TÊTE À TÊTE'],
 ['signal','Fréquence','Orbitron','65ffd4','08','SIGNAL','CONNEXION ÉTABLIE'],
 ['folio','Folio','Playfair Display','ffbe99','II','L’échappée','CARNET DE VOYAGE'],
 ['pen','Manuscrit','Caveat','ffcf54','3','Sur la route','JOUR TROIS'],
 ['stamp','Cachet','Bungee','ff8945','24','LIMITED','ÉDITION SPÉCIALE'],
 ['stack','Écho','Bowlby One','84adff','01','RÉSONANCE','MONTE LE SON'],
 ['dots','Point de départ','Montserrat','f672af','12','MINUIT','LE GRAND SOIR'],
 ['tag','Étiquette','Righteous','6fffdc','4','LE DÉFI','À TOI DE JOUER'],
 ['frame','Objectif','Space Mono','fb5353','02','DANS LE CADRE','PRISE UNIQUE'],
 ['wave','Onde sonore','Syne','ce8aff','03','RYTHME','AU CŒUR DU SON'],
 ['comic','Bande dessinée','Bangers','ffdd3d','7','SURPRISE !','LE RETOUR'],
 ['glass','Verre fumé','Onest','9fe5ff','08','DÉTAILS','SOUS LA SURFACE'],
 ['split','Double exposition','Anton','f75770','01','IMPACT','CHANGER DE CAP'],
 ['vertical','Colonne','Oswald','ffa44c','11','ARCHITECTURE','LIGNES DE FUITE'],
 ['sun','Aube','DM Serif Display','ff9577','I','Le réveil','AVANT LE JOUR'],
 ['label','Générique','Space Grotesk','e1ff52','13','GÉNÉRIQUE','MERCI À TOUS'],
 ['loop','Satellite','Fredoka','ff82c6','4','EN ORBITE','AUTOUR DE NOUS'],
 ['tape','Cassette','Permanent Marker','73ffe2','6','RETOUR','DANS LE TEMPS'],
 ['glow','Néon rose','Monoton','ff81db','9','NIGHT','APRÈS MINUIT'],
 ['fine','Signature','Pacifico','ffe6ac','V','La suite','À TRÈS VITE'],
 ['panel','Panoramique','Abril Fatface','fbd07a','04','L’ailleurs','AU BOUT DU MONDE'],
 ['arcade','Arcade','Press Start 2P','87ff49','3','NIVEAU','PARTIE SUIVANTE'],
 ['end','Dernier acte','Cinzel','e6c48b','X','ÉPILOGUE','UNE AUTRE HISTOIRE']
];
const topics=[
 ['Repérage et préparation','Les essentiels','Mise en pratique','Premiers résultats','Les erreurs à éviter','Techniques avancées','Le bilan','Questions fréquentes','Pour aller plus loin'],
 ['Premières lueurs','Arrivée en ville','Les ruelles du centre','Au bord de l’eau','Dernière escale','Retour de nuit'],
 ['Introduction','Choisir son matériel','Créer sa première scène','Couleurs et lumière','Le montage final','Bonus'],
 ['Le point de départ','Les coulisses','La rencontre','Le défi','Le grand final','Le mot de la fin']
];
const times=['00:00','01:24','03:16','05:40','08:02','11:30','14:09','17:20','21:15'];
export const motions=['Cascade','Balayage','Ouverture','Élan','Décalage','Focus','Alternance','Rideau','Rotation','Flash'];
const base=(element,font,color,i)=>({element,font,color:'#'+color,ink:'#ffffff',panel:'#10111a',panelAlpha:0,animSpeed:1,entry:String(i%10),uppercase:false});
export const editorial=[
 ...agendas.map(([key,name,font,color,bg,text],i)=>{
   const id='agenda-'+key, paper=bg.startsWith('f');
   const labels=topics[i===0?0:1+(i-1)%3];
   const rows=labels.map((title,j)=>({time:times[j],title}));
   return {id,name,key,text,cat:'Sommaires',agenda:true,clip:{out:7},
     style:{...base(id,font,color,i),rows,detailFont:'Space Mono',ink:paper?'#181623':'#ffffff',panel:'#'+bg,panelAlpha:paper?.95:.76,
       uppercase:[0,6,8,14].includes(i),showTimes:true}};
 }),
 ...intros.map(([key,name,font,color,number,text,subtitle],i)=>{
   const id='intro-'+key;
   return {id,name,key,text,cat:'Intros',clip:{out:4},
     style:{...base(id,font,color,i),number,subtitle,showNumber:true,detailFont:['giant','split','vertical','slash'].includes(key)?font:'Onest',
       panelAlpha:['glass','panel','frame','arcade','box','signal'].includes(key)?.74:0}};
 })
];
const index=new Map(editorial.map(e=>[e.id,e]));
export const editorialOf=c=>index.get(c.style?.element);
export const editorialIntro=1.48;
const clamp=n=>Math.min(1,Math.max(0,n)),out=n=>1-(1-clamp(n))**3;
const tau=Math.PI*2;
export function drawEditorial(g,c,local,W,H){
  const item=editorialOf(c),{key,agenda}=item,s=c.style,A=s.color,F=s.ink,B=s.panel;
  const rows=s.rows||[], grid=key==='grid',n=rows.length;
  const width=agenda?620:850, height=agenda?118+(grid?Math.ceil(n/2)*94:n*50):304;
  const k=c.scale*Math.min(W*(agenda?(W>H?.495:.93):.9)/width,H*(agenda?.9:.64)/height,
    H*(agenda?1.14:1.55)/width);
  const x=W*(.5+c.x),y=H*(.5+c.y),t=clamp((local-c.in)*s.animSpeed/editorialIntro);
  const p=out(t*2.7), reveal=out(t*1.35),mode=Number(s.entry);
  const mono=s.detailFont,face=s.font,body='Onest';
  const strong=s.uppercase?str=>str.toLocaleUpperCase('fr'):str=>str;
  const contrast=hex=>parseInt(hex.slice(1,3),16)*.299+parseInt(hex.slice(3,5),16)*.587+parseInt(hex.slice(5),16)*.114>152?'#10111a':'#ffffff';
  const rect=(a,b,w,h,r,fill,alpha=1)=>{
    if(w<=0||h<=0||alpha<=0)return;
    g.save();g.globalAlpha*=alpha;g.fillStyle=fill;g.beginPath();g.roundRect(a,b,w,h,r);g.fill();g.restore();
  };
  const arc=(a,b,r,fill,l=3,span=1,start=-.25)=>{
    g.beginPath();g.strokeStyle=fill;g.lineWidth=l;g.arc(a,b,r,tau*start,tau*(start+span));g.stroke();
  };
  const line=(a,b,u,v,fill,l=3)=>{
    g.beginPath();g.lineWidth=l;g.strokeStyle=fill;g.moveTo(a,b);g.lineTo(u,v);g.stroke();
  };
  const print=(str,a,b,size,max,fill=F,font=face,align='left',weight=800)=>{
    if(!str||max<=0)return;
    g.save();
    if(!agenda && s.panelAlpha<.55 && !g.shadowBlur){
      g.shadowColor='#080813aa';g.shadowBlur=5*k;g.shadowOffsetY=2*k;
    }
    g.font=weight+' '+size+'px "'+font+'", sans-serif';g.textAlign=align;g.fillStyle=fill;
    g.fillText(str,a,b,max);
    g.restore();
  };
  const frame=(a,b,w,h,l,fill)=>{
    rect(a,b,w,l,0,fill);rect(a,b+h-l,w,l,0,fill);rect(a,b,l,h,0,fill);rect(a+w-l,b,l,h,0,fill);
  };
  // Chaque ligne avance sur sa propre courbe, sans temporisateur pendant la lecture.
  function part(i,total,a,b,w,h,paint){
    const delay=(total>1?i/(total-1):0)*.58;
    const q=clamp((t-delay)/.42),v=out(q),u=1-v;
    if(!q)return;
    g.save();g.translate(a,b);g.globalAlpha*=clamp(q*4);
    switch(mode){
      case 0:g.translate(0,22*u);break;
      case 1:g.beginPath();g.rect(0,-h/2,w*v,h);g.clip();break;
      case 2:g.beginPath();g.rect(w*u/2,-h/2,w*v,h);g.clip();break;
      case 3:g.translate((Math.sin(q*Math.PI)*.035-u*.14)*w,0);break;
      case 4:g.translate(0,-24*u);g.transform(1,0,-.24*u,1,0,0);break;
      case 5:g.translate(w/2,0);g.scale(1+.16*u,1+.16*u);g.translate(-w/2,0);break;
      case 6:g.translate((i%2?1:-1)*56*u,0);break;
      case 7:g.beginPath();g.rect(-5,-h/2,w+10,h*v);g.clip();g.translate(0,-h*.35*u);break;
      case 8:g.rotate(-.048*u);g.translate(16*u,12*u);break;
      case 9:g.globalAlpha*=q<.36?.55+.4*Math.cos(q*42):1;break;
    }
    paint(v);
    if((mode===9||mode===1)&&q<1)rect(w*v-6,-h*.38,6,h*.76,2,A,1-q);
    g.restore();
  }
  g.save();g.translate(x,y);g.scale(k,k);g.translate(-width/2,-height/2);
  g.textBaseline='middle';g.globalAlpha*=c.opacity*clamp(t*10);
  rect(0,0,width,height,agenda?12:20,B,s.panelAlpha*p);
  if(agenda){
    const heading=strong(c.text);
    const band=['broadcast','poster','tab'].includes(key);
    if(band)rect(0,0,(key==='tab'?340:620)*p,73,8,A);
    if(key==='rail'||key==='terminal')rect(0,0,6,height*reveal,3,A);
    if(key==='film')for(let j=12;j<height-10;j+=25)for(const a of [7,602])rect(a,j,11,14,2,F,.36);
    if(key==='neon'||key==='ledger')frame(10,10,600,height-20,2,A);
    if(key==='classic'||key==='minimal')line(32,77,32+556*p,77,A,1);
    if(key==='index'||key==='under'||key==='neon')rect(32,74,249*p,3,1,A);
    const middle=['minimal','classic','film','poster'].includes(key);
    part(0,n+1,32,43,556,78,()=>{
      if(key==='index')print('◆',0,0,15,20,A,body);
      print(heading,middle?278:key==='index'?26:0,0,key==='under'?49:34,key==='tab'?278:520,band?contrast(A):A,face,middle?'center':'left');
    });
    if(key==='route'||key==='dots')rect(43,110,3,(n-1)*50*reveal,2,A,.6);
    rows.forEach(({time,title},j)=>{
      const step=key==='steps'?j*9:0;
      const a=grid?26+j%2*289:32+step,b=grid?129+Math.floor(j/2)*94:111+j*50,w=grid?277:556-step;
      part(j+1,n+1,a,b,w,grid?92:58,(v)=>{
        const tag=s.showTimes?time:String(j+1).padStart(2,'0');
        const text=strong(title);
        if(grid){
          rect(0,-41,w,84,11,A,.13);rect(0,-41,w*v,3,1,A);
          print(tag,13,-17,18,w-26,A,mono);print(text,13,13,23,w-26);return;
        }
        let offset=0;
        if(key==='cards'||key==='steps'||key==='strip'||key==='ledger'&&j%2===0)rect(-9,-21,w+18,42,key==='cards'?10:2,F,.10);
        if(key==='ledger'||key==='classic'||key==='film')rect(0,23,w*v,1,0,F,.32);
        if(key==='route'||key==='dots'){
          arc(12,0,7,A,key==='route'?7:3);offset=35;
        }
        if(key==='terminal'){print('>',0,0,22,18,A,mono);offset=23;}
        if(key==='broadcast'||key==='pills'||key==='score'||key==='strip'||key==='steps'){
          rect(0,-17,85,34,key==='pills'?17:3,A);
          print(tag,42,1,20,76,contrast(A),mono,'center');
        }else if(key==='classic'||key==='minimal'||key==='poster'){
          print(text,0,0,27,w-114);print(tag,w,0,21,95,A,mono,'right');return;
        }else print(tag,offset,1,20,82,A,mono);
        if(key==='rail'||key==='tab')rect(88,-12,3,24,1,A);
        print(text,offset+100,0,key==='under'?34:26,w-offset-103);
      });
    });
  }else{
    drawChapter();
  }
  g.restore();
  return {x:x-width*k/2,y:y-height*k/2,w:width*k,h:height*k};

  function drawChapter(){
    const number=s.showNumber?s.number:'',title=strong(c.text),sub=strong(s.subtitle);
    const glow=key==='glow'||key==='giant'||key==='signal';
    const center=['box','signal','pen','stack','dots','frame','wave','comic','sun','label','loop','glow','fine','arcade','end'].includes(key);
    const badge=['block','ticket','stamp','tag','tape'].includes(key);
    const wide=['giant','split','vertical','slash','comic'].includes(key);
    if(key==='comic'||key==='tape'||key==='stamp'){g.translate(425,152);g.rotate(-.055*p);g.translate(-425,-152);}
    if(key==='box'||key==='stamp'||key==='arcade')frame(15,18,820,268,key==='box'?2:7,A);
    if(key==='frame'||key==='arcade')for(const a of [18,832])for(const b of [20,284]){
      line(a,b,a+(a<425?56:-56)*p,b,A,6);line(a,b,a,b+(b<150?46:-46)*p,A,6);
    }
    if(key==='loop'||key==='sun'){
      g.save();g.translate(425,150);g.scale(1,key==='loop'?.33:1);g.rotate(t*.31);
      arc(0,0,key==='loop'?384:136,A,key==='loop'?4:12,reveal);g.restore();
    }
    if(key==='dots')for(let i=0;i<11;i++)rect(243+i*35,279,12,12,6,i<=10*t?A:F);
    if(key==='wave'||key==='signal'){
      for(let j=0;j<46;j++){
        const h=(6+Math.abs(Math.sin(j*1.31+t*6))*26)*p;
        rect(82+j*15,268-h/2,8,h,4,A);
      }
    }
    if(key==='end'||key==='fine'||key==='box')for(const d of [-1,1])line(425+d*85,65,425+d*(85+237*p),65,A,2);
    if(key==='comic')for(let i=0;i<19;i++){
      const a=i/19*tau;line(425+Math.cos(a)*324,152+Math.sin(a)*105,425+Math.cos(a)*(324+62*p),152+Math.sin(a)*(105+26*p),A,6);
    }
    if(key==='label')rect(228,211,394*p,55,2,A);
    if(!center&&number){
      if(badge)rect(28,44,189*p,216,key==='tag'?42:6,A);
      if(key==='circle')arc(128,152,100,A,8,reveal);
      if(key==='slash')line(185,268,262,268-236*p,A,11);
      if(key==='vertical'||key==='folio'||key==='glass')rect(224,39,4,226*p,2,A);
      if(key==='ribbon'||key==='tape')rect(237,161,567*p,81,5,A);
      if(key==='ticket')for(let i=0;i<10;i++)rect(226,49+i*22,5,12,1,F);
      if(key==='panel')rect(0,0,12,304*p,4,A);
    }
    const a=center?52:number?key==='slash'?264:249:40;
    const w=center?746:850-a-28;
    const align=center?'center':'left',cx=center?w/2:0;
    part(0,3,center?316:20,center?60:152,center?218:206,center?90:285,()=>{
      if(glow){g.shadowColor=A;g.shadowBlur=14*k;}
      print(number,center?109:102,0,center?50:key==='giant'?207:125,center?135:171,badge?contrast(A):A,face,'center');
    });
    part(1,3,a,center?143:111,w,142,()=>{
      if(glow){g.shadowColor=key==='glow'?A:'#000000';g.shadowBlur=9*k;}
      if(key==='stack'||key==='split')print(title,cx+6,7,92,w-8,A,face,align);
      let fill=F;
      if(s.sweep!==false && t<.95){
        const edge=w*((t-.29)/.66*1.6-.3);
        fill=g.createLinearGradient(edge-w*.24,0,edge+w*.24,0);
        fill.addColorStop(0,F);fill.addColorStop(.52,A);fill.addColorStop(1,F);
      }
      print(title,cx,0,center?92:wide?80:75,w,fill,face,align);
    });
    part(2,3,a,center?232:200,w,115,()=>{
      const solid=(key==='ribbon'||key==='tape')&&number;
      const fill=solid||key==='label'?contrast(A):wide?F:A;
      print(sub,cx+(solid?12:0),key==='label'?6:0,wide&&!center?78:35,key==='label'?364:w-(solid?30:0),fill,s.detailFont,align);
    });
    if(['bar','pen','circle','glass','split','tag','panel','giant'].includes(key))
      rect(a,center?273:258,(key==='giant'?86:w)*reveal, key==='pen'?8:5,2,A);
  }
}
