const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('plumbNative', {
  saveProject: (json, name, path) => ipcRenderer.invoke('saveProject', json, name, path || null),
  openProject: () => ipcRenderer.invoke('openProject'),
  // a project opened from Finder (double-click or Open With): cb({ text, name, path } or { error })
  onOpenFile: (cb) => { ipcRenderer.on('openFile', (e, r) => cb(r)); ipcRenderer.send('openFileListening'); },
  renameProject: (path, name) => ipcRenderer.invoke('renameProject', path, name),
  saveFile: (filename, bytes, kind) => ipcRenderer.invoke('saveFile', filename, bytes, kind),
  writeRecovery: (json, path) => ipcRenderer.invoke('writeRecovery', json, path || null),
  readRecoverySync: () => ipcRenderer.sendSync('readRecoverySync'),
  setTitle: (name, path) => ipcRenderer.send('setTitle', name, path || ''),
  showFolder: (which) => ipcRenderer.invoke('showFolder', which),
  readLibrary: (file) => ipcRenderer.invoke('readLibrary', file),
  writeLibrary: (file, text) => ipcRenderer.invoke('writeLibrary', file, text),
  paths: () => ipcRenderer.invoke('paths'),
  // the AI crew: the API key never comes back to the page
  crew: {
    status: () => ipcRenderer.invoke('crewStatus'),
    setKey: (key) => ipcRenderer.invoke('crewSetKey', key),
    clearKey: () => ipcRenderer.invoke('crewClearKey'),
    request: (body) => ipcRenderer.invoke('crewRequest', body),
  },
  // company data (Studio folder) and the shell's keep-running setting
  studio: {
    read: (name) => ipcRenderer.invoke('studioRead', name),
    write: (name, text) => ipcRenderer.invoke('studioWrite', name, text),
  },
  shell: {
    get: () => ipcRenderer.invoke('shellGet'),
    setKeepRunning: (on) => ipcRenderer.invoke('shellSetKeepRunning', on),
  },
});
