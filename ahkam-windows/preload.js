'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('robot', {
  activate: code => ipcRenderer.invoke('activate', code),
  paste: () => ipcRenderer.invoke('paste-code'),
  start: mode => ipcRenderer.invoke('start', mode),
  stop: () => ipcRenderer.invoke('stop'),
  reload: () => ipcRenderer.invoke('reload'),
  onStatus: callback => ipcRenderer.on('status', (_event, status) => callback(status))
});
