[English](README.md) | [日本語](README.ja.md) | 简体中文 | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md)

<div align="center">

# Bilibili Downloader GUI

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(searched)_zh.png">
  <img src="./public/app-image(searched)_zh_light.png" alt="App Image">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(url)_zh.png">
  <img src="./public/app-image(url)_zh_light.png" alt="App Image (Fetch by URL)">
</picture>

<img src="./public/app-image(themes)_zh.webp" alt="App Image (Theme Presets)">

<img src="./public/app-demo_en.webp" alt="App Demo">

[![Windows](https://img.shields.io/badge/Windows-Supported-0078D6?style=flat&logo=data:image/svg%2bxml;base64,PHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+V2luZG93cyAxMTwvdGl0bGU+PHBhdGggZmlsbD0iIzAwQTRFRiIgZD0iTTAsMEgxMS4zNzdWMTEuMzcySDBaTTEyLjYyMywwSDI0VjExLjM3MkgxMi42MjNaTTAsMTIuNjIzSDExLjM3N1YyNEgwWm0xMi42MjMsMEgyNFYyNEgxMi42MjMiLz48L3N2Zz4=)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe)
[![macOS](https://img.shields.io/badge/macOS-Supported-000000?style=flat&logo=apple&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)
[![Linux](https://img.shields.io/badge/Linux-Community_Supported-FCC624?style=flat&logo=linux&logoColor=black)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)
[![Downloads](https://img.shields.io/github/downloads/j4rviscmd/bilibili-downloader-gui/total?style=flat&color=blue&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)<br/>
[![Latest Release](https://img.shields.io/github/v/release/j4rviscmd/bilibili-downloader-gui?style=flat&color=green&label=Latest&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest)
[![Last Commit](https://img.shields.io/github/last-commit/j4rviscmd/bilibili-downloader-gui/main?style=flat&color=1F6FEB&label=Last%20Update&logo=git&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/commits/main)
[![CI](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/ci.yml?style=flat&label=CI&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/ci.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/codeql.yml?style=flat&label=CodeQL&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/codeql.yml)
[![CodeRabbit](https://img.shields.io/badge/CodeRabbit-AI%20Code%20Review-FF5700?logo=coderabbit&logoColor=white)](https://coderabbit.ai)
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/j4rviscmd/bilibili-downloader-gui?style=flat&label=OpenSSF%20Scorecard)](https://scorecard.dev/viewer/?uri=github.com/j4rviscmd/bilibili-downloader-gui)
[![Codecov](https://img.shields.io/codecov/c/github/j4rviscmd/bilibili-downloader-gui?style=flat&label=Codecov&logo=codecov&logoColor=white)](https://codecov.io/gh/j4rviscmd/bilibili-downloader-gui)
[![License](https://img.shields.io/badge/License-MIT-018FF5?style=flat&logo=opensourceinitiative&logoColor=white)](LICENSE)

## Windows、macOS 和 Linux Bilibili 视频下载器

无广告，无追踪。100% 免费。

**官网:** [bilibili视频下载器](https://j4rviscmd.github.io/bilibili-downloader-gui/zh/) · [下载指南](https://j4rviscmd.github.io/bilibili-downloader-gui/zh/guides/how-to-download/)

</div>

## 安装

### 方式 A：安装器（推荐）

| 平台                      | 下载                                                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **macOS (Apple Silicon)** | [bilibili-downloader-gui_macOS_arm64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)             |
| **macOS (Intel)**         | [bilibili-downloader-gui_macOS_x64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_x64.dmg)                 |
| **Windows**               | [bilibili-downloader-gui_Windows_x64-setup.exe](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe) |
| **Linux (deb)**           | [bilibili-downloader-gui_Linux_x64.deb](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)                 |
| **Linux (AppImage)**      | [bilibili-downloader-gui_Linux_x64.AppImage](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.AppImage)       |

> [!NOTE]
> macOS 构建使用自签名证书进行代码签名（未经 Apple 公证）。首次启动时，请前往 **系统设置 > 隐私与安全性** 并点击 **仍要打开**。或者运行：
>
> ```bash
> xattr -dr com.apple.quarantine "/Applications/bilibili-downloader-gui.app"
> ```

> [!NOTE]
> 自 v1.62.0 起，Linux 版本在 Ubuntu 24.04 上编译，需要 glibc 2.39 或更高版本（Debian 13+、Ubuntu 24.04+）。
> 在 Ubuntu 22.04、Debian 12 等较旧的发行版上，v1.62.0 及之后的版本会因 `GLIBC_2.39 not found`
> 错误无法启动——请勿在这些系统上更新应用。

> [!NOTE]
> Linux 版由社区支持：维护者没有 Linux 环境，发布版本仅由 CI 构建，未经实际测试。
> 如果你遇到 Linux 特有的问题，请自行调查、在本机验证修复，并提交拉取请求。

Windows 安装器支持选择安装语言。应用首次启动时，会在安装 FFmpeg 前让你选择默认语言，
并按系统/浏览器语言预选；之后可在设置中修改。

### 方式 B：便携 ZIP 版（仅 Windows）

Release 页面还提供两个 Windows x64 ZIP 便携版：

- `Windows_x64-light.zip`：轻量版，首次启动时下载 FFmpeg。
- `Windows_x64-with-ffmpeg.zip`：内置 FFmpeg 及其许可证、构建说明和源码链接，安装 FFmpeg 无需联网。

请完整解压后运行。两种版本都需要 Microsoft Edge WebView2 Runtime，设置保存在应用数据目录。
内置 FFmpeg 会复制到配置的库目录，之后更新应用仍可继续使用。

> [!WARNING]
> ZIP 版本不会自动更新，请定期查看
> [Release 页面](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)
> 并手动更新。

<!-- China-only note: the paragraph below is intentionally absent from
     README.md and other language READMEs — keep it when syncing translations. -->

在线安装会用 5 秒超时检测主下载地址，主源不可达或安装失败时自动切换到
[npmmirror 国内镜像](https://registry.npmmirror.com/binary.html?path=ffmpeg-static/)，由国内 CDN 直接提供文件。
GitHub 主源和国内镜像使用同一份固定的 `ffmpeg-static` b6.1.1 构建，并按本机系统和架构选择文件。
所有下载都先按 `src-tauri/ffmpeg-binaries.json` 中上游公布的 SHA-256 校验，再解压并执行 AAC 编码验证。

## 功能特性

### 下载

- **高品质视频下载** - 可选择 8K/4K/1080p/720p/HDR10/杜比视界 等任意画质
- **番剧（动画/剧集）支持** - 除了普通视频，还可下载动画和剧集各集
- **多部分视频批量保存** - 自动下载课程、番剧等所有部分
- **高速稳定下载** - CDN 自动切换，网络错误时自动重试
- **下载队列** - 下载进行中也可继续搜索和追加；下载页最多4个分P并行消化，底部进度条显示总览
- **速度限制** - 限制下载传输速率，对进行中的下载立即生效
- **字幕嵌入** - 软/硬字幕选择，多语言及 AI 字幕支持，还可配置默认字幕模式与硬字幕优先语言
- **弹幕烧录** - 将视频弹幕烧录进保存的视频。可按分P选择，也支持批量设置与默认设置
- **元数据嵌入** - 将标题、UP主和封面写入下载的MP4文件，让播放器可以显示它们，并可按项目分别开关
- **高解析度音频** - 支持 Dolby Atmos 和 Hi-Res Lossless

### 本地 MP4 工具

- **剪辑** - 指定开始/结束时间裁切本地 MP4（无损流复制或重新编码）
- **合并** - 将多个 MP4 文件合并为一个（编码不一致时自动重新编码）
- **音频提取** - 从本地 MP4 提取音频为 MP3/M4A，可选比特率
- **GIF / WebM 生成** - 从本地 MP4 片段生成 GIF 动画（256 色）或无声 WebM，可选宽度和帧率
- **去除logo水印** - 在截取的画面帧上框选一个或多个区域，擦除本地 MP4 中固定位置的 logo 水印（支持撤销/重做；视频会重新编码）
- **旋转** - 将本地 MP4 旋转 90/180/270 度（快速元数据方式或精确重新编码）
- **分辨率转换** - 将本地 MP4 缩小到预设或自定义高度（宽度按画面比例自动计算；视频重新编码，音频原样复制）

### Bilibili 集成

- **收藏夹** - 浏览并下载 Bilibili 收藏夹中的视频，并支持在应用内添加或移除收藏；可多选后一次性加入下载队列
- **合集与系列** - 粘贴合集或系列链接即可列出其中的视频；可按视频或分P选择，并统一设置画质、字幕和保存位置后一次性加入下载队列
- **UP主投稿** - 粘贴UP主空间链接（`https://space.bilibili.com/{mid}`）即可列出其投稿视频；滚动可加载更多，选中的视频可一次性加入下载队列
- **观看历史** - 直接从 Bilibili 观看历史中下载；可多选后一次性加入下载队列
- **视频搜索** - 在应用内按关键词搜索 Bilibili 视频（无需登录），支持排序/时长/分区筛选，直达下载设置
- **热门视频** - 浏览热门视频与个性化的“为你推荐”
- **字幕导出** - 无需下载视频，即可将字幕按语言保存为 SRT 文件；AI 字幕需要登录哔哩哔哩
- **应用内预览** - 从搜索缩略图播放视频，下载前先确认内容
- **短链接自动展开** - b23.tv 短链接自动展开为完整视频地址

### 易用性

- **6语言界面** - 英语 / 日语 / 法语 / 西班牙语 / 中文 / 韩语
- **一键安装** - FFmpeg 自动安装（含功能验证），无需手动配置
- **自动更新** - 内置带签名验证的更新器和发布说明
- **历史搜索与导出** - 支持将下载历史导出为 JSON/CSV
- **主题** - 亮色/暗色主题、44种主题预设（含tweakcn主题）、可调字体大小和UI字体的Google Fonts选择
- **Toast 位置** - 选择应用内 Toast 的显示位置（上/下 × 左/中/右）；可在 设置 → 通知 中用测试按钮试用
- **系统通知** - 窗口未聚焦时，下载完成或失败会收到系统通知；点击通知可将窗口带回前台（在 设置 → 通知 中开关）
- **启动页面** - 选择应用启动时打开的页面
- **页面可见性** - 在侧边栏隐藏不用的页面；隐藏的页面不会挂载，节省内存（核心下载页面固定不可隐藏）
- **关闭到托盘** - 关闭窗口时隐藏到托盘，下载继续进行；从托盘菜单恢复（在 设置 → 通用 中开关）

### 认证方式

- **Firefox Cookie 自动检测** - 检测 Firefox 浏览器的 Cookie，无需手动登录即可下载高清视频
- **二维码登录** - 在应用内扫描二维码即可登录
- **手动 Cookie 粘贴** - 粘贴从浏览器 DevTools 复制的 `Cookie` 请求头，像二维码会话一样验证并保存
  - Cookie、二维码与手动登录可随时切换

### 隐私与安全

- **安全的凭证管理** - 二维码登录的凭证使用AES-256-GCM加密并本地存储。通过Argon2id密钥派生实现机器特定的保护。
- **本地存储** - 下载的视频仅保存在您的电脑上
- **无追踪** - 使用 Bilibili API、GitHub 更新服务和 FFmpeg 安装下载源，无遥测

## 贡献

欢迎 Issue 和 PR。

也欢迎翻译贡献 — 开发环境设置和指南请参阅 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 致谢

- Tauri 团队和社区
- shadcn/ui、Radix UI、sonner 等开源项目

## 许可证

> [!WARNING]
> 本应用仅供个人和教育使用。请遵守服务条款和版权法。<br/>
> 未经版权所有者许可，请勿下载或重新分发内容。<br/>
> 作者不对因使用本软件而产生的任何问题承担责任。

MIT License — 详情请参阅 [LICENSE](./LICENSE)。
