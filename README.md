# OpenWebSync

> 一个基于 Electron 的多窗口网页工具，可以在同一桌面窗口中并排展示多个网页（主要是 AI 对话站点），并向所有窗口同时广播发送同一条消息。

![演示](演示.gif)

---

## 功能特性

- **多窗口网格布局** — 在单个 Electron 窗口内以 CSS Grid 并排展示多个浏览器视图，支持拖拽排序。
- **广播发送** — 在底部工具栏输入一条消息，一键发送到所有打开的窗口。
- **单窗口覆盖** — 每个窗口可设置独立消息，覆盖广播内容。
- **双重发送机制** — 默认通过 `executeJavaScript` 注入脚本写入输入框并触发发送；当站点拒绝合成事件时，自动回退到键盘模拟（`insertText` + `sendInputEvent`），生成 `isTrusted=true` 的可信输入。
- **站点预设** — 内置通义千问、千问、ChatGPT、豆包等站点配置，可自定义输入框选择器、发送按钮选择器及发送方式。
- **视图管理** — 创建、销毁、显示/隐藏、刷新、前进/后退、单窗口缩放。
- **快捷标签** — 预配置常用站点的一键添加按钮，支持自定义。
- **发送历史** — 保留最近 50 条发送记录，点击即可回填。
- **登录态共享** — 所有视图使用同一 Electron `partition`，共享 Cookie/会话，一处登录处处生效。

## 技术栈

| 层级 | 技术 |
|---|---|
| 桌面框架 | Electron 44 |
| 构建工具 | electron-vite 5 + Vite 7 |
| 前端框架 | React 19 |
| 状态管理 | Zustand 5 |
| 开发语言 | TypeScript 7 |
| 进程通信 | contextBridge（安全隔离）+ ipcMain/ipcRenderer |
| 网页嵌入 | WebContentsView（共享 partition）|

## 快速开始

### 环境要求

- Node.js >= 18
- npm >= 9

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

启动 Vite 热更新开发服务器与 Electron 主进程，修改代码后自动刷新。

### 生产构建

```bash
npm run build
```

编译产物输出至 `out/` 目录。

### 类型检查

```bash
npm run typecheck
```

## 项目结构

```
openWebSync/
├── src/
│   ├── main/                  # Electron 主进程
│   │   ├── index.ts           # 窗口创建与 IPC 处理器注册
│   │   ├── injector.ts        # 消息注入与键盘模拟发送核心逻辑
│   │   └── viewManager.ts     # WebContentsView 生命周期与布局管理
│   ├── preload/
│   │   └── index.ts           # contextBridge 安全 API 桥接
│   ├── renderer/              # React 渲染进程
│   │   └── src/
│   │       ├── App.tsx        # 应用根组件
│   │       ├── main.tsx       # React 入口
│   │       ├── store.ts       # Zustand 全局状态
│   │       ├── siteConfigStore.ts
│   │       ├── tabConfigStore.ts
│   │       └── components/
│   │           ├── WindowGrid.tsx       # 网格布局容器
│   │           ├── Toolbar.tsx          # 底部广播工具栏
│   │           ├── ViewCard.tsx        # 单窗口卡片组件
│   │           ├── SiteSettingsModal.tsx  # 站点设置弹窗
│   │           ├── TabSettingsModal.tsx    # 快捷标签设置弹窗
│   │           └── SentHistoryPanel.tsx    # 发送历史面板
│   └── shared/
│       ├── ipc.ts             # IPC 通道常量与类型定义
│       └── sitePresets.ts     # 内置站点预设配置
├── electron.vite.config.ts    # electron-vite 构建配置
├── tsconfig.json
├── package.json
└── 演示.gif
```

## 工作原理

### 消息发送流程

1. 用户在工具栏输入消息并点击发送。
2. 主进程遍历所有视图，根据 URL 匹配站点预设，合并用户自定义配置。
3. 默认通过 `executeJavaScript` 执行注入脚本：定位输入框 → 写入文本 → 验证写入 → 触发发送按钮或回车。
4. 如果写入验证失败（站点拒绝合成事件），自动回退到键盘模拟模式：`wc.insertText()` 写入文本 + `wc.sendInputEvent()` 发送回车，生成可信输入事件。
5. 键盘模式通过 Promise 队列串行化，避免多窗口焦点冲突。

### 站点预设

| 站点 | 域名 | 默认发送方式 |
|---|---|---|
| 通义千问 | tongyi.com | 键盘模拟 |
| 千问 | qianwen.com | 键盘模拟 |
| ChatGPT | chatgpt.com | JS 注入 |
| 豆包 | doubao.com | JS 注入 |
| 其他站点 | — | 通用检测 + 回车键 |

站点预设可在应用内的站点设置弹窗中自定义，配置按域名存储在 localStorage 中。

## License

MIT
