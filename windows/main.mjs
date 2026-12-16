import { app, BrowserWindow, Menu, dialog, protocol, ipcMain, session } from 'electron';
import { join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { editorProtocol } from './protocol.mjs';
import { setupAcceleration } from './acceleration.mjs';

const origin='motionlab://studio/';
app.setName('MotionLab');
app.setAppUserModelId('com.motionlab.editor.windows');
protocol.registerSchemesAsPrivileged([{scheme:'motionlab',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true,allowServiceWorkers:false
}}]);
let win,engine,closing=false;
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
  app.whenReady().then(start).catch(err=>{
    dialog.showErrorBox('MotionLab',err.message);
    app.exit(1);
  });
}

async function start(){
  const resource=(built,dev)=>app.isPackaged?join(process.resourcesPath,built):join(import.meta.dirname,'..',dev);
  const {desktopExport}=await import(pathToFileURL(resource('desktopExport.mjs','scripts/desktopExport.mjs')).href);
  engine=desktopExport().api;
  protocol.handle('motionlab',editorProtocol(resource('editor','dist'),engine));
  const ses=session.defaultSession;
  ses.setPermissionRequestHandler((contents,permission,done,details)=>{
    const allowed=contents===win?.webContents && contents.getURL().startsWith(origin);
    done(allowed && (permission==='fullscreen' || (permission==='media' && details.mediaTypes?.every(type=>type==='audio'))));
  });
  win=new BrowserWindow({
    width:1440,height:940,minWidth:880,minHeight:620,backgroundColor:'#17161d',show:false,
    title:'MotionLab',icon:resource('app-icon.png','resources/icon-1024.png'),
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webviewTag:false,
      preload:join(import.meta.dirname,'preload.cjs'),spellcheck:false}
  });
  const wc=win.webContents;
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  wc.on('will-navigate',(e,url)=>{if(!url.startsWith(origin))e.preventDefault();});
  const send=command=>()=>wc.send('editor-command',command);
  const runSetup=setupAcceleration(win,engine);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'Fichier',submenu:[
      {label:'Accueil',click:send('home')},
      {label:'Ouvrir un projet…',accelerator:'Ctrl+O',click:()=>wc.executeJavaScript(
        "if (!document.querySelector('.modal:not([hidden])')) document.getElementById('homeImport')?.click()",true)},
      {label:'Enregistrer',accelerator:'Ctrl+S',click:send('save')},
      {label:'Exporter le projet…',accelerator:'Ctrl+Shift+S',click:send('backup')},
      {label:'Exporter la vidéo…',accelerator:'Ctrl+E',click:send('export')},
      {type:'separator'},{label:'Quitter',role:'close'}
    ]},
    {label:'Affichage',submenu:[
      {label:'Agrandir',role:'zoomIn'},{label:'Réduire',role:'zoomOut'},
      {label:'Taille réelle',role:'resetZoom'},{label:'Plein écran',role:'togglefullscreen',accelerator:'F11'}
    ]},
    {label:'Outils',submenu:[{label:'Accélération NVIDIA NVENC…',click:runSetup}]},
    {label:'Aide',submenu:[{label:'À propos de MotionLab',click:()=>dialog.showMessageBox(win,{
      title:'MotionLab',message:'MotionLab '+app.getVersion(),detail:'Tes projets sont enregistrés sur ce PC. Utilise Fichier → Exporter le projet pour les transférer ou en faire une sauvegarde.'
    })}]}
  ]));
  ses.on('will-download',(event,item,contents)=>{
    if(contents!==wc || !item.getURL().startsWith('blob:motionlab://studio/')){event.preventDefault();return;}
    const url=item.getURL();
    item.setSaveDialogOptions({title:'Enregistrer le fichier',defaultPath:join(app.getPath('downloads'),basename(item.getFilename()))});
    item.once('done',(_,state)=>{
      if(!wc.isDestroyed())wc.send('download-state',url,state);
    });
  });
  win.on('close',async event=>{
    event.preventDefault();
    if(closing)return;
    closing=true;
    const confirm=async message=>(await dialog.showMessageBox(win,{type:'warning',message,
      buttons:['Rester','Quitter'],defaultId:0,cancelId:0})).response===1;
    if(engine.busy() && !await confirm('Un export est en cours. Quitter interrompra cet export.')){closing=false;return;}
    const saved=await new Promise(resolve=>{
      const finish=ok=>{clearTimeout(timer);ipcMain.off('save-complete',ack);resolve(ok);};
      const ack=(e,ok)=>{if(e.sender===wc)finish(ok);};
      const timer=setTimeout(()=>finish(false),15000);
      ipcMain.on('save-complete',ack);
      wc.send('save-project');
    });
    if(!saved && !await confirm('La sauvegarde n’a pas pu être confirmée. Quitter quand même ?')){closing=false;return;}
    await engine.close();
    win.destroy();
  });
  win.once('ready-to-show',()=>{win.maximize();win.show();});
  await win.loadURL(origin);
}
