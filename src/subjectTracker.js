// Corrélation normalisée sur une grille, avec référence initiale conservée
// pour limiter la dérive quand le sujet change d'aspect.
export function subjectTracker(w,h,box){
  // Deux cibles, un seul décodage de chaque image.
  if(Array.isArray(box[0])){
    const pair=box.map(b=>subjectTracker(w,h,b));
    return {path:pair.map(a=>a.path),get lost(){return pair.some(a=>a.lost);},
      push(t,p){for(const a of pair)a.push(t,p);}};
  }
  const [left,top,width,height]=box;
  let x=(left+width/2)*w,y=(top+height/2)*h,vx=0,vy=0,scale=1;
  const path=[],side=14,n=side*side,patch=new Float32Array(n);
  let initial,model,lost=false;
  function sample(p,cx,cy,s){
    const bw=width*w*s,bh=height*h*s;
    let sum=0,sq=0,k=0;
    for(let j=0;j<side;j++){
      const row=w*Math.max(0,Math.min(h-1,Math.floor(cy+((j+.5)/side-.5)*bh)));
      for(let i=0;i<side;i++){
        const a=p[row+Math.max(0,Math.min(w-1,Math.floor(cx+((i+.5)/side-.5)*bw)))];
        patch[k++]=a;sum+=a;sq+=a*a;
      }
    }
    const avg=sum/n,sd=Math.sqrt(Math.max(0,sq/n-avg*avg));
    if(sd<4)return -1;
    let score=0;
    for(let k=0;k<n;k++){
      patch[k]=(patch[k]-avg)/sd;
      if(model)score+=patch[k]*(.72*model[k]+.28*initial[k]);
    }
    return score/n;
  }
  return {path,get lost(){return lost},push(t,p){
    if(lost)return;
    if(!model){
      if(sample(p,x,y,1)<0)throw Error('Choisis une zone avec plus de détails.');
      initial=patch.slice();model=patch.slice();
    }else{
      let best=-1,bx=x,by=y,bs=scale;
      const px=x+vx,py=y+vy;
      function search(cx,cy,r,step,s){
        if(s<.55||s>1.9)return;
        for(let j=-r;j<=r;j+=step)for(let i=-r;i<=r;i+=step){
          const u=cx+i,v=cy+j;
          if(u<0||v<0||u>=w||v>=h)continue;
          const score=sample(p,u,v,s)-.00012*((u-px)**2+(v-py)**2);
          if(score>best){best=score;bx=u;by=v;bs=s;}
        }
      }
      search(px,py,24,3,scale);
      for(const f of [1,.95,1.05])search(bx,by,3,1,scale*f);
      if(best<.46){lost=true;return;}
      sample(p,bx,by,bs);
      if(best>.62)for(let k=0;k<n;k++)model[k]=.85*model[k]+.15*patch[k];
      vx=.45*vx+.55*(bx-x);vy=.45*vy+.55*(by-y);
      x=bx;y=by;scale=bs;
    }
    path.push([t,x/w,y/h]);
  }};
}
