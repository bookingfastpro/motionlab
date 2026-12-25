// NSIS échoue sur certains chemins Windows longs. Préparer uniquement les
// fichiers nécessaires dans un répertoire court hors du dépôt.
import { cp,mkdir,mkdtemp,rm,readdir } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
const root=resolve(import.meta.dirname,'..');
const stage=await mkdtemp(join(tmpdir(),'ml-build-'));
const cwd=join(stage,'windows');
try {
  for(const name of ['dist','resources/icon-1024.png','scripts/desktopExport.mjs','windows/claude',
    ...['main.mjs','protocol.mjs','acceleration.mjs','preload.cjs','package.json','package-lock.json','electron-builder.yml','entitlements.mac.plist'].map(f=>'windows/'+f)]) {
    await cp(join(root,name),join(stage,name),{recursive:true});
  }
  for(const task of ['ci --no-audit --no-fund','run package']){
    const result=spawnSync('npm '+task,{cwd,stdio:'inherit',shell:true});
    if(result.status!==0)throw Error('Échec de npm '+task);
  }
  const output=join(root,'windows','release');
  await mkdir(output,{recursive:true});
  for(const name of await readdir(join(cwd,'release'))){
    if(name.endsWith('.exe'))await cp(join(cwd,'release',name),join(output,name));
  }
} finally {
  await rm(stage,{recursive:true,force:true,maxRetries:5});
}
