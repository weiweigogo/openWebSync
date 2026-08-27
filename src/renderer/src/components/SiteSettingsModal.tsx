import { useEffect, useMemo, useState } from 'react'
import { useAppStore } from '../store'
import { clearCustomConfig, loadCustomConfig, saveCustomConfig, safeHostname } from '../siteConfigStore'
import { matchSiteConfig } from '../../../shared/sitePresets'
import type { SendMode } from '../../../shared/ipc'

/**
 * 站点设置弹层：为当前站点自定义输入框选择器、发送按钮选择器、发送方式。
 * 打开期间所有 WebContentsView 会被隐藏（原生视图始终位于 DOM 之上）。
 */
export function SiteSettingsModal() {
  const settingsId = useAppStore((s) => s.settingsId)
  const setSettingsId = useAppStore((s) => s.setSettingsId)
  const state = useAppStore((s) => (s.settingsId ? s.states[s.settingsId] : undefined))

  const hostname = useMemo(() => (state ? safeHostname(state.url) : ''), [state])

  const [inputSelectors, setInputSelectors] = useState('')
  const [sendButtonSelector, setSendButtonSelector] = useState('')
  const [sendByEnter, setSendByEnter] = useState(true)
  const [sendMode, setSendMode] = useState<SendMode>('js')

  // 打开弹层时载入「预设 + 用户自定义」合并后的配置
  useEffect(() => {
    if (!settingsId || !state) return
    const preset = matchSiteConfig(state.url)
    const custom = hostname ? loadCustomConfig(hostname) : null
    const merged = { ...preset, ...(custom ?? {}) }
    setInputSelectors((merged.inputSelectors ?? []).join('\n'))
    setSendButtonSelector(merged.sendButtonSelector ?? '')
    setSendByEnter(merged.sendByEnter !== false)
    setSendMode(merged.sendMode ?? 'js')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsId])

  if (!settingsId) return null

  const save = (): void => {
    if (hostname) {
      saveCustomConfig(hostname, {
        inputSelectors: inputSelectors
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        sendButtonSelector: sendButtonSelector.trim() || undefined,
        sendByEnter,
        sendMode
      })
    }
    setSettingsId(null)
  }

  const reset = (): void => {
    if (hostname) clearCustomConfig(hostname)
    setSettingsId(null)
  }

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <h3>站点设置 · {hostname || '未知站点'}</h3>
        <p className="modal-hint">
          输入框选择器每行一个，按优先级匹配；留空或不匹配时使用内置通用检测
          （自动寻找页面中最大、位置靠下的可见输入框）。
        </p>

        <label>输入框选择器</label>
        <textarea
          rows={3}
          value={inputSelectors}
          placeholder={'textarea\n[contenteditable="true"]'}
          onChange={(e) => setInputSelectors(e.target.value)}
        />

        <label>发送按钮选择器（可选，优先于回车发送）</label>
        <input
          value={sendButtonSelector}
          placeholder="例如：button.send-btn"
          onChange={(e) => setSendButtonSelector(e.target.value)}
        />

        <label>发送方式</label>
        <select value={sendMode} onChange={(e) => setSendMode(e.target.value as SendMode)}>
          <option value="js">脚本注入（默认，注入失败时自动改用键盘模拟）</option>
          <option value="keyboard">键盘模拟（模拟真实键盘输入，适合限制脚本的站点，如千问）</option>
        </select>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={sendByEnter}
            onChange={(e) => setSendByEnter(e.target.checked)}
          />
          找不到发送按钮时按回车键发送
        </label>

        <div className="modal-actions">
          <button className="btn" onClick={reset}>
            恢复默认
          </button>
          <span className="spacer" />
          <button className="btn" onClick={() => setSettingsId(null)}>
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
