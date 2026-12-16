import {modelCuts,modelOverlap,transitionSource} from './cut.js';
import {incomingTime} from './frameTiming.js';
import {animFx,propsAt} from './effects.js';
import {stabAt} from './stabilization.js';

export const sceneStyles=[
  ['summit','Sommet','ALTITUDE',-10,0,{size:72,letterSpacing:.14,strokeW:1}],
  ['road','Route','DÉPART',0,60,{size:116,strokeW:0,shadow:false,weight:900,color:'#fff5da'}],
  ['stone','Relief 3D','HORIZON',-5,15,{size:89,strokeW:1,extrude:12,extrudeColor:'#34364a',fill:'gradient',grad:['#ffffff','#c2cef3']}],
  ['neon','Néon','MINUIT',-7,0,{size:80,color:'#efffff',glow:88,glowColor:'#00dfff',strokeW:1,stroke:'#49edff'}],
  ['sign','Panneau','CENTRE',0,0,{size:58,bg:true,bgOpacity:.95,bgColor:'#12644f',strokeW:0,letterSpacing:.09}],
  ['label','Repère','REFUGE',-10,0,{size:48,bg:true,bgShape:'pill',bgOpacity:.86,bgColor:'#151524',color:'#ffdc64',strokeW:0}],
  ['outline','Contour','VITESSE',0,25,{size:108,hollow:true,stroke:'#ffffff',strokeW:3,italic:true}],
  ['gold','Or sculpté','RIVIERA',-7,0,{size:80,letterSpacing:.08,fill:'gradient',grad:['#ffffef','#ffb43d'],strokeW:0,extrude:6,extrudeColor:'#703e1e'}]
].map(([id,name,text,y,tilt,style])=>({id,name,text,y,tilt,style}));

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const radians=Math.PI/180;
function rotate(x,y,r){
  return [x*Math.cos(r)-y*Math.sin(r),x*Math.sin(r)+y*Math.cos(r)];
}

// L'image du plan entrant est déjà avancée à la fin de la transition.
export function sceneTiming(state,c,position){
  const prev=transitionSource(state.clips,c);
  const cut=c.trans&&modelCuts(state).incoming.get(c);
  const overlap=cut?modelOverlap(c,cut):prev?Math.min(c.trans.dur,c.start-prev.start,(c.out-c.in)/c.speed):0;
  return {overlap,at:incomingTime(position,c.start,overlap)};
}
function elapsed(c,source,overlap){
  const t=(source-c.in)/c.speed;
  return t<overlap?2*t-overlap:t;
}

// Coordonnées du fichier orienté vers le projet, en unités de petit côté.
function project(c,m,W,H,src,x,y){
  const time=c.start+(src-c.in)/c.speed;
  const v=propsAt(c,time),f=animFx(c,time);
  const k=(c.fit==='cover'?Math.max:Math.min)(W/m.width,H/m.height)*v.scale*f.scale;
  let X=(x-.5)*m.width*k,Y=(y-.5)*m.height*k;
  if(c.stab?.samples?.length){
    const s=stabAt(c.stab,src),z=c.stab.zoom||1.08;
    [X,Y]=rotate(X,Y,s.da);
    X=(X+s.dx*m.width*k)*z;Y=(Y+s.dy*m.height*k)*z;
  }
  const [dx,dy]=rotate(c.flip?-X:X,Y,(v.rot+f.rot)*radians);
  return [W*(v.x+f.dx)+dx,H*(v.y+f.dy)+dy];
}

// Les deux analyses Vision peuvent fournir des horodatages différents.
function at(rows,t,index){
  let i=index.i;
  while(i+1<rows.length&&rows[i+1][0]<=t)i++;
  index.i=i;
  const a=rows[i],b=rows[i+1]||a,p=clamp((t-a[0])/(b[0]-a[0]||1),0,1);
  return [a[1]+(b[1]-a[1])*p,a[2]+(b[2]-a[2])*p];
}

export function sceneTitle(c,m,aspect,rows,other,options={}){
  if(rows.length<3||other&&other.length<3)throw Error('Repère perdu. Choisis une zone plus détaillée.');
  const preset=sceneStyles.find(a=>a.id===options.preset)||sceneStyles[0];
  const W=Math.max(1,aspect),H=Math.max(1,1/aspect);
  const start=rows[0][0],end=Math.min(c.out,rows.at(-1)[0],other?.at(-1)?.[0]??Infinity);
  const index={i:0},raw=[];
  const relative=t=>elapsed(c,t,options.overlap)-elapsed(c,start,options.overlap);
  let initial=0,lastAngle=0;
  for(const [t,u,v,size=1,spin=0] of rows){
    if(t>end||raw.length&&t<=raw.at(-1).t)continue;
    let [x,y]=project(c,m,W,H,t,u,v),angle=0,scale=1;
    if(other){
      const [X,Y]=project(c,m,W,H,t,...at(other,t,index));
      const d=Math.hypot(X-x,Y-y);
      if(!raw.length){
        if(d<.055)throw Error('Écarte les deux repères pour définir la direction du texte.');
        initial=d;
      }
      if(d<initial*.22||d>initial*4)break;
      angle=Math.atan2(Y-y,X-x)/radians;
      if(!raw.length)angle-=180*Math.round(angle/180);
      else angle+=360*Math.round((lastAngle-angle)/360);
      lastAngle=angle;
      scale=options.zoom===false?1:d/initial;
      x=(X+x)/2;y=(Y+y)/2;
    }else if(rows[0].length>=4){
      // Projeter un axe local pour conserver le décalage d'un titre
      // au-dessus de son repère même en cas de zoom ou de roulis.
      const [X,Y]=project(c,m,W,H,t,u+size*Math.cos(spin)*.01,v+size*Math.sin(spin)*.01*m.width/m.height);
      const d=Math.hypot(X-x,Y-y),theta=Math.atan2(Y-y,X-x)/radians;
      if(!raw.length)initial={d,theta};
      if(initial.d>0){
        scale=d/initial.d;
        angle=theta-initial.theta;
        angle+=360*Math.round((lastAngle-angle)/360);
        lastAngle=angle;
      }
    }
    raw.push({t,x,y,angle,scale});
  }
  const last=raw.at(-1)?.t;
  if(raw.length<3||(last-start)/c.speed<.1)throw Error('Suivi trop court. Sélectionne un autre détail ou avance moins loin dans le plan.');
  const smooth=(options.smooth??0)/100*.06*c.speed;
  const keys=[];
  for(let i=0;i<raw.length;i++){
    const r=raw[i],t=relative(r.t);

    let x=0,y=0,scale=0,rot=0,sum=0;
    const radius=Math.min(smooth*2.5,r.t-start,last-r.t);
    let j=i;
    while(j>0&&raw[j-1].t>=r.t-radius)j--;
    for(;j<raw.length&&raw[j].t<=r.t+radius;j++){
      const a=raw[j],w=Math.exp(-.5*((a.t-r.t)/(smooth||1))**2);
      x+=a.x*w;y+=a.y*w;scale+=a.scale*w;rot+=a.angle*w;sum+=w;
    }
    scale/=sum;rot=rot/sum+(options.angle||0);
    const [dx,dy]=rotate((options.x||0)*scale/100,(options.y??preset.y)*scale/100,rot*radians);
    keys.push({t,x:(x/sum+dx)/W,y:(y/sum+dy)/H,rot,scale,opacity:1});
  }
  const limit=options.end??c.out;
  const out=relative(limit-last<=.09?limit:last);
  const style={...preset.style,planeTilt:options.tilt??preset.tilt,size:options.size||preset.style.size};
  return {text:options.text?.trim()||preset.text,style,clip:{out,keys,sceneSource:c.id}};
}
