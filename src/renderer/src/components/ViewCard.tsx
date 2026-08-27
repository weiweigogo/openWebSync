import { useAppStore } from '../store'
import type { ViewEntry } from '../store'

interface ViewCardProps {
  entry: ViewEntry
  registerBody: (id: string, el: HTMLDivElement | null) => void
  /** 拖拽落点目标卡片 id（null 表示未处于拖拽状态） */
  dragOverId: string | null
  onDragStartEntry: (id: string) => void
  onDragEndEntry: () => void
  onDragOverEntry: (id: string) => void
  onDropEntry: (id: string) => void
}

const STATUS_TEXT: Record<ViewEntry['sendStatus'], string> = {
  idle: '',
  sending: '发送中…',
  success: '已发送',
  error: '发送失败'
}

/**
 * 单个窗口卡片 = 头部（DOM 渲染：标题 + 控制按钮）+ 可选独立内容行 + body 占位。
 * body 占位 div 由主进程的 WebContentsView 精确覆盖。
 */
export function ViewCard({
  entry,
  registerBody,
  dragOverId,
  onDragStartEntry,
  onDragEndEntry,
  onDragOverEntry,
  onDropEntry
}: ViewCardProps) {
  const state = useAppStore((s) => s.states[entry.id])
  const zoomedId = useAppStore((s) => s.zoomedId)
  const setZoomed = useAppStore((s) => s.setZoomed)
  const removeView = useAppStore((s) => s.removeView)
  const toggleOverride = useAppStore((s) => s.toggleOverride)
  const setOverrideText = useAppStore((s) => s.setOverrideText)
  const setSettingsId = useAppStore((s) => s.setSettingsId)

  const isZoomed = zoomedId === entry.id
  const statusText = STATUS_TEXT[entry.sendStatus]
  const isDragOver = dragOverId === entry.id

  return (
    <div
      className={`card${isZoomed ? ' card-zoomed' : ''}${isDragOver ? ' card-drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        onDragOverEntry(entry.id)
      }}
      onDrop={(e) => {
        e.preventDefault()
        onDropEntry(entry.id)
      }}
    >
      <div
        className="card-header"
        title="拖动可调整窗口顺序"
        draggable
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', entry.id)
          onDragStartEntry(entry.id)
        }}
        onDragEnd={onDragEndEntry}
      >
        <span className={`card-dot${state?.isLoading ? ' loading' : ''}`} />
        <span className="card-title" title={state?.url ?? entry.initialUrl}>
          {state?.title || entry.initialUrl}
        </span>
        {statusText && (
          <span className={`status status-${entry.sendStatus}`} title={entry.sendDetail}>
            {statusText}
          </span>
        )}
        <div className="card-actions">
          <button
            title="后退"
            disabled={!state?.canGoBack}
            onClick={() => void window.api.goBack(entry.id)}
          >
            后退
          </button>
          <button
            title="前进"
            disabled={!state?.canGoForward}
            onClick={() => void window.api.goForward(entry.id)}
          >
            前进
          </button>
          <button title="重新加载" onClick={() => void window.api.reload(entry.id)}>
            刷新
          </button>
          <button
            title="为该窗口单独设置发送内容"
            className={entry.showOverride ? 'active' : ''}
            onClick={() => toggleOverride(entry.id)}
          >
            独立
          </button>
          <button title="站点设置（自定义输入框/发送按钮选择器）" onClick={() => setSettingsId(entry.id)}>
            设置
          </button>
          <button
            title={isZoomed ? '还原为网格' : '放大该窗口'}
            onClick={() => setZoomed(isZoomed ? null : entry.id)}
          >
            {isZoomed ? '还原' : '放大'}
          </button>
          <button title="关闭窗口" onClick={() => removeView(entry.id)}>
            关闭
          </button>
        </div>
      </div>

      {entry.showOverride && (
        <div className="override-row">
          <input
            value={entry.overrideText}
            placeholder="仅发送到该窗口的内容（留空则使用顶部广播内容）"
            onChange={(e) => setOverrideText(entry.id, e.target.value)}
          />
        </div>
      )}

      <div
        className="card-body"
        ref={(el) => {
          registerBody(entry.id, el)
        }}
      />
    </div>
  )
}
