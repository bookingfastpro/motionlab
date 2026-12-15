// Coordonnées vectorielles locales, indépendantes de la résolution du projet.
const packs = [
  ['Communauté', [
    ['subscribe','Abonnement','Mon studio','ff4398','S’abonner'],
    ['follow','Suivre','Créateur','66e5ce','Suivre'],
    ['live','En direct','Studio Live','ff455c','EN DIRECT'],
    ['notify','Notifications','Active la cloche','ffd252'],
    ['share','Partage','Partage la vidéo','749aff'],
    ['save','Favori','À garder','c390ff']]],
  ['Réactions', [
    ['heart','Cœur pop','J’adore','ff436d'],['like','Pouce levé','J’aime','548fff'],
    ['star','Étoile','Coup de cœur','ffcf49'],['bolt','Éclair','Énergie','c2fa46'],
    ['smile','Sourire','Excellent','ffd452'],['check','Validé','Validé','47edaf']]],
  ['Compteurs', [
    ['likes','Likes','10 000','ff456a'],['views','Vues','250 000','60cfff'],
    ['fans','Abonnés','1 000','b790ff'],['score','Note','4,9','ffc54f'],
    ['percent','Progression','85','7affcb'],['count','Décompte','GO !','ff9256']]],
  ['Repères', [
    ['right','Flèche droite','Par ici','ffda48'],['left','Flèche gauche','Ici','89f6d2'],
    ['pin','Localisation','Paris','ff6d73'],['target','Cible','Focus','6beaff'],
    ['tap','Clic','Clique ici','ffe771'],['underline','Surlignage','À retenir','cbff49']]],
  ['Habillage', [
    ['news','Flash info','Dernière minute','ff5252'],['chapter','Chapitre','Chapitre 01','9e82ff'],
    ['quote','Citation','Tout commence ici','ffc449'],['track','En écoute','Ma playlist','7efab2'],
    ['chat','Message','On se retrouve ?','80bbff'],['ticket','Billet','Accès VIP','ff98db']]],
  ['Effets', [
    ['confetti','Confettis','Bravo !','ff6689'],['spark','Scintillement','Magique','ffdc83'],
    ['speed','Vitesse','Plus vite','76f2ff'],['boom','Explosion','BOOM !','ff9e38'],
    ['orbit','Orbite','En orbite','b997ff'],['glitch','Signal','REPLAY','82ffcf']]]
];
export const elements = packs.flatMap(([cat,rows],family)=>rows.map(([id,name,text,hex,button])=>({
  id,cat,name,text,family,style:{element:id,color:'#'+hex,animSpeed:1,handle:'@monstudio',button:button||'',confirmed:id==='follow'?'Suivi':'Abonné',showLabel:true},
  clip:{y:family===0 || family===4 ? .26 : 0,out:3}
})));
const lookup = new Map(elements.map(e=>[e.id,e]));
export const elementOf = c=>lookup.get(c.style?.element);
export const elementIntro = 1.48;
const paths = {
  heart:'M0 19 C-5 14 -23 3 -21 -9 Q-17 -26 0 -13 Q17 -26 21 -9 C23 3 5 14 0 19Z',
  like:'M-21 -2H-14V19H-21Z M-10 -2 Q-2 -10 -2 -19 Q8 -23 6 -6 H15 Q22 -6 19 3 L15 16 Q14 19 9 19 H-10Z',
  bolt:'M4 -22 L-17 4H-3L-7 22L17 -5H3L9 -22Z',
  notify:'M-18 10Q-13 5 -13 -3Q-13 -17 0 -17Q13 -17 13 -3Q13 5 18 10Z M-5 13Q0 24 5 13Z',
  share:'M-21 17Q-20 -7 4 -9V-20L23 -2L4 15V5Q-10 4 -21 17Z',
  save:'M-14 -19H14V21L0 11L-14 21Z',
  pin:'M0 22Q-29 -9 -12 -18Q0 -26 12 -18Q29 -9 0 22Z',
  tap:'M-15 -21L20 2L5 5L13 18L4 23L-4 8L-14 18Z',
  views:'M-24 0Q0 -32 24 0Q0 32 -24 0Z',
  fans:'M-20 18Q-19 0 0 0Q19 0 20 18Z',
  track:'M-9 -14L16 -19V8H11V-10L-4 -7V14H-9Z'
};
const icons = new Map();
const photos = new Map();
export function avatar(src) {
  if (typeof src!=='string' || !/^data:image\/(?:jpeg|png);base64,/.test(src)) return;
  if (!photos.has(src)) {
    const img = new Image();
    img.src = src;
    if (photos.size >= 96) photos.delete(photos.keys().next().value);
    photos.set(src,img);
  }
  return photos.get(src);
}
export async function cropAvatar(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w=image.naturalWidth,h=image.naturalHeight,s=Math.min(w,h);
    const cv=document.createElement('canvas');
    cv.width=cv.height=192;
    cv.getContext('2d').drawImage(image,(w-s)/2,(h-s)/2,s,s,0,0,192,192);
    const src=cv.toDataURL('image/jpeg',.9);
    await avatar(src).decode();
    return src;
  } finally { URL.revokeObjectURL(url); }
}
const clamp = x=>Math.max(0,Math.min(1,x)), ease=x=>1-(1-clamp(x))**3;
const tau=Math.PI*2;
export function drawElement(g,c,local,W,H) {
  const {id,family}=elementOf(c), st=c.style, color=st.color, ink='#11111c', white='#ffffff';
  const t=clamp((local-c.in)*(st.animSpeed||1)/elementIntro)*elementIntro;
  const enter=ease(t/.39), hit=clamp((t-.72)/.66), pop=Math.sin(hit*Math.PI)*(1-hit);
  const x=W*(.5+c.x),y=H*(.5+c.y);
  const width=[520,200,300,340,440,374][family],height=[120,196,150,164,154,236][family];
  const k=Math.min(W,H)*[.85,.34,.47,.53,.73,.61][family]*c.scale/width;
  const label=String(c.text).replace(/\s+/g,' '), show=st.showLabel!==false;
  function layer(a,b,r,s,fn){g.save();g.translate(a,b);g.rotate(r);g.scale(s,s);fn();g.restore();}
  function box(a,b,w,h,r,fill){g.fillStyle=fill;g.beginPath();g.roundRect(a,b,w,h,r);g.fill();}
  function dot(a,b,r,fill){g.beginPath();g.arc(a,b,r,0,tau);g.fillStyle=fill;g.fill();}
  function stroke(points,fill,l=4){g.strokeStyle=fill;g.lineWidth=l;g.beginPath();points.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.stroke();}
  function arc(a,b,r,p,fill,l=4){g.beginPath();g.arc(a,b,r,-tau/4,tau*(p-.25));g.lineWidth=l;g.strokeStyle=fill;g.stroke();}
  function text(str,a,b,size,max,fill=white,align='center',weight=800){
    g.font=weight+' '+size+'px '+(st.font?'"'+st.font+'"':'Arial')+', sans-serif';g.textAlign=align;g.textBaseline='middle';g.fillStyle=st.ink||fill;g.fillText(str,a,b,max);
  }
  function star(n,r,inner,fill){g.beginPath();for(let j=0;j<n*2;j++){const v=j%2?inner:r,angle=tau*j/(2*n)-tau/4;g.lineTo(v*Math.cos(angle),v*Math.sin(angle));}g.closePath();g.fillStyle=fill;g.fill();}
  function icon(key,a,b,s,fill,r=0){layer(a,b,r,s,()=>{
    if(paths[key]){
      g.fillStyle=fill;
      if(g.svgPath)g.svgPath(paths[key]);
      else {
        if(!icons.has(key))icons.set(key,new Path2D(paths[key]));
        g.fill(icons.get(key));
      }
      if(key==='pin'||key==='views')dot(0,key==='pin'?-6:0,6,ink);
      if(key==='fans')dot(0,-11,9,fill);
      if(key==='track'){dot(-11,13,7,fill);dot(9,8,7,fill);}
    }else if(key==='star')star(5,23,11,fill);
    else if(key==='check')stroke([[-15,0],[-4,12],[17,-12]],fill,8);
    else {dot(0,0,21,fill);dot(-7,-5,2.5,ink);dot(7,-5,2.5,ink);g.beginPath();g.arc(0,1,11,.33,2.8);g.lineWidth=2.8;g.strokeStyle=ink;g.stroke();}
  });}
  function burst(a,b,p,r){
    if(p<=0||p>=1)return;
    g.save();g.globalAlpha*=1-p;
    for(let i=0;i<10;i++)layer(a,b,i*tau/10+p*.4,1,()=>stroke([[0,r*(.5+p*.5)],[0,r*(.75+p*.42)]],i%2?color:white,4));
    g.restore();
  }
  g.save();g.translate(x,y);g.scale(k,k);g.lineCap='round';g.lineJoin='round';
  g.globalAlpha*=c.opacity*clamp(t/.14);
  const accent=g.createLinearGradient(-100,-48,105,45);accent.addColorStop(0,white);accent.addColorStop(.55,color);accent.addColorStop(1,color);
  const light=parseInt(color.slice(1,3),16)*.299+parseInt(color.slice(3,5),16)*.587+parseInt(color.slice(5),16)*.114>146?ink:white;
  const base=(a,b,w,h,r)=>{box(a,b+4,w,h,r,'#00000048');box(a,b,w,h,r,'#ffffff60');box(a+1.5,b+1.5,w-3,h-3,r-1,st.panel||'#10101bf7');};
  const progress=ease((t-.18)/1.21);
  layer(0,(1-enter)*24,0,.8+.2*enter+.045*Math.sin(clamp(t/.53)*Math.PI),()=>{
    if(family===0){
      const profile=!!elementOf(c).style.button;
      if(profile){
        base(-250,-46,500,92,id==='follow'?22:46);
        dot(-202,0,36,color);dot(-202,0,32,ink);
        const photo=g.avatar?g.avatar(st.avatar):avatar(st.avatar);
        if(photo?.naturalWidth){
          g.save();g.beginPath();g.arc(-202,0,32,0,tau);g.clip();g.drawImage(photo,-234,-32,64,64);g.restore();
        }else text(label.trim().split(' ').map(v=>Array.from(v)[0]).slice(0,2).join('').toUpperCase(),-202,1,26,54,accent);
        text(label,-153,-12,28,217,white,'left');text(st.handle,-153,17,21,220,'#c7c7d5','left',500);
        const live=id==='live',done=!live&&t>=.72;
        layer(153,0,0,1-.1*Math.sin(clamp((t-.63)/.2)*Math.PI),()=>{
          box(-81,-28,162,56,28,done?'#353747':color);
          if(done)icon('check',-56,0,.45,color);
          if(live)dot(-60,0,5+3*Math.sin(t*9),light);
          text(done?st.confirmed:st.button,done||live?12:0,1,23,done||live?108:142,done?white:light);
        });
        if(!live){
          burst(153,0,hit,75);
          g.save();g.globalAlpha*=clamp((t-.53)*12)*(1-clamp((t-.75)*5));
          icon('tap',196,25+31*(1-ease((t-.53)/.19)),.76,white);g.restore();
        }
      }else{
        base(-198,-43,396,86,24);dot(-151,0,32,color);
        icon(id,-151,0,1.02+pop*.25,light,Math.sin(t*24)*(1-t/elementIntro)*.34);
        text(label,32,1,29,270);burst(-151,0,hit,55);
      }
    }else if(family===1){
      const p=clamp((t-.19)/.96);
      burst(0,-16,p,86);
      layer(0,-16,.18*Math.sin(t*12)*(1-p),1+.22*pop,()=>{
        dot(0,4,53,ink);dot(0,0,53,color);dot(0,0,49,ink);icon(id,0,0,1.62,accent);
      });
      if(show){base(-90,46,180,40,20);text(label,0,67,22,157);}
    }else if(family===2){
      const num=Number(label.replace(/\s/g,'').replace(',','.'));
      const value=Number.isFinite(num)?(id==='score'?(num*progress).toFixed(1).replace('.',','):Math.round(num*progress).toLocaleString('fr-FR')):label;
      if(id==='count'){
        dot(0,0,62,ink);arc(0,0,56,progress,color,6);
        text(t<1.05?String(3-Math.floor(t/.35)):label,0,2,52,98,white);
        burst(0,0,hit,88);
      }else if(id==='percent'){
        base(-140,-45,280,90,25);text(value+' %',0,-11,32,235);
        box(-116,16,232,10,5,'#424257');box(-116,16,232*clamp(num/100||0)*progress,10,5,accent);
      }else{
        base(-145,-51,290,102,30);icon(({likes:'heart',views:'views',fans:'fans',score:'star'})[id],-94,0,1.42+pop*.3,color);
        text(value,-41,-10,36,170,white,'left');text(elementOf(c).name.toUpperCase(),-41,23,17,165,color,'left');
      }
    }else if(family===3){
      const wave=Math.sin(t*14)*(1-t/elementIntro);
      if(id==='right'||id==='left'){
        const d=id==='right'?1:-1;
        layer(d*wave*17,-16,0,1,()=>{g.scale(d,1);for(const [v,l] of [[ink,21],[color,12]]){stroke([[-125,15],[0,-14],[102,-14]],v,l);stroke([[65,-47],[109,-14],[65,20]],v,l);}});
      }else if(id==='pin'){icon(id,0,-28-18*Math.abs(wave),1.9,color);dot(0,17,5,white);}
      else if(id==='target'){arc(0,-20,42,progress,color,5);dot(0,-20,6,color);for(let i=0;i<4;i++)layer(0,-20,tau*i/4+.4*wave,1,()=>stroke([[0,28],[0,56]],white));}
      else if(id==='tap'){burst(0,-27,hit,60);dot(0,-27,14,color);icon(id,22,1,1.5-pop*.4,white);}
      else {base(-162,-39,324,78,15);text(label,0,-3,32,292);stroke([[-139,21],[-139+278*progress,16]],color,7);}
      if(id!=='underline'&&show){base(-118,39,236,40,20);text(label,0,60,23,211);}
    }else if(family===4){
      if(id==='ticket'){
        layer(0,0,-.055,1,()=>{box(-192,-50,384,100,16,color);for(let i=0;i<8;i++)dot(109,-42+i*12,2,light);icon('star',151,0,1.25,light);text(label,-42,2,34,268,light);});
      }else if(id==='chat'){
        box(-194,-43,388,86,39,color);starTail();text(t<.51?'•  •  •':label,0,1,30,340,light);
        function starTail(){g.beginPath();g.moveTo(-145,35);g.lineTo(-181,61);g.lineTo(-175,25);g.fill();}
      }else if(id==='track'){
        base(-204,-46,408,92,24);box(-193,-35,70,70,16,color);icon('track',-158,0,1.2,light);
        text(label,-103,-10,28,281,white,'left');
        for(let i=0;i<32;i++){const h=4+18*Math.abs(Math.sin(i*12.7+t*9));box(-103+i*8,20-h/2,5,h,2,color);}
      }else{
        base(-208,-50,416,100,12);box(-208,-50,8,100,4,color);
        if(id==='quote'){text('“',-155,4,85,64,color);text(label,24,1,29,313);}
        else {text(id==='news'?'●  FLASH INFO':'◆  CHAPITRE',-177,-23,17,270,color,'left');text(label,-177,13,32,355,white,'left');box(-178,37,353*progress,3,1,color);}
      }
    }else{
      if(id==='boom')layer(0,0,-.12,1+pop*.16,()=>{star(14,112,74,ink);star(14,103,67,color);});
      for(let i=0;i<24;i++){
        const a=i*2.4, p=clamp((t-(i%6)*.06)/1.18), r=22+ease(p)*(65+i%8*11);
        const px=Math.cos(a)*r,py=Math.sin(a)*r*.59;
        if(id==='confetti')layer(px,py+58*p*p-30,p*8+a,1,()=>box(-4,-8,8,16,2,[color,white,'#ffcb42','#65e8de'][i%4]));
        if(id==='spark')layer(px,py,a+p,Math.abs(Math.sin(p*5+i))+.15,()=>star(4,12,3,i%2?white:color));
        if(id==='speed'||id==='boom')layer(0,0,a,1,()=>{g.scale(1,.75);stroke([[r*.61,0],[r,0]],i%2?color:white,2+i%4);});
        if(id==='orbit'&&i<3)layer(0,0,(i-1)*.52,1,()=>{g.scale(1,.42);arc(0,0,128,1,i===1?white:color,3);dot(128*Math.cos(t*5+a),128*Math.sin(t*5+a),10,color);});
        if(id==='glitch'&&i<10)box(Math.sin(t*25+i)*85,(i-5)*12,35+i*4,4,1,i%2?color:'#ff478c');
      }
      if(show)layer(id==='glitch'?14*Math.sin(t*48)*(1-progress):0,0,id==='boom'?-.12:0,1,()=>{
        box(-127,-28,254,56,9,ink);text(label,0,1,35,230,id==='boom'?color:white);
      });
    }
  });
  g.restore();
  return {x:x-width*k/2,y:y-height*k/2,w:width*k,h:height*k};
}
