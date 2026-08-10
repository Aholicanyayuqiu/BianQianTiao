'use strict';

const { app, BrowserWindow, protocol, ipcMain } = require('electron');
const path = require('path');

// 必须在 app ready 之前注册特权协议，保证 app:// 是安全源，localStorage 可持久化
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, bypassCSP: true }
  }
]);

let mainWindow = null;

// 仅允许单实例：重复打开时聚焦已存在的窗口
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 560,
    frame: false,                // 无边框，自己做标题栏
    backgroundColor: '#FBEAF0',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  });

  // 把 app://app/* 映射到应用目录（asar 内同样可读）
  protocol.registerFileProtocol('app', (request, callback) => {
    const url = request.url.replace('app://app/', '');
    callback({ path: path.join(__dirname, url) });
  });

  mainWindow.loadURL('app://app/index.html');

  // 页面加载完后注入窗口控件 + 拖拽区（不改网页版 index.html）
  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.executeJavaScript(`
      (function () {
        if (window.__desktopInjected) return;
        window.__desktopInjected = true;
        var s = document.createElement('style');
        s.textContent =
          '#toolbar{-webkit-app-region:drag;padding-right:112px!important}' +
          '#toolbar button,#toolbar .view-toggle,#toolbar .toolbar-left,#toolbar .toolbar-right{-webkit-app-region:no-drag}' +
          '.win-ctrl{position:absolute;top:0;right:0;height:50px;display:flex;align-items:center;gap:2px;padding:0 8px;-webkit-app-region:no-drag;z-index:60}' +
          '.win-ctrl button{width:36px;height:30px;border:none;background:transparent;cursor:pointer;font-size:16px;color:#993556;border-radius:7px;transition:all .15s;display:flex;align-items:center;justify-content:center}' +
          '.win-ctrl button:hover{background:rgba(212,83,126,.15)}' +
          '.win-ctrl .close:hover{background:rgba(212,83,126,.35);color:#fff}';
        document.head.appendChild(s);

        var c = document.createElement('div');
        c.className = 'win-ctrl';
        c.innerHTML = '<button class="min" title="最小化">\\u2212</button>' +
                      '<button class="max" title="最大化">\\u25A1</button>' +
                      '<button class="close" title="关闭">\\u00D7</button>';
        document.body.appendChild(c);
        c.querySelector('.min').onclick = function () { window.electronAPI.minimize(); };
        c.querySelector('.max').onclick = function () { window.electronAPI.toggleMaximize(); };
        c.querySelector('.close').onclick = function () { window.electronAPI.close(); };
      })();
    `);
  });

  ipcMain.on('win:minimize', () => { if (mainWindow) mainWindow.minimize(); });
  ipcMain.on('win:toggle-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('win:close', () => { if (mainWindow) mainWindow.close(); });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
