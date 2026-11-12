const { contextBridge, ipcRenderer, webUtils } = require('electron');
const listen = (channel, callback) => { const handler = (_event, value) => callback(value); ipcRenderer.on(channel, handler); return () => ipcRenderer.removeListener(channel, handler); };
contextBridge.exposeInMainWorld('peach', {
  getLibrary: () => ipcRenderer.invoke('get-library'),
  appVersion: () => ipcRenderer.invoke('app-version'),
  previewDeleteTrack: id => ipcRenderer.invoke('preview-delete-track', id),
  deleteTrack: token => ipcRenderer.invoke('delete-track', token),
  mutate: action => ipcRenderer.invoke('mutate', action),
  scan: () => ipcRenderer.invoke('scan'),
  importMusic: kind => ipcRenderer.invoke('import', kind),
  importDropped: files => ipcRenderer.invoke('import', 'files', files.map(file => webUtils.getPathForFile(file))),
  pickCover: () => ipcRenderer.invoke('pick-cover'),
  saveCover: (entity, id, data) => ipcRenderer.invoke('save-cover', entity, id, data),
  exportBackup: () => ipcRenderer.invoke('export-backup'),
  previewBackup: () => ipcRenderer.invoke('preview-backup'),
  restoreBackup: (token, safety, ignoreMissing) => ipcRenderer.invoke('restore-backup', token, safety, ignoreMissing),
  openFolder: folder => ipcRenderer.invoke('open-folder', folder),
  windowAction: action => ipcRenderer.invoke('window-action', action),
  onLibrary: callback => listen('library-changed', callback),
  onProgress: callback => listen('import-progress', callback),
  onError: callback => listen('app-error', callback),
  onPlayerCommand: callback => listen('player-command', callback)
});
