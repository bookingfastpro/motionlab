// LUT créatives SDR, espace sRGB. Les identifiants sont persistés avec le clip.
// Courbe en S, exposition des tons moyens, noirs, épaule, chroma,
// teintes des ombres et lumières (axes chaud et vert), végétation, ciel.
// Profils sans virage de teinte. Contraste, lumière, vibrance, débouchage, protection de la peau.
const natural=[
  ['nature-punch','Contraste HD',0,2,47,0,85,1.55,24],
  ['nature-deep','Noirs profonds',0,0.5,32,0,85,1.85,18],
  ['nature-pop','Couleurs +',0,3,68,0,90,1.38,36],
  ['nature-hd','Naturel HD',10,3.6,20,3,65],
  ['nature-true','Fidèle',2,1,7,1,80],
  ['nature-light','Jour clair',4,6,14,4,70],
  ['nature-vivid','Éclat vif',12,3,33,2,70],
  ['nature-soft','Portrait vrai',-3,3,12,2,92],
  ['nature-shade','Ombres +',-6,4,17,10,75]
].map(([id,name,curve,mid,vibrance,lift,protection,power,base=0])=>({
  id,name,cat:'Naturel',params:[curve,mid,0,0,100,0,0,0,0,0,0],vibrance,lift,protection,power,base
}))
const banks = {
  'Cinéma': [
    ['fjord','Fjord ambré',26,3,2,4,94,-13,4,10,1,18,12],
    ['nocturne','Nocturne',32,-6,4,3,78,-17,-3,3,1,14,-9],
    ['dune','Dune solaire',16,6,3,8,86,6,-3,16,3,-22,14],
    ['opera','Opéra',28,1,2,7,111,-6,-9,10,-4,-10,-14],
    ['scope','Grand écran',36,2,1,2,82,-5,2,4,1,7,4],
    ['lagon','Lagon',14,5,4,4,115,-10,8,6,-2,23,21]
  ],
  'Pellicule': [
    ['ambre','Ambre 200',12,4,5,5,101,2,2,13,2,-16,10],
    ['pastel','Pastel 100',-9,6,6,4,78,-4,-3,8,-2,6,12],
    ['tungstene','Tungstène',23,-2,4,6,91,-16,3,14,-4,9,-7],
    ['olive','Olive 400',20,0,6,8,84,6,7,8,1,-29,9],
    ['diapo','Diapositive',33,0,1,3,123,-6,-1,7,3,-12,-12],
    ['super8','Souvenir 8',9,3,9,10,75,10,-2,17,5,-18,18]
  ],
  'Portrait': [
    ['soie','Soie',-10,6,2,4,94,0,-2,4,-2,0,4],
    ['velours','Velours',14,2,5,6,89,-4,-5,8,-3,-9,-8],
    ['miel','Miel',8,7,2,6,102,5,1,10,2,-18,9],
    ['studio','Studio clair',5,9,1,3,90,-4,0,2,0,6,0],
    ['cuivre','Cuivre',19,2,3,5,98,8,-4,9,0,-21,16],
    ['poudre','Rose poudré',-5,4,6,6,86,-1,-6,5,-5,7,-4]
  ],
  'Voyage': [
    ['alpin','Alpin',23,4,1,3,105,-9,1,-3,1,8,-7],
    ['cote','Côte turquoise',15,7,2,3,121,-7,7,9,0,16,29],
    ['savane','Savane',22,4,4,7,97,9,3,16,3,-35,7],
    ['foret','Forêt boréale',19,-1,3,5,109,-10,5,1,3,32,12],
    ['corail','Récif corail',11,5,2,5,126,-6,-3,9,-5,9,20],
    ['automne','Automne',18,3,3,3,113,7,-2,13,1,-45,-6]
  ],
  'Urbain': [
    ['neon','Néon violet',31,-3,3,5,128,-13,-13,6,-5,24,-22],
    ['acier','Acier',30,1,3,2,54,-8,0,-2,1,8,7],
    ['bitume','Bitume',39,-4,4,7,65,2,4,8,-2,-14,3],
    ['arcade','Arcade',25,2,3,2,124,-15,6,7,-9,14,-15],
    ['metro','Métro',21,-2,5,5,80,-5,10,10,6,-18,24],
    ['pluie','Après la pluie',10,1,6,4,74,-12,1,0,-3,18,3]
  ],
  'Monochrome': [
    ['argent','Argent',20,3,2,3,0,0,0,0,0,0,0],
    ['encre','Encre',47,-4,0,2,0,0,0,0,0,0,0],
    ['brume','Brume',-13,6,7,7,0,0,0,0,0,0,0],
    ['selenium','Sélénium',25,1,4,5,0,-6,-2,1,0,0,0],
    ['sepia','Chambre noire',18,2,5,7,0,9,0,12,2,0,0],
    ['platine','Platine',30,4,1,5,0,-6,2,6,1,0,0]
  ]
}
export const LUTS=natural.concat(Object.entries(banks).flatMap(([cat,rows])=>rows.map(([id,name,...params])=>({id,name,cat,params}))))
const profiles=new Map(LUTS.map(p=>[p.id,p]))
export const lutControls=[
  ['amount','Intensité',0,100,100,'sliders'],
  ['warmth','Chaleur',-100,100,0,'sun'],
  ['contrast','Contraste',-100,100,0,'contrast'],
  ['chroma','Saturation',-100,100,0,'palette'],
  ['skin','Protection des tons chair',0,100,0,'drop']
]
const clamp=(v,min=0,max=1)=>Math.min(max,Math.max(min,v))
export function lutSettings(input){
  if(!profiles.has(input?.id))return null
  const result={id:input.id}
  for(const [key,,min,max,initial] of lutControls){
    result[key]=Number.isFinite(input[key])?clamp(input[key],min,max):initial
  }
  return result
}

// Une table RGBA 32³ en flottants, rouge en premier, comme dans Core Image.
const cache=new Map()
export function lutCube(input){
  const settings=lutSettings(input)
  if(!settings?.amount)return null
  const key=JSON.stringify(settings)
  if(cache.has(key))return cache.get(key)
  const {id,amount,warmth,contrast,chroma,skin}=settings
  const profile=profiles.get(id)
  const [curve,mid,toe,shoulder,sat,sw,sg,hw,hg,leaf,sky]=profile.params
  const table=new Float32Array(32**3*4)
  const slope=(curve+contrast*.48)/100
  const saturation=sat/100*(1+chroma/100)
  for(let i=0,j=0;i<32768;i++,j+=4){
    const r=(i&31)/31,g=((i>>5)&31)/31,b=(i>>10)/31
    const l=.2126*r+.7152*g+.0722*b
    const bell=4*l*(1-l)
    // La vibrance favorise les couleurs peu saturées et préserve les teintes déjà vives.
    const skinTone=skin||profile.protection?clamp((r-b)*6)*clamp(1-Math.abs((g-b)/Math.max(.001,r-b)-.45)*2.8)*bell:0
    const boost=profile.vibrance?1-skinTone*profile.protection/100:0
    const gain=boost?saturation*(1+boost*(profile.base+profile.vibrance*(1-clamp((Math.max(r,g,b)-Math.min(r,g,b))/.85)))/100):saturation
    const lift=profile.lift?profile.lift/100*(1-l)**3:0
    // Garder une part linéaire pour distinguer les nuances proches du noir et du blanc.
    let tone=l
    if(profile.power){
      const a=l**profile.power
      tone=.16*l+.84*a/(a+(1-l)**profile.power)
    }
    const value=tone+4*tone*(1-tone)*((tone-.5)*slope+mid/100+lift)
    const y=toe/100+value*(1-(toe+shoulder)/100)
    const shade=(1-l)**2,light=l*l
    const warm=(.24+.76*bell)*(sw*shade+hw*light+warmth*.12)/100
    const green=(.24+.76*bell)*(sg*shade+hg*light)/100
    const foliage=Math.max(0,g-Math.max(r,b))*leaf/100
    const water=Math.max(0,b-r)*sky/100
    // Rotation sélective des verts et des bleus, compression douce hors gamut.
    const dr=(r-l-foliage*.72)*gain+warm
    const dg=(g-l+water*.64)*gain+green
    const db=(b-l+foliage*.62-water*.22)*gain-warm
    const span=Math.max(Math.max(dr,dg,db)/Math.max(.001,1-y),-Math.min(dr,dg,db)/Math.max(.001,y))
    const roll=profile.vibrance?1/Math.max(1,span):span>.85?(.85+.15*(span-.85)/(span-.70))/span:1
    const mix=amount/100*(1-skinTone*skin/100)
    table[j]=r+(clamp(y+dr*roll)-r)*mix
    table[j+1]=g+(clamp(y+dg*roll)-g)*mix
    table[j+2]=b+(clamp(y+db*roll)-b)*mix
    table[j+3]=1
  }
  if(cache.size>=6)cache.delete(cache.keys().next().value)
  cache.set(key,table)
  return table
}

// Interpolation tétraédrique, quatre sommets sans allocation par pixel.
export function sampleLut(table,r,g,b,out){
  const x=clamp(r,0,255)*31/255,y=clamp(g,0,255)*31/255,z=clamp(b,0,255)*31/255
  const i=Math.min(30,x|0),j=Math.min(30,y|0),k=Math.min(30,z|0)
  const base=(i+j*32+k*1024)*4
  let a=x-i,c=y-j,d=z-k,u=4,v=128,w=4096,t
  if(a<c){t=a;a=c;c=t;t=u;u=v;v=t}
  if(c<d){t=c;c=d;d=t;t=v;v=w;w=t}
  if(a<c){t=a;a=c;c=t;t=u;u=v;v=t}
  for(let ch=0;ch<3;ch++){
    const n=base+ch
    out[ch]=255*((1-a)*table[n]+(a-c)*table[n+u]+(c-d)*table[n+u+v]+d*table[n+4228])
  }
}
