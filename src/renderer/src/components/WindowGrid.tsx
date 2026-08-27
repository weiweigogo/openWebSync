import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAppStore } from '../store'
import { ViewCard } from './ViewCard'

/**
 * 窗口网格容器。
 *
 * 布局同步机制（关键）：
 * - 每张卡片的 body 占位 div 注册到 bodyRefs，并被 ResizeObserver 监听
 * - 任何布局变化（窗口缩放、增删卡片、放大切换、独立内容行展开）后，
 *   读取各 body 的 getBoundingClientRect()（CSS 逻辑像素），
 *   通过 IPC 推送给主进程 setBounds，原生 WebContentsView 即精确覆盖 body 区域
 */
export function WindowGrid() {
  const entries = useAppStore((s) => s.entries)
  const zoomedId = useAppStore((s) => s.zoomedId)
  const settingsId = useAppStore((s) => s.settingsId)
  const tabsModalOpen = useAppStore((s) => s.tabsModalOpen)
  const historyOpen = useAppStore((s) => s.historyOpen)
  const moveEntry = useAppStore((s) => s.moveEntry)

  /** 拖拽中：源卡片 id 与当前悬停目标卡片 id（null 表示无） */
  const [dragSrcId, setDragSrcId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  /** syncBounds 读取拖拽状态用的 ref（避免依赖变化导致回调重建） */
  const dragSrcIdRef = useRef<string | null>(null)

  const setDragging = useCallback((id: string | null) => {
    dragSrcIdRef.current = id
    setDragSrcId(id)
    if (id === null) setDragOverId(null)
    // 拖拽开始/结束都要重新同步（切换原生视图可见性）
    setTimeout(() => syncBoundsRef.current?.(), 0)
  }, [])

  const syncBoundsRef = useRef<(() => void) | null>(null)

  const bodyRefs = useRef(new Map<string, HTMLDivElement>())
  const observerRef = useRef<ResizeObserver | null>(null)

  const registerBody = useCallback((id: string, el: HTMLDivElement | null) => {
    const map = bodyRefs.current
    const prev = map.get(id)
    if (prev && prev !== el) observerRef.current?.unobserve(prev)
    if (el) {
      map.set(id, el)
      observerRef.current?.observe(el)
    } else {
      map.delete(id)
    }
  }, [])

  /** 把当前所有 body 的位置推送给主进程 */
  const syncBounds = useCallback(() => {
    const {
      zoomedId: zoomed,
      settingsId: settings,
      tabsModalOpen: tabsOpen,
      historyOpen: histOpen
    } = useAppStore.getState()
    for (const [id, el] of bodyRefs.current) {
      const r = el.getBoundingClientRect()
      if (r.width < 20 || r.height < 20) continue
      const bounds = {
        x: Math.round(r.left),
        y: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height)
      }
      // 弹层/历史面板/拖拽排序期间隐藏所有视图（原生视图会遮挡 DOM 浮层与拖拽视觉反馈）
      const visible =
        settings === null &&
        !tabsOpen &&
        !histOpen &&
        dragSrcIdRef.current === null &&
        (zoomed === null || zoomed === id)
      void window.api.updateBounds(id, bounds, visible)
    }
  }, [])

  // 尺寸观察器：监听每个 body 的大小变化
  useEffect(() => {
    const ro = new ResizeObserver(() => syncBounds())
    observerRef.current = ro
    for (const el of bodyRefs.current.values()) ro.observe(el)
    return () => {
      ro.disconnect()
      observerRef.current = null
    }
  }, [syncBounds])

  // 条目数量 / 放大状态 / 弹层/历史面板/拖拽状态变化后，等 DOM 布局完成再同步一次
  useLayoutEffect(() => {
    syncBoundsRef.current = syncBounds
    syncBounds()
  }, [entries.length, zoomedId, settingsId, tabsModalOpen, historyOpen, dragSrcId, syncBounds])

  const visibleEntries = zoomedId ? entries.filter((e) => e.id === zoomedId) : entries

  return (
    <div className="grid-area">
      {entries.length === 0 ? (
        <div className="empty-state">
          <h2>多窗口工作区</h2>
          <p>点击下方按钮添加 AI 对话窗口（通义千问、豆包、GPT），或输入任意网址</p>
          <p>在各窗口中手动登录后，即可在底部输入内容一键批量发送</p>
        </div>
      ) : (
        <div className={`grid${zoomedId ? ' grid-zoomed' : ''}`}>
          {visibleEntries.map((entry) => (
            <ViewCard
              key={entry.id}
              entry={entry}
              registerBody={registerBody}
              dragOverId={dragSrcId ? dragOverId : null}
              onDragStartEntry={(id) => setDragging(id)}
              onDragEndEntry={() => setDragging(null)}
              onDragOverEntry={(id) => {
                if (id !== dragOverId) setDragOverId(id)
              }}
              onDropEntry={(id) => {
                if (dragSrcId && dragSrcId !== id) moveEntry(dragSrcId, id)
                setDragging(null)
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
