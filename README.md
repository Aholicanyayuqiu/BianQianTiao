# 便签条 · 二次元风格便签

一个可自定义背景的、方便的二次元风格便签软件。提供**纯网页版**（双击 `index.html` 即用）与 **Electron 桌面版**（可打包为独立 `.exe`）。

## ✨ 功能特性

- **自由便签**：可拖拽到任意位置、点击直接编辑文字、6 种马卡龙色随心切换
- **信纸模式**：整页网格分格，像在信纸上一样连续书写，适合长文记录
- **自定义背景**：5 种预设马卡龙色一键切换，支持上传多张二次元壁纸并随时切换
- **桌面版壁纸库**：多张壁纸不塞 localStorage，直接存到本机用户目录，突破 5MB 限制
- **拖拽上传**：直接把图片拖进窗口即可设为壁纸
- **画面调节**：背景模糊、明暗遮罩、填充/适应/平铺三种铺法
- **动态粒子**：樱花飘落 / 星星闪烁，把氛围感拉满（也可关闭）
- **文件夹管理**：左侧层级目录树，逐级展开收起，分类管理不同主题的便签
- **系统托盘常驻**：关闭窗口后回到托盘，双击托盘图标随时唤醒；支持开机自启
- **自动保存**：网页版存浏览器 `localStorage`，桌面版存本机，关掉再开数据都在

## 🚀 使用方法

直接用浏览器打开 `index.html` 即可使用。

如果想用本地服务器运行（推荐，避免个别浏览器对 `file://` 的限制）：

```bash
python -m http.server 8765
# 然后访问 http://localhost:8765
```

## 🖥 桌面版（Electron）

桌面版把网页版整体封装为原生窗口应用，数据保存在本机用户目录，关掉再开数据依然在。

**从源码运行：**

```bash
npm install      # 安装 electron 与 electron-packager
npm start        # 启动桌面应用（开发预览）
```

> 若 npm 下载 Electron 较慢，可走国内镜像：
> `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install`

**打包为 Windows 独立应用：**

由于本机 GitHub 直连超时，打包时必须用国内镜像并指向已下载的 Electron 二进制：

```bash
# PowerShell
$env:ELECTRON_OVERRIDE_DIST_PATH = "$PWD\node_modules\electron\dist"
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
npm run pack

# Git Bash
ELECTRON_OVERRIDE_DIST_PATH="$PWD/node_modules/electron/dist" \
ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/" \
npm run pack
```

打包完成后，在 `dist/便签条-win32-x64/` 目录下会生成 `便签条.exe`，双击即可使用。
（`node_modules/`、`dist/` 已在 `.gitignore` 中排除，不会进入版本库。）

## ⌨️ 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl + N` | 新建便签 |

## 🛠 技术栈

- 纯 **HTML / CSS / JavaScript**，零依赖、零构建步骤
- **Canvas** 实现粒子动画
- **localStorage** 实现数据持久化

## 📁 项目结构

```
便签条/
├── index.html    # 主程序（单文件应用，网页版 / 桌面版共用）
├── main.js       # Electron 主进程（窗口、托盘、协议、壁纸文件存储）
├── preload.js    # Electron 预加载脚本（暴露桌面 API）
├── package.json  # 桌面版依赖与打包脚本
├── assets/       # 应用图标（PNG + ICO + 托盘图标）
├── tools/        # 图标生成脚本（Node 内置模块，无依赖）
├── README.md     # 项目说明
└── .gitignore
```

## 🎨 设计风格

- 马卡龙色调（粉、紫、薄荷、蜜橘、天蓝、珊瑚）
- 半透明毛玻璃质感
- 便签微微倾斜，模拟真实手贴纸条
- 柔和圆角、轻量动画
- 桌面版无边框窗口，自带 二次元 风格的最小化 / 最大化 / 关闭按钮

## 📝 可扩展方向

- 导出 / 导入便签数据为 JSON 或图片
- 便签提醒 / 待办功能
- 更多二次元主题、字体与装饰元素

---

Made with ♡ for 二次元 lovers.
