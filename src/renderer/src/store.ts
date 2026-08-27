import { create } from 'zustand'
import type { SendStatus, ViewId, ViewState } from '../../shared/ipc'

/** 渲染进程侧维护的一个窗口卡片条目 */
export interface ViewEntry {
  id: ViewId
  initialUrl: string
  /** 该窗口独立的发送内容；留空则跟随顶部广播内容 */
  overrideText: string
  /** 是否展开独立内容输入行 */
  showOverride: boolean
  sendStatus: SendStatus
  sendDetail: string
}

/** 一条已发送历史记录 */
export interface SentHistoryItem {
  id: string
  text: string
  sentAt: number
}

interface AppState {
  entries: ViewEntry[]
  /** 主进程推送的各视图状态，按 id 索引 */
  states: Record<ViewId, ViewState>
  /** 处于放大模式的窗口；null 表示网格模式 */
  zoomedId: ViewId | null
  broadcastText: string
  /** 正在打开「站点设置」弹层的窗口；打开期间隐藏所有视图避免遮挡 */
  settingsId: ViewId | null
  /** 标签管理弹层是否打开；打开期间隐藏所有视图避免遮挡 */
  tabsModalOpen: boolean
  /** 已发送内容历史（新记录在前，最多保留 50 条） */
  sentHistory: SentHistoryItem[]
  /** 发送历史面板是否展开 */
  historyOpen: boolean

  addView: (url: string) => Promise<void>
  removeView: (id: ViewId) => void
  /** 拖拽排序：把 from 移动到 to 的位置（原 to 及其后元素顺延） */
  moveEntry: (fromId: ViewId, toId: ViewId) => void
  applyViewState: (state: ViewState) => void
  setZoomed: (id: ViewId | null) => void
  setBroadcastText: (text: string) => void
  setOverrideText: (id: ViewId, text: string) => void
  toggleOverride: (id: ViewId) => void
  setSendStatus: (id: ViewId, status: SendStatus, detail?: string) => void
  setSettingsId: (id: ViewId | null) => void
  setTabsModalOpen: (open: boolean) => void
  /** 记录一条发送历史（去重：与最近一条相同则刷新时间） */
  pushSentHistory: (text: string) => void
  clearSentHistory: () => void
  setHistoryOpen: (open: boolean) => void
}

let seq = 0
const newId = (): ViewId => `v-${Date.now().toString(36)}-${(seq++).toString(36)}`

export const useAppStore = create<AppState>((set, get) => ({
  entries: [],
  states: {},
  zoomedId: null,
  broadcastText: '',
  settingsId: null,
  tabsModalOpen: false,
  sentHistory: [],
  historyOpen: false,

  addView: async (url) => {
    let normalized = url.trim()
    if (!normalized) return
    if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`
    const id = newId()
    set((s) => ({
      entries: [
        ...s.entries,
        {
          id,
          initialUrl: normalized,
          overrideText: '',
          showOverride: false,
          sendStatus: 'idle',
          sendDetail: ''
        }
      ]
    }))
    try {
      const state = await window.api.createView(id, normalized)
      if (state) get().applyViewState(state)
    } catch (err) {
      console.error('创建窗口失败:', err)
      get().removeView(id)
    }
  },

  removeView: (id) => {
    void window.api.destroyView(id)
    set((s) => {
      const states = { ...s.states }
      delete states[id]
      return {
        entries: s.entries.filter((e) => e.id !== id),
        states,
        zoomedId: s.zoomedId === id ? null : s.zoomedId,
        settingsId: s.settingsId === id ? null : s.settingsId
      }
    })
  },

  moveEntry: (fromId, toId) => {
    if (fromId === toId) return
    set((s) => {
      const fromIdx = s.entries.findIndex((e) => e.id === fromId)
      const toIdx = s.entries.findIndex((e) => e.id === toId)
      if (fromIdx < 0 || toIdx < 0) return {}
      const next = [...s.entries]
      const [moved] = next.splice(fromIdx, 1)
      next.splice(toIdx, 0, moved)
      return { entries: next }
    })
  },

  applyViewState: (state) => {
    // 视图可能已被关闭，忽略迟到推送
    if (!get().entries.some((e) => e.id === state.id)) return
    set((s) => ({ states: { ...s.states, [state.id]: state } }))
  },

  setZoomed: (id) => {
    const prev = get().zoomedId
    if (prev === id) return
    set({ zoomedId: id })
    // 进入放大：隐藏其余视图；退出放大由布局同步重新置 visible
    if (id) {
      for (const e of get().entries) {
        if (e.id !== id) void window.api.setVisible(e.id, false)
      }
    }
  },

  setBroadcastText: (text) => set({ broadcastText: text }),

  setOverrideText: (id, text) =>
    set((s) => ({
      entries: s.entries.map((e) => (e.id === id ? { ...e, overrideText: text } : e))
    })),

  toggleOverride: (id) =>
    set((s) => ({
      entries: s.entries.map((e) => (e.id === id ? { ...e, showOverride: !e.showOverride } : e))
    })),

  setSendStatus: (id, status, detail = '') =>
    set((s) => ({
      entries: s.entries.map((e) => (e.id === id ? { ...e, sendStatus: status, sendDetail: detail } : e))
    })),

  setSettingsId: (id) => set({ settingsId: id }),

  setTabsModalOpen: (open) => set({ tabsModalOpen: open }),

  pushSentHistory: (text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    set((s) => {
      // 与最近一条内容相同时仅刷新时间，避免连续重发刷屏
      if (s.sentHistory.length > 0 && s.sentHistory[0].text === trimmed) {
        return {
          sentHistory: [{ ...s.sentHistory[0], sentAt: Date.now() }, ...s.sentHistory.slice(1)]
        }
      }
      return {
        sentHistory: [
          { id: `h-${Date.now().toString(36)}-${(seq++).toString(36)}`, text: trimmed, sentAt: Date.now() },
          ...s.sentHistory
        ].slice(0, 50)
      }
    })
  },

  clearSentHistory: () => set({ sentHistory: [] }),

  setHistoryOpen: (open) => set({ historyOpen: open })
}))
