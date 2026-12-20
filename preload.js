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
  onTrayNewNote: (callback) => ipcRenderer.on('tray:new-note', () => callback()),

  // 桌面小纸条
  popoutNote: (payload) => ipcRenderer.send('note:popout', payload),
  pushNoteUpdate: (patch) => ipcRenderer.send('note:push-update', patch),
  destroyNote: (id) => ipcRenderer.send('note:destroy', id),
  restoreNotes: (list) => ipcRenderer.send('note:restore-batch', list),
  onNoteDocked: (cb) => ipcRenderer.on('note:docked', (e, id) => cb(id)),
  onNoteRemoteUpdate: (cb) => ipcRenderer.on('note:remote-update', (e, patch) => cb(patch))
});
