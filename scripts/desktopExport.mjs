import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { createWriteStream, createReadStream, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const exe = process.env.MOTIONLAB_FFMPEG || (process.platform === 'win32'
  ? join(process.env.LOCALAPPDATA || '', 'MotionLab','nvenc','ffmpeg.exe') : 'ffmpeg');
const vulkanExe = process.env.MOTIONLAB_FFMPEG_VULKAN || (process.platform === 'win32' && !process.env.MOTIONLAB_FFMPEG
  ? join(process.env.LOCALAPPDATA || '', 'MotionLab','nvenc','full','ffmpeg.exe') : null);
const formats = new Set([720,1080,1440,2160].flatMap(s =>
  [[16,9],[9,16],[4,5],[1,1]].map(([x,y])=>[x,y].map(n=>Math.round(s*n/Math.min(x,y)/2)*2).join('x'))));
export function validatePlan(p) {
  if(p.detail!==undefined&&(!p.direct||!p.detail||
    ![p.detail.denoise,p.detail.enhance].every(n=>Number.isFinite(n)&&n>=0&&n<=100)))
    throw Error('Réglages de détail invalides.');
  if(p.content && (!p.direct || !Array.isArray(p.content) || p.content.length!==2 ||
    !p.content.every((n,i)=>Number.isSafeInteger(n) && n>=2 && !(n%2) && n<=(i?p.height:p.width))))
    throw Error('Dimensions du contenu invalides.');
  if(p.direct && (!Array.isArray(p.crop) || p.crop.length!==4 ||
    !p.crop.every((n,i)=>Number.isSafeInteger(n) && n>=(i<2?2:0) && n<=32768))) throw Error('Recadrage invalide.');
  if (![p.width,p.height,p.fps,p.bitrate,p.frames].every(Number.isSafeInteger) ||
      !formats.has(p.width+'x'+p.height) || ![24,25,30,50,60,120].includes(p.fps) ||
      p.bitrate<5000000 || p.bitrate>100000000 || p.frames<1 || p.frames>p.fps*43200 ||
      !Number.isFinite(p.start) || p.start<0 || p.start>86400 || typeof p.direct!=='boolean')
    throw Error('Format d’export invalide.');
}

let availability;
function probe() {
  const args=['-v','error','-f','lavfi','-i','color=size=3840x2160:rate=60','-frames:v','2',
    '-c:v','hevc_nvenc','-preset','p5','-f','null','-'];
  return availability ??= promisify(execFile)(exe,args,{windowsHide:true,timeout:12000})
    .then(()=>true,()=>{availability=null;return false;});
}

export function ffmpegArgs(p,audio,lut,gpu=false) {
  validatePlan(p);
  const {width:w,height:h,fps,frames,bitrate,direct}=p;
  const input=direct ? ['-protocol_whitelist','file','-ss',String(p.start),'-f','mov','-i','source.mp4']
    : ['-f','image2pipe','-c:v','png','-framerate',String(fps),'-i','pipe:0'];
  const [cw,ch]=p.content || [w,h];
  const filters=direct ? ['fps='+fps,'crop='+p.crop.join(':')+':exact=1','scale='+cw+':'+ch+':flags=lanczos','setsar=1'] : [];
  if(p.detail){
    // Rester dans la chaîne vidéo de FFmpeg jusqu'à la LUT et l'encodage.
    // Lissage spatial et temporel avant le contraste local et la netteté.
    const n=p.detail.denoise/100,e=p.detail.enhance/100;
    if(n)filters.push(`hqdn3d=${6*n}:${4*n}:${8*n}:${6*n}`);
    const chroma=`(val-128)*${1+.06*e}+128.5`;
    if(e)filters.push(`lutyuv=y='(val-125.5)*${1+.04*e}+126':u='${chroma}':v='${chroma}'`,
      `unsharp=11:11:${.35*e}:3:3:0`,`unsharp=3:3:${.54*e}:3:3:0`);
  }
  const useGPU=direct && lut && gpu;
  if(useGPU) {
    // La LUT s'applique en RVB normalisé, avant les marges et la conversion NV12.
    filters.push('format=bgra','libplacebo=lut=look.cube:lut_type=normalized:format=nv12:colorspace=bt709:range=tv:peak_detect=0','format=nv12');
  } else {
    if(direct && lut) filters.push('format=gbrp','lut3d=file=look.cube:interp=tetrahedral');
    filters.push('scale=out_color_matrix=bt709:out_range=tv','format=yuv420p');
  }
  if(p.content) filters.push('pad='+w+':'+h+':(ow-iw)/2:(oh-ih)/2:black');
  if(direct) filters.push('tpad=stop_mode=clone:stop_duration=1');
  return ['-hide_banner','-nostdin','-v','error','-progress','pipe:1','-stats_period','0.25',
    ...(useGPU?['-init_hw_device','vulkan=vk:NVIDIA']:[]),...input,
    ...(audio?['-protocol_whitelist','file','-f','wav','-i','mix.wav']:[]),
    '-map','0:v:0',...(audio?['-map','1:a:0','-c:a','aac','-b:a','192k','-ar','48000']:['-an']),
    '-map_metadata','-1','-map_chapters','-1','-vf',filters.join(','),'-t',String(frames/fps),
    '-c:v','hevc_nvenc','-preset','p5','-tune','hq','-rc','vbr','-b:v',String(bitrate),
    '-maxrate',String(Math.round(bitrate*1.5)),'-bufsize',String(bitrate*2),'-g',String(fps*2),
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-tag:v','hvc1',
    '-movflags','+faststart','movie.mp4'];
}

function encode(job,gpu=!!(job.plan.direct && job.lut && vulkanExe && existsSync(vulkanExe))) {
  job.gpu=gpu;
  const child=spawn(gpu?vulkanExe:exe,ffmpegArgs(job.plan,job.audio,job.lut,gpu),{cwd:job.dir,windowsHide:true});
  job.child=child;
  let errors='',pending='';
  child.stdin.on('error',()=>{});
  child.stderr.on('data',data=>{errors=(errors+data).slice(-600);});
  child.stdout.on('data',data=>{
    const lines=(pending+data).split('\n');
    pending=lines.pop();
    for(const line of lines) if(line.startsWith('frame=')) job.progress=Number(line.slice(6));
  });
  child.on('error',err=>{errors=err.message;});
  job.closed=new Promise(resolve=>child.once('close',async code=>{
    if(gpu && code!==0 && !job.cancelled) {
      try {
        await rm(join(job.dir,'movie.mp4'),{force:true});
        if(!job.cancelled) encode(job,false);
        resolve();
        return;
      } catch(err) { errors=err.message; }
    }
    job.error=code===0 && job.progress===job.plan.frames ? null :
      errors || 'Encodage NVENC incomplet. Vérifie le pilote et l’espace disque.';
    job.done=true;
    resolve();
  }));
  if(job.plan.direct)child.stdin.end();
}

async function body(req,limit) {
  const chunks=[];
  let bytes=0;
  for await (const chunk of req) {
    bytes+=chunk.length;
    if(bytes>limit)throw Error('Envoi trop volumineux.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function writeCube(req,dir) {
  const bytes=await body(req,32**3*16);
  if(bytes.length!==32**3*16)throw Error('LUT invalide.');
  const lines=['LUT_3D_SIZE 32'];
  for(let i=0;i<bytes.length;i+=16){
    const rgb=[0,4,8].map(n=>bytes.readFloatLE(i+n));
    if(!rgb.every(v=>v>=0 && v<=1))throw Error('Couleur invalide.');
    lines.push(rgb.join(' '));
  }
  await writeFile(join(dir,'look.cube'),lines.join('\n')+'\n');
}

// Un seul encodage local. Aucun chemin, filtre ou argument libre fourni par le navigateur.
export function desktopExport() {
  let job;
  async function dispose(j) {
    if(!j || j!==job)return;
    job=null;
    j.cancelled=true;
    clearTimeout(j.timer);
    if(j.child && !j.done) {j.child.kill(); await j.closed;}
    await rm(j.dir,{recursive:true,force:true,maxRetries:4}).catch(()=>{});
  }
  function touch(j) {
    clearTimeout(j.timer);
    j.timer=setTimeout(()=>dispose(j),120000);
    j.timer.unref();
  }
  async function handle(req,res) {
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Content-Type','application/json');
      const reply=data=>res.end(JSON.stringify(data));
      if(req.method!=='POST' || req.headers['x-motionlab']!=='desktop') {
        res.statusCode=403;return reply({error:'Accès local uniquement.'});
      }
      const [,action,id]=req.url.split('/');
      const j=job;
      try {
        if(action==='probe')return reply({available:await probe()});
        if(action==='start'){
          const plan=JSON.parse(await body(req,2048));
          validatePlan(plan);
          if(job)throw Error('Un export NVENC est déjà en cours.');
          const dir=await mkdtemp(join(tmpdir(),'motionlab-nvenc-'));
          if(job){await rm(dir,{recursive:true});throw Error('Export occupé.');}
          job={plan,dir,id:randomUUID(),sent:0,progress:0};
          touch(job);
          return reply({id:job.id});
        }
        if(!j || j.id!==id)throw Error('Session d’export expirée.');
        touch(j);
        if(action==='cancel'){await dispose(j);return reply({});}
        if(j.error)throw Error(j.error);
        if(action==='status')return reply({frame:j.progress,done:!!j.done,gpu:j.gpu});
        if(j.busy)throw Error('Envoi déjà en cours.');
        j.busy=true;
        try {
          if(action==='result' && j.done){
            const path=join(j.dir,'movie.mp4');
            res.setHeader('Content-Type','video/mp4');
            res.setHeader('Content-Length',(await stat(path)).size);
            await pipeline(createReadStream(path),res);
            return;
          }
          if(!j.child && (action==='audio'||(action==='source' && j.plan.direct))){
            req.on('data',()=>touch(j));
            await pipeline(req,createWriteStream(join(j.dir,action==='audio'?'mix.wav':'source.mp4'),{flags:'wx'}));
            j[action]=true;
          } else if(!j.child && action==='lut' && j.plan.direct){
            await writeCube(req,j.dir); j.lut=true;
          } else if(!j.child && action==='encode' && (!j.plan.direct||j.source)){
            encode(j);
          } else if(action==='frame' && j.child && !j.plan.direct && j.sent<j.plan.frames){
            const png=await body(req,j.plan.width*j.plan.height*5);
            if(png.length<32 || png.readUInt32BE(0)!==0x89504e47 ||
               png.readUInt32BE(16)!==j.plan.width || png.readUInt32BE(20)!==j.plan.height)
              throw Error('Image NVENC invalide.');
            await new Promise((ok,fail)=>j.child.stdin.write(png,err=>err?fail(err):ok()));
            if(++j.sent===j.plan.frames)j.child.stdin.end();
          } else throw Error('Étape d’export invalide.');
          reply({});
        } finally { j.busy=false; }
      } catch(err) {
        if(res.headersSent)res.destroy();
        else {res.statusCode=400;reply({error:err.message});}
      }
  }
  function install(server) {
    server.httpServer?.once('close',()=>dispose(job));
    server.middlewares.use('/__motionlab_nvenc',(req,res)=>{
      const host=req.headers.host;
      if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
         !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host) ||
         req.headers.origin!=='http://'+host) {
        res.statusCode=403;return res.end();
      }
      return handle(req,res);
    });
  }
  return {name:'motionlab-nvenc',configureServer:install,configurePreviewServer:install,
    api:{handle,close:()=>dispose(job),busy:()=>!!job,available:probe}};
}
