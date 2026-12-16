import { dialog } from 'electron';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir,mkdtemp,rm,copyFile,constants } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';

const archive='https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-full_build.zip';
const digest='f9a83be8f97b8989a223a15e4af234accd0842bacf7c126af5a3aae759785e48';
export function setupAcceleration(win,engine){
  let pending=false;
  return async()=>{
    if(pending)return;
    pending=true;
    let folder;
    try{
      const path=join(process.env.LOCALAPPDATA,'MotionLab','nvenc');
      const info=message=>dialog.showMessageBox(win,{message,title:'NVIDIA NVENC'});
      if(engine.busy())return await info('Attends la fin de l’export en cours.');
      if(await engine.available())return await info('L’encodeur NVIDIA NVENC est actif. Sélectionne H.265 dans la fenêtre d’export.');
      if(process.arch!=='x64')return await info('L’extension NVIDIA nécessite Windows x64.');
      const {response}=await dialog.showMessageBox(win,{type:'question',title:'NVIDIA NVENC',
        message:'Installer le moteur NVIDIA pour MotionLab ?',
        detail:'Nécessite une carte NVIDIA compatible HEVC et ses pilotes. Téléchargement de FFmpeg complet depuis GyanD sur GitHub. Le montage et l’export standard restent disponibles sans cette extension.',
        buttons:['Installer','Annuler'],cancelId:1,defaultId:1});
      if(response!==0)return;
      win.setProgressBar(2);
      folder=await mkdtemp(join(tmpdir(),'motionlab-setup-'));
      const zip=join(folder,'ffmpeg.zip'),hash=createHash('sha256');
      const data=await fetch(archive,{signal:AbortSignal.timeout(600000)});
      if(!data.ok)throw Error('Téléchargement impossible.');
      const stream=Readable.fromWeb(data.body);
      let bytes=0;
      const total=Number(data.headers.get('content-length'));
      stream.on('data',buf=>{hash.update(buf);bytes+=buf.length;if(total&&!win.isDestroyed())win.setProgressBar(bytes/total);});
      await pipeline(stream,createWriteStream(zip,{flags:'wx'}));
      if(hash.digest('hex')!==digest)throw Error('Archive non conforme.');
      const run=promisify(execFile);
      const opts={windowsHide:true,timeout:60000};
      await run(join(process.env.SystemRoot,'System32','tar.exe'),['-xf',zip,'-C',folder,'--strip-components=2','ffmpeg-9.1-full_build/bin/ffmpeg.exe'],opts);
      const bin=join(folder,'ffmpeg.exe');
      await run(bin,['-v','error','-f','lavfi','-i','color=size=3840x2160:rate=60','-frames:v','2','-c:v','hevc_nvenc','-f','null','-'],opts);
      await mkdir(join(path,'full'),{recursive:true});
      for(const file of [join(path,'full','ffmpeg.exe'),join(path,'ffmpeg.exe')]){
        try {await copyFile(bin,file,constants.COPYFILE_EXCL);}catch(e){if(e.code!=='EEXIST')throw e;}
      }
      if(!await engine.available())throw Error('NVENC indisponible sur ce PC.');
      await info('NVENC est actif. Rouvre la fenêtre d’export pour l’utiliser.');
    }catch(error){
      if(!win.isDestroyed())dialog.showErrorBox('Accélération indisponible','Vérifie ta carte NVIDIA, ses pilotes et ta connexion. '+error.message.slice(0,200));
    }finally{
      if(!win.isDestroyed())win.setProgressBar(-1);
      if(folder)await rm(folder,{recursive:true,force:true}).catch(()=>{});
      pending=false;
    }
  };
}
