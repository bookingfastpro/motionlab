import {moreMotions,moreUnit,animateMore} from './textMotion.js';

// Les positions sont exprimées en cadratins. Le temps est celui du clip,
// y compris lors d'une recherche arrière ou d'un export image par image.
const lines = [
  // nom, exemple, police, couleur, taille, mouvement, finition
  ['Cascade','CASCADE','Anton','#ffe979',128,'cascade','depth'],
  ['Envol','Respire','Playfair Display','#fff5dc',126,'fly','italic'],
  ['Accordéon','BONJOUR','Bebas Neue','#74f5d1',142,'accordion','edge'],
  ['Vagues de soie','Océan','DM Serif Display','#a2e8ff',138,'tide','pearl'],
  ['Élastique','BULLES','Fredoka','#ffaacc',131,'rubber','depth'],
  ['Gravité','GRAVITÉ','Archivo Black','#e5e6ff',103,'gravity','edge'],
  ['Éventail','ÉVENTAIL','Cinzel','#ffeab7',106,'fan','gold'],
  ['Dominos','DOMINO','Oswald','#fd8558',131,'domino','depth'],
  ['Poussière','COSMOS','Orbitron','#e4caff',103,'dust','light'],
  ['Ressort','POP !','Bowlby One','#fcff68',146,'spring','edge'],

  ['Rideau','PREMIÈRE','Cinzel','#fff0cc',99,'curtain','gold'],
  ['Panorama','GRAND ANGLE','Bebas Neue','#d2eefc',126,'horizon','track'],
  ['Diagonale','VITESSE','Archivo Black','#faff4b',108,'diagonal','italic'],
  ['Contrejour','PLEIN SOLEIL','Oswald','#ffe9bb',99,'sun','gold'],
  ['Ouverture','INFINI','Syne','#e9edff',122,'iris','track'],
  ['Stores','ÉCLATS','Anton','#ffa28f',136,'blinds','pearl'],
  ['Découpe','SECTION 01','Space Mono','#f2fff8',100,'split','mono'],
  ['Oblique','HORS PISTE','Bangers','#ffaa60',136,'slash','edge'],
  ['Balayage','En direct','Space Grotesk','#73ffdb',116,'sweep','track'],
  ['Ligne claire','Lumière','Playfair Display','#fff7f1',122,'slit','italic'],

  ['Mot à mot','UN AUTRE JOUR','Oswald','#f4e9d8',104,'steps','track'],
  ['Cadence','À TON RYTHME','Anton','#fff461',105,'beat','edge'],
  ['Ciseaux','FACE À FACE','Bebas Neue','#ebf6ff',129,'scissor','pearl'],
  ['Coup de frein','TOUT VA VITE','Archivo Black','#ff784f',85,'brake','italic'],
  ['Tremplin','On y va !','Fredoka','#aefad4',136,'leap','depth'],
  ['Valse','Un soir à Paris','DM Serif Display','#ffe3cc',109,'waltz','italic'],
  ['Ondulation','Sous les vagues','Onest','#b3defc',97,'swell','pearl'],
  ['Blocs','ON AIR','Unbounded','#ff7474',121,'blocks','edge'],
  ['Relais','Prêt ? Partez !','Bangers','#ffec77',123,'relay','depth'],
  ['Point final','Ici et maintenant.','Poppins','#ffffff',80,'period','track'],

  ['Nuit électrique','MINUIT','Orbitron','#68f8ff',108,'pulse','light'],
  ['Signal','SIGNAL','Space Mono','#9dff90',126,'scan','mono'],
  ['Décalage','DÉCALAGE','Anton','#ff95dc',136,'offset','rgb'],
  ['Pixel par pixel','PIXEL','Press Start 2P','#aeffeb',111,'pixel','depth'],
  ['Surtension','VOLTS','Bungee','#ffeb86',129,'volt','light'],
  ['Satellite','ORBITAL','Orbitron','#c5bfff',106,'orbit','pearl'],
  ['Fréquence','FM 98.2','Space Grotesk','#b5ff60',126,'freq','mono'],
  ['Écho numérique','ECHO','Monoton','#fface6',164,'echo','light'],
  ['Polarité','NORD SUD','Unbounded','#ffffff',92,'magnet','rgb'],
  ['Faisceau','LASER','Bebas Neue','#ff6795',169,'laser','light'],

  ['Générique','UN FILM DE\nSTUDIO 07','Cinzel','#ffedc7',77,'credits','gold'],
  ['À la une','À LA UNE\nLE GRAND FORMAT','Oswald','#ffffff',91,'news','edge'],
  ['Carton double','CHAPITRE 01\nLE DÉPART','Space Mono','#fdedce',84,'chapter','mono'],
  ['Affiche','FESTIVAL\nDE NUIT','Anton','#fe7859',139,'poster','depth'],
  ['Poésie','Au bord\ndu monde','Playfair Display','#ffedec',123,'poem','italic'],
  ['Verticale','PLUS\nHAUT','Archivo Black','#d5ff65',146,'lift','edge'],
  ['En miroir','ENTRE\nDEUX','Syne','#e2f5ff',131,'mirror','pearl'],
  ['Impression','ÉDITION\nLIMITÉE','Unbounded','#f3c1ff',111,'print','track'],
  ['Plan large','TERRES\nSAUVAGES','Bebas Neue','#ffcc7c',135,'wide','gold'],
  ['Finale','À SUIVRE…','DM Serif Display','#ffffff',106,'finale','pearl'],
];
const finishes = (color) => ({
  depth:{hardShadow:5,hardShadowColor:'#32173f',extrude:4,extrudeColor:'#652663'},
  italic:{italic:true,weight:700}, edge:{stroke:'#151522',strokeW:6,hardShadow:5},
  track:{letterSpacing:0.065}, mono:{letterSpacing:0.04,weight:700},
  gold:{fill:'gradient',grad:['#fffef3',color,'#daa05a'],letterSpacing:0.05},
  pearl:{fill:'gradient',grad:['#ffffff',color,'#8e87cd']},
  light:{glow:32,glowColor:color},rgb:{rgbSplit:23},
});
export const motionNames = {...Object.fromEntries(lines.map(([name,,,,,id])=>['motion-'+id,name])),...Object.fromEntries(moreMotions.map(m=>[m.key,m.name]))};
export const kineticTemplates = lines.map(([name,text,font,color,size,id,finish])=>({
  name,text,cat:'Animés',style:{ font,color,size,strokeW:0,weight:800,textAnim:'motion-'+id,...finishes(color)[finish] },
}));
const units = new Map(lines.map((row,i)=>['motion-'+row[5],['letter','mask','word','letter','line'][Math.floor(i/10)]]));
export const motionUnit = key => units.get(key) || moreUnit(key);
export const introLength = 1.35;
const clamp = v=>Math.max(0,Math.min(1,v));
const sin = Math.sin, pi = Math.PI;

// Appelé dans une paire save/restore du moteur de texte.
export function animateUnit(ctx,key,t,i,count,x,y,w,h,em,colors) {
  if (t >= introLength) return;
  if (moreUnit(key)) return animateMore(ctx,key,t,i,count,x,y,w,h,em,colors);
  const id = key.slice(7), dir = i%2 ? -1 : 1;
  const order = count>1 ? i/(count-1) : 0;
  const seed = Math.abs(sin((i+1)*78.233));
  const delay = id==='dust'||id==='pixel' ? seed : id==='fan'||id==='magnet' ? Math.abs(order*2-1) :
    id==='fly'||id==='relay' ? 1-order : order;
  const p = clamp((t-delay*Math.min(0.65,(count-1)*0.12))/(count>1 ? 0.7 : 1.05));
  if (p>=1) return;
  const u=1-p, q=u**3, a=sin(p*pi), spring=sin(p*3.5*pi)*u*u;
  const ease=1-q, half=w/2, tall=h/2;
  let dx=0,dy=0,sx=1,sy=1,angle=0,skew=0,alpha=clamp(p*4);
  ctx.translate(x,y);
  const mask=(left,top,width,height)=>{
    ctx.beginPath();ctx.rect(left,top,width,height);ctx.clip();
  };
  switch(id) {
    case 'cascade': dy=-1.3*q+spring*0.36; angle=-q*0.3; break;
    case 'fly': dy=0.9*q; angle=q*0.45; dx=-0.42*a; alpha=ease; break;
    case 'accordion': sx=ease; dx=(0.5-order)*q*2; sy=1+0.28*a; break;
    case 'tide': dy=0.65*q+sin(p*2*pi)*u*0.46; angle=0.18*spring; break;
    case 'rubber': sx=1+0.55*spring; sy=1-0.65*spring-q; dy=q*0.5; break;
    case 'gravity': dy=-1.15*(1-p*p)*u; sy=1-0.25*sin(pi*p)**8; break;
    case 'fan': angle=(order-0.5)*2.1*q; dy=0.65*q; sx=sy=ease; break;
    case 'domino': angle=-pi/2*q; dx=-0.45*q; dy=0.43*q; break;
    case 'dust': dx=dir*q*seed; dy=(seed-0.5)*q*2.7; angle=dir*1.1*q; sx=sy=ease; break;
    case 'spring': sx=sy=1-q+0.8*spring; dy=-0.35*a; break;
    case 'curtain': mask(-half*ease,-tall,w*ease,h); break;
    case 'horizon': mask(-half,-tall*ease,w,h*ease); sx=1+0.15*q; break;
    case 'diagonal': ctx.transform(1,0,-0.46,1,0,0); mask(-half-tall,-tall,(w+h)*ease,h);ctx.transform(1,0,0.46,1,0,0);dx=-q;break;
    case 'sun': mask(-half,-tall,w,h*ease);dy=q;break;
    case 'iris': ctx.beginPath();ctx.arc(0,0,Math.hypot(w,h)*ease/2,0,pi*2);ctx.clip();break;
    case 'blinds': ctx.beginPath();for(let j=0;j<6;j++)ctx.rect(-half+j*w/6,-tall,w/6*ease+0.5,h);ctx.clip();break;
    case 'split': ctx.beginPath();ctx.rect(-half,-tall,w*ease,tall);ctx.rect(half-w*ease,0,w*ease,tall);ctx.clip();break;
    case 'slash': ctx.rotate(-0.2);mask(-w,-tall*2,w*2,h*4*ease);ctx.rotate(0.2);skew=-q*0.5;break;
    case 'sweep': mask(half-w*ease,-tall,w,h); dx=0.6*q; break;
    case 'slit': mask(-half,-tall*ease,w,h*ease);sy=1.6-0.6*ease;break;
    case 'steps': dy=0.8*q;sy=ease;break;
    case 'beat': sx=sy=1+0.45*spring-q;break;
    case 'scissor': dx=dir*q*1.9; dy=dir*q*0.26;break;
    case 'brake': dx=1.6*q-0.22*spring;skew=-0.39*q;break;
    case 'leap': dy=0.85*q-0.55*a;angle=dir*spring*0.3;break;
    case 'waltz': angle=dir*q*0.48;dx=0.3*a*dir;dy=0.9*q;alpha=ease;break;
    case 'swell': dy=0.55*spring;sy=1-0.45*q;sx=1+0.25*q;break;
    case 'blocks': sy=1-1.9*q;dy=dir*q*0.6;break;
    case 'relay': dx=-1.3*q; sx=1+0.35*a;break;
    case 'period': sx=sy=1+q*0.65;alpha=p*p*(3-2*p);break;
    case 'pulse': sx=sy=1+0.56*spring;alpha=clamp(p*3+spring*0.5);break;
    case 'scan': mask(-em,-em,em*2,em*2*ease);dy=-q*0.36;break;
    case 'offset': dx=dir*Math.round(q*6)*0.12;dy=-dir*q*0.42;break;
    case 'pixel': sx=sy=Math.ceil(ease*5)/5;dy=Math.round(q*5)*0.14;break;
    case 'volt': skew=dir*spring;alpha=clamp(p*3)*(p<0.44 && Math.floor(p*18)%2 ? 0.22 : 1);break;
    case 'orbit': dx=sin(2*pi*p)*u*0.65;dy=-Math.cos(2*pi*p)*u*0.65;angle=q*1.5;break;
    case 'freq': sy=1+sin(5*pi*p)*u*0.72;dy=-dir*0.23*u;break;
    case 'echo': sx=sy=1+0.7*q;dx=-0.45*q;alpha=p;break;
    case 'magnet': dx=(order-0.5)*q*3;angle=dir*0.27*a;break;
    case 'laser': sy=ease; sx=1+1.4*q;dy=0.6*q;break;
    case 'credits': dy=0.8*u*u;alpha=p*p*(3-2*p);break;
    case 'news': mask(-half,-tall,w,h);dx=dir*1.4*q;skew=-q*0.3;break;
    case 'chapter': mask(-half,-tall,w*ease,h);dy=dir*0.1*a;break;
    case 'poster': sy=ease+spring*0.42;dy=dir*q*0.45;break;
    case 'poem': angle=dir*0.09*u*u;dy=0.38*u;alpha=p;break;
    case 'lift': mask(-half,-tall,w,h);dy=h/em*q;break;
    case 'mirror': sx=1-2*q;dy=dir*0.5*q;break;
    case 'print': sy=1+0.3*spring;angle=dir*0.14*q;dx=0.26*spring;break;
    case 'wide': sx=0.52+0.48*ease;sy=1+0.2*q;alpha=ease;break;
    case 'finale': sx=sy=1.22-0.22*ease;alpha=sin(p*pi/2)**2;break;
  }
  ctx.globalAlpha *= alpha;
  ctx.translate(dx*em,dy*em);
  ctx.rotate(angle);
  ctx.transform(sx,0,skew,sy,0,0);
  ctx.translate(-x,-y);
}
