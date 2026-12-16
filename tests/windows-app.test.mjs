import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {editorProtocol} from '../windows/protocol.mjs';
import {desktopExport} from '../scripts/desktopExport.mjs';

test('Windows • le protocole local sert uniquement les fichiers du studio',async()=>{
  const read=editorProtocol(resolve('public'),desktopExport().api);
  const icon=await read(new Request('motionlab://studio/icon.svg'));
  assert.equal(icon.status,200);
  assert.equal(icon.headers.get('content-type'),'image/svg+xml');
  for(const path of ['motionlab://other/icon.svg','motionlab://studio/..%2fpackage.json',
    'motionlab://studio/..%5cpackage.json','motionlab://studio/C%3A/Windows/win.ini']){
    assert.ok((await read(new Request(path))).status>=400);
  }
});

test('Windows • session NVENC en mémoire, refus des appels non autorisés et annulation',async()=>{
  const engine=desktopExport().api;
  const read=editorProtocol(resolve('public'),engine);
  const path='motionlab://studio/__motionlab_nvenc/';
  const post=(route,body)=>read(new Request(path+route,{method:'POST',headers:{'X-MotionLab':'desktop'},body}));
  try{
    assert.equal((await read(new Request(path+'start',{method:'POST'}))).status,403);
    const start=await post('start',JSON.stringify({width:1920,height:1080,frames:60,fps:60,bitrate:20000000,start:0,direct:false}));
    const {id}=await start.json();
    assert.ok(id && engine.busy());
    assert.equal((await post('cancel/invalid')).status,400);
    assert.ok(engine.busy());
    assert.equal((await post('cancel/'+id)).status,200);
    assert.ok(!engine.busy());
  }finally{await engine.close();}
});
