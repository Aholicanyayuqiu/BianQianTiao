# 便签条 · 二次元风格便签

一个可自定义背景的、方便的二次元风格便签软件。提供**纯网页版**（双击 `index.html` 即用）与 **Electron 桌面版**（Windows，可打包为独立应用）。
不联网、不需要账号，所有内容只保存在你自己的电脑上。

> 🌱 **便签条是我的第一个开源项目**，也是我用心完成的第一个完整作品。它还有很多不完美的地方，但我会一直继续完善下去。谢谢每一位愿意点进来看看、提建议、点 Star 的朋友！

![便签条主界面：马卡龙便签、文件夹树和黄昏樱花壁纸](docs/screenshots/main.png)

| 信纸模式 | 背景设置 |
| --- | --- |
| ![信纸模式：网格信纸连续书写](docs/screenshots/letter.png) | ![背景设置：壁纸库、模糊与遮罩](docs/screenshots/background.png) |

> 截图来自真实桌面版；图中的黄昏樱花壁纸是专为文档绘制的原创示例，软件本身不内置任何壁纸素材。

## ✨ 功能特性

- **自由便签**：可拖拽到任意位置、点击直接编辑文字、6 种马卡龙色随心切换
- **信纸模式**：整页网格分格，像在信纸上一样连续书写，适合长文记录
- **自定义背景**：5 种预设马卡龙色一键切换，支持上传多张壁纸并随时切换
- **桌面版壁纸库**：多张壁纸不塞 localStorage，直接存到本机用户目录，突破 5MB 限制
- **拖拽上传**：直接把图片拖进窗口即可设为壁纸
- **画面调节**：背景模糊、明暗遮罩、填充/适应/平铺三种铺法
- **动态粒子**：樱花飘落 / 星星闪烁，把氛围感拉满（也可关闭）
- **文件夹管理**：左侧层级目录树，逐级展开收起，分类管理不同主题的便签
- **桌面小纸条（桌面版）**：点击便签右上角的 📌，或直接把便签拖出窗口，它就变成一张贴在桌面上的置顶小纸条。小纸条可拖动、缩放、单独换色、取消置顶；拖回主窗口或点「收回」即可收进软件，下次启动会自动恢复到原来的位置。托盘右键菜单里可以单独显示 / 隐藏 / 收回每一张小纸条
- **系统托盘常驻**：关闭窗口后回到托盘，双击托盘图标随时唤醒；支持开机自启
- **自动保存**：网页版存浏览器 `localStorage`，桌面版存本机用户目录，关掉再开数据都在

## 🚀 快速开始

### 方式一：下载即用（Windows 桌面版）

前往 [Releases](../../releases) 页面下载 `BianQianTiao-v1.0.0-win-x64.zip`，解压后双击其中的 `便签条.exe` 即可，不需要安装 Node.js。

> 这是个人项目，暂未购买 Windows 代码签名证书，首次运行 SmartScreen 可能提示"已保护你的电脑"，点「更多信息 → 仍要运行」即可。

### 方式二：网页版

直接用浏览器打开 `index.html` 即可使用。

如果想用本地服务器运行（推荐，避免个别浏览器对 `file://` 的限制）：

```bash
python -m http.server 8765
# 然后访问 http://localhost:8765
```

### 方式三：从源码运行桌面版

需要 Node.js 18+ 和 Windows 10/11 x64。

```bash
npm install      # 安装 electron 与 electron-packager
npm start        # 启动桌面应用（开发预览）
```

> 若 npm 下载 Electron 较慢，可先设置国内镜像再安装：
>
> ```powershell
> $env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
> npm install
> ```

## 📦 打包与发布

```bash
npm run pack      # 生成 dist/便签条-win32-x64/便签条.exe（免安装便携版目录）
npm run release   # 在上一步基础上压缩出 release/BianQianTiao-v1.0.0-win-x64.zip
```

- 打包脚本是 `tools/pack.js`，全部用 Node 写成，不依赖 shell 环境变量语法，在 Windows 的 PowerShell、cmd、Git Bash 下都能直接跑。
- 脚本会优先使用本机 Electron 下载缓存（`%LOCALAPPDATA%\electron\Cache`）里的 `electron-v30.5.1-win32-x64.zip`，离线也能打包；找不到缓存时自动从 npmmirror 镜像下载。
- `release/` 与 `dist/` 已在 `.gitignore` 中排除，不会进入版本库。**发版时把 `release/` 里的 zip 上传到 GitHub Releases 即可。**

## 💾 数据存在哪里

- **网页版**：笔记、文件夹和设置存在浏览器的 `localStorage`（键名 `bianqiantiao-v1`）。壁纸以压缩后的 base64 形式一并存在其中，受浏览器约 5MB 的容量限制，因此上传多张壁纸时请用桌面版。
- **桌面版**：笔记与设置存在 Electron 用户目录的 `localStorage` 中，Windows 下位于 `%APPDATA%\便签条\Local Storage`；壁纸图片文件单独存在 `%APPDATA%\便签条\wallpapers\`。
- 目前没有云同步，也暂无导出/导入功能（在下面的可扩展方向里）。**清除应用数据或重装系统前请自行备份上述目录。**

## ⌨️ 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl + N` | 新建便签（便签模式下） |

## 🛠 技术栈

- **网页版**：纯 HTML / CSS / JavaScript，零依赖、零构建步骤
- **Canvas**：粒子动画
- **localStorage**：数据持久化
- **桌面版**：Electron 30（`contextIsolation` 开启、`nodeIntegration` 关闭，主窗口与小纸条各自使用独立的 preload 脚本）、electron-packager

## 📁 项目结构

```
便签条/
├── index.html          # 主界面（网页版 / 桌面版共用的单文件应用）
├── note.html           # 桌面小纸条窗口页面
├── main.js             # Electron 主进程（窗口、托盘、协议、小纸条、壁纸文件存储）
├── preload.js          # 主窗口预加载脚本（暴露桌面 API）
├── note-preload.js     # 小纸条预加载脚本（权限最小化）
├── package.json        # 桌面版依赖与脚本
├── assets/             # 应用图标（PNG + ICO + 托盘图标）
├── tools/
│   ├── make-icon.js    # 图标生成脚本（Node 内置模块，无依赖）
│   └── pack.js         # Windows 打包 / 压缩发布脚本（纯 Node）
├── docs/screenshots/   # README 截图
├── LICENSE             # MIT 许可证
└── README.md
```

## 🎨 设计风格

- 马卡龙色调（粉、紫、薄荷、蜜橘、天蓝、珊瑚）
- 半透明毛玻璃质感
- 便签微微倾斜，模拟真实手贴纸条
- 柔和圆角、轻量动画
- 桌面版无边框窗口，自带二次元风格的最小化 / 最大化 / 关闭按钮

## 🧭 平台说明

目前仅面向 **Windows** 开发与验证（托盘、开机自启、打包目标均为 Windows x64）。macOS / Linux 上网页版可正常使用，桌面版未做测试，欢迎尝试并反馈。

## 📝 可扩展方向

- 导出 / 导入便签数据为 JSON（或导出为图片）与自动备份
- 便签提醒 / 待办功能
- 更多二次元主题、字体与装饰元素
- 更多键盘操作与无障碍支持

## 🤝 参与贡献

欢迎提 Issue 反馈 bug 或想法，也欢迎 Pull Request。提交前请尽量在本地运行 `npm start` 验证改动，并在说明里写清楚改了什么、怎么验证的。

## 📄 许可证

本项目基于 [MIT License](LICENSE) 开源，© 2026 Cheng。

## 🙏 致谢

- 感谢 **腾讯混元大模型** 在本项目开发过程中提供的编程辅助。
- 感谢 **DeepSeek Harness**（AI 编程助手）在开源发布准备阶段提供的帮助：代码评审、README 与截图、MIT 许可证、打包脚本及发布流程。

**谢谢大家关注我的第一个项目！** 之后我还会继续完善它，欢迎提 Issue、给建议，也欢迎点个 Star。我们下一个版本见。
