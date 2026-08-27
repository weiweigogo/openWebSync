import { useEffect } from 'react'
import { Toolbar } from './components/Toolbar'
import { WindowGrid } from './components/WindowGrid'
import { SiteSettingsModal } from './components/SiteSettingsModal'
import { useAppStore } from './store'

export default function App() {
  const viewCount = useAppStore((s) => s.entries.length)

  // 订阅主进程推送的视图状态（标题、加载、导航能力）
  useEffect(() => {
    const unsubscribe = window.api.onViewStateChanged((state) => {
      useAppStore.getState().applyViewState(state)
    })
    return unsubscribe
  }, [])

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header__brand">
          <span className="app-header__logo" aria-hidden="true" />
          <h1 className="app-header__title">OpenWebSync</h1>
        </div>
        <div className="app-header__meta">
          <span className="app-header__count">{viewCount} 个窗口</span>
        </div>
      </header>

      <WindowGrid />
      <Toolbar />
      <SiteSettingsModal />
    </div>
  )
}
