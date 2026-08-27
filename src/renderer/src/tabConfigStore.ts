/** 快捷标签（底部工具栏「添加窗口」按钮）的 localStorage 存取 */

/** 一个快捷标签：显示名称 + 打开地址 */
export interface TabConfig {
  name: string
  url: string
}

const KEY = 'ows-quick-tabs'

/** 默认标签列表 */
export const DEFAULT_TABS: TabConfig[] = [
  { name: '通义千问', url: 'https://tongyi.com' },
  { name: '豆包', url: 'https://www.doubao.com' },
  { name: 'GPT', url: 'https://chatgpt.com' }
]

function isValidTab(t: unknown): t is TabConfig {
  if (typeof t !== 'object' || t === null) return false
  const { name, url } = t as Record<string, unknown>
  return typeof name === 'string' && typeof url === 'string'
}

/** 读取标签列表；无存储或数据非法时返回默认列表 */
export function loadTabs(): TabConfig[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return [...DEFAULT_TABS]
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed) && parsed.every(isValidTab)) {
      return parsed.map((t) => ({ name: t.name, url: t.url }))
    }
    return [...DEFAULT_TABS]
  } catch {
    return [...DEFAULT_TABS]
  }
}

/** 保存标签列表（过滤掉名称与地址均为空的行） */
export function saveTabs(tabs: TabConfig[]): void {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify(tabs.filter((t) => t.name.trim() || t.url.trim()))
    )
  } catch (err) {
    console.error('保存标签配置失败:', err)
  }
}

/** 恢复默认标签 */
export function resetTabs(): TabConfig[] {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 忽略 */
  }
  return [...DEFAULT_TABS]
}
