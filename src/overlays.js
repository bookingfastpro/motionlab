// Formes vectorielles communes au canvas et à Skia. Les coordonnées sont
// exprimées en 400 unités sur le petit côté, les bords suivent le format.
import {moreFamilies,moreColors,drawMoreOverlay} from './overlaysMotion.js';

const families=[...moreFamilies,
  ['Cadres','ffcf82','fff5e0',[
    ['gallery','Galerie dorée'],['arch','Arche art déco'],['porthole','Hublot marin'],['ribbon','Rubans croisés'],['ticket','Billet perforé']]],
  ['Cinéma','fff4d8','ff8055',[
    ['film','Pellicule 35 mm'],['record','Témoin caméra'],['letterbox','Ouverture scope'],['leader','Amorce de bobine'],['scratch','Celluloïd usé']]],
  ['Optique','ffb881','a9dbff',[
    ['leak','Fuite ambrée'],['anamorphic','Lame anamorphique'],['iris','Diaphragme'],['caustic','Reflets de piscine'],['spectrum','Verre irisé']]],
  ['Atmosphères','acdfff','fff3d3',[
    ['snow','Neige légère'],['fog','Brume au sol'],['ember','Braises montantes'],['aurora','Aurore boréale'],['comet','Pluie de météores']]],
  ['Botanique','b5e3a9','ffe4b6',[
    ['palm','Ombres de palmes'],['petals','Fleurs de cerisier'],['laurel','Lauriers'],['fireflies','Lucioles'],['dandelion','Aigrettes au vent']]],
  ['Célébration','ffd35e','ff7ba7',[
    ['confetti','Canon à confettis'],['firework','Feu de fête'],['streamers','Serpentins'],['hearts','Envol de cœurs'],['sparkles','Diamants scintillants']]],
  ['Annotations','ffee66','ffffff',[
    ['pointer','Flèche manuscrite'],['marker','Coup de surligneur'],['pin','Épingle de carte'],['route','Itinéraire pointillé'],['callout','Ligne de renvoi']]],
  ['Interfaces','59edd8','d3faff',[
    ['radar','Balayage radar'],['scan','Scanner biométrique'],['horizon','Horizon artificiel'],['circuit','Carte logique'],['satellite','Télémétrie orbitale']]],
  ['Musique','ff75cf','78e4ff',[
    ['equalizer','Égaliseur stéréo'],['vinyl','Disque microsillon'],['wave','Oscilloscope'],['speaker','Onde de basse'],['keys','Clavier lumineux']]],
  ['Abstrait','ad99ff','76f3ed',[
    ['contour','Courbes de relief'],['mesh','Grille en perspective'],['ripple','Rosace cinétique'],['shards','Éclats de verre'],['tunnel','Tunnel géométrique']]]
];
export const overlays=families.flatMap(([cat,a,b,items])=>items.map(([key,name])=>{
  const id='overlay-'+key;
  const color=({ember:'ff7038',aurora:'57ffc5',petals:'ffb1c6',fireflies:'ecff76',hearts:'ff547c',record:'ffffff',vinyl:'f2cf89',...moreColors})[key]||a;
  return {id,key,cat,name,accent:true,overlay:true,
    style:{element:id,color:'#'+color,secondary:'#'+b,animSpeed:1},
    clip:{out:3,animOut:{type:'fade',dur:.28}}};
}));

const {sin,cos,PI}=Math,T=2*PI;
const wrap=v=>v-Math.floor(v);
const rand=i=>wrap(sin(i*47.7+6.13)*24371.6);
const unit=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-unit(x))**3;
const polar=(a,r)=>[cos(a)*r,sin(a)*r];
const points=(n,fn)=>Array.from({length:n},(_,i)=>fn(i/(n-1),i));

export function drawOverlay(g,c,local,W,H,key){
  const k=Math.min(W,H)*c.scale/400;
  if(!(k>0))return null;
  const x=W*(.5+c.x),y=H*(.5+c.y),w=W*c.scale/(2*k),h=H*c.scale/(2*k);
  const a=c.style.color,b=c.style.secondary||'#ffffff';
  const t=Math.max(0,local-c.in)*(c.style.animSpeed||1),p=ease(t*2.1),f=t*T/3.6;
  const pulse=.5+.5*cos(f*3),u=w-19,v=h-19;
  g.save();g.translate(x,y);g.scale(k,k);g.lineCap='round';g.lineJoin='round';
  const alpha=g.globalAlpha*c.opacity*ease(t*7);
  function ink(color,o){g.globalAlpha=alpha*unit(o);g.strokeStyle=color;g.fillStyle=color;}
  function path(ps,color=a,size=1.5,o=1,fill=false){
    ink(color,o);g.lineWidth=size;g.beginPath();g.moveTo(...ps[0]);
    for(let i=1;i<ps.length;i++)g.lineTo(...ps[i]);
    if(fill){g.closePath();g.fill();}else g.stroke();
  }
  const line=(x,y,X,Y,...args)=>path([[x,y],[X,Y]],...args);
  const shape=(ps,col,o)=>path(ps,col,1,o,true);
  function rect(x,y,W,H,col=a,o=1){ink(col,o);g.fillRect(x,y,W,H);}
  function ring(x,y,r,col=a,size=1.5,o=1,start=0,len=T){
    ink(col,o);g.lineWidth=size;g.beginPath();g.arc(x,y,r,start,start+len);g.stroke();
  }
  function dot(x,y,r,col=a,o=1){
    ink(col,o);g.beginPath();g.arc(x,y,r,0,T);g.fill();
  }
  function glow(x,y,r,col=a,o=1,sx=1,sy=1){
    const grad=g.createRadialGradient(0,0,0,0,0,r);
    grad.addColorStop(0,col);grad.addColorStop(.35,col+'88');grad.addColorStop(1,col+'00');
    g.save();g.translate(x,y);g.scale(sx,sy);rect(-r,-r,r*2,r*2,grad,o);g.restore();
  }
  function star(x,y,r,col,o,angle=0){
    shape(points(9,(_,i)=>{const [X,Y]=polar(angle+i*T/8,i%2?r*.2:r);return [x+X,y+Y];}),col,o);
  }
  const sides=[-1,1];
  const corners=fn=>{for(const i of sides)for(const j of sides)fn(i,j);};
  switch(key){
    case 'gallery':
      corners((i,j)=>{
        path([[i*u*(1-p),j*v],[i*u,j*v],[i*u,j*v*(1-p)]],a,1.3);
        path([[i*(u-47),j*(v-6)],[i*(u-6),j*(v-6)],[i*(u-6),j*(v-47)]],b,.8);
        star(i*(u-12),j*(v-12),7+2*sin(f*2),b,.95);
      });
      glow(u*sin(f),-v,18,b,.9,2,.4);break;
    case 'arch':
      for(let j=0;j<4;j++){
        const r=u-j*6,rise=Math.min(u,v),d=-v+rise;
        path(points(65,q=>[-r*cos(PI*q*p),d-(rise-j*6)*sin(PI*q*p)]),j===0?b:a,1,.95-j*.16);
        for(const i of sides)line(i*r,d,i*r,d+(v-d)*p,a,j===0?2:.8,.8);
      }
      for(let j=-4;j<=4;j++)line(j*7,-v+22,j*7,-v+33+14*cos(j*.39)*p,b,1.5);
      star(0,-v+56,8+2*sin(f*2),b,1);break;
    case 'porthole':
      ring(0,0,164,a,1.4);ring(0,0,172,b,.8,.65);
      for(let j=0;j<72;j++){
        const z=j*T/72+f*.08;
        line(...polar(z,177),...polar(z,j%6?181:187),j%6?a:b,1.4,.85);
      }
      ring(0,0,158,b,3,.9,f,1.1);ring(0,0,158,a,3,.9,f+PI,1.1);break;
    case 'ribbon':
      for(const i of sides)for(let j=0;j<3;j++){
        const n=55+j*16+6*sin(f+j);
        line(i*(w-n),-i*h,i*w,-i*(h-n),j===1?b:a,j===0?12:4,.85);
      }break;
    case 'ticket':
      for(const i of sides){
        line(-u,i*v,u,i*v,a,1.5);
        for(let j=-v+12;j<v-4;j+=10)line(i*u,j,i*u,j+4,b,1.3,.8);
        dot(i*u,v-51,8,a,.85);
      }
      for(let j=-u;j<u-7;j+=13)line(j,v-51,j+7,v-51,b,1,.72);
      for(let j=0;j<47;j++)rect(-u+14+j*3,v-40,1+rand(j),17+10*rand(j),a,.88);
      line(-u+14+140*wrap(t*.6),v-42,-u+14+140*wrap(t*.6),v-8,b,2);break;
    case 'film':
      for(const i of sides){
        rect(-w,i*h-(i>0?23:0),2*w,23,'#0c0a10',.92);
        for(let j=-w-24+(t*56)%24;j<w;j+=24)rect(j,i*(h-12)-5,14,10,a,.85);
        line(-w,i*(h-25),w,i*(h-25),b,1,.75);
      }break;
    case 'record':
      corners((i,j)=>path([[i*(u-22),j*v],[i*u,j*v],[i*u,j*(v-22)]],a,2));
      dot(-u+22,-v+22,5,b,.35+.65*pulse);
      for(let j=0;j<6;j++)rect(u-48+j*5,-v+16,3,9,a,j<5?1:.4);
      for(let j=0;j<26;j++)rect(-u+16+j*4,v-19,2,7,j<15+7*sin(f*5)?a:b,.85);break;
    case 'letterbox':{
      const d=(.06+.14*p)*h;
      rect(-w,-h,2*w,d,'#07070b');rect(-w,h-d,2*w,d,'#07070b');
      for(const i of sides)line(-w,i*(h-d),w,i*(h-d),a,.7,.5);
      for(const i of sides)line(i*u,i*(h-d/2),i*(u-20-10*pulse),i*(h-d/2),b,1.5);break;
    }
    case 'leader':
      line(-w,0,w,0,b,.75,.66);line(0,-h,0,h,b,.75,.66);
      ring(0,0,121,a,2);ring(0,0,132,b,1);
      shape([[0,0],...points(48,q=>polar(-PI/2+q*T*wrap(t),120))],a,.2);
      line(0,0,...polar(-PI/2+t*T,181),a,3);dot(0,0,5,b);break;
    case 'scratch':
      for(let j=0;j<6;j++){
        const X=w*sin(j*91+.02*sin(17*t+j));
        line(X,-h,X+3,h,j%2?a:b,.5,.1+.19*rand(j+Math.floor(t*13)));
      }
      for(let j=0;j<60;j++){
        const seed=j+Math.floor(t*15)*67;
        dot((2*rand(seed)-1)*w,(2*rand(seed+4)-1)*h,.3+rand(j),j%3?a:b,.45);
      }break;
    case 'leak':
      glow(-w+25*sin(f),h*.45,290,a,.91,.72,1.8);
      glow(w,h*sin(f*.8),215,b,.66,.54,1.7);
      glow(-w+22,0,100,b,.6,.17,6);break;
    case 'anamorphic':{
      const X=w*.74*sin(f),Y=h*(-.28+.09*cos(f));
      glow(X,Y,105,a,.85,3.8,.07);glow(X,Y,57,b,.94);
      line(-w,Y,w,Y,b,1,.72);
      for(let i=1;i<6;i++)ring(-X*i*.26,-Y*i*.26,i*5,a,1,.28);
      break;
    }
    case 'iris':
      for(let i=0;i<9;i++){
        const z=f*.25+i*T/9,r=99+43*p+8*cos(f);
        shape([polar(z,r),polar(z+.69,r),polar(z+1.6,197),polar(z+.78,190)],i%2?a:b,.32);
        line(...polar(z,r),...polar(z+1.6,197),b,1,.8);
      }break;
    case 'caustic':
      for(let i=0;i<14;i++){
        const wave=points(62,q=>[(2*q-1)*w,h*((i-6.5)/7+.095*sin(q*16+f+i)+.05*cos(q*9-f))]);
        path(wave,a,7,.055);path(wave,i%3?b:a,1.2,.24);
      }break;
    case 'spectrum':
      g.rotate(-.43);
      for(let i=0;i<8;i++){
        const X=138*sin(f*.6)+i*13-44;
        glow(X,0,38,i%2?a:b,.46,.58,16);
        line(X,-600,X,600,b,.55,.3);
      }break;
    case 'snow':
    case 'ember':
    case 'petals':{
      const petals=key==='petals',hot=key==='ember';
      for(let i=0;i<(petals?28:76);i++){
        const n=rand(i+1),q=wrap(rand(i+68)+t*(.09+.18*n)),z=f*2+i*6;
        const X=w*(rand(i+9)*2-1)+sin(z*.5)*(petals?31:12),Y=(hot?-1:1)*h*(q*2-1);
        const col=i%3?a:b,o=sin(q*PI)*(.45+.54*n);
        if(petals){
          g.save();g.translate(X,Y);g.rotate(z*.45);g.scale(.45+.55*n,.4+.5*Math.abs(sin(z)));
          shape([[0,10],[-5,2],[-6,-6],[-3,-9],[0,-6],[3,-9],[6,-5],[5,3]],col,o);
          line(0,8,1,1,b,.8,o);g.restore();
        }else if(hot){
          if(i%3===0)glow(X,Y,12,col,o*.72);
          line(X,Y,X+sin(z)*2,Y+2+6*n,col,.8+n,o);
        }else{
          dot(X,Y,.6+2*n,col,o);
          if(i%6===0)glow(X,Y,8,col,.46*o);
        }
      }break;
    }
    case 'fog':
      for(let i=0;i<15;i++)glow(w*sin(i*1.9+f*.23),h*(.86+.12*cos(f+i)),135,i%3?a:b,.24,2.1,.5+.36*rand(i));
      break;
    case 'aurora':
      for(let i=0;i<85;i++){
        const q=i/84,X=(2*q-1)*w,Y=h*(-.6+.16*sin(q*8+f)+.09*cos(q*12-f));
        const length=65+52*rand(i);
        const grad=g.createLinearGradient(X,Y-length,X,Y+28),col=sin(q*10+f)>.15?a:b;
        grad.addColorStop(0,col+'00');grad.addColorStop(.8,col);grad.addColorStop(1,col+'00');
        rect(X,Y-length,2*w/84+1,length+28,grad,.16+.31*rand(i+8));
      }break;
    case 'comet':
      for(let i=0;i<12;i++){
        const q=wrap(i*.618+t*(.4+rand(i)*.27)),X=w*(1.4-2.8*q),Y=h*(rand(i)*2-1)+.46*w*(q-.5);
        const grad=g.createLinearGradient(X,Y,X+84,Y-14);
        grad.addColorStop(0,b);grad.addColorStop(.28,a);grad.addColorStop(1,a+'00');
        line(X,Y,X+84,Y-14,grad,1.3);glow(X,Y,8,b,.85);
      }break;
    case 'palm':
    case 'laurel':
      for(const i of sides){
        const palm=key==='palm';
        const stem=q=>palm?[i*(w-205*q),-h+110*q*q+sin(f)*8*q]:
          [i*(32+119*sin(q*2.15)),143-238*q];
        path(points(32,q=>stem(q*p)),a,2.2,.88);
        for(let j=1;j<=13;j++)for(const side of sides){
          const q=j/14,[X,Y]=stem(q),len=(palm?86:27)*ease((p-q)*6);
          const theta=palm?i*side*1.12-i*q*.7+(i>0?PI:0):i*side*.8-PI/2+i*.6*cos(q*3);
          const along=(n,s)=>[X+len*(n*cos(theta)-s*sin(theta)),Y+len*(n*sin(theta)+s*cos(theta))];
          shape([[X,Y],along(.36,-.16),along(.69,-.13),along(1,.08+.04*sin(f+q)),along(.5,.14)],side>0?a:b,palm?.51:.85);
        }
      }
      if(key==='laurel')star(0,140,11+pulse*3,b,1);break;
    case 'fireflies':
      for(let i=1;i<=29;i++){
        const X=.89*w*sin(i*41+.35*f),Y=.89*h*sin(i*88+.21*f),o=.5+.46*sin(i+3*f);
        glow(X,Y,12+9*rand(i),i%4?a:b,o);dot(X,Y,1.5,b,o);
      }break;
    case 'dandelion':
      for(let i=1;i<17;i++){
        const X=2*w*(wrap(rand(i)+t*.16)-.5),Y=h*.8*sin(i*16+f*.4);
        g.save();g.translate(X,Y);g.rotate(.65+.45*cos(i+f));
        line(0,0,0,22,a,1,.75);
        for(let j=-4;j<=4;j++)line(0,0,...polar(-PI/2+j*.33,12),b,.8,.8);
        g.restore();
      }break;
    case 'confetti':
      for(let i=0;i<78;i++){
        const q=wrap(t*.42+rand(i)),X=(i%2?1:-1)*w*(1-2*q*rand(i+8)),Y=h*(.93-6.8*q*(1-q)*(.36+.72*rand(i+1)));
        g.save();g.translate(X,Y);g.rotate(i+q*14);
        rect(-2,-5,1+4*Math.abs(cos(q*15+i)),10,i%3?a:b,sin(q*PI));g.restore();
      }break;
    case 'firework':
      for(let i=0;i<4;i++){
        const q=wrap(t*.62+i*.28),X=w*.68*cos(i*4),Y=h*.47*sin(i*9)-43;
        for(let j=0;j<28;j++){
          const z=j*T/28,d=(55+47*rand(j))*ease(q);
          line(X+cos(z)*d,Y+sin(z)*d+50*q*q,X+cos(z)*d*.81,Y+sin(z)*d*.81+45*q*q,j%3?a:b,1.8,1-q);
        }
        glow(X,Y,63,b,(1-q)**5);
      }break;
    case 'streamers':
      for(let i=0;i<10;i++){
        const X=(rand(i+1)*2-1)*w,Y=2.8*h*(wrap(t*.34+i*.31)-.6);
        path(points(55,q=>[X+11*cos(q*26+f+i),Y+152*q+6*sin(q*26+f+i)]),i%3?a:b,3,.8);
      }break;
    case 'hearts':
      for(let i=0;i<18;i++){
        const q=wrap(t*.35+rand(i)),X=w*(rand(i+1)*1.8-.9)+18*cos(q*9),Y=h*(1-2*q),r=.42+rand(i)*.75;
        shape(points(32,s=>{const z=T*s;return [X+r*16*sin(z)**3,Y-r*(13*cos(z)-5*cos(2*z)-2*cos(3*z)-cos(4*z))];}),i%3?a:b,sin(q*PI));
      }break;
    case 'sparkles':
      for(let i=1;i<25;i++){
        const X=w*.91*sin(74*i),Y=h*.91*cos(129*i),q=.5+.5*cos(i*7+f*3);
        star(X,Y,3+19*q**3,i%2?a:b,.4+.6*q,.12*f);
        if(i%3===0)glow(X,Y,30,a,.45*q);
      }break;
    case 'pointer':{
      const curve=q=>[-147+275*q,-54+123*q-89*sin(q*PI)+5*sin(f*3)*q];
      path(points(56,q=>curve(q*p)),b,8,.35);path(points(56,q=>curve(q*p)),a,4);
      const [X,Y]=curve(p);
      path([[X-37,Y-17],[X,Y],[X+1,Y-41]],a,5);break;
    }
    case 'marker':
      g.rotate(-.08);
      for(let j=0;j<7;j++){
        const Y=j*6-18;
        path(points(34,q=>[-153+306*q*p,Y+1.6*sin(q*14+j)+q*3]),a,9,.36);
      }
      line(-149,32,144*p,27+2*sin(f*3),b,2.2,.88);break;
    case 'pin':{
      const d=23+67*wrap(t*.68);
      g.save();g.translate(0,45);g.scale(1,.33);ring(0,0,d,b,2,1-wrap(t*.68));ring(0,0,26,a,3);g.restore();
      const Y=-23-60*(1-p)+5*sin(f*2);
      shape([[0,Y+62],...points(31,q=>polar(PI/2+.61+q*(T-1.22),35)).map(([X,V])=>[X,V+Y])],a,.98);
      dot(0,Y,14,b);break;
    }
    case 'route':{
      const at=q=>[284*q-142,48*cos(q*PI*2)+20*sin(q*11)];
      const q=wrap(t/3.6);
      for(let j=0;j<32;j++)line(...at(j/32),...at((j+.56)/32),j/32<q?a:b,2.7,.86);
      for(const j of [0,1])ring(...at(j),8,b,2);
      dot(...at(q),6,a);glow(...at(q),15,a,.6);break;
    }
    case 'callout':
      ring(-98,62,11+3*pulse,a,2);dot(-98,62,4,b);
      path([[-98,62],[-98+102*p,62-106*p],[144*p,-44]],b,1.7);
      line(9,-51,144*p,-51,a,4);break;

    case 'radar':
      for(let j=1;j<=4;j++)ring(0,0,j*35,a,1,.6);
      for(let j=0;j<60;j++)line(...polar(j*T/60,145),...polar(j*T/60,j%5?148:155),b,1,.65);
      for(let j=0;j<20;j++)shape([[0,0],polar(f-j*.06,140),polar(f-(j+1)*.06,140)],a,.38-j*.018);
      line(0,0,...polar(f,140),a,2);
      for(let j=1;j<9;j++){
        const angle=j*2.4,xy=polar(angle,26+rand(j)*100);
        dot(...xy,3,b);ring(...xy,5+8*wrap((f-angle)/T),a,2,1-wrap((f-angle)/T));
      }break;
    case 'scan':{
      corners((i,j)=>path([[i*80,j*134],[i*112,j*134],[i*112,j*102]],b,3));
      const Y=112*sin(f);
      for(let i=1;i<=12;i++)path(points(61,q=>{
        const z=1.6+i*.22+q*5.5;
        return [i*7*cos(z)+7*sin(2*z),i*9*sin(z)];
      }),a,2,.56+.3*cos(i-f));
      glow(0,Y,117,a,.65,1,.09);line(-115,Y,115,Y,b,2);break;
    }
    case 'horizon':
      g.save();g.rotate(.26*sin(f));
      for(let j=-5;j<=5;j++){
        const X=j?60-Math.abs(j)*6:151,Y=j*22+13*cos(f);
        for(const i of sides)path([[i*11,Y],[i*X,Y],[i*X,Y+Math.sign(j)*4]],a,1.8);
      }
      for(let j=-9;j<=9;j++)line(...polar(j*.09-PI/2,155),...polar(j*.09-PI/2,j%3?160:167),b,2);
      g.restore();
      path([[-109,0],[-38,0],[-22,16],[0,0],[22,16],[38,0],[109,0]],b,4);break;
    case 'circuit':
      corners((i,j)=>{
        for(let l=0;l<5;l++){
          const X=i*(u-l*15),Y=j*(v-32-l*16);
          path([[X,j*h],[X,Y],[X-i*32,Y-j*32],[i*58,Y-j*32]],a,1.6,.8);
          ring(i*54,Y-j*32,4,b,1.4);
          const z=wrap(t/1.8+l*.4+j*.17);
          glow(X,j*h+(Y-j*h)*z,10,a,sin(z*PI));
        }
      });break;
    case 'satellite':
      ring(0,0,43,b,1.5);star(0,0,24,a,.9,f);
      for(let j=0;j<3;j++){
        g.save();g.rotate(j*PI/3+f*.08);
        const pos=z=>[159*cos(z),59*sin(z)];
        path(points(81,q=>pos(T*q)),a,1.5,.75);
        const xy=pos(j*2.1+f);
        dot(...xy,7,b);glow(...xy,24,a,.86);g.restore();
      }break;
    case 'equalizer':
      for(let j=-18;j<=18;j++){
        const X=j*u/19,Y=10+87*(.5+.5*sin(j*.49+f*4))*(.7+.3*cos(f*7+j));
        rect(X-3.5,100-Y,7,Y,j<0?a:b,.94);
        rect(X-3.5,94-Y,7,3,b);rect(X-3.5,104,7,Y*.37,j<0?a:b,.28);
      }break;
    case 'vinyl':
      dot(0,0,142,'#101020',.87);ring(0,0,142,a,2);
      for(let j=0;j<18;j++)ring(0,0,56+4.6*j,b,1,.18);
      for(const i of [0,PI])ring(0,0,98,b,82,.12,i+f,.35);
      dot(0,0,49,a);ring(0,0,35,'#171423',2);dot(0,0,8,'#171423');
      dot(...polar(f,27),5,b);path([[142,-123],[142,-36],[91,41]],b,5);
      dot(142,-123,12,a);line(94,36,82,54,a,12);break;
    case 'wave':
      for(let j=0;j<3;j++){
        const pos=q=>[(q*2-1)*w,88*sin(PI*q)**2*sin(q*20+f*3+j*.9)*cos(f+j*.5)];
        path(points(121,pos),j===1?b:a,j===1?3:2,.9);
        glow(...pos(wrap(t/1.8+j*.3)),18,b,.9);
      }break;
    case 'speaker':
      ring(0,0,55+9*pulse,a,4);dot(0,0,44+pulse*10,b,.24);
      for(let j=0;j<80;j++){
        const z=T*j/80,R=112+21*sin(z*7+f*4)+19*cos(z*12-f*5)+12*pulse;
        line(...polar(z,79),...polar(z,R),j%4?a:b,3.8);
        dot(...polar(z,R+8),1.6,b);
      }break;
    case 'keys':
      for(let j=0;j<14;j++){
        const X=(j-7)*24;
        rect(X,-60,22,120,a,.46+.45*cos(f*5+j*1.7));
        const d=wrap(j*.38-t/1.8);
        rect(X,-66-100*d,22,5+38*d,b,1-d);
      }
      for(const j of [1,2,4,5,6,8,9,11,12,13])rect((j-7)*24-8,-60,14,73,'#151326');
      break;
    case 'contour':
      for(let j=0;j<13;j++)path(points(97,q=>{
        const z=q*T;
        return polar(z,30+j*13+(8+j)*cos(z*4+f+j*.14)+9*sin(z*3-f));
      }),j%4?a:b,j%4?1.4:3,.84);
      break;
    case 'mesh':
      glow(0,35,w,a,.5,1,.21);
      for(let j=-15;j<=15;j++)line(j*w/15,35,j*w/3,h,a,1.4,.74);
      for(let j=0;j<15;j++){
        const q=wrap((j+t*2.5)/15),Y=35+(h-35)*q*q;
        line(-w,Y,w,Y,b,1+q,.36+.6*q);
      }break;
    case 'ripple':
      for(let j=0;j<24;j++){
        g.save();g.rotate(j*T/24+f*.3);
        path(points(61,q=>[91+76*cos(q*T),sin(q*T)*(35+23*sin(f*2))]),j%3?a:b,1.6,.67);
        g.restore();
      }break;
    case 'shards':
      for(let j=0;j<21;j++){
        g.save();g.translate((2*rand(j)-1)*w,h*(1-2*wrap(t/7.2+rand(j+23))));
        g.rotate(f*.5+j);
        const ps=[[-44,-68],[45,3],[8,73]],col=j%2?a:b;
        shape(ps,col,.14);path(ps,col,1.5,.65);g.restore();
      }break;
    case 'tunnel':
      for(let j=0;j<14;j++){
        const q=wrap((j+2*t)/14);
        path(points(7,s=>polar(s*T+q*1.7+f*.25,24+q*q*310)),j%2?a:b,1+5*q,sin(q*PI));
      }break;
    default:
      drawMoreOverlay(key,{g,a,b,w,h,u,v,t,p,f,pulse,ink,path,line,shape,rect,ring,dot,glow,star,points,polar,rand,wrap,ease});
  }
  g.restore();
  return {x:x-w*k,y:y-h*k,w:2*w*k,h:2*h*k};
}
