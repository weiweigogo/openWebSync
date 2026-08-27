import { shell, WebContentsView } from 'electron'
import type { BrowserWindow, WebContents } from 'electron'
import { IPC } from '../shared/ipc'
import type {
  BoundsUpdate,
  SendResult,
  SiteConfig,
  SiteConfigOverride,
  ViewId,
  ViewState
} from '../shared/ipc'
import { matchSiteConfig } from '../shared/sitePresets'
import { injectSend, keyboardSend } from './injector'

/** 所有嵌入网页共用的持久化分区（保存登录态、cookie） */
const PARTITION = 'persist:openwebsync'

interface ManagedView {
  view: WebContentsView
  state: ViewState
}

/**
 * 管理挂载在主窗口上的所有 WebContentsView：
 * 生命周期（创建/销毁）、布局（bounds/可见性）、导航控制、状态推送、注入发送。
 */
export class ViewManager {
  private views = new Map<ViewId, ManagedView>()
  /** 键盘模拟互斥队列：键盘模式需要焦点，同一时刻只允许一个视图执行 */
  private keyboardQueue: Promise<unknown> = Promise.resolve()

  constructor(private win: BrowserWindow) {}

  create(id: ViewId, url: string): ViewState {
    const existing = this.views.get(id)
    if (existing) return existing.state

    const view = new WebContentsView({
      webPreferences: {
        partition: PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        // 后台窗口不被节流，保证批量注入时页面脚本正常运行
        backgroundThrottling: false
      }
    })
    view.setBackgroundColor('#ffffff')

    const wc = view.webContents

    // window.open / target=_blank 拦截：同站在本视图内打开，外站用系统浏览器
    wc.setWindowOpenHandler(({ url: target }) => {
      try {
        const sameSite = new URL(target).hostname === new URL(wc.getURL()).hostname
        if (sameSite) {
          void wc.loadURL(target)
        } else {
          void shell.openExternal(target)
        }
      } catch {
        void shell.openExternal(target)
      }
      return { action: 'deny' }
    })

    const state: ViewState = {
      id,
      url,
      title: url,
      isLoading: true,
      canGoBack: false,
      canGoForward: false
    }

    // 事件监听必须先于 loadURL 绑定，避免丢失早期事件
    wc.on('page-title-updated', (_e, title) => {
      state.title = title
      this.pushState(id)
    })
    wc.on('did-start-loading', () => {
      state.isLoading = true
      this.pushState(id)
    })
    wc.on('did-stop-loading', () => {
      state.isLoading = false
      this.pushState(id)
    })
    const onNavigate = (_e: unknown, navUrl: string): void => {
      state.url = navUrl
      state.canGoBack = wc.navigationHistory.canGoBack()
      state.canGoForward = wc.navigationHistory.canGoForward()
      this.pushState(id)
    }
    wc.on('did-navigate', onNavigate)
    wc.on('did-navigate-in-page', onNavigate)
    wc.on('did-fail-load', (_e, code, desc) => {
      // 忽略用户主动中断（-3）
      if (code !== -3) {
        state.isLoading = false
        state.title = `加载失败: ${desc}`
        this.pushState(id)
      }
    })

    this.win.contentView.addChildView(view)
    // 先隐藏，等渲染进程算好 bounds 通过 updateBounds 显示，避免左上角闪现
    view.setVisible(false)
    void wc.loadURL(url)

    this.views.set(id, { view, state })
    return state
  }

  destroy(id: ViewId): void {
    const mv = this.views.get(id)
    if (!mv) return
    this.views.delete(id)
    try {
      this.win.contentView.removeChildView(mv.view)
    } catch {
      /* 窗口关闭时可能已失效 */
    }
    // close() 会销毁底层 webContents；waitForBeforeUnload: false 跳过页面挽留对话框
    try {
      const wc = mv.view.webContents
      if (!wc.isDestroyed()) wc.close({ waitForBeforeUnload: false })
    } catch {
      /* 忽略关闭时的竞态 */
    }
  }

  destroyAll(): void {
    for (const id of [...this.views.keys()]) this.destroy(id)
  }

  updateBounds({ id, bounds, visible }: BoundsUpdate): void {
    const mv = this.views.get(id)
    if (!mv) return
    // bounds 为 CSS 逻辑像素，直接使用，禁止乘 DPR
    mv.view.setBounds({
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.max(0, Math.round(bounds.width)),
      height: Math.max(0, Math.round(bounds.height))
    })
    if (visible !== undefined) mv.view.setVisible(visible)
  }

  setVisible(id: ViewId, visible: boolean): void {
    const mv = this.views.get(id)
    if (!mv) return
    mv.view.setVisible(visible)
  }

  reload(id: ViewId): void {
    this.views.get(id)?.view.webContents.reload()
  }

  goBack(id: ViewId): void {
    const wc = this.views.get(id)?.view.webContents
    if (wc && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
  }

  goForward(id: ViewId): void {
    const wc = this.views.get(id)?.view.webContents
    if (wc && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward()
  }

  loadUrl(id: ViewId, url: string): void {
    const wc = this.views.get(id)?.view.webContents
    if (wc) void wc.loadURL(url)
  }

  /** 注入发送：按 URL 匹配站点预设，合并用户覆盖配置 */
  async send(id: ViewId, text: string, override?: SiteConfigOverride): Promise<SendResult> {
    const mv = this.views.get(id)
    if (!mv) {
      return { id, success: false, method: 'no-view', error: '窗口不存在' }
    }
    const config = { ...matchSiteConfig(mv.state.url), ...(override ?? {}) }
    const wc = mv.view.webContents

    if (config.sendMode === 'keyboard') {
      return { id, ...(await this.runKeyboard(wc, text, config)) }
    }

    const outcome = await injectSend(wc, text, config)
    if (!outcome.success || outcome.verified !== false) {
      return { id, ...outcome }
    }
    // 文本未真正写入输入框（站点忽略了合成事件），自动回退键盘模拟重试
    return { id, ...(await this.runKeyboard(wc, text, config)) }
  }

  /**
   * 串行执行键盘模拟发送：批量广播时多个视图会并发请求，
   * 而键盘焦点只有一个，必须排队；结束后把焦点还给主窗口。
   */
  private runKeyboard(wc: WebContents, text: string, config: SiteConfig) {
    const task = this.keyboardQueue.then(() => keyboardSend(wc, text, config))
    // 永不让异常中断队列
    this.keyboardQueue = task.then(
      () => undefined,
      () => undefined
    )
    return task.finally(() => {
      if (!this.win.isDestroyed()) this.win.webContents.focus()
    })
  }

  getState(id: ViewId): ViewState | undefined {
    return this.views.get(id)?.state
  }

  private pushState(id: ViewId): void {
    const state = this.views.get(id)?.state
    if (!state || this.win.isDestroyed()) return
    this.win.webContents.send(IPC.VIEW_STATE_CHANGED, state)
  }
}
