// Une seule transformation par image, partagée par le canvas et les poses AVFoundation.
const groups = [
 ['Caméra',[
  ['push','Travelling avant'],['pull','Recul doux'],['east','Panorama droit'],['west','Panorama gauche'],
  ['rise','Grue haute'],['drop','Plongée'],['drift','Traversée'],['dolly','Zoom compensé']]],
 ['Photo',[
  ['instant','Instantané'],['album','Page d’album'],['postcard','Carte postale'],['dropin','Chute souple'],
  ['sling','Élastique'],['pendulum','Suspension'],['unroll','Déroulé'],['collect','Assemblage']]],
 ['Rythme',[
  ['kick','Grosse caisse'],['double','Double frappe'],['snap','Déclic'],['shuffle','Contretemps'],
  ['reverse','Retour rapide'],['jump','Saut'],['skip','Saccade pop'],['rush','Accélération']]],
 ['Flottement',[
  ['breathe','Respiration'],['orbit','En orbite'],['eight','Infini'],['tide','Marée'],
  ['leaf','Feuille légère'],['sail','Voile'],['hand','Caméra portée'],['spiral','Spirale']]],
 ['Entrées',[
  ['silk','Soie'],['swipe','Balayage'],['lift','Ascenseur'],['pivot','Pivot'],
  ['spring','Ressort'],['depth','Profondeur'],['corner','Coin de page'],['land','Atterrissage']]],
 ['Séquences',[
  ['cross','Aller-retour'],['bounce','Ricochet'],['sweep','Survol'],['tilt','Bascule'],
  ['montage','Trois plans'],['focus','Mise au point'],['roll','Demi-tour'],['final','Grand final']]]
];
export const movements=groups.flatMap(([cat,items])=>items.map(([id,name])=>({id,name,cat})));
const ids=new Set(movements.map(m=>m.id));
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
const {sin,cos,PI,exp}=Math;
export function motionPose(motion,seconds,duration){
  const {id,amount=1,rate=1}=motion;
  if(!ids.has(id))return null;
  const time=Math.max(0,seconds), d=Math.max(.001,duration);
  const u=clamp(time/d),p=smooth(u**(1/rate)),q=clamp(time*rate/Math.min(.95,d*.84));
  const a=2*PI*time*rate/3.6, b=2*PI*time*rate/1.1;
  const v=1-2*p,w=(1-q)**3,fade=smooth(q*2.7),spring=sin(PI*3*q)*(1-q)**2;
  const beat=(shift=0)=>Math.max(0,cos(b-shift))**12;
  let x=0,y=0,z=0,r=0,alpha=1;
  switch(id){
    case 'push': z=.26*p;break;
    case 'pull': z=.32*(1-p);break;
    case 'east': z=.24;x=-.116*v;break;
    case 'west': z=.24;x=.116*v;break;
    case 'rise': z=.22;y=.105*v;break;
    case 'drop': z=.25;y=-.12*v;break;
    case 'drift': z=.32-.08*p;x=.11*v;y=-.09*v;break;
    case 'dolly': z=.13+.33*sin(PI*p);y=.055*v;break;
    case 'instant': z=.45*w-.06+.08*spring;r=-14*w-3;y=-.14*w;alpha=fade;break;
    case 'album': x=-.45*w;r=27*w+2;z=-.1+.08*spring;alpha=fade;break;
    case 'postcard': x=.26*w;y=.19*w;r=-20*w-4+sin(a);z=-.15+.09*p;alpha=fade;break;
    case 'dropin': y=-.52*w+.13*spring;r=8*spring;z=-.12+.05*spring;alpha=fade;break;
    case 'sling': x=.31*spring-.6*w;z=-.11-.4*w;r=-9*spring;alpha=fade;break;
    case 'pendulum': r=12*sin(a*2)*exp(-a*.4);x=-r*.003;z=-.16;break;
    case 'unroll': r=-75*w;z=-.54*w-.08;y=.27*w;alpha=fade;break;
    case 'collect': x=.24*v;y=.09*sin(p*PI);z=-.25+.22*sin(p*PI);r=-9*v;break;
    case 'kick': z=.12*beat();break;
    case 'double': z=.16*beat()+.08*beat(1.38);break;
    case 'snap': z=.04+.24*beat();r=2.2*sin(b)*beat();break;
    case 'shuffle': z=.21;x=.078*sin(b);r=1.6*cos(b);break;
    case 'reverse': z=.07+.17*(1-beat());y=.03*cos(b);break;
    case 'jump': y=-.073*Math.abs(sin(b/2));z=-.16+.045*cos(b);break;
    case 'skip': z=.18+.035*sin(b*2);x=.05*Math.tanh(5*sin(b));y=.03*cos(b);break;
    case 'rush': z=.35*p**4;r=3*p**5;break;
    case 'breathe': z=.054*(1-cos(a));break;
    case 'orbit': z=.18;x=.065*cos(a);y=.055*sin(a);break;
    case 'eight': z=.2;x=.08*sin(a);y=.04*sin(2*a);break;
    case 'tide': z=.15+.035*sin(a);y=.044*cos(a);r=.65*sin(a);break;
    case 'leaf': z=-.16;x=.065*sin(a);y=.048*cos(2*a);r=6*sin(a+.7);break;
    case 'sail': z=.22;x=.06*cos(a*.7);r=2.4*sin(a*.7);break;
    case 'hand': z=.087;x=.008*sin(3*a)+.007*cos(a*7);y=.013*sin(a*2.4);r=.8*cos(a*4.1);break;
    case 'spiral': z=.11+.15*p;x=p*.074*cos(a);y=p*.074*sin(a);r=p*2*sin(a);break;
    case 'silk': y=.082*w;z=.048*p;alpha=smooth(q);break;
    case 'swipe': x=-.75*w+.045*spring;alpha=fade;break;
    case 'lift': y=.62*w-.047*spring;alpha=fade;break;
    case 'pivot': r=42*w;x=.28*w;z=.32*w;alpha=fade;break;
    case 'spring': z=-.82*w+.23*spring;alpha=fade;break;
    case 'depth': z=1.1*w;alpha=smooth(q*1.6);break;
    case 'corner': x=.51*w;y=-.39*w;r=18*w;alpha=fade;break;
    case 'land': z=.57*w+.14*Math.abs(spring);y=-.08*w;alpha=fade;break;
    case 'cross': z=.24;x=.11*cos(p*2*PI);break;
    case 'bounce': z=.2;y=.082*cos(4*PI*p)*(1-p);break;
    case 'sweep': z=.25;x=.105*v;y=.07*sin(PI*p);break;
    case 'tilt': z=.24;r=6*v;break;
    case 'montage': z=.18+.16*smooth((p-.27)*13)+.18*smooth((p-.65)*13);x=.07*v;break;
    case 'focus': z=.34*(1-sin(PI*p));alpha=.55+.45*fade;break;
    case 'roll': r=-180*w;z=.9*w;alpha=fade;break;
    case 'final': z=.08*p+.58*p**8;alpha=1-smooth((p-.86)/.14);break;
  }
  return {dx:x*amount,dy:y*amount,rot:r*amount,scale:Math.max(.05,1+z*amount),
    alpha:1-(1-alpha)*Math.min(1,amount),blur:0};
}
