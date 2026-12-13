import test from 'node:test';
import assert from 'node:assert/strict';
import {widgets,widgetIntro,widgetOf} from '../src/widgets.js';
import {elements} from '../src/elements.js';
import {editorial} from '../src/editorial.js';
import {drawText,FONTS} from '../src/text.js';
import {titleLayer} from '../src/movieComposition.js';

function sample(item,t,W=1080,H=1920){
  const c={...item,...item.clip,in:0,start:0,x:0,y:0,speed:1,scale:1,opacity:1};
  const ops=[],stack=[];
  const g=new Proxy({globalAlpha:1,save(){stack.push(this.globalAlpha);},restore(){this.globalAlpha=stack.pop();}},{
    set(o,key,val){
      if(key==='fillStyle'||key==='strokeStyle')ops.push([key,val]);
      o[key]=val;return true;
    },
    get(o,key){
      if(key in o)return o[key];
      return (...args)=>{
        for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n),item.id+' '+key);
        if(key==='arc')assert.ok(args[2]>=0);
        if(key==='fillText')assert.ok(args[3]>0);
        ops.push([key,...args]);
      };
    }
  });
  const box=drawText(g,c,t,W,H);
  assert.equal(stack.length,0);
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.w<=W&&box.y+box.h<=H,item.id);
  return ops;
}

test('158 noms et identifiants uniques, 12 nouvelles familles de 6 éléments',()=>{
  const all=[...elements,...editorial,...widgets];
  assert.equal(all.length,158);
  for(const field of ['name','id'])assert.equal(new Set(all.map(i=>i[field])).size,158);
  const groups=new Set(widgets.map(i=>i.cat));
  assert.equal(groups.size,12);
  for(const cat of groups)assert.equal(widgets.filter(i=>i.cat===cat).length,6);
  for(const item of widgets){
    assert.ok(FONTS.includes(item.style.font),item.name);
    assert.equal(widgetOf(JSON.parse(JSON.stringify(item))).id,item.id);
  }
});
test('Chaque élément a un dessin distinct, animé puis stable à la fin de son entrée',()=>{
  const signatures=new Set();
  for(const item of widgets){
    const ops=sample(item,widgetIntro);
    const signature=JSON.stringify(ops);
    assert.ok(!signatures.has(signature),item.name);signatures.add(signature);
    assert.deepEqual(sample(item,2.4),ops,item.id);
    assert.notDeepEqual(sample(item,.14),sample(item,.89),item.id);
    for(const t of [0,.16,.38,.56,1,1.3,1.48])sample(item,t,1920,1080);
    for(const fps of [30,60,120]){
      const c={...item,...item.clip,in:0,start:0,speed:1};
      assert.equal(titleLayer(c,0,fps).intro,widgetIntro);
    }
  }
});
test('Les champs modifiés apparaissent en totalité et les niveaux extrêmes se dessinent',()=>{
  for(const original of widgets){
    const item=structuredClone(original);
    item.text='Nom personnalisé';
    if(item.style.detail)item.style.detail='Seconde ligne';
    if(item.style.extra)item.style.extra='Troisième ligne';
    const labels=sample(item,2).filter(op=>op[0]==='fillText').map(op=>op[1]);
    for(const label of [item.text,item.style.detail,item.style.extra].filter(Boolean))
      assert.ok(labels.includes(label),item.id+' '+label);
    if(item.style.value!=null){
      item.style.value=0;const empty=sample(item,2);
      item.style.value=100;assert.notDeepEqual(sample(item,2),empty,item.id);
    }
  }
});
