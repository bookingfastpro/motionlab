// Dessins vectoriels communs à Canvas et Skia. Les identifiants restent stables
// même si on réorganise le catalogue. Le temps est celui du média, en secondes.
import {motionKit,drawKit} from './motionKit.js'
const groups=[
 ['Identités','Space Grotesk','97f9cc','344cff','111a26','ffffff',[
  ['prism','Prisme de studio','Studio Azur','DIRECTION ARTISTIQUE'],
  ['signature','Signature ruban','Inès Martin','Photographe'],
  ['stack','Cartouche en relief','Le Collectif','MONTRÉAL · CANADA'],
  ['spot','Point de rencontre','On se retrouve','JEUDI 18 H'],
  ['seal','Sceau orbital','ÉDITION N° 08','Série limitée']]],
 ['Interfaces','Space Mono','66ffe5','5579ff','071625','f2fff9',[
  ['scan','Scanner de terrain','ZONE 04','ANALYSE TERMINÉE'],
  ['matrix','Matrice de points','CONNECTÉ','RÉSEAU LOCAL'],
  ['scope','Signal oscilloscope','108.4 MHz','RADIO LIBRE'],
  ['focus','Visée de précision','Mise au point','50 MM  /  F 1.8'],
  ['console','Console de bord','SYSTÈME PRÊT','Initialisation']]],
 ['Papeterie','DM Serif Display','fe6b4a','f7cc59','fff4dd','272027',[
  ['tape','Bande adhésive','À garder','dans un coin de la tête'],
  ['paper','Feuillets pliés','Le carnet','notes de terrain'],
  ['stamp','Cachet postal','Côte Ouest','15 septembre'],
  ['mark','Passage surligné','Une idée simple','Extrait de la semaine'],
  ['tag','Étiquette à fil','Fait main','Pièce unique']]],
 ['Pop découpée','Fredoka','ffb1e2','faff70','341b63','ffffff',[
  ['burst','Explosion sérigraphiée','INCROYABLE','ÉDITION POP'],
  ['roller','Patin à roulettes','En route !','On bouge'],
  ['popEye','Clin d’œil','Regarde ici','Juste une seconde'],
  ['fluid','Tache de peinture','Créatif','Sans limites'],
  ['ripple','Ondes acidulées','GOOD VIBES','Club du dimanche']]],
 ['Scène sonore','Unbounded','ff694e','ffdc64','211828','fff3ed',[
  ['vinyl','Pochette coulissante','Éclipse','FACE B · 03:15'],
  ['mix','Console de mixage','Session live','STUDIO B'],
  ['tuner','Tuner analogique','En stéréo','LE SON DU SOIR'],
  ['tower','Tours de son','Basses','MONTE LE VOLUME'],
  ['ticket','Pass concert','Portes ouvertes','SALLE 02   ·   19 H']]],
 ['Cinétique','Oswald','e9ff57','ff551c','20212b','ffffff',[
  ['sprint','Sprint graphique','PLUS VITE','SÉRIE 01'],
  ['lane','Couloir de course','DERNIER TOUR','PISTE 04'],
  ['medal','Médaille suspendue','PREMIÈRE PLACE','Record personnel'],
  ['race','Drapeau damier','ARRIVÉE','TEMPS OFFICIEL'],
  ['chrono','Chrono haute vitesse','00:42.8','MEILLEUR TEMPS']]],
 ['Lumière','Syne','c0aaff','64f1fa','17112f','ffffff',[
  ['halo','Anneau chromatique','Halo','Nuit boréale'],
  ['crystal','Cristal facetté','Réfraction','PRISME N° 01'],
  ['dawn','Aube synthétique','Après minuit','05:47'],
  ['trace','Traînées polaires','Onde de choc','Fréquence libre'],
  ['portal','Portail de verre','Traversée','UN AUTRE MONDE']]],
 ['Infographies','Onest','7c55ff','ff755c','f4f3fc','241d3f',[
  ['trend','Courbe et jalons','Audience','Sur les 30 derniers jours',78],
  ['dial','Jauge double','Objectif','Cette semaine',82],
  ['tiles','Grille de progression','Achèvement','Phase 03',65],
  ['ratio','Balance comparative','Part du total','Catégorie A',62],
  ['stair','Marches en volume','Cap atteint','Objectif annuel',94]]],
 ['Atelier','Playfair Display','cc632e','e6bc81','1b302c','fff1d2',[
  ['leaf','Branche dorée','Botanique','Collection sauvage'],
  ['flame','Flamme artisanale','L’atelier','Petites séries'],
  ['arch','Arc architectural','Les arches','Lumière du sud'],
  ['peak','Relief topographique','Altitude','2 470 m'],
  ['waves','Gravure marine','Au large','Atlantique nord']]],
 ['Diffusion','Montserrat','fa416e','4c72ff','14152b','ffffff',[
  ['onair','Antenne en direct','EN DIRECT','Depuis les coulisses'],
  ['bulletin','Bulletin déroulant','À LA UNE','Le point du jour'],
  ['duet','Conversation à deux','ENTRETIEN','ÉPISODE 12'],
  ['replay','Retour instantané','REPLAY','Sous un autre angle'],
  ['endcard','Générique à volets','À bientôt','Merci d’avoir regardé']]]
]
export const motionArt=[...motionKit,...groups.flatMap(([cat,font,a,b,bg,fg,rows],family)=>rows.map(([key,name,text,detail,value],variant)=>{
  const id='design-'+key
  return {id,key,widget:true,design:true,cat,name,text,family:12+family,variant,
    clip:{out:4,animOut:{type:'fade',dur:.32}},
    style:{element:id,font,detail,value,color:'#'+a,secondary:'#'+b,ink:'#'+fg,panel:'#'+bg,animSpeed:1}}
}))]
const tau=Math.PI*2,{sin,cos}=Math
const clamp=x=>Math.min(1,Math.max(0,x))
const ease=x=>1-(1-clamp(x))**3
export function drawDesign(g,c,local,W,H,item){
  if(item.kit)return drawKit(g,c,local,W,H,item)
  const s=c.style,A=s.color,B=s.secondary,F=s.ink,P=s.panel
  const t=clamp((local-c.in)*s.animSpeed/1.48)
  const p=ease(t*2.35),q=ease((t-.13)*1.75),v=ease((t-.25)/.75)
  const pulse=sin(t*Math.PI),a=t*tau,drift=sin(a*1.5)*(1-t)
  const cx=W*(.5+c.x),cy=H*(.5+c.y),k=Math.min(W*.9/520,H*.82/250)*c.scale
  const family=item.family-12,T=c.text,D=s.detail
  const at=(x,y,r,z,fn)=>{g.save();g.translate(x,y);g.rotate(r);g.scale(z,z);fn();g.restore()}
  function box(x,y,w,h,r,col){
    if(w<=0||h<=0)return
    g.fillStyle=col;g.beginPath();g.roundRect(x,y,w,h,Math.min(w/2,h/2,r));g.fill()
  }
  function dot(x,y,r,col){if(r>0){g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=col;g.fill()}}
  function ring(x,y,r,col,w=2,f=1,start=-Math.PI/2){
    if(f<=0)return
    g.beginPath();g.arc(x,y,r,start,start+f*tau);g.strokeStyle=col;g.lineWidth=w;g.stroke()
  }
  function path(col,width,...pts){
    g.beginPath();g.moveTo(pts[0],pts[1])
    for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1])
    if(width){g.strokeStyle=col;g.lineWidth=width;g.stroke()}
    else{g.closePath();g.fillStyle=col;g.fill()}
  }
  function grad(x,y,x1,y1,from=A,to=B){
    const l=g.createLinearGradient(x,y,x1,y1);l.addColorStop(0,from);l.addColorStop(1,to);return l
  }
  function text(str,x,y,size,width,col=F,align='left',face=s.font){
    if(!str||width<1)return
    g.font='800 '+size+'px "'+face+'", sans-serif';g.textAlign=align;g.textBaseline='middle'
    g.fillStyle=col;g.fillText(str,x,y,width)
  }
  function pair(x,y,w,sz=37,align='left'){
    text(T,x,y-(1-q)*23,sz,w,F,align)
    text(D,x,y+sz*.64+13+(1-v)*16,15,w,F,align)
  }
  function ticks(x,y,r,n,col,arc=1){
    for(let i=0;i<n;i++)at(x,y,arc*tau*i/n,1,()=>box(-1,-r,2,i%5?5:12,1,col))
  }
  function star(x,y,r,col){
    at(x,y,drift,1,()=>path(col,0,-r,0,-.2*r,-.2*r,0,-r,.2*r,-.2*r,r,0,.2*r,.2*r,0,r,-.2*r,.2*r))
  }
  function card(radius=24,w=464,h=148){
    box(-w/2,-h/2+6,w,h,radius,'#00000038')
    box(-w/2,-h/2,w,h,radius,P)
  }
  function repeat(n,f){for(let i=0;i<n;i++)f(i,ease((t-i/n*.45)*2))}
  g.save();g.translate(cx,cy);g.scale(k,k);g.globalAlpha*=c.opacity*clamp(t*10)
  g.lineJoin='round';g.lineCap='round'
  // Chaque famille a son propre geste : glissement, ouverture, tampon, ressort…
  const scale=[1,.94+.06*p,.82+.18*p,.65+.35*p+.14*drift,1,1,.75+.25*p,.9+.1*p,1,1][family]
  g.translate([-90,0,0,0,60,-140,0,0,0,0][family]*(1-p),[0,28,-52,0,0,0,0,55,36,-32][family]*(1-p))
  g.rotate([0,0,-.2,.23,0,-.055,0,0,0,0][family]*(1-p));g.scale(scale,scale)
  switch(item.key){
    case 'prism':
      box(-211,-54,435,118,20,P);box(-82,-54,281*q,4,2,A)
      at(-166,3,(1-q)*2,1,()=>{path(B,0,-65,0,0,-70,66,0,0,70);path(A,0,-65,0,0,-70,0,20);path(F,0,0,20,66,0,0,70)})
      pair(-75,-12,267);break
    case 'signature':
      at(0,0,-.048,1,()=>{box(-222,-59,444,118,59,P);repeat(4,(i,f)=>ring(-158,0,11+i*8,i%2?A:B,4,f*.77,a*(1-f)+i))
        pair(-93,-16,277,39);path(A,3,-90,12,-90+249*v,8);star(204,-38,22*q,B)});break
    case 'stack':
      repeat(3,(i,f)=>at(0,(i-1)*13+(1-f)*32,(i-1)*.056,1,()=>box(-199,-54,398,108,11,[A,B,P][i])))
      at(0,13,.056,1,()=>{pair(-167,-14,280);repeat(3,(i,f)=>box(131+13*i,-20,7,40*f,3,A))});break
    case 'spot':
      box(-156,-60,386,120,18,P);pair(-116,-15,322)
      repeat(3,(i,f)=>ring(-185,0,20+i*14,i%2?B:A,4,f));dot(-185,0,11+6*pulse,A);path(A,3,-170,0,-133,0);break
    case 'seal':
      card(12,420,108);pair(-74,-13,261,33)
      at(-152,0,1.3*(q-1),1,()=>{dot(0,0,73,B);ticks(0,0,68,40,P);dot(0,0,46,A);star(0,0,36*v,P)});break
    case 'scan':
      card(14);repeat(9,(i,f)=>box(-205+i*12,-42,5,84*f,2,i%3?A:B))
      box(-213+112*v,-55,4,110,2,F);pair(-75,-12,284,31);box(-74,42,243*v,4,2,grad(-74,42,170,42));break
    case 'matrix':
      card(30);repeat(42,(i,f)=>dot(-198+i%7*15,-38+Math.floor(i/7)*15,5*f,i%5===0?B:A));pair(-70,-12,276,33);break
    case 'scope':
      card(22,454,184);pair(-195,-48,360,29)
      repeat(52,(i,f)=>{const h=2+f*32*Math.abs(sin(i*.26+a)*cos(i*.69));box(-200+i*7.8,39-h,4,h*2,2,i<52*v?A:B)})
      dot(186,-46,7+5*drift,B);break
    case 'focus':
      card(6,416,140)
      repeat(4,(i,f)=>at(i%2?217:-217,i<2?-78:78,0,1,()=>path(A,5,0,(i<2?31:-31)*f,0,0,(i%2?-41:41)*f,0)))
      ring(-146,0,36,B,6,q);path(A,2,-187,0,-105,0);path(A,2,-146,-41,-146,41);pair(-78,-13,257,31);break
    case 'console':
      card(17,424,166);repeat(3,(i,f)=>dot(-184+i*21,-58,6*f,[B,A,F][i]))
      box(-210,-39,420,1,0,A);path(B,5,-181,-15,-164,0,-181,15)
      text(T.slice(0,Math.ceil(q*T.length)),-140,0,29,306);text(D,-140,45,17,280);box(153,43,32*v,6,2,A);break
    case 'tape':
      at(0,0,-.055,1,()=>{card(2,394,128);pair(-146,-13,310)
        repeat(2,(i,f)=>at(i?180:-180,i?51:-51,-.72,1,()=>box(-66,-17,132*f,34,2,i?B:A)))});break
    case 'paper':
      repeat(3,(i,f)=>at(0,7-i*4,(i-1)*.075+(1-f)*.28,1,()=>box(-182,-71,364,142,6,[A,B,P][i])))
      at(0,-1,.075,1,()=>{pair(-149,-14,269,41);path(A,0,136,71,182,25,182,71);path(B,0,136,71,182,25,136,25)});break
    case 'stamp':
      at(0,0,-.08,1,()=>{card(1,370,134);repeat(2,i=>repeat(19,j=>dot(-180+j*20,i?67:-67,6,P)))
        pair(-154,-11,227,35);ring(124,0,45,A,4,v);ring(124,0,34,B,3,q);star(124,0,25*q,A)});break
    case 'mark':
      card(5,406,148);at(0,-14,-.024,1,()=>{box(-174,-17,348*q,42,3,B);text(T,0,0,42,328,F,'center')})
      text(D,0,38,19,300,F,'center');path(A,4,-66,57,-66+132*v,54);break
    case 'tag':
      at(0,0,.06+drift*.22,1,()=>{path(B,6,-180,0,-214,-39,-246,-32,-238,-1,-180,0)
        path(P,0,-201,0,-143,-67,201,-67,201,67,-143,67);dot(-154,0,12,A);dot(-154,0,6,B)
        pair(-112,-14,250);repeat(8,(i,f)=>box(155+i*4,-38,i%3?1:3,76*f,1,A))});break
    case 'burst':{
      const spikes=[]
      repeat(36,i=>{const r=i%2?.76:1;spikes.push(231*r*cos(i*tau/36),115*r*sin(i*tau/36))})
      path(B,0,...spikes);at(0,0,-.09,.92,()=>{path(A,0,...spikes);box(-178,-53,356,106,38,P);pair(0,-13,313,42,'center')});break}
    case 'roller':
      at(0,0,-.08,1,()=>{card(26,378,110);pair(-149,-12,305);repeat(2,(i,f)=>{dot(i?115:-115,66,32*f,A);ring(i?115:-115,66,19,P,5,f,a);dot(i?115:-115,66,9,B)})})
      repeat(3,(i,f)=>box(-244,-23+i*22,(38+i*13)*f,8,4,B));break
    case 'popEye':
      card(72,456,144);repeat(2,(i,f)=>at(-174+i*55,0,.16,1,()=>{box(-26,-40,52,80*f,26,i?B:A);dot(6+10*drift,0,13*f,P);dot(11+10*drift,-5,4*f,F)}))
      pair(-57,-13,248);break
    case 'fluid':
      repeat(11,(i,f)=>dot(180*cos(i*tau/11),57*sin(i*tau/11),f*(i%2?43:53),i%3?A:B))
      box(-193,-65,386,130,65,P);pair(0,-15,316,44,'center');star(191,-68,27*v,B);break
    case 'ripple':
      repeat(6,(i,f)=>at(0,0,(i-3)*.035,f,()=>box(-225+11*i,-93+9*i,450-22*i,186-18*i,84,[B,P,A,B,A,P][i])))
      pair(0,-12,305,36,'center');break
    case 'vinyl':
      card(15,392,126);dot(-103+44*v,0,74,F);repeat(8,(i,f)=>ring(-103+44*v,0,25+i*6,P,5,f))
      dot(-103+44*v,0,19,B);dot(-103+44*v,0,5,P);box(-224,-74,128,148,5,grad(-224,-74,-95,74));star(-160,0,52*q,P)
      pair(29,-12,154,29);break
    case 'mix':
      card(26,450,158);repeat(4,(i,f)=>{const x=-190+35*i;box(x,-50,4,100,2,F);box(x-10,39-f*[64,32,84,53][i],24,15,4,i%2?B:A)})
      pair(-46,-13,239,30);break
    case 'tuner':
      card(52,446,150);ticks(-146,0,56,36,A);dot(-146,0,39,B)
      at(-146,0,v*4,1,()=>path(P,5,0,0,0,-34));pair(-63,-14,244,31)
      repeat(20,(i,f)=>box(-62+i*12,43,9*f,4,2,i<16?A:B));break
    case 'tower':
      card(12);repeat(2,i=>{const x=i?180:-180;box(x-35,-58,70,116,12,i?B:A);dot(x,-29,14,P);dot(x,21,28+3*drift,P);ring(x,21,17,F,2,q)})
      pair(0,-16,246,40,'center');break
    case 'ticket':
      at(0,0,-.06,1,()=>{card(13,442,134);box(112,-67,109,134,13,B);pair(-190,-13,273,28)
        repeat(22,(i,f)=>box(135+i*3,-43,i%3?1:3,f*86,0,P));repeat(8,i=>dot(112,-55+16*i,3,A))});break
    case 'sprint':
      at(0,0,-.07,1,()=>{card(4);repeat(4,(i,f)=>{const x=-174+i*24;path(i===3?B:A,0,x-45*f,45,x-19*f,45,x+18,-45,x,-45)})
        pair(-58,-17,248,50)});break
    case 'lane':
      card(70,468,144);repeat(3,(i,f)=>ring(-152,0,29+i*12,i===1?B:A,6,f*.85,1+drift));pair(-62,-15,264,44);break
    case 'medal':
      card(10,412,120);repeat(2,i=>path(i?A:B,0,-143,18,i?-207:-77,-96,i?-162:-122,-96,-117,18))
      dot(-142,22,55*q,B);dot(-142,22,43*q,A);star(-142,22,35*v,P);pair(-65,-14,247,40);break
    case 'race':
      card(9,448,130);repeat(25,(i,f)=>box(-206+i%5*20,-50+Math.floor(i/5)*20,20,20*f,0,i%2?B:A))
      pair(-73,-17,273,48);break
    case 'chrono':
      card(22,436,158);ticks(-138,0,60,48,F);ring(-138,0,41,A,10,.79*v)
      at(-138,0,v*5,1,()=>path(B,6,0,0,0,-36));pair(-49,-14,233,54);break
    case 'halo':
      card(80,418,126);repeat(5,(i,f)=>at(0,0,(i-2)*.063+drift*.1,1,()=>{
        g.scale(2.64,1);ring(0,0,76+i*2,i%2?B:A,1.3,f,i)}))
      pair(0,-15,298,45,'center');break
    case 'crystal':
      card(20,428,134);repeat(6,(i,f)=>at(-144,0,i*tau/6+drift,f,()=>path(grad(0,0,58,66,i%2?B:A,F),0,0,0,0,-68,59,-34)))
      pair(-54,-15,236,36);break
    case 'dawn':
      card(22,420,190);dot(0,-44+60*(1-q),46,grad(0,-92,0,0));box(-205,-12,410,96,11,P)
      repeat(4,(i,f)=>box(-176*f,-24+6*i,352*f,3,1,i%2?B:A));pair(0,24,342,36,'center');break
    case 'trace':
      card(15);repeat(8,(i,f)=>{const pts=[];repeat(35,j=>pts.push(-212+j*4,-50+i*12+sin(a+j/7+i*.23)*12*f))
        path(i%2?A:B,3,...pts)});pair(-48,-14,252,31);break
    case 'portal':
      card(21,468,158);repeat(9,(i,f)=>at(-148,0,i*.16+drift,f,()=>{const l=59-i*4;path(i%2?A:B,2,-l,-l,l,-l,l,l,-l,l,-l,-l)}))
      pair(-53,-15,260,36);break
    case 'trend':case 'dial':case 'tiles':case 'ratio':case 'stair':{
      const level=(s.value??0)*v/100
      card(21,468,188);pair(-202,-49,227,29);text(Math.round(100*level)+' %',-202,43,49,164,A)
      if(item.key==='trend'){
        const pts=[]
        repeat(7,(i,f)=>{const x=40+i*26,y=54-f*[10,51,31,93,76,108,119][i]*level;pts.push(x,y);dot(x,y,7,B)})
        path(A,4,...pts)
      }else if(item.key==='dial'){
        ring(120,1,65,B,12,q*.8,-1.3*Math.PI);ring(120,1,47,A,19,level*.8,-1.3*Math.PI);dot(120,1,9,P);star(120,1,19*q,F)
      }else if(item.key==='tiles'){
        repeat(48,(i,f)=>box(30+i%8*22,-62+Math.floor(i/8)*22,18*f,18*f,5,i<48*level?A:B))
      }else if(item.key==='ratio'){
        repeat(2,i=>{const x=57+i*80,h=108*(i?1-level:level)
          box(x,-65,54,130,27,'#8787984a');box(x,55-h,54,h+10,27,i?A:B)})
      }else repeat(5,(i,f)=>{
        const x=34+i*33,y=47-(20+i*26)*level
        box(x,y,24,64-y,0,A);path(B,0,x,y,x+8,y-7,x+32,y-7,x+24,y);path(F,0,x+24,y,x+32,y-7,x+32,57,x+24,64)
      })
      break}
    case 'leaf':
      card(82,448,163);path(B,3,-178,57,-126,-49)
      repeat(6,(i,f)=>at(-175+i*8,47-i*16,i%2?1.1:-1.6,f,()=>{g.scale(.48,1);dot(0,-20,22,i%2?B:A)}))
      pair(-59,-12,249,38);break
    case 'flame':
      card(19,398,146);box(-165,-5,68,61,6,B)
      at(-131,-35,.75+drift*.2,q,()=>box(-19,-19,38,38,4,A));dot(-131,-27,15*v,F)
      pair(-67,-16,231,42);break
    case 'arch':
      card(14,454,158);repeat(4,(i,f)=>{const r=53-i*12;ring(-147,0,r,i%2?A:B,6,.5*f,Math.PI)
        for(const z of [-1,1])box(-150+z*r,0,6,54*f,2,i%2?A:B)})
      pair(-56,-14,263,38);break
    case 'peak':
      card(40,442,137);repeat(3,(i,f)=>{const x=-197+i*36;path([B,A,F][i],0,x,38,x+43,38-f*[80,108,70][i],x+75,38)})
      pair(-23,-14,210,39);break
    case 'waves':
      card(61,414,156);repeat(6,(i,f)=>{const pts=[];repeat(42,j=>pts.push(-179+j*3,45-i*17+sin(j*.21+a)*10*f));path(i%2?A:B,4,...pts)})
      pair(-26,-15,192,42);break
    case 'onair':
      card(68);repeat(3,(i,f)=>{for(const z of [-1,1])ring(-150,0,25+i*14,i%2?A:B,7,.25*f,z===1?-.77:2.37)})
      dot(-150,0,14*q,A);pair(-70,-12,266,38);break
    case 'bulletin':
      box(-221,-61,442,123,6,P);box(-221,-61,17,123,5,A);box(-197,57,418*v,5,0,B)
      repeat(3,(i,f)=>at(125+25*i,0,0,f,()=>path(i%2?A:B,9,-7,-19,11,0,-7,19)));pair(-176,-16,249,37);break
    case 'duet':
      card(26,466,156);repeat(2,(i,f)=>at(-166+i*40,-14+32*i,0,f,()=>{
        box(-46,-32,92,64,22,i?A:B);path(i?A:B,0,10,27,33,45,33,23);repeat(3,j=>dot(-16+16*j,0,5,P))}))
      pair(-54,-13,258,32);break
    case 'replay':
      card(30,420,150);ring(-133,0,49,B,7,v*.88,.45);repeat(2,(i,f)=>at(-115-26*i,0,0,f,()=>path(A,0,0,-19,-25,0,0,19)))
      pair(-46,-14,211,41);break
    case 'endcard':
      repeat(2,(i,f)=>at(i?195:-195,0,0,f,()=>box(-45,-76,90,152,14,i?B:A)))
      box(-208,-67,416,134,14,P);pair(0,-14,351,39,'center')
      repeat(3,(i,f)=>box(-64+i*46,48,38*f,4,2,i===1?A:B));break
  }
  g.restore()
  return {x:cx-260*k,y:cy-125*k,w:520*k,h:250*k}
}
