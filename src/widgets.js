// Petits calques autonomes : le temps du montage pilote toutes les animations.
// Chaque modèle garde un identifiant stable et ses propres données dans le projet.
import {motionArt,drawDesign} from './motionArt.js'
const collections=[
 ['Messages',[
  ['bubble','Conversation','Tu es là ?','Oui, on y va !'],
  ['voice','Note vocale','Message vocal','0:18',null,72],
  ['mail','Boîte de réception','Invitation reçue','Ce soir à 20 h'],
  ['call','Appel entrant','Camille','Appel vidéo'],
  ['search','Recherche','Mes idées de voyage'],
  ['ping','Notification','Nouveau message','Il y a un instant']]],
 ['Sondages',[
  ['vote','Vote partagé','Plutôt…','Mer','Montagne',68],
  ['quiz','Quiz express','La bonne réponse ?','Venise','Rome'],
  ['slider','Curseur d’avis','Ça te plaît ?','Pas mal','J’adore',82],
  ['qna','Questions','Pose-moi ta question','À toi de jouer'],
  ['versus','Face à face','VS','Avant','Après'],
  ['review','Évaluation','Ton avis','Merci !',null,80]]],
 ['Voyage',[
  ['plane','Vol direct','PAR','LIS','2 h 30'],
  ['trail','Tracé sur carte','Départ','Arrivée'],
  ['passport','Visa de voyage','ESCAPADE','PORTUGAL'],
  ['boarding','Carte d’embarquement','Lisbonne','PORTE 12','08:45'],
  ['compass','Boussole','Cap au nord','48° 51′ N'],
  ['mileage','Kilométrage','En chemin','126 km',null,63]]],
 ['Météo',[
  ['sunny','Soleil levant','24°','Grand soleil'],
  ['cloud','Éclaircies','19°','Quelques nuages'],
  ['shower','Averse','12°','Pluie fine'],
  ['snow','Flocons','−3°','Neige fraîche'],
  ['moon','Nuit étoilée','22:15','Sous les étoiles'],
  ['wind','Rafales','32 km/h','Vent d’ouest']]],
 ['Sport',[
  ['match','Score du match','2 – 1','LYON','PARIS'],
  ['heart','Cardio','146','BPM'],
  ['laps','Tours de piste','Tour 3 / 5','Circuit',null,60],
  ['podium','Podium','Lina','Jules','Nora'],
  ['weight','Entraînement','12 répétitions','Série 03'],
  ['pace','Allure','4:32','min/km',null,78]]],
 ['Boutique',[
  ['discount','Remise','−30 %','CE WEEK-END'],
  ['coupon','Coupon','BIENVENUE','Code promo'],
  ['basket','Panier','Ajouté au panier','1 article'],
  ['parcel','Livraison','En route','Arrivée demain'],
  ['price','Prix barré','29 €','49 €','OFFRE FLASH'],
  ['sold','Tampon','ÉPUISÉ','MERCI !']]],
 ['Musique',[
  ['record','Vinyle','Late Night','Studio 04'],
  ['equalizer','Égaliseur','EN LECTURE'],
  ['cassette','Bande magnétique','MIXTAPE','FACE A'],
  ['headset','Casque','Monte le son'],
  ['playlist','File d’attente','À suivre','Morning Sun','Weekend'],
  ['muted','Son activé','SON ACTIVÉ',null,null,76]]],
 ['Jeux',[
  ['xp','Expérience','Niveau 12','+ 350 XP',null,76],
  ['hearts','Vies restantes','VIES',null,null,80],
  ['unlock','Succès débloqué','Succès débloqué','Collection complète'],
  ['coins','Pièces','+ 500','BONUS'],
  ['combo','Enchaînement','× 12','COMBO'],
  ['versuspad','Manette','À toi de jouer']]],
 ['Organisation',[
  ['checklist','Liste de tâches','Préparer','Tourner','Monter'],
  ['calendar','Calendrier','15','JUIN','Dimanche'],
  ['todo','Note adhésive','À ne pas oublier','Rendez-vous à 18 h'],
  ['timer','Minuteur','25:00','Concentration',null,85],
  ['folders','Dossier','Mes idées','12 fichiers'],
  ['book','Lecture','Page 42','Mon carnet']]],
 ['Caméra',[
  ['rec','Enregistrement','REC','00:01:24'],
  ['battery','Batterie','AUTONOMIE',null,null,86],
  ['lens','Diaphragme','F / 2.8','50 mm'],
  ['slate','Clap de cinéma','SCÈNE 04','PRISE 02'],
  ['zoom','Zoom optique','× 3.0','ZOOM',null,67],
  ['filmstrip','Bande de film','SOUVENIRS','ÉTÉ 2026']]],
 ['Stickers',[
  ['flower','Marguerite','GOOD DAY'],
  ['planet','Planète pop','COSMIC'],
  ['cherry','Cerises','SWEET'],
  ['ghost','Petit fantôme','BOUH !'],
  ['rainbow','Arc-en-ciel','ÇA IRA'],
  ['cup','Pause café','PETITE PAUSE']]],
 ['Données',[
  ['bars','Histogramme','Croissance','+ 42 %',null,83],
  ['donut','Répartition','Objectif',null,null,71],
  ['curve','Courbe','Ce mois-ci','+ 18 %'],
  ['transfer','Téléchargement','Transfert',null,null,92],
  ['signal','Réseau','Connexion','Excellent'],
  ['compare','Comparatif','Résultats','Avant','Après',78]]]
];
const palette=['80aaff','ff7295','66e4c9','ffcf56','b69aff','a6ec61','ff965e','50dbff','fc87cc','77efbb','ff715f','87a1ff'];
const fonts=['Onest','Space Grotesk','Montserrat','Poppins','Oswald','Archivo Black','Syne','Unbounded','Fredoka','Space Mono','Righteous','Onest'];
export const widgets=collections.flatMap(([cat,rows],family)=>rows.map(([key,name,text,detail,extra,value],i)=>{
  const id='widget-'+key;
  return {id,name,text,cat,widget:true,key,family,variant:i,clip:{out:3.5,animOut:{type:'fade',dur:.28}},
    style:{element:id,color:'#'+palette[(family+i*3)%palette.length],font:fonts[family],animSpeed:1,
      detail:detail||'',extra:extra||'',value,showLabel:true}};
}));
const byId=new Map([...widgets,...motionArt].map(item=>[item.id,item]));
export const widgetOf=c=>byId.get(c.style?.element);
export const widgetIntro=1.48;
const {sin,cos,PI}=Math,tau=PI*2;
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>1-(1-clamp(t))**3;
const decimal=hex=>parseInt(hex,16);
export function drawWidget(g,c,local,W,H){
  const item=widgetOf(c),{key,variant}=item,st=c.style;
  if(item.design)return drawDesign(g,c,local,W,H,item)
  const T=c.text,D=st.detail,E=st.extra,A=st.color;
  const dark='#121422',dim='#303349',gray='#b3b8ce',white='#ffffff',gold='#ffd362',pink='#ff6386',mint='#5cf3bc';
  const fg=decimal(A.slice(1,3))*.3+decimal(A.slice(3,5))*.59+decimal(A.slice(5))*.11>148?dark:white;
  const t=clamp((local-c.in)*st.animSpeed/widgetIntro),p=ease(t*2.7),v=ease((t-.13)/.87);
  const u=t*t*(3-2*t),phase=t*tau,beat=sin(phase*2)*(1-t),pop=sin(PI*clamp((t-.27)*1.8));
  const pct=(st.value??100)/100*v;
  const x=W*(.5+c.x),y=H*(.5+c.y),k=Math.min(W*.87/480,H*.54/240,H*1.12/480)*c.scale;
  function layer(a,b,r,z,fn){
    g.save();g.translate(a,b);g.rotate(r);g.scale(z,z);fn();g.restore();
  }
  function box(a,b,w,h,r,col=dark){
    if(w<=0||h<=0)return;
    g.beginPath();g.roundRect(a,b,w,h,r);g.fillStyle=col;g.fill();
  }
  function card(a,b,w,h,r=27){
    box(a,b+5,w,h,r,'#00000045');box(a,b,w,h,r,'#ffffff5c');box(a+1.5,b+1.5,w-3,h-3,r-1.5,st.panel||dark);
  }
  function dot(a,b,r,col=A){g.beginPath();g.arc(a,b,r,0,tau);g.fillStyle=col;g.fill();}
  function ring(a,b,r,f=1,col=A,l=5,start=-.25){
    g.beginPath();g.arc(a,b,r,start*tau,(start+f)*tau);g.strokeStyle=col;g.lineWidth=l;g.stroke();
  }
  function line(points,col=A,l=5){
    g.beginPath();points.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));
    g.strokeStyle=col;g.lineWidth=l;g.stroke();
  }
  function poly(points,col=A){
    g.beginPath();for(const [a,b] of points)g.lineTo(a,b);g.closePath();g.fillStyle=col;g.fill();
  }
  function text(str,a,b,size,w,col=white,align='center',face=st.font){
    if(!str)return;
    g.font='800 '+size+'px "'+face+'", sans-serif';g.textAlign=align;g.fillStyle=st.ink||col;g.fillText(str,a,b,w);
  }
  function tag(str,a,b,w=216,col=A,ink=fg){box(a-w/2,b-20,w,40,20,col);text(str,a,b+1,21,w-24,ink);}
  function check(a,b,z=1,col=mint){layer(a,b,0,z,()=>line([[-12,0],[-3,9],[13,-10]],col,5));}
  function sparkle(a,b,r,col=A){poly(Array.from({length:8},(_,i)=>[a+cos(i*PI/4)*r*(i%2?.28:1),b+sin(i*PI/4)*r*(i%2?.28:1)]),col);}
  function dial(a,b,r,value,l=10){ring(a,b,r,1,dim,l);ring(a,b,r,value,A,l);}
  function bar(a,b,w,h,f,col=A){box(a,b,w,h,h/2,dim);box(a,b,w*clamp(f),h,h/2,col);}
  function rays(a,b,r,n,col=A){
    for(let i=0;i<n;i++)layer(a,b,tau*i/n+.25*u,1,()=>line([[0,r],[0,r+13+9*pop]],col,5));
  }
  function waves(a,b,n,space,h){
    for(let j=0;j<n;j++){
      const len=5+h*(.12+.88*Math.abs(sin(j*2.1+phase*1.8)))*(.4+.6*sin(PI*j/n));
      box(a+j*space,b-len/2,space*.58,len,space*.28,j/n<((st.value==null)?v:pct)?A:gray);
    }
  }
  function sticker(){
    if(st.showLabel)tag(T,240,201,245,dark,white);
    sparkle(138,72+7*beat,13+pop*7,white);sparkle(344,127-14*beat,21+beat*6,A);
  }
  function face(a,b){
    for(const i of [-1,1])box(a+i*17-4,b-6,8,Math.abs(t-.61)<.045?3:14,4,dark);
    ring(a,b+8,9,.4,dark,4,.05);
  }
  g.save();g.translate(x,y);g.scale(k,k);g.textBaseline='middle';g.lineJoin=g.lineCap='round';
  g.globalAlpha*=c.opacity*clamp(t*7);
  const start=1-p;
  const entry=[
    [0,36*start,0,1],[0,0,0,.7+.3*p+.065*sin(PI*p)],
    [-66*start,0,-.08*start,1],[0,-44*start,0,1+.06*beat],
    [0,0,.21*start,.75+.25*p],[42*start,18*start,0,1-.08*start]
  ][variant];
  layer(...entry,()=>{
    g.translate(-240,-120);
    switch(key){
      case 'bubble':{
        card(26,24,312,80,32);text(T,181,64,26,270);
        const q=ease((t-.23)*2.8);
        layer(294,168,0,.04+.96*q,()=>{
          box(-152,-40,304,80,32,A);
          if(t<.58)for(let i=0;i<3;i++)dot(i*23-23,5*sin(phase*3+i),6,fg);
          else{text(D,-14,0,24,225,fg);check(122,8,.75,fg);}
        });break;
      }
      case 'voice':
        card(23,52,434,136);dot(88,120,40);
        poly([[80,101],[80,139],[105,120]],fg);
        text(T,150,82,20,187,white,'left');text(D,427,82,18,80,gray,'right');
        waves(151,135,31,9,47);break;
      case 'mail':
        card(30,53,420,135);
        layer(106,122,-.16*beat,1,()=>{
          box(-44,-27,88,60,8,A);poly([[-44,-26],[0,-26-28*p],[44,-26]]);
          box(-31,-22-21*v,62,47,5,white);
          line([[-19,-19-9*v],[19,-19-9*v]],dim,3);
          poly([[-44,-24],[0,4],[44,-24],[44,29],[-44,29]]);
        });
        text(T,174,103,27,246,white,'left');text(D,174,143,21,246,A,'left');break;
      case 'call':
        card(61,14,358,205,49);
        text(T,240,57,31,300);text(D,240,93,20,260,A);
        for(const i of [-1,1])layer(240+83*i,154,i===1?-.61+.19*beat:0,1,()=>{
          ring(0,0,36+pop*10,1,i===1?mint:pink,2);dot(0,0,31,i===1?mint:pink);
          line([[-16,4],[-14,-3],[0,-6],[14,-3],[16,4]],dark,7);
        });break;
      case 'search':
        card(20,73,440,94,47);ring(72,115,16,1,A,5);line([[84,127],[96,139]]);
        text(Array.from(T).slice(0,Math.ceil(u*Array.from(T).length)).join(''),118,120,25,263,white,'left');
        dot(410,120,27);line([[399,120],[420,120],[412,111],[420,120],[412,129]],fg,4);break;
      case 'ping':
        box(66,55,348,130,26,dim);card(40,40-12*p,400,136);
        dot(102,95,34);text(Array.from(T)[0]?.toUpperCase(),102,96,31,50,fg);
        text(T,154,80,25,256,white,'left');text(D,154,113,18,242,gray,'left');
        dot(388,174-10*v,21+pop*4,pink);text('1',388,174-10*v,21,30);break;
      case 'vote':
      case 'quiz':
        card(35,12,410,211);text(T,240,52,27,355);
        [D,E].forEach((label,i)=>{
          const b=81+i*63,f=i?v-pct:pct;
          box(57,b,366,51,14,dim);
          if(key==='vote'){box(57,b,366*f,51,14,A+'80');text(Math.round(f*100)+' %',405,b+26,22,82,white,'right');}
          else if(i && t>.48){box(57,b,366,51,14,A);check(392,b+26,p,fg);}
          text(label,78,b+26,24,225,key==='quiz'&&i&&t>.48?fg:white,'left');
        });break;
      case 'slider':
        card(23,33,434,174);text(T,240,71,27,373);bar(64,117,352,12,pct);
        dot(64+352*pct,123,24+pop*6,white);dot(64+352*pct,123,14,A);
        text(D,60,170,19,162,gray,'left');text(E,419,170,19,164,A,'right');break;
      case 'qna':
        card(53,34,374,182);dot(240,45,33+pop*4);text('?',240,46,38,47,fg);
        text(T,240,109,26,336);box(79,142,322,52,15,dim);
        text(D,240,168,21,268,gray);line([[384,155],[384,181]],A,2+beat);break;
      case 'versus':
        for(const i of [-1,1]){const a=240+i*(103+30*start);
          box(a-106,71,212,98,18,i<0?A:dark);text(i<0?D:E,a+i*13,121,29,149,i<0?fg:white);}
        layer(240,120,-.15+beat*.31,1+pop*.16,()=>{dot(0,0,44,white);text(T,0,1,31,70,dark);});break;
      case 'review':
        card(29,24,422,190);text(T,240,61,28,345);text(D,240,175,21,321,gray);
        for(let i=0;i<5;i++)layer(96+72*i,119,-.24*beat,1+.18*sin(PI*clamp(t*4-i*.64)),()=>{
          poly(Array.from({length:10},(_,j)=>{const a=j*tau/10-PI/2,r=j%2?14:28;return [cos(a)*r,sin(a)*r];}),i<Math.round(pct*5)?A:dim);
        });break;
      case 'plane':
        card(20,49,440,142);text(T,89,116,34,102);text(D,391,116,34,102);
        for(let i=0;i<12;i++)dot(155+i*15,109-20*sin(PI*i/11),2,gray);
        layer(153+174*u,109-20*sin(PI*u),-.33*cos(u*PI),1,()=>{
          poly([[-20,-4],[-6,-4],[-13,-22],[-7,-22],[7,-4],[23,0],[7,4],[-7,22],[-13,22],[-6,4],[-20,4]]);
        });text(E,240,155,20,162,gray);break;
      case 'trail':{
        card(20,20,440,200);
        for(let i=0;i<6;i++)line([[42+i*60,197],[102+i*60,43]],dim,3);
        const point=f=>[75+327*f,159-85*f-28*sin(f*tau)];
        for(let j=1;j<=45;j++)if(j%3)line([point((j-1)/45),point(j/45)],j/45<=v?A:gray,4);
        dot(...point(0),9);dot(...point(1),10);dot(...point(v),8,white);
        text(T,49,188,19,185,white,'left');text(D,425,48,19,185,white,'right');break;
      }
      case 'passport':
        layer(240,120,-.21+.28*start,1+.14*beat,()=>{
          box(-158,-85,316,170,14,dark);frameStamp(300,152);text(T,0,-18,35,266,A);
          text(D,0,33,24,255);line([[-125,9],[125,9]],A,2);
        });break;
      case 'boarding':
        card(20,35,440,170);box(335,35,125,170,22,A);text(E,397,118,28,103,fg);
        text(T,49,82,34,265,white,'left');text(D,50,123,21,259,A,'left');
        for(let i=0;i<43*v;i++)box(50+i*6,151,1+i%4,29,0,white);break;
      case 'compass':
        card(26,29,428,182);ring(119,119,67,1,gray,3);
        for(let i=0;i<16;i++)layer(119,119,i*tau/16,1,()=>line([[0,53],[0,60]],gray,2));
        layer(119,119,3*(1-v)+.37+.24*beat,1,()=>{poly([[-13,0],[0,-54],[13,0]]);poly([[-13,0],[0,54],[13,0]],white);});
        text(T,212,102,27,217,white,'left');text(D,212,142,21,221,A,'left');break;
      case 'mileage':
        card(27,45,426,150);text(T,56,86,24,196,gray,'left');text(D,428,86,29,170,A,'right');
        bar(62,143,356,6,pct);layer(62+pct*356,126,0,1,()=>{box(-24,-12,48,22,7,A);box(-16,-23,29,17,6,A);for(const d of [-14,14])dot(d,11,6,white);});break;
      case 'sunny':case 'cloud':case 'shower':case 'snow':case 'moon':case 'wind':{
        card(33,38,414,164,37);text(T,224,99,42,197,white,'left');text(D,224,147,21,199,A,'left');
        if(key==='sunny'||key==='cloud'){
          const a=key==='sunny'?126:148,b=key==='sunny'?118:93;
          layer(a,b+28*(1-v),u*.9,1,()=>{rays(0,0,39,10,A);dot(0,0,33,A);});
        }
        if(['cloud','snow','shower'].includes(key)){
          layer(121+13*(1-v),113+beat*6,0,1,()=>{
            dot(-27,1,22,white);dot(2,-12,32,white);dot(33,0,23,white);box(-29,-3,64,26,4,white);
          });
          if(key!=='cloud')for(let i=0;i<6;i++){
            const a=80+i*16,b=143+(t*85+i*12)%30;
            if(key==='snow')sparkle(a,b,7);else line([[a,b],[a-5,b+9]],A,4);
          }
        }
        if(key==='moon'){
          dot(120,119,50);dot(144,99-9*u,43,dark);
          sparkle(149,97,11+pop*5,white);sparkle(180,127,7,white);
        }
        if(key==='wind')for(let i=0;i<3;i++){
          const a=146+26*sin(i*3+phase),b=92+i*32;
          line([[63,b],[a,b]],A,6);ring(a,b-11,11,.66,A,6,-.41);
        }
        break;
      }
      case 'match':
        card(18,62,444,117);text(D,99,122,28,125);text(E,381,122,28,125);
        layer(240,120,0,1+.11*pop,()=>{box(-69,-62,138,124,23,A);text(T,0,1,46,116,fg);});break;
      case 'heart':
        card(37,39,406,162);text(T,75,102,54,151,white,'left');text(D,79,157,24,120,A,'left');
        g.save();g.beginPath();g.rect(212,45,210*v,147);g.clip();
        line([[216,121],[249,121],[270,98],[283,162],[303,66],[322,141],[340,120],[394,120]],A,7);g.restore();break;
      case 'laps':
        card(27,38,426,161);dial(118,119,56,pct);text(Math.round(pct*100)+'%',118,119,25,88);
        dot(118+56*sin(tau*pct),119-56*cos(tau*pct),8,white);
        text(T,210,101,32,210,white,'left');text(D,210,147,21,213,A,'left');break;
      case 'podium':
        [D,T,E].forEach((label,i)=>{
          const a=98+142*i,h=[89,133,66][i]*ease((t-i*.11)*1.6);
          box(a-66,207-h,132,h,13,i===1?A:dark);
          text([2,1,3][i]+'',a,207-h*.5,Math.min(46,h*.56),96,i===1?fg:white);
          tag(label,a,181-h,132,dark,white);
        });break;
      case 'weight':
        card(22,51,436,144);
        layer(116,122+15*cos(tau*v),-.18+.19*beat,1,()=>{
          line([[-62,0],[62,0]],white,8);for(const d of [-1,1]){box(39*d-9,-38,18,76,6,A);box(54*d-6,-24,12,48,5,A);}
        });text(T,206,109,29,221,white,'left');text(D,206,146,19,212,A,'left');break;
      case 'pace':
        card(32,32,416,176);ring(135,148,72,.5,dim,11,.5);ring(135,148,72,pct*.5,A,11,.5);
        line([[135,148],[135-56*cos(pct*PI),148-56*sin(pct*PI)]],white,5);dot(135,148,10);
        text(T,321,103,50,175);text(D,321,153,22,170,A);break;
      case 'discount':
        layer(240,120,-.08+.35*start,1+.08*pop,()=>{
          poly(Array.from({length:40},(_,i)=>[cos(i*PI/20)*(i%2?174:196),sin(i*PI/20)*(i%2?86:104)]));
          text(T,0,-12,63,255,fg);text(D,0,37,20,238,fg);
        });break;
      case 'coupon':
        layer(240,120,.05*beat,1,()=>{
          box(-202,-74,404,148,21,A);for(let i=0;i<10;i++)box(102,-68+i*14,3,7,1,fg);
          text(T,-50,15,34,273,fg);text(D,-50,-31,20,251,fg);
          layer(151,0,0,1,()=>{for(const i of [-1,1]){ring(-16,i*14,8,1,fg,4);line([[-10,i*10],[24,-i*(12+6*beat)]],fg,4);}});
        });break;
      case 'basket':
        card(24,49,432,143);line([[50,87],[67,87],[80,138],[139,138],[151,102],[72,102]],A,6);
        for(const a of [87,134])dot(a,153,7,white);
        check(110,88-20*(1-v),v,A);text(T,173,104,26,260,white,'left');text(D,173,142,21,252,gray,'left');break;
      case 'parcel':
        card(26,35,428,174);text(T,54,79,27,178,white,'left');text(D,424,79,20,180,A,'right');
        line([[58,170],[421,170]],dim,4);
        layer(105+249*u,144-3*beat,0,1,()=>{
          box(-45,-36,57,51,7,A);box(15,-19,30,34,7,white);
          for(const d of [-26,28]){dot(d,16,10,dark);ring(d,16,7,1,white,3);}
        });break;
      case 'price':
        card(50,38,380,163);tag(E,240,45,215);
        text(D,143,130,33,121,gray);line([[79,142],[79+130*v,142-26*v]],pink,6);
        text(T,316,130,51+pop*6,170);break;
      case 'sold':
        layer(240,120,-.18,1+.2*beat,()=>{
          box(-172,-77,344,154,14,dark);frameStamp(330,140);
          text(T,0,-12,56,298,A);text(D,0,41,20,274);
        });break;
      case 'record':
        card(27,47,426,144);layer(118,119,phase*.83,1,()=>{
          dot(0,0,83,'#080814');for(let i=0;i<6;i++)ring(0,0,39+i*7,.86,dim,2);
          dot(0,0,30);dot(0,0,6,dark);line([[0,-37],[0,-74]],gray,3);
        });text(T,227,103,27,197,white,'left');text(D,227,142,20,198,A,'left');break;
      case 'equalizer':
        card(28,24,424,190);waves(61,101,26,14,106);text(T,240,183,22,330);break;
      case 'cassette':
        box(74,22,332,196,23,dark);box(89,36,302,129,15,A);text(T,240,62,26,259,fg);
        box(121,85,238,61,30,dark);
        for(const a of [156,324])layer(a,115,phase*1.6,1,()=>{ring(0,0,18,1,white,4);for(let i=0;i<6;i++)dot(cos(i*PI/3)*14,sin(i*PI/3)*14,3,white);});
        text(D,240,192,18,196);break;
      case 'headset':
        layer(240,108,0,1+.065*beat,()=>{
          ring(0,0,71,.52,dark,21,.49);ring(0,0,71,.52,A,12,.49);
          for(const d of [-1,1]){box(d*66-18,-7,36,60,15,A);box(d*49-5,-3,10,53,4,dark);}
          waves(-37,11,7,11,51);
        });tag(T,240,195,264,dark,white);break;
      case 'playlist':
        card(34,24,412,191);text(T,66,61,22,350,A,'left');
        [D,E].forEach((str,i)=>{const a=67+24*(1-ease((t-i*.2)*2)),b=112+i*57;
          if(i)poly([[a,b-11],[a,b+11],[a+18,b]],gray);else waves(a,b,4,6,23);
          text(str,a+45,b,26,279,i?gray:white,'left');});break;
      case 'muted':
        card(42,53,396,134);poly([[70,106],[85,106],[107,84],[107,156],[85,134],[70,134]]);
        for(let i=0;i<3;i++)ring(99,120,24+i*12,.25,i<3*v?A:dim,4,-.125);
        text(T,177,104,25,231,white,'left');bar(179,136,221,10,pct);break;
      case 'xp':
        card(32,48,416,145);text(T,61,92,29,192,white,'left');text(D,421,92,23,156,A,'right');
        for(let j=0;j<20;j++)box(61+j*18,133,14,30,4,j<20*pct?A:dim);break;
      case 'hearts':
        card(43,38,394,161);text(T,240,83,27,333);
        for(let i=0;i<5;i++)layer(106+i*67,139,0,1+.13*sin(PI*clamp(t*5-i)),()=>{
          const fill=i<Math.round(pct*5)?A:dim;
          for(const d of [-1,1])dot(d*11,-6,14,fill);poly([[-25,-4],[0,23],[25,-4]],fill);
        });break;
      case 'unlock':
        card(27,46,426,148);ring(102,105-19*v,23,.5,A,9,.5);box(66,103,69,55,9,A);
        dot(101,128,7,fg);text(T,164,105,26,260,white,'left');text(D,164,143,20,252,A,'left');break;
      case 'coins':
        card(43,42,394,155);
        for(let i=0;i<5;i++){const b=152-i*15-32*(1-ease((t-i*.11)*3));box(76,b-12,94,22,11,dark);box(79,b-10,88,17,8,i%2?gold:A);}
        text(T,301,110,47,192);text(D,301,155,20,170,A);break;
      case 'combo':
        layer(240,120,-.13+.06*beat,1+.15*pop,()=>{
          for(let i=0;i<6;i++)rectSlash(i);
          text(T,3,-12,83,260,dark);text(T,0,-17,83,260,white);tag(D,0,50,210,dark,white);
          function rectSlash(i){box(-138+22*(i%3),-62+i*21,(255-i*7)*p,19,2,A);}
        });break;
      case 'versuspad':
        layer(240,91,-.16*beat,1,()=>{
          box(-113,-42,226,93,43,A);for(const i of [-1,1])dot(i*76,34,39);
          line([[-88,4],[-44,4]],fg,11);line([[-66,-18],[-66,26]],fg,11);
          for(let i=0;i<4;i++)dot(65+20*cos(i*PI/2),5+20*sin(i*PI/2),8,Math.floor(t*7)%4===i?white:fg);
        });tag(T,240,198,273,dark,white);break;
      case 'checklist':
        card(60,12,360,211);
        [T,D,E].forEach((str,i)=>{
          const b=57+61*i,f=ease((t-i*.25)*2);
          box(87,b-17,34,34,10,dim);check(104,b,f,A);text(str,144,b,24,245,white,'left');
          if(i<2)line([[88,b+30],[394,b+30]],dim,2);
        });break;
      case 'calendar':
        card(104,26,272,192);box(104,24,272,58,18,A);
        for(const a of [143,337])box(a-5,13,10,32,5,white);
        text(D,240,54,24,158,fg);text(T,240,135,74*p,220);text(E,240,191,21,220,A);break;
      case 'todo':
        layer(240,120,-.08+.12*beat,1,()=>{
          box(-156,-79,312,158,4,A);box(-49,-93,98,28,2,'#ffffffac');
          text(T,0,-21,29,270,fg);text(D,0,24,21,272,fg);line([[-123,48],[-123+243*v,48]],fg,2);
        });break;
      case 'timer':
        card(39,38,402,165);dial(129,121,55,pct,9);
        line([[129,121],[129+35*sin(tau*pct),121-35*cos(tau*pct)]],white,4);dot(129,121,5);
        text(T,305,102,40,204);text(D,305,149,20,196,A);break;
      case 'folders':
        box(77,34,116,95,16,A);box(77,59,326,145,17,A);
        box(97,92-44*v,286,107,9,white);box(74,84+15*beat,332,121,18,dim);
        text(T,103,133,30,277,white,'left');text(D,103,169,19,260,A,'left');break;
      case 'book':
        card(48,33,384,175,16);box(239,46,3,150,0,gray);text(T,142,99,27,146);text(D,335,140,21,153,A);
        for(let i=0;i<4;i++){box(79,126+i*14,123,4,2,dim);box(275,65+i*14,121,4,2,dim);}
        poly([[240,50],[240+161*cos(PI*u),42],[240+161*cos(PI*u),185],[240,193]],A+'38');break;
      case 'rec':
        box(87,87,306,66,33,dark);dot(125,120,13+4*beat,A);text(T,182,120,23,70);text(D,300,120,23,140,gray);
        for(let i=0;i<4;i++){const a=i%2?434:46,b=i>1?201:39;
          line([[a+(i%2?-44:44)*p,b],[a,b],[a,b+(i>1?-34:34)*p]],white,6);}
        break;
      case 'battery':
        card(35,52,410,135);box(65,91,104,57,11,white);box(70,96,94,47,7,dark);box(172,105,6,30,2,white);
        box(75,101,84*pct,37,5,A);text(T,304,96,18,199,gray);text(Math.round(pct*100)+' %',304,139,35,194);break;
      case 'lens':
        card(26,35,428,169);
        layer(122,120,u*1.1,1,()=>{
          dot(0,0,73,dim);
          for(let j=0;j<7;j++)layer(0,0,j*tau/7,1,()=>poly([[0,-65],[48,-41],[13,9-32*v],[-16,4-32*v]],j%2?A:white));
          dot(0,0,12+18*v,dark);
        });text(T,313,103,36,195);text(D,313,149,22,187,A);break;
      case 'slate':
        box(77,77,326,137,13,dark);
        layer(77,73,-.17*(1-p)-.13*pop,1,()=>{
          box(0,-33,326,36,5,A);
          for(let i=0;i<6;i++)poly([[6+i*52,0],[29+i*52,0],[44+i*52,-32],[21+i*52,-32]],dark);
        });
        text(T,240,122,32,290);line([[102,148],[378,148]],gray,2);text(D,240,178,22,277,A);break;
      case 'zoom':
        card(26,42,428,155);text(T,242,84,38,180);text(D,57,84,17,95,A,'left');
        for(let i=0;i<41;i++)box(59+i*9,126,3,i%5?16:31,1,gray);
        box(56+360*pct,116,7,54,3,A);break;
      case 'filmstrip':
        box(26,45,428,149,6,dark);
        for(let i=0;i<14;i++)for(const b of [54,174])box(38+i*29+(1-v)*15,b,15,11,2,white);
        text(T,240,103,32,364);text(D,240,143,19,355,A);break;
      case 'flower':
        sticker();layer(240,99,.9*u,1,()=>{for(let i=0;i<10;i++)dot(57*cos(i*tau/10),57*sin(i*tau/10),26,A);});
        dot(240,99,47,gold);face(240,95);break;
      case 'planet':
        sticker();dot(240,102,67,A);
        layer(240,102,-.4+.22*beat,1,()=>{g.scale(1,.24);ring(0,0,116,.66,white,13,-.08);});
        dot(223,67,13,white);dot(247,58,6,white);break;
      case 'cherry':
        sticker();for(const d of [-1,1]){
          const a=240+d*(43+6*beat);line([[240,33],[a,115]],mint,8);dot(a,129,39,A);dot(a-10,115,8,white);
        }
        layer(260,40,.5*beat,1,()=>poly([[-21,-4],[7,-16],[39,-3],[18,10]],mint));break;
      case 'ghost':
        sticker();layer(240,97+7*beat,-.08*beat,1,()=>{
          dot(0,-13,62,white);box(-62,-13,124,69,4,white);
          for(let i=0;i<4;i++)dot(-46+i*31,55,16,white);face(0,-11);dot(-36,6,8,A);dot(36,6,8,A);
        });break;
      case 'rainbow':
        sticker();[A,gold,mint,'#8e9fff'].forEach((col,i)=>ring(240,144,106-i*18,.5*ease((t-i*.09)*1.9),col,16,.5));
        for(const d of [-1,1]){dot(240+d*87,143,21,white);dot(240+d*64,149,16,white);}break;
      case 'cup':
        sticker();ring(299,115,27,1,A,13);box(175,76,126,94,28,A);face(236,111);
        for(let i=0;i<3;i++){const a=211+i*27;line([[a,60],[a+6*sin(phase+i),42],[a-6*cos(phase+i),24]],white,5);}break;
      case 'bars':
        card(27,24,426,191);text(T,52,60,24,223,white,'left');text(D,423,60,24,135,A,'right');
        for(let i=0;i<9;i++){
          const h=([26,55,44,66,56,78,67,94,106][i])*(.22+.78*st.value/100)*ease((t-i*.072)*2.5);
          box(57+i*41,188-h,29,h,5,i<7?dim:A);
        }break;
      case 'donut':
        card(24,33,432,174);dial(124,121,57,pct,22);text(Math.round(100*pct)+'%',124,122,23,85);text(T,315,120,31,211);break;
      case 'curve':
        card(30,27,420,186);text(T,58,65,21,220,gray,'left');text(D,422,65,29,135,A,'right');
        for(let i=0;i<3;i++)line([[59,118+30*i],[421,118+30*i]],dim,2);
        g.save();g.beginPath();g.rect(53,78,377*v,119);g.clip();
        line([[60,179],[113,148],[165,165],[213,110],[260,130],[300,106],[347,116],[414,91]],A,6);dot(414,91,8,white);
        g.restore();break;
      case 'transfer':
        card(38,47,404,146);text(T,65,95,25,244,white,'left');text(Math.round(100*pct)+'%',414,95,26,112,A,'right');
        bar(65,137,349,15,pct);break;
      case 'signal':
        card(38,40,404,160);
        for(let i=0;i<4;i++){const h=(26+i*19)*ease((t-i*.11)*1.7);box(71+i*28,165-h,20,h,5,A);}
        text(T,211,103,28,210,white,'left');text(D,211,146,20,193,A,'left');break;
      case 'compare':
        card(23,20,434,198);text(T,54,57,27,356,white,'left');
        [D,E].forEach((str,i)=>{text(str,55,113+i*55,20,117,gray,'left');bar(184,103+i*55,237,19,i?pct:pct*.49,i?A:white);});break;
    }
  });
  g.restore();
  return {x:x-240*k,y:y-120*k,w:480*k,h:240*k};
  function frameStamp(w,h){
    for(const i of [-1,1]){
      line([[-w/2,i*h/2],[w/2,i*h/2]],A,5);
      line([[i*w/2,-h/2],[i*w/2,h/2]],A,5);
    }
  }
}
