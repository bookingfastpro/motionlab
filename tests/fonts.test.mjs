import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FONTS,fontGroups,projectFonts,normalizeFont} from '../src/fontLibrary.js';
import catalog from '../src/fontCatalog.json' with {type:'json'};

test('Polices : familles distinctes, fichiers WOFF2 et licences disponibles en local',()=>{
  assert.equal(new Set(FONTS).size,179);
  assert.equal(catalog.length,175);
  assert.equal(fontGroups.size,8);
  const base=new URL('../public/fonts/',import.meta.url);
  const css=readFileSync(new URL('families.css',base),'utf8');
  for(const {family,slug,files} of catalog){
    assert.ok(css.includes('font-family:"'+family+'"'));
    const license=readFileSync(new URL(slug+'/LICENSE.txt',base),'utf8');
    assert.match(license,/licen[sc]e/i);
    assert.ok(files.some(f=>f.endsWith('-normal.woff2')));
    for(const file of files){
      const path=slug+'/'+file;
      assert.ok(css.includes('./'+path));
      const data=readFileSync(new URL(path,base));
      assert.equal(data.toString('ascii',0,4),'wOF2');
      assert.equal(data.readUInt32BE(8),data.length);
    }
  }
  assert.equal(normalizeFont('Été à cœur'),normalizeFont('ete a cœur'));
  assert.equal(normalizeFont('Space Mono'),normalizeFont('space-mono'));
});
test('Ouverture et export chargent uniquement les variantes utilisées, sans doublons', async t=>{
  const calls=[];
  globalThis.document={fonts:{load:async spec=>calls.push(spec)}};
  t.after(()=>delete globalThis.document);
  const title={style:{font:'Dancing Script',italic:true,bold:false}};
  await projectFonts([title,title,{}, {style:{element:'intro-giant',font:'Anton',detailFont:'Figtree'}}]);
  assert.deepEqual(calls,['italic 400 40px "Dancing Script"','800 40px "Anton"','800 40px "Figtree"']);
});
