const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronUpdater', {
  isElectron: true,
  getVersion: () => ipcRenderer.invoke('updater:get-version'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  downloadUpdate: (autoInstall = true) => ipcRenderer.invoke('updater:download', autoInstall),
  cancelDownload: () => ipcRenderer.invoke('updater:cancel'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  openReleases: () => ipcRenderer.invoke('updater:open-releases'),
  onStatus: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('updater:status', handler);
    return () => ipcRenderer.removeListener('updater:status', handler);
  },
});

contextBridge.exposeInMainWorld('electronBackup', {
  getDefaultDir: () => ipcRenderer.invoke('backup:get-default-dir'),
  pickDirectory: () => ipcRenderer.invoke('backup:pick-directory'),
  writeDaily: (payload) => ipcRenderer.invoke('backup:write-daily', payload),
  saveFile: (payload) => ipcRenderer.invoke('backup:save-file', payload),
});
