import { Readable, PassThrough } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { resolve, relative, isAbsolute, extname } from 'node:path';

const mime = {
  '.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript',
  '.json':'application/json','.webmanifest':'application/manifest+json','.wasm':'application/wasm',
  '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg',
  '.woff2':'font/woff2','.ttf':'font/ttf','.mp3':'audio/mpeg','.wav':'audio/wav'
};

async function exportRequest(request,path,engine) {
  if(request.method!=='POST' || request.headers.get('x-motionlab')!=='desktop') return new Response(null,{status:403});
  const input=request.body ? Readable.fromWeb(request.body) : Readable.from([]);
  input.headers=Object.fromEntries(request.headers);
  input.method=request.method;
  input.url=path;
  const output=new PassThrough();
  const headers=new Headers();
  output.setHeader=(k,v)=>headers.set(k,String(v));
  output.statusCode=200;
  const stream=Readable.toWeb(output);
  const ready=new Promise((ok,fail)=>{
    output.once('readable',ok);
    output.once('finish',ok);
    output.once('error',fail);
  });
  const abort=()=>{input.destroy();output.destroy();};
  request.signal.addEventListener('abort',abort,{once:true});
  output.once('close',()=>request.signal.removeEventListener('abort',abort));
  engine.handle(input,output).catch(e=>output.destroy(e));
  await ready;
  return new Response(stream,{status:output.statusCode,headers});
}

export function editorProtocol(root,engine) {
  return async request=>{
    const url=new URL(request.url);
    if(url.protocol!=='motionlab:' || url.host!=='studio')return new Response(null,{status:403});
    if(url.pathname.startsWith('/__motionlab_nvenc/'))
      return exportRequest(request,url.pathname.slice('/__motionlab_nvenc'.length),engine);
    if(request.method!=='GET')return new Response(null,{status:405});
    try{
      const path=decodeURIComponent(url.pathname.slice(1)) || 'index.html';
      if(/[\\:\0]/.test(path))throw Error();
      const file=resolve(root,path);
      const local=relative(root,file);
      if(local.startsWith('..') || isAbsolute(local))throw Error();
      const type=extname(file).toLowerCase();
      let bytes=await readFile(file);
      if(type==='.html')bytes=bytes.toString().replaceAll('dans ce navigateur','sur ce PC').replaceAll('dans ton navigateur','sur ton PC');
      return new Response(bytes,{headers:{
        'Content-Type':mime[type]||'application/octet-stream',
        'X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' https: blob: data:; worker-src 'self' blob:; media-src 'self' blob: data: https:; img-src 'self' data: blob: https:; object-src 'none'; base-uri 'none'; frame-src 'none'"
      }});
    }catch{return new Response(null,{status:404});}
  };
}
