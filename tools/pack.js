#!/usr/bin/env node
'use strict';

/**
 * Windows x64 便携版打包脚本（不依赖 shell 语法，PowerShell / cmd / Git Bash 通用）。
 *
 * 之前的写法 `VAR=value electron-packager ...` 是 POSIX shell 语法，
 * 在 Windows 的 cmd.exe（npm 默认用它跑 scripts）下会直接报错。
 * 现在所有配置都在 Node 里完成，PowerShell / cmd / Git Bash 下行为一致。
 *
 * 用法：
 *   npm run pack      只生成 dist/便签条-win32-x64/
 *   npm run release   打包后再压缩成 release/BianQianTiao-v<版本>-win-x64.zip
 *
 * Electron 二进制的来源：
 *   1. 优先使用本机下载缓存里的 electron-v<版本>-win32-x64.zip（离线可用）；
 *   2. 找不到缓存时由 electron-packager 自动下载，默认走 npmmirror 国内镜像。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const electronVersion = require(path.join(root, 'node_modules', 'electron', 'package.json')).version;
const packager = require('electron-packager');

const APP_NAME = pkg.productName || pkg.name;
const PLATFORM = 'win32';
const ARCH = 'x64';
const MIRROR = 'https://npmmirror.com/mirrors/electron/';
const ZIP_NAME = `electron-v${electronVersion}-${PLATFORM}-${ARCH}.zip`;

/** 在常见缓存目录中递归查找 Electron 的 zip，找到则返回所在目录。 */
function findCachedElectronZip() {
  const cacheDirs = [];
  if (process.env.LOCALAPPDATA) cacheDirs.push(path.join(process.env.LOCALAPPDATA, 'electron', 'Cache'));
  if (process.env.XDG_CACHE_HOME) cacheDirs.push(path.join(process.env.XDG_CACHE_HOME, 'electron'));
  cacheDirs.push(path.join(os.homedir(), '.cache', 'electron'));
  cacheDirs.push(path.join(os.homedir(), 'Library', 'Caches', 'electron'));

  function search(dir, depth) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      return null;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isFile() && entry.name === ZIP_NAME) return dir;
    }
    if (depth <= 0) return null;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const hit = search(path.join(dir, entry.name), depth - 1);
      if (hit) return hit;
    }
    return null;
  }

  for (const dir of cacheDirs) {
    const hit = search(dir, 3);
    if (hit) return hit;
  }
  return null;
}

function zipDirectory(sourceDir, zipPath) {
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { recursive: true, force: true });

  const psQuote = (s) => "'" + s.replace(/'/g, "''") + "'";
  const script =
    "$ErrorActionPreference='Stop';" +
    `Compress-Archive -LiteralPath ${psQuote(sourceDir)} -DestinationPath ${psQuote(zipPath)} -CompressionLevel Optimal;`;
  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    stdio: 'inherit'
  });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error('Compress-Archive 失败，退出码 ' + res.status);
}

async function main() {
  const wantZip = process.argv.includes('--zip');
  const cacheZipDir = findCachedElectronZip();

  const options = {
    dir: root,
    name: APP_NAME,
    platform: PLATFORM,
    arch: ARCH,
    out: path.join(root, 'dist'),
    overwrite: true,
    icon: path.join(root, 'assets', 'icon.ico'),
    appVersion: pkg.version,
    prune: true,
    // 不把开发资料、历史产物和本机私有目录打进应用
    ignore: [
      /^\/\.git($|\/)/,
      /^\/\.workbuddy($|\/)/,
      /^\/\.github($|\/)/,
      /^\/\.vscode($|\/)/,
      /^\/dist($|\/)/,
      /^\/release($|\/)/,
      /^\/docs($|\/)/,
      /^\/tools($|\/)/
    ]
  };

  if (cacheZipDir) {
    console.log(`[pack] 使用本机 Electron 缓存: ${cacheZipDir}`);
    options.electronZipDir = cacheZipDir;
  } else {
    console.log('[pack] 未找到 Electron 缓存，将从镜像下载: ' + MIRROR);
    options.download = { mirrorOptions: { mirror: MIRROR } };
  }

  console.log(`[pack] 正在打包 ${APP_NAME} v${pkg.version}（Electron ${electronVersion}，${PLATFORM}-${ARCH}）...`);
  const outPaths = await packager(options);
  const outDir = outPaths[0];

  console.log(`[pack] 完成: ${outDir}`);

  if (wantZip) {
    fs.mkdirSync(path.join(root, 'release'), { recursive: true });
    const zipPath = path.join(root, 'release', `BianQianTiao-v${pkg.version}-win-x64.zip`);
    console.log('[release] 正在压缩，约 250 MB，请稍候...');
    zipDirectory(outDir, zipPath);
    const mb = (fs.statSync(zipPath).size / 1024 / 1024).toFixed(1);
    console.log(`[release] 完成: ${zipPath} (${mb} MB)`);
  }
}

main().catch((err) => {
  console.error('[pack] 打包失败:', err && err.message ? err.message : err);
  process.exitCode = 1;
});
