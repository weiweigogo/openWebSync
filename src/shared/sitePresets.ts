import type { SiteConfig } from './ipc'

/**
 * 内置站点预设（纯数据，主进程与渲染进程共用）。
 *
 * 注意：这些站点的页面结构可能随版本更新变化，预设选择器仅作初始提示。
 * 注入脚本内置「通用输入框检测」作为兜底（见 main/injector.ts），
 * 用户也可以在界面里为任意站点自定义选择器（存储在渲染进程 localStorage）。
 */
export interface SitePreset {
  /** URL 包含该字符串即匹配 */
  match: string
  name: string
  config: SiteConfig
}

export const BUILTIN_PRESETS: SitePreset[] = [
  {
    match: 'tongyi.com',
    name: '通义千问',
    config: {
      inputSelectors: ['textarea', '[contenteditable="true"]', '[role="textbox"]'],
      sendByEnter: true,
      // 该站编辑器忽略合成事件（isTrusted=false），需用可信键盘输入
      sendMode: 'keyboard'
    }
  },
  {
    match: 'qianwen.com',
    name: '千问',
    config: {
      inputSelectors: ['textarea', '[contenteditable="true"]', '[role="textbox"]'],
      sendByEnter: true,
      // 该站编辑器忽略合成事件（isTrusted=false），需用可信键盘输入
      sendMode: 'keyboard'
    }
  },
  {
    match: 'chatgpt.com',
    name: 'ChatGPT',
    config: {
      inputSelectors: ['#prompt-textarea', 'textarea', '[contenteditable="true"]', '[role="textbox"]'],
      sendByEnter: true
    }
  },
  {
    match: 'doubao.com',
    name: '豆包',
    config: {
      inputSelectors: ['textarea', '[contenteditable="true"]', '[role="textbox"]'],
      sendByEnter: true
    }
  }
]

/** 兜底默认配置：完全依赖通用检测 + Enter 发送 */
export const DEFAULT_CONFIG: SiteConfig = {
  inputSelectors: [],
  sendByEnter: true
}

/** 按 URL 匹配预设配置，未命中则返回默认兜底配置 */
export function matchSiteConfig(url: string): SiteConfig {
  const preset = BUILTIN_PRESETS.find((p) => url.includes(p.match))
  return preset ? { ...preset.config } : { ...DEFAULT_CONFIG }
}
