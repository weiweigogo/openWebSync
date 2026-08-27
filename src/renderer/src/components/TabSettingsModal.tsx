import { useState } from 'react'
import { resetTabs, saveTabs } from '../tabConfigStore'
import type { TabConfig } from '../tabConfigStore'

interface TabSettingsModalProps {
  initialTabs: TabConfig[]
  onSave: (tabs: TabConfig[]) => void
  onClose: () => void
}

/**
 * 标签管理弹层：配置底部「添加窗口」快捷标签的名称与地址。
 * 行内直接编辑，支持增删；保存后持久化并即时生效。
 */
export function TabSettingsModal({ initialTabs, onSave, onClose }: TabSettingsModalProps) {
  const [tabs, setTabs] = useState<TabConfig[]>(
    initialTabs.map((t) => ({ ...t }))
  )

  const update = (index: number, patch: Partial<TabConfig>): void => {
    setTabs((prev) => prev.map((t, i) => (i === index ? { ...t, ...patch } : t)))
  }

  const addRow = (): void => {
    setTabs((prev) => [...prev, { name: '', url: '' }])
  }

  const removeRow = (index: number): void => {
    setTabs((prev) => prev.filter((_, i) => i !== index))
  }

  const save = (): void => {
    // 过滤完全空行；地址补全协议，名称为空时回退用地址
    const cleaned = tabs
      .filter((t) => t.name.trim() || t.url.trim())
      .map((t) => {
        let url = t.url.trim()
        if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`
        return { name: t.name.trim() || url, url }
      })
    saveTabs(cleaned)
    onSave(cleaned)
  }

  const restoreDefaults = (): void => {
    const defaults = resetTabs()
    setTabs(defaults.map((t) => ({ ...t })))
  }

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <h3>管理快捷标签</h3>
        <p className="modal-hint">
          配置底部「添加窗口」栏显示的标签按钮；名称与地址均为必填，保存后立即生效。
        </p>

        <div className="tab-rows">
          {tabs.map((tab, i) => (
            <div className="tab-row" key={i}>
              <input
                className="tab-name-input"
                value={tab.name}
                placeholder="名称"
                onChange={(e) => update(i, { name: e.target.value })}
              />
              <input
                className="tab-url-input"
                value={tab.url}
                placeholder="https://…"
                onChange={(e) => update(i, { url: e.target.value })}
              />
              <button className="btn tab-remove-btn" title="删除该标签" onClick={() => removeRow(i)}>
                删除
              </button>
            </div>
          ))}
          {tabs.length === 0 && <p className="modal-hint">暂无标签，点击下方「添加标签」新建</p>}
        </div>

        <button className="btn" onClick={addRow}>
          + 添加标签
        </button>

        <div className="modal-actions">
          <button className="btn" onClick={restoreDefaults}>
            恢复默认
          </button>
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button className="btn btn-primary" onClick={save}>
            保存
          </button>
        </div>
      </div>
    </div>
  )
}
