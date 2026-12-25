const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('motionLabWindows',{
  claude:{
    status:()=>ipcRenderer.invoke('claude-status'),
    install:()=>ipcRenderer.invoke('claude-install'),
    ask:text=>ipcRenderer.invoke('claude-ask',String(text)),
    onRequest(callback){
      ipcRenderer.on('claude-request',async(_,id,tool,args)=>{
        let reply;
        try{reply=await callback(tool,args);}catch(error){reply={erreur:error.message};}
        ipcRenderer.send('claude-reply',id,reply);
      });
      ipcRenderer.send('claude-ready');
    }
  },
  download(url){
    return new Promise(resolve=>{
      const receive=(_,source,state)=>{
        if(source!==url)return;
        ipcRenderer.off('download-state',receive);
        resolve(state);
      };
      ipcRenderer.on('download-state',receive);
    });
  },
  onClose(callback){
    ipcRenderer.on('save-project',async()=>{
      try{await callback();ipcRenderer.send('save-complete',true);}
      catch{ipcRenderer.send('save-complete',false);}
    });
  },
  onCommand(callback){
    ipcRenderer.on('editor-command',(_,command)=>callback(command));
  }
});
