import type { SiteConfigOverride } from '../../shared/ipc'

/** 用户自定义站点配置的 localStorage 存取（按主机名） */

const PREFIX = 'ows-site-config:'

export function loadCustomConfig(hostname: string): SiteConfigOverride | null {
  try {
    const raw = localStorage.getItem(PREFIX + hostname)
    if (!raw) return null
    return JSON.parse(raw) as SiteConfigOverride
  } catch {
    return null
  }
}

export function saveCustomConfig(hostname: string, config: SiteConfigOverride): void {
  try {
    localStorage.setItem(PREFIX + hostname, JSON.stringify(config))
  } catch (err) {
    console.error('保存站点配置失败:', err)
  }
}

export function clearCustomConfig(hostname: string): void {
  localStorage.removeItem(PREFIX + hostname)
}

export function safeHostname(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}
