import {propsAt} from './effects.js';

const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));

// Sauvegarde sérialisable du cadrage initial, même après plusieurs essais.
const framing=['fit','scale','x','y','keys'];
export function withTracking(clip,changes,kind){
  const before=clip.tracking?.before??JSON.parse(JSON.stringify(
    Object.fromEntries(framing.map(k=>[k,clip[k]]))));
  return {...clip,...changes,tracking:{kind,before}};
}
export function withoutTracking(clip){
  if(!clip.tracking)return clip;
  const original={...clip,tracking:null};
  for(const key of framing)original[key]=clip.tracking.before[key];
  return original;
}

// Rectangle normalisé sur l'original orienté. Un simple toucher sélectionne
// une petite zone carrée, un glissement trace la zone exacte.
export function subjectBox(a,b,ratio){
  const tap=Math.hypot((a.x-b.x)*ratio,a.y-b.y)<.035;
  const side=.22*Math.min(1,ratio);
  const w=clamp(tap?side/ratio:Math.abs(a.x-b.x),.045,.92);
  const h=clamp(tap?side:Math.abs(a.y-b.y),.045,.92);
  return [clamp((a.x+b.x-w)/2,0,1-w),clamp((a.y+b.y-h)/2,0,1-h),w,h];
}

// Échantillons en temps source. Conserver les clés avant le suivi ainsi que
// la rotation et l'opacité animées. Le lissage symétrique évite un retard.
export function followSubject(clip,media,aspect,rows,zoom=1.35){
  if(rows.length<3)throw Error('Sujet perdu. Sélectionne une zone plus contrastée.');
  const ratio=media.width/media.height/aspect;
  const start=rows[0][0],last=rows.at(-1)[0];
  const times=new Set([start,last,...(clip.keys||[]).map(k=>k.t)]);
  let prev=start;
  for(const [t] of rows)if(t-prev>=.08){times.add(t);prev=t;}
  if(start>clip.in+.01){
    times.add(clip.in);
    times.add(Math.max(clip.in,start-.25*clip.speed));
  }
  const originalScale=clip.fit==='cover'?1:Math.min(ratio,1/ratio);
  const poseAt=t=>propsAt(clip,clip.start+(t-clip.in)/clip.speed);
  let i=0;
  const keys=[...times].sort((a,b)=>a-b).map(t=>{
    const pose=poseAt(t);
    if(t<start)return {t,...pose,scale:pose.scale*originalScale};
    const at=Math.min(last,t);
    while(i+1<rows.length&&rows[i+1][0]<at-.17)i++;
    let sx=0,sy=0,sum=0;
    for(let j=i;j<rows.length&&rows[j][0]<=at+.17;j++){
      const [time,x,y]=rows[j],weight=Math.exp(-((time-at)**2)/.009);
      sx+=weight*x;sy+=weight*y;sum+=weight;
    }
    if(!sum){sx=rows[i][1];sy=rows[i][2];sum=1;}
    const scale=Math.max(zoom,pose.scale*originalScale),w=Math.max(1,ratio)*scale,h=Math.max(1,1/ratio)*scale;
    const x=clamp((.5-sx/sum)*w,(1-w)/2,(w-1)/2)*(clip.flip?-1:1);
    const y=clamp((.5-sy/sum)*h,(1-h)/2,(h-1)/2);
    return {...pose,t,x,y,scale};
  });
  return withTracking(clip,{fit:'cover',keys},'subject');
}
