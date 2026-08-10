'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// 暴露给渲染进程的最小窗口控制 API（上下文隔离，安全）
contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggle-maximize'),
  close: () => ipcRenderer.send('win:close')
});
