// Calques vectoriels légers, sans vidéo ou fichier distant.
import {overlays,drawOverlay} from './overlays.js';
const originals=[
  ['halo','Anneau solaire','ffbe52'],['pulse','Écho lumineux','4cffe8'],['nova','Supernova','ff976c'],['stars','Poussière d’or','ffe580'],
  ['flare','Reflet optique','93c4ff'],['prism','Prisme','c097ff'],['sunbeam','Rayons','ffd876'],['bokeh','Bokeh','ffac95'],
  ['comic','Lignes d’action','ffffff'],['scribble','Cercle au feutre','ffea5d'],['arrows','Triple flèche','45ffd1'],['focus','Viseur','fd6174'],
  ['burst','Traits pop','ff6895'],['orbit','Traînée orbitale','b599ff'],['rain','Pluie de néons','59cfff'],['corners','Cadre animé','ffffff']
].map(([key,name,color],i)=>({id:'accent-'+key,name,key,accent:true,cat:i<8?'Lumières':'Graphismes',
  style:{element:'accent-'+key,color:'#'+color,animSpeed:1},clip:{out:2.4,animOut:{type:'fade',dur:.38}}}));
export const accents=[...originals,...overlays];
const byId=new Map(accents.map(a=>[a.id,a]));
export const accentOf=c=>byId.get(c.style?.element);
export const accentIntro=1.48;
const tau=Math.PI*2;
export function drawAccent(g,c,local,W,H){
  const item=accentOf(c);
  if(item?.overlay)return drawOverlay(g,c,local,W,H,item.key);
  const k=Math.min(W,H)*c.scale/400,x=W*(.5+c.x),y=H*(.5+c.y);
  const t=Math.min(1,Math.max(0,(local-c.in)*c.style.animSpeed/accentIntro));
  const color=c.style.color,p=1-(1-t)**3,r=28+110*p;
  const {key}=accentOf(c);
  const {cos,sin}=Math;
  const pt=(a,d)=>[d*cos(a),d*sin(a)];
  const line=(a,b,u,v,w,alpha=1,col=color)=>{
    g.save();g.globalAlpha*=alpha;g.lineWidth=w;g.strokeStyle=col;
    g.beginPath();g.moveTo(a,b);g.lineTo(u,v);g.stroke();g.restore();
  };
  const arc=(a,b,d,f,l,w,alpha=1)=>{
    g.save();g.globalAlpha*=alpha;g.strokeStyle=color;g.lineWidth=w;
    g.beginPath();g.arc(a,b,d,f,l);g.stroke();g.restore();
  };
  const glow=(a,b,d,alpha)=>{
    const fill=g.createRadialGradient(a,b,0,a,b,d);
    fill.addColorStop(0,'#ffffff');fill.addColorStop(.24,color);fill.addColorStop(1,color+'00');
    g.save();g.globalAlpha*=alpha;g.fillStyle=fill;g.fillRect(a-d,b-d,d*2,d*2);g.restore();
  };
  g.save();g.translate(x,y);g.scale(k,k);g.lineCap='round';g.globalAlpha*=c.opacity*Math.min(1,t*9);
  switch(key){
    case 'halo':
      for(let j=5;j>=1;j--)arc(0,0,r,-1,-1+tau*p,j*j*1.6,1/(j*j));
      glow(...pt(tau*p-1,r),35,1);break;
    case 'pulse':
      for(let i=0;i<4;i++){const u=Math.max(0,t-i*.14);arc(0,0,165*(1-(1-u)**2),0,tau,2+4*(1-u),.95-.86*u);}break;
    case 'nova':
    case 'burst':
    case 'comic':
    case 'sunbeam':{
      const count=({nova:32,burst:12,comic:64,sunbeam:22})[key];
      for(let i=0;i<count;i++){
        const a=i*tau/count+.22*t,d=sin(i*77)*15;
        if(key==='comic')line(...pt(a,168+d),...pt(a,114+d-19*sin(t*9+i)),1+i%3,.88);
        if(key==='sunbeam')line(...pt(a,42*p),...pt(a,158*p+d),6+i%4,.21+.16*cos(i+t*6));
        if(key==='burst')line(...pt(a,r*.76),...pt(a,r+d),7,.95);
        if(key==='nova')line(...pt(a,r*.38),...pt(a,r+d*2),i%2?1.5:3,.65+.34*cos(t*8+i));
      }
      if(key==='nova'||key==='sunbeam')glow(0,0,125*p+4,.56);break;
    }
    case 'stars':
    case 'bokeh':
      for(let i=0;i<30;i++){
        const a=2.4*i+.27*t,[u,v]=pt(a,(26+119*Math.abs(sin(5*i)))*(.55+.45*p));
        const d=2+9*(1+sin(i+10*t))*.5;
        if(key==='bokeh')glow(u,v,d*3.1,.42);
        else{glow(u,v,d*1.7,.75);line(u-d,v,u+d,v,1.6);line(u,v-d,u,v+d,1.6);}
      }break;
    case 'flare':
      g.rotate(-.27);line(-170,0,170,0,1.5,.7);glow(160*p-92,0,60,.88);
      for(let i=1;i<6;i++)arc(-i*29*p,0,i*4,0,tau,1+i,.35);break;
    case 'prism':
      for(let i=0;i<5;i++){
        const points=[0,1,2].map(j=>pt(tau*j/3-1.6+(1-p)*2+i*.075,155-i*16));
        for(let j=0;j<3;j++)line(...points[j],...points[(j+1)%3],3,.9-i*.14,i%2?color:'#ffffff');
      }break;
    case 'scribble':
      g.rotate(-.18);g.scale(1,.7);arc(0,0,144,-2,-2+tau*p,8);
      arc(6,-6,148,1,1+tau*Math.max(0,p-.29),3);break;
    case 'arrows':
      for(let i=0;i<3;i++){const u=(i-1)*76-50*(1-p),a=.68+.31*cos(9*t-2*i);
        line(u-24,-65,u+26,0,17,a);line(u+26,0,u-24,65,17,a);}break;
    case 'focus':
    case 'corners':
      for(const i of [-1,1])for(const j of [-1,1]){
        const a=i*(key==='focus'?164-55*p:162),b=j*(key==='focus'?164-55*p:104);
        line(a,b,a-i*51*p,b,6);line(a,b,a,b-j*51*p,6);
      }
      if(key==='focus'){arc(0,0,40,0,tau,2);line(0,-12,0,12,3);line(-12,0,12,0,3);}
      break;
    case 'orbit':
      g.rotate(-.42);g.scale(1,.43);
      for(let i=0;i<44;i++)glow(...pt(t*8-i*.076,147),3+(44-i)*.37,1-i/44);
      arc(0,0,147,0,tau,1.5,.56);break;
    case 'rain':
      for(let i=0;i<28;i++){
        const a=135*sin(i*55),b=((i*71+t*466)%286)-140;
        line(a,b,a-11,b+31,i%3+1,.32+.24*(i%3));
      }break;
  }
  g.restore();
  return {x:x-186*k,y:y-186*k,w:372*k,h:372*k};
}
