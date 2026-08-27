import { useAppStore } from '../store'

/**
 * 已发送历史面板：浮在发送栏上方，点击任意记录回填到广播输入框。
 */
export function SentHistoryPanel() {
  const sentHistory = useAppStore((s) => s.sentHistory)
  const setBroadcastText = useAppStore((s) => s.setBroadcastText)
  const setHistoryOpen = useAppStore((s) => s.setHistoryOpen)
  const clearSentHistory = useAppStore((s) => s.clearSentHistory)

  if (sentHistory.length === 0) {
    return (
      <div className="history-panel">
        <div className="history-header">
          <span>发送历史</span>
          <button className="history-close" title="关闭" onClick={() => setHistoryOpen(false)}>
            ×
          </button>
        </div>
        <p className="history-empty">暂无发送记录</p>
      </div>
    )
  }

  const formatTime = (ts: number): string => {
    const d = new Date(ts)
    const pad = (n: number): string => String(n).padStart(2, '0')
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  return (
    <div className="history-panel">
      <div className="history-header">
        <span>发送历史（{sentHistory.length}）</span>
        <div className="history-header-actions">
          <button className="history-clear" title="清空历史" onClick={clearSentHistory}>
            清空
          </button>
          <button className="history-close" title="关闭" onClick={() => setHistoryOpen(false)}>
            ×
          </button>
        </div>
      </div>
      <div className="history-list">
        {sentHistory.map((item) => (
          <button
            key={item.id}
            className="history-item"
            title="点击填入输入框"
            onClick={() => {
              setBroadcastText(item.text)
              setHistoryOpen(false)
            }}
          >
            <span className="history-item-text">{item.text}</span>
            <span className="history-item-time">{formatTime(item.sentAt)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
