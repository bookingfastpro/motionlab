// Deux affiches vectorielles communes aux galeries web et natives.
export function drawDemo(g,w,h,night=false){
  g.save()
  const k=Math.max(w/400,h/400)
  g.translate((w-400*k)/2,(h-400*k)/2)
  g.scale(k,k)
  function band(y,colors){
    const sky=g.createLinearGradient(0,y,0,400)
    colors.forEach((c,i)=>sky.addColorStop(i/(colors.length-1),c))
    g.fillStyle=sky;g.fillRect(0,y,400,400-y)
  }
  function disk(x,y,r,color){
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
  }
  function poly(color,...points){
    g.fillStyle=color;g.beginPath()
    points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.fill()
  }
  band(0,night?['#091344','#1467a3','#55dfdf','#f6d990']:['#432776','#ef5264','#ffbd65','#ffe298'])
  const x=night?133:256
  disk(x,157,61,'#fff0bf')
  if(night)disk(x+22,135,55,'#135391')
  for(let i=0;i<36;i++)disk(i*173%400,15+i*i*31%97,i%4===0?1.7:.75,'#fff1c8')
  for(let i=0;i<3;i++){
    const pts=[]
    for(let j=0;j<=400;j+=10)pts.push([j,178+i*27+32*Math.sin(j*.018+i*4)+13*Math.cos(j*.05+i*3)+5*Math.sin(j*3)])
    poly((night?['#398cb0','#26578b','#172f62']:['#d55562','#9d315d','#522252'])[i],[0,400],...pts,[400,400])
  }
  band(243,night?['#50dbcc','#194180','#101631']:['#ffae63','#ae3869','#291139'])
  for(let i=0;i<28;i++){
    g.fillStyle=night?'#a1f7e1':'#ffe596'
    g.fillRect(x+Math.sin(i*12)*i-26,245+i*4,52-i*1.6,2)
  }
  const ink=night?'#08122e':'#21102e'
  if(night){
    poly(ink,[209,281],[304,281],[290,294],[225,294])
    poly('#fff6de',[250,175],[250,275],[205,275])
    poly('#ff8459',[255,194],[298,275],[255,275])
  }
  for(const side of [0,1]){
    g.save()
    if(side){g.translate(400,0);g.scale(-1,1)}
    const n=side?(night?50:108):158
    poly(ink,[0,268],[n,335],[238,400],[0,400])
    for(let i=0;i<7;i++){
      const a=i*n/7,b=275+i*10,r=(1-i/9)*(side?90:152)*(1+.25*Math.sin(i*2))
      g.fillStyle=ink;g.fillRect(a-2,b-r,4,r+12)
      for(let j=0;j<5;j++){
        const d=r*(.08+j*.029),y=b-r+j*r*.15
        poly(ink,[a,y],[a-d,y+r*.35],[a+d,y+r*.35])
      }
    }
    g.restore()
  }
  g.restore()
}
