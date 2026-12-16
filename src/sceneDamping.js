// Filtre centré en temps source. On estime séparément la translation,
// la rotation et le zoom pour préserver un panoramique même très rapide.
export const defaultDamping=55;

export function steadyKeys(keys,aspect,amount=defaultDamping){
  if(!amount||keys.length<5)return keys;
  const level=Math.min(1,amount/100);
  const W=1080*Math.max(1,aspect),H=1080*Math.max(1,1/aspect);
  // La fin du curseur permet de filtrer aussi les oscillations de
  // plusieurs pixels d'un ancien suivi. Ne pas retarder une coupe.
  const tolerance=level*3+5*Math.max(0,(level-.55)/.45)**2;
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

// Annuler aussi le bras de levier entre le détail suivi et le texte.
// Les anciens titres sans origine conservent leur trajectoire centrale.
// Avant la séparation des contrôles, sceneLocked pilotait les deux axes.
export const followsZoom=c=>c.sceneZoom??!c.sceneLocked;
function constrain(keys,aspect,origin,locked,zoom){
  const first=keys[0];
  const dx=origin?(first.x-origin.x)*aspect:0,dy=origin?first.y-origin.y:0;
  return keys.map(k=>{
    const r=(k.rot-first.rot)*Math.PI/180,s=k.scale/(first.scale||1);
    const scale=zoom?s:1,angle=locked?0:r;
    const a=scale*Math.cos(angle)-s*Math.cos(r),b=s*Math.sin(r)-scale*Math.sin(angle);
    return {...k,x:k.x+(a*dx+b*dy)/aspect,y:k.y+a*dy-b*dx,
      scale:zoom?k.scale:first.scale,rot:locked?first.rot:k.rot};
  });
}

// Conserver les clés originales du projet. Les cinq propriétés de chaque
// image et les exports partagent la même courbe tant que rien ne change.
const curves=new WeakMap();
export const invalidateScene=keys=>curves.delete(keys);
export function sceneKeys(c){
  const amount=c.sceneDamping??defaultDamping,aspect=c.sceneAspect||1;
  const locked=!!c.sceneLocked,zoom=followsZoom(c),origin=c.sceneOrigin;
  if((!amount&&!locked&&zoom)||!c.keys?.length)return c.keys;
  let cached=curves.get(c.keys);
  if(!cached||cached.amount!==amount||cached.aspect!==aspect||cached.locked!==locked||cached.zoom!==zoom||cached.origin!==origin){
    const path=locked||!zoom?constrain(c.keys,aspect,origin,locked,zoom):c.keys;
    cached={amount,aspect,locked,zoom,origin,keys:steadyKeys(path,aspect,amount)};
    curves.set(c.keys,cached);
  }
  return cached.keys;
}
