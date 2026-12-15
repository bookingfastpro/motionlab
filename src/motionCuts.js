// La géométrie des volets est exprimée en fractions du petit côté. Le web
// la trace en direct. AVFoundation reçoit uniquement les poses du raccord.
const cuts=[
 ['silk','Rubans de soie','341a5c','a579ff','ffdad9',.85],
 ['volt','Éclair acide','181922','d4ff39','ffffff',.48],
 ['tide','Marée montante','103a5c','3ad6cc','f2fdf6',.82],
 ['frost','Givre vertical','213c64','a8deff','eef6ff',.76],
 ['steps','Escalier pop','421d68','ff6194','ffe96a',.68],
 ['blinds','Stores alternés','172236','00cbab','9bffe5',.72],
 ['keys','Touches de piano','191720','f2eedd','ef6039',.64],
 ['pulse','Onde concentrique','10122a','605aff','83f9ff',.86],
 ['sun','Soleil levant','e84b37','ff9b35','fff4a8',.88],
 ['orbit','Orbites jumelles','43215c','f5409f','6de6ef',.85],
 ['diamonds','Losanges en cascade','162a41','47dcbe','f0ffa8',.74],
 ['rotor','Rotor chromatique','301579','f13071','ffba37',.91],
 ['cross','Croix suisse','191919','ed3c26','ffebe1',.57],
 ['bracket','Viseur numérique','141b2a','5386ff','c1faff',.66],
 ['flip','Châssis incliné','254030','a8dc70','f0eddd',.8],
 ['equal','Mix égaliseur','17122a','9160ff','f7a8ec',.69],
 ['blocks','Damier modulaire','2b1540','dd486b','ffcaa6',.83],
 ['reel','Perforations','211e23','ef7c41','ffe6c1',.75]
]
const catalogue=new Map(cuts.map(row=>['md-'+row[0],row]))
const fit=x=>Math.max(0,Math.min(1,x))
const smooth=x=>{const t=fit(x);return t*t*(3-2*t)}
export const designKeys=[...catalogue.keys()]
export function cutShapes(type,p,width,height){
  const row=catalogue.get(type)
  if(!row||p<=0||p>=1)return []
  const [id,,A,B,C]=row,S=Math.min(width,height),W=width/S,H=height/S,L=Math.hypot(W,H)
  const t=2*Math.min(p,1-p),side=p<.5?1:-1,q=smooth(t*1.12),spin=Math.sin(Math.PI*p)
  const out=[]
  function rect(color,x,y,w,h,r=0,round=0){
    if(w<=.0001||h<=.0001)return
    out.push([parseInt(color,16),x,y,w,h,r,round])
  }
  function dot(col,x,y,d){rect(col,x,y,d,d,0,d/2)}
  function series(n,fn){for(let i=0;i<n;i++)fn(i)}
  const layers=(fn)=>[A,B,C].forEach((col,i)=>fn(col,smooth((t-.14*i)/.66),i))
  switch(id){
    case 'silk':case 'volt':case 'tide':case 'frost':{
      const angle={silk:-.42,volt:.72,tide:-Math.PI/2,frost:0}[id]
      const extent=Math.abs(W*Math.cos(angle))+Math.abs(H*Math.sin(angle))
      layers((col,f,i)=>{
        const x=side*extent*(f-1)*1.02
        rect(col,x*Math.cos(angle),x*Math.sin(angle),extent*1.016,L*1.15,angle)
        if(id==='volt'&&i===0)rect(C,(x+.56*extent*side)*Math.cos(angle),(x+.56*extent*side)*Math.sin(angle),.017,L*1.15,angle)
        if(id==='frost'&&i===1)series(6,j=>rect(C,x+side*extent*(.5-j*.022),0,.005,L))
        if(id==='tide'&&i===1)series(10,j=>dot(col,W*((j+.5)/10-.5),-x-side*H*.46,W*.14))
      })
      break}
    case 'steps':case 'blinds':case 'keys':case 'equal':{
      const n=id==='equal'?13:id==='keys'?9:7
      series(n,i=>{
        const vertical=id==='keys'||id==='equal'
        const delay=id==='equal'?Math.abs(Math.sin(i*3.93)):i/(n-1)
        const f=smooth((t-.32*delay)/.62),color=[A,B,C][i%3]
        const d=side*(id==='blinds'&&i%2?-1:1)
        if(vertical){
          const x=W*((i+.5)/n-.5)
          rect(color,x,H*d*(1-f),W/n+.003,H*1.005)
          if(id==='keys'&&i>0&&i!==3&&i!==7)rect(A,x-W/n/2,H*d*(1.3-f),W/n*.56,H*.47)
        }else rect(color,W*d*(f-1),H*((i+.5)/n-.5),W*1.005,H/n+.003)
      });break}
    case 'pulse':case 'sun':case 'orbit':
      layers((col,f,i)=>{
        if(id==='orbit')for(const z of [-1,1])dot(col,z*W*(.72-.65*f),z*.24*Math.sin(p*6.28),L*1.21*f)
        else dot(col,0,id==='sun'?H*(.74-.24*f):0,L*f*(id==='sun'?2.1:1.04))
      });break
    case 'diamonds':case 'rotor':case 'flip':
      layers((col,f,i)=>{
        const angle=id==='diamonds'?Math.PI/4:id==='rotor'?p*3.14+i*.36:(1-f)*.32*side
        rect(col,0,0,L*1.04*f,id==='flip'?L*1.05:L*1.04*f,angle,id==='rotor'?.08*f:0)
      });break
    case 'cross':
      rect(A,0,0,W*1.01*q,H*1.01*q)
      for(const z of [0,Math.PI/2]){
        rect(B,0,0,L*q,.36*spin,z)
        rect(C,0,0,.53*q,.077*spin,z)
      }break
    case 'bracket':
      rect(A,0,0,W*1.02,H*1.02*q)
      for(const x of [-1,1])for(const y of [-1,1]){
        rect(B,x*(W*.46-.09),y*.38*H*q,.18*q,.018)
        rect(C,x*W*.46,y*(H*.38-.09)*q,.018,.18*q)
      }
      rect(C,0,(p-.5)*H,.74*W*q,.009);break
    case 'blocks':
      series(20,i=>{
        const x=i%5,y=Math.floor(i/5),f=smooth((t-(x+y)*.052)/.58)
        rect([A,B,C][(x+2*y)%3],(x-2)*W/5,(y-1.5)*H/4,(W/5+.004)*f,(H/4+.004)*f,.36*(1-f),.04*(1-f))
      });break
    case 'reel':
      rect(A,0,H*side*(q-1),W*1.01,H*1.01)
      for(const z of [-1,1]){
        rect(B,z*W*.38,0,.013,q*H)
        series(8,i=>rect(C,z*W*.44,H*((i+.5)/8-.5+(p-.5)*.24),.052*q,.053*q,0,.008*q))
      }break
  }
  return out
}

export function paintCut(ctx,shapes,w,h){
  const k=Math.min(w,h)
  ctx.save();ctx.translate(w/2,h/2);ctx.scale(k,k)
  for(const [color,x,y,a,b,r,corner] of shapes){
    ctx.save();ctx.translate(x,y);ctx.rotate(r)
    ctx.fillStyle='#'+color.toString(16).padStart(6,'0')
    if(corner){ctx.beginPath();ctx.roundRect(-a/2,-b/2,a,b,corner);ctx.fill()}
    else ctx.fillRect(-a/2,-b/2,a,b)
    ctx.restore()
  }
  ctx.restore()
}
export const designCuts=Object.fromEntries([...catalogue].map(([type,[,name,,,,dur]])=>[type,{
  name,dur,cat:'Motion design',render(g,a,b,p,w,h){
    g.drawImage(p<.5?a:b,0,0,w,h)
    paintCut(g,cutShapes(type,p,w,h),w,h)
  }
}]))
export function designFrames(item,w,h,fps){
  if(!catalogue.has(item.transition))return
  const d=item.cutDuration||item.overlap,at=item.cutAt??item.start
  if(!(d>0))return
  const first=Math.ceil((at-d)*fps-1e-7)
  const frames=[]
  for(let i=first;i<Math.ceil(at*fps-1e-7);i++){
    const shapes=cutShapes(item.transition,1-(at-i/fps)/d,w,h)
    frames.push(shapes.map(row=>row.map((v,j)=>j?Math.round(v*1e5)/1e5:v)))
  }
  return {first,frames}
}
