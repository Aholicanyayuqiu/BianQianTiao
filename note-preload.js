'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// 小纸条窗口专用 API（与主窗口的 electronAPI 分离，权限最小化）
contextBridge.exposeInMainWorld('noteAPI', {
  // 初始化：主进程推送该小纸条的数据
  onInit: (cb) => ipcRenderer.on('note:init', (e, payload) => cb(payload)),

  // 内容变更上报（主进程转发给主窗口保存）
  update: (patch) => ipcRenderer.send('note:update', patch),

  // 窗口操作
  dock: (id) => ipcRenderer.send('note:dock', id),
  hide: (id) => ipcRenderer.send('note:hide', id),
  setAlwaysOnTop: (id, on) => ipcRenderer.send('note:set-top', id, on),

  // 拖动（手动实现，便于判断是否拖回主窗口）
  dragStart: (id, x, y) => ipcRenderer.send('note:drag-start', id, x, y),
  dragMove: (id, x, y) => ipcRenderer.send('note:drag-move', id, x, y),
  dragEnd: (id, x, y) => ipcRenderer.send('note:drag-end', id, x, y),

  // 缩放
  resizeStart: (id, x, y) => ipcRenderer.send('note:resize-start', id, x, y),
  resizeMove: (id, x, y) => ipcRenderer.send('note:resize-move', id, x, y),
  resizeEnd: (id) => ipcRenderer.send('note:resize-end', id),

  // 主进程通知：当前是否可收回（悬停在主窗口上方）
  onDockReady: (cb) => ipcRenderer.on('note:dock-ready', (e, ready) => cb(ready)),

  // 主窗口那边改了内容，同步过来
  onExternalUpdate: (cb) => ipcRenderer.on('note:external-update', (e, patch) => cb(patch))
});
