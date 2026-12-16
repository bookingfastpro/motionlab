// Filtre centré en temps source. On estime séparément la translation,
// la rotation et le zoom pour préserver un panoramique même très rapide.
export const defaultDamping=55;

export function steadyKeys(keys,aspect,amount=defaultDamping){
  if(!amount||keys.length<5)return keys;
  const level=Math.min(1,amount/100);
  const W=1080*Math.max(1,aspect),H=1080*Math.max(1,1/aspect);
  const tolerance=level*3;
  const radius=.055+.09*level;
  return keys.map((p,i)=>{
    if(!i||i===keys.length-1)return p;
    let left=i,right=i;
    while(left>0&&p.t-keys[left-1].t<=radius)left--;
    while(right+1<keys.length&&keys[right+1].t-p.t<=radius)right++;
    if(left===i||right===i||right-left<3)return p;
    // Régression locale linéaire pondérée. Les temps peuvent être irréguliers.
    let sw=0,st=0,stt=0;
    for(let j=left;j<=right;j++){
      const t=(keys[j].t-p.t)/radius,w=1-t*t;
      sw+=w;st+=w*t;stt+=w*t*t;
    }
    const det=sw*stt-st*st;
    if(det<1e-8)return p;
    function correct(key,units){
      let sy=0,sty=0,syy=0;
      for(let j=left;j<=right;j++){
        const t=(keys[j].t-p.t)/radius,w=1-t*t;
        const y=(keys[j][key]-p[key])*units;
        sy+=w*y;sty+=w*t*y;syy+=w*y*y;
      }
      const offset=(sy*stt-sty*st)/det,rate=(sty*sw-sy*st)/det;
      // Si les points s'écartent réellement de la droite (secousse,
      // changement de direction, coupe), revenir à la mesure d'origine.
      const error=Math.max(0,(syy-offset*sy-rate*sty)/sw);
      const ratio=(error+.15*offset*offset)/(tolerance*tolerance);
      return p[key]+offset/(1+ratio*ratio)/units;
    }
    return {...p,x:correct('x',W),y:correct('y',H),
      rot:correct('rot',360*Math.PI/180),scale:correct('scale',360)};
  });
}

// Conserver les clés originales du projet. Les cinq propriétés de chaque
// image et les exports partagent la même courbe tant que rien ne change.
const curves=new WeakMap();
export const invalidateScene=keys=>curves.delete(keys);
export function sceneKeys(c){
  const amount=c.sceneDamping??defaultDamping,aspect=c.sceneAspect||1;
  if(!amount||!c.keys?.length)return c.keys;
  let cached=curves.get(c.keys);
  if(!cached||cached.amount!==amount||cached.aspect!==aspect){
    cached={amount,aspect,keys:steadyKeys(c.keys,aspect,amount)};
    curves.set(c.keys,cached);
  }
  return cached.keys;
}
