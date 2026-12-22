// Deuxième série d'animations de texte, fonds et décors dessinés.
// Entrées : finies à introLength (kinetic.js), puis texte parfaitement stable.
// Animations continues : jouées pendant toute la durée du titre.
const {sin,cos,PI,abs,max,min,floor,round}=Math,T=2*PI;
const clamp=v=>max(0,min(1,v)),out=v=>1-(1-clamp(v))**3,inout=v=>{const x=clamp(v);return x*x*(3-2*x);};
const hash=n=>{const x=sin(n*12.9898+78.233)*43758.5453;return x-floor(x);};
const bounce=x=>{const n=7.5625,d=2.75;if(x<1/d)return n*x*x;if(x<2/d)return n*(x-=1.5/d)*x+.75;if(x<2.5/d)return n*(x-=2.25/d)*x+.9375;return n*(x-=2.625/d)*x+.984375;};

const table={
  letter:{flipx:'Lettres retournées',flap:'Panneau d’aéroport',impact:'Impact',helix:'Hélice',jello:'Gélatine',swirl:'Tourbillon de lettres',rain:'Pluie de lettres',
    drawer:'Tiroirs',shuttle:'Tiroirs alternés',gather:'Du centre',wind:'Coup de vent',chop:'Couperet',inflate:'Lettres gonflées',tumble:'Culbute'},
  word:{wflip:'Mots basculés',slam:'Mots frappés',wmask:'Mots qui montent',hinge:'Mots suspendus',sides:'Mots croisés',wstretch:'Mots étirés',wdrop:'Mots qui tombent',wspin:'Mots en volte-face'},
  line:{block:'Bloc révélateur',blockup:'Bloc vertical',duo:'Double bloc',swap:'Lignes croisées',unfold:'Dépliage',skate:'Glissade penchée'},
  pass:{slices:'Tranches',stack:'Pile de contours',trail:'Traînée',halves:'Deux moitiés',cutup:'Coupe parasite',strips:'Lamelles',ripple:'Double exposition'},
  live:{shine:'Reflet qui passe',rainbow:'Couleurs qui défilent',boil:'Dessin animé',hop:'Lettres qui sautent',sway:'Lettres qui dansent',breathe:'Respiration',colorstep:'Couleurs en rythme',floaty:'Apesanteur'},
};
export const moreMotions=Object.entries(table).flatMap(([unit,items])=>Object.entries(items).map(([id,name])=>({key:'motion-'+id,id,name,unit})));
const kinds=new Map(moreMotions.map(m=>[m.key,m]));
export const moreUnit=key=>{const k=kinds.get(key);return k&&k.unit!=='live'?k.unit:undefined;};
export const liveText=key=>{const k=kinds.get(key);return k?.unit==='live'?k.id:null;};
export const isMore=key=>kinds.has(key);

export function animateMore(ctx,key,t,i,count,x,y,w,h,em,colors){
  const {id,unit}=kinds.get(key);
  const order=count>1?i/(count-1):0,dir=i%2?-1:1,seed=abs(sin((i+1)*78.233));
  const delay=id==='gather'||id==='inflate'?abs(order*2-1):id==='rain'||id==='tumble'?seed:id==='wind'?1-order:order;
  const p=clamp((t-delay*min(.6,(count-1)*.11))/(count>1?.74:1));
  if(p>=1)return;
  const q=(1-p)**3,e=1-q,spring=sin(p*3.5*PI)*(1-p)**2,half=w/2,tall=h/2;
  let dx=0,dy=0,sx=1,sy=1,angle=0,skew=0,alpha=clamp(p*5);
  ctx.translate(x,y);
  const mask=(l,T_,W,H)=>{ctx.beginPath();ctx.rect(l,T_,W,H);ctx.clip();};
  const bar=(l,T_,W,H,c)=>{if(W<=0||H<=0)return;ctx.fillStyle=c;ctx.fillRect(l,T_,W,H);};
  switch(id){
    case 'flipx':sx=cos(PI*1.5*q);break;
    case 'flap':sy=abs(cos(PI*3*q));alpha=clamp(p*8);break;
    case 'impact':sx=sy=1+2.6*q;alpha=clamp(p*2.4);break;
    case 'helix':dy=-1.1*sin(PI*2*p)*(1-p);sx=cos(PI*q);angle=.35*spring;break;
    case 'jello':sx=1+.62*spring-.4*q;sy=1-.62*spring-.9*q;dy=.42*q-.2*spring;break;
    case 'swirl':angle=-PI*1.6*q;dx=-1.5*q*cos(order*5);dy=1.5*q*sin(order*5+1);sx=sy=max(.05,e);break;
    case 'rain':dy=-2.1*(1-bounce(p));break;
    case 'drawer':mask(-half-em*.12,-tall,w+em*.24,h);dy=1.15*q*h/em;alpha=1;break;
    case 'shuttle':mask(-half-em*.12,-tall,w+em*.24,h);dy=dir*1.15*q*h/em;alpha=1;break;
    case 'gather':dx=-(order-.5)*min(count,14)*.52*q;sx=sy=.4+.6*e;alpha=clamp(p*2.5);break;
    case 'wind':dx=2.4*q;skew=-.9*q;alpha=clamp(p*2.2);break;
    case 'chop':dy=-1.5*(p<.4?1-(p/.4)**2:0);angle=p<.4?-.3*(1-p/.4):.16*sin((p-.4)*19)*(1-p)*dir;break;
    case 'inflate':sx=sy=max(.02,1-q+.52*spring);break;
    case 'tumble':dy=-1.6*(1-bounce(p));angle=dir*PI*1.1*(1-p)**2;break;
    case 'wflip':sy=max(.02,cos(PI*.5*q)-.2*spring);dy=-.7*q;sx=1-.12*q;break;
    case 'slam':{const k=clamp(p*2.3);sx=sy=1+2*(1-k)**2-(k===1?.06*sin((p-.43)*24)*(1-p)*2:0);alpha=clamp(k*1.8);break;}
    case 'wmask':mask(-half-em*.15,-tall,w+em*.3,h);dy=1.12*q*h/em;angle=.09*q;alpha=1;break;
    case 'hinge':ctx.translate(-half,-tall*.7);ctx.rotate(1.35*q-.55*spring);ctx.translate(half,tall*.7);alpha=clamp(p*4);break;
    case 'sides':dx=dir*2.6*q;alpha=clamp(p*2.6);break;
    case 'wstretch':sx=1+2.3*q;sy=max(.05,1-.8*q);alpha=clamp(p*3);break;
    case 'wdrop':dy=-1.7*(1-bounce(p));angle=dir*.12*q;break;
    case 'wspin':sx=cos(PI*q);dy=-.28*sin(PI*p);break;
    case 'swap':dx=dir*3.4*q;alpha=clamp(p*2.6);break;
    case 'unfold':mask(-half*e-em*.1,-tall,(w*e+em*.2),h);sx=.7+.3*e;alpha=1;break;
    case 'skate':dx=-3*q+.12*spring;skew=.6*q-.35*spring;alpha=clamp(p*3);break;
    case 'block':case 'duo':case 'blockup':{
      const c=colors[i%colors.length],c2=colors[(i+1)%colors.length];
      const a=inout(p/.46),b=inout((p-.46)/.5),L=-half,W=w,H=h*.96;
      if(id==='blockup'){bar(L,tall-h*a,W,h*a-h*b,c);mask(L-em,tall-h*b,W+em*2,h*b);}
      else{
        if(id==='duo'){const a2=inout((p+.13)/.46),b2=inout((p-.32)/.5);bar(L+W*b2,-H/2,W*(a2-b2),H,c2);}
        bar(L+W*b,-H/2,W*(a-b),H,c);mask(L-em,-tall*1.3,W*b+em*(b>0?1:0),h*1.3);
      }
      alpha=1;break;
    }
  }
  if(abs(sx)<.02)sx=.02;if(abs(sy)<.02)sy=.02;
  ctx.globalAlpha*=alpha;
  ctx.translate(dx*em,dy*em);ctx.rotate(angle);ctx.transform(sx,0,skew,sy,0,0);ctx.translate(-x,-y);
}

/** Copies du bloc entier : [{clip:[x,y,w,h], dx, dy, alpha, sx, hollow}] ; null quand l'effet est terminé. */
export function textPasses(key,t,box,em){
  const m=kinds.get(key);
  if(m?.unit!=='pass'||t>=1.3)return null;
  const p=clamp(t/1.25),q=(1-p)**3,{x,y,w,h}=box,P=[],pad=em*.5;
  const row=(i,n)=>[x-w,y-pad+(h+2*pad)*i/n,w*3,(h+2*pad)/n+.4];
  switch(m.id){
    case 'slices':for(let i=0;i<4;i++){const k=(1-clamp((p-i*.06)/.8))**3;P.push({clip:row(i,4),dx:(i%2?-1:1)*k*w*.9,alpha:clamp(p*5-i*.3)});}break;
    case 'stack':for(let i=3;i>0;i--)for(const s of [-1,1]){const k=1-inout((p-.35)/.6);P.push({dy:s*i*h*.86*out(p*2.4)*k,alpha:.75*clamp(k*3)*(1-i*.2),hollow:true});}P.push({alpha:clamp(p*5)});break;
    case 'trail':for(let i=5;i>=0;i--){const k=(1-clamp((p-i*.05)/.75))**3;P.push({dx:-k*(w*.7+em*2),alpha:i?(.42-i*.06)*clamp(q*9):clamp(p*5),hollow:i>2});}break;
    case 'halves':for(const s of [0,1])P.push({clip:row(s,2),dx:(s?1:-1)*q*w*.55,dy:(s?1:-1)*q*em*.35,alpha:clamp(p*3.5)});break;
    case 'cutup':{const n=7,f=floor(t*16),k=p<.78?1-p*.75:0;for(let i=0;i<n;i++)P.push({clip:row(i,n),dx:k*em*1.5*(hash(i*3+f)-.5)*(hash(i+f*7)>.35?1:0),alpha:hash(i*5+f*3)>.9*p+.72*(p<.2)?0.25:1});if(p>=.78)P.forEach(o=>{o.alpha=1;});break;}
    case 'strips':{const n=9;for(let i=0;i<n;i++){const k=(1-clamp((p-i*.045)/.6))**3,[X,Y,W,H]=row(i,n);P.push({clip:[X,Y,W,H*(1-k)],dy:-k*em*.4,alpha:1});}break;}
    case 'ripple':P.push({dx:-q*em*.8,dy:-q*em*.3,alpha:.6*clamp(p*3)*clamp(q*12),hollow:true},{dx:q*em*.8,dy:q*em*.3,alpha:.6*clamp(p*3)*clamp(q*12),hollow:true},{alpha:inout(p*1.5)});break;
  }
  return P;
}

/** Décalage continu d'une lettre. */
export function liveLetter(id,t,i,em){
  switch(id){
    case 'boil':{const n=floor(t*8);return {dx:(hash(i*7+n*31)-.5)*em*.045,dy:(hash(i*11+n*17)-.5)*em*.06,rot:(hash(i*5+n*13)-.5)*.13,s:1+(hash(i+n*23)-.5)*.05};}
    case 'hop':{const c=(t*1.5-i*.09)%1.8,j=c>0&&c<.45?sin(c/.45*PI):0;return {dx:0,dy:-j*em*.34,rot:0,s:1+j*.06};}
    case 'sway':return {dx:0,dy:sin(t*4+i*.7)*em*.035,rot:.13*sin(t*4+i*.7),s:1};
    case 'floaty':return {dx:cos(t*1.7+i*1.9)*em*.035,dy:sin(t*2.1+i*1.3)*em*.075,rot:.07*sin(t*1.5+i*2.3),s:1};
  }
  return null;
}
const channel=h=>{const n=parseInt(String(h).slice(1),16)||0;return [(n>>16)&255,(n>>8)&255,n&255];};
export const blend=(a,b,k)=>{const x=channel(a),y=channel(b);return '#'+x.map((v,i)=>round(v+(y[i]-v)*k).toString(16).padStart(2,'0')).join('');};
export const RAINBOW=['#ff5a6e','#ffb03a','#ffe14d','#4fe08a','#45c6ff','#a77bff'];
/** Remplissage animé : [ [position, couleur] … ] de gauche à droite. */
export function liveStops(id,t,base,colors){
  if(id==='shine'){
    const c=((t/1.9)%1)*1.7-.35,hi=blend(base,'#ffffff',.92),S=[[0,c],[1,c]].map(([p])=>[p,base]);
    for(const [d,col] of [[-.16,base],[-.03,hi],[.03,hi],[.16,base]]){const at=c+d;if(at>0&&at<1)S.push([at,col]);}
    if(abs(c)<.16){S[0][1]=blend(base,hi,1-abs(c)/.16);}
    if(abs(c-1)<.16){S[1][1]=blend(base,hi,1-abs(c-1)/.16);}
    return S.sort((a,b)=>a[0]-b[0]);
  }
  if(id==='rainbow'){
    const n=colors.length,k=((t*.38)%1)*n;
    return Array.from({length:9},(_,i)=>{const v=(i/8*n*.8-k+n*20)%n,j=floor(v);return [i/8,blend(colors[j%n],colors[(j+1)%n],v-j)];});
  }
  return null;
}

// ---------- fonds dessinés ----------
export const MORE_BGS={slant:'Parallélogramme',tape:'Ruban adhésif',brush:'Coup de pinceau',bubble:'Bulle de BD',burst:'Éclat',ticket:'Ticket',card:'Carte décalée',window:'Fenêtre',outline:'Cartouche',tag:'Étiquette de prix',stitch:'Écusson cousu',blob:'Tache douce'};
const poly=(c,ps)=>{c.beginPath();ps.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();};
const rr=(c,x,y,w,h,r)=>{r=max(0,min(r,w/2,h/2));c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();};
export function paintBg(c,shape,{lines,box,em,fill,second,line}){
  const {x,y,w,h}=box,cx=x+w/2,cy=y+h/2;
  c.fillStyle=fill;c.lineJoin='round';
  if(shape==='slant'||shape==='tape'||shape==='brush'){
    lines.forEach((l,i)=>{
      const pad=l.px*.42,H=l.lh*1.02,L=l.x-pad,W=l.w+pad*2,Y=l.y;
      if(shape==='slant'){const k=H*.22;poly(c,[[L+k,Y-H/2],[L+W+k,Y-H/2],[L+W-k,Y+H/2],[L-k,Y+H/2]]);c.fill();}
      if(shape==='tape'){
        c.save();c.translate(L+W/2,Y);c.rotate((i%2?1:-1)*.022);const n=6,ps=[];
        for(let j=0;j<=n;j++)ps.push([-W/2-(j%2?.12:0)*em,-H/2+H*j/n]);for(let j=n;j>=0;j--)ps.push([W/2+(j%2?.12:0)*em,-H/2+H*j/n]);
        poly(c,ps);c.fill();c.fillStyle='rgba(255,255,255,.16)';c.fillRect(-W/2,-H*.36,W,H*.12);c.restore();c.fillStyle=fill;
      }
      if(shape==='brush'){
        const n=22,top=[],bot=[];
        for(let j=0;j<=n;j++){const q=j/n,k=hash(j*3+i*41+2),m=hash(j*7+i*13+5);top.push([L-pad*.5+(W+pad)*q,Y-H*(.44+.07*k)+sin(q*5)*H*.03]);bot.push([L-pad*.5+(W+pad)*q,Y+H*(.42+.09*m)+sin(q*4)*H*.03]);}
        poly(c,[...top,[L+W+pad*1.25,Y-H*.2],[L+W+pad*.75,Y-H*.03],[L+W+pad*1.5,Y+H*.13],[L+W+pad*.6,Y+H*.25],...bot.reverse(),[L-pad*.95,Y+H*.2],[L-pad*.6,Y],[L-pad*1.1,Y-H*.22]]);c.fill();
        for(let j=0;j<3;j++)c.fillRect(L+W+pad*(.9+.5*j*.4),Y+H*(-.31+.24*j),pad*(.8-.18*j),max(1,H*.022));
      }
    });
    return;
  }
  const p=em*.28,X=x-p,Y=y-p*.5,W=w+p*2,H=h+p;
  const stroke=(col,lw)=>{c.strokeStyle=col;c.lineWidth=lw;c.stroke();};
  switch(shape){
    case 'bubble':{
      const tail=k=>[[cx-W*.2-k,Y+H*.8],[cx-W*.06+k,Y+H*.8],[cx-W*.24-k,Y+H+em*.5+k*1.4]],r=min(H*.46,em*.62),o=em*.055;
      c.fillStyle=second;rr(c,X-o,Y-o,W+2*o,H+2*o,r+o);c.fill();poly(c,tail(o*1.5));c.fill();
      c.fillStyle=fill;rr(c,X,Y,W,H,r);c.fill();poly(c,tail(0));c.fill();break;
    }
    case 'burst':{
      const n=18,star=k=>Array.from({length:n*2},(_,i)=>{const z=i*PI/n-PI/2,r=(i%2?.88:1.08+.09*hash(i))*k;return [cx+cos(z)*(W*.66)*r,cy+sin(z)*(H*.84)*r];});
      c.fillStyle=second;c.save();c.translate(em*.07,em*.09);poly(c,star(1.03));c.fill();c.restore();c.fillStyle=fill;poly(c,star(1));c.fill();break;
    }
    case 'ticket':{
      const r=min(H*.16,em*.2),k=r*.5522,arc=(s)=>{};void arc;
      c.beginPath();c.moveTo(X,Y);c.lineTo(X+W,Y);c.lineTo(X+W,cy-r);c.bezierCurveTo(X+W-r*1.33,cy-r,X+W-r*1.33,cy+r,X+W,cy+r);c.lineTo(X+W,Y+H);c.lineTo(X,Y+H);c.lineTo(X,cy+r);c.bezierCurveTo(X+r*1.33,cy+r,X+r*1.33,cy-r,X,cy-r);c.closePath();c.fill();void k;
      c.save();c.setLineDash([em*.09,em*.075]);c.beginPath();c.moveTo(X+r*1.9,Y+em*.1);c.lineTo(X+r*1.9,Y+H-em*.1);c.moveTo(X+W-r*1.9,Y+em*.1);c.lineTo(X+W-r*1.9,Y+H-em*.1);stroke(second,max(1,em*.028));c.restore();break;
    }
    case 'card':{const o=em*.17;c.fillStyle=second;c.fillRect(X+o,Y+o,W,H);c.fillStyle=fill;c.fillRect(X,Y,W,H);c.beginPath();c.rect(X,Y,W,H);stroke(line,max(1,em*.045));break;}
    case 'window':{
      const b=em*.36,Y0=Y-b*.8,H0=H+b*.8,r=em*.16;rr(c,X,Y0,W,H0,r);c.fill();
      c.save();rr(c,X,Y0,W,H0,r);c.clip();c.fillStyle=second;c.fillRect(X,Y0,W,b);c.restore();
      ['#ff5f57','#febc2e','#28c840'].forEach((col,i)=>{c.fillStyle=col;c.beginPath();c.arc(X+b*(.6+i*.55),Y0+b/2,b*.17,0,T);c.fill();});break;
    }
    case 'outline':rr(c,X,Y,W,H,H/2);c.fill();rr(c,X,Y,W,H,H/2);stroke(second,max(1.5,em*.06));rr(c,X+em*.11,Y+em*.11,W-em*.22,H-em*.22,H/2);stroke(second,max(1,em*.02));break;
    case 'tag':{
      const k=H*.36;poly(c,[[X-k,cy],[X,Y],[X+W,Y],[X+W,Y+H],[X,Y+H]]);c.fill();c.fillStyle=second;c.beginPath();c.arc(X-k*.18,cy,em*.09,0,T);c.fill();break;
    }
    case 'stitch':{rr(c,X,Y,W,H,em*.3);c.fill();c.save();c.setLineDash([em*.13,em*.09]);rr(c,X+em*.1,Y+em*.1,W-em*.2,H-em*.2,em*.22);stroke(second,max(1.2,em*.04));c.restore();break;}
    case 'blob':{
      const n=48;poly(c,Array.from({length:n},(_,i)=>{const z=i*T/n,a=cos(z),b=sin(z),s=(abs(a)**2.6+abs(b)**2.6)**(-1/2.6),k=1+.05*sin(z*3+.6)+.04*cos(z*5);return [cx+a*s*W*.56*k,cy+b*s*H*.64*k];}));c.fill();break;
    }
  }
}

// ---------- décors dessinés ----------
export const MORE_DECOS={swoosh:'Coup de pinceau',circled:'Entouré à la main',rays:'Rayons',sparkle:'Étincelles',zigzag:'Zigzag',double:'Double filet',dots:'Points de suite',crown:'Couronne',arrowed:'Flèche dessinée',slashes:'Traits d’énergie',ticks:'Repères de cadrage',laurel:'Lauriers'};
export const DECO_PAD={rays:.75,sparkle:.5,circled:.45,crown:.85,arrowed:.9,slashes:.75,ticks:.35,laurel:1.05,swoosh:.35,zigzag:.35,double:.25,dots:.4};
export function paintDeco(c,deco,p,box,em){
  const {x,y,w,h}=box,cx=x+w/2,cy=y+h/2,R=x+w,B=y+h;
  c.lineCap='round';c.lineJoin='round';
  const line=(ps,lw)=>{const n=max(2,Math.ceil(ps.length*p));c.lineWidth=lw;c.beginPath();ps.slice(0,n).forEach(([X,Y],i)=>i?c.lineTo(X,Y):c.moveTo(X,Y));c.stroke();};
  const curve=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
  const star=(X,Y,r)=>{if(r<=.2)return;poly(c,Array.from({length:8},(_,i)=>{const z=i*PI/4-PI/2,k=i%2?r*.24:r;return [X+cos(z)*k,Y+sin(z)*k];}));c.fill();};
  switch(deco){
    case 'swoosh':{const L=w*.94*p,x0=cx-w*.47,top=curve(26,q=>[x0+L*q,B-em*.02-em*.1*sin(q*PI)-em*.05*q]),bot=curve(26,q=>[x0+L*q,B+em*.14*sin(q*PI)**.6-em*.1*sin(q*PI)-em*.05*q]);poly(c,[...top,...bot.reverse()]);c.fill();break;}
    case 'circled':line(curve(90,q=>{const z=-2.3+q*(T+.9),k=1+.035*sin(q*7)+q*.035;return [cx+cos(z)*(w*.56+em*.1)*k,cy+sin(z)*(h*.6+em*.08)*k];}),em*.075);break;
    case 'rays':for(let i=0;i<14;i++){const z=i*T/14+.12,k=i%2?.3:.5,a=cos(z),b=sin(z),s=(abs(a)**4+abs(b)**4)**-.25,X=cx+a*s*(w/2+em*.12),Y=cy+b*s*(h/2+em*.12);line([[X,Y],[X+a*em*k*p,Y+b*em*k*p]],em*.085);}break;
    case 'sparkle':for(const [X,Y,r,d] of [[x-em*.06,y+em*.02,.38,0],[x+em*.3,y-em*.26,.18,.2],[R+em*.04,B-em*.02,.34,.15],[R-em*.36,B+em*.24,.16,.35],[R+em*.02,y-em*.06,.22,.3]])star(X,Y,em*r*out((p-d)/(1-d)));break;
    case 'zigzag':line(curve(16,q=>[x+w*.06+w*.88*q,B+em*(round(q*16)%2?-.02:.15)]),em*.075);break;
    case 'double':for(const s of [y-em*.02,B+em*.02]){line([[cx-w*.5*p,s],[cx+w*.5*p,s]],em*.075);}for(const s of [y-em*.15,B+em*.15])line([[cx-w*.5*p,s],[cx+w*.5*p,s]],em*.025);break;
    case 'dots':for(let i=0;i<5;i++){const k=out(p*1.8-i*.18);if(k>0){c.beginPath();c.arc(cx+(i-2)*em*.34,B+em*.18,em*.075*k*(i===2?1.5:1),0,T);c.fill();}}break;
    case 'crown':{const Y=y-em*.08,s=em*.72*p;if(s>1){poly(c,[[cx-s*.75,Y],[cx-s*.92,Y-s*.72],[cx-s*.42,Y-s*.36],[cx,Y-s*.92],[cx+s*.42,Y-s*.36],[cx+s*.92,Y-s*.72],[cx+s*.75,Y]]);c.fill();for(const [X,Z] of [[-.92,.78],[0,1],[.92,.78]]){c.beginPath();c.arc(cx+X*s,Y-Z*s,s*.1,0,T);c.fill();}}break;}
    case 'arrowed':{const X=R+em*.12,P=curve(30,q=>[X+em*.62*sin(q*PI*.95)+em*.05,y-em*.42+(h*.5+em*.42)*q]);line(P,em*.075);if(p>.85){const [ax,ay]=P.at(-1);line([[ax+em*.3,ay-em*.22],[ax,ay],[ax+em*.3,ay+em*.16]],em*.075);}break;}
    case 'slashes':for(const s of [-1,1])for(let i=0;i<3;i++){const X=cx+s*(w/2+em*.12),z=(i-1)*.5,L=em*(i===1?.52:.4)*p;line([[X+s*cos(z)*em*.06,cy+sin(z)*h*.5],[X+s*(cos(z)*em*.06+cos(z)*L),cy+sin(z)*h*.5+sin(z)*L]],em*.085);}break;
    case 'ticks':{const o=em*.12,L=em*.3*p;for(const i of [-1,1])for(const j of [-1,1]){const X=cx+i*(w/2+o),Y=cy+j*(h/2+o);line([[X,Y-j*L],[X,Y],[X-i*L,Y]],em*.05);}for(const i of [-1,1])line([[cx+i*(w/2+o-em*.08),cy],[cx+i*(w/2+o+em*.1*p),cy]],em*.05);break;}
    case 'laurel':for(const s of [-1,1]){const r=max(h*.62,em*.72),X=cx+s*(w/2+em*.02),pt=q=>[X+s*em*.72*sin(q*PI*.86+.25),cy+r-2*r*q];line(curve(20,pt),em*.035);for(let i=1;i<8;i++){const q=i/8.4;if(q>p)continue;const [lx,ly]=pt(q);for(const k of [-1,1]){const z=-PI/2+s*(k*.75-(q-.5)*1.6);c.save();c.translate(lx,ly);c.rotate(z);poly(c,[[0,0],[em*.13,-em*.075],[em*.31,0],[em*.13,em*.075]]);c.fill();c.restore();}}}break;
  }
}

// ---------- tuiles derrière chaque lettre ----------
export const TILES={none:'Aucune',square:'Carrés',round:'Carrés arrondis',circle:'Ronds',paper:'Papier découpé',key:'Touches de clavier',flip:'Afficheur à volets'};
export function paintTile(c,kind,x,y,w,em,fill,i){
  const s=max(w+em*.26,em*.92),h=em*1.16;
  c.save();c.translate(x,y);c.fillStyle=fill;
  if(kind==='square'){c.fillRect(-s/2,-h/2,s,h);}
  if(kind==='round'){rr(c,-s/2,-h/2,s,h,em*.24);c.fill();}
  if(kind==='circle'){c.beginPath();c.arc(0,0,max(s,h)*.53,0,T);c.fill();}
  if(kind==='paper'){const j=n=>(hash(i*13+n)-.5)*em*.16,ps=[[-s/2+j(1),-h/2+j(2)],[-s*.1,-h/2+j(9)*.5],[s/2+j(3),-h/2+j(4)],[s/2+j(5),h/2+j(6)],[s*.15,h/2+j(10)*.5],[-s/2+j(7),h/2+j(8)]];
    c.save();c.translate(em*.04,em*.06);c.fillStyle='rgba(0,0,0,.28)';poly(c,ps);c.fill();c.restore();c.fillStyle=fill;poly(c,ps);c.fill();}
  if(kind==='key'){c.fillStyle=blend(fill,'#000000',.42);rr(c,-s/2-em*.03,-h/2,s+em*.06,h+em*.17,em*.2);c.fill();c.fillStyle=fill;rr(c,-s/2,-h/2-em*.03,s,h,em*.18);c.fill();c.fillStyle='rgba(255,255,255,.2)';rr(c,-s/2+em*.08,-h/2+em*.03,s-em*.16,em*.07,em*.035);c.fill();}
  if(kind==='flip'){rr(c,-s/2,-h/2,s,h,em*.1);c.fill();c.fillStyle='rgba(255,255,255,.07)';rr(c,-s/2,-h/2,s,h/2,em*.1);c.fill();}
  c.restore();
}
export const flipSeam=(c,x,y,w,em)=>{const s=max(w+em*.26,em*.92);c.fillStyle='rgba(0,0,0,.62)';c.fillRect(x-s/2,y-em*.018,s,em*.036);};
