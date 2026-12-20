'use strict';

const { app, BrowserWindow, protocol, ipcMain, Tray, Menu, Notification, nativeImage, dialog, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// 必须在 app ready 之前注册特权协议，保证 app:// 是安全源，localStorage 可持久化
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, bypassCSP: true }
  },
  {
    scheme: 'wp',
    privileges: { standard: true, secure: true, supportFetchAPI: true, bypassCSP: true }
  }
]);

const IS_DEV = !app.isPackaged;
const ASSETS_DIR = path.join(__dirname, 'assets');
const USER_DATA = app.getPath('userData');
const SETTINGS_PATH = path.join(USER_DATA, 'settings.json');
const WALLPAPERS_DIR = path.join(USER_DATA, 'wallpapers');

let mainWindow = null;
let tray = null;
let settings = { startWithSystem: false, minimizeToTray: true, firstMinimizeHint: true };

/* ---------- 辅助函数 ---------- */
function loadSettings() {
  try {
    const raw = fs.readFileSync(SETTINGS_PATH, 'utf8');
    settings = Object.assign({}, settings, JSON.parse(raw));
  } catch (e) { /* 首次启动使用默认 */ }
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2));
  } catch (e) { console.error('保存设置失败', e); }
}

function ensureWallpapersDir() {
  fs.mkdirSync(WALLPAPERS_DIR, { recursive: true });
}

// 仅允许单实例：重复打开时聚焦已存在的窗口
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

/* ---------- 窗口创建 ---------- */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 560,
    frame: false,
    backgroundColor: '#FBEAF0',
    show: false,
    icon: path.join(ASSETS_DIR, 'icon.ico'),
    title: '便签条',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  });

  mainWindow.loadURL('app://app/index.html');

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.executeJavaScript(`
      (function () {
        if (window.__desktopInjected) return;
        window.__desktopInjected = true;
        var s = document.createElement('style');
        s.textContent =
          '#toolbar{-webkit-app-region:drag;padding-right:112px!important}' +
          '#toolbar button,#toolbar .view-toggle,#toolbar .toolbar-left,#toolbar .toolbar-right,#toolbar input{-webkit-app-region:no-drag}' +
          '.win-ctrl{position:absolute;top:0;right:0;height:50px;display:flex;align-items:center;gap:2px;padding:0 8px;-webkit-app-region:no-drag;z-index:60}' +
          '.win-ctrl button{width:36px;height:30px;border:none;background:transparent;cursor:pointer;font-size:16px;color:#993556;border-radius:7px;transition:all .15s;display:flex;align-items:center;justify-content:center}' +
          '.win-ctrl button:hover{background:rgba(212,83,126,.15)}' +
          '.win-ctrl .close:hover{background:rgba(212,83,126,.35);color:#fff}';
        document.head.appendChild(s);

        var c = document.createElement('div');
        c.className = 'win-ctrl';
        c.innerHTML = '<button class="min" title="最小化">\u2212</button>' +
                      '<button class="max" title="最大化">\u25A1</button>' +
                      '<button class="close" title="关闭">\u00D7</button>';
        document.body.appendChild(c);
        c.querySelector('.min').onclick = function () { window.electronAPI.minimize(); };
        c.querySelector('.max').onclick = function () { window.electronAPI.toggleMaximize(); };
        c.querySelector('.close').onclick = function () { window.electronAPI.close(); };
      })();
    `);
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });

  // 拦截关闭按钮：按设置决定是否最小化到托盘
  mainWindow.on('close', (event) => {
    if (!app.isQuiting && settings.minimizeToTray) {
      event.preventDefault();
      mainWindow.hide();
      if (settings.firstMinimizeHint && Tray && Notification.isSupported()) {
        new Notification({
          title: '便签条已最小化到托盘',
          body: '双击托盘图标可重新打开，右键可退出。',
          icon: path.join(ASSETS_DIR, 'icon.png')
        }).show();
        settings.firstMinimizeHint = false;
        saveSettings();
      }
    }
  });
}

/* ---------- 托盘 ---------- */
function createTray() {
  if (tray) return;
  const trayIconPath = path.join(ASSETS_DIR, 'tray.png');
  let icon = nativeImage.createFromPath(trayIconPath);
  if (icon.isEmpty()) icon = nativeImage.createFromPath(path.join(ASSETS_DIR, 'icon.png'));
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('便签条');
  updateTrayMenu();

  tray.on('double-click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      } else {
        mainWindow.show();
      }
    } else {
      createWindow();
    }
  });
}

// 托盘里的"桌面小纸条"子菜单：每张可单独开关
function buildNotesSubmenu() {
  const items = [];
  for (const [id, rec] of noteWindows) {
    if (!rec.win || rec.win.isDestroyed()) continue;
    const visible = rec.win.isVisible();
    items.push({
      label: (rec.title || '小纸条').slice(0, 18),
      type: 'checkbox',
      checked: visible,
      click: () => {
        if (rec.win.isDestroyed()) return;
        if (rec.win.isVisible()) rec.win.hide();
        else { rec.win.show(); rec.win.focus(); }
        updateTrayMenu();
      }
    });
  }

  if (items.length === 0) {
    return {
      label: '桌面小纸条',
      submenu: [{ label: '（把便签拖出窗口即可贴到桌面）', enabled: false }]
    };
  }

  return {
    label: '桌面小纸条（' + items.length + '）',
    submenu: items.concat([
      { type: 'separator' },
      {
        label: '全部显示',
        click: () => {
          for (const [, rec] of noteWindows) {
            if (rec.win && !rec.win.isDestroyed()) rec.win.show();
          }
          updateTrayMenu();
        }
      },
      {
        label: '全部隐藏',
        click: () => {
          for (const [, rec] of noteWindows) {
            if (rec.win && !rec.win.isDestroyed()) rec.win.hide();
          }
          updateTrayMenu();
        }
      },
      {
        label: '全部收回软件',
        click: () => {
          for (const id of Array.from(noteWindows.keys())) dockNote(id, true);
          if (mainWindow && !mainWindow.isDestroyed()) {
            if (!mainWindow.isVisible()) mainWindow.show();
            mainWindow.focus();
          }
        }
      }
    ])
  };
}

function updateTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: '打开便签条',
      click: () => {
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        } else {
          createWindow();
        }
      }
    },
    {
      label: '新建便签',
      click: () => {
        if (!mainWindow) createWindow();
        else mainWindow.webContents.send('tray:new-note');
      }
    },
    { type: 'separator' },
    buildNotesSubmenu(),
    { type: 'separator' },
    {
      label: '开机自启',
      type: 'checkbox',
      checked: settings.startWithSystem,
      click: (item) => {
        settings.startWithSystem = item.checked;
        app.setLoginItemSettings({ openAtLogin: settings.startWithSystem });
        saveSettings();
        updateTrayMenu();
      }
    },
    {
      label: '关闭时最小化到托盘',
      type: 'checkbox',
      checked: settings.minimizeToTray,
      click: (item) => {
        settings.minimizeToTray = item.checked;
        saveSettings();
        updateTrayMenu();
      }
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        app.isQuiting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
}

/* ================= 桌面小纸条 ================= */
// noteWindows: noteId -> { win, drag, resize, alwaysOnTop }
const noteWindows = new Map();
const NOTE_MIN_W = 150, NOTE_MIN_H = 110;

function popoutNote(payload) {
  const id = payload.id;
  // 已存在则聚焦，不重复创建
  if (noteWindows.has(id)) {
    const rec = noteWindows.get(id);
    if (rec.win && !rec.win.isDestroyed()) {
      rec.win.show();
      rec.win.focus();
      return;
    }
    noteWindows.delete(id);
  }

  const w = Math.max(NOTE_MIN_W, Math.round(payload.width || 200));
  const h = Math.max(NOTE_MIN_H, Math.round(payload.height || 170));

  // 让小纸条出现在鼠标释放的位置，并确保落在某个显示器可视区域内
  const cursor = screen.getCursorScreenPoint();
  let x = Math.round(payload.screenX !== undefined ? payload.screenX : cursor.x - w / 2);
  let y = Math.round(payload.screenY !== undefined ? payload.screenY : cursor.y - 20);
  const disp = screen.getDisplayNearestPoint({ x, y });
  const wa = disp.workArea;
  x = Math.min(Math.max(x, wa.x), wa.x + wa.width - w);
  y = Math.min(Math.max(y, wa.y), wa.y + wa.height - h);

  const win = new BrowserWindow({
    width: w,
    height: h,
    x, y,
    minWidth: NOTE_MIN_W,
    minHeight: NOTE_MIN_H,
    frame: false,
    transparent: true,
    resizable: true,
    skipTaskbar: true,
    alwaysOnTop: payload.alwaysOnTop !== false, // 默认置顶，像真的贴在桌面上
    show: false,
    hasShadow: false,
    icon: path.join(ASSETS_DIR, 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'note-preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadURL('app://app/note.html');
  win.once('ready-to-show', () => {
    win.show();
    win.webContents.send('note:init', payload);
  });
  win.on('closed', () => { noteWindows.delete(id); });

  const title = (payload.text || '').trim().split('\n')[0].slice(0, 18) || '空白小纸条';
  noteWindows.set(id, { win, drag: null, resize: null, alwaysOnTop: payload.alwaysOnTop !== false, title });
  updateTrayMenu();
}

function getNoteWin(id) {
  const rec = noteWindows.get(id);
  if (!rec || !rec.win || rec.win.isDestroyed()) return null;
  return rec;
}

// 判断某屏幕坐标是否落在主窗口可视区域内（用于"拖回收纳"）
function isOverMainWindow(sx, sy) {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (!mainWindow.isVisible() || mainWindow.isMinimized()) return false;
  const b = mainWindow.getBounds();
  return sx >= b.x && sx <= b.x + b.width && sy >= b.y && sy <= b.y + b.height;
}

// 收回：关掉小纸条窗口，通知主窗口恢复显示
function dockNote(id, silent) {
  const rec = getNoteWin(id);
  if (rec) {
    rec.win.destroy();
  }
  noteWindows.delete(id);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('note:docked', id);
    if (!silent) {
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  }
  updateTrayMenu();
}

/* ---------- 小纸条 IPC ---------- */
ipcMain.on('note:popout', (e, payload) => popoutNote(payload));

ipcMain.on('note:update', (e, patch) => {
  // 小纸条改了内容 → 转发主窗口写入数据
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('note:remote-update', patch);
  }
  // 文本变化时刷新托盘子菜单里显示的标题
  if (patch.text !== undefined) {
    const rec = noteWindows.get(patch.id);
    if (rec) {
      const t = (patch.text || '').trim().split('\n')[0].slice(0, 18) || '空白小纸条';
      if (t !== rec.title) { rec.title = t; updateTrayMenu(); }
    }
  }
});

ipcMain.on('note:dock', (e, id) => dockNote(id));

ipcMain.on('note:hide', (e, id) => {
  const rec = getNoteWin(id);
  if (rec) { rec.win.hide(); updateTrayMenu(); }
});

ipcMain.on('note:set-top', (e, id, on) => {
  const rec = getNoteWin(id);
  if (!rec) return;
  rec.alwaysOnTop = !!on;
  rec.win.setAlwaysOnTop(!!on);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('note:remote-update', { id, alwaysOnTop: !!on });
  }
});

// 拖动：记录鼠标与窗口左上角的偏移，move 时整体平移
ipcMain.on('note:drag-start', (e, id, sx, sy) => {
  const rec = getNoteWin(id);
  if (!rec) return;
  const b = rec.win.getBounds();
  rec.drag = { dx: sx - b.x, dy: sy - b.y };
});

ipcMain.on('note:drag-move', (e, id, sx, sy) => {
  const rec = getNoteWin(id);
  if (!rec || !rec.drag) return;
  const b = rec.win.getBounds();
  rec.win.setBounds({ x: Math.round(sx - rec.drag.dx), y: Math.round(sy - rec.drag.dy), width: b.width, height: b.height });
  // 实时反馈是否可以收回
  const ready = isOverMainWindow(sx, sy);
  if (ready !== rec.drag.lastReady) {
    rec.drag.lastReady = ready;
    rec.win.webContents.send('note:dock-ready', ready);
  }
});

ipcMain.on('note:drag-end', (e, id, sx, sy) => {
  const rec = getNoteWin(id);
  if (!rec) return;
  const wasDragging = !!rec.drag;
  rec.drag = null;
  if (!wasDragging) return;
  rec.win.webContents.send('note:dock-ready', false);
  if (isOverMainWindow(sx, sy)) {
    dockNote(id);          // 拖回主窗口 → 收回
  } else {
    // 记住新位置
    const b = rec.win.getBounds();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('note:remote-update', { id, screenX: b.x, screenY: b.y });
    }
  }
});

// 缩放
ipcMain.on('note:resize-start', (e, id, sx, sy) => {
  const rec = getNoteWin(id);
  if (!rec) return;
  const b = rec.win.getBounds();
  rec.resize = { sx, sy, w: b.width, h: b.height };
});

ipcMain.on('note:resize-move', (e, id, sx, sy) => {
  const rec = getNoteWin(id);
  if (!rec || !rec.resize) return;
  const r = rec.resize;
  const b = rec.win.getBounds();
  rec.win.setBounds({
    x: b.x, y: b.y,
    width: Math.max(NOTE_MIN_W, Math.round(r.w + (sx - r.sx))),
    height: Math.max(NOTE_MIN_H, Math.round(r.h + (sy - r.sy)))
  });
});

ipcMain.on('note:resize-end', (e, id) => {
  const rec = getNoteWin(id);
  if (!rec) return;
  rec.resize = null;
  const b = rec.win.getBounds();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('note:remote-update', { id, width: b.width, height: b.height });
  }
});

// 主窗口改了内容 → 同步到对应小纸条
ipcMain.on('note:push-update', (e, patch) => {
  const rec = getNoteWin(patch.id);
  if (rec) rec.win.webContents.send('note:external-update', patch);
});

// 主窗口删除了便签 → 关掉对应小纸条
ipcMain.on('note:destroy', (e, id) => {
  const rec = getNoteWin(id);
  if (rec) rec.win.destroy();
  noteWindows.delete(id);
  updateTrayMenu();
});

// 主窗口启动后恢复上次弹出的小纸条
ipcMain.on('note:restore-batch', (e, list) => {
  (list || []).forEach(p => popoutNote(p));
});

/* ---------- IPC：窗口控制 ---------- */
ipcMain.on('win:minimize', () => { if (mainWindow) mainWindow.minimize(); });
ipcMain.on('win:toggle-maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on('win:close', () => {
  if (mainWindow) {
    if (settings.minimizeToTray) mainWindow.hide();
    else mainWindow.close();
  }
});

/* ---------- IPC：壁纸文件存储 ---------- */
ipcMain.handle('wallpaper:list', async () => {
  ensureWallpapersDir();
  try {
    const files = fs.readdirSync(WALLPAPERS_DIR).filter(f => /\.(png|jpe?g)$/i.test(f));
    return files.map(f => ({ id: f, url: 'wp://wp/' + encodeURIComponent(f) }));
  } catch (e) { return []; }
});

function dataUrlToBuffer(dataUrl) {
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!m) return null;
  return Buffer.from(m[2], 'base64');
}

ipcMain.handle('wallpaper:save', async (event, dataUrl, nameHint) => {
  ensureWallpapersDir();
  const buf = dataUrlToBuffer(dataUrl);
  if (!buf) return { error: '无效的图片数据' };
  const ext = '.jpg'; // 统一压缩为 jpg
  const id = crypto.randomUUID() + ext;
  const file = path.join(WALLPAPERS_DIR, id);
  try {
    fs.writeFileSync(file, buf);
    return { id, url: 'wp://wp/' + encodeURIComponent(id) };
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('wallpaper:delete', async (event, id) => {
  ensureWallpapersDir();
  const file = path.join(WALLPAPERS_DIR, id);
  if (!file.startsWith(WALLPAPERS_DIR + path.sep)) return { error: '无效文件名' };
  try {
    fs.unlinkSync(file);
    return { ok: true };
  } catch (e) { return { error: e.message }; }
});

/* ---------- 应用生命周期 ---------- */
loadSettings();

// 协议只需注册一次（小纸条窗口同样依赖 app://）
function registerProtocols() {
  // 把 app://app/* 映射到应用目录（asar 内同样可读）
  protocol.registerFileProtocol('app', (request, callback) => {
    const url = request.url.replace('app://app/', '');
    callback({ path: path.join(__dirname, url) });
  });

  // 把 wp://wp/* 映射到 wallpapers 目录（用于背景图片）
  protocol.registerFileProtocol('wp', (request, callback) => {
    const url = request.url.replace('wp://wp/', '');
    const file = path.join(WALLPAPERS_DIR, decodeURIComponent(url));
    if (!file.startsWith(WALLPAPERS_DIR + path.sep)) return callback({ error: -10 });
    callback({ path: file });
  });
}

app.whenReady().then(() => {
  ensureWallpapersDir();
  registerProtocols();
  createWindow();
  createTray();
  app.setLoginItemSettings({ openAtLogin: settings.startWithSystem });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else if (mainWindow && !mainWindow.isVisible()) mainWindow.show();
  });
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  // 托盘常驻，窗口全关也不退出
});

// 通过托盘退出时，这个事件保证所有资源关闭
app.on('before-quit', () => { app.isQuiting = true; });
