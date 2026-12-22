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
  ['montage','Trois plans'],['focus','Mise au point'],['roll','Demi-tour'],['final','Grand final']]],
 ['Retournements',[
  ['flipcard','Carte retournée'],['flipup','Bascule verticale'],['spin3d','Tourniquet'],['door','Porte battante'],
  ['coin','Pièce lancée'],['shutter','Store vertical'],['revolve','Présentoir'],['paper','Feuille pliée']]],
 ['Élastique',[
  ['squash','Chute écrasée'],['jelly','Gelée'],['balloon','Ballon gonflé'],['boing','Rebond latéral'],
  ['stretch','Étirement'],['trampoline','Trampoline'],['gum','Chewing-gum'],['bubble','Bulle vivante']]],
 ['Motion design',[
  ['stopmotion','Image par image'],['stamp','Coup de tampon'],['stairs','Par paliers'],['overshoot','Dépassement'],
  ['swingin','Panneau suspendu'],['zigzag','Zigzag'],['boomerang','Boomerang'],['rollin','Roue libre']]],
 ['Pulsations',[
  ['heart','Battement de cœur'],['metronome','Métronome'],['squeeze','Pompe'],['bassdrop','Grosse basse'],
  ['drumroll','Roulement'],['sidestep','Pas de côté'],['headbang','Tête qui bouge'],['strobe','Stroboscope']]],
 ['Caméra nerveuse',[
  ['crash','Zoom éclair'],['whip','Coup de fouet'],['vertigo','Vertige'],['quake','Tremblement'],
  ['run','Caméra qui court'],['dutch','Plan penché'],['peek','Coup d’œil'],['hyperlapse','Hyperlapse']]],
 ['Sorties',[
  ['flyaway','Envol'],['shrink','Aspiré'],['spinout','Vrille de sortie'],['flipout','Retourné et parti'],
  ['fallout','Décrochage'],['slideoff','Glissade finale'],['crush','Écrasé'],['tvoff','Télé éteinte']]]
];
// Les familles récentes en premier dans les galeries.
export const movements=[...groups.slice(6),...groups.slice(0,6)].flatMap(([cat,items])=>items.map(([id,name])=>({id,name,cat})));
const ids=new Set(movements.map(m=>m.id));
// Une image vue exactement par la tranche n'a plus de matrice inversible.
const axis=v=>Math.abs(v)<.02 ? v<0?-.02:.02 : v;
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
  let x=0,y=0,z=0,r=0,alpha=1,X=1,Y=1;
  const el=smooth((d-time)*rate/Math.min(.9,d*.4)),out=1-el,oq=out**2.4; // sortie : 0 → 1 à la toute fin
  const wobble=(n=3)=>sin(PI*2*n*q)*(1-q)**1.6;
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
    // ----- retournements (échelle horizontale et verticale séparées)
    case 'flipcard': X=cos(PI*2.5*w);z=-.12*sin(PI*q);alpha=fade;break;
    case 'flipup': Y=cos(PI*1.5*w);z=.08*spring;alpha=fade;break;
    case 'spin3d': X=cos(a);z=-.14;break;
    case 'door': X=1-w;x=-.5*w;alpha=fade;break;
    case 'coin': X=cos(PI*8*w);y=-.36*sin(PI*q)*(1-q);z=-.4*w;alpha=fade;break;
    case 'shutter': Y=1-w;y=-.5*w;z=.04*spring;alpha=fade;break;
    case 'revolve': X=.84+.16*cos(a);x=.05*sin(a);z=-.08+.05*cos(a);break;
    case 'paper': X=1-w+.12*spring;Y=1-w*.5-.1*spring;r=-8*w;alpha=fade;break;
    // ----- élastique
    case 'squash':{const k=q<.42?0:sin((q-.42)/.58*PI*3)*(1-q)**1.5*1.5;y=q<.42?-.75*(1-(q/.42)**2):.16*k;X=1+.34*k;Y=1-.34*k;break;}
    case 'jelly': X=1+.05*sin(b*1.4)*(1+.4*sin(a));Y=1-.05*sin(b*1.4);r=1.2*sin(a);z=.1;break;
    case 'balloon': z=-.9*w+.22*wobble(2);Y=1+.1*wobble(2.5);alpha=fade;y=.012*sin(a);break;
    case 'boing': x=-.8*w+.12*wobble(3);X=1+.22*wobble(3);Y=1-.18*wobble(3);alpha=fade;break;
    case 'stretch': X=1+1.6*w;Y=1-.75*w+.12*wobble(2);alpha=fade;break;
    case 'trampoline':{const j=Math.abs(sin(b*.62)),k=(1-j)**5;y=.05-.14*j;Y=1-.2*k+.05*j;X=1+.16*k-.03*j;z=-.18;break;}
    case 'gum': Y=1+1.1*w+.16*wobble(2.5);X=1-.55*w-.1*wobble(2.5);y=-.3*w;alpha=fade;break;
    case 'bubble': X=1+.028*sin(b*.9);Y=1+.028*sin(b*.9+1.9);z=-.1+.03*sin(a);y=.022*cos(a);r=1.2*sin(a*.7);break;
    // ----- motion design
    case 'stopmotion':{const n=Math.floor(time*rate*8),h=k=>{const s=sin((n+1)*k)*4375.5;return s-Math.floor(s)-.5;};z=.02+.05*h(12.9);r=3.4*h(78.2);x=.02*h(37.7);y=.02*h(91.3);break;}
    case 'stamp':{const k=clamp(q*2.6);z=1.4*(1-k)**2-(k===1?.1*sin((q-.385)*22)*(1-q)**3:0);r=-9*(1-k)-3;alpha=smooth(k*1.8);break;}
    case 'stairs':{const n=4,s=u*n,i=Math.floor(s),k=smooth((s-i)*3.2);z=.06+.09*Math.min(n-1,i-1+k);x=.02*cos((i+k)*PI);break;}
    case 'overshoot': x=.95*(1-q)*(1-q)*(1-3.2*q);r=-5*w;alpha=fade;break;
    case 'swingin': r=-62*w+11*wobble(2.5);y=-.4*w;x=.12*sin(r*PI/180);z=-.12;alpha=fade;break;
    case 'zigzag':{const s=clamp(q)*3,i=Math.min(2,Math.floor(s)),k=smooth(s-i),P=[[-.9,-.6],[.24,-.24],[-.14,.12],[0,0]];x=P[i][0]+(P[i+1][0]-P[i][0])*k;y=P[i][1]+(P[i+1][1]-P[i][1])*k;r=x*14;break;}
    case 'boomerang': x=.7*sin(PI*q)*(1-q)-.7*w;y=-.34*sin(PI*q)*(1-q);r=-540*w;z=-.6*w;alpha=fade;break;
    case 'rollin': x=-1.05*w;r=-300*w+5*spring;z=-.2+.05*spring;alpha=fade;break;
    // ----- pulsations
    case 'heart': z=.02+.13*beat()+.08*beat(1.15);r=.6*sin(a);break;
    case 'metronome': r=5.5*Math.tanh(3*sin(b*.5))/Math.tanh(3);z=.14;break;
    case 'squeeze': X=1+.1*beat();Y=1-.1*beat();z=.08+.05*beat();break;
    case 'bassdrop': z=.05+.34*Math.max(0,cos(b*.5))**22;y=.012*sin(b*6)*Math.max(0,cos(b*.5))**4;break;
    case 'drumroll':{const k=clamp(u*1.15);z=.06+.24*k**2;x=.011*k*sin(b*7);y=.011*k*cos(b*8.3);break;}
    case 'sidestep': x=.052*Math.tanh(6*sin(b*.5));r=-1.4*Math.tanh(6*sin(b*.5));y=-.022*beat(PI/2);z=.17;break;
    case 'headbang': y=.046*beat();r=3.4*beat()*(cos(b*.5)>0?1:-1);z=.14+.05*beat();break;
    case 'strobe': alpha=time<d?.42+.58*(Math.floor(time*rate*5)%2):1;z=.05+.12*beat();break;
    // ----- caméra nerveuse
    case 'crash': z=.04+.5*smooth((u-.3)*7)-.05*sin(Math.max(0,u-.44)*40)*Math.exp(-Math.max(0,u-.44)*12);break;
    case 'whip': x=-1.3*(1-q)**5+.04*wobble(3);z=.14;X=1+.8*(1-q)**4;alpha=smooth(q*4);break;
    case 'vertigo': z=.2+.24*p;r=3.6*sin(a*.8);X=1+.05*sin(a*.8);Y=1-.05*sin(a*.8);break;
    case 'quake':{const k=.35+.65*Math.max(0,sin(a*.5))**2;z=.12;x=.017*k*sin(b*5.7);y=.021*k*cos(b*6.9);r=1.3*k*sin(b*4.3);break;}
    case 'run': z=.17;y=-.036*Math.abs(sin(b*.9));x=.021*sin(b*.9);r=1.5*sin(b*.9+.4);break;
    case 'dutch': r=-7*smooth(u*2.2);z=.3*smooth(u*2.2);x=.03*sin(a*.5);break;
    case 'peek': z=.34*smooth(u*6)*(1-smooth((u-.45)*6))+.08;y=-.05*smooth(u*6)*(1-smooth((u-.45)*6));break;
    case 'hyperlapse':{const n=Math.floor(time*rate*10);z=.05+.38*clamp(n/(d*rate*10));x=.008*sin(n*2.4);y=.008*cos(n*3.1);break;}
    // ----- sorties
    case 'flyaway': y=-1.25*oq;r=16*oq;z=-.25*oq;break;
    case 'shrink': z=-.97*oq;r=26*oq;alpha=1-out**8;break;
    case 'spinout': r=420*oq;z=-.95*oq;alpha=1-out**6;break;
    case 'flipout': X=1-out*1.02;x=.4*oq;alpha=1-out**10;break;
    case 'fallout': r=34*smooth(out*1.7);y=1.35*out**4;break;
    case 'slideoff': x=-.09*sin(PI*clamp(out*1.6))+1.3*out**3.4;break;
    case 'crush': Y=1-.96*oq;X=1+.5*oq;y=.42*oq;alpha=1-out**9;break;
    case 'tvoff': Y=1-.985*smooth(out*1.9);X=1-.96*smooth((out-.55)*2.4);alpha=1-out**14;break;
  }
  return {dx:x*amount,dy:y*amount,rot:r*amount,scale:Math.max(.05,1+z*amount),
    sx:axis(1+(X-1)*amount),sy:axis(1+(Y-1)*amount),
    alpha:1-(1-alpha)*Math.min(1,amount),blur:0};
}
