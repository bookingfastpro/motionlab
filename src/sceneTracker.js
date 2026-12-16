// Alignement direct sur l'image de référence, en pixels sous-échantillonnés.
// La transformation (a,b) représente zoom et rotation autour du point choisi.
import {pyramid} from './stabilization.js';

export function sceneSize(w,h){
  const k=Math.min(1,768/Math.max(w,h));
  return [w,h].map(d=>Math.max(4,4*Math.round(d*k/4)));
}

function read({pixels,w,h},x,y){
  if(x<0||y<0||x>=w-1||y>=h-1)return NaN;
  const i=x|0,j=y|0,k=j*w+i,u=x-i,v=y-j;
  return (pixels[k]*(1-u)+pixels[k+1]*u)*(1-v)+(pixels[k+w]*(1-u)+pixels[k+w+1]*u)*v;
}

function reference(image,box){
  const [l,t,w,h]=box;
  const bw=w*image.w,bh=h*image.h;
  const cx=(l+w/2)*image.w-.5,cy=(t+h/2)*image.h-.5;
  // Densifier le dernier niveau pour que les reflets et les détails fins
  // ne dominent pas le résultat en passant entre les points de la grille.
  const n=Math.max(9,Math.min(45,Math.ceil(Math.min(bw,bh))));
  const samples=[];
  let sum=0,sq=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=((i+.5)/n-.5)*bw,v=((j+.5)/n-.5)*bh;
    const value=read(image,cx+u,cy+v);
    if(!Number.isFinite(value))continue;
    sum+=value;sq+=value*value;
    samples.push({u,v,value});
  }
  const mean=sum/samples.length;
  const sd=Math.sqrt(Math.max(0,sq/samples.length-mean*mean));
  for(const p of samples)p.value-=mean;
  return {samples,sd,mean};
}

// Résolution du petit système normal symétrique (déplacement, zoom et angle).
function solve(M){
  for(let i=0;i<4;i++){
    const d=M[i*5+i];
    if(!(d>1e-6))return false;
    for(let k=i+1;k<5;k++)M[5*i+k]/=d;
    for(let j=0;j<4;j++)if(j!==i){
      const f=M[j*5+i];
      for(let k=i+1;k<5;k++)M[j*5+k]-=f*M[i*5+k];
    }
  }
  return true;
}

function fit(ref,img,pose,level){
  const {samples,sd,mean}=ref;
  const step=2**level;
  let x=pose.x/step-.5,y=pose.y/step-.5,a=pose.a,b=pose.b;
  const M=new Float64Array(20);
  // Éliminer les variations d'exposition et de contraste du système.
  // Une ombre qui passe sur le motif ne doit pas faire pivoter le titre.
  const bias=new Float64Array(5),gain=new Float64Array(5);
  let best=-1,result=pose;
  if(sd<2)return {...pose,score:-1};
  for(let iter=0;iter<10;iter++){
    M.fill(0);bias.fill(0);gain.fill(0);
    let weight=0,light=0,power=0;
    let count=0,sx=0,sy=0,xx=0,yy=0,xy=0;
    for(const {u,v,value} of samples){
      const X=x+a*u-b*v,Y=y+b*u+a*v;
      if(X<1||X>=img.w-2||Y<1||Y>=img.h-2)continue;
      const val=read(img,X,Y)-mean;
      sx+=val;sy+=value;xx+=val*val;yy+=value*value;xy+=val*value;count++;
      const gx=(read(img,X+1,Y)-read(img,X-1,Y))*.5;
      const gy=(read(img,X,Y+1)-read(img,X,Y-1))*.5;
      const ga=gx*u+gy*v,gb=gy*u-gx*v,e=value-val;
      const w=1/(1+(e/Math.max(18,sd))**2);
      const wv=w*value;
      weight+=w;light+=wv;power+=wv*value;
      bias[0]+=w*gx;bias[1]+=w*gy;bias[2]+=w*ga;bias[3]+=w*gb;bias[4]+=w*e;
      gain[0]+=wv*gx;gain[1]+=wv*gy;gain[2]+=wv*ga;gain[3]+=wv*gb;gain[4]+=wv*e;
      M[0]+=w*gx*gx;M[1]+=w*gx*gy;M[2]+=w*gx*ga;M[3]+=w*gx*gb;M[4]+=w*gx*e;
      M[6]+=w*gy*gy;M[7]+=w*gy*ga;M[8]+=w*gy*gb;M[9]+=w*gy*e;
      M[12]+=w*ga*ga;M[13]+=w*ga*gb;M[14]+=w*ga*e;
      M[18]+=w*gb*gb;M[19]+=w*gb*e;
    }
    if(count<samples.length*.65)break;
    const variance=xx-sx*sx/count;
    if(variance<count*4)break;
    const score=(xy-sx*sy/count)/Math.sqrt(variance*(yy-sy*sy/count));
    if(score>best){
      best=score;result={x:(x+.5)*step,y:(y+.5)*step,a,b};
    }else if(score<best-.02)break;
    if(score>.99999)break;
    const det=weight*power-light*light;
    if(det<=1e-6)break;
    for(let i=0;i<4;i++){
      const offset=(power*bias[i]-light*gain[i])/det;
      const contrast=(weight*gain[i]-light*bias[i])/det;
      for(let j=i;j<5;j++)M[i*5+j]-=offset*bias[j]+contrast*gain[j];
    }
    M[5]=M[1];M[10]=M[2];M[11]=M[7];M[15]=M[3];M[16]=M[8];M[17]=M[13];
    const energy=M[0]+M[6];
    if(M[0]*M[6]-M[1]*M[1]<energy*energy*.0005)break;
    // Pénaliser les variations de l'axe local davantage quand le motif
    // se déforme. La translation reste libre, même à grande vitesse.
    const stiffness=energy*(1+350*Math.min(1,Math.max(0,(1-score)*8)));
    M[12]+=stiffness;M[18]+=stiffness;
    if(!solve(M))break;
    const k=Math.max(1,Math.hypot(M[4],M[9])/2,Math.hypot(M[14],M[19])/.06);
    x+=M[4]/k;y+=M[9]/k;a+=M[14]/k;b+=M[19]/k;
    if(Math.hypot(M[4],M[9],M[14]*10,M[19]*10)<.001)break;
  }
  return {...result,score:best};
}

// Lors d'un mouvement brusque, rechercher le motif sur une grille grossière
// avant l'alignement fin. Ne jamais apprendre le fond après une occultation.
function recover(ref,img,p){
  let best=-1,result=p;
  const samples=ref.samples.filter((_,i)=>i%5===0);
  for(let j=-12;j<=12;j++)for(let i=-12;i<=12;i++){
    let n=0,s=0,q=0,c=0,v=0,z=0;
    for(const {u,value,v:dy} of samples){
      const f=read(img,p.x/4-.5+i+p.a*u-p.b*dy,p.y/4-.5+j+p.b*u+p.a*dy);
      if(!Number.isFinite(f))continue;
      n++;s+=f;q+=f*f;c+=f*value;v+=value;z+=value*value;
    }
    if(n<samples.length*.7||q-s*s/n<4*n)continue;
    const score=(c-s*v/n)/Math.sqrt((q-s*s/n)*(z-v*v/n))-.0008*(i*i+j*j);
    if(score>best){best=score;result={...p,x:p.x+4*i,y:p.y+4*j};}
  }
  return result;
}

function anchor(w,h,box){
  let pose={x:w*(box[0]+box[2]/2),y:h*(box[1]+box[3]/2),a:1,b:0};
  let vx=0,vy=0,refs;
  return levels=>{
    if(!refs){
      refs=levels.map(level=>reference(level,box));
      if(!(refs[0].sd>=4))throw Error('Choisis un détail contrasté, par exemple un angle ou un marquage.');
    }else{
      const predicted={...pose,x:pose.x+vx,y:pose.y+vy};
      function align(start){
        let next=start;
        for(let l=2;l>=0;l--)next=fit(refs[l],levels[l],next,l);
        return next;
      }
      let next=align(predicted);
      if(next.score<.78){
        const retry=align(recover(refs[2],levels[2],pose));
        if(retry.score>next.score)next=retry;
      }
      const ratio=Math.hypot(next.a,next.b)/Math.hypot(pose.a,pose.b);
      if(next.score<.58||ratio<.8||ratio>1.25||Math.hypot(next.x-pose.x,next.y-pose.y)>68)return null;
      vx=next.x-pose.x;vy=next.y-pose.y;pose=next;
    }
    return [pose.x/w,pose.y/h,Math.hypot(pose.a,pose.b),Math.atan2(pose.b,pose.a)];
  };
}

export function sceneTracker(w,h,boxes){
  const anchors=boxes.map(box=>anchor(w,h,box)),path=boxes.map(()=>[]);
  let lost=false;
  return {path,get lost(){return lost;},push(t,pixels){
    if(lost||t<=path[0].at(-1)?.[0])return;
    const levels=pyramid(pixels,w,h);
    const marks=anchors.map(track=>track(levels));
    if(marks.some(p=>!p)){lost=true;return;}
    marks.forEach((p,i)=>path[i].push([t,...p]));
  }};
}
