import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {studioTemplates} from '../src/textStudio.js';
import {DEFAULT_STYLE,TEXT_ANIMS,DECOS,BG_SHAPES,TEMPLATES} from '../src/text.js';
import {TILES,moreMotions,textPasses,animateMore} from '../src/textMotion.js';
import {motionUnit,introLength} from '../src/kinetic.js';
import {ANIMS,LOOPS,animShape,animFx} from '../src/effects.js';

test('Les styles studio utilisent des réglages, polices et animations existants',()=>{
  const fonts=new Set(JSON.parse(readFileSync(new URL('../src/fontCatalog.json',import.meta.url))).map(f=>f.family));
  assert.equal(studioTemplates.length,95);
  assert.equal(new Set(TEMPLATES.map(t=>t.cat+'/'+t.name)).size,TEMPLATES.length);
  for(const {name,style:s} of studioTemplates){
    for(const key in s)assert.ok(key in DEFAULT_STYLE,name+' : '+key);
    assert.ok(fonts.has(s.font)&&(!s.mixFont||fonts.has(s.mixFont)),name);
    assert.ok(!s.textAnim||TEXT_ANIMS[s.textAnim],name);
    assert.ok(!s.deco||DECOS[s.deco],name);
    assert.ok(!s.bgShape||BG_SHAPES[s.bgShape],name);
    assert.ok(!s.tile||TILES[s.tile],name);
  }
});

test('Les entrées de texte sont stables une fois terminées',()=>{
  const box={x:0,y:0,w:300,h:80};
  const ctx=new Proxy({globalAlpha:1},{get:(o,k)=>k in o?o[k]:(...args)=>{assert.ok(args.every(Number.isFinite),String(k));if(k!=='rect'&&k!=='fillRect')ctx.calls++;},set:(o,k,v)=>{o[k]=v;return true;}});
  for(const {key,unit} of moreMotions){
    if(unit==='pass'){assert.ok(textPasses(key,.4,box,60).length>1,key);assert.equal(textPasses(key,introLength,box,60),null);continue;}
    if(unit==='live'){assert.equal(motionUnit(key),undefined);continue;}
    for(const i of [0,3,11]){
      for(const t of [0,.2,.6,1])animateMore(ctx,key,t,i,12,10,10,40,60,50,['#ffffff','#000000']);
      ctx.calls=0;animateMore(ctx,key,introLength,i,12,10,10,40,60,50,['#ffffff']);assert.equal(ctx.calls,0,key);
    }
  }
});

test('Les entrées, sorties et boucles gardent une matrice inversible',()=>{
  for(const id in ANIMS){
    for(let i=0;i<=50;i++){const f=animShape(id,i/50);assert.ok(Object.values(f).every(Number.isFinite),id);assert.ok(!('sx' in f)||f.sx!==0&&f.sy!==0,id);}
    const end={alpha:1,dx:0,dy:0,rot:0,scale:1,sx:1,sy:1,...animShape(id,1)};
    for(const [k,v] of Object.entries({alpha:1,dx:0,dy:0,rot:0,scale:1,sx:1,sy:1}))assert.ok(Math.abs(end[k]-v)<1e-6,id+' '+k);
  }
  for(const type in LOOPS)for(let i=0;i<90;i++){
    const f=animFx({start:0,in:0,out:3,speed:1,animLoop:{type,speed:1}},i/30);
    assert.ok(Object.values(f).every(Number.isFinite)&&f.sx!==0&&f.sy!==0,type);
  }
});
