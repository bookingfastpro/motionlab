// Deuxième série de superpositions : même repère et mêmes outils que overlays.js.
export const moreFamilies=[
  ['Motion design','ff5c8a','ffd23e',[
    ['blobs','Gouttes colorées'],['bands','Bandes en coin'],['halftone','Vague de points'],['memphis','Formes Memphis'],['arcs','Arcs tournants']]],
  ['BD et manga','ffffff','ffd400',[
    ['speed','Lignes de vitesse'],['focuslines','Concentration manga'],['kapow','Éclats BD'],['popdots','Trame pop art'],['cloudpuff','Nuages de choc']]],
  ['Dessin à la main','fff6df','ff7f6e',[
    ['doodleframe','Cadre crayonné'],['doodlestars','Étoiles griffonnées'],['doodlearrows','Flèches qui pointent'],['doodlesun','Rayons dessinés'],['doodlewaves','Vaguelettes']]],
  ['Lumières','ffc56b','ff7bd5',[
    ['godrays','Rayons de soleil'],['bokeh','Bokeh doux'],['neonframe','Cadre néon'],['disco','Boule à facettes'],['stage','Projecteurs de scène']]],
  ['Météo','b9dcff','ffffff',[
    ['rain','Pluie battante'],['lightning','Orage'],['leaves','Feuilles d’automne'],['bubbles','Bulles de savon'],['clouds','Nuages qui passent']]],
  ['Rétro','8df5ff','ff5fae',[
    ['vhs','Bande VHS'],['crt','Écran cathodique'],['super8','Super 8'],['pixels','Pixels arcade'],['synthsun','Soleil rétro']]],
  ['Réseaux','ff3b6b','ffffff',[
    ['likes','Pluie de cœurs en bulles'],['comments','Commentaires qui montent'],['story','Barres de story'],['swipe','Glisse vers le haut'],['tap','Touchers']]],
  ['Fête','ff5c8a','ffd23e',[
    ['balloons','Lâcher de ballons'],['goldrain','Pluie d’or'],['garland','Guirlande lumineuse'],['bunting','Fanions'],['lanterns','Lanternes']]],
  ['Cadres animés','ffd23e','ff5c8a',[
    ['ants','Pointillés en marche'],['runner','Lumière qui court'],['tapes','Rubans défilants'],['corners','Équerres animées'],['checker','Damier défilant']]],
  ['Technologie','4df3d0','8aa2ff',[
    ['hud','Interface futuriste'],['matrix','Pluie de données'],['hexes','Alvéoles'],['lock','Cible verrouillée'],['glitchbars','Barres parasites']]]
];
export const moreColors={leaves:'ff9a3d',bubbles:'c5f1ff',goldrain:'ffd76a',synthsun:'ff5fae',clouds:'ffffff',garland:'ffcf5c',lanterns:'ff9a4d',super8:'fff0d0',lock:'ff4d5e',swipe:'ffffff',comments:'ffffff',godrays:'ffe2a0',disco:'ff5fd2'};

const {sin,cos,PI,abs,max,min,floor}=Math,T=2*PI;
export function drawMoreOverlay(key,o){
  const {g,a,b,w,h,u,v,t,p,f,pulse,ink,path,line,shape,rect,ring,dot,glow,star,points,polar,rand,wrap,ease}=o;
  const at=(x,y,r,s,fn)=>{g.save();g.translate(x,y);g.rotate(r);if(s!==1)g.scale(s,s);fn();g.restore();};
  const heart=(r)=>points(28,s=>{const z=T*s;return [r*16*sin(z)**3,-r*(13*cos(z)-5*cos(2*z)-2*cos(3*z)-cos(4*z))];});
  const box=(x,y,W,H,r,col,op)=>{ink(col,op);g.beginPath();g.roundRect(x,y,W,H,r);g.fill();};
  // trait à la main : redessiné huit fois par seconde
  const boil=floor(t*8),wob=(i,k=2.4)=>(rand(i*7+boil*131+1)-.5)*k;
  const hand=(ps,col,size,op=1,k)=>path(ps.map(([x,y],i)=>[x+wob(i,k),y+wob(i+50,k)]),col,size,op);
  const bg='#12101c';
  switch(key){
    case 'blobs':
      for(const [x,y,r,i] of [[-w,-h,96,0],[w,h,112,1],[w,-h*.82,58,2],[-w,h*.86,64,3]])
        shape(points(72,q=>{const z=q*T,R=r*p*(1+.13*sin(z*3+f*2+i)+.09*cos(z*2-f+i*2));return [x+R*cos(z),y+R*sin(z)];}),i%2?b:a,.95);
      for(let i=0;i<9;i++){const z=f*.6+i*2.4;dot((i%2?1:-1)*(u-26-20*rand(i)),h*sin(z*.5+i)*.8,3+5*rand(i+3),i%3?a:b,.95);}break;
    case 'bands':
      for(const i of [-1,1])for(let j=0;j<4;j++){
        const n=34+j*21,s=ease(t*1.7-j*.18),m=7*sin(f*2+j*.8);
        path([[i*w,i*(h-n*2-m)*1],[i*(w-n*2*s-m),i*h]],j%2?b:a,12,s);
      }
      for(let j=0;j<5;j++)line(-w+22+j*9,-h+24+4*sin(f*3+j),-w+22+j*9,-h+44+4*sin(f*3+j),j%2?b:a,3);break;
    case 'halftone':
      for(const s of [-1,1])for(let i=0;i<=26;i++)for(let j=0;j<8;j++){
        const X=-w+i*w/13+(j%2)*w/26,r=(7.6-j*.95)*(.62+.38*sin(f*2+i*.5-j*.6))*p;
        if(r>.4)dot(X,s*(h-4-j*12),r,s>0?a:b,.95);
      }break;
    case 'memphis':
      for(let i=0;i<26;i++){
        const q=wrap(rand(i+2)+t*.09),X=(i%2?1:-1)*(w*(.62+.36*rand(i+31))),Y=h*(1.12-2.24*q),k=i%5,c=i%3===0?b:i%3===1?a:'#ffffff';
        at(X,Y,f*(i%2?1:-1)*.7+i,.8+.6*rand(i+7),()=>{
          if(k===0)path([[-12,-4],[-6,5],[0,-4],[6,5],[12,-4]],c,3.4);
          if(k===1)ring(0,0,7,c,3.4);
          if(k===2)shape([[0,-9],[9,7],[-9,7]],c,1);
          if(k===3){line(-7,0,7,0,c,3.6);line(0,-7,0,7,c,3.6);}
          if(k===4){dot(0,0,4,c);dot(10,0,2.4,c);}
        });
      }break;
    case 'arcs':
      for(const i of [-1,1])for(let j=0;j<5;j++)ring(i*w,i*h,36+j*21,j%2?b:a,8,p,(i>0?PI:0)+sin(f+j*.7)*.5,PI*.5);
      for(let j=0;j<7;j++)dot(w*cos(f*.5+j)*.9,-h+18+6*sin(f*2+j),3,b,.8);break;

    case 'speed':
      for(let i=0;i<44;i++){
        const n=floor(t*14),q=rand(i+n*3),Y=(2*rand(i+1)-1)*h,s=i%2?1:-1,len=w*(.22+.42*q),near=abs(Y/h);
        shape([[s*w,Y-1.6-2.2*q],[s*w,Y+1.6+2.2*q],[s*(w-len*(.45+.55*near)),Y]],i%6?a:b,.85);
      }break;
    case 'focuslines':
      for(let i=0;i<92;i++){
        const n=floor(t*12),z=(i+rand(i+n*17)*.8)*T/92,R=Math.hypot(w,h)*1.05,r=.58+.3*rand(i*3+n),d=.011+.014*rand(i+n);
        shape([[R*cos(z-d),R*sin(z-d)],[R*cos(z+d),R*sin(z+d)],[w*1.16*r*cos(z),h*1.16*r*sin(z)]],i%9?a:b,.94);
      }break;
    case 'kapow':
      for(let i=0;i<5;i++){
        const q=wrap(t/1.8+i*.37),X=(i%2?1:-1)*w*(.5+.32*rand(i+5)),Y=h*(-.78+i*.39),s=ease(q*4)*(1-ease(q*3-2)),n=11;
        if(s>.02)at(X,Y,rand(i)*2+q*.2,s,()=>{
          const burst=(r,k)=>points(n*2+1,(_,j)=>polar(j*T/(n*2),j%2?r*k:r*(1+.16*sin(j*5+i))));
          shape(burst(44,.62),bg,1);shape(burst(38,.62),b,1);shape(burst(26,.6),a,1);
        });
      }break;
    case 'popdots':
      for(let i=0;i<13;i++)for(let j=0;j<13-i;j++){
        const r=(6.4-(i+j)*.48)*(.72+.28*sin(f*2-(i+j)*.6))*p;
        if(r>.3){dot(-w+6+i*13+(j%2)*6.5,-h+6+j*11.5,r,b,.96);dot(w-6-i*13-(j%2)*6.5,h-6-j*11.5,r,a,.96);}
      }break;
    case 'cloudpuff':
      for(let k=0;k<4;k++){
        const q=wrap(t/1.8+k*.25),X=(k%2?1:-1)*w*.72,Y=(k<2?-1:1)*h*.66,r=15+44*ease(q),o1=(1-q)**1.3;
        for(let j=0;j<9;j++){const z=j*T/9+k;dot(X+r*cos(z),Y+r*.8*sin(z),(13+7*rand(j+k))*(1-q*.7),j%4?a:b,o1);}
        for(let j=0;j<6;j++){const z=j*T/6+k*.5;line(X+(r+18)*cos(z),Y+(r+18)*.85*sin(z),X+(r+34)*cos(z),Y+(r+34)*.85*sin(z),b,3,o1);}
      }break;

    case 'doodleframe':
      for(let j=0;j<2;j++){
        const U=u-j*7,V=v-j*7,ps=[];
        for(const [x,y,X,Y] of [[-U,-V,U,-V],[U,-V,U,V],[U,V,-U,V],[-U,V,-U,-V]])for(let i=0;i<14;i++)ps.push([x+(X-x)*i/14,y+(Y-y)*i/14]);
        ps.push(ps[0]);hand(ps.slice(0,max(2,Math.ceil(ps.length*p))),j?b:a,j?2:3.4,.96,j?3.6:3);
      }
      for(const i of [-1,1])for(let j=0;j<3;j++)hand([[i*(u-22-j*9),-v+20],[i*(u-14-j*9),-v+34]],b,2.6,p);break;
    case 'doodlestars':
      for(let i=0;i<13;i++){
        const X=(i%2?1:-1)*w*(.5+.42*rand(i+4)),Y=h*(-.9+i*.15),r=(8+11*rand(i+9))*ease(t*3-i*.1);
        if(r>.5)at(X,Y,.25*sin(f*2+i),1,()=>{
          if(i%3)hand(points(6,(_,j)=>polar(-PI/2+j*T*2/5,r)),i%2?a:b,2.8,1,2);
          else for(let j=0;j<4;j++)hand([polar(j*PI/4,r),polar(j*PI/4+PI,r)],b,2.4,1,2);
        });
      }break;
    case 'doodlearrows':
      for(const [x,y,r,i] of [[-w*.72,-h*.5,.5,0],[w*.72,-h*.44,PI-.5,1],[-w*.7,h*.52,-.5,2],[w*.7,h*.5,PI+.5,3]]){
        const s=ease(t*2.4-i*.25),m=9*sin(f*3+i);
        if(s>.05)at(x,y,r,1,()=>{
          hand(points(16,q=>[-40+m+80*q*s,(i%2?1:-1)*16*sin(q*s*PI)]),i%2?b:a,4.6,1,2);
          if(s>.7)hand([[24+m,-15],[42+m,0],[24+m,15]],i%2?b:a,4.6,1,2);
        });
      }break;
    case 'doodlesun':
      for(let i=0;i<24;i++){
        const z=i*T/24,s=i%2?1:.74,m=7*sin(f*3+i),e=ease(t*2.6-(i%6)*.08);
        const X=cos(z)*w*.74,Y=sin(z)*h*.74;
        hand([[X+cos(z)*m,Y+sin(z)*m],[X+cos(z)*(m+30*s*e),Y+sin(z)*(m+30*s*e)]],i%2?a:b,5,e,2.4);
      }break;
    case 'doodlewaves':
      for(const s of [-1,1])for(let j=0;j<3;j++)
        hand(points(44,q=>[(-w+16+(2*w-32)*q*p),s*(v-8-j*14)+5.5*sin(q*34+f*3*s+j)]),j%2?b:a,3.4,.95,1.6);break;

    case 'godrays':
      g.save();g.translate(-w,-h);
      for(let i=0;i<11;i++){
        const z=.12+i*.135+.03*sin(f+i),R=Math.hypot(w,h)*2.1,d=.03+.03*rand(i+2)+.012*sin(f*2+i*2);
        const grad=g.createLinearGradient(0,0,R*cos(z),R*sin(z));
        grad.addColorStop(0,i%3?a:b);grad.addColorStop(.75,(i%3?a:b)+'00');grad.addColorStop(1,(i%3?a:b)+'00');
        shape([[0,0],[R*cos(z-d),R*sin(z-d)],[R*cos(z+d),R*sin(z+d)]],grad,.2+.14*sin(f*1+i*1.7));
      }
      g.restore();glow(-w,-h,210,a,.72);
      for(let i=0;i<34;i++)dot(w*sin(i*41+f*.2),h*cos(i*23+f*.16),.8+1.3*rand(i),b,.3+.4*sin(f*2+i)**2);break;
    case 'bokeh':
      for(let i=0;i<26;i++){
        const r=11+30*rand(i+3),X=w*sin(i*2.6+f*.16),Y=h*cos(i*1.7-f*.13),k=.13+.17*(.5+.5*sin(f*2+i*1.3));
        dot(X,Y,r,i%3?a:b,k);ring(X,Y,r,i%3?a:b,1.2,k*1.7);
      }break;
    case 'neonframe':{
      const on=t<.5?rand(floor(t*24)+3)>.4?1:.25:.86+.14*sin(f*7);
      for(const [d,c] of [[0,a],[13,b]]){
        const U=u-d,V=v-d,r=24,ps=[...points(9,q=>[U-r+r*cos(-PI/2+q*PI/2),-V+r+r*sin(-PI/2+q*PI/2)]),...points(9,q=>[U-r+r*cos(q*PI/2),V-r+r*sin(q*PI/2)]),
          ...points(9,q=>[-U+r+r*cos(PI/2+q*PI/2),V-r+r*sin(PI/2+q*PI/2)]),...points(9,q=>[-U+r+r*cos(PI+q*PI/2),-V+r+r*sin(PI+q*PI/2)])];ps.push(ps[0]);
        path(ps,c,15,.1*on);path(ps,c,8,.24*on);path(ps,c,3.6,on);path(ps,'#ffffff',1.2,.85*on);
      }break;
    }
    case 'disco':{
      const Y=-h+58*p-10,R=34;line(0,-h,0,Y-R,'#ffffff',1.4,.7);
      for(let i=0;i<16;i++){const z=i*T/16+f*.35,L=Math.hypot(w,h)*2,c=i%2?a:b,d=.035;
        const grad=g.createLinearGradient(0,Y,L*.6*cos(z),Y+L*.6*sin(z));grad.addColorStop(0,c);grad.addColorStop(1,c+'00');
        shape([[0,Y],[L*cos(z-d),Y+L*sin(z-d)],[L*cos(z+d),Y+L*sin(z+d)]],grad,.3);}
      for(let i=0;i<40;i++)dot(w*sin(i*3.1+f*.35),h*sin(i*5.3+f*.24)*.95,2.6+2*rand(i),i%2?a:b,.5+.4*sin(f*3+i));
      dot(0,Y,R,'#d9deee');
      for(let j=-3;j<=3;j++){const y=j*9.2,r=Math.sqrt(max(0,R*R-y*y));for(let i=0;i<9;i++){const z=wrap(i/9+t/9)*PI,x=-r*cos(z),W=r*.33*sin(z);rect(x-W/2+.6,Y+y-4,max(.4,W-1.2),8,(i+j)%3===0?a:(i+j)%3===1?b:'#f7f9ff',.35+.6*abs(sin(i*2.1+j*1.7+f*3)));}}break;
    }
    case 'stage':
      for(let i=0;i<4;i++){
        const X=-w*.78+i*w*.52,z=PI/2+.42*sin(f*1+i*1.5),L=h*2.2,d=.13,c=i%2?a:b;
        const grad=g.createLinearGradient(X,-h,X+L*.8*cos(z),-h+L*.8*sin(z));grad.addColorStop(0,c);grad.addColorStop(1,c+'00');
        shape([[X,-h],[X+L*cos(z-d),-h+L*sin(z-d)],[X+L*cos(z+d),-h+L*sin(z+d)]],grad,.55*p);
        at(X,-h,z-PI/2,1,()=>{box(-12,-8,24,26,5,bg,1);rect(-9,16,18,4,c,1);});
      }
      line(-w,-h+3,w,-h+3,bg,8,1);break;

    case 'rain':
      for(let i=0;i<120;i++){
        const n=rand(i+1),q=wrap(rand(i+40)+t*(1.3+n)),X=w*(2.4*rand(i+9)-1.1)-22*q,Y=h*(2.3*q-1.15),L=13+18*n;
        line(X,Y,X-L*.17,Y+L,i%5?a:b,.7+.9*n,.24+.5*n);
      }
      for(let i=0;i<14;i++){const q=wrap(t*1.7+rand(i)),X=w*(2*rand(i+60+floor(t*1.7+rand(i)))-1);g.save();g.translate(X,v-6-20*rand(i+3));g.scale(1,.32);ring(0,0,3+15*q,b,1.4,(1-q)*.8);g.restore();}break;
    case 'lightning':{
      const cyc=wrap(t/1.5),n=floor(t/1.5),fl=cyc<.32?(1-cyc/.32)*(sin(cyc*90)>-.3?1:.35):0;
      rect(-w,-h,2*w,2*h,b,.5*fl);
      let X=w*(rand(n+5)*1.2-.6),Y=-h;const ps=[[X,Y]];while(Y<h*.55){X+=(rand(ps.length*3+n)-.5)*62;Y+=26;ps.push([X,Y]);}
      if(fl>.02){path(ps,a,13,.22*fl);path(ps,a,5,.7*fl);path(ps,'#ffffff',2.4,fl);
        const k=ps[5],qs=[k];for(let i=0;i<5;i++)qs.push([qs[i][0]+16+20*rand(i+n),qs[i][1]+20]);path(qs,'#ffffff',1.5,.85*fl);}
      for(let i=0;i<70;i++){const q=wrap(rand(i)+t*2),x=w*(2.2*rand(i+9)-1.1)-20*q,y=h*(2.3*q-1.15);line(x,y,x-4,y+20,a,1,.38);}break;
    }
    case 'leaves':
      for(let i=0;i<24;i++){
        const n=rand(i+1),q=wrap(rand(i+31)+t*(.12+.1*n)),z=f*1.3+i*2,X=w*(2.3*rand(i+9)-1.15)+34*sin(z),Y=h*(2.3*q-1.15),c=i%3===0?b:i%3===1?a:'#d8492f';
        g.save();g.translate(X,Y);g.rotate(z*.8);g.scale((.7+.7*n)*(.35+.65*abs(cos(z*.7))),.7+.7*n);
        shape([[0,-15],[5,-9],[9,-10],[7,-3],[12,1],[6,4],[6,10],[0,8],[-6,10],[-6,4],[-12,1],[-7,-3],[-9,-10],[-5,-9]],c,.95);line(0,-10,0,17,'#7a2f1c',1.3,.8);g.restore();
      }break;
    case 'bubbles':
      for(let i=0;i<20;i++){
        const n=rand(i+1),q=wrap(rand(i+22)+t*(.1+.1*n)),r=8+20*n,X=w*(2*rand(i+9)-1)+13*sin(f*2+i),Y=h*(1.15-2.3*q);
        dot(X,Y,r,a,.13);ring(X,Y,r,a,1.6,.8);ring(X,Y,r-2.6,b,1.8,.55,f+i,1.3);ring(X,Y,r*.68,'#ffffff',2.4,.9,PI*1.08,.55);dot(X+r*.42,Y+r*.42,r*.09,'#ffffff',.9);
      }break;
    case 'clouds':
      for(let i=0;i<6;i++){
        const X=w*(2.9*wrap(rand(i+3)+t*(.05+.04*rand(i)))-1.45),Y=(i%2?1:-1)*h*(.74+.14*rand(i+8)),s=.8+.6*rand(i+1);
        at(X,Y,0,s,()=>{for(const [x,y,r] of [[-40,8,20],[-16,-6,27],[16,-2,24],[40,9,18]])dot(x,y+5,r,b===a?'#c9d8ee':'#c3d2ec',1);box(-60,8,120,25,12.5,'#c3d2ec',1);for(const [x,y,r] of [[-40,8,20],[-16,-6,27],[16,-2,24],[40,9,18]])dot(x,y,r,a,1);box(-60,4,120,24,12,a,1);});
      }break;

    case 'vhs':{
      for(let y=-h;y<h;y+=4)rect(-w,y,2*w,1.3,'#000000',.2);
      const Y=h*(1-2.2*wrap(t/2.7)),n=floor(t*24);
      for(let i=0;i<12;i++)rect(-w,Y+i*3.4,2*w*(.4+.6*rand(i+n)),1.6,i%3?a:b,.42*rand(i*3+n)+.12);
      rect(-w,Y-3,2*w,42,'#ffffff',.08);
      for(let i=0;i<26;i++)rect(-w+2*w*rand(i+n*7),h-22+18*rand(i+n),6+38*rand(i*5+n),1.7,i%2?'#ffffff':a,.75);
      shape([[-u+6,-v+8],[-u+6,-v+28],[-u+22,-v+18]],'#ffffff',.92);
      for(let i=0;i<4;i++)rect(-u+31+i*9,-v+9,5.6,18,'#ffffff',.92*(i<3||sin(f*8)>0?1:.2));break;
    }
    case 'crt':{
      for(let y=-h;y<h;y+=3)rect(-w,y,2*w,1.1,'#000000',.28);
      rect(-w,h*(1-2.4*wrap(t/2.4)),2*w,34,a,.12);
      for(const i of [-1,1]){const gr=g.createLinearGradient(i*w,0,i*(w-70),0);gr.addColorStop(0,'#000000cc');gr.addColorStop(1,'#00000000');rect(i>0?w-70:-w,-h,70,2*h,gr,1);
        const gv=g.createLinearGradient(0,i*h,0,i*(h-70));gv.addColorStop(0,'#000000cc');gv.addColorStop(1,'#00000000');rect(-w,i>0?h-70:-h,2*w,70,gv,1);}
      const e=.03*sin(f*9);rect(-w,-h,2*w,2*h,a,.06+abs(e));
      line(-w*.7,-h*.92,w*.25,-h*.97,b,5,.16);break;
    }
    case 'super8':{
      const n=floor(t*16),jx=(rand(n)-.5)*2.6,jy=(rand(n+9)-.5)*3.4;
      const U=w-26+jx,V=h-22+jy,r=22;
      // le bord noir est fait de quatre bandes et de quatre coins
      rect(-w,-h,w-U,2*h,'#0b0806',1);rect(U,-h,w-U+4,2*h,'#0b0806',1);rect(-w,-h,2*w,h-V,'#0b0806',1);rect(-w,V,2*w,h-V+4,'#0b0806',1);
      for(const i of [-1,1])for(const j of [-1,1])shape([[i*U,j*V],...points(12,q=>[i*(U-r+r*sin(q*PI/2)),j*(V-r+r*cos(q*PI/2))]).map(([x,y])=>[x,y])],'#0b0806',1);
      rect(-w,-h,2*w,2*h,a,.05+.06*rand(n+3));
      for(let i=0;i<9;i++)dot(U*(2*rand(i+n*5)-1),V*(2*rand(i+n*3+7)-1),.6+2.2*rand(i+n),i%2?'#1a120c':b,.7);
      const X=U*(2*rand(floor(t*2.2)+2)-1);line(X,-V,X+2,V,b,.8,.5);path(points(9,q=>[X*.6+8*sin(q*5+n),-V*.3+q*30]),'#1a120c',1.2,.7);break;
    }
    case 'pixels':
      for(let i=0;i<Math.ceil(w/6);i++)for(const s of [-1,1]){
        const n=1+floor(4*(.5+.5*sin(i*.9+floor(t*6)*.7+s)));
        for(let j=0;j<n;j++)rect(-w+i*12,s>0?h-12-j*12:-h+j*12,11,11,(i+j)%3?a:b,p*(1-j*.18));
      }
      for(let i=0;i<7;i++){const X=w*.86*sin(i*9),Y=h*.62*cos(i*5),k=floor(t*5+i)%2;for(const [x,y] of k?[[0,-1],[-1,0],[0,0],[1,0],[0,1]]:[[0,0]])rect(X+x*6,Y+y*6,6,6,i%2?b:a,.95);}break;
    case 'synthsun':{
      const Y=h*.62-10*p,R=min(w*.62,100);
      glow(0,Y,R*1.7,a,.5*p);
      for(let i=0;i<22;i++){const y=-R+i*R/11,gap=max(0,(i-9)*.44+1.2*sin(f*3)*(i>9)),r=Math.sqrt(max(0,R*R-(y+R/22)**2));rect(-r,Y+y,2*r,R/11-gap,i<9?b:a,p);}
      for(let i=0;i<8;i++){const q=wrap(i/8+t*.42);rect(-w,h*.72+(h*.28)*q*q,2*w,1.5+q,a,.35+.6*q);}
      for(let i=-9;i<=9;i++)line(i*14,h*.72,i*52,h,a,1.3,.8);line(-w,h*.72,w,h*.72,b,2);break;
    }

    case 'likes':
      for(let i=0;i<16;i++){
        const n=rand(i+2),q=wrap(rand(i+20)+t*(.24+.12*n)),X=w*(.52+.36*n)*(i%4?1:-1)+16*sin(q*9+i),Y=h*(1.1-1.9*q),s=(.7+.7*n)*min(1,q*7),o1=q>.8?(1-q)*5:1;
        at(X,Y,.25*sin(q*8+i),s,()=>{dot(0,2,17,'#000000',.16*o1);dot(0,0,17,i%3?a:b,o1);at(0,1,0,1,()=>shape(heart(.56),i%3?b:a,o1));});
      }break;
    case 'comments':
      for(let i=0;i<6;i++){
        const q=wrap(t/3.6+i/6),X=-u+10,Y=v-14-q*h*1.25,s=ease(q*9),W=88+60*rand(i+2),o1=q>.78?(1-q)/.22:1;
        at(X,Y,0,s,()=>{box(0,-15,W+38,32,16,'#14121f',.62*o1);dot(17,1,11,i%2?a:b,o1);dot(17,-2,4,'#14121f',.75*o1);box(35,-7,W*.45,5,2.5,b,o1);box(35,3,W*.9-8,5,2.5,b,.6*o1);});
      }
      for(let i=0;i<5;i++){const q=wrap(t*.5+i*.2);at(u-22+9*sin(q*8),v-24-q*150,0,.5+.5*q,()=>shape(heart(.8),'#ff3b6b',1-q));}break;
    case 'story':{
      const n=5,W=(2*u-(n-1)*6)/n,q=t/3*n;
      for(let i=0;i<n;i++){box(-u+i*(W+6),-v,W,4,2,b,.35);const z=max(0,min(1,q-i));if(z>0)box(-u+i*(W+6),-v,max(4,W*z),4,2,b,1);}
      ring(-u+17,-v+30,15,a,2.6,1,f*.8,T*.82);dot(-u+17,-v+30,11,b,.95);box(-u+40,-v+22,70,6,3,b,.95);box(-u+40,-v+33,42,5,2.5,b,.6);
      box(-u,v-28,2*u-48,28,14,b,.18);ring(-u+14,v-14,0.01,b,.1);box(-u+16,v-17,92,6,3,b,.8);
      at(u-20,v-13,0,1+.12*sin(f*4),()=>shape(heart(.86),a,1));break;
    }
    case 'swipe':
      for(let i=0;i<3;i++){const q=wrap(t/1.2-i*.16),Y=v-40-i*17-7*sin(q*PI);path([[-20,Y+10],[0,Y-6],[20,Y+10]],i?a:b,5.5,.35+.65*(1-q));}
      at(0,v-14+3*sin(f*6),0,1,()=>{box(-58,-11,116,24,12,a,.95);box(-34,-2.5,68,5,2.5,'#1b1830',.9);});
      {const q=wrap(t/1.2);dot(0,v-96-66*ease(q),14,b,.75*(1-q));line(0,v-96,0,v-96-66*ease(q),b,5,.4*(1-q));}break;
    case 'tap':
      for(let i=0;i<4;i++){const q=wrap(t/1.8+i*.25),n=floor(t/1.8+i*.25),X=w*.68*(2*rand(i*3+n)-1),Y=h*.68*(2*rand(i*5+n+2)-1);
        dot(X,Y,13*(1-.3*sin(min(1,q*4)*PI)),b,(1-q)*.9);ring(X,Y,14+42*ease(q),a,4*(1-q)+.4,1-q);ring(X,Y,14+27*ease(q),b,2.4,(1-q)*.8);}break;

    case 'balloons':
      for(let i=0;i<13;i++){
        const n=rand(i+4),q=wrap(rand(i+17)+t*(.13+.1*n)),X=w*(-.92+i*1.84/12)+12*sin(f*1.5+i),Y=h*(1.35-2.7*q),s=.75+.6*n,c=i%3===0?b:i%3===1?a:'#7c8cff';
        at(X,Y,.1*sin(f*2+i),s,()=>{path(points(12,k=>[4*sin(k*7+f*2),27+44*k]),'#ffffff',1,.75);g.save();g.scale(1,1.2);dot(0,0,20,c,.97);g.restore();shape([[-4,27],[4,27],[0,22]],c,1);g.save();g.translate(-7,-9);g.rotate(.5);g.scale(.5,1);dot(0,0,6,'#ffffff',.55);g.restore();});
      }break;
    case 'goldrain':
      for(let i=0;i<90;i++){const n=rand(i+1),q=wrap(rand(i+50)+t*(.24+.3*n)),X=w*(2*rand(i+9)-1)+7*sin(f*2+i),Y=h*(2.2*q-1.1),k=abs(sin(f*4+i*2));
        if(i%7===0)star(X,Y,5+7*n,b,k,f+i);else{g.save();g.translate(X,Y);g.rotate(i+f);rect(-1.6-2*n,-3*k-.5,3.2+4*n,6*k+1,i%3?a:b,.5+.5*k);g.restore();}}break;
    case 'garland':
      for(const s of [0,1]){const Y=q=>-h+12+s*24+(38+s*10)*4*q*(1-q)+2.5*sin(f+q*6);path(points(50,q=>[-w+2*w*q,Y(q)]),'#1c2a22',2.2,.95);
        for(let i=0;i<13;i++){const q=(i+.5)/13,X=-w+2*w*q,c=[a,b,'#5fd4ff','#7dff9a'][(i+s)%4],on=.35+.65*(.5+.5*sin(f*5+i*2.1+s));rect(X-2.4,Y(q),4.8,5,'#1c2a22',1);glow(X,Y(q)+12,20,c,.75*on);g.save();g.translate(X,Y(q)+12);g.scale(.78,1.15);dot(0,0,6.6,c,.45+.55*on);g.restore();}}break;
    case 'bunting':
      for(const s of [0,1]){const n=9,Y=q=>-h+6+s*30+30*4*q*(1-q);path(points(40,q=>[-w+2*w*q,Y(q)]),'#ffffff',1.8,.9);
        for(let i=0;i<n;i++){const q=(i+.5)/n,X=-w+2*w*q,m=.16*sin(f*3+i*.9+s),W=w/n*.78;at(X,Y(q),m,1,()=>shape([[-W,-1],[W,-1],[0,34*ease(t*3-i*.07)]],(i+s)%3===0?'#ffffff':(i+s)%3===1?a:b,1));}}break;
    case 'lanterns':
      for(let i=0;i<9;i++){const n=rand(i+6),q=wrap(rand(i+12)+t*(.07+.06*n)),X=w*(-.88+i*1.76/8)+11*sin(f+i),Y=h*(1.25-2.5*q),s=.55+.75*n;
        glow(X,Y,58*s,a,.55+.12*sin(f*5+i));at(X,Y,.07*sin(f*1.4+i),s,()=>{shape([[-15,-20],[15,-20],[19,2],[13,21],[-13,21],[-19,2]],a,.96);shape([[-8,-18],[8,-18],[10,4],[6,20],[-6,20],[-10,4]],b,.6);line(-13,22,13,22,'#7a2f1c',2.6);});}break;

    case 'ants':{
      const P=[];for(const [x,y,X,Y] of [[-u,-v,u,-v],[u,-v,u,v],[u,v,-u,v],[-u,v,-u,-v]]){const L=Math.hypot(X-x,Y-y),n=Math.max(2,Math.round(L/17));for(let i=0;i<n;i++){const q0=(i+wrap(t*1.6))/n,q1=min(1,q0+.58/n);if(q0<1)P.push([x+(X-x)*q0,y+(Y-y)*q0,x+(X-x)*q1,y+(Y-y)*q1]);}}
      P.forEach((s,i)=>line(...s,i%2?a:b,5,p));for(const i of [-1,1])for(const j of [-1,1])star(i*u,j*v,12+2*pulse,b,1,f*.5);break;
    }
    case 'runner':{
      const L=4*(u+v),pt=d=>{d=((d%L)+L)%L;if(d<2*u)return [-u+d,-v];d-=2*u;if(d<2*v)return [u,-v+d];d-=2*v;if(d<2*u)return [u-d,v];return [-u,v-(d-2*u)];};
      path([[-u,-v],[u,-v],[u,v],[-u,v],[-u,-v]],a,1.4,.4*p);
      for(const [s,c] of [[0,a],[L/2,b]])for(let i=0;i<46;i++){const d=L*t/2.4+s-i*7,k=1-i/46;line(...pt(d),...pt(d-7.6),c,1+4.5*k,k);if(!i)glow(...pt(d),30,c,.95);}break;
    }
    case 'tapes':
      for(const [y,r,s,c,d] of [[-h*.74,-.17,1,a,bg],[h*.74,.14,-1,b,bg]])at(0,y,r,1,()=>{const W=w*1.4;rect(-W,-15,2*W,30,c,p);line(-W,-11.5,W,-11.5,d,1.2,.9);line(-W,11.5,W,11.5,d,1.2,.9);
        for(let i=-2;i<W*2/34+1;i++){const X=-W+i*34+s*wrap(t*.8)*34;shape([[X,-7],[X+13,-7],[X+22,0],[X+13,7],[X,7],[X+9,0]],d,.95);}});break;
    case 'corners':
      for(const i of [-1,1])for(const j of [-1,1]){const m=6*sin(f*3),L=48*p;
        path([[i*(u-m-L),j*(v-m)],[i*(u-m),j*(v-m)],[i*(u-m),j*(v-m-L)]],a,7);path([[i*(u-15+m-L*.55),j*(v-15+m)],[i*(u-15+m),j*(v-15+m)],[i*(u-15+m),j*(v-15+m-L*.55)]],b,3);
        dot(i*(u-34+m),j*(v-34+m),4+1.6*pulse,b,p);}break;
    case 'checker':
      for(const s of [-1,1])for(let j=0;j<2;j++)for(let i=-1;i<=w/7+1;i++)if((i+j)%2===0)rect(-w+(i+s*(wrap(t*.35)*2-1)+1)*14-14,s>0?h-28*p+j*14:-h-28*(1-p)+j*14,14,14,s>0?a:b,1);
      for(const s of [-1,1])line(-w,s*(h-28*p),w,s*(h-28*p),bg,2.4,.9);break;

    case 'hud':
      for(let i=0;i<3;i++)ring(0,0,104+i*15,i%2?b:a,i===1?5:1.6,.85,f*(i%2?-1:1)*(1+i*.3),T*(.3+.2*i));
      for(let i=0;i<48;i++){const z=i*T/48-f*.3;line(...polar(z,152),...polar(z,i%4?157:165),i%4?a:b,1.6,.85);}
      for(const s of [-1,1]){for(let i=0;i<7;i++)rect(s>0?u-58:-u,-v+34+i*8,58*(.25+.75*abs(sin(f*2+i*1.3+s))),3.4,i%3?a:b,.9);path([[s*u,v-40],[s*u,v-12],[s*(u-12),v],[s*(u-64),v]],a,2.2);path([[s*u,-v+22],[s*u,-v+10],[s*(u-10),-v],[s*(u-64),-v]],a,2.2);}
      path(points(40,q=>[-46+92*q,v-14+9*sin(q*18+f*4)*sin(q*PI)]),b,1.8);break;
    case 'matrix':{
      const n=Math.ceil(w*2/13);for(let i=0;i<n;i++){const sp=.32+.4*rand(i+3),head=wrap(rand(i)+t*sp)*(2*h+170)-h;
        for(let j=0;j<14;j++){const Y=Math.round((head-j*11.5)/11.5)*11.5,s=floor(rand(i*17+Math.round(Y)+floor(t*7+j))*6),X=-w+4+i*13,c=j?a:b,o1=(1-j/14)*.95;
          if(Y<-h-10||Y>h+4)continue;if(s!==1)rect(X,Y,1.8,8,c,o1);if(s!==2)rect(X,Y,6.4,1.8,c,o1);if(s>2)rect(X+4.8,Y,1.8,8,c,o1);if(s%2)rect(X,Y+6.4,6.4,1.8,c,o1);}}break;
    }
    case 'hexes':{
      const R=21,W=R*Math.sqrt(3);for(let r=-Math.ceil(h/(R*1.5));r<=h/(R*1.5)+1;r++)for(let c=-Math.ceil(w/W);c<=w/W+1;c++){
        const X=(c+(r%2?.5:0))*W,Y=r*R*1.5,edge=max(abs(X)/w,abs(Y)/h),k=max(0,min(1,(edge-.52)*2.4))*(.35+.65*(.5+.5*sin(f*2+X*.03+Y*.02)));if(k<.03)continue;
        const hex=points(7,(_,i)=>polar(PI/6+i*PI/3,R-2)).map(([x,y])=>[X+x,Y+y]);path(hex,(r+c)%4?a:b,1.6,k);if(rand(r*31+c*7+90)>.72)shape(hex,b,k*.5);}break;
    }
    case 'lock':{
      const cyc=wrap(t/1.8),z=ease(cyc*2.4),X=46*sin(f*1),Y=34*cos(f*1.0),R=104-46*z;
      for(let i=0;i<4;i++)at(X,Y,i*PI/2+(1-z)*1.2,1,()=>path([[R-22,-R],[R,-R],[R,-R+22]],a,4.6));
      ring(X,Y,R*.6,b,1.8,.9,f*2,T*.7);line(X-R*1.5,Y,X-R*.7,Y,b,1.6);line(X+R*.7,Y,X+R*1.5,Y,b,1.6);line(X,Y-R*1.5,X,Y-R*.7,b,1.6);line(X,Y+R*.7,X,Y+R*1.5,b,1.6);
      dot(X,Y,4,a,z>.9&&sin(f*10)>0?1:.5);if(z>.92)for(let i=0;i<5;i++)rect(X+R+12+i*8,Y-R,5,11,a,.9);break;
    }
    case 'glitchbars':{
      const n=floor(t*11),on=rand(n+2)>.28?1:.35;
      for(let i=0;i<18;i++){const Y=h*(2*rand(i+n*9)-1),W=w*(.2+1.1*rand(i*3+n)),X=w*(2*rand(i*7+n)-1)-W/2,H=1.5+13*rand(i+n*2)**3,c=[a,b,'#ffffff'][i%3];rect(X,Y,W,H,c,.75*on);if(i%3===0)rect(X+9,Y+H+1.5,W*.6,1.5,'#000000',.6);}
      for(let i=0;i<30;i++)rect(w*(2*rand(i+n)-1),h*(2*rand(i*2+n*5)-1),5,5,i%2?a:b,.7*on);
      rect(-w,h*(2*wrap(t*.7)-1),2*w,3,'#ffffff',.5);break;
    }
  }
}
