import { useState } from 'react'
import { useAppStore } from '../store'
import { loadCustomConfig, safeHostname } from '../siteConfigStore'
import { loadTabs } from '../tabConfigStore'
import type { TabConfig } from '../tabConfigStore'
import { TabSettingsModal } from './TabSettingsModal'
import { SentHistoryPanel } from './SentHistoryPanel'

/**
 * 底部工具栏：
 * - 快捷标签（可配置名称与地址）/ 自定义 URL 添加
 * - 广播输入框 + 发送到全部窗口（位于页面最底部）
 */
export function Toolbar() {
  const entries = useAppStore((s) => s.entries)
  const states = useAppStore((s) => s.states)
  const broadcastText = useAppStore((s) => s.broadcastText)
  const setBroadcastText = useAppStore((s) => s.setBroadcastText)
  const setSendStatus = useAppStore((s) => s.setSendStatus)
  const addView = useAppStore((s) => s.addView)
  const tabsModalOpen = useAppStore((s) => s.tabsModalOpen)
  const setTabsModalOpen = useAppStore((s) => s.setTabsModalOpen)
  const historyOpen = useAppStore((s) => s.historyOpen)
  const setHistoryOpen = useAppStore((s) => s.setHistoryOpen)
  const pushSentHistory = useAppStore((s) => s.pushSentHistory)

  const [urlInput, setUrlInput] = useState('')
  const [sending, setSending] = useState(false)
  const [tabs, setTabs] = useState<TabConfig[]>(loadTabs)

  /** 广播发送：每个窗口优先用自己的独立内容，否则用广播内容 */
  const sendAll = async (): Promise<void> => {
    if (sending) return
    const targets = entries
      .map((e) => ({ id: e.id, text: (e.overrideText.trim() || broadcastText).trim() }))
      .filter((t) => t.text.length > 0)
    if (targets.length === 0) return

    setSending(true)
    for (const t of targets) setSendStatus(t.id, 'sending')

    let anySuccess = false
    await Promise.all(
      targets.map(async (t) => {
        const hostname = safeHostname(states[t.id]?.url ?? '')
        const custom = hostname ? (loadCustomConfig(hostname) ?? undefined) : undefined
        try {
          const res = await window.api.send(t.id, t.text, custom)
          if (res.success) anySuccess = true
          setSendStatus(
            t.id,
            res.success ? 'success' : 'error',
            res.success ? `成功（${res.method}）` : (res.error ?? '发送失败')
          )
        } catch (err) {
          setSendStatus(t.id, 'error', String(err))
        }
      })
    )
    // 至少一个窗口发送成功：记录历史并清空输入栏
    if (anySuccess) {
      const sentTexts = targets.filter((t) => t.text).map((t) => t.text)
      pushSentHistory(sentTexts.join('\n'))
      setBroadcastText('')
    }
    setSending(false)
  }

  const submitUrl = (): void => {
    const url = urlInput.trim()
    if (!url) return
    void addView(url)
    setUrlInput('')
  }

  return (
    <div className="toolbar">
      <div className="toolbar-row">
        <span className="toolbar-label">添加窗口：</span>
        {tabs.map((tab) => (
          <button
            key={`${tab.name}|${tab.url}`}
            className="btn"
            title={tab.url}
            onClick={() => void addView(tab.url)}
          >
            {tab.name}
          </button>
        ))}
        <button
          className="btn tab-manage-btn"
          title="配置标签名称与地址"
          onClick={() => setTabsModalOpen(true)}
        >
          管理标签
        </button>
        <input
          className="url-input"
          value={urlInput}
          placeholder="输入任意网址，回车打开"
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submitUrl()
          }}
        />
        <button className="btn" onClick={submitUrl}>
          打开
        </button>
        <span className="toolbar-hint">首次使用请在各窗口中手动登录，登录状态会自动保存</span>
      </div>

      <div className="toolbar-row send-row">
        {historyOpen && <SentHistoryPanel />}
        <textarea
          className="broadcast-input"
          rows={2}
          value={broadcastText}
          placeholder="输入要发送的内容…（未设置独立内容的窗口都会收到这段内容，回车发送，Shift+Enter 换行）"
          onChange={(e) => setBroadcastText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
              e.preventDefault()
              void sendAll()
            }
          }}
        />
        <button
          className={`btn history-toggle-btn${historyOpen ? ' active' : ''}`}
          title="已发送内容历史（点击回填）"
          onClick={() => setHistoryOpen(!historyOpen)}
        >
          历史
        </button>
        <button
          className="btn btn-primary btn-send"
          onClick={() => void sendAll()}
          disabled={entries.length === 0 || sending}
        >
          {sending ? '发送中…' : '发送到全部窗口'}
        </button>
      </div>

      {tabsModalOpen && (
        <TabSettingsModal
          initialTabs={tabs}
          onSave={(newTabs) => {
            setTabs(newTabs)
            setTabsModalOpen(false)
          }}
          onClose={() => setTabsModalOpen(false)}
        />
      )}
    </div>
  )
}
