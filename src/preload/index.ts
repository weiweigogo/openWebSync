import { contextBridge, ipcRenderer } from 'electron'
import type { IpcRendererEvent } from 'electron'
import { IPC } from '../shared/ipc'
import type {
  BoundsUpdate,
  CreateViewRequest,
  SendRequest,
  SendResult,
  SiteConfigOverride,
  ViewBounds,
  ViewId,
  ViewState
} from '../shared/ipc'

/**
 * 通过 contextBridge 暴露给渲染进程的类型安全 API。
 * 渲染进程经由 window.api 访问，主进程与页面之间无直接引用。
 */
const api = {
  createView(id: ViewId, url: string): Promise<ViewState | null> {
    const req: CreateViewRequest = { id, url }
    return ipcRenderer.invoke(IPC.VIEW_CREATE, req)
  },

  destroyView(id: ViewId): Promise<void> {
    return ipcRenderer.invoke(IPC.VIEW_DESTROY, { id })
  },

  /** 同步某个视图的边界（与可见性）。渲染进程负责测量，主进程负责落位。 */
  updateBounds(id: ViewId, bounds: ViewBounds, visible?: boolean): Promise<void> {
    const req: BoundsUpdate = { id, bounds, visible }
    return ipcRenderer.invoke(IPC.VIEW_UPDATE_BOUNDS, req)
  },

  setVisible(id: ViewId, visible: boolean): Promise<void> {
    return ipcRenderer.invoke(IPC.VIEW_SET_VISIBLE, { id, visible })
  },

  reload(id: ViewId): Promise<void> {
    return ipcRenderer.invoke(IPC.VIEW_RELOAD, { id })
  },

  goBack(id: ViewId): Promise<void> {
    return ipcRenderer.invoke(IPC.VIEW_NAV_BACK, { id })
  },

  goForward(id: ViewId): Promise<void> {
    return ipcRenderer.invoke(IPC.VIEW_NAV_FORWARD, { id })
  },

  loadUrl(id: ViewId, url: string): Promise<void> {
    return ipcRenderer.invoke(IPC.VIEW_LOAD_URL, { id, url })
  },

  send(id: ViewId, text: string, siteConfig?: SiteConfigOverride): Promise<SendResult> {
    const req: SendRequest = { id, text, siteConfig }
    return ipcRenderer.invoke(IPC.VIEW_SEND_MESSAGE, req)
  },

  /** 订阅主进程推送的视图状态变化，返回取消订阅函数 */
  onViewStateChanged(callback: (state: ViewState) => void): () => void {
    const listener = (_e: IpcRendererEvent, state: ViewState): void => callback(state)
    ipcRenderer.on(IPC.VIEW_STATE_CHANGED, listener)
    return () => ipcRenderer.removeListener(IPC.VIEW_STATE_CHANGED, listener)
  }
}

export type ElectronApi = typeof api

contextBridge.exposeInMainWorld('api', api)
