'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggle-maximize'),
  close: () => ipcRenderer.send('win:close'),

  // 桌面端壁纸文件存储
  saveWallpaper: (dataUrl, nameHint) => ipcRenderer.invoke('wallpaper:save', dataUrl, nameHint),
  deleteWallpaper: (id) => ipcRenderer.invoke('wallpaper:delete', id),
  listWallpapers: () => ipcRenderer.invoke('wallpaper:list'),

  // 托盘触发新建便签
  onTrayNewNote: (callback) => ipcRenderer.on('tray:new-note', () => callback())
});
