// Mesures en pixels, origine au centre du plan, angles en radians.
export const STAB_LEVELS = {
  legere:['Légère',.28,.72,1.12], normale:['Normale',.62,.94,1.22],
  forte:['Forte',1.25,1,1.36], fixe:['Fixe',2.2,1,1.48]
};
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export function analysisSize(w,h) {
  const scale=Math.min(1,384/Math.max(w,h));
  return [w,h].map(n=>Math.max(4,4*Math.round(n*scale/4)));
}

export function pyramid(pixels,w,h) {
  const levels=[{pixels,w,h}];
  for(let n=0;n<2;n++){
    const width=w>>1, height=h>>1;
    const small=new Float32Array(width*height);
    for(let y=0,k=0;y<height;y++)for(let x=0;x<width;x++){
      const i=2*(y*w+x);
      small[k++]=(pixels[i]+pixels[i+1]+pixels[i+w]+pixels[i+w+1])*.25;
    }
    levels.push({pixels:small,w:width,h:height});
    w=width; h=height; pixels=small;
  }
  return levels;
}

// Choisir un coin texturé par cellule. Une arête seule est ambiguë le long de son axe.
function feature({pixels:p,w},cx,cy) {
  let best=500,point=null;
  for(let y=cy-6;y<=cy+6;y+=3)for(let x=cx-6;x<=cx+6;x+=3){
    let xx=0,yy=0,xy=0;
    for(let j=-3;j<=3;j+=2)for(let i=-3;i<=3;i+=2){
      const k=(y+j)*w+x+i, dx=p[k+1]-p[k-1],dy=p[k+w]-p[k-w];
      xx+=dx*dx;yy+=dy*dy;xy+=dx*dy;
    }
    const score=(xx*yy-xy*xy)/(xx+yy+1);
    if(score>best){best=score;point={x,y};}
  }
  return point;
}

function track(a,b,x,y) {
  let dx=0,dy=0;
  for(let level=2;level>=0;level--){
    const {w,h,pixels:p}=a[level],q=b[level].pixels;
    const px=x>>level,py=y>>level,r=level===2?3:5;
    if(px<r || py<r || px+r>=w || py+r>=h)return null;
    const cost=(u,v,limit=Infinity)=>{
      if(px+u<r||px+u+r>=w||py+v<r||py+v+r>=h)return Infinity;
      let sum=0;
      const offset=v*w+u;
      for(let j=-r;j<=r;j++){
        const start=(py+j)*w+px;
        for(let i=start-r;i<=start+r;i++)sum+=Math.abs(p[i]-q[i+offset]);
        if(sum>limit)break;
      }
      return sum;
    };
    const sx=dx*2,sy=dy*2,range=level===2?8:2;
    let best=cost(sx,sy);
    dx=sx;dy=sy;
    for(let v=sy-range;v<=sy+range;v++)for(let u=sx-range;u<=sx+range;u++){
      const error=cost(u,v,best);
      if(error<best){best=error;dx=u;dy=v;}
    }
    if(!level){
      if(best>121*30)return null;
      const refine=(l,r)=>Number.isFinite(l+r)&&l+r>2*best ? clamp(.5*(l-r)/(l+r-2*best),-.5,.5):0;
      const fx=refine(cost(dx-1,dy),cost(dx+1,dy)),fy=refine(cost(dx,dy-1),cost(dx,dy+1));
      return {x:x-w/2,y:y-h/2,dx:dx+fx,dy:dy+fy};
    }
  }
}

// Consensus robuste sur des paires éloignées, puis ajustement sur tous les points
// cohérents. L'échelle est estimée pour ne pas confondre zoom et rotation.
function motion(a,b) {
  const {w,h}=a[0],vectors=[];
  const nx=w>=h?10:7,ny=w>=h?7:10;
  if(Math.min(w,h)<48)return {cut:true};
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const p=feature(a[0],Math.round(20+(w-40)*(i+.5)/nx),Math.round(20+(h-40)*(j+.5)/ny));
    const v=p&&track(a,b,p.x,p.y);
    if(v)vectors.push(v);
  }
  const n=vectors.length;
  let best=0,model;
  const residual=(v,m)=>(v.dx-m.tx-m.s*v.x+m.a*v.y)**2+(v.dy-m.ty-m.s*v.y-m.a*v.x)**2;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const v=vectors[i],u=vectors[j],x=v.x-u.x,y=v.y-u.y,d=x*x+y*y;
    if(d<(Math.min(w,h)*.24)**2)continue;
    const s=((v.dx-u.dx)*x+(v.dy-u.dy)*y)/d,a=((v.dy-u.dy)*x-(v.dx-u.dx)*y)/d;
    if(Math.abs(a)>.14||Math.abs(s)>.14)continue;
    const m={s,a,tx:v.dx-s*v.x+a*v.y,ty:v.dy-s*v.y-a*v.x};
    let score=0;
    for(const point of vectors)score+=Math.max(0,1-residual(point,m)/4);
    if(score>best){best=score;model=m;}
  }
  if(!model || best<Math.max(3,n*.23))return {cut:true};
  const good=vectors.filter(v=>residual(v,model)<4);
  const mean=k=>good.reduce((s,v)=>s+v[k],0)/good.length;
  const x=mean('x'),y=mean('y'),dx=mean('dx'),dy=mean('dy');
  let cross=0,dot=0,norm=0;
  for(const v of good){
    const u=v.x-x,t=v.y-y;
    cross+=u*(v.dy-dy)-t*(v.dx-dx);
    dot+=u*(v.dx-dx)+t*(v.dy-dy);
    norm+=u*u+t*t;
  }
  const spin=cross/norm,s=dot/norm;
  if(!Number.isFinite(spin+s))return {cut:true};
  return {dx:dx-s*x+spin*y,dy:dy-s*y-spin*x,da:Math.atan2(spin,1+s),tracked:good.length};
}

export function estimateMotion(a,b,w,h){
  const m=motion(pyramid(a,w,h),pyramid(b,w,h));
  return m.cut?{dx:0,dy:0,da:0}:m;
}
export function cameraTracker(w,h){
  let last,scene=0,x=0,y=0,a=0;
  const path=[];
  return {path,push(t,gray){
    const current=pyramid(gray,w,h);
    const m=last&&motion(last,current);
    last=current;
    if(m?.cut){scene++;x=y=a=0;}
    else if(m){
      const cos=Math.cos(m.da),sin=Math.sin(m.da);
      [x,y]=[cos*x-sin*y+m.dx,sin*x+cos*y+m.dy];
      a+=m.da;
    }
    path.push({t,x,y,a,scene});
  }};
}

// Calcul exact du recadrage nécessaire sur les quatre coins, portrait compris.
export function cropFor(dx,dy,angle,ratio) {
  const c=Math.cos(angle),s=Math.sin(angle);
  const x=1-2*Math.abs(c*dx+s*dy/ratio), y=1-2*Math.abs(c*dy-s*dx*ratio);
  if(x<=0 || y<=0)return Infinity;
  return Math.max((Math.abs(c)+Math.abs(s)/ratio)/x,(Math.abs(c)+Math.abs(s)*ratio)/y);
}

export function stabilizeTrajectory(path,w,h,level='normale'){
  const [,radius,strength,limit]=STAB_LEVELS[level]||STAB_LEVELS.normale;
  if(path.length<2)throw Error('Extrait trop court pour la stabilisation.');
  let zoom=1,tracked=0;
  const samples=path.map((p,i)=>{
    let sum=0,time=0,time2=0,x=0,y=0,a=0,xt=0,yt=0,at=0;
    let first=i;
    while(first>0&&path[first-1].scene===p.scene&&p.t-path[first-1].t<=radius)first--;
    for(let j=first;j<path.length && path[j].scene===p.scene;j++){
      const q=path[j],dt=q.t-p.t;
      if(dt>radius)break;
      const k=Math.exp(-4*(dt/radius)**2);
      sum+=k;time+=k*dt;time2+=k*dt*dt;
      x+=k*q.x;y+=k*q.y;a+=k*q.a;
      xt+=k*dt*q.x;yt+=k*dt*q.y;at+=k*dt*q.a;
    }
    // Régression locale : conserver les panoramiques uniformes jusque sur les bords.
    const det=sum*time2-time*time;
    const smooth=(v,vt)=>level==='fixe'||det<1e-10?v/sum:(v*time2-vt*time)/det;
    const da=(smooth(a,at)-p.a)*strength,c=Math.cos(da),s=Math.sin(da);
    const dx=((smooth(x,xt)-p.x)*strength+(1-c)*p.x+s*p.y)/w;
    const dy=((smooth(y,yt)-p.y)*strength+(1-c)*p.y-s*p.x)/h;
    let gain=1;
    if(cropFor(dx,dy,da,w/h)>limit){
      let lo=0,hi=1;
      for(let j=0;j<15;j++){
        const mid=(lo+hi)/2;
        if(cropFor(dx*mid,dy*mid,da*mid,w/h)<=limit)lo=mid;else hi=mid;
      }
      gain=lo;
    }
    zoom=Math.max(zoom,cropFor(dx*gain,dy*gain,da*gain,w/h));
    const cut=i>0&&p.scene!==path[i-1].scene;
    if(i&&!cut)tracked++;
    return {t:p.t,dx:dx*gain,dy:dy*gain,da:da*gain,...(cut?{cut:true}:{})};
  });
  if(!tracked)throw Error('Pas assez de points fixes pour stabiliser ce plan.');
  return {level,zoom:zoom<1.0001?1:Math.min(limit,zoom*1.002),samples};
}

export function stabAt(stab,t) {
  const s=stab.samples;
  if(stab.exact)t+=.000002;
  if(!s.length)return {dx:0,dy:0,da:0};
  if(t<=s[0].t)return s[0];
  let lo=0,hi=s.length;
  while(lo+1<hi){
    const i=(lo+hi)>>1;
    if(s[i].t<=t)lo=i;else hi=i;
  }
  const a=s[lo],b=s[hi];
  if(!b||b.cut||stab.exact)return a;
  const k=(t-a.t)/(b.t-a.t);
  return {dx:a.dx+(b.dx-a.dx)*k,dy:a.dy+(b.dy-a.dy)*k,da:a.da+(b.da-a.da)*k};
}

export function grayOf(g, w, h) {
  const d = g.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return out;
}
