const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('motionLabWindows',{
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
