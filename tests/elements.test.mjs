import test from 'node:test';
import assert from 'node:assert/strict';
import { elements, elementIntro } from '../src/elements.js';
import { drawText } from '../src/text.js';
import { titleLayer } from '../src/movieComposition.js';

test('Éléments : 36 entrées distinctes et 6 familles',()=>{
  assert.equal(new Set(elements.map(e=>e.id)).size,36);
  assert.equal(new Set(elements.map(e=>e.name)).size,36);
  assert.equal(new Set(elements.map(e=>e.cat)).size,6);
});

test('Les 36 éléments évoluent puis se stabilisent en aperçu et en export',t=>{
  globalThis.Path2D=class {constructor(path){this.path=path;}};
  t.after(()=>delete globalThis.Path2D);
  for(const item of elements){
    const c={...item,...item.clip,in:0,start:0,x:0,speed:1,scale:1,opacity:1};
    for(const fps of [30,60,120])assert.equal(titleLayer(c,0,fps).intro,elementIntro);
    const render=(time,W=1080,H=1920)=>{
      const ops=[];
      let depth=0;
      const ctx=new Proxy({globalAlpha:1,createLinearGradient:()=>({addColorStop(){}}),
        save(){depth++;},restore(){depth--;}},
        {get(o,p){return p in o ? o[p] : (...args)=>{
          for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n),item.id);
          ops.push([p,...args]);
        };}});
      const box=drawText(ctx,c,time,W,H);
      assert.equal(depth,0);
      assert.ok(box.w>0 && box.x>=0 && box.y>=0 && box.x+box.w<=W && box.y+box.h<=H,item.id);
      return ops;
    };
    render(0,1920,1080);
    assert.notDeepEqual(render(.1),render(.8),item.id);
    assert.deepEqual(render(elementIntro),render(2.9),item.id);
    if(item.id==='subscribe'){
      assert.ok(render(.55).some(a=>a[1]==='S’abonner'));
      assert.ok(render(1).some(a=>a[1]==='Abonné'));
    }
  }
});
