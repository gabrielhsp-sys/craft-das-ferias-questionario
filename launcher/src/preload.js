'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') {
    return () => {};
  }
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('craftLauncher', {
  getInitialState: () => ipcRenderer.invoke('launcher:get-initial-state'),
  refreshManifest: () => ipcRenderer.invoke('launcher:refresh-manifest'),
  saveSettings: (settings) => ipcRenderer.invoke('launcher:save-settings', settings),
  loginMicrosoft: () => ipcRenderer.invoke('launcher:login-microsoft'),
  logoutMicrosoft: () => ipcRenderer.invoke('launcher:logout-microsoft'),
  play: (payload) => ipcRenderer.invoke('launcher:play', payload),
  openLogsFolder: () => ipcRenderer.invoke('launcher:open-logs-folder'),
  openInstanceFolder: () => ipcRenderer.invoke('launcher:open-instance-folder'),
  getRecentLogs: () => ipcRenderer.invoke('launcher:get-recent-logs'),
  getServerStatus: () => ipcRenderer.invoke('launcher:get-server-status'),
  onProgress: (cb) => subscribe('launcher:progress', cb),
  onLog: (cb) => subscribe('launcher:log', cb),
  onGameExit: (cb) => subscribe('launcher:game-exit', cb),
  onStatusChange: (cb) => subscribe('launcher:status', cb)
});
