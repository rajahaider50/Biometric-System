const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('biovaultDesktop', {
  getServerUrl: () => ipcRenderer.invoke('biovault:get-server-url'),
  setServerUrl: (url) => ipcRenderer.invoke('biovault:set-server-url', url),
});
