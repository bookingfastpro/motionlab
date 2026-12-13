import test from 'node:test';
import assert from 'node:assert/strict';
import {editorial,editorialIntro,motions} from '../src/editorial.js';
import {elements} from '../src/elements.js';
import {drawText,FONTS} from '../src/text.js';
import {titleLayer} from '../src/movieComposition.js';

function render(c,t,W=1920,H=1080) {
  const ops=[], stack=[];
  const ctx=new Proxy({globalAlpha:1,save(){stack.push(this.globalAlpha);},restore(){this.globalAlpha=stack.pop();},
    createLinearGradient:()=>({addColorStop(){}})},{
    get(o,key){
      if(key in o)return o[key];
      return (...args)=>{
        for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v),c.id);
        if(key==='fillText')assert.ok(args[3]>0 && typeof args[3]==='number',c.id);
        ops.push([key,...args]);
      };
    }
  });
  const box=drawText(ctx,c,t,W,H);
  assert.equal(stack.length,0);
  assert.ok(box.x>=0&&box.y>=0&&box.w+box.x<=W&&box.h+box.y<=H,c.id);
  return ops;
}
function clip(e){
  return {...structuredClone(e),...e.clip,in:0,start:0,x:0,y:0,speed:1,scale:1,opacity:1};
}
test('Galerie : identifiants, polices et noms des collections',()=>{
  const all=[...elements,...editorial];
  assert.equal(new Set(all.map(e=>e.id)).size,86);
  assert.equal(new Set(all.map(e=>e.name)).size,86);
  assert.equal(editorial.filter(e=>e.agenda).length,20);
  assert.equal(editorial.filter(e=>!e.agenda).length,30);
  for(const {style} of editorial){
    assert.ok(FONTS.includes(style.font)&&FONTS.includes(style.detailFont));
    assert.ok(motions[style.entry]);
  }
});
test('Les 50 habillages affichent titre, repères et chaque ligne, puis restent stables',()=>{
  for(const e of editorial){
    const c=clip(e),s=c.style;
    const final=render(c,editorialIntro);
    const labels=final.filter(([op])=>op==='fillText').map(op=>op[1]);
    const expected=[c.text,...(c.agenda?s.rows.flatMap(row=>[row.title,row.time]):[s.number,s.subtitle])];
    for(const text of expected)assert.ok(labels.includes(s.uppercase?text.toLocaleUpperCase('fr'):text),e.id+' '+text);
    assert.deepEqual(final,render(c,c.out-.01));
    assert.notDeepEqual(render(c,.25),render(c,.85));
    for(const fps of [30,60,120])assert.equal(titleLayer(c,0,fps).intro,editorialIntro);
    s.animSpeed=2;
    assert.equal(titleLayer(c,0,60).intro,editorialIntro/2);
    assert.deepEqual(final,render(c,editorialIntro/2));
  }
});
test('Horaires et numéro masqués, sommaires de 1 à 12 lignes en 16:9, carré et portrait',()=>{
  for(const e of editorial){
    const c=clip(e),s=c.style;
    s.showTimes=s.showNumber=false;
    for(const n of [1,12]){
      if(e.agenda)s.rows=Array.from({length:n},()=>({time:'01:43',title:'Chapitre'}));
      for(const [w,h] of [[1080,1920],[1080,1080],[1920,1080]]){
        c.x=e.agenda&&w>h?-.235:0;
        const labels=render(c,2,w,h).filter(op=>op[0]==='fillText').map(op=>op[1]);
        assert.ok(!labels.includes(e.agenda?'01:43':s.number),e.id);
        if(e.agenda)assert.equal(labels.filter(v=>v==='Chapitre'||v==='CHAPITRE').length,n);
      }
    }
  }
});
