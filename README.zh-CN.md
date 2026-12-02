# Windows Desktop Bridge

[English README](./README.md)

一个面向 Windows 的开源 **Antigravity 插件 + 零运行依赖 MCP App**，专门解决 AI 编程助手在 Windows 桌面上的 4 个高频痛点：

1. **内联可点击卡片，拒绝无故自动弹窗**：通过标准 MCP Apps（SEP-1865）在对话中直接渲染自适应浅色/深色主题的交互卡片，**点哪项开哪项**，不再一口气弹出一堆窗口打断节奏。
2. **本地网页直接进真实浏览器**：自动识别本机 Chrome / Edge / Brave / Firefox，点卡片即可把生成的本地 `.html` 报告、离线预览页或 `http://127.0.0.1:...` 在浏览器打开，不再误用代码编辑器看源码。
3. **修复 Windows 资源管理器带空格/中文路径 `/select` 失效坑**：采用 Windows 原生参数透传，无论路径含空格、短横线还是中文，点击「定位文件」都能精准高亮目标文件，不再退回「文档」目录。
4. **告别 Windows UAC 安装器后台挂死**：替代容易在非交互终端卡死的 `winget install`，内置 30 秒无字节断流看门狗 + SHA-256 哈希校验，下载完直接输出一张「定位安装包」卡片，方便你双击安全通过 UAC。

## 零依赖运行

终端用户**只需要本机有 Node.js（>= 18.17）**，无需运行 `npm install`（内联卡片页面 `ui/cards.html` 已预打包为单文件）。

## 快速安装（Windows）

```powershell
git clone https://github.com/SimoChen00/win-desktop-bridge.git
cd win-desktop-bridge
.\install.ps1
```

插件会安装到 `~/.gemini/config/plugins/win-desktop-bridge/`，Antigravity 自动发现生效，随时可在 **Customizations → Plugins** 中一键开关。

卸载：

```powershell
.\uninstall.ps1
```

## 内置工具

| 工具 | 作用 |
| --- | --- |
| `present_desktop_cards` | 在聊天中渲染一张可点击的内联卡片（支持网页、本地预览 URL、音视频/文档、文件夹与安装包；自动适配深浅色主题与中英文界面）。 |
| `open_in_browser` | 直接用本机真实浏览器打开本地 HTML/SVG 或 `http(s)://` 链接。 |
| `reveal_in_explorer` | 在 Windows 资源管理器中精准高亮文件（`/select`）或打开文件夹。 |
| `open_with_default_app` | 用系统默认程序或自定义关联程序打开非可执行文件；默认拦截 `.exe` / `.msi` / `.ps1` / `.bat` 等危险后缀。 |
| `download_installer` | 支持通过 `winget_id`（`winget download`，原生兼容系统代理、官方哈希校验、不弹 UAC）或 `https://` 直链（30 秒断流看门狗 + `curl.exe` 代理兜底 + SHA-256 校验）下载官方安装包，输出带「一键安装」按钮的内联卡片。 |
| `launch_verified_installer` | **仅卡片前端可见（`visibility: ["app"]`）**——AI 模型不可见也不可调用；仅在你亲自点击经过 SHA-256 校验的安装包卡片「一键安装」按钮时，通过 Windows 桌面壳层拉起标准安装向导与 UAC 确认框。 |

## 可选：为无默认关联的扩展名配置自定义程序

如果某些专业工程文件（例如 `.dawproject`）在 Windows 上没有默认双击关联，可参考 `config/custom-apps.example.json`，在 `~/.gemini/config/plugins/win-desktop-bridge/config/custom-apps.json` 写入本地路径映射（该文件默认被 Git 忽略）：

```json
{
  ".dawproject": [
    "C:\\Program Files\\Fender\\Studio Pro 8\\Studio Pro.exe"
  ]
}
```

## 安全边界

- 纯本地 stdio MCP 服务，无遥测、无云端上报（仅在显式调用 `download_installer` 时访问指定 `https://` 地址）。
- `open_with_default_app` 显式拒绝直接运行 `.exe`、`.msi`、`.bat`、`.cmd`、`.ps1` 等可执行/脚本文件。
- `download_installer` 仅允许 `https://`，断流超时自动中止，SHA-256 不一致时自动删除残缺文件。

## 本地开发与测试

```powershell
npm test           # 运行零依赖 node:test 协议与安全边界测试
npm install        # 仅修改 ui-src/app.mjs 时需要
npm run build      # 使用 esbuild 重新打包单文件 ui/cards.html
.\install.ps1      # 同步安装到 ~/.gemini/config/plugins/win-desktop-bridge
```

## 开源协议

[MIT](./LICENSE)
