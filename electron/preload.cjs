const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('feltsenseDesktop', {
  isDesktop: true,
  setLayoutMode: (mode) => ipcRenderer.invoke('feltsense:set-layout-mode', mode),
  onLayoutChanged: (handler) => {
    const listener = (_event, mode) => handler(mode);
    ipcRenderer.on('feltsense:layout-changed', listener);
    return () => ipcRenderer.removeListener('feltsense:layout-changed', listener);
  },
});
