import { app, BrowserWindow, Menu, dialog, protocol, ipcMain, session, shell } from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { editorProtocol } from './protocol.mjs';
import { setupAcceleration } from './acceleration.mjs';
import { openBridge, connectorFile } from './claude/bridge.mjs';
import { CONNECTOR } from './claude/tools.mjs';

const origin='motionlab://studio/';
app.setName('MotionLab');
const mac=process.platform==='darwin';
if(!mac)app.setAppUserModelId('com.motionlab.editor.windows');
protocol.registerSchemesAsPrivileged([{scheme:'motionlab',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true,allowServiceWorkers:false
}}]);
let win,engine,closing=false;
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
  // Mac : fermer la fenêtre quitte MotionLab (même comportement que sur Windows)
  app.on('window-all-closed',()=>app.quit());
  app.whenReady().then(start).catch(err=>{
    dialog.showErrorBox('MotionLab',err.message);
    app.exit(1);
  });
}

// Claude Desktop pilote l'éditeur par un canal local : voir windows/claude/.
async function setupClaude(wc,icon){
  const dir=app.getPath('userData'),memo=join(dir,'claude-status.json');
  const seen=await readFile(memo,'utf8').then(JSON.parse).catch(()=>({}));
  const mine=e=>{if(e.sender!==wc)throw Error('Accès refusé');};
  const waiting=new Map();
  let id=0,ready,idle;
  const loaded=new Promise(ok=>{ready=ok;});
  ipcMain.on('claude-ready',e=>{if(e.sender===wc)ready();});
  ipcMain.on('claude-reply',(e,key,reply)=>{if(e.sender===wc)waiting.get(key)?.(reply);});
  ipcMain.handle('claude-status',e=>{mine(e);return {...seen,version:CONNECTOR};});
  ipcMain.handle('claude-install',async e=>{
    mine(e);
    const file=join(app.getPath('downloads'),'MotionLab pour Claude.mcpb');
    await writeFile(file,await connectorFile({bridge:join(dir,'claude-bridge.json'),icon}));
    shell.showItemInFolder(file);
  });
  ipcMain.handle('claude-ask',async(e,text)=>{
    mine(e);
    try{await shell.openExternal('claude://claude.ai/new?q='+encodeURIComponent(text.slice(0,6000)));}
    catch{throw Error('Claude Desktop ne s’ouvre pas. Installe-le, ou copie la demande.');}
  });
  await openBridge({dir,app:process.execPath,args:app.isPackaged?[]:[app.getAppPath()],
    onCall(connector){Object.assign(seen,{seen:Date.now(),connector});writeFile(memo,JSON.stringify(seen)).catch(()=>{});},
    async run(tool,args){
      let timer;
      const late=(ms,message)=>new Promise((_,no)=>{timer=setTimeout(()=>no(Error(message)),ms);});
      // la fenêtre est souvent derrière Claude : sans cela, Chromium ralentirait le décodage vidéo
      clearTimeout(idle);wc.setBackgroundThrottling(false);
      const key=++id;
      try{
        await Promise.race([loaded,late(30000,'MotionLab n’a pas fini de démarrer, réessaie.')]);clearTimeout(timer);
        return await Promise.race([new Promise(ok=>{waiting.set(key,ok);wc.send('claude-request',key,tool,args);}),late(170000,'MotionLab met trop de temps à répondre.')]);
      }finally{
        clearTimeout(timer);waiting.delete(key);
        idle=setTimeout(()=>{if(!wc.isDestroyed())wc.setBackgroundThrottling(true);},60000);
      }
    }});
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
  // le montage manuel reste utilisable même si le canal ne s'ouvre pas
  setupClaude(wc,resource('app-icon.png','resources/icon-1024.png')).catch(e=>console.error('Claude',e));
  const about=()=>dialog.showMessageBox(win,{
    title:'MotionLab',message:'MotionLab '+app.getVersion(),detail:'Tes projets sont enregistrés sur '+(mac?'ce Mac':'ce PC')+'. Utilise Fichier → Exporter le projet pour les transférer ou en faire une sauvegarde.'});
  const file={label:'Fichier',submenu:[
    {label:'Accueil',click:send('home')},
    {label:'Ouvrir un projet…',accelerator:'CmdOrCtrl+O',click:()=>wc.executeJavaScript(
      "if (!document.querySelector('.modal:not([hidden])')) document.getElementById('homeImport')?.click()",true)},
    {label:'Enregistrer',accelerator:'CmdOrCtrl+S',click:send('save')},
    {label:'Montage automatique avec Claude…',click:send('claude')},
    {label:'Exporter le projet…',accelerator:'CmdOrCtrl+Shift+S',click:send('backup')},
    {label:'Exporter la vidéo…',accelerator:'CmdOrCtrl+E',click:send('export')},
    ...(mac?[]:[{type:'separator'},{label:'Quitter',role:'close'}])
  ]};
  const view={label:'Affichage',submenu:[
    {label:'Agrandir',role:'zoomIn'},{label:'Réduire',role:'zoomOut'},
    {label:'Taille réelle',role:'resetZoom'},{label:'Plein écran',role:'togglefullscreen',accelerator:mac?'Ctrl+Cmd+F':'F11'}
  ]};
  Menu.setApplicationMenu(Menu.buildFromTemplate(mac?[
    // Mac : menu de l'app, menu Édition (indispensable pour copier-coller dans les champs de texte), fenêtre
    {label:'MotionLab',submenu:[{label:'À propos de MotionLab',click:about},{type:'separator'},
      {label:'Masquer MotionLab',role:'hide'},{label:'Masquer les autres',role:'hideOthers'},{label:'Tout afficher',role:'unhide'},
      {type:'separator'},{label:'Quitter MotionLab',role:'quit'}]},
    file,
    {label:'Édition',submenu:[{label:'Annuler',role:'undo'},{label:'Rétablir',role:'redo'},{type:'separator'},
      {label:'Couper',role:'cut'},{label:'Copier',role:'copy'},{label:'Coller',role:'paste'},{label:'Tout sélectionner',role:'selectAll'}]},
    view,
    {label:'Fenêtre',role:'windowMenu'},
  ]:[
    file,view,
    {label:'Outils',submenu:[{label:'Accélération NVIDIA NVENC…',click:runSetup}]},
    {label:'Aide',submenu:[{label:'À propos de MotionLab',click:about}]}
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
